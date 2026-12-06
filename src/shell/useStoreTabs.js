import { useCallback, useEffect, useRef, useState } from 'react'
import { parseWriteMessage, toElsewhereEvent } from '../flow/storeBroadcast.js'
import { STORE_STATUS_EVENT } from '../flow/storeStatus.js'
import { openStoreChannel } from './storeChannel.js'

// Set once a newer version of the app takes the database over, which happens once per page: the
// store is opened once per page (see StoreProvider), so this is a fact about the page, not about a
// mounted provider, and it outlives React StrictMode's second mount.
const outdatedSignal = { isOutdated: false, listeners: new Set() }

/** Marks this page out of date: every listening `useTabOutdated` hears it. */
export const markOutdated = () => {
  outdatedSignal.isOutdated = true
  outdatedSignal.listeners.forEach((listener) => listener())
}

/** Calls `onOutdated` once this page is out of date, including when it already is. */
export const useTabOutdated = (onOutdated) => {
  useEffect(() => {
    if (outdatedSignal.isOutdated) onOutdated()
    outdatedSignal.listeners.add(onOutdated)
    return () => outdatedSignal.listeners.delete(onOutdated)
  }, [onOutdated])
}

/**
 * The channel to the other tabs while `storeLibrary` is open: `post(message)` tells them about a
 * write, and `otherTabWriteCount` counts the writes they broadcast, so a page can reload what it
 * lists. A project this tab read that another tab wrote is reported through `dispatch` as written
 * elsewhere.
 * @param {object | null} storeLibrary
 * @param {(event: object) => void} dispatch
 */
export const useOtherTabs = (storeLibrary, dispatch) => {
  const [otherTabWriteCount, setOtherTabWriteCount] = useState(0)
  const channelRef = useRef(null)
  useEffect(() => {
    if (!storeLibrary) return undefined
    const channel = openStoreChannel(async (data) => {
      const message = parseWriteMessage(data)
      if (message === null) return
      setOtherTabWriteCount((count) => count + 1)
      const event = toElsewhereEvent(message.id, await storeLibrary.checkFreshness(message.id))
      if (event !== null) dispatch(event)
    })
    channelRef.current = channel
    return () => {
      if (channelRef.current === channel) channelRef.current = null
      channel.close()
    }
  }, [storeLibrary, dispatch])
  const post = useCallback((message) => channelRef.current?.post(message), [])
  return { post, otherTabWriteCount }
}

/** The event that marks this tab out of date. */
export const TAB_OUTDATED_EVENT = Object.freeze({ type: STORE_STATUS_EVENT.tabOutdated })
