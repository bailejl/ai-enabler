// Env overrides and pid files accept only a plain positive integer: "0", "2.5", "abc", "", " 2 ",
// "0x4" and "1e1" are all rejected. Values too large to be exact integers are rejected too.
const POSITIVE_INTEGER = /^[1-9]\d*$/

export const parsePositiveInteger = (value) =>
  typeof value === 'string' && POSITIVE_INTEGER.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : null

export const positiveIntegerOr = (value, fallback) => parsePositiveInteger(value) ?? fallback
