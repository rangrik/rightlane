//! Right Lane: starts the subscription bridge and points Work's custom
//! endpoint at it, so Work runs on the person's own Claude and ChatGPT plans
//! through their signed-in Claude Code and Codex apps. See
//! `crates/rightlane-bridge` and `rightlane/README.md`.

pub(crate) mod open_file;

/// Starts the bridge in the background. An endpoint the person set themselves
/// is left alone; an empty one, or one from an earlier launch of the bridge,
/// is set to the running bridge.
#[cfg(feature = "work-product")]
pub(crate) fn install() {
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
    });
}

#[cfg(not(feature = "work-product"))]
pub(crate) fn install() {}

/// Work's setting for the custom endpoint, as `zephium-app` stores it.
#[cfg(feature = "work-product")]
const COMPATIBLE_BASE_KEY: &str = "work.models.compatible.base";
