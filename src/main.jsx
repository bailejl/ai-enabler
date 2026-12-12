import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import DevCrashTrigger from './shell/DevCrashTrigger.jsx'
import ErrorBoundary from './shell/ErrorBoundary.jsx'
import { APP_RENDER_FAILED, APP_UNCAUGHT_ERROR } from './shell/crashCodes.js'
import { toJsonl } from './flow/diagnostics/jsonl.js'
import { installDevAccess } from './shell/devAccess.js'
import { diagnosticRecords, onRecord, reportError } from './shell/diagnostics.js'
import { installGlobalHandlers } from './shell/globalHandlers.js'
import { followOtherTabs } from './shell/usagePreference.js'
import { countProblem } from './shell/usageSender.js'
import { wireProblemCounts } from './shell/usageWiring.js'
import { APP_VERSION } from './shell/version.js'
import './index.css'

// First, so a problem recorded by anything below, including the global handlers, is counted.
wireProblemCounts({ onRecord, countProblem })
// For the page load, so another tab's saved choice replaces one this tab could not save.
followOtherTabs()

installGlobalHandlers(window, reportError)
if (import.meta.env.DEV) {
  installDevAccess(window, {
    version: APP_VERSION,
    diagnosticsText: () => toJsonl(diagnosticRecords()),
  })
}

// React writes no console output of its own: the boundary reports a caught render error;
// onUncaughtError reports one that escapes it, and onRecoverableError one React recovered from.
createRoot(document.getElementById('root'), {
  onCaughtError: () => {},
  onUncaughtError: (error) => reportError(APP_RENDER_FAILED, error),
  onRecoverableError: (error) => reportError(APP_UNCAUGHT_ERROR, error),
}).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      {import.meta.env.DEV && <DevCrashTrigger />}
    </ErrorBoundary>
  </StrictMode>,
)
