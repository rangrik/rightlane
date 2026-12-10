# Right Lane prototype

A clickable version of the Right Lane safety net (Margin, Catch, Echo, Bank,
Brief, Desk, Where was I, Park, Rough day, Loose ends, Shutdown and Start here)
running on sample data, outside the browser. It is built from the same code the
browser will use, so the parts that work here move into the app as they are.

## Run it

```
pnpm install --frozen-lockfile
pnpm --dir frame run i18n
pnpm --dir frame exec vite --config vite.rightlane-prototype.config.ts
```

Then open http://localhost:1430/rightlane-prototype.html. To build a static copy
into `frame/dist/rightlane-prototype/`:

```
pnpm --dir frame exec vite build --config vite.rightlane-prototype.config.ts
```

Sample data is kept in the browser's local storage. "Reset sample data" in the
Try it panel starts over. Answers are canned; nothing is sent anywhere.

## What moves into the app, and what stays behind

| Part                                                                                                                             | Where                                                                                                                    | In the app                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Records, rules and the store: catch reading, Echo ranking, quote anchors, prompt building, Where was I, Bare minimum, Bank files | `frame/src/domain/rightlane/`                                                                                            | Kept. The store talks to a `RightLanePort`; the app gives it a native one. |
| Views: Margin, Catch, Echo, Bank, Brief, Desk, Loose ends, Now bar and the safety-net sheets                                     | `frame/src/features/rightlane/`                                                                                          | Kept. They reach the page and the window through `PageBridge` and `Shell`. |
| Window, sidebar, sample pages, guided tour, fake clock                                                                           | `frame/src/app/rightlane-prototype/`                                                                                     | Prototype only. The browser's own shell takes its place.                   |
| Sample data, canned answers, local-storage port                                                                                  | `frame/src/app/rightlane-prototype/fixtures/`                                                                            | Prototype only. Never imported by the browser.                             |
| Entry, page and build config                                                                                                     | `frame/src/entries/rightlane-prototype.ts`, `frame/rightlane-prototype.html`, `frame/vite.rightlane-prototype.config.ts` | Prototype only. The browser build does not include them.                   |

To wire it into the browser, the app supplies three things:

1. A native `RightLanePort`: records as Markdown files in the Bank folder, and
   `ask()` through the person's own `claude` and `codex` command-line apps.
2. A `PageBridge` over the page reader: selection, highlight and page text.
3. A `Shell` over the browser shell: open a URL, open a Right Lane view, show a
   toast. Keys from `frame/src/features/rightlane/lib/keys.ts` become commands.

No upstream file is edited by the prototype.
