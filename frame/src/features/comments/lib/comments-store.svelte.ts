import {
  appendToNote,
  extractNote,
  parse,
  sameComment,
  searchWords,
  serialize,
  sourceOf,
  now,
  type Comment,
  type CommentSource,
} from "./format";
import { createNote, findNotes, getNote, writeNote } from "./notes-port";
import type { NoteRecord } from "$shared/ipc/bindings";

export type LoadState = "idle" | "loading" | "ready" | "failed";

/** The note-title prefixes, given by the view so they translate. */
export type Titles = { comments: string; notes: string; highlights: string };

type Change = (comments: Comment[]) => Comment[] | null;

/** Finds the note that holds `source`'s comments, if one exists, by its
 *  `Source:` line rather than its name, so renaming the note is safe. A note
 *  whose title starts with `prefix` is preferred when several share a source. */
async function findSourceNote(
  profile: string,
  source: CommentSource,
  prefix: string,
): Promise<NoteRecord | null | undefined> {
  const words = searchWords(source.key);
  if (!words) return null;
  const found = await findNotes(profile, words);
  if (!found) return undefined;
  const near = found.filter((summary) => summary.preview.includes(source.key.slice(0, 120)));
  const ordered = [
    ...near.filter((summary) => summary.title.startsWith(prefix)),
    ...near.filter((summary) => !summary.title.startsWith(prefix)),
  ].slice(0, 6);
  for (const summary of ordered) {
    const record = await getNote(profile, summary.id);
    if (!record) continue;
    if (
      record.summary.title.startsWith(prefix) &&
      sourceOf(record.markdown) === source.key &&
      record.summary.editable
    )
      return record;
  }
  return null;
}

/** One source's comments, read from and written to its note. Every change is
 *  written whole against the revision it read; a note changed elsewhere in the
 *  meantime is read again and the change applied to that. */
export class CommentsStore {
  readonly profile: string;
  readonly source: CommentSource;
  readonly titles: Titles;
  state = $state<LoadState>("idle");
  comments = $state.raw<Comment[]>([]);
  noteId = $state<string | null>(null);
  #record: NoteRecord | null = null;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(profile: string, source: CommentSource, titles: Titles) {
    this.profile = profile;
    this.source = source;
    this.titles = titles;
  }

  async load(): Promise<void> {
    this.state = "loading";
    const record = await findSourceNote(this.profile, this.source, this.titles.comments);
    if (record === undefined) {
      this.state = "failed";
      return;
    }
    this.#accept(record);
    this.state = "ready";
  }

  #accept(record: NoteRecord | null) {
    this.#record = record;
    this.noteId = record?.summary.id ?? null;
    this.comments = record ? (parse(record.markdown)?.comments ?? []) : [];
  }

  /** Runs changes one at a time, so two quick saves never race each other. */
  #serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(work, work);
    this.#queue = next.catch(() => {});
    return next;
  }

  #apply(change: Change): Promise<boolean> {
    return this.#serial(async () => {
      let record = this.#record;
      for (let attempt = 0; attempt < 3; attempt++) {
        const current = record ? (parse(record.markdown)?.comments ?? []) : [];
        const next = change(current);
        if (!next) return false;
        const markdown = serialize(this.source, next, this.titles.comments);
        if (!record) {
          const summary = await createNote(this.profile, markdown);
          if (!summary) return false;
          this.#accept({ summary, markdown });
          return true;
        }
        const result = await writeNote(
          this.profile,
          record.summary.id,
          record.summary.revision,
          markdown,
        );
        if (result.kind === "applied") {
          this.#accept({ summary: result.summary, markdown });
          return true;
        }
        if (result.kind === "failed") return false;
        record = result.current;
        this.#accept(record);
      }
      return false;
    });
  }

  add(quote: string, body: string): Promise<boolean> {
    const comment: Comment = { quote, body: body.trim(), at: now() };
    return this.#apply((comments) => [...comments, comment]);
  }

  edit(target: Comment, body: string): Promise<boolean> {
    return this.#apply((comments) => {
      const index = comments.findIndex((comment) => sameComment(comment, target));
      if (index < 0) return null;
      const next = [...comments];
      next[index] = { ...target, body: body.trim() };
      return next;
    });
  }

  remove(target: Comment): Promise<boolean> {
    return this.#apply((comments) => {
      const index = comments.findIndex((comment) => sameComment(comment, target));
      if (index < 0) return null;
      return comments.filter((_, at) => at !== index);
    });
  }

  /** Puts back a comment that was just deleted, where it was. */
  restore(comment: Comment, index: number): Promise<boolean> {
    return this.#apply((comments) => {
      const next = [...comments];
      next.splice(Math.min(index, next.length), 0, comment);
      return next;
    });
  }

  /** A new note holding `chosen` comments. Resolves to its id. */
  async makeNote(chosen: Comment[]): Promise<string | null> {
    const summary = await createNote(
      this.profile,
      extractNote(this.source, chosen, this.titles.notes),
    );
    return summary?.id ?? null;
  }

  /** Adds a passage and what was said about it to the source's running
   *  highlights note, creating it on first use. Resolves to its id. */
  async addToHighlights(comment: Comment): Promise<string | null> {
    return this.#serial(async () => {
      const found = await findSourceNote(this.profile, this.source, this.titles.highlights);
      if (found === undefined) return null;
      if (!found) {
        const summary = await createNote(
          this.profile,
          extractNote(this.source, [comment], this.titles.highlights),
        );
        return summary?.id ?? null;
      }
      let record: NoteRecord = found;
      for (let attempt = 0; attempt < 3; attempt++) {
        const result = await writeNote(
          this.profile,
          record.summary.id,
          record.summary.revision,
          appendToNote(record.markdown, comment),
        );
        if (result.kind === "applied") return result.summary.id;
        if (result.kind === "failed") return null;
        record = result.current;
      }
      return null;
    });
  }
}
