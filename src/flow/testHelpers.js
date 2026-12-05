// Test-only fixtures shared by the src/flow and mcp tests. It imports nothing, so a suite that uses
// it loads no other module. Nothing in the app imports this file.

/**
 * An in-memory project `{ project, nodes, edges }`: an empty software project "Checkout" by
 * default. `overrides.project` is merged into the default project object; `nodes` and `edges`
 * replace the empty lists.
 */
export const makeMemoryProject = ({ project, ...rest } = {}) => ({
  project: { id: 'p-1', name: 'Checkout', type: 'software', ...project },
  nodes: [],
  edges: [],
  ...rest,
})
