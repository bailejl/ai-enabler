import changelog from '../../../CHANGELOG.md?raw'
import GlossaryPage from './GlossaryPage.jsx'
import { WHATS_NEW_SLUG } from './pages.js'
import ProjectsPage from './ProjectsPage.jsx'
import WhatsNewPage from './WhatsNewPage.jsx'

// The body of each help page, by registry slug. A body is a component, so it may hold state and
// hooks. It gets `announce` from its view, and renders no `h1`: the view owns the page heading.
export const HELP_BODIES = Object.freeze({
  projects: ProjectsPage,
  glossary: GlossaryPage,
  [WHATS_NEW_SLUG]: () => <WhatsNewPage changelog={changelog} />,
})
