import { useEffect } from 'react'
import { NOT_SAVED_NOTICE, showsStoreNotice, storeNoticeText } from '../flow/storeStatus.js'
import { STORE_STATUS, useStore } from './StoreProvider.jsx'

// The "Not saved in this browser" text, for pages that quote it.
export const STORE_NOTICE_TEXT = NOT_SAVED_NOTICE

// While the notice shows, closing or reloading the tab asks first: the work exists only here.
const askBeforeUnload = (event) => {
  event.preventDefault()
  // Older browsers ask only when a return value is set.
  event.returnValue = ''
}

/**
 * The lasting storage notice, on every page (see `storeNoticeText`): "This tab is out of date"
 * once a newer version of the app took the storage over, else "Not saved in this browser" while
 * the browser keeps no projects or the open project's last save failed.
 * @param {{ openId?: string | null, className?: string }} props openId is the open project's id.
 */
export default function StoreNotice({ openId = null, className = '' }) {
  const store = useStore()
  const isReady = store.status === STORE_STATUS.ready
  const text = isReady ? storeNoticeText(store, openId) : null
  // Only work kept in this tab alone asks first; an out-of-date tab with every change saved does not.
  const hasUnsavedWork = isReady && showsStoreNotice(store, openId)
  useEffect(() => {
    if (!hasUnsavedWork) return undefined
    window.addEventListener('beforeunload', askBeforeUnload)
    return () => window.removeEventListener('beforeunload', askBeforeUnload)
  }, [hasUnsavedWork])
  if (text === null) return null
  return (
    <p role="status" className={`store-notice ${className}`.trim()}>
      {text}
    </p>
  )
}
