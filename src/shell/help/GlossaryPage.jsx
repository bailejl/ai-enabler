import { glossary } from '../glossary.js'
import TermList from './TermList.jsx'

/** The help page for the glossary: every `glossary.js` entry as a term and its definition. */
export default function GlossaryPage() {
  return <TermList terms={glossary} />
}
