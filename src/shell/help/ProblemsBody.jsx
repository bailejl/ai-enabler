import ProblemPage from './ProblemPage.jsx'
import ProblemsIndexPage from './ProblemsIndexPage.jsx'

/**
 * The body of the Problems help page: one code's page when the route has a code, else the index.
 * @param {{ code?: string }} props A catalog code, or none.
 */
export default function ProblemsBody({ code }) {
  return code ? <ProblemPage code={code} /> : <ProblemsIndexPage />
}
