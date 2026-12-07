import { useEffect } from 'react'
import { hasUnsavedWork, storeNoticeText } from '../flow/storeStatus.js'
import { STORE_STATUS, useStore } from './StoreProvider.jsx'

// While "Not saved in this browser" shows, closing or reloading the tab asks first: the work
// exists only here.
const askBeforeUnload = (event) => {
  event.preventDefault()
  // Older browsers ask only when a return value is set.
  event.returnValue = ''
}

/**
 * The lasting storage notice, on every page (see `storeNoticeText`): "This tab is out of date"
 * once a newer version of the app took the storage over; else, with a project open that another
 * tab changed or deleted, that code's message; then "Not saved in this browser" while the browser
 * keeps no projects or the open project's last save failed, after the other message when both
 * apply. The status region stays mounted with
 * no text, so a screen reader announces the notice when it appears.
 * @param {{ openId?: string | null, className?: string }} props openId is the open project's id.
 */
export default function StoreNotice({ openId = null, className = '' }) {
  const store = useStore()
  const isReady = store.status === STORE_STATUS.ready
  const text = isReady ? storeNoticeText(store, openId) : null
  // Only work kept in this tab alone asks first; an out-of-date tab with every change saved does not.
  const shouldAskBeforeUnload = isReady && hasUnsavedWork(store, openId)
  useEffect(() => {
    if (!shouldAskBeforeUnload) return undefined
    window.addEventListener('beforeunload', askBeforeUnload)
    return () => window.removeEventListener('beforeunload', askBeforeUnload)
  }, [shouldAskBeforeUnload])
  return (
    <div role="status" className={`store-notice-region ${className}`.trim()}>
      {text !== null && <p className="store-notice">{text}</p>}
    </div>
  )
}
