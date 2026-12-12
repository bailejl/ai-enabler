import { CURRENT_SCHEMA_VERSION } from './schema/version.js'

/**
 * The database version each save-file schema version is stored under. A new schema version gets a
 * higher database version, so opening the app closes the database in tabs left open from an older
 * build (they close it on `versionchange`) and their saves fail instead of dropping fields they do
 * not know. Version 1 held schemas up to 0.1.0.
 */
export const DATABASE_VERSION_FOR_SCHEMA = Object.freeze({ '0.2.0': 2 })

// The browser project store's layout: one database with an index of
// `{ id, name, modifiedAt, type, revision }` entries (an entry saved before project types has no
// `type`, one saved before revisions no `revision`, and a removed project leaves a tombstone; see
// storeRevision.js) and the save-file text of each project, both keyed by project id. The IndexedDB adapter and the e2e helpers that seed it read
// these names from here, so the two never drift apart.
export const STORE_LAYOUT = Object.freeze({
  database: 'ai-enabler',
  version: DATABASE_VERSION_FOR_SCHEMA[CURRENT_SCHEMA_VERSION],
  indexStore: 'index',
  filesStore: 'files',
})
