// Dev builds only: a read-only `aie` global so an AI tool driving Chrome DevTools can read the
// diagnostics. `main.jsx` calls this inside `import.meta.env.DEV`, so the production build drops it.

/**
 * Browser edge: defines `target.aie` (the window, in `main.jsx`), which is the one side effect.
 * It is a frozen `{ version, diagnostics }`; `diagnostics()` returns `diagnosticsText()` on each
 * call. The property is not writable, configurable or enumerable, so assigning to it, or to
 * either member, throws in strict mode.
 * @param {object} target
 * @param {{ version: string, diagnosticsText: () => string }} source
 */
export const installDevAccess = (target, { version, diagnosticsText }) => {
  const aie = Object.freeze({ version, diagnostics: () => diagnosticsText() })
  Object.defineProperty(target, 'aie', { value: aie })
}
