//! A small HTTP/1.1 server on 127.0.0.1 with the two routes Work uses:
//! `GET /v1/models` and a streamed `POST /v1/chat/completions`.
//!
//! Only this computer can connect. Requests from web pages are refused: a page
//! cannot send the `Content-Type` this needs without a preflight the server
//! never answers, and any request carrying an `Origin` or a foreign `Host`
//! (DNS rebinding) is turned away.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use serde_json::json;
use tokio::io::{AsyncReadExt as _, AsyncWriteExt as _};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::Semaphore;

use crate::agents::Agents;
use crate::chat::{self, Failure};

const MAX_HEAD_BYTES: usize = 32 * 1024;
const MAX_BODY_BYTES: usize = 64 * 1024 * 1024;
const MAX_CONNECTIONS: usize = 32;
/// App calls running at once; more wait their turn.
const MAX_CALLS: usize = 4;
const READ_TIMEOUT: Duration = Duration::from_secs(30);
/// A comment line keeps Work's read timeout from firing while an app thinks.
const KEEPALIVE: Duration = Duration::from_secs(10);

pub(crate) struct State {
    agents: Agents,
    port: u16,
    connections: Semaphore,
    calls: Semaphore,
    next: AtomicU64,
}

impl State {
    pub(crate) fn new(agents: Agents, port: u16) -> Self {
        Self {
            agents,
            port,
            connections: Semaphore::new(MAX_CONNECTIONS),
            calls: Semaphore::new(MAX_CALLS),
            next: AtomicU64::new(1),
        }
    }
}

pub(crate) async fn serve(listener: TcpListener, state: Arc<State>) {
    loop {
        let Ok((stream, peer)) = listener.accept().await else {
            tokio::time::sleep(Duration::from_millis(100)).await;
            continue;
        };
        if !peer.ip().is_loopback() {
            continue;
        }
        let state = state.clone();
        tokio::spawn(async move {
            let Ok(_slot) = state.connections.try_acquire() else {
                return;
            };
            let _ = handle(stream, &state).await;
        });
    }
}

struct Request {
    method: String,
    path: String,
    host: Option<String>,
    origin: bool,
    json: bool,
    body: Vec<u8>,
}

async fn handle(mut stream: TcpStream, state: &State) -> std::io::Result<()> {
    let request = match tokio::time::timeout(READ_TIMEOUT, read_request(&mut stream)).await {
        Ok(Ok(request)) => request,
        Ok(Err(status)) => {
            return respond(&mut stream, status, &chat::error_body(Failure::BadRequest)).await
        }
        Err(_) => return Ok(()),
    };
    let allowed_hosts = [
        format!("127.0.0.1:{}", state.port),
        format!("localhost:{}", state.port),
    ];
    let host_ok = request.host.as_deref().is_some_and(|host| {
        allowed_hosts
            .iter()
            .any(|allowed| allowed.eq_ignore_ascii_case(host))
    });
    if !host_ok || request.origin {
        return respond(&mut stream, 403, &chat::error_body(Failure::BadRequest)).await;
    }
    match (request.method.as_str(), request.path.as_str()) {
        ("GET", "/v1/models") => {
            let models = state.agents.models().await;
            let data: Vec<_> = models
                .iter()
                .map(|model| {
                    let mut row = json!({
                        "id": model.id,
                        "object": "model",
                        "owned_by": owner(&model.id),
                        "name": model.name,
                    });
                    if let Some(context) = model.context {
                        row["context_length"] = context.into();
                    }
                    row
                })
                .collect();
            let body = json!({"object": "list", "data": data}).to_string();
            respond(&mut stream, 200, &body).await
        }
        ("POST", "/v1/chat/completions") if request.json => {
            completions(&mut stream, state, &request.body).await
        }
        ("POST", "/v1/chat/completions") => {
            respond(&mut stream, 415, &chat::error_body(Failure::BadRequest)).await
        }
        _ => respond(&mut stream, 404, &chat::error_body(Failure::BadRequest)).await,
    }
}

