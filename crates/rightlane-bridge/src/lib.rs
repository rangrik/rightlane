//! Right Lane: lets Work run on the person's own Claude and ChatGPT plans.
//!
//! Work already speaks to "an OpenAI-compatible endpoint" for local servers
//! such as Ollama. This crate serves one on `127.0.0.1` whose models are the
//! person's signed-in Claude Code (`claude`) and Codex (`codex`) apps. Each
//! chat call runs the app once, headless, with its own tools turned off; the
//! app's reply is turned back into text and tool calls for Work to act on.
//!
//! Nothing here holds a key or a token. The apps sign in and bill as they do
//! in a terminal, and API-key variables are removed from their environment so
//! a call is never billed to an API account by accident.
//!
//! The crate is Right Lane's own; Zephium's code reaches it only through
//! `desktop/src/rightlane.rs`. See `rightlane/README.md`.

#![forbid(unsafe_code)]
#![deny(missing_docs)]
#![deny(clippy::dbg_macro, clippy::print_stderr, clippy::print_stdout)]
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::panic))]

mod agents;
mod chat;
mod http;

use std::ops::RangeInclusive;
use std::sync::Arc;

pub use agents::Agents;

/// The first port tried. A fixed port keeps the saved endpoint valid across
/// launches; the next few are tried if it is taken.
pub const DEFAULT_PORT: u16 = 47_821;
/// The ports the bridge may use, in order.
pub const PORTS: RangeInclusive<u16> = DEFAULT_PORT..=DEFAULT_PORT + 9;

/// A running bridge.
#[derive(Clone, Debug)]
pub struct Bridge {
    port: u16,
}

impl Bridge {
    /// The endpoint to give Work, such as `http://127.0.0.1:47821/v1`.
    pub fn base(&self) -> String {
        base_for(self.port)
    }

    /// The port it listens on.
    pub fn port(&self) -> u16 {
        self.port
    }
}

fn base_for(port: u16) -> String {
    format!("http://127.0.0.1:{port}/v1")
}

/// Whether `base` is an endpoint this bridge hands out, on any of its ports.
/// Used to replace a stale saved endpoint without touching one the person set.
pub fn is_bridge_base(base: &str) -> bool {
    let base = base.trim().trim_end_matches('/');
    PORTS.into_iter().any(|port| base == base_for(port))
}

/// Finds the person's Claude Code and Codex apps and starts serving on the
/// first free port of [`PORTS`]. Must be called inside a Tokio runtime.
/// Returns `None` when neither app is installed or no port is free.
pub async fn start() -> Option<Bridge> {
    let agents = Agents::discover().await;
    if !agents.any() {
        tracing::info!("rightlane bridge: neither Claude Code nor Codex is installed");
        return None;
    }
    match start_with(agents, PORTS).await {
        Ok(bridge) => Some(bridge),
        Err(error) => {
            tracing::warn!(kind = ?error.kind(), "rightlane bridge: no free port");
            None
        }
    }
}

/// Starts serving `agents` on the first free port in `ports`.
pub async fn start_with(agents: Agents, ports: RangeInclusive<u16>) -> std::io::Result<Bridge> {
    let mut last = std::io::Error::from(std::io::ErrorKind::AddrInUse);
    for port in ports {
        match tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
            Ok(listener) => {
                let port = listener.local_addr()?.port();
                let state = Arc::new(http::State::new(agents, port));
                tokio::spawn(http::serve(listener, state));
                return Ok(Bridge { port });
            }
            Err(error) => last = error,
        }
    }
    Err(last)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_only_its_own_endpoints() {
        assert!(is_bridge_base("http://127.0.0.1:47821/v1"));
        assert!(is_bridge_base("http://127.0.0.1:47830/v1/"));
        assert!(!is_bridge_base("http://127.0.0.1:47831/v1"));
        assert!(!is_bridge_base("http://localhost:11434/v1"));
        assert!(!is_bridge_base("https://api.example.com/v1"));
    }
}
