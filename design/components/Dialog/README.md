# Dialog

A modal for a short task or a confirmation.

- `radius-lg`, `shadow-md`, max 440px, over a navy backdrop at 45%. Title (18px/600) asks or names the task; actions sit bottom-right with the main action last.
- **Name dialog** (create, rename): TextField, plus the project type RadioGroup and its fixed-type hint on create only. Errors show in the field and keep the dialog open.
- **Confirm delete:** `alertdialog`, the spec's text, a danger Delete button. Focus starts on Cancel.
- **Replace from file:** names both the project and the file; notices that apply (AI-edited, edited) appear as an info Notice inside.
- Use the native `<dialog>` element: focus is trapped, Escape cancels, focus returns to the button that opened it.
- Classes: `aie-backdrop`, `aie-dialog`, `aie-dialog__title`, `aie-dialog__body`, `aie-dialog__actions`.
