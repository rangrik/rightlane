//! Right Lane: Keychain items under Right Lane's own names.
//!
//! Zephium saves model keys and connection secrets as login-Keychain items
//! named `app.zephium.…`. Right Lane reads and writes them as
//! `app.rightlane.…` instead (three small edits to upstream files, listed in
//! `rightlane/README.md`), and [`migrate`] moves items that older builds saved
//! under the Zephium names, once, keeping each item's account and secret.
//!
//! Reading an item another build created makes macOS ask the person once.
//! The new item is created by the running app, so it is never asked again.
#![deny(missing_docs)]

use zeroize::Zeroizing;

/// Item families that moved, as (old prefix, new prefix).
pub const RENAMED: [(&str, &str); 2] = [
    (
        "app.zephium.agent-provider.",
        "app.rightlane.agent-provider.",
    ),
    ("app.zephium.connection.", "app.rightlane.connection."),
];

/// Only the signed release app moves items. Development and QA builds run
/// under other identities and would only trigger prompts for the release
/// app's items.
pub const RELEASE_IDENTIFIER: &str = "app.rightlane";

/// The Right Lane name for an item saved under a Zephium name, if it moved.
pub fn renamed(service: &str) -> Option<String> {
    RENAMED.iter().find_map(|(old, new)| {
        service
            .strip_prefix(old)
            .filter(|rest| !rest.is_empty())
            .map(|rest| format!("{new}{rest}"))
    })
}

/// What one migration pass did. Never names an item or holds a secret.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct Report {
    /// Items copied to their new name and removed from the old one.
    pub moved: usize,
    /// Items copied whose old copy could not be removed.
    pub copied: usize,
    /// Old items left alone because the new name already holds one.
    pub skipped: usize,
    /// Items that could not be read or written; tried again next launch.
    pub failed: usize,
}

/// The Keychain refused or failed; carries nothing about the item.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Refused;

/// The few Keychain operations a migration needs. Tests use memory.
pub trait Vault {
    /// Every generic password's (service, account), from attributes only.
    fn list(&self) -> Result<Vec<(String, String)>, Refused>;
    /// Whether an item exists, from attributes only.
    fn exists(&self, service: &str, account: &str) -> Result<bool, Refused>;
    /// Reads one secret. May show the person a macOS prompt.
    fn read(&self, service: &str, account: &str) -> Result<Zeroizing<Vec<u8>>, Refused>;
    /// Adds a new item, owned by the running app.
    fn add(&self, service: &str, account: &str, secret: &[u8]) -> Result<(), Refused>;
    /// Removes one item.
    fn remove(&self, service: &str, account: &str) -> Result<(), Refused>;
}

/// Moves every item under an old name to its new name. An item whose new
/// name already exists is left alone, so a second pass changes nothing.
pub fn migrate_in(vault: &impl Vault) -> Result<Report, Refused> {
    let mut items = vault.list()?;
    items.sort();
    items.dedup();
    let mut report = Report::default();
    for (service, account) in items {
        let Some(new) = renamed(&service) else {
            continue;
        };
        match vault.exists(&new, &account) {
            Ok(true) => {
                report.skipped += 1;
                continue;
            }
            Ok(false) => {}
            Err(Refused) => {
                report.failed += 1;
                continue;
            }
        }
        let Ok(secret) = vault.read(&service, &account) else {
            report.failed += 1;
            continue;
        };
        if vault.add(&new, &account, &secret).is_err() {
            report.failed += 1;
            continue;
        }
        if vault.remove(&service, &account).is_ok() {
            report.moved += 1;
        } else {
            report.copied += 1;
        }
    }
    Ok(report)
}

