import designSystem from '../../design/tokens.json' with { type: 'json' }

// The design system in design/ drives every colour. The app's own token names below alias
// design-system tokens, so the contrast tests keep checking real hex values, for both themes.
export const APP_ALIASES = {
  headerBackground: 'brand-deep',
  headerText: 'on-brand-deep',
  headerFocusRing: 'on-brand-deep',
  pageBackground: 'surface-subtle',
  menuBackground: 'surface-subtle',
  menuText: 'ink',
  focusRing: 'focus',
  tileText: 'ink',
  tileBorder: 'border-strong',
  statusOnTargetBackground: 'success-tint',
  statusWatchBackground: 'warning-tint',
  statusNeedsAttentionBackground: 'danger-tint',
  statusNoneBackground: 'surface',
  cardBackground: 'surface-raised',
  cardText: 'ink',
  cardBorder: 'border',
  queueBadgeBackground: 'surface-raised',
  queueBadgeText: 'ink',
  queueBadgeBorder: 'ink',
  batchBadgeBackground: 'brand-tint',
  batchBadgeText: 'brand',
  batchBadgeBorder: 'brand',
  edgeStroke: 'border-strong',
  arrowhead: 'border-strong',
  handleDot: 'brand',
}

export const THEMES = designSystem.color.themes.map(({ id }) => id)

const colorValue = (token, theme) =>
  typeof token.value === 'string' ? token.value : (token.value[theme] ?? token.value[THEMES[0]])

/** Every design-system colour for one theme, keyed by its design-system name. */
export const designColors = (theme) =>
  Object.fromEntries(
    designSystem.color.tokens.map((token) => [token.name, colorValue(token, theme)]),
  )

/** The app's named tokens for one theme, as hex values. */
export const tokensFor = (theme) => {
  const colors = designColors(theme)
  return Object.fromEntries(
    Object.entries(APP_ALIASES).map(([name, alias]) => [name, colors[alias]]),
  )
}

export const tokens = tokensFor('light')
export const darkTokens = tokensFor('dark')

const toKebabCase = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

export const toCssCustomProperties = (colorTokens) =>
  Object.fromEntries(
    Object.entries(colorTokens).map(([name, value]) => [`--${toKebabCase(name)}`, value]),
  )

const scaleProperties = () =>
  Object.fromEntries([
    ...['spacing', 'radius', 'shadow'].flatMap((family) =>
      designSystem[family].tokens.map(({ name, value }) => [`--${name}`, value]),
    ),
    ...Object.entries(designSystem.type.families).map(([key, stack]) => [`--font-${key}`, stack]),
  ])

const designProperties = (theme) =>
  Object.fromEntries(
    Object.entries(designColors(theme)).map(([name, value]) => [`--${name}`, value]),
  )

/** The theme as CSS custom properties, for the style of each page's root element. */
export const themeStyle = (theme = 'light') => ({
  ...designProperties(theme),
  ...scaleProperties(),
  ...toCssCustomProperties(tokensFor(theme)),
})
