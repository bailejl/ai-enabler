// A project's fixed type, chosen at creation. The values, labels and fallbacks live here only.

const SOFTWARE = 'software'
const OFFICE = 'office'

export const PROJECT_TYPES = Object.freeze([SOFTWARE, OFFICE])

/** The type of a new project when none is chosen. Not the meaning of a record with no type. */
export const DEFAULT_PROJECT_TYPE = SOFTWARE

// Every project written before types existed was a software map.
const UNTYPED_RECORD_TYPE = SOFTWARE

const LABELS = Object.freeze({ [SOFTWARE]: 'Software', [OFFICE]: 'Office' })

export const isProjectType = (value) => PROJECT_TYPES.includes(value)

const knownOrUntyped = (value) => (isProjectType(value) ? value : UNTYPED_RECORD_TYPE)

/** The label shown to people; an unknown type reads as the untyped record type. */
export const projectTypeLabel = (type) => LABELS[knownOrUntyped(type)]

/** The other of the two types; an unknown type counts as the untyped record type first. */
export const otherProjectType = (type) => (knownOrUntyped(type) === OFFICE ? SOFTWARE : OFFICE)

/**
 * The known type of a record that carries a `type` field, else software.
 * Takes the record itself: a store index entry `{ id, name, type }` or the in-memory project
 * object `{ id, name, type }`. For a memory project `{ project, nodes, edges }` pass `.project`.
 */
export const typeOf = (record) => knownOrUntyped(record?.type)

/** A copy of the memory project `{ project, nodes, edges }` with `project.type` set. */
export const convertProjectType = (memoryProject, type) => ({
  ...memoryProject,
  project: { ...memoryProject.project, type },
})
