# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `rename_project` command and MCP tool.
- Homepage: saved projects are kept in this browser and listed as cards, sorted by last modified or by name. You can create, rename, duplicate, delete and export a project, replace one from a file, or import a file as a new project. Each project has its own link.
- A lasting "Not saved in this browser" notice while the browser keeps no projects or a save fails, and a prompt before leaving a project whose last change is not saved.
- Project type, software or office, chosen when a project is created and fixed after that. Cards and the project header show it. A card's "Duplicate as" copies a project as the other type. `create_project` takes an optional `type` (default software).
- In-app help section at `#/help`: a page for each feature, a VSM primer, a glossary, install steps for the AI tools and skills that work with the app, and a footer with the app version and a What's new page. The project header and left menu link to it.
- Report a problem help page: copy or download the diagnostics the app recorded since the page loaded, then paste or attach them to a new GitHub issue. The left Help menu and the troubleshooting page link to it.
- Problem pages: a help page for every problem code at `#/help/problems/<CODE>`, listed by group on a Problems page, and a Help link on each problem the app lists. A DevTools access page explains how an AI agent reads the console records through Chrome DevTools; development builds also expose a read-only `window.aie`.
- Anonymous usage counts through GoatCounter on the production site: pages, a few features and problem codes, never map contents, names, IDs or messages. A Privacy help page says what is counted and holds the opt-out; Global Privacy Control and Do Not Track turn counting off.

### Changed

- The app opens on the homepage instead of a six-step starter map.
- Importing a file into an open project keeps that project's id, and every import confirmation reads "Replace <current name> with <incoming name>?".
- An MCP save lays out only the steps still at the start position (0, 0) and keeps the steps the user moved.
- Save files move to schema 0.2.0, which requires `project.type`. Older files open as software.
- Replace from file refuses a file of the other project type and points to Import project instead.
- Edits run through the command layer; rejected edits and import problems are listed with their fixes; connections drawn in the app get UUID ids (import still accepts any id).

## [0.1.0] - 2026-11-22

### Added

- GitHub Pages deploy of the app.
- AI contract with the MCP server, so an AI client can read and edit a map through typed tools.
- Coded console diagnostics: one single-line JSON record per problem, with an error boundary and global handlers that code every crash.
