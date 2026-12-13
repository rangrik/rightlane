//! Right Lane: starts the subscription bridge and points Work's custom
//! endpoint at it, so Work runs on the person's own Claude and ChatGPT plans
//! through their signed-in Claude Code and Codex apps. See
//! `crates/rightlane-bridge` and `rightlane/README.md`. Also moves Keychain
//! items to Right Lane's names; see `crates/rightlane-keychain`. Work's
//! "Open file" lives in `open_file`.

pub(crate) mod open_file;

/// Moves Keychain items older builds saved under Zephium's names, then starts
/// the bridge.
pub(crate) fn install() {
    migrate_keychain();
    start_bridge();
}

/// Moves model keys and connection secrets saved under `app.zephium.…` to
/// `app.rightlane.…`, once, off the main thread: the first read of each may
/// wait on a macOS prompt. See `crates/rightlane-keychain`.
fn migrate_keychain() {
    let started = std::thread::Builder::new()
        .name("rightlane-keychain".into())
        .spawn(|| {
            if let Some(report) = rightlane_keychain::migrate() {
                super::write_diagnostic(format_args!(
                    "rightlane keychain: moved={} copied={} skipped={} failed={}",
                    report.moved, report.copied, report.skipped, report.failed
                ));
            }
        });
    if started.is_err() {
        super::write_diagnostic(format_args!("rightlane keychain: not started"));
    }
}

/// Starts the bridge in the background. An endpoint the person set themselves
/// is left alone; an empty one, or one from an earlier launch of the bridge,
/// is set to the running bridge.
#[cfg(feature = "work-product")]
fn start_bridge() {
    tauri::async_runtime::spawn(async {
        let Some(bridge) = rightlane_bridge::start().await else {
            super::write_diagnostic(format_args!("rightlane bridge: not started"));
            return;
        };
        let base = bridge.base();
        let saved = super::APP_STORE.get().and_then(|store| {
            use zephium_core::ports::store::Store as _;
            store.app_setting(COMPATIBLE_BASE_KEY)
        });
        let ours = saved
            .as_deref()
            .is_none_or(|saved| saved.trim().is_empty() || rightlane_bridge::is_bridge_base(saved));
        if ours && saved.as_deref() != Some(base.as_str()) {
            let set = zephium_app::work_models::set_compatible_base(Some(&base)).await;
            super::write_diagnostic(format_args!(
                "rightlane bridge: endpoint set on port {} ({})",
                bridge.port(),
                if set.is_ok() { "ok" } else { "failed" }
            ));
        }
        // Until its models are listed, Work asks for a key instead.
        if ours {
            let provider = zephium_core::work::model::WorkModelProvider::Compatible;
            let _ = zephium_app::work_models::more_models(provider).await;
        }
    });
}

#[cfg(not(feature = "work-product"))]
fn start_bridge() {}

/// Work's setting for the custom endpoint, as `zephium-app` stores it.
#[cfg(feature = "work-product")]
const COMPATIBLE_BASE_KEY: &str = "work.models.compatible.base";
