//! The person's Claude Code and Codex apps: finding them, listing the models
//! their plans offer, and running one headless call.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::Engine as _;
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt as _, AsyncReadExt as _, AsyncWriteExt as _, BufReader};
use tokio::process::Command;
use tokio::sync::Mutex;

use crate::chat::{Call, Failure, Reply, Turn, Usage};

/// Model ids Work sees start with these, so the bridge knows which app runs them.
pub(crate) const CLAUDE_PREFIX: &str = "claude-plan/";
pub(crate) const CODEX_PREFIX: &str = "chatgpt-plan/";
/// Claude Code's model aliases and the names Work shows for them, most capable
/// first. Each alias follows the latest model of that family, so the list
/// needs no updates.
const CLAUDE_MODELS: [(&str, &str); 4] = [
    ("fable", "Claude Fable"),
    ("opus", "Claude Opus"),
    ("sonnet", "Claude Sonnet"),
    ("haiku", "Claude Haiku"),
];
/// What Claude Code gives a model to read by default.
const CLAUDE_CONTEXT: u32 = 200_000;
/// The Codex model used when the app cannot list its catalog.
const CODEX_DEFAULT: &str = "default";
const MAX_CODEX_MODELS: usize = 6;
const LIST_TTL: Duration = Duration::from_secs(5 * 60);
const STATUS_TIMEOUT: Duration = Duration::from_secs(20);
/// How long one model call may run before it is stopped.
pub(crate) const CALL_TIMEOUT: Duration = Duration::from_secs(15 * 60);
/// Claude Code takes the answer through a tool of its own.
const CLAUDE_ANSWER: &str = "\nGive that object by calling StructuredOutput exactly once, \
     with every tool you want in its \"tool_calls\". The listed tools cannot be called directly.\n";
const MAX_OUTPUT_BYTES: usize = 16 * 1024 * 1024;
/// Variables that would bill a call to an API account instead of the plan.
const API_KEY_VARIABLES: [&str; 6] = [
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "CLAUDE_CODE_USE_BEDROCK",
    "CLAUDE_CODE_USE_VERTEX",
    "OPENAI_API_KEY",
    "CODEX_API_KEY",
];

/// One model as the bridge lists it: the id Work sends back, the name the
/// picker shows and, when known, how much the model reads.
#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct Model {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) context: Option<u32>,
}

/// The models last listed, and when.
type Listed = (Instant, Vec<Model>);

/// Which app runs a model.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum Family {
    Claude,
    Codex,
}

/// Where the person's apps are, and the `PATH` they run with.
#[derive(Clone)]
pub struct Agents {
    claude: Option<PathBuf>,
    codex: Option<PathBuf>,
    path: OsString,
    listed: Arc<Mutex<Option<Listed>>>,
}

impl std::fmt::Debug for Agents {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Agents")
            .field("claude", &self.claude.is_some())
            .field("codex", &self.codex.is_some())
            .finish()
    }
}

impl Agents {
    /// Looks for `claude` and `codex` on the login shell's `PATH` and in the
    /// places their installers use. An app opened from the Dock does not get
    /// the shell's `PATH`, so it is read from the shell once.
    pub async fn discover() -> Self {
        let path = search_path().await;
        let claude = find("claude", &path);
        let codex = find("codex", &path);
        Self::new(claude, codex, path)
    }

    /// Uses the given app paths, for tests and custom installs.
    pub fn from_paths(claude: Option<PathBuf>, codex: Option<PathBuf>) -> Self {
        let path = std::env::var_os("PATH").unwrap_or_default();
        Self::new(claude, codex, path)
    }

    fn new(claude: Option<PathBuf>, codex: Option<PathBuf>, path: OsString) -> Self {
        Self {
            claude,
            codex,
            path,
            listed: Arc::new(Mutex::new(None)),
        }
    }

    /// Whether either app was found.
    pub fn any(&self) -> bool {
        self.claude.is_some() || self.codex.is_some()
    }

