import changelog from '../../../CHANGELOG.md?raw'
import AiToolsPage from './AiToolsPage.jsx'
import ConnectionsPage from './ConnectionsPage.jsx'
import GlossaryPage from './GlossaryPage.jsx'
import ImportExportPage from './ImportExportPage.jsx'
import LinksPage from './LinksPage.jsx'
import MapPage from './MapPage.jsx'
import MetricsPage from './MetricsPage.jsx'
import { WHATS_NEW_SLUG } from './pages.js'
import PrimerPage from './PrimerPage.jsx'
import ProjectsPage from './ProjectsPage.jsx'
import TroubleshootingPage from './TroubleshootingPage.jsx'
import WhatsNewPage from './WhatsNewPage.jsx'

// The body of each help page, by registry slug. A body is a component, so it may hold state and
// hooks. It gets `announce` from its view, and renders no `h1`: the view owns the page heading.
export const HELP_BODIES = Object.freeze({
  projects: ProjectsPage,
  map: MapPage,
  connections: ConnectionsPage,
  metrics: MetricsPage,
  'import-export': ImportExportPage,
  links: LinksPage,
  'ai-tools': AiToolsPage,
  'vsm-primer': PrimerPage,
  glossary: GlossaryPage,
  troubleshooting: TroubleshootingPage,
  [WHATS_NEW_SLUG]: () => <WhatsNewPage changelog={changelog} />,
})
