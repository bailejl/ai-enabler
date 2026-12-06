import { describe, expect, it, vi } from 'vitest'
import { openStoreChannel } from './storeChannel.js'

// A BroadcastChannel stand-in that records what the store channel does with it.
const fakeChannelClass = () => {
  const opened = []
  function FakeChannel(name) {
    const channel = { name, postMessage: vi.fn(), close: vi.fn(), onmessage: null }
    opened.push(channel)
    return channel
  }
  return { FakeChannel, opened }
}

describe('openStoreChannel', () => {
  it('opens the app store channel and hands on what other tabs send', () => {
    const { FakeChannel, opened } = fakeChannelClass()
    const onMessage = vi.fn()
    openStoreChannel(onMessage, { Channel: FakeChannel })
    expect(opened.map(({ name }) => name)).toEqual(['ai-enabler-store'])
    opened[0].onmessage({ data: { id: 'p1', deleted: false } })
    expect(onMessage).toHaveBeenCalledWith({ id: 'p1', deleted: false })
  })

  it('posts to the other tabs and closes', () => {
    const { FakeChannel, opened } = fakeChannelClass()
    const channel = openStoreChannel(vi.fn(), { Channel: FakeChannel })
    channel.post({ id: 'p1', deleted: true })
    channel.close()
    expect(opened[0].postMessage).toHaveBeenCalledWith({ id: 'p1', deleted: true })
    expect(opened[0].close).toHaveBeenCalledOnce()
  })

  it('does nothing, and does not throw, without BroadcastChannel', () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    try {
      const channel = openStoreChannel(vi.fn())
      expect(() => {
        channel.post({ id: 'p1', deleted: false })
        channel.close()
      }).not.toThrow()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