    /// The models the signed-in apps offer, Claude's first, cached for a few minutes.
    pub(crate) async fn models(&self) -> Vec<Model> {
        let mut listed = self.listed.lock().await;
        if let Some((at, models)) = listed.as_ref() {
            if at.elapsed() < LIST_TTL {
                return models.clone();
            }
        }
        let mut models = Vec::new();
        if let Some(claude) = &self.claude {
            if self.signed_in(claude, &["auth", "status"]).await {
                models.extend(CLAUDE_MODELS.iter().map(|(alias, name)| Model {
                    id: format!("{CLAUDE_PREFIX}{alias}"),
                    name: (*name).to_owned(),
                    context: Some(CLAUDE_CONTEXT),
                }));
            }
        }
        if let Some(codex) = &self.codex {
            if self.signed_in(codex, &["login", "status"]).await {
                let listed = self.codex_models(codex).await;
                models.extend(listed.into_iter().map(|model| Model {
                    id: format!("{CODEX_PREFIX}{}", model.id),
                    ..model
                }));
            }
        }
        // An empty list is asked again, so signing in later is noticed.
        if !models.is_empty() {
            *listed = Some((Instant::now(), models.clone()));
        }
        models
    }

    /// The app and model behind a model id Work sent, if it is one of ours.
    pub(crate) fn route(&self, model: &str) -> Option<(Family, PathBuf, String)> {
        if let Some(name) = model.strip_prefix(CLAUDE_PREFIX) {
            let app = self.claude.clone()?;
            return valid_name(name).then(|| (Family::Claude, app, name.to_owned()));
        }
        if let Some(name) = model.strip_prefix(CODEX_PREFIX) {
            let app = self.codex.clone()?;
            return valid_name(name).then(|| (Family::Codex, app, name.to_owned()));
        }
        None
    }

    fn command(&self, app: &Path) -> Command {
        let mut command = Command::new(app);
        command
            .env("PATH", &self.path)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        for variable in API_KEY_VARIABLES {
            command.env_remove(variable);
        }
        command
    }

    /// A signed-out app is left out of the list. If the status command itself
    /// is unknown to an older app, the app is listed and a call will say why.
    async fn signed_in(&self, app: &Path, args: &[&str]) -> bool {
        let mut command = self.command(app);
        command.args(args);
        let Ok(Ok(output)) = tokio::time::timeout(STATUS_TIMEOUT, command.output()).await else {
            return false;
        };
        if output.status.success() {
            return true;
        }
        let mut text = String::from_utf8_lossy(&output.stdout).to_ascii_lowercase();
        text.push_str(&String::from_utf8_lossy(&output.stderr).to_ascii_lowercase());
        let signed_out = text.contains("\"loggedin\": false")
            || text.contains("\"loggedin\":false")
            || text.contains("not logged in");
        !signed_out
    }

    async fn codex_models(&self, codex: &Path) -> Vec<Model> {
        let mut command = self.command(codex);
        command.args(["debug", "models"]);
        let output = tokio::time::timeout(STATUS_TIMEOUT, command.output()).await;
        let listed = match output {
            Ok(Ok(output)) if output.status.success() => {
                serde_json::from_slice::<Value>(&output.stdout)
                    .map(|catalog| codex_catalog(&catalog))
                    .unwrap_or_default()
            }
            _ => Vec::new(),
        };
        if listed.is_empty() {
            vec![Model {
                id: CODEX_DEFAULT.to_owned(),
                name: "ChatGPT default".to_owned(),
                context: None,
            }]
        } else {
            listed
        }
    }

