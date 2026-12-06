import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { LOCAL_SERVER_COMMAND, MARKETPLACE_COMMAND, PLUGIN_INSTALL_COMMAND } from './commands.js'

const readJson = (relativePath) =>
  JSON.parse(readFileSync(new URL(`../../../${relativePath}`, import.meta.url), 'utf8'))

const marketplace = readJson('.claude-plugin/marketplace.json')
const pluginManifest = readJson('plugin/.claude-plugin/plugin.json')
const mcpConfig = readJson('plugin/.mcp.json')
const packageJson = readJson('package.json')

const GITHUB_REPO_URL = /github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/
const ownerRepo = packageJson.repository.url.match(GITHUB_REPO_URL)[1]
const [serverName] = Object.keys(mcpConfig.mcpServers)

describe('the marketplace and plugin commands', () => {
  test('the marketplace command adds this repo by its owner and name', () => {
    expect(MARKETPLACE_COMMAND).toBe(`/plugin marketplace add ${ownerRepo}`)
  })

  test('the install command names the plugin and marketplace the files declare', () => {
    expect(marketplace.plugins.map(({ name }) => name)).toContain(pluginManifest.name)
    expect(PLUGIN_INSTALL_COMMAND).toBe(
      `/plugin install ${pluginManifest.name}@${marketplace.name}`,
    )
  })
})

describe('the local server command', () => {
  test('the plugin declares one server, named aie-mcp', () => {
    expect(Object.keys(mcpConfig.mcpServers)).toEqual(['aie-mcp'])
  })

  test('it registers the declared server name and runs the package mcp script', () => {
    expect(packageJson.scripts.mcp).toBeTruthy()
    expect(LOCAL_SERVER_COMMAND).toBe(`claude mcp add ${serverName} -- npm run --silent mcp`)
  })
})
