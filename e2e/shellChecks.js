import { expect } from './fixtures.js'
import { scan } from './axe.js'

// Checks every page of the app meets: keyboard order and visible focus, reflow at 320 px, and no
// request to another origin.

export const NARROW_VIEWPORT = { width: 320, height: 640 }

const TAB_STOP_SELECTOR = 'a[href], button:not([disabled])'
// The Problems index has about 76 tab stops, one link per catalog code, and E3a adds more codes.
// This is the cap on presses, not the count reached, so it only needs to stay well above that.
const MAX_PAGE_TAB_PRESSES = 150
// The solid outline a focused control shows must be at least this wide.
export const MIN_FOCUS_OUTLINE_PX = 2

// Puts the sequential focus start at the top of the document, as for a person who has just
// arrived: a help page focuses its heading, which would otherwise be where Tab starts.
export const focusTop = (page) =>
  page.evaluate(() => {
    document.body.tabIndex = -1
    document.body.focus()
    document.body.removeAttribute('tabindex')
  })

// Every shown link and button in document order, which is the order Tab visits them in while no
// tabindex is positive. The skip link is clipped to 1px, so it counts as shown.
const readTabStops = (page) =>
  page.evaluate((selector) => {
    const isShown = (element) =>
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
    const stops = [...document.querySelectorAll(selector)].filter(isShown)
    const focusedIndex = stops.indexOf(document.activeElement)
    const style = focusedIndex < 0 ? null : getComputedStyle(stops[focusedIndex])
    return {
      count: stops.length,
      names: stops.map((stop) => stop.getAttribute('aria-label') ?? stop.textContent.trim()),
      focusedIndex,
      isFocusVisible: focusedIndex >= 0 && stops[focusedIndex].matches(':focus-visible'),
      outlineWidth: style ? parseFloat(style.outlineWidth) : 0,
      outlineStyle: style ? style.outlineStyle : 'none',
    }
  }, TAB_STOP_SELECTOR)

// Tabs from the top of the page until every link and button has had focus, or the presses run out.
// Returns the stops reached in the order they were reached; other tab stops, such as cards, are
// passed over.
const tabOnward = async (page, count, presses, reached) => {
  if (presses >= MAX_PAGE_TAB_PRESSES || reached.length >= count) return reached
  await page.keyboard.press('Tab')
  const stops = await readTabStops(page)
  const next =
    stops.focusedIndex >= 0
      ? [...reached, { ...stops, name: stops.names[stops.focusedIndex] }]
      : reached
  return tabOnward(page, count, presses + 1, next)
}

const tabThroughLinksAndButtons = async (page) => {
  await focusTop(page)
  const { count } = await readTabStops(page)
  return { count, reached: await tabOnward(page, count, 0, []) }
}

// Tab reaches every link and button in page order, and each shows a solid focus outline at least
// MIN_FOCUS_OUTLINE_PX wide.
export const expectEveryLinkAndButtonInPageOrder = async (page) => {
  const { count, reached } = await tabThroughLinksAndButtons(page)
  expect(count).toBeGreaterThan(0)
  expect(reached.map(({ focusedIndex }) => focusedIndex)).toEqual([...Array(count).keys()])
  expect(
    reached
      .filter(
        ({ isFocusVisible, outlineWidth, outlineStyle }) =>
          !isFocusVisible || outlineStyle !== 'solid' || outlineWidth < MIN_FOCUS_OUTLINE_PX,
      )
      .map(({ name }) => name),
  ).toEqual([])
  return reached
}

const horizontalOverflow = (page) =>
  page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))

export const expectNoHorizontalScroll = async (page) => {
  const { scrollWidth, clientWidth } = await horizontalOverflow(page)
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
}

// Aborts every request to another origin and returns the list it records their URLs in.
export const recordOutsideRequests = async (page, baseURL) => {
  const origin = new URL(baseURL).origin
  const outsideRequests = []
  await page.route(
    (url) => url.protocol.startsWith('http') && url.origin !== origin,
    (route) => {
      outsideRequests.push(route.request().url())
      return route.abort()
    },
  )
  return outsideRequests
}

// The checks every new page meets (plan AC20, AC21): no axe violations, Tab order and focus,
// no horizontal scroll, and no request to another origin.
export const expectShellChecks = async (page, outsideRequests) => {
  expect(await scan(page)).toEqual([])
  await expectEveryLinkAndButtonInPageOrder(page)
  await expectNoHorizontalScroll(page)
  expect(outsideRequests).toEqual([])
}