    /// Runs one call and returns the app's reply.
    pub(crate) async fn run(
        &self,
        family: Family,
        app: &Path,
        model: &str,
        turn: &Turn,
    ) -> Result<Reply, Failure> {
        let scratch = tempfile::Builder::new()
            .prefix("rightlane-bridge-")
            .tempdir()
            .map_err(|_| Failure::Failed)?;
        let run = async {
            match family {
                Family::Claude => self.run_claude(app, model, turn, scratch.path()).await,
                Family::Codex => self.run_codex(app, model, turn, scratch.path()).await,
            }
        };
        tokio::time::timeout(CALL_TIMEOUT, run)
            .await
            .unwrap_or(Err(Failure::Failed))
    }

    async fn run_claude(
        &self,
        app: &Path,
        model: &str,
        turn: &Turn,
        scratch: &Path,
    ) -> Result<Reply, Failure> {
        let system = scratch.join("system.md");
        let mut prompt = turn.system_prompt();
        prompt.push_str(CLAUDE_ANSWER);
        std::fs::write(&system, prompt).map_err(|_| Failure::Failed)?;
        let mut command = self.command(app);
        command
            .current_dir(scratch)
            .stdin(Stdio::piped())
            .args(["-p", "--verbose", "--no-session-persistence"])
            .args(["--input-format", "stream-json"])
            .args(["--output-format", "stream-json"])
            // The person's hooks and CLAUDE.md are not for Work's calls.
            .env("CLAUDE_CODE_SAFE_MODE", "1")
            // No built-in tools, MCP servers, skills or slash commands: the
            // only tools are the ones Work lists in the prompt.
            .args([
                "--tools",
                "",
                "--strict-mcp-config",
                "--disable-slash-commands",
            ])
            .args(["--model", model])
            .arg("--system-prompt-file")
            .arg(&system);
        if let Some(schema) = turn.schema(Family::Claude) {
            command.arg("--json-schema").arg(schema.to_string());
        }
        let mut content = vec![json!({"type": "text", "text": turn.conversation_prompt()})];
        for image in turn.images() {
            content.push(json!({
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": image.media_type,
                    "data": base64::engine::general_purpose::STANDARD.encode(&image.bytes),
                },
            }));
        }
        let input = json!({"type": "user", "message": {"role": "user", "content": content}});
        let lines = run_lines(command, format!("{input}\n").into_bytes()).await?;
        claude_reply(&lines, turn)
    }

    async fn run_codex(
        &self,
        app: &Path,
        model: &str,
        turn: &Turn,
        scratch: &Path,
    ) -> Result<Reply, Failure> {
        let mut command = self.command(app);
        command
            .current_dir(scratch)
            .stdin(Stdio::piped())
            .args(["exec", "--json", "--ephemeral", "--skip-git-repo-check"])
            .args([
                "--ignore-rules",
                "--sandbox",
                "read-only",
                "--color",
                "never",
            ])
            .arg("--cd")
            .arg(scratch);
        if model != CODEX_DEFAULT {
            command.args(["--model", model]);
        }
        if let Some(schema) = turn.schema(Family::Codex) {
            let file = scratch.join("schema.json");
            std::fs::write(&file, schema.to_string()).map_err(|_| Failure::Failed)?;
            command.arg("--output-schema").arg(file);
        }
        for (index, image) in turn.images().iter().enumerate() {
            let file = scratch.join(format!("image-{index}.{}", image.extension()));
            std::fs::write(&file, &image.bytes).map_err(|_| Failure::Failed)?;
            command.arg("--image").arg(file);
        }
        // The prompt comes on standard input.
        command.arg("-");
        let prompt = format!("{}\n\n{}", turn.system_prompt(), turn.conversation_prompt());
        let lines = run_lines(command, prompt.into_bytes()).await?;
        codex_reply(&lines, turn)
    }
}

fn valid_name(name: &str) -> bool {
    // Leading with a letter or digit keeps a name from reading as a flag.
    name.bytes()
        .next()
        .is_some_and(|b| b.is_ascii_alphanumeric())
        && name.len() <= 96
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_'))
}

