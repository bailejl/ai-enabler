// The result of writing text to the clipboard. Pure apart from the one write it is handed.

import { COPIED, FAILED } from '../../flow/copyOutcome.js'

export { COPIED, FAILED }

/**
 * Writes `text` with `clipboard.writeText` and says whether it worked: `copied`, or `failed` when
 * the clipboard API is missing, the write throws or the write is rejected.
 * @param {{ writeText?: (text: string) => Promise<void> } | null | undefined} clipboard
 * @param {string} text
 * @returns {Promise<'copied' | 'failed'>}
 */
export const copyToClipboard = async (clipboard, text) => {
  if (typeof clipboard?.writeText !== 'function') return FAILED
  try {
    await clipboard.writeText(text)
    return COPIED
  } catch {
    return FAILED
  }
}
