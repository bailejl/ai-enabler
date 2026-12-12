import { describe, expect, test } from 'vitest'
import { ROUTE, resolveHash, rewriteTarget, toHash } from './routes.js'

const home = { name: ROUTE.HOME }
const project = (id) => ({ name: ROUTE.PROJECT, id })
const helpIndex = { name: ROUTE.HELP }
const helpRoute = (slug) => ({ name: ROUTE.HELP, slug })
const problemsRoute = { name: ROUTE.HELP, slug: 'problems' }
const problemRoute = (code) => ({ ...problemsRoute, code })

describe('resolveHash', () => {
  test.each([
    ['', home, '#/'],
    ['#', home, '#/'],
    ['#/', home, '#/'],
    ['#/nowhere', home, '#/'],
    ['#/projects', home, '#/'],
    ['#/projects/', home, '#/'],
    ['#/projects/abc/extra', home, '#/'],
    ['#/projects/abc//', home, '#/'],
    ['#/projects/%E0%A4%A', home, '#/'],
    ['#projects/abc', home, '#/'],
    ['#/projects/abc', project('abc'), '#/projects/abc'],
    ['#/projects/abc/', project('abc'), '#/projects/abc'],
    ['#/projects/a@b', project('a@b'), '#/projects/a@b'],
    ['#/projects/a+b', project('a+b'), '#/projects/a+b'],
    ['#/projects/a,b', project('a,b'), '#/projects/a,b'],
    ['#/projects/a%2Fb', project('a/b'), '#/projects/a%2Fb'],
    ['#/projects/a%20b', project('a b'), '#/projects/a%20b'],
  ])('%j resolves to %j with hash %j', (hash, route, canonical) => {
    expect(resolveHash(hash)).toEqual({ route, hash: canonical })
  })
})

describe('resolveHash for help', () => {
  test.each([
    ['#/help', helpIndex, '#/help'],
    ['#/help/', helpIndex, '#/help'],
    ['#/help/glossary', helpRoute('glossary'), '#/help/glossary'],
    ['#/help/glossary/', helpRoute('glossary'), '#/help/glossary'],
    ['#/help/gloss%61ry', helpRoute('glossary'), '#/help/glossary'],
    ['#/help/nope', helpIndex, '#/help'],
    ['#/help/Glossary', helpIndex, '#/help'],
    ['#/help/glossary//', helpIndex, '#/help'],
    ['#/help//', helpIndex, '#/help'],
    ['#/help/problems', problemsRoute, '#/help/problems'],
    ['#/help/problems/', problemsRoute, '#/help/problems'],
    ['#/help/problems/X', problemsRoute, '#/help/problems'],
    ['#/help/problems/CONN_LOOP', problemRoute('CONN_LOOP'), '#/help/problems/CONN_LOOP'],
    ['#/help/problems/CONN_LOOP/', problemRoute('CONN_LOOP'), '#/help/problems/CONN_LOOP'],
    ['#/help/problems/NOPE', problemsRoute, '#/help/problems'],
    ['#/help/problems/conn_loop', problemsRoute, '#/help/problems'],
    ['#/help/problems/__proto__', problemsRoute, '#/help/problems'],
    ['#/help/problems/%20', problemsRoute, '#/help/problems'],
    ['#/help/problems/CONN_LOOP/x', problemsRoute, '#/help/problems'],
    ['#/help/map/CONN_LOOP', helpIndex, '#/help'],
    ['#/help/a/b', helpIndex, '#/help'],
    ['#/help/glossary/b', helpIndex, '#/help'],
    ['#/help/%E0', helpIndex, '#/help'],
    // A code segment that cannot be decoded is not a page: it goes to the help index, by design.
    ['#/help/problems/%E0', helpIndex, '#/help'],
    ['#/help/glossary%2Fb', helpIndex, '#/help'],
  ])('%j resolves to %j with hash %j', (hash, route, canonical) => {
    expect(resolveHash(hash)).toEqual({ route, hash: canonical })
  })

  test.each(['#/helpful', '#/help-me', '#/helps/glossary'])('%j is not a help link', (hash) => {
    expect(resolveHash(hash).route).toEqual(home)
  })
})

describe('toHash', () => {
  test('home builds "#/"', () => {
    expect(toHash(home)).toBe('#/')
  })

  test('help builds its index and its pages', () => {
    expect(toHash(helpIndex)).toBe('#/help')
    expect(toHash(helpRoute('glossary'))).toBe('#/help/glossary')
  })

  test('problems builds its page address, and a code builds its own page address', () => {
    expect(toHash(problemsRoute)).toBe('#/help/problems')
    expect(toHash(problemRoute('CONN_LOOP'))).toBe('#/help/problems/CONN_LOOP')
  })

  test.each([
    ['abc', '#/projects/abc'],
    ['a b', '#/projects/a%20b'],
    ['a/b', '#/projects/a%2Fb'],
    ['a b/c', '#/projects/a%20b%2Fc'],
  ])('project %j builds %j', (id, hash) => {
    expect(toHash(project(id))).toBe(hash)
  })

  test.each([
    home,
    project('abc'),
    project('a b'),
    project('ü'),
    project('a/b'),
    helpIndex,
    helpRoute('glossary'),
    problemsRoute,
    problemRoute('CONN_LOOP'),
  ])('%j round-trips through its hash', (route) => {
    expect(resolveHash(toHash(route)).route).toEqual(route)
  })
})

describe('rewriteTarget', () => {
  test.each([
    ['', '#/'],
    ['#/nowhere', '#/'],
    ['#/projects/abc/', '#/projects/abc'],
    ['#/help/', '#/help'],
    ['#/help/glossary/', '#/help/glossary'],
    ['#/help/nope', '#/help'],
    ['#/help/problems/X', '#/help/problems'],
    ['#/help/problems/NOPE', '#/help/problems'],
    ['#/help/problems/conn_loop', '#/help/problems'],
    ['#/help/problems/__proto__', '#/help/problems'],
    ['#/help/problems/%20', '#/help/problems'],
    ['#/help/problems/CONN_LOOP/x', '#/help/problems'],
    ['#/help/problems/', '#/help/problems'],
    ['#/help/problems/CONN_LOOP/', '#/help/problems/CONN_LOOP'],
    ['#/help/map/CONN_LOOP', '#/help'],
    ['#/help/problems/%E0', '#/help'],
    ['#/help/a/b', '#/help'],
    ['#/help/Glossary', '#/help'],
    ['#/help/glossary//', '#/help'],
    ['#/help/%E0', '#/help'],
  ])('non-canonical %j is rewritten to %j', (hash, target) => {
    expect(rewriteTarget(hash)).toBe(target)
  })

  test.each([
    '#/',
    '#/projects/abc',
    '#/projects/a@b',
    '#/help',
    '#/help/glossary',
    '#/help/problems',
    '#/help/problems/CONN_LOOP',
  ])('canonical %j is left alone', (hash) => {
    expect(rewriteTarget(hash)).toBeNull()
  })
})