/// The models Codex lists for the plan, by its own priority. Ids are Codex's
/// slugs, without the bridge's prefix.
fn codex_catalog(catalog: &Value) -> Vec<Model> {
    let mut rows: Vec<(i64, Model)> = catalog
        .get("models")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter(|row| row.get("visibility").and_then(Value::as_str) == Some("list"))
        .filter_map(|row| {
            let slug = row.get("slug").and_then(Value::as_str)?;
            let priority = row
                .get("priority")
                .and_then(Value::as_i64)
                .unwrap_or(i64::MAX);
            let name = row
                .get("display_name")
                .and_then(Value::as_str)
                .filter(|name| shown_name(name))
                .map_or_else(|| model_name(slug), str::to_owned);
            let context = row
                .get("context_window")
                .and_then(Value::as_u64)
                .and_then(|n| u32::try_from(n).ok())
                .filter(|n| *n > 0);
            valid_name(slug).then(|| {
                let id = slug.to_owned();
                (priority, Model { id, name, context })
            })
        })
        .collect();
    rows.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.id.cmp(&b.1.id)));
    rows.into_iter()
        .take(MAX_CODEX_MODELS)
        .map(|(_, model)| model)
        .collect()
}

/// A name short and plain enough for one row of the picker.
fn shown_name(name: &str) -> bool {
    !name.trim().is_empty() && name.len() <= 64 && !name.chars().any(char::is_control)
}

/// "gpt-6.1-terra" as a person reads it: "GPT-6.1 Terra".
fn model_name(slug: &str) -> String {
    let mut parts = slug.split('-');
    let family = parts.next().unwrap_or_default();
    let head = if family.eq_ignore_ascii_case("gpt") {
        "GPT".to_owned()
    } else {
        capitalized(family)
    };
    let mut words = Vec::new();
    match parts.next() {
        Some(version) => words.push(format!("{head}-{version}")),
        None => words.push(head),
    }
    words.extend(parts.map(capitalized));
    words.join(" ")
}

fn capitalized(word: &str) -> String {
    let mut chars = word.chars();
    chars.next().map_or_else(String::new, |first| {
        first.to_uppercase().chain(chars).collect()
    })
}

/// Runs the app with `input` on standard input and returns its output lines.
async fn run_lines(mut command: Command, input: Vec<u8>) -> Result<Vec<String>, Failure> {
    let mut child = command.spawn().map_err(|_| Failure::Failed)?;
    let mut stdin = child.stdin.take().ok_or(Failure::Failed)?;
    let stdout = child.stdout.take().ok_or(Failure::Failed)?;
    let mut stderr = child.stderr.take().ok_or(Failure::Failed)?;
    let writer = tokio::spawn(async move {
        let _ = stdin.write_all(&input).await;
        let _ = stdin.shutdown().await;
    });
    let errors = tokio::spawn(async move {
        let mut text = Vec::new();
        let _ = (&mut stderr).take(64 * 1024).read_to_end(&mut text).await;
        String::from_utf8_lossy(&text).into_owned()
    });
    let mut reader = BufReader::new(stdout).lines();
    let mut lines = Vec::new();
    let mut bytes = 0;
    while let Ok(Some(line)) = reader.next_line().await {
        bytes += line.len();
        if bytes > MAX_OUTPUT_BYTES {
            return Err(Failure::Failed);
        }
        lines.push(line);
    }
    let _ = writer.await;
    let status = child.wait().await.map_err(|_| Failure::Failed)?;
    let stderr = errors.await.unwrap_or_default();
    if lines.is_empty() && !status.success() {
        return Err(classify(&stderr));
    }
    if !stderr.is_empty() {
        lines.push(json!({"type": "rightlane.stderr", "text": stderr}).to_string());
    }
    Ok(lines)
}

