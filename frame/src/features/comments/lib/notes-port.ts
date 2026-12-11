import { commands } from "$shared/ipc/bindings";
import type { NoteCall, NoteRecord, NoteResponse, NoteSummary } from "$shared/ipc/bindings";
import { observe } from "$shared/lib/observe";

const RESPONSE_DEADLINE_MS = 9000;

/** One profile-checked notes call. An unobserved outcome is
 *  `outcome_unknown`: the file may already be written, so a caller retries
 *  with the same request id rather than a new one. */
async function noteCall(profile: string, call: NoteCall): Promise<NoteResponse> {
  const result = await observe(
    Promise.resolve().then(() => commands.noteCall(profile, call)),
    RESPONSE_DEADLINE_MS,
  );
  if (result.state !== "received") return { kind: "error", error: "outcome_unknown" };
  const reply = result.value;
  if (reply.profile !== profile && reply.response.kind !== "error")
    return { kind: "error", error: "unavailable" };
  return reply.response;
}

export async function getNote(profile: string, id: string): Promise<NoteRecord | null> {
  const response = await noteCall(profile, { kind: "get", id });
  return response.kind === "record" ? response.record : null;
}

export async function findNotes(profile: string, search: string): Promise<NoteSummary[] | null> {
  const response = await noteCall(profile, {
    kind: "list",
    query: { search, trashed: false, after: null, limit: 20 },
  });
  return response.kind === "page" ? response.items : null;
}

/** Creates a note, retrying an unknown outcome with the same request so it is
 *  never written twice. */
export async function createNote(profile: string, markdown: string): Promise<NoteSummary | null> {
  const request_id = crypto.randomUUID();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await noteCall(profile, { kind: "create", request_id, markdown });
    if (response.kind === "applied") return response.summary;
    if (response.kind !== "error" || response.error !== "outcome_unknown") return null;
  }
  return null;
}

export type WriteResult =
  | { kind: "applied"; summary: NoteSummary }
  | { kind: "conflict"; current: NoteRecord }
  | { kind: "failed" };

export async function writeNote(
  profile: string,
  id: string,
  base_revision: string,
  markdown: string,
): Promise<WriteResult> {
  const request_id = crypto.randomUUID();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await noteCall(profile, {
      kind: "write",
      request_id,
      id,
      base_revision,
      markdown,
    });
    if (response.kind === "applied") return { kind: "applied", summary: response.summary };
    if (response.kind === "conflict") return { kind: "conflict", current: response.current };
    if (response.kind !== "error" || response.error !== "outcome_unknown") break;
  }
  return { kind: "failed" };
}
