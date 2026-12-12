import changelog from '../../../CHANGELOG.md?raw'
import AiToolsPage from './AiToolsPage.jsx'
import ConnectionsPage from './ConnectionsPage.jsx'
import DevToolsPage from './DevToolsPage.jsx'
import GlossaryPage from './GlossaryPage.jsx'
import ImportExportPage from './ImportExportPage.jsx'
import LinksPage from './LinksPage.jsx'
import MapPage from './MapPage.jsx'
import MetricsPage from './MetricsPage.jsx'
import { HELP_SLUG } from './pages.js'
import PrimerPage from './PrimerPage.jsx'
import PrivacyPage from './PrivacyPage.jsx'
import ProblemsBody from './ProblemsBody.jsx'
import ProjectsPage from './ProjectsPage.jsx'
import ReportProblemPage from './ReportProblemPage.jsx'
import TroubleshootingPage from './TroubleshootingPage.jsx'
import WhatsNewPage from './WhatsNewPage.jsx'

// The body of each help page, by registry slug. A body is a component, so it may hold state and
// hooks. It gets `announce` and the route's `code` (problems only) from its view, and renders no
// `h1`: the view owns the page heading.
export const HELP_BODIES = Object.freeze({
  [HELP_SLUG.PROJECTS]: ProjectsPage,
  [HELP_SLUG.MAP]: MapPage,
  [HELP_SLUG.CONNECTIONS]: ConnectionsPage,
  [HELP_SLUG.METRICS]: MetricsPage,
  [HELP_SLUG.IMPORT_EXPORT]: ImportExportPage,
  [HELP_SLUG.LINKS]: LinksPage,
  [HELP_SLUG.AI_TOOLS]: AiToolsPage,
  [HELP_SLUG.VSM_PRIMER]: PrimerPage,
  [HELP_SLUG.GLOSSARY]: GlossaryPage,
  [HELP_SLUG.TROUBLESHOOTING]: TroubleshootingPage,
  [HELP_SLUG.REPORT_A_PROBLEM]: ReportProblemPage,
  [HELP_SLUG.PROBLEMS]: ProblemsBody,
  [HELP_SLUG.DEVTOOLS]: DevToolsPage,
  [HELP_SLUG.PRIVACY]: PrivacyPage,
  [HELP_SLUG.WHATS_NEW]: () => <WhatsNewPage changelog={changelog} />,
})