/// Sorts an app's own error text into what Work can tell the person.
pub(crate) fn classify(text: &str) -> Failure {
    let text = text.to_ascii_lowercase();
    if text.contains("not logged in")
        || text.contains("not signed in")
        || text.contains("authentication")
        || text.contains("/login")
        || text.contains("codex login")
    {
        Failure::SignedOut
    } else if text.contains("usage limit")
        || text.contains("rate limit")
        || text.contains("limit reached")
        || text.contains("hit your limit")
        || text.contains("rate_limit")
        || text.contains("too many requests")
    {
        Failure::Limit
    } else if text.contains("prompt is too long") || text.contains("context window") {
        Failure::TooLong
    } else {
        Failure::Failed
    }
}

fn claude_reply(lines: &[String], turn: &Turn) -> Result<Reply, Failure> {
    let result = lines
        .iter()
        .rev()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .find(|event| event.get("type").and_then(Value::as_str) == Some("result"));
    let Some(result) = result else {
        let text = lines.join("\n");
        return Err(classify(&text));
    };
    let text = result
        .get("result")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if result.get("is_error").and_then(Value::as_bool) == Some(true) {
        let errors = lines
            .iter()
            .filter_map(|line| serde_json::from_str::<Value>(line).ok())
            .filter_map(|event| {
                event
                    .get("error")
                    .and_then(Value::as_str)
                    .map(str::to_owned)
            })
            .collect::<Vec<_>>()
            .join(" ");
        return Err(classify(&format!("{errors} {text}")));
    }
    let usage = result.get("usage").cloned().unwrap_or(Value::Null);
    let count = |key: &str| usage.get(key).and_then(Value::as_u64).unwrap_or(0);
    let usage = Usage {
        input: count("input_tokens")
            + count("cache_read_input_tokens")
            + count("cache_creation_input_tokens"),
        cached: count("cache_read_input_tokens"),
        output: count("output_tokens"),
    };
    if let Some((message, calls)) = claude_calls(lines, turn) {
        return Ok(turn.reply_with(message, calls, usage));
    }
    let reply = match result.get("structured_output").filter(|v| !v.is_null()) {
        Some(structured) => turn.reply(structured.clone(), usage),
        None => turn.reply_from_text(text, usage),
    };
    Ok(reply)
}

/// The calls in the first message that makes any. Claude Code reports only the
/// last `StructuredOutput`, so calls split over several, or made directly, are lost.
fn claude_calls(lines: &[String], turn: &Turn) -> Option<(String, Vec<Call>)> {
    let mut first = None;
    let mut message = String::new();
    let mut calls: Vec<Call> = Vec::new();
    for event in lines
        .iter()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter(|event| event["type"] == "assistant")
    {
        let id = &event["message"]["id"];
        if first.as_ref().is_some_and(|first| first != id) {
            if !calls.is_empty() {
                break;
            }
            message.clear();
        }
        first = Some(id.clone());
        for block in event["message"]["content"].as_array().into_iter().flatten() {
            if block["type"] != "tool_use" {
                continue;
            }
            let input = &block["input"];
            let found = if block["name"] == "StructuredOutput" {
                if let Some(text) = input["message"].as_str().filter(|text| !text.is_empty()) {
                    message = text.to_owned();
                }
                input["tool_calls"].as_array().cloned().unwrap_or_default()
            } else {
                // Some direct calls wrap their arguments the way the prompt asks.
                let arguments = match &input["arguments"] {
                    Value::String(raw) => json!(raw),
                    _ => input.clone(),
                };
                vec![json!({"name": block["name"], "arguments": arguments})]
            };
            for call in found.iter().filter_map(|call| turn.call(call)) {
                if !calls.contains(&call) {
                    calls.push(call);
                }
            }
        }
    }
    (!calls.is_empty()).then_some((message, calls))
}

