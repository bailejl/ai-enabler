# CMD_PROJECT_TYPE_INVALID: Project type argument is not allowed

## What it means

`create_project` was sent a `type` that is not `software` or `office`. Nothing was changed, and no project was created. Leaving `type` out makes a software project.

## Repair with the tools

1. Call `create_project` again with `type` set to `software` or `office`, or leave `type` out for software.
2. The type is fixed once a project exists, and no tool changes it. To get the other type, ask the user, then call `create_project` with the right `type`. This starts a new project and leaves the existing one unchanged.

## Ask the user first

Whether the project is a software or an office project, when the request does not say. Starting a new project in place of one with the wrong type drops it unless it was saved, so ask before doing that.
