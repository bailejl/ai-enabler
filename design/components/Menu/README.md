# Menu

A popup list of actions opened by a "more" icon button, used for each project card.

- Order: Rename, Duplicate, Replace from file, Export, a separator, then Delete in `danger`.
- Each item has a 16px icon in `ink-muted` and a verb label. Delete always opens a ConfirmDialog.
- `shadow-md`, `radius-md`, `surface-raised`. Arrow keys move, Escape closes and returns focus to the button.
- Classes: `aie-menu`, `aie-menu__item`, `aie-menu__item--danger`, `aie-menu__sep`.