/// Moves the login Keychain's Zephium-named items, when running as the
/// release app on macOS. Blocking: the first read of each item may wait on a
/// macOS prompt, so call it off the main thread. Holds the process-wide vault
/// turn throughout, so other Keychain calls wait or report a pending prompt
/// instead of racing it.
pub fn migrate() -> Option<Report> {
    #[cfg(target_os = "macos")]
    {
        if macos::bundle_identifier().as_deref() != Some(RELEASE_IDENTIFIER) {
            return None;
        }
        let _turn = zephium_credentials::turn_within(std::time::Duration::from_secs(30)).ok()?;
        let login = macos::Login::open()?;
        migrate_in(&login).ok()
    }
    #[cfg(not(target_os = "macos"))]
    {
        None
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use core_foundation::bundle::CFBundle;
    use core_foundation::string::CFString;
    use security_framework::item::{ItemClass, ItemSearchOptions, Limit};
    use security_framework::os::macos::keychain::SecKeychain;
    use security_framework::os::macos::passwords::find_generic_password;
    use security_framework_sys::base::errSecItemNotFound;
    use zeroize::Zeroizing;

    use super::Refused;

    pub(super) fn bundle_identifier() -> Option<String> {
        let info = CFBundle::main_bundle().info_dictionary();
        let value = info.find(CFString::from_static_string("CFBundleIdentifier"))?;
        value
            .downcast::<CFString>()
            .map(|identifier| identifier.to_string())
    }

    pub(super) struct Login(SecKeychain);

    impl Login {
        pub(super) fn open() -> Option<Self> {
            let path = dirs::home_dir()?.join("Library/Keychains/login.keychain-db");
            SecKeychain::open(path).ok().map(Self)
        }

        fn search(&self) -> ItemSearchOptions {
            let mut options = ItemSearchOptions::new();
            options
                .class(ItemClass::generic_password())
                .keychains(std::slice::from_ref(&self.0));
            options
        }

        fn item(&self, service: &str, account: &str) -> ItemSearchOptions {
            let mut options = self.search();
            options.service(service).account(account);
            options
        }
    }

    impl super::Vault for Login {
        fn list(&self) -> Result<Vec<(String, String)>, Refused> {
            let mut options = self.search();
            options.load_attributes(true).limit(Limit::All);
            match options.search() {
                Ok(items) => Ok(items
                    .iter()
                    .filter_map(|item| {
                        let attributes = item.simplify_dict()?;
                        let service = attributes.get("svce")?;
                        super::renamed(service)?;
                        Some((service.clone(), attributes.get("acct")?.clone()))
                    })
                    .collect()),
                Err(error) if error.code() == errSecItemNotFound => Ok(Vec::new()),
                Err(_) => Err(Refused),
            }
        }

        fn exists(&self, service: &str, account: &str) -> Result<bool, Refused> {
            let mut options = self.item(service, account);
            options.load_attributes(true);
            match options.search() {
                Ok(items) => Ok(!items.is_empty()),
                Err(error) if error.code() == errSecItemNotFound => Ok(false),
                Err(_) => Err(Refused),
            }
        }

        fn read(&self, service: &str, account: &str) -> Result<Zeroizing<Vec<u8>>, Refused> {
            let (password, _item) =
                find_generic_password(Some(std::slice::from_ref(&self.0)), service, account)
                    .map_err(|_| Refused)?;
            Ok(Zeroizing::new(password.as_ref().to_vec()))
        }

        fn add(&self, service: &str, account: &str, secret: &[u8]) -> Result<(), Refused> {
            self.0
                .add_generic_password(service, account, secret)
                .map_err(|_| Refused)
        }

        fn remove(&self, service: &str, account: &str) -> Result<(), Refused> {
            self.item(service, account).delete().map_err(|_| Refused)
        }
    }
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::collections::{BTreeMap, BTreeSet};

    use super::*;

    #[derive(Default)]
    struct Memory {
        items: RefCell<BTreeMap<(String, String), Vec<u8>>>,
        denied: BTreeSet<String>,
        locked: BTreeSet<String>,
    }

    impl Memory {
        fn with(items: &[(&str, &str, &str)]) -> Self {
            let memory = Self::default();
            for (service, account, secret) in items {
                memory.items.borrow_mut().insert(
                    ((*service).into(), (*account).into()),
                    secret.as_bytes().to_vec(),
                );
            }
            memory
        }
        fn get(&self, service: &str, account: &str) -> Option<String> {
            self.items
                .borrow()
                .get(&(service.into(), account.into()))
                .map(|secret| String::from_utf8(secret.clone()).unwrap())
        }
    }

    impl Vault for Memory {
        fn list(&self) -> Result<Vec<(String, String)>, Refused> {
            Ok(self.items.borrow().keys().cloned().collect())
        }
        fn exists(&self, service: &str, account: &str) -> Result<bool, Refused> {
            Ok(self.get(service, account).is_some())
        }
        fn read(&self, service: &str, account: &str) -> Result<Zeroizing<Vec<u8>>, Refused> {
            if self.denied.contains(service) {
                return Err(Refused);
            }
            self.get(service, account)
                .map(|secret| Zeroizing::new(secret.into_bytes()))
                .ok_or(Refused)
        }
        fn add(&self, service: &str, account: &str, secret: &[u8]) -> Result<(), Refused> {
            let key = (service.to_owned(), account.to_owned());
            if self.items.borrow().contains_key(&key) {
                return Err(Refused);
            }
            self.items.borrow_mut().insert(key, secret.to_vec());
            Ok(())
        }
        fn remove(&self, service: &str, account: &str) -> Result<(), Refused> {
            if self.locked.contains(service) {
                return Err(Refused);
            }
            self.items
                .borrow_mut()
                .remove(&(service.into(), account.into()))
                .map(drop)
                .ok_or(Refused)
        }
    }

    #[test]
    fn only_zephium_model_and_connection_items_are_renamed() {
        assert_eq!(
            renamed("app.zephium.agent-provider.typesafe").as_deref(),
            Some("app.rightlane.agent-provider.typesafe")
        );
        assert_eq!(
            renamed("app.zephium.connection.p1.github").as_deref(),
            Some("app.rightlane.connection.p1.github")
        );
        assert_eq!(renamed("app.zephium.account"), None);
        assert_eq!(renamed("app.zephium.agent-provider."), None);
        assert_eq!(renamed("app.rightlane.agent-provider.openai"), None);
        assert_eq!(renamed("com.example.app.zephium.connection.x"), None);
    }

    #[test]
    fn items_move_with_their_account_and_secret_and_a_second_pass_does_nothing() {
        let vault = Memory::with(&[
            ("app.zephium.agent-provider.typesafe", "development", "ts"),
            ("app.zephium.agent-provider.anthropic", "development", "an"),
            ("app.zephium.connection.p1.github", "bearer", "gh"),
            ("app.zephium.connection.p1.github", "env.TOKEN", "env"),
            ("app.zephium.account", "zephium", "acct"),
            ("com.example.other", "me", "other"),
        ]);
        let report = migrate_in(&vault).unwrap();
        assert_eq!(
            report,
            Report {
                moved: 4,
                ..Report::default()
            }
        );
        let new = |service: &str, account: &str| vault.get(service, account);
        assert_eq!(
            new("app.rightlane.agent-provider.typesafe", "development").as_deref(),
            Some("ts")
        );
        assert_eq!(
            new("app.rightlane.agent-provider.anthropic", "development").as_deref(),
            Some("an")
        );
        assert_eq!(
            new("app.rightlane.connection.p1.github", "bearer").as_deref(),
            Some("gh")
        );
        assert_eq!(
            new("app.rightlane.connection.p1.github", "env.TOKEN").as_deref(),
            Some("env")
        );
        assert_eq!(
            new("app.zephium.agent-provider.typesafe", "development"),
            None
        );
        assert_eq!(
            new("app.zephium.account", "zephium").as_deref(),
            Some("acct")
        );
        assert_eq!(new("com.example.other", "me").as_deref(), Some("other"));
        assert_eq!(migrate_in(&vault).unwrap(), Report::default());
    }

    #[test]
    fn a_newer_item_wins_and_a_refused_read_keeps_the_old_item_for_next_launch() {
        let mut vault = Memory::with(&[
            ("app.zephium.agent-provider.openai", "development", "old"),
            ("app.rightlane.agent-provider.openai", "development", "new"),
            ("app.zephium.agent-provider.google", "development", "go"),
        ]);
        vault
            .denied
            .insert("app.zephium.agent-provider.google".into());
        let report = migrate_in(&vault).unwrap();
        assert_eq!(report.skipped, 1);
        assert_eq!(report.failed, 1);
        assert_eq!(report.moved, 0);
        assert_eq!(
            vault
                .get("app.rightlane.agent-provider.openai", "development")
                .as_deref(),
            Some("new")
        );
        assert_eq!(
            vault
                .get("app.zephium.agent-provider.google", "development")
                .as_deref(),
            Some("go")
        );
        assert_eq!(
            vault.get("app.rightlane.agent-provider.google", "development"),
            None
        );
    }

    #[test]
    fn an_old_item_that_cannot_be_removed_is_still_copied_and_not_copied_again() {
        let mut vault = Memory::with(&[("app.zephium.connection.p1.s", "oauth", "tok")]);
        vault.locked.insert("app.zephium.connection.p1.s".into());
        assert_eq!(migrate_in(&vault).unwrap().copied, 1);
        assert_eq!(
            vault
                .get("app.rightlane.connection.p1.s", "oauth")
                .as_deref(),
            Some("tok")
        );
        assert_eq!(migrate_in(&vault).unwrap().skipped, 1);
    }

    /// The app must read the names [`migrate`] writes. An upstream sync that
    /// brings back a Zephium name would strand the moved items, so fail here.
    #[test]
    fn the_app_reads_and_writes_right_lane_names_on_macos() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let source = |path: &str| std::fs::read_to_string(root.join(path)).unwrap();
        let transport = source("crates/zephium-agentic/src/provider_transport.rs");
        for provider in ["openai", "typesafe"] {
            assert!(transport.contains(&format!(
                "_KEYCHAIN_SERVICE: &str = \"app.rightlane.agent-provider.{provider}\";"
            )));
        }
        let keys = source("crates/zephium-agentic/src/provider_transport/lead/keys.rs");
        let mapping = "let service = &service.replacen(\"app.zephium.\", \"app.rightlane.\", 1);";
        assert_eq!(keys.matches(mapping).count(), 4);
        let mcp = source("crates/zephium-mcp/src/keychain.rs");
        assert!(mcp.contains("format!(\"app.rightlane.connection.{profile}.{server}\")"));
        assert!(!mcp.contains("format!(\"app.zephium.connection.{profile}.{server}\")"));
    }
}
