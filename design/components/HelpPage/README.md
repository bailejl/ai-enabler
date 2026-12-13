# HelpPage

The layout and type for every page under `#/help`.

- HelpNav on the left, then an article up to 720px wide: breadcrumb, h1 (32px), a one-line summary in `ink-muted`, "Works with" chips, then the body.
- Body text is 15px on 26px lines. h2 22px, h3 17px, all 600. Links underline in `brand`.
- **Glossary terms** use a two-column definition list (`aie-terms`); abbreviations carry their full name in `abbr title`.
- **Tables** have a `surface-subtle` header and hairline rows; numbers right-aligned with tabular figures.
- **Callout** (`brand-tint`, info icon) for one important rule per section, not for decoration.
- Inline `code` for codes and values; CopyCommand for anything the reader runs.
- Classes: `aie-helppage`, `aie-prose`, `aie-prose__crumbs`, `aie-prose__summary`, `aie-prose__chips`, `aie-terms`, `aie-callout`.
