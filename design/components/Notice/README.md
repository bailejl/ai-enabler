# Notice

An inline message about the state of the app.

- **info** (`brand-tint`): neutral outcomes, e.g. an import with notices, such as a file last changed by an AI tool.
- **warning** (`warning-tint`): something needs attention but work can continue, e.g. "Can't open <name>".
- **danger** (`danger-tint`): something failed, e.g. a save the browser refused. Use `role="alert"`.
- **bar**: a full-width, square-cornered version for the persistent store notice, "Not saved in this browser. Export to keep your work.", under the header on every screen.
- The opening phrase is bold, then one sentence on what to do. Coded problems go in the ProblemsPanel, not here.
- Classes: `aie-notice` + `aie-notice--info|warning|danger` + optional `aie-notice--bar`.
