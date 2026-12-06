// Dev builds only: a read-only `aie` global so an AI tool driving Chrome DevTools can read the
// diagnostics. `main.jsx` calls this inside `import.meta.env.DEV`, so the production build drops it.

/**
 * Sets `target.aie` to a frozen `{ version, diagnostics }`. `diagnostics()` returns `records()`
 * on each call. The property is not writable, configurable or enumerable, so assigning to it,
 * or to either member, throws in strict mode.
 * @param {object} target
 * @param {{ version: string, records: () => string }} source
 */
export const installDevAccess = (target, { version, records }) => {
  const aie = Object.freeze({ version, diagnostics: () => records() })
  Object.defineProperty(target, 'aie', { value: aie })
}
