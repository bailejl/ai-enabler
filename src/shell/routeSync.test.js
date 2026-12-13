import { describe, expect, it } from 'vitest'
import { countOncePerHref, createRouteFollow, createRouteSync } from './routeSync.js'

// Fakes for the browser pieces; `calls` records the order of effects.
const setup = (hash) => {
  const calls = []
  const state = { hash }
  const location = {
    get hash() {
      return state.hash
    },
  }
  const history = {
    state: { key: 'kept' },
    replaceState: (data, title, url) => {
      calls.push(['replaceState', data, title, url])
      state.hash = url
    },
  }
  const setRoute = (route) => calls.push(['setRoute', route])
  const countPage = (route) => calls.push(['countPage', route])
  const sync = createRouteSync({ location, history, setRoute, countPage })
  return { sync, calls, state }
}

const counted = (calls) => calls.filter(([name]) => name === 'countPage').map(([, route]) => route)

describe('createRouteSync', () => {
  it('counts the route once on load', () => {
    const { sync, calls } = setup('#/')
    sync()
    expect(counted(calls)).toEqual([{ name: 'home' }])
  })

  it('counts each followed route change once', () => {
    const { sync, calls, state } = setup('#/')
    sync()
    state.hash = '#/help/ai-tools'
    sync()
    expect(counted(calls)).toEqual([{ name: 'home' }, { name: 'help', slug: 'ai-tools' }])
  })

  it('counts a rewritten hash once, as the canonical route', () => {
    const { sync, calls } = setup('#/help/not-a-page')
    sync()
    expect(counted(calls)).toEqual([{ name: 'help' }])
    expect(calls.filter(([name]) => name === 'replaceState')).toEqual([
      ['replaceState', { key: 'kept' }, '', '#/help'],
    ])
  })

  it('does not rewrite a canonical hash', () => {
    const { sync, calls } = setup('#/help/ai-tools')
    sync()
    expect(calls.map(([name]) => name)).toEqual(['setRoute', 'countPage'])
  })

  it('rewrites, sets the route, then counts last', () => {
    const { sync, calls } = setup('#/help/not-a-page')
    sync()
    expect(calls.map(([name]) => name)).toEqual(['replaceState', 'setRoute', 'countPage'])
    expect(calls[1][1]).toEqual({ name: 'help' })
  })
})

describe('createRouteFollow', () => {
  const setupFollow = (runGuards) => {
    const seen = []
    const sync = createRouteSync({
      location: { hash: '#/help', href: 'http://x/#/help' },
      history: { state: null, replaceState: () => {} },
      setRoute: () => seen.push('setRoute'),
      countPage: () => seen.push('countPage'),
    })
    return { seen, follow: createRouteFollow({ runGuards, sync }) }
  }

  it('syncs and counts nothing while a guard holds the change', () => {
    const event = { type: 'hashchange' }
    const { seen, follow } = setupFollow((e) => e === event)
    follow(event)
    expect(seen).toEqual([])
  })

  it('syncs once, and counts once, when no guard holds', () => {
    const { seen, follow } = setupFollow(() => false)
    follow({ type: 'hashchange' })
    expect(seen).toEqual(['setRoute', 'countPage'])
  })
})

describe('countOncePerHref', () => {
  const setupCounter = () => {
    const location = { href: 'http://x/#/' }
    const counted = []
    const count = countOncePerHref(location, (route) => counted.push(route))
    return { location, counted, count }
  }

  it('counts two syncs at the same href once', () => {
    const { counted, count } = setupCounter()
    count('home')
    count('home')
    expect(counted).toEqual(['home'])
  })

  it('counts again after the href changes, including A, B, A', () => {
    const { location, counted, count } = setupCounter()
    count('a')
    location.href = 'http://x/#/b'
    count('b')
    location.href = 'http://x/#/'
    count('a')
    expect(counted).toEqual(['a', 'b', 'a'])
  })
})
