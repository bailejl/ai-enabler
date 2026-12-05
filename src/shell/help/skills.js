// The skills the help pages describe: name, what it does for the user, and a prompt to try.
// Pure data. skills.test.js ties the names to the plugin's skill folders and to the registry.

const toSkill = ({ name, purpose, examplePrompt }) =>
  Object.freeze({ name, purpose, examplePrompt })

export const SKILLS = Object.freeze([
  toSkill({
    name: 'aie-guide',
    purpose:
      'Helps an AI assistant build, edit and explain your value stream map project, one small change at a time.',
    examplePrompt: 'Create a project for our checkout process and add its steps.',
  }),
  toSkill({
    name: 'aie-review',
    purpose:
      'Has an AI assistant review your project and report what is missing or wrong, without changing it.',
    examplePrompt: 'Review checkout.json and tell me what is missing.',
  }),
])

/** The skill named `name`, or null. */
export const skillByName = (name) => SKILLS.find((skill) => skill.name === name) ?? null
