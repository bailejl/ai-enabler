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
import { broadcastWrites, trackOpens } from '../flow/storeBroadcast.js'
import {
  INITIAL_STORE_STATUS,
  STORE_STATUS_EVENT,
  reduceStoreStatus,
  toStoreStatusEvent,
  trackStoredWrites,
} from '../flow/storeStatus.js'
import { report } from './diagnostics.js'
import { openStoreAdapter, requestDurableStorage } from './storeAdapter.js'
import { TAB_OUTDATED_EVENT, markOutdated, useOtherTabs, useTabOutdated } from './useStoreTabs.js'

export const STORE_STATUS = Object.freeze({ opening: 'opening', ready: 'ready' })

const OPENING = Object.freeze({ status: STORE_STATUS.opening, library: null, persistent: true })

const StoreContext = createContext({
  ...OPENING,
  storeStatus: INITIAL_STORE_STATUS,
  saveProject: async () => ({ ok: true, problems: [] }),
  otherTabWriteCount: 0,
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
 * saveProject, otherTabWriteCount }`. `saveProject(memoryProject, options)` saves through the library
 * (options as projectStore's `save`) and keeps
 * `storeStatus` (see storeStatus.js); it resolves to the save's result and never rejects.
 * `otherTabWriteCount` counts the writes other tabs broadcast, so a page can reload what it lists.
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
  useTabOutdated(useCallback(() => dispatchStoreStatus(TAB_OUTDATED_EVENT), []))
  const { library: storeLibrary } = store
  const { post, otherTabWriteCount } = useOtherTabs(storeLibrary, dispatchStoreStatus)
  // Every write that works clears that project's failed save, whichever page made it, and tells the
  // other tabs. A project opened again is read afresh, so it is no longer marked as written
  // elsewhere.
  const library = useMemo(() => {
    if (!storeLibrary) return storeLibrary
    const tracked = trackStoredWrites(storeLibrary, (id) =>
      dispatchStoreStatus({ type: STORE_STATUS_EVENT.saveSucceeded, id }),
    )
    return trackOpens(broadcastWrites(tracked, post), dispatchStoreStatus)
  }, [storeLibrary, post])
  const saveProject = useCallback(
    async (memoryProject, options) => {
      const saved = await library.save(memoryProject, options)
      dispatchStoreStatus(toStoreStatusEvent(memoryProject.project.id, saved))
      return saved
    },
    [library],
  )
  const value = useMemo(
    () => ({ ...store, library, storeStatus, saveProject, otherTabWriteCount }),
    [store, library, storeStatus, saveProject, otherTabWriteCount],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
