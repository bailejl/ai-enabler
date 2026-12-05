import { useEffect, useId, useRef, useState } from 'react'
import { PROJECT_TYPES, projectTypeLabel } from '../flow/projectType.js'

export const FIXED_TYPE_TEXT =
  'Fixed after creation. To switch later, duplicate the project as the other type.'

/**
 * A modal dialog with one required project name field, for create and rename. `problems` are the
 * problems of the last refused submit: the field is marked invalid and described by them, and
 * focus returns to it. Mounted only while open, so closing it is unmounting it.
 * Given a `projectType` (the chosen one) and `onProjectTypeChange`, it also shows the "Project type"
 * choice, which create passes and rename does not.
 */
export default function ProjectNameDialog({
  title,
  label = 'Project name',
  submitText,
  initialName = '',
  problems,
  projectType,
  onProjectTypeChange,
  onSubmit,
  onCancel,
}) {
  const dialogRef = useRef(null)
  const fieldRef = useRef(null)
  const [name, setName] = useState(initialName)
  const headingId = useId()
  const fieldId = useId()
  const problemsId = useId()
  const typeGroupName = useId()
  const typeHintId = useId()

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  // On open and after each refused submit, so the user lands on the field to fix.
  useEffect(() => {
    fieldRef.current.focus()
  }, [problems])

  // A submit waits for the one before it, so a second Enter or click cannot save twice.
  const submitting = useRef(false)
  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    try {
      await onSubmit(name)
    } finally {
      submitting.current = false
    }
  }

  // Esc is a cancel; the dialog stays open until the state closes it.
  const handleCancelEvent = (event) => {
    event.preventDefault()
    onCancel()
  }

  const isInvalid = problems.length > 0
  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={headingId}
      onCancel={handleCancelEvent}
    >
      <form className="dialog__content" onSubmit={handleSubmit} noValidate>
        <h2 id={headingId} className="dialog__heading">
          {title}
        </h2>
        <label htmlFor={fieldId}>{label}</label>
        <input
          ref={fieldRef}
          id={fieldId}
          className="dialog__field"
          type="text"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? problemsId : undefined}
        />
        {projectType !== undefined && (
          <fieldset className="dialog__types" aria-describedby={typeHintId}>
            <legend>Project type</legend>
            {PROJECT_TYPES.map((value) => (
              <label key={value} className="dialog__type">
                <input
                  type="radio"
                  name={typeGroupName}
                  value={value}
                  checked={value === projectType}
                  onChange={() => onProjectTypeChange(value)}
                />
                {projectTypeLabel(value)}
              </label>
            ))}
            <p id={typeHintId} className="dialog__hint">
              {FIXED_TYPE_TEXT}
            </p>
          </fieldset>
        )}
        {isInvalid && (
          <ul id={problemsId} className="dialog__problems">
            {problems.map(({ message }, index) => (
              // Messages can repeat, so the position is the identity.
              <li key={index}>{message}</li>
            ))}
          </ul>
        )}
        <div className="dialog__actions">
          <button type="submit" className="button">
            {submitText}
          </button>
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}
