# AppHeader

The navy bar at the top of every screen.

- Left to right: the on-dark wordmark (a link home), a divider, the project name, the type chip; then "Works with" chips, a Help link, Import (secondary) and Export (primary).
- Height 56px, `brand-deep` background, white text. On the homepage and help pages, only the wordmark and Help link show.
- A long project name truncates with an ellipsis and keeps its full text in `title` and the accessible name; the brand and actions never wrap. Below about 1024px, Import becomes icon-only.
- Classes: `aie-header`, `aie-header__brand`, `aie-header__divider`, `aie-header__project`, `aie-header__name`, `aie-header__actions`, `aie-header__help`.
