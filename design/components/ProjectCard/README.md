# ProjectCard

One saved project on the homepage, in a responsive grid under a toolbar.

- **Toolbar:** "Projects" heading (h1, 24px), then Sort by (Select), Import project (secondary) and New project (primary).
- **Card:** `surface-raised`, `radius-lg`, `shadow-sm`. Name (16px/600) is a link that covers the whole card; the meta row has the type Chip, an AI Chip when `modifiedBy` is an AI tool, and "Modified <date>".
- **Actions:** a quiet icon button (top-right, `aria-label="Actions for <name>"`) opens the Menu. It sits above the card link so it's separately clickable.
- **Focus:** the card border turns `brand` when anything inside has focus. After duplicate, import or delete, focus moves as the homepage spec says.
- Grid: `minmax(260px, 1fr)`, gap `space-4`.
- Classes: `aie-home`, `aie-home__top`, `aie-projects`, `aie-pcard`, `aie-pcard__name`, `aie-pcard__meta`, `aie-pcard__menu`.
