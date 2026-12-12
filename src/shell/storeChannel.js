// The channel the app's tabs use to tell each other that a stored project changed. A tab never
// hears its own messages.
const CHANNEL_NAME = 'ai-enabler-store'

/**
 * Opens the store channel: `post(message)` tells the other tabs, and `onMessage(data)` hears them.
 * Without BroadcastChannel both do nothing; the store's conditional writes still refuse a stale
 * save, and the tab learns of the change then.
 * @param {(data: unknown) => void} onMessage
 * @param {{ Channel?: typeof BroadcastChannel }} [options] Channel is injected for tests.
 * @returns {{ post: (message: object) => void, close: () => void }}
 */
export const openStoreChannel = (onMessage, { Channel = globalThis.BroadcastChannel } = {}) => {
  if (typeof Channel !== 'function') return { post: () => {}, close: () => {} }
  const channel = new Channel(CHANNEL_NAME)
  channel.onmessage = (event) => onMessage(event.data)
  return {
    post: (message) => channel.postMessage(message),
    close: () => channel.close(),
  }
}
