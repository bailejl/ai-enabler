import { existsSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { HELP_PAGES } from './pages.js'
import { SKILLS, skillByName } from './skills.js'

const SKILLS_DIR = new URL('../../../plugin/skills/', import.meta.url)
const bySortOrder = (names) => [...names].sort()

const shippedSkillNames = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .filter((entry) => existsSync(new URL(`${entry.name}/SKILL.md`, SKILLS_DIR)))
  .map((entry) => entry.name)
const registrySkillNames = HELP_PAGES.flatMap(({ skills }) => skills)
const listedSkillNames = SKILLS.map(({ name }) => name)

describe('the skills help names', () => {
  test('the plugin ships at least one skill, so the checks below cannot pass on nothing', () => {
    expect(shippedSkillNames.length).toBeGreaterThan(0)
  })

  test('the registry names exactly the skill folders that hold a SKILL.md', () => {
    expect(bySortOrder(new Set(registrySkillNames))).toEqual(bySortOrder(shippedSkillNames))
  })

  test('skills.js lists exactly the skill folders that hold a SKILL.md', () => {
    expect(bySortOrder(listedSkillNames)).toEqual(bySortOrder(shippedSkillNames))
    expect(new Set(listedSkillNames).size).toBe(listedSkillNames.length)
  })

  test.each(SKILLS)('$name has a purpose and an example prompt', (skill) => {
    expect(skill.purpose.trim()).not.toBe('')
    expect(skill.examplePrompt.trim()).not.toBe('')
  })

  test('the skills and each skill are frozen', () => {
    expect(Object.isFrozen(SKILLS)).toBe(true)
    SKILLS.forEach((skill) => expect(Object.isFrozen(skill)).toBe(true))
  })
})

describe('skillByName', () => {
  test('finds a skill by name and is null for others', () => {
    expect(skillByName('aie-review')).toBe(SKILLS.find(({ name }) => name === 'aie-review'))
    expect(skillByName('aie-nope')).toBeNull()
  })
})
