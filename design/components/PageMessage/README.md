# PageMessage

A full page for when there is no map to show.

- **Project not found / Can't open <name>:** a 24px heading that takes focus, one sentence on what still works, a link home, then the ProblemsPanel without Dismiss.
- **Crash screen:** "Something went wrong", the spec's explanation, the error code in a CopyCommand box for reporting, and a primary Reload button.
- The crash screen can't rely on the app's stylesheet. It inlines the token values it needs (`surface`, `ink`, `ink-muted`, `border`, `brand`, `on-brand`) and uses the same layout.
- Classes: `aie-pagemsg`, `aie-pagemsg__title`.
