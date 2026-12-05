import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react'
import { createProjectLibrary, observeLibrary } from '../flow/projectLibrary.js'
import { createProjectStore } from '../flow/projectStore.js'
import {
  INITIAL_STORE_STATUS,
  STORE_STATUS_EVENT,
  announceWrites,
  readWriteMessage,
  reduceStoreStatus,
  toElsewhereEvent,
  toStoreStatusEvent,
  trackStoredWrites,
} from '../flow/storeStatus.js'
import { report } from './diagnostics.js'
import { openStoreAdapter, requestDurableStorage } from './storeAdapter.js'
import { openStoreChannel } from './storeChannel.js'

export const STORE_STATUS = Object.freeze({ opening: 'opening', ready: 'ready' })

const OPENING = Object.freeze({ status: STORE_STATUS.opening, library: null, persistent: true })

const StoreContext = createContext({
  ...OPENING,
  storeStatus: INITIAL_STORE_STATUS,
  saveProject: async () => ({ ok: true, problems: [] }),
  otherTabWrites: 0,
})

// The library the app uses: each failed call reports its problems once, where the call is made,
// and the first save that works asks for durable storage, once.
const reportingLibrary = (library) =>
  observeLibrary(library, {
    onProblems: (problems) => problems.forEach(report),
    onFirstSave: () => requestDurableStorage(),
  })

// Opened once per page, so React StrictMode's second mount neither opens the database again nor
// reports STORE_UNAVAILABLE twice.
const ready = { promise: null }
// Set once a newer version of the app takes the database over; each mounted provider listens.
const outdated = { isOutdated: false, listeners: new Set() }
const markOutdated = () => {
  outdated.isOutdated = true
  outdated.listeners.forEach((listener) => listener())
}
// The open channel to the other tabs, set while a provider is mounted.
const otherTabs = { channel: null }
const openStoreOnce = () => {
  ready.promise ??= openStoreAdapter({ onOutdated: markOutdated }).then(
    ({ adapter, persistent, problems }) => {
      problems.forEach(report)
      return {
        status: STORE_STATUS.ready,
        library: reportingLibrary(createProjectLibrary(createProjectStore(adapter))),
        persistent,
      }
    },
  )
  return ready.promise
}

/**
 * The browser project store for the app: `{ status, library, persistent, storeStatus,
 * saveProject, otherTabWrites }`. `saveProject(memoryProject)` saves through the library and keeps
 * `storeStatus` (see storeStatus.js); it resolves to the save's result and never rejects.
 * `otherTabWrites` counts the writes other tabs announced, so a page can reload what it lists.
 */
export function StoreProvider({ children }) {
  const [store, setStore] = useState(OPENING)
  const [storeStatus, dispatchStoreStatus] = useReducer(reduceStoreStatus, INITIAL_STORE_STATUS)
  useEffect(() => {
    const live = { current: true }
    openStoreOnce().then((opened) => {
      if (live.current) setStore(opened)
    })
    return () => {
      live.current = false
    }
  }, [])
  useEffect(() => {
    const onOutdated = () => dispatchStoreStatus({ type: STORE_STATUS_EVENT.tabOutdated })
    if (outdated.isOutdated) onOutdated()
    outdated.listeners.add(onOutdated)
    return () => outdated.listeners.delete(onOutdated)
  }, [])
  // Another tab's write: the homepage reloads its list on each, and a project this tab read that is
  // no longer the stored one is marked changed or deleted elsewhere.
  const [otherTabWrites, setOtherTabWrites] = useState(0)
  const { library: storeLibrary } = store
  useEffect(() => {
    if (!storeLibrary) return undefined
    const opened = openStoreChannel(async (data) => {
      const message = readWriteMessage(data)
      if (message === null) return
      setOtherTabWrites((count) => count + 1)
      const event = toElsewhereEvent(message.id, await storeLibrary.freshness(message.id))
      if (event !== null) dispatchStoreStatus(event)
    })
    otherTabs.channel = opened
    return () => {
      otherTabs.channel = null
      opened.close()
    }
  }, [storeLibrary])
  // Every write that works clears that project's failed save, whichever page made it, and tells the
  // other tabs. A project opened again is read afresh, so it is no longer marked as changed.
  const library = useMemo(() => {
    if (!storeLibrary) return storeLibrary
    const tracked = trackStoredWrites(storeLibrary, (id) =>
      dispatchStoreStatus({ type: STORE_STATUS_EVENT.saveSucceeded, id }),
    )
    const announced = announceWrites(tracked, (message) => otherTabs.channel?.post(message))
    return {
      ...announced,
      open: async (id) => {
        const opened = await announced.open(id)
        if (opened.ok) dispatchStoreStatus({ type: STORE_STATUS_EVENT.projectOpened, id })
        return opened
      },
    }
  }, [storeLibrary])
  const saveProject = useCallback(
    async (memoryProject) => {
      const saved = await library.save(memoryProject)
      dispatchStoreStatus(toStoreStatusEvent(memoryProject.project.id, saved))
      return saved
    },
    [library],
  )
  const value = useMemo(
    () => ({ ...store, library, storeStatus, saveProject, otherTabWrites }),
    [store, library, storeStatus, saveProject, otherTabWrites],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
