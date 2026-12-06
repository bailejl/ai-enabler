// The three commands the AI tools page copies. Pure data. commands.test.js ties each string to
// the marketplace, plugin and package files, so a rename there fails a test here.

/** Adds this repo as a Claude Code plugin marketplace. */
export const MARKETPLACE_COMMAND = '/plugin marketplace add bailejl/ai-enabler'

/** Installs the `aie` plugin from the `ai-enabler` marketplace. */
export const PLUGIN_INSTALL_COMMAND = '/plugin install aie@ai-enabler'

/** Registers the local MCP server straight from a checkout, without the plugin. */
export const LOCAL_SERVER_COMMAND = 'claude mcp add aie-mcp -- npm run --silent mcp'