fn codex_reply(lines: &[String], turn: &Turn) -> Result<Reply, Failure> {
    let mut message = None;
    let mut usage = Usage::default();
    let mut failure = None;
    for event in lines
        .iter()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
    {
        match event.get("type").and_then(Value::as_str) {
            Some("item.completed") => {
                let item = &event["item"];
                let kind = item.get("type").and_then(Value::as_str);
                if matches!(kind, Some("agent_message" | "assistant_message")) {
                    if let Some(text) = item.get("text").and_then(Value::as_str) {
                        message = Some(text.to_owned());
                    }
                }
            }
            Some("turn.completed") => {
                let count = |key: &str| event["usage"][key].as_u64().unwrap_or(0);
                usage = Usage {
                    input: count("input_tokens"),
                    cached: count("cached_input_tokens"),
                    output: count("output_tokens"),
                };
            }
            Some("turn.failed") => {
                let text = event["error"]["message"].as_str().unwrap_or_default();
                failure = Some(classify(text));
            }
            Some("error") => {
                let text = event["message"].as_str().unwrap_or_default();
                failure.get_or_insert(classify(text));
            }
            Some("rightlane.stderr") if message.is_none() => {
                let text = event["text"].as_str().unwrap_or_default();
                failure.get_or_insert(classify(text));
            }
            _ => {}
        }
    }
    match (message, failure) {
        (Some(text), None) => Ok(turn.reply_from_text(&text, usage)),
        (_, Some(failure)) => Err(failure),
        (None, None) => Err(Failure::Failed),
    }
}

/// The directories searched, the login shell's `PATH` first.
async fn search_path() -> OsString {
    let mut dirs: Vec<PathBuf> = Vec::new();
    if let Some(shell_path) = shell_path().await {
        dirs.extend(std::env::split_paths(&shell_path));
    }
    if let Some(current) = std::env::var_os("PATH") {
        dirs.extend(std::env::split_paths(&current));
    }
    if let Some(home) = std::env::var_os("HOME").map(PathBuf::from) {
        for sub in [
            ".local/bin",
            ".claude/local",
            ".npm-global/bin",
            ".bun/bin",
            ".volta/bin",
            ".cargo/bin",
        ] {
            dirs.push(home.join(sub));
        }
    }
    for dir in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"] {
        dirs.push(PathBuf::from(dir));
    }
    let mut unique: Vec<PathBuf> = Vec::new();
    for dir in dirs {
        if !unique.contains(&dir) {
            unique.push(dir);
        }
    }
    std::env::join_paths(unique).unwrap_or_default()
}

/// The `PATH` an interactive login shell sets up, where npm, Homebrew and the
/// apps' own installers add themselves.
async fn shell_path() -> Option<OsString> {
    const MARK: &str = "__RIGHTLANE_PATH__";
    let shell = std::env::var_os("SHELL").unwrap_or_else(|| "/bin/zsh".into());
    let mut command = Command::new(shell);
    command
        .args(["-ilc", &format!("printf '{MARK}%s{MARK}' \"$PATH\"")])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    let output = tokio::time::timeout(Duration::from_secs(5), command.output())
        .await
        .ok()?
        .ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    let start = text.find(MARK)? + MARK.len();
    let end = start + text[start..].find(MARK)?;
    Some(OsString::from(&text[start..end]))
}

fn find(name: &str, path: &OsString) -> Option<PathBuf> {
    std::env::split_paths(path)
        .map(|dir| dir.join(name))
        .find(|candidate| is_executable(candidate))
}

#[cfg(unix)]
fn is_executable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt as _;
    std::fs::metadata(path)
        .is_ok_and(|meta| meta.is_file() && meta.permissions().mode() & 0o111 != 0)
}

