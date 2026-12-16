import { createHash } from "node:crypto"
import { access, mkdir } from "node:fs/promises"
import path from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

import type { Dataset } from "../domain/history.js"
import { repositoryIdentity } from "../domain/repository.js"
import type { GitHistoryOptions } from "../insights/types.js"
import { collectGitRepository, type GitCollectionResult } from "./git.js"

const execFileAsync = promisify(execFile)

async function runGit(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { maxBuffer: 100 * 1024 * 1024 })
  return stdout
}

async function localGit(repositoryPath: string, args: string[]): Promise<string> {
  return runGit(["-C", repositoryPath, ...args])
}

export function remoteLocator(value: string): string {
  if (/^[^@/\s]+@[^:/\s]+:.+$/.test(value)) return value
  if (value.includes("://")) {
    const url = new URL(value)
    if (url.username || url.password || url.search || url.hash) {
      throw new Error("Repository URLs in config must not contain credentials; use Git credential helpers or an SSH agent.")
    }
    if (!["https:", "http:", "ssh:", "git:", "file:"].includes(url.protocol)) {
      throw new Error(`Unsupported Git transport "${url.protocol}".`)
    }
    return value
  }
  const identity = repositoryIdentity(value)
  return `https://${identity.host}/${identity.namespace}/${identity.name}.git`
}

async function advertisedDefaultBranch(remote: string): Promise<string> {
  const result = await runGit(["ls-remote", "--symref", remote, "HEAD"])
  const match = result.match(/^ref: refs\/heads\/(.+)\tHEAD$/m)
  if (!match) {
    throw new Error("The remote does not advertise a default branch in HEAD. Configure an explicit branch in the code-lifecycle insight.")
  }
  return match[1]
}

async function validateBranch(branch: string): Promise<void> {
  try {
    await runGit(["check-ref-format", "--branch", branch])
  } catch {
    throw new Error(`Invalid Git branch name "${branch}".`)
  }
}

async function localRefs(repositoryPath: string, branches: GitHistoryOptions["branches"]): Promise<string[]> {
  if (branches === "all") {
    return (await localGit(repositoryPath, ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"]))
      .split("\n").filter((ref) => ref && ref !== "refs/remotes/origin/HEAD")
  }
  const selected = Array.isArray(branches)
    ? branches
    : [await advertisedDefaultBranch((await localGit(repositoryPath, ["remote", "get-url", "origin"])).trim()).catch((error) => {
        throw new Error(`Cannot resolve the default branch from this checkout: ${error instanceof Error ? error.message : String(error)}`)
      })]
  const refs: string[] = []
  for (const branch of selected) {
    await validateBranch(branch)
    const candidates = [`refs/remotes/origin/${branch}`, `refs/heads/${branch}`]
    let found: string | undefined
    for (const candidate of candidates) {
      try {
        await localGit(repositoryPath, ["rev-parse", "--verify", candidate])
        found = candidate
        break
      } catch {
        // Try the local branch when its remote-tracking counterpart is absent.
      }
    }
    if (!found) throw new Error(`Branch "${branch}" is not available in the local checkout.`)
    refs.push(found)
  }
  return refs
}

export async function collectRepositoryGitHistory(
  datasetPath: string,
  repository: string,
  dataset: Dataset,
  options: GitHistoryOptions = {},
  checkoutPath = process.cwd(),
  allowUnconfiguredLocalCheckout = false
): Promise<GitCollectionResult> {
  const identity = repositoryIdentity(repository)
  let isGitCheckout = false
  try {
    await localGit(checkoutPath, ["rev-parse", "--show-toplevel"])
    isGitCheckout = true
  } catch {
    // Collection falls back to the managed bare mirror.
  }

  if (isGitCheckout) {
    let origin: string | undefined
    try {
      origin = await localGit(checkoutPath, ["remote", "get-url", "origin"])
    } catch {
      if (!allowUnconfiguredLocalCheckout) origin = undefined
    }
    const matches = origin
      ? repositoryIdentity(origin.trim()).identity === identity.identity
      : allowUnconfiguredLocalCheckout
    if (matches) {
      const refs = await localRefs(checkoutPath, options.branches ?? "default")
      return collectGitRepository(checkoutPath, dataset, { refs, limit: options.limit })
    }
  }
  return collectRemoteGitRepository(datasetPath, repository, dataset, options)
}

async function ensureMirror(mirrorPath: string, remote: string): Promise<void> {
  await mkdir(path.dirname(mirrorPath), { recursive: true })
  try {
    await access(mirrorPath)
  } catch {
    await runGit(["init", "--bare", mirrorPath])
  }
  try {
    await runGit(["-C", mirrorPath, "remote", "set-url", "origin", remote])
  } catch {
    await runGit(["-C", mirrorPath, "remote", "add", "origin", remote])
  }
}

export function mirrorPathForDataset(datasetPath: string, identity: string): string {
  const cacheDirectory = `${path.resolve(datasetPath)}.repocrumbs-cache`
  const key = createHash("sha256").update(identity).digest("hex")
  return path.join(cacheDirectory, `${key}.git`)
}

export async function collectRemoteGitRepository(
  datasetPath: string,
  repository: string,
  dataset: Dataset,
  options: GitHistoryOptions = {}
): Promise<GitCollectionResult> {
  const identity = repositoryIdentity(repository)
  const remote = remoteLocator(repository)
  return collectRemoteGitFromLocator(datasetPath, identity.identity, remote, dataset, options)
}

export async function collectRemoteGitFromLocator(
  datasetPath: string,
  identity: string,
  remote: string,
  dataset: Dataset,
  options: GitHistoryOptions = {}
): Promise<GitCollectionResult> {
  const branches = options.branches ?? "default"
  const selected = Array.isArray(branches)
    ? branches
    : branches === "default"
      ? [await advertisedDefaultBranch(remote)]
      : null

  if (selected) await Promise.all(selected.map(validateBranch))
  const mirrorPath = mirrorPathForDataset(datasetPath, identity)
  await ensureMirror(mirrorPath, remote)

  const refspecs = selected
    ? selected.map((branch) => `+refs/heads/${branch}:refs/remotes/origin/${branch}`)
    : ["+refs/heads/*:refs/remotes/origin/*"]
  await runGit([
    "-C", mirrorPath,
    "fetch", "--no-tags", "--prune",
    ...(options.limit ? [`--depth=${options.limit}`] : []),
    "origin",
    ...refspecs
  ])

  const refs = selected
    ? selected.map((branch) => `refs/remotes/origin/${branch}`)
    : (await runGit(["-C", mirrorPath, "for-each-ref", "--format=%(refname)", "refs/remotes/origin"]))
        .split("\n").filter(Boolean)
  if (refs.length === 0) throw new Error("The remote has no matching branches to collect.")
  return collectGitRepository(mirrorPath, dataset, { refs, limit: options.limit })
}
