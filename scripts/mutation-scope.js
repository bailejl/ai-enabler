import { matchesGlob } from 'node:path'

// Picks the changed files Stryker should mutate on a pull request: those its `mutate` globs
// select. A `!`-prefixed glob excludes, as in stryker.config.mjs.
export const mutateTargets = (changedFiles, mutateGlobs) => {
  const includes = mutateGlobs.filter((glob) => !glob.startsWith('!'))
  const excludes = mutateGlobs.filter((glob) => glob.startsWith('!')).map((glob) => glob.slice(1))
  return changedFiles.filter(
    (file) =>
      includes.some((glob) => matchesGlob(file, glob)) &&
      !excludes.some((glob) => matchesGlob(file, glob)),
  )
}

// The changed files Stryker should mutate that still exist: a file the PR deletes has nothing to
// mutate. text is `git diff --name-only` output; exists(path) checks the working tree.
export const scopeFiles = ({ text, mutateGlobs, exists }) =>
  mutateTargets(parseFileList(text), mutateGlobs).filter((file) => exists(file))

// One path per line, as `git diff --name-only` prints them.
export const parseFileList = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