#[cfg(not(unix))]
fn is_executable(path: &Path) -> bool {
    path.is_file()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_codex_models_by_priority_and_skips_hidden_ones() {
        let catalog = json!({"models": [
            {"slug": "gpt-b", "visibility": "list", "priority": 2},
            {"slug": "gpt-hidden", "visibility": "hide", "priority": 0},
            {"slug": "gpt-a", "visibility": "list", "priority": 1},
            {"slug": "bad name", "visibility": "list", "priority": 3},
        ]});
        let ids: Vec<_> = codex_catalog(&catalog).into_iter().map(|m| m.id).collect();
        assert_eq!(ids, ["gpt-a", "gpt-b"]);
    }

    #[test]
    fn names_codex_models_from_the_catalog_or_their_slug() {
        let catalog = json!({"models": [
            {"slug": "gpt-6.1-terra", "visibility": "list", "priority": 1},
            {"slug": "gpt-6-sol", "visibility": "list", "priority": 2,
             "display_name": "GPT-6 Sol", "context_window": 272000},
            {"slug": "gpt-6-astra", "visibility": "list", "priority": 3,
             "display_name": "bad\nname", "context_window": 0},
        ]});
        let listed = codex_catalog(&catalog);
        let row = |id: &str| listed.iter().find(|m| m.id == id).unwrap().clone();
        assert_eq!(row("gpt-6.1-terra").name, "GPT-6.1 Terra");
        assert_eq!(row("gpt-6.1-terra").context, None);
        assert_eq!(row("gpt-6-sol").name, "GPT-6 Sol");
        assert_eq!(row("gpt-6-sol").context, Some(272_000));
        assert_eq!(row("gpt-6-astra").name, "GPT-6 Astra");
        assert_eq!(row("gpt-6-astra").context, None);
        assert_eq!(model_name("o5"), "O5");
    }

    #[test]
    fn routes_only_its_own_model_ids() {
        let agents = Agents::from_paths(Some("/x/claude".into()), None);
        let (family, _, model) = agents.route("claude-plan/opus").unwrap();
        assert_eq!((family, model.as_str()), (Family::Claude, "opus"));
        assert!(
            agents.route("chatgpt-plan/gpt-a").is_none(),
            "codex not installed"
        );
        assert!(agents.route("claude-plan/--dangerous").is_none());
        assert!(agents.route("claude-plan/a b").is_none());
        assert!(agents.route("claude-plan/").is_none());
        assert!(agents.route("gpt-4o").is_none());
    }

    #[test]
    fn keeps_calls_claude_splits_or_makes_directly() {
        let body = json!({
            "model": "claude-plan/sonnet",
            "messages": [{"role": "user", "content": "Go"}],
            "tools": [
                {"type": "function", "function": {"name": "create"}},
                {"type": "function", "function": {"name": "finish"}},
            ],
        });
        let (_, turn) = crate::chat::parse(body.to_string().as_bytes()).unwrap();
        let said = |id: &str, name: &str, input: Value| {
            json!({"type": "assistant", "message": {"id": id, "content": [
                {"type": "tool_use", "name": name, "input": input},
            ]}})
            .to_string()
        };
        let one = json!({"message": "Here.", "tool_calls": [
            {"name": "create", "arguments": "{\"kind\":\"plan\"}"},
        ]});
        let none = json!({"message": "", "tool_calls": []});
        let result =
            json!({"type": "result", "is_error": false, "structured_output": none}).to_string();
        let lines = [
            said("a", "StructuredOutput", one.clone()),
            said("a", "finish", json!({"say": "Done"})),
            said("a", "StructuredOutput", none),
            // A retry after Claude Code refused the direct call repeats the work.
            said("b", "StructuredOutput", one),
            result,
        ];
        let reply = claude_reply(&lines, &turn).unwrap();
        assert_eq!(reply.text, "Here.");
        let calls: Vec<_> = reply
            .calls
            .iter()
            .map(|call| (call.name.as_str(), call.arguments.as_str()))
            .collect();
        assert_eq!(
            calls,
            [
                ("create", "{\"kind\":\"plan\"}"),
                ("finish", "{\"say\":\"Done\"}")
            ]
        );
    }

    #[test]
    fn sorts_app_errors() {
        assert_eq!(
            classify("Error: Not logged in. Run `codex login`"),
            Failure::SignedOut
        );
        assert_eq!(
            classify("Claude AI usage limit reached|1700000000"),
            Failure::Limit
        );
        assert_eq!(classify("Prompt is too long"), Failure::TooLong);
        assert_eq!(classify("something odd"), Failure::Failed);
    }
}
