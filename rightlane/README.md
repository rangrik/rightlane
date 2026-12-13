# Right Lane

Right Lane is a personal build of [Zephium](https://github.com/zephium-browser/zephium),
an open-source browser under the MPL-2.0 license. This folder holds everything
that makes Right Lane different, so upstream fixes and features can be merged
with as few conflicts as possible.

## Where our changes live

| What                                                                           | Where                                                                                                                                                                             | Touches upstream files?        |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Name, bundle ID, window title, updater endpoint                                | `rightlane/tauri.rightlane.json`, merged over `desktop/tauri.conf.json` at build time                                                                                             | No                             |
| Logo and icons                                                                 | `rightlane/icons/`, source in `rightlane/logo-src/`                                                                                                                               | No                             |
| Wordmark (new tab, onboarding, About), welcome tagline and DMG background      | `rightlane/brand/`; the wordmark and tagline are copied in by `apply-branding.sh`, the DMG background is set by `bundle.macOS.dmg.background` in `rightlane/tauri.rightlane.json` | No                             |
| App name in menus, interface text, permission prompts and the in-app logo tile | `rightlane/scripts/apply-branding.sh`, run by the release build on its own checkout only                                                                                          | No (edits are never committed) |
| Release builds                                                                 | `.github/workflows/rightlane-release.yml`                                                                                                                                         | No                             |
| Weekly upstream sync                                                           | `.github/workflows/rightlane-sync-upstream.yml`, last synced commit in `rightlane/UPSTREAM`                                                                                       | No                             |
| Work on your Claude and ChatGPT plans                                          | `crates/rightlane-bridge/` and `desktop/src/rightlane.rs`                                                                                                                         | Three lines, listed below      |
| Arc-style sidebar (Essentials on top, spaces at the foot)                      | `RightLaneEssentials.svelte`, `RightLaneSpaceStrip.svelte`                                                                                                                        | Two files, listed below        |
| Keychain items named Right Lane, not Zephium                                   | `crates/rightlane-keychain/` and `desktop/src/rightlane.rs`                                                                                                                       | Seven lines, listed below      |
| Comments on page text                                                          | `frame/src/features/comments/`, `desktop/src/rightlane_comments.rs`                                                                                                               | Small edits, listed below      |
| Notes as a writing space (tables, callouts, daily notes, outline…)             | `frame/src/features/notes/{lib,components,tests}/rightlane/`                                                                                                                      | Small edits, listed below      |

| Previews on Work cards for tabs and imported files | `crates/rightlane-previews/`, `desktop/src/media/rightlane_previews.rs`, `crates/zephium-app/src/shell/tab_previews/rightlane_work.rs`, `frame/src/shared/ipc/rightlane.ts`, `frame/src/features/work/lib/rightlane-previews.ts`, `frame/src/features/work/components/cards/rightlane/` | Small edits, listed below |
| Code changes for features | Small, focused commits; list each one below | Yes, kept to a minimum |

Rules of thumb:

1. Prefer adding a file over editing an upstream file.
2. When an upstream file must change, keep the edit small and add it to the list below.
3. Never reformat or reorder upstream code.
4. Keep edits to upstream files small, because each sync applies upstream's diff on top of them.

### Upstream files we edit

**No sign-in.** Right Lane has no Zephium account. Upstream already handles an
account that is "unavailable" (the toolbar, new tab page, settings card, Work
menu and model picker all hide their sign-in parts), so we just never start
the account service and remove the two entry points that ignore that state.

| File                                                       | Change                                                                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `desktop/src/account.rs`                                   | `RIGHTLANE_NO_ACCOUNT` makes `install` return before the account service starts, so no account server or keychain entry is touched |
| `desktop/src/lib.rs`                                       | Drops the "Account…" item from the profile menu                                                                                    |
| `frame/messages/en.json`                                   | Two profile texts no longer mention an account                                                                                     |
| `frame/src/features/settings/lib/settings-model.ts`        | Hides the Account page from Settings and its search (`account: () => false`)                                                       |
| `frame/src/features/settings/tests/settings-model.test.ts` | Expects Account to stay hidden                                                                                                     |

To bring sign-in back, set `RIGHTLANE_NO_ACCOUNT` to `false` and revert the other three.

**Work on your plans.** Starts the subscription bridge (see below).

| File                                    | Change                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `desktop/src/lib.rs`                    | `mod rightlane;` and `rightlane::install();` after `work_models::install(app);`                                    |
| `desktop/Cargo.toml`                    | Adds the `rightlane-bridge` dependency                                                                             |
| `Cargo.lock`                            | The `rightlane-bridge` entry. If a sync clashes here, run `cargo update -p rightlane-bridge`                       |
| `crates/zephium-app/src/work_models.rs` | On a custom server, Automatic for pages and quick tasks follows the Work model; an empty model list is asked again |

**Search in Work.** Google hides where its results lead, so Work searches
DuckDuckGo when the person's engine is Google. The address bar is unchanged.
Drop this once upstream reads Google's results again.

| File                                                              | Change                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `desktop/src/work_lead_run.rs`                                    | `search_backend` swaps Google for DuckDuckGo                              |
| `crates/zephium-agentic/src/provider_transport/browser_search.rs` | Asks DuckDuckGo for results without ads, which crowd out the first result |

**Arc-style sidebar.** Kept sites (Essentials) sit at the top of the full-width
column, under the address field, and the spaces are a row of marks at its foot
beside the profile button, with a "+" for a new space. Right-click the current
space to edit it. The compact rail, Work and private windows keep Zephium's layout.
Our own files: `frame/src/app/browser/RightLaneEssentials.svelte` and
`frame/src/features/tabs/components/RightLaneSpaceStrip.svelte` (with its test in
`frame/src/features/tabs/tests/`).

| File                                                  | Change                                                                                                                                                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frame/src/app/browser/Shell.svelte`                  | Two imports, the `arcSidebar` flag, `RightLaneEssentials` above `SidebarBody`, and an `{:else if arcSidebar}` dock that holds the space strip. Upstream's own dock is left untouched below it |
| `frame/src/features/tabs/index.ts`                    | Exports `RightLaneSpaceStrip`                                                                                                                                                                 |
| `frame/src/app/browser/tests/Shell.component.test.ts` | The Essentials activation test walks the one top grid instead of the dock row and stack                                                                                                       |

To go back to Zephium's layout, set `arcSidebar` to `false` in `Shell.svelte`.

**Plans in onboarding.** The AI step offers "Your Claude or ChatGPT plan"
first; choosing it makes the plan's model (Claude Opus when Claude Code is
signed in) lead Work. Its logic and English text live in
`frame/src/features/onboarding/lib/plans.ts`.

| File                                                             | Change                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| `frame/src/features/onboarding/lib/minds.ts`                     | Adds `"plan"` to `Mind`                                            |
| `frame/src/features/onboarding/components/steps/Models.svelte`   | Looks for plan models and lists the plan card first                |
| `frame/src/features/onboarding/components/Onboarding.svelte`     | Passes the profile and plans, and chooses the lead model on finish |
| `frame/src/app/onboarding/tests/OnboardingApp.component.test.ts` | Mocks for plan models, and a test for the plan choice              |

**CI in a SHA-256 repo.** Upstream's provenance checks compare vendored files
to SHA-1 Git blob IDs. `xtask/src/rightlane_git.rs` runs `git hash-object`
from outside the repository so it always hashes with SHA-1.

| File                              | Change                                                              |
| --------------------------------- | ------------------------------------------------------------------- |
| `xtask/src/main.rs`               | `mod rightlane_git;`, and the Tauri fixture check hashes through it |
| `xtask/src/adblock_provenance.rs` | `git_blob` hashes through `rightlane_git`                           |

**Keychain names.** Model keys and connection secrets are saved in the login
Keychain as `app.rightlane.agent-provider.*` and `app.rightlane.connection.*`
instead of `app.zephium.*`, so macOS prompts name Right Lane. On launch, the
release app (`app.rightlane` only) moves any items older builds saved under the
Zephium names, keeping each account and secret. Reading an item another build
made asks for the Mac password once; the moved item belongs to the running app.
A test in `crates/rightlane-keychain` fails if a sync brings a Zephium name back.

| File                                                         | Change                                                                                                                                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/zephium-agentic/src/provider_transport/lead/keys.rs` | One line at the top of the macOS `read_once`, `write`, `delete` and `present` maps `app.zephium.` to `app.rightlane.` (not in `read`, whose 40 ms retry upstream's boundary check compares word for word) |
| `crates/zephium-agentic/src/provider_transport.rs`           | `MACOS_OPENAI_KEYCHAIN_SERVICE` and `MACOS_TYPESAFE_KEYCHAIN_SERVICE` use `app.rightlane.`                                                                                                                |
| `crates/zephium-mcp/src/keychain.rs`                         | The macOS connection service name uses `app.rightlane.connection.`                                                                                                                                        |
| `desktop/Cargo.toml`, `Cargo.lock`                           | The `rightlane-keychain` dependency. If a sync clashes in the lock, run `cargo update -p rightlane-keychain`                                                                                              |

Windows keeps Zephium's names, because its credential store only accepts them.

**Open files from Work.** Upstream stores each Media & Files item under its
digest with no extension and hands that path to the OS, so "Open file" on a
PDF or Markdown note does nothing on a Mac. We open a copy under the file's
own name instead (only for known document and picture types, so nothing
becomes runnable), kept a week in `$TMPDIR/Right Lane Files`. Text that no
app claims, such as Markdown on a stock Mac, opens in the default text editor.
The logic lives in `desktop/src/rightlane/open_file.rs`.

| File                   | Change                                                                         |
| ---------------------- | ------------------------------------------------------------------------------ |
| `desktop/src/media.rs` | `media_open` calls `rightlane::open_file::open` with upstream's `open_with_os` |

**Plan models in the picker.** The bridge names each model and gives its
context; Work shows the plans under their own headings.

| File                                                            | Change                                                                                                                                                                                                                       |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/zephium-agentic/src/provider_transport/lead/listing.rs` | A custom server's `name` and `context_length` are read (the id stands in when they are missing), plus a test                                                                                                                 |
| `frame/src/features/work/components/bar/ModelPicker.svelte`     | Rows of a custom server are split by `byPlan` from `frame/src/features/work/lib/rightlane-plans.ts`, each plan under a heading; the chip shows the plan's mark                                                               |
| `frame/src/features/work/components/bar/ModelCard.svelte`       | The card says "Claude plan · 200K context" for a plan model, with its mark. Also fixes an upstream bug: the "Its own pace" note used the class `fixed`, which Tailwind turns into `position: fixed`, so it sat over the tile |

The look test `frame/src/features/work/tests/PlanPickerLook.component.test.ts` is ours too.

**Ask on Cmd+E.** An extension may claim Cmd+E for itself (Claude's does),
and only shortcuts in the menu bar outrank an extension's.

| File                 | Change                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `desktop/src/lib.rs` | "Ask Zephium" (`tool.ai`) is in the Window menu, above Notes, and the menu test expects it |

`apply-branding.sh` renames that command to "Ask Right Lane" at build time.

**Comments.** A Comments side tool for commenting on text you select in a page
(see below). Nearly all of it is new files; these edits plug it in.

| File                                                                                                                     | Change                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/zephium-ipc/src/lib.rs`                                                                                          | `ToolKind::Comments`                                                                                                                                                                          |
| `crates/zephium-core/src/commands.rs`                                                                                    | The `tool.comments` command (⇧⌘A, "Comment on Selection"), in the Notes feature switch, and its test                                                                                          |
| `desktop/src/lib.rs`                                                                                                     | `mod rightlane_comments;`, its two commands in `collect_commands!`, `rightlane_comments::install` after `page_assist::install`, `tool.comments` in the tool dispatch list and the Window menu |
| `desktop/src/overlay.rs`                                                                                                 | `ToolKind::Comments => "tool.comments"`                                                                                                                                                       |
| `frame/src/shared/ipc/bindings.ts`                                                                                       | Generated: `ToolKind` and the two `rightlaneComment*` commands                                                                                                                                |
| `frame/src/session/tools.svelte.ts`                                                                                      | `"comments"` tool kind; its shortcut takes the selection instead of closing the tool                                                                                                          |
| `frame/src/features/tools/components/tool-views.ts`                                                                      | The tool's entry                                                                                                                                                                              |
| `frame/src/features/dock/lib/dock-tools.ts`, `frame/src/features/dock/components/ToolShelf.svelte`                       | Comments on the tool shelf after Notes, shown when Notes is on                                                                                                                                |
| `frame/src/domain/preferences/preferences.svelte.ts`                                                                     | `tool.comments` belongs to Notes, mirroring `feature_of`                                                                                                                                      |
| `frame/src/domain/resources/tasks.svelte.ts`                                                                             | `TaskInput.description`, so a task can be created with its text in one step                                                                                                                   |
| `frame/architecture.config.js`                                                                                           | The tools feature may load the comments feature                                                                                                                                               |
| `frame/messages/en.json`                                                                                                 | `tool_comments*` and `comments_*` strings, appended at the end                                                                                                                                |
| `frame/src/features/dock/tests/ToolShelf.component.test.ts`, `frame/src/app/browser/tests/SidebarLook.component.test.ts` | Expect Comments on the shelf                                                                                                                                                                  |

**Notes.** Tables, callouts, highlights, `#tags`, folding, moving blocks,
"/page", daily notes, Jump (⌘J), the outline, the full-page and full-width
layouts, back and forward, and word counts (see "Notes" below). Our own files
live in `rightlane/` folders under `frame/src/features/notes/lib`,
`components` and `tests`; upstream's Markdown reader and writer call into
`lib/rightlane/markdown.ts` through one hook each.

| File                                                           | Change                                                                                                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `frame/src/features/notes/lib/markdown/lexer.ts`               | Adds the `==highlight==` token                                                                                                                                                 |
| `frame/src/features/notes/lib/markdown/parse.ts`               | `parseBlock` before upstream's block switch, `parseInline` in its inline fallback                                                                                              |
| `frame/src/features/notes/lib/markdown/serialize.ts`           | `writeBlock` in the block fallback, `markDelimiter` for the highlight                                                                                                          |
| `frame/src/features/notes/lib/markdown/schema.ts`              | Appends `rightlaneSchemaExtensions()`                                                                                                                                          |
| `frame/src/features/notes/lib/editor/marks.ts`                 | Highlight in the formatting bar                                                                                                                                                |
| `frame/src/features/notes/components/editor/NoteEditor.svelte` | Our behaviour extension and CSS, the extra `/` commands, "/page", tag clicks, the table bar, and blur handling that waits for the render that caused it                        |
| `frame/src/features/notes/components/NoteView.svelte`          | Passes `ontag`                                                                                                                                                                 |
| `frame/src/features/notes/components/NotesPage.svelte`         | The bar's list toggle, back/forward, Jump, Today and outline buttons, Full Width in the note menu, ⌘\ ⌘J ⌥⌘T, the daily header, the outline, the word count and the layout CSS |
| `frame/src/features/notes/tests/editor-shortcuts.test.ts`      | Expects the highlight's hint                                                                                                                                                   |
| `frame/messages/en.json`                                       | `rightlane_note_*` strings, appended at the end                                                                                                                                |

**In-app updates.** Upstream turns the updater on only for the `app.zephium`
bundle ID; everything else says "Updates are off in development builds".

| File                     | Change                                                                  |
| ------------------------ | ----------------------------------------------------------------------- |
| `desktop/src/updates.rs` | `supported_identity` also accepts `app.rightlane`, and its test says so |

## Comments on page text

Select text on a web page and press ⇧⌘A (or open Comments from the tool shelf).
The passage is attached to the composer; write your thought and press ⌘↩.
Each page's comments are kept in one Markdown note, "Comments on {page title}",
in your Notes folder, so they work offline, show up in Notes search, and can be
edited there. Clicking a passage scrolls the page back to it and highlights it.

- ⌥⌘↩ (Note) adds the passage and your words to the page's running
  "Highlights from {title}" note instead of saving a comment.
- ⇧⌘↩ (Task) makes an Inbox task with the passage in its description and a
  link back to the page.
- Hover a comment for Make note, Make task, Edit, Copy and Delete. "Select"
  picks several comments to turn into one note or one task.

Notes are matched by their `Source:` line and title prefix, so keep the
"Comments on" and "Highlights from" prefixes if you rename them. Reading the
selection uses the same page reader as Ask, so it is off on sensitive sites
(banks, health, government) and when AI is turned off in Settings; you can
still write a comment without a passage there. Files opened from Work open in
other apps today, so they can't be commented on yet; `SelectionProvider` in
`frame/src/features/comments/lib/page-source.ts` is the hook for an in-app
file preview.

## Notes

The Notes page (Window > Notes, then Open Notes) is meant for long writing,
not only quick notes. Everything stays a plain Markdown file in your notes
folder, so it opens the same in Obsidian or any other editor.

- **Full page:** ⌘\ (or the sidebar button) hides the note list. "Full Width"
  in the note's ⋯ menu drops the reading measure. Both are remembered.
- **Outline:** the note's headings sit to its right when there is room (the
  list button in the bar hides it). Click one to jump there.
- **Folding:** hover a heading and click the chevron in its margin to fold its
  section. Folding is a view only; the file is unchanged.
- **Daily notes:** the calendar button (⌥⌘T) opens today's note, titled
  `YYYY-MM-DD`, making it if needed. Its header steps to the days either side.
- **Jump:** ⌘J (or the search button) finds a note by title or text, or makes one.
- **Back and forward** step through the notes you opened.
- **Blocks:** type `/` for Table, Note/Tip/Warning callout, Highlight and New
  page. "New page" links a new note and opens it. In a table, Tab and Enter
  move between cells and add rows at the end, ⌘↩ leaves the table, and a bar
  over it adds, aligns and deletes rows and columns.
- **Markdown it writes:** tables as GitHub tables (padded so they read well
  as text), callouts as `> [!tip] Title`, highlights as `==text==` (⌥⌘Y).
  A table inside a list or quote stays as written.
- **Tags:** any `#word` is a tag; clicking it searches for notes that carry it.
- **Move a block:** ⌥⇧↑ and ⌥⇧↓ move the current paragraph, heading, table
  or list item past its neighbour.
- The bar shows the word count, and the reading time from 250 words.

Images are not shown yet: the app's content policy only allows its own
pictures, so `![](…)` stays as written.

**Previews on Work cards.** A tab added to Work shows the page as the browser
last drew it, refreshed while the card is on screen. It reuses the tab
switcher's bounded capture and in-memory cache, only for tabs in the focused
window's profile and space, and nothing is written to disk. An imported PDF
shows its first page (drawn by macOS's PDF renderer, kept in the media
thumbnail cache); a Markdown or text file shows its first lines; anything else
shows its type on a plate. Our two commands (`rightlane_work_tab_preview`,
`rightlane_media_preview`) are routed beside the generated bindings, so
`bindings.ts` never changes; list any new one in `COMMANDS` there. Windows has no PDF picture and keeps the plate.

| File                                                        | Change                                                                                                     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `crates/zephium-app/src/api.rs`                             | Adds `Command::RightlaneWorkTabPreview`                                                                    |
| `crates/zephium-app/src/shell/mod.rs`                       | Handles that command                                                                                       |
| `crates/zephium-app/src/shell/tab_previews.rs`              | `mod rightlane_work;`, and a page is captured when it finishes loading on macOS too, because Work hides it |
| `desktop/src/media.rs`                                      | `pub(crate) mod rightlane_previews;`                                                                       |
| `desktop/src/lib.rs`                                        | Routes the two commands in `COMMANDS` to our handler, the rest to the generated one                        |
| `desktop/Cargo.toml`, `Cargo.lock`                          | The `rightlane-previews` dependency                                                                        |
| `frame/src/features/work/lib/canvas-model.ts`               | `rightlane?: { tab?; resource? }` on `CanvasItem`                                                          |
| `frame/src/features/work/lib/project-environment.ts`        | Sets it for tab and file cards                                                                             |
| `frame/src/features/work/lib/card-size.ts`                  | Tab cards are tall enough for their page                                                                   |
| `frame/src/features/work/components/cards/TabCard.svelte`   | Shows `TabPreview` as the hero                                                                             |
| `frame/src/features/work/components/cards/MediaCard.svelte` | Wraps the file body in `FilePreview`                                                                       |

## Work on your Claude and ChatGPT plans

Work can run on the Claude and ChatGPT plans you already pay for, through the
Claude Code (`claude`) and Codex (`codex`) apps signed in on your Mac. No API
keys are involved.

How it works: when Right Lane starts, it serves a small local endpoint on
`http://127.0.0.1:47821/v1` (the next free port up to 47830) and sets it as
Work's custom endpoint in Settings → AI, unless you already set your own. Work
treats it like Ollama or LM Studio. Each model call runs `claude -p` or
`codex exec` once, with their own tools, MCP servers and sessions turned off,
and for Claude your hooks and CLAUDE.md too,
and turns the answer back into text and tool calls for Work.

Models appear in the picker under "Claude subscription" (Claude Fable, Opus,
Sonnet and Haiku) and "ChatGPT subscription" (the models Codex lists for your
plan, newest first). Behind the names, their ids are `claude-plan/<alias>` and
`chatgpt-plan/<model>`. An app that is not installed or not signed in is left out. To set it up once:

```
npm install -g @anthropic-ai/claude-code @openai/codex   # or their own installers
claude        # sign in with your Claude account, then quit
codex login   # sign in with ChatGPT
```

Things to know:

- API-key variables (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY` and the like) are
  removed from the apps' environment, so calls use your plan, never an API account.
- Anthropic counts `claude -p` as programmatic use. Depending on your plan it
  draws from your plan's limits or its monthly Agent SDK credit. Codex calls use
  your ChatGPT plan's Codex limits.
- When a plan's limit is reached, Work shows it as a rate limit.
- Calls are slower to start than a direct API (each one starts the app), and
  answers arrive whole rather than word by word.
- Work's web search still needs an OpenAI key or a model with built-in search.
- Only this Mac can reach the endpoint. Requests from web pages are refused.

## Syncing with Zephium

This repo started from a one-commit snapshot of Zephium and uses SHA-256 git
object IDs, so it shares no history with Zephium and `git merge upstream/main`
does not work. Instead, `rightlane/UPSTREAM` records the Zephium commit we
last synced, and new upstream work arrives as a diff from that commit.

The **Right Lane upstream sync** workflow does this every Monday (or on demand
from the Actions tab). It opens a pull request named "Sync with Zephium
upstream". If a hunk clashes with one of our edits, it is left as a `.rej` file
in the PR. Fix those by hand, delete the `.rej` files, then merge.

To sync by hand:

```
git clone https://github.com/zephium-browser/zephium.git /tmp/zephium
base="$(cat rightlane/UPSTREAM)"
git -C /tmp/zephium diff --binary "$base" origin/main | git apply --reject
git -C /tmp/zephium rev-parse origin/main > rightlane/UPSTREAM
```

For the workflow to push upstream's own workflow changes, add a `SYNC_TOKEN`
repo secret: a fine-grained personal access token scoped to this repo with
Contents, Pull requests and Workflows set to read and write. Also turn on
Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests".

## Building a release

Actions > **Right Lane release** > Run workflow. When it finishes, the DMG is on
the [Releases page](https://github.com/rangrik/rightlane/releases/latest).
Pushing a tag that starts with `rl-` does the same.

The app version is Zephium's version plus the build number, for example
`1.0.5-rl.12`, so every build is newer than the one before and the installed
app offers it under Settings > About. Release tags look like `rl-1.0.5-12`.
Pre-releases are skipped by the in-app updater, which only reads the latest
full release.

## In-app updates

Each release also publishes `RightLane-macOS-arm64.app.tar.gz`, its `.sig` and
`latest.json`. The app checks
`https://github.com/rangrik/rightlane/releases/latest/download/latest.json`,
downloads a newer build in the background, checks its signature against the
`plugins.updater.pubkey` in `rightlane/tauri.rightlane.json`, and installs it
when you relaunch or quit.

The signing key is Right Lane's own, not Zephium's. It lives in two secrets:

| Secret                               | What it is                                                                |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | The private key from `pnpm tauri signer generate` (the whole file's text) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Its password                                                              |

Keep a copy of the private key and password outside GitHub. If they are lost,
generate a new pair, put the new public key in `rightlane/tauri.rightlane.json`,
and install the next build from its DMG by hand once; installed apps only
accept updates signed with the key they were built with.

## Apple signing secrets

Add these under Settings > Secrets and variables > Actions. Every release is
signed with Developer ID and notarized, and the release workflow fails if any
of them is missing.

| Secret                       | What it is                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `APPLE_CERTIFICATE`          | Your **Developer ID Application** certificate exported from Keychain as .p12, then base64: `base64 -i cert.p12 \| pbcopy` |
| `APPLE_CERTIFICATE_PASSWORD` | The password you set when exporting the .p12                                                                              |
| `APPLE_SIGNING_IDENTITY`     | The certificate's full name, for example `Developer ID Application: Your Name (TEAMID1234)`                               |
| `APPLE_TEAM_ID`              | Your 10-character team ID                                                                                                 |
| `APPLE_API_ISSUER`           | App Store Connect API issuer ID (Users and Access > Integrations > App Store Connect API)                                 |
| `APPLE_API_KEY`              | The API key's key ID                                                                                                      |
| `APPLE_API_KEY_CONTENT`      | The full text of the downloaded `AuthKey_XXXX.p8` file                                                                    |

## Data and identity

Right Lane uses the bundle ID `app.rightlane`, so it keeps its own profile and
can sit next to Zephium on the same Mac. Zephium's built-in updater only runs
for the `app.zephium` bundle ID, so Right Lane never updates itself into Zephium.

## Building on your Mac

```
rightlane/scripts/apply-branding.sh
cd desktop && pnpm tauri build --bundles app --config "$(jq -c . ../rightlane/tauri.rightlane.json)"
cd .. && git checkout -- frame desktop   # drop the branding edits again
```

## Logo

The icon is "Current": a glowing bead riding one gold line through teal
ripples, so the noise flows around you while you stay on your path. The SVG
source and its generator are in `rightlane/logo-src/`. To change the icon,
edit the SVG, re-render the files in `rightlane/icons/`, and commit both.

## Wordmark, tagline and installer background

Everything lives in `rightlane/brand/`:

- `wordmark.svg` and `wordmark.ts`: "RIGHT LANE" in Inter Display Medium,
  turned into outlines by `make-wordmark.py` (see its header for how to run
  it). The build copies them over Zephium's wordmark, which the new tab,
  onboarding and the About page all draw.
- `tagline.txt`: the line under the name on the onboarding welcome screen
  (English only; other languages keep Zephium's).
- `dmg-background.jpg`: the DMG window, Zephium's sky and arrow with our
  wordmark. After changing the wordmark, re-render it from the repository
  root with `node rightlane/brand/render-dmg-background.mjs` (needs the
  frame's Playwright, `cd frame && pnpm install`) and commit the JPEG.
