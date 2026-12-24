import { createHash } from 'node:crypto'
import {
  type GitRuntimeOptions,
  gitOptionsForWorktree
} from '../../command-runner/git-runtime-options'
import { gitExecFileAsync } from '../../command-runner/git-exec-file'
import { literalPathspec } from '../git-pathspec'

/** Git's blob object ID; lives here because plugin chunks must stay out of the GitHub closure. */
export function gitBlobSha1(bytes: Uint8Array): string {
  return createHash('sha1').update(`blob ${bytes.byteLength}\0`).update(bytes).digest('hex')
}

/** The text `git diff` shows for a gitlink side. */
export function subprojectCommitText(oid: string): string {
  return `Subproject commit ${oid}\n`
}

export async function readGitlinkOidFromTree(
  worktreePath: string,
  ref: string,
  submodulePath: string,
  options: GitRuntimeOptions
): Promise<string> {
  try {
    const { stdout } = await gitExecFileAsync(
      ['ls-tree', ref, '--', literalPathspec(submodulePath, worktreePath, options)],
      gitOptionsForWorktree(worktreePath, options)
    )
    return stdout.match(/^160000 commit ([0-9a-f]+)\t/m)?.[1] ?? ''
  } catch {
    return ''
  }
}

export async function readGitlinkOidFromIndex(
  worktreePath: string,
  submodulePath: string,
  options: GitRuntimeOptions
): Promise<string> {
  try {
    const { stdout } = await gitExecFileAsync(
      ['ls-files', '-s', '--', literalPathspec(submodulePath, worktreePath, options)],
      gitOptionsForWorktree(worktreePath, options)
    )
    return stdout.match(/^160000 ([0-9a-f]+) /m)?.[1] ?? ''
  } catch {
    return ''
  }
}

export async function readWorkingSubmoduleHead(
  submoduleWorktreePath: string,
  options: GitRuntimeOptions
): Promise<string> {
  try {
    const { stdout } = await gitExecFileAsync(
      ['rev-parse', 'HEAD'],
      gitOptionsForWorktree(submoduleWorktreePath, options)
    )
    return stdout.trim()
  } catch {
    return ''
  }
}
