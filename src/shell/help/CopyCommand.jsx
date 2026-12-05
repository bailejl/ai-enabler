import { useEffect, useRef, useState } from 'react'
import { COPIED, copyOutcome } from './copyOutcome.js'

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
 * @param {{ command: string, label: string, announce: (text: string) => void }} props
 *   `label` is the button's name; `announce` speaks the outcome.
 */
export default function CopyCommand({ command, label, announce }) {
  const codeRef = useRef(null)
  // A new object on every press, so a repeat press restarts the timer.
  const [outcome, setOutcome] = useState(null)
  useEffect(() => {
    if (!outcome) return undefined
    const timer = setTimeout(() => setOutcome(null), OUTCOME_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [outcome])
  const copy = async () => {
    const isCopied = (await copyOutcome(navigator.clipboard, command)) === COPIED
    // The page may have closed while the clipboard answered.
    if (!codeRef.current) return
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