fn owner(id: &str) -> &'static str {
    if id.starts_with(crate::agents::CLAUDE_PREFIX) {
        "claude-code"
    } else {
        "codex"
    }
}

async fn completions(stream: &mut TcpStream, state: &State, body: &[u8]) -> std::io::Result<()> {
    let (model, turn) = match chat::parse(body) {
        Ok(parsed) => parsed,
        Err(failure) => return respond(stream, 400, &chat::error_body(failure)).await,
    };
    let Some((family, app, name)) = state.agents.route(&model) else {
        let body = json!({"error": {"code": "model_not_found", "message": "Unknown model."}});
        return respond(stream, 404, &body.to_string()).await;
    };
    stream
        .write_all(
            b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n: rightlane\n\n",
        )
        .await?;
    let id = format!("rl{}", state.next.fetch_add(1, Ordering::Relaxed));
    let call = async {
        let _slot = state.calls.acquire().await.map_err(|_| Failure::Failed)?;
        state.agents.run(family, &app, &name, &turn).await
    };
    tokio::pin!(call);
    let mut ticker = tokio::time::interval(KEEPALIVE);
    ticker.tick().await;
    let outcome = loop {
        tokio::select! {
            outcome = &mut call => break outcome,
            _ = ticker.tick() => {
                // A failed write means Work hung up: dropping `call` stops the app.
                stream.write_all(b": working\n\n").await?;
            }
        }
    };
    match outcome {
        Ok(reply) => {
            for event in chat::reply_events(&id, &model, &reply) {
                stream.write_all(event.as_bytes()).await?;
            }
        }
        Err(failure) => {
            stream
                .write_all(chat::error_event(failure).as_bytes())
                .await?
        }
    }
    stream.shutdown().await
}

async fn read_request(stream: &mut TcpStream) -> Result<Request, u16> {
    let mut buffer = Vec::with_capacity(4096);
    let head_end = loop {
        let mut chunk = [0u8; 4096];
        let read = stream.read(&mut chunk).await.map_err(|_| 400u16)?;
        if read == 0 {
            return Err(400);
        }
        buffer.extend_from_slice(&chunk[..read]);
        if let Some(end) = find(&buffer, b"\r\n\r\n") {
            break end;
        }
        if buffer.len() > MAX_HEAD_BYTES {
            return Err(431);
        }
    };
    let head = std::str::from_utf8(&buffer[..head_end]).map_err(|_| 400u16)?;
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or_default().split(' ');
    let method = first.next().unwrap_or_default().to_owned();
    let path = first.next().unwrap_or_default().to_owned();
    let mut host = None;
    let mut origin = false;
    let mut json = false;
    let mut length = 0usize;
    for line in lines {
        let Some((name, value)) = line.split_once(':') else {
            return Err(400);
        };
        let value = value.trim();
        match name.trim().to_ascii_lowercase().as_str() {
            "host" => host = Some(value.to_owned()),
            "origin" => origin = true,
            "content-type" => {
                json = value
                    .split(';')
                    .next()
                    .is_some_and(|kind| kind.trim().eq_ignore_ascii_case("application/json"))
            }
            "content-length" => length = value.parse().map_err(|_| 400u16)?,
            "transfer-encoding" => return Err(501),
            _ => {}
        }
    }
    if length > MAX_BODY_BYTES {
        return Err(413);
    }
    let mut body = buffer[head_end + 4..].to_vec();
    if body.len() > length {
        return Err(400);
    }
    let mut rest = vec![0u8; length - body.len()];
    stream.read_exact(&mut rest).await.map_err(|_| 400u16)?;
    body.extend_from_slice(&rest);
    Ok(Request {
        method,
        path,
        host,
        origin,
        json,
        body,
    })
}

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

async fn respond(stream: &mut TcpStream, status: u16, body: &str) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        413 => "Payload Too Large",
        415 => "Unsupported Media Type",
        431 => "Request Header Fields Too Large",
        501 => "Not Implemented",
        _ => "Error",
    };
    let head = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(head.as_bytes()).await?;
    stream.write_all(body.as_bytes()).await?;
    stream.shutdown().await
}
