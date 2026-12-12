const JSON_MIME_TYPE = 'application/json'
// Some browsers read the blob after `click()` returns, so the URL is revoked later, not at once.
export const REVOKE_DELAY_MS = 40_000

// Browser edge: hands text to the user as a file download via a temporary anchor.
export const downloadTextFile = (fileName, text, mimeType = JSON_MIME_TYPE) => {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  try {
    document.body.appendChild(anchor)
    anchor.click()
  } finally {
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
  }
}
