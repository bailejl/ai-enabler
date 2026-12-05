import { useEffect, useRef } from 'react'
import { projectTypeLabel } from '../flow/projectType.js'
import FileInput from './FileInput.jsx'
import { helpPage } from './help/pages.js'
import WorksWith, { WORKS_WITH_VARIANT } from './help/WorksWith.jsx'
import { ROUTE, toHash } from './routes.js'

export const APP_NAME = 'AI Enabler'

const MAP_SKILLS = helpPage('map').skills

export const toDocumentTitle = (pageTitle) => `${pageTitle} · ${APP_NAME}`

export default function Header({
  projectName,
  projectType,
  onExport,
  onImportFile,
  importButtonRef,
  onLinkClick,
}) {
  const fileInputRef = useRef(null)

  useEffect(() => {
    document.title = toDocumentTitle(projectName)
  }, [projectName])

  return (
    <header className="header">
      <svg className="header__mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="5" cy="12" r="3" />
        <circle cx="19" cy="12" r="3" />
        <path d="M8 12h8" />
      </svg>
      <a className="header__brand" href="#/" onClick={onLinkClick}>
        {APP_NAME}
      </a>
      <span className="header__divider" role="separator" aria-orientation="vertical" />
      <span className="header__project" title={projectName}>
        {projectName}
      </span>
      <span className="header__type">{projectTypeLabel(projectType)}</span>
      <div className="header__actions">
        <a className="header__link" href={toHash({ name: ROUTE.HELP })} onClick={onLinkClick}>
          Help
        </a>
        <button
          ref={importButtonRef}
          type="button"
          className="button"
          aria-label="Import project (JSON)"
          onClick={() => fileInputRef.current.click()}
        >
          Import
        </button>
        <FileInput ref={fileInputRef} onFile={onImportFile} />
        <button
          type="button"
          className="button"
          aria-label="Export project (JSON)"
          onClick={onExport}
        >
          Export
        </button>
        <WorksWith
          skills={MAP_SKILLS}
          variant={WORKS_WITH_VARIANT.HEADER}
          onLinkClick={onLinkClick}
        />
      </div>
    </header>
  )
}
