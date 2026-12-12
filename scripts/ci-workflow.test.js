import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import vitestConfig from '../vitest.config.js'
import { runCommands, runsOnPullRequest } from './ci-workflow.js'

const WORKFLOW_TEXT = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
const workflow = parse(WORKFLOW_TEXT)

const GUARD_COMMAND = 'node scripts/schema-fixture-guard-cli.js origin/main'
const UNIT_TEST_COMMAND = 'npm test'
const E2E_TEST_COMMAND = 'npm run test:e2e'
const PLUGIN_CHECK_COMMAND = 'npm run check:plugin'

const jobCommands = (jobName) => runCommands({ jobs: { [jobName]: workflow.jobs[jobName] } })

// `continue-on-error` can be a boolean or the string 'true', on the job or on any of its steps.
const toleratesFailure = (job) =>
  [job, ...(job.steps ?? [])].some((part) => String(part['continue-on-error']) === 'true')

describe('CI workflow', () => {
  test('the unit job runs the schema fixture guard against origin/main', () => {
    expect(jobCommands('unit')).toContain(GUARD_COMMAND)
  })

  test('the unit job runs the fixture guard before the unit tests', () => {
    const commands = jobCommands('unit')
    const guard = commands.indexOf(GUARD_COMMAND)
    const unitTests = commands.indexOf(UNIT_TEST_COMMAND)
    expect(guard).toBeGreaterThanOrEqual(0)
    expect(unitTests).toBeGreaterThanOrEqual(0)
    expect(guard).toBeLessThan(unitTests)
  })

  test('the unit job checks the committed plugin bundle is current', () => {
    expect(jobCommands('unit')).toContain(PLUGIN_CHECK_COMMAND)
  })

  test('the e2e job runs the Playwright suite', () => {
    expect(jobCommands('e2e')).toContain(E2E_TEST_COMMAND)
  })

  test.each(['unit', 'e2e'])('the %s job does not tolerate a failing step', (jobName) => {
    expect(workflow.jobs[jobName]).toBeDefined()
    expect(toleratesFailure(workflow.jobs[jobName])).toBe(false)
  })
})

describe('mutation job', () => {
  const job = () => {
    const found = workflow.jobs.mutation
    expect(found, 'mutation job').toBeDefined()
    return found
  }
  const stepWhere = (predicate, label) => {
    const step = job().steps.find(predicate)
    expect(step, label).toBeDefined()
    return step
  }

  test('runs only on pull requests and never fails the PR', () => {
    expect(job().if).toMatch(/github\.event_name == 'pull_request'/)
    expect(String(job()['continue-on-error'])).toBe('true')
  })

  test('diffs against origin/main with full history', () => {
    const checkout = stepWhere((step) => step.uses?.startsWith('actions/checkout'), 'checkout')
    expect(checkout.with['fetch-depth']).toBe(0)
    expect(jobCommands('mutation').join('\n')).toMatch(
      /git diff --name-only origin\/main\.\.\.HEAD/,
    )
  })

  test('runs Stryker only on the scoped files, passed through env, and only when there are some', () => {
    const stryker = stepWhere((step) => /stryker run/.test(step.run ?? ''), 'stryker step')
    expect(stryker.if).toMatch(/steps\.scope\.outputs\.files != ''/)
    expect(stryker.run).toMatch(/--mutate "\$MUTATE_FILES"/)
    expect(stryker.run).not.toMatch(/\$\{\{/)
    expect(stryker.env.MUTATE_FILES).toBe('${{ steps.scope.outputs.files }}')
  })

  test('stops Stryker before the job timeout, so the summary still runs', () => {
    const stryker = stepWhere((step) => /stryker run/.test(step.run ?? ''), 'stryker step')
    const [, capMinutes] = stryker.run.match(/^timeout -k \d+s (\d+)m /) ?? []
    expect(Number(capMinutes)).toBeGreaterThan(0)
    expect(Number(capMinutes)).toBeLessThan(job()['timeout-minutes'])
  })

  test('says in the summary when Stryker stopped early', () => {
    const stryker = stepWhere((step) => /stryker run/.test(step.run ?? ''), 'stryker step')
    const note = stepWhere((step) => /stopped early/.test(step.run ?? ''), 'stopped-early step')
    const [, capMinutes] = stryker.run.match(/ (\d+)m npx stryker/) ?? []
    expect(note.if).toBe(`always() && steps.${stryker.id}.outcome == 'failure'`)
    expect(note.run).toContain(`${capMinutes} min cap`)
    expect(note.run).toMatch(/GITHUB_STEP_SUMMARY/)
  })

  test('always writes the job summary', () => {
    const summary = stepWhere((step) => /GITHUB_STEP_SUMMARY/.test(step.run ?? ''), 'summary step')
    expect(summary.if).toBe('always()')
    expect(summary.run).toMatch(/mutation-scope-cli\.js summary/)
  })
})

describe('runsOnPullRequest', () => {
  test.each([
    ['an event name', 'pull_request'],
    ['a list of events', ['push', 'pull_request']],
    ['a map of events', { push: { branches: ['main'] }, pull_request: null }],
  ])('is true for %s', (_label, on) => {
    expect(runsOnPullRequest({ on })).toBe(true)
  })

  test.each([
    ['another event name', 'push'],
    ['a list without it', ['push', 'workflow_dispatch']],
    ['a map without it', { push: { branches: ['main'] } }],
    ['pull_request_target', { pull_request_target: null }],
    ['no triggers', undefined],
  ])('is false for %s', (_label, on) => {
    expect(runsOnPullRequest({ on })).toBe(false)
  })
})

describe('runCommands', () => {
  test('lists each step command, trimmed, in job and step order', () => {
    const workflow = {
      jobs: {
        a: { steps: [{ uses: 'x' }, { run: 'npm test\n' }, { run: 'npm run lint' }] },
        b: { steps: [{ run: ' npm run test:e2e ' }] },
      },
    }

    expect(runCommands(workflow)).toEqual(['npm test', 'npm run lint', 'npm run test:e2e'])
  })

  test('is empty for a workflow with no jobs or steps', () => {
    expect(runCommands({})).toEqual([])
    expect(runCommands({ jobs: { a: {} } })).toEqual([])
  })
})

describe('the gates run in CI (AC12)', () => {
  test('the workflow runs on pull_request', () => {
    expect(runsOnPullRequest(workflow)).toBe(true)
  })

  test.each([UNIT_TEST_COMMAND, E2E_TEST_COMMAND])('the workflow runs %s', (command) => {
    expect(runCommands(workflow)).toContain(command)
  })

  test('vitest.config.js runs vitest.setup.js before every test', () => {
    expect(vitestConfig.test.setupFiles).toContain('./vitest.setup.js')
  })
})
