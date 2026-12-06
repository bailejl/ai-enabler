# STORE_TYPE_MISMATCH: File is a different project type

## What it means

A project file was chosen to replace a saved project, but the file's project type (`project.type`) is not the type of the project it would replace: one is software and the other is office. A project's type is fixed when it is created, so the replace is refused and nothing changes. Files saved before project types existed count as Software, so they can replace a Software project but not an Office one. This happens in the browser, not in the MCP server.

## Repair with the tools

No tool repairs this.

Tell the user to choose Import project on the homepage to add the file as a new project. The new project keeps the file's own type.

Tell the user that to replace this project instead, they need a file of the same type as the project.

## Ask the user first

None.
