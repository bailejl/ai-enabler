# TextField

A labelled single-line input, used in the project name dialog.

- The label sits above the input, 13px/600. Never use the placeholder as the label.
- Hint text goes under the input in `ink-muted`; an error replaces it in `danger` with an alert icon, and the input gets `aria-invalid="true"`.
- Link hint and error with `aria-describedby`. Error text comes from the problem catalog (e.g. `FILE_PROJECT_NAME_EMPTY`) in plain words.
- Classes: `aie-field`, `aie-label`, `aie-input`, `aie-hint`, `aie-error`.
