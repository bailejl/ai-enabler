// Time units shared by the lock and the runner.
export const MS_PER_MINUTE = 60_000

// 90000 -> "2 min"; anything under a minute stays in ms so short test values read exactly.
export const describeDuration = (ms) =>
  ms >= MS_PER_MINUTE ? `${Math.round(ms / MS_PER_MINUTE)} min` : `${ms} ms`
