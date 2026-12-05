import { describe, expect, test } from 'vitest'
import { HELP_BODIES } from './bodies.jsx'
import { HELP_PAGES } from './pages.js'

describe('the help bodies', () => {
  test('every registry slug has a body', () => {
    HELP_PAGES.forEach(({ slug }) => expect(typeof HELP_BODIES[slug]).toBe('function'))
  })

  test('every body key is a registry slug', () => {
    const slugs = HELP_PAGES.map(({ slug }) => slug)
    Object.keys(HELP_BODIES).forEach((key) => expect(slugs).toContain(key))
  })
})
