import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { toDocumentTitle } from '../documentTitle.js'
import {
  HELP_GROUPS,
  HELP_PAGES,
  PLANNED_SLUG_ORDER,
  helpPage,
  helpTitle,
  resolveHelpPath,
} from './pages.js'

const SPEC_GROUPS = ['Get started', 'Files and links', 'AI tools', 'Learn VSM', 'About']
const SPEC_SLUGS = [
  'projects',
  'map',
  'connections',
  'metrics',
  'import-export',
  'links',
  'ai-tools',
  'vsm-primer',
  'glossary',
  'troubleshooting',
  'report-a-problem',
  'problems',
  'devtools',
  'privacy',
  'whats-new',
]
const SLUGS = HELP_PAGES.map(({ slug }) => slug)
const isAscending = (numbers) =>
  numbers.every((number, at) => at === 0 || numbers[at - 1] <= number)

describe('the registry', () => {
  test('slugs are unique and lower case', () => {
    expect(new Set(SLUGS).size).toBe(SLUGS.length)
    SLUGS.forEach((slug) => expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/))
  })

  test.each(HELP_PAGES)(
    '$slug has a title, a summary, a known group and a skills list',
    (entry) => {
      expect(entry.title.trim()).not.toBe('')
      expect(entry.summary.trim()).not.toBe('')
      expect(HELP_GROUPS).toContain(entry.group)
      expect(Array.isArray(entry.skills)).toBe(true)
    },
  )

  test('the groups and the planned slugs are the spec lists, in order', () => {
    expect(HELP_GROUPS).toEqual(SPEC_GROUPS)
    expect(PLANNED_SLUG_ORDER).toEqual(SPEC_SLUGS)
  })

  test('registered pages keep the planned slug order and their groups never go back', () => {
    const planned = SLUGS.map((slug) => PLANNED_SLUG_ORDER.indexOf(slug))
    expect(planned).not.toContain(-1)
    expect(isAscending(planned)).toBe(true)
    expect(isAscending(HELP_PAGES.map(({ group }) => HELP_GROUPS.indexOf(group)))).toBe(true)
  })

  test('the registry is frozen', () => {
    expect(Object.isFrozen(HELP_PAGES)).toBe(true)
    HELP_PAGES.forEach((entry) => {
      expect(Object.isFrozen(entry)).toBe(true)
      expect(Object.isFrozen(entry.skills)).toBe(true)
    })
  })

  test('pages.js imports nothing from routes.js', () => {
    const source = readFileSync(new URL('./pages.js', import.meta.url), 'utf8')
    expect(source).not.toMatch(/from\s+['"][^'"]*routes/)
  })
})

describe('helpPage and helpTitle', () => {
  test('helpPage finds a slug and is null for others', () => {
    expect(helpPage('glossary').title).toBe('Glossary')
    expect(helpPage('nope')).toBeNull()
  })

  test('helpTitle names the index and a page', () => {
    expect(helpTitle(null)).toBe('Help')
    expect(helpTitle(helpPage('glossary'))).toBe('Glossary · Help')
  })

  test('helpTitle names a problem code, whatever the page title is', () => {
    expect(helpTitle(helpPage('problems'), 'CONN_LOOP')).toBe('CONN_LOOP · Help')
    expect(helpTitle(helpPage('problems'))).toBe('Problems · Help')
  })

  test('a code page has the tab title "<CODE> · Help · AI Enabler"', () => {
    expect(toDocumentTitle(helpTitle(helpPage('problems'), 'CONN_LOOP'))).toBe(
      'CONN_LOOP · Help · AI Enabler',
    )
  })

  test("What's new is registered under About", () => {
    expect(helpPage('whats-new')).toMatchObject({ title: "What's new", group: 'About' })
    expect(helpTitle(helpPage('whats-new'))).toBe("What's new · Help")
  })
})

describe('the feature pages', () => {
  test.each([
    ['map', 'The map', ['aie-guide', 'aie-review']],
    ['connections', 'Connect and delete', []],
    ['metrics', 'Metrics', ['aie-review']],
  ])('%s is "%s" under Get started and lists skills %j', (slug, title, skills) => {
    expect(helpPage(slug)).toMatchObject({ title, group: 'Get started', skills })
  })
})

describe('the files, links and troubleshooting pages', () => {
  test.each([
    ['import-export', 'Import and export', 'Files and links', ['aie-guide']],
    ['links', 'Links', 'Files and links', []],
    ['troubleshooting', 'When something goes wrong', 'About', []],
  ])('%s is "%s" under %s and lists skills %j', (slug, title, group, skills) => {
    expect(helpPage(slug)).toMatchObject({ title, group, skills })
  })
})

describe('the Report a problem page', () => {
  test('is "Report a problem" under About, after troubleshooting, with no skills', () => {
    expect(helpPage('report-a-problem')).toMatchObject({
      title: 'Report a problem',
      group: 'About',
      skills: [],
    })
    expect(SLUGS.indexOf('report-a-problem')).toBe(SLUGS.indexOf('troubleshooting') + 1)
  })
})

describe('the Problems page', () => {
  test('is "Problems" under About, right after report-a-problem, with no skills', () => {
    expect(helpPage('problems')).toMatchObject({
      title: 'Problems',
      summary: 'Every problem code, what it means and what to do.',
      group: 'About',
      skills: [],
    })
    expect(SLUGS.indexOf('problems')).toBe(SLUGS.indexOf('report-a-problem') + 1)
  })
})

describe('the Privacy page', () => {
  test('is "Privacy" under About, after DevTools access and before What\'s new, with no skills', () => {
    expect(helpPage('privacy')).toMatchObject({
      title: 'Privacy',
      summary: 'What AI Enabler counts, and how to turn it off.',
      group: 'About',
      skills: [],
    })
    expect(SLUGS.indexOf('privacy')).toBe(SLUGS.indexOf('devtools') + 1)
    expect(SLUGS.indexOf('privacy')).toBe(SLUGS.indexOf('whats-new') - 1)
    expect(helpTitle(helpPage('privacy'))).toBe('Privacy · Help')
  })

  test('resolves from #/help/privacy', () => {
    expect(resolveHelpPath(['privacy'])).toEqual({ page: helpPage('privacy') })
  })
})

describe('the VSM primer page', () => {
  test('is "VSM primer" under Learn VSM, before the glossary, with no skills', () => {
    expect(helpPage('vsm-primer')).toMatchObject({
      title: 'VSM primer',
      group: 'Learn VSM',
      skills: [],
    })
    expect(SLUGS.indexOf('vsm-primer')).toBe(SLUGS.indexOf('glossary') - 1)
  })
})

describe('resolveHelpPath', () => {
  test('no segments is the index', () => {
    expect(resolveHelpPath([])).toEqual({ index: true })
  })

  test('a registry slug is its page', () => {
    expect(resolveHelpPath(['glossary'])).toEqual({ page: helpPage('glossary') })
  })

  test('problems alone is its page, with no code', () => {
    expect(resolveHelpPath(['problems'])).toEqual({ page: helpPage('problems') })
  })

  test('problems and a catalog code is the page with that code', () => {
    expect(resolveHelpPath(['problems', 'CONN_LOOP'])).toEqual({
      page: helpPage('problems'),
      code: 'CONN_LOOP',
    })
  })

  test.each([
    [['problems', 'X']],
    [['problems', 'conn_loop']],
    [['problems', '__proto__']],
    [['problems', ' ']],
    [['problems', '']],
    [['problems', 'CONN_LOOP', 'x']],
  ])('%j is the problems page with no code', (segments) => {
    expect(resolveHelpPath(segments)).toEqual({ page: helpPage('problems') })
  })

  test.each([[['nope']], [['Glossary']], [['glossary', 'extra']], [['']], [['glossary', '']]])(
    '%j names no page',
    (segments) => {
      expect(resolveHelpPath(segments)).toBeNull()
    },
  )
})
