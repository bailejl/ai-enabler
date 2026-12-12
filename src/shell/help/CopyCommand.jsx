import { useEffect, useRef, useState } from 'react'
import { COPIED, copyToClipboard } from './copyOutcome.js'

/** How long the outcome text stays beside the button. */
const OUTCOME_SHOWN_MS = 5000

const COPIED_TEXT = 'Copied'
const FAILED_TEXT = 'Copy failed. Select the command and copy it.'

// Selects everything inside `node`, so the person can copy it by hand.
const selectContents = (node) => {
  const range = document.createRange()
  range.selectNodeContents(node)
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
}

/**
 * A command in a `code` element with a button that copies it. The outcome shows beside the button
 * for a few seconds and is announced; a failed copy also selects the command.
 * @param {{
 *   command: string, label: string, announce: (text: string) => void, onCopied?: () => void,
 * }} props `label` is the button's name; `announce` speaks the outcome; `onCopied` is called on
 *   every press whose copy worked, even one a later press overtook.
 */
export default function CopyCommand({ command, label, announce, onCopied }) {
  const codeRef = useRef(null)
  // Counts presses, so a slow answer to an earlier press never replaces a later press's outcome.
  const pressRef = useRef(0)
  // A new object on every press, so a repeat press restarts the timer.
  const [outcome, setOutcome] = useState(null)
  useEffect(() => {
    if (!outcome) return undefined
    const timer = setTimeout(() => setOutcome(null), OUTCOME_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [outcome])
  const copy = async () => {
    pressRef.current += 1
    const press = pressRef.current
    const isCopied = (await copyToClipboard(navigator.clipboard, command)) === COPIED
    if (isCopied) onCopied?.()
    // The page may have closed, or the button been pressed again, while the clipboard answered.
    if (!codeRef.current || press !== pressRef.current) return
    const text = isCopied ? COPIED_TEXT : FAILED_TEXT
    if (!isCopied) selectContents(codeRef.current)
    setOutcome({ text })
    announce(text)
  }
  return (
    <div className="copy">
      <code ref={codeRef} className="copy__command">
        {command}
      </code>
      <button type="button" className="button" onClick={copy}>
        {label}
      </button>
      {outcome && <span className="copy__outcome">{outcome.text}</span>}
    </div>
  )
}
