# Button

Buttons start actions; links go places.

- **primary** (`brand`): the one main action in a view (Export, Create). One per view.
- **secondary** (outlined): every other action (Import project, Cancel).
- **quiet** (text in `brand`): low-emphasis actions in toolbars and cards (New project in a toolbar, Copy).
- **danger** (`danger`): only inside a confirm dialog for an action that can't be undone (Delete).
- **icon**: square, icon-only. Always give an `aria-label`. Use for undo/redo, zoom and card menus.
- **sm** (28px) for dense spots; default is 36px. Labels are verbs in sentence case.
- On the navy header use `aie-btn--on-deep` (outlined white) and `aie-btn--on-deep-primary` (white fill).
- Disabled buttons drop to 45% opacity; prefer explaining why an action isn't available over disabling it.
- Classes: `aie-btn` + `aie-btn--primary|secondary|quiet|danger` + optional `aie-btn--sm`, `aie-btn--icon`.
