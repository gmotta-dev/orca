import type { ContextXRayCategory } from '../../../shared/pets/orca-tamagotchi-types'

export * from './context-xray-metrics'

export type ToolClassification = {
  category: ContextXRayCategory
  skillLabel?: string
  docLabel?: string
  counter?: 'read' | 'edit' | 'command'
}

const READ_TOOLS = new Set([
  'read',
  'read_file',
  'view_file',
  'grep',
  'glob',
  'list_dir',
  'find_by_name',
  'grep_search',
  'search',
  'ls',
  'cat'
])

const EDIT_TOOLS = new Set([
  'edit',
  'write',
  'edit_file',
  'write_file',
  'multi_edit',
  'notebookedit',
  'apply_patch',
  'patch',
  'replace_file_content',
  'multi_replace_file_content',
  'write_to_file'
])

const TERMINAL_TOOLS = new Set([
  'bash',
  'run_command',
  'exec_command',
  'shell',
  'shell_command',
  'terminal',
  'command_execution'
])

const SKILL_TOOLS = new Set(['skill', 'use_skill', 'read_skill'])

function normalizeSlashes(input: string): string {
  return input.replaceAll('\\', '/').replace(/\/+/g, '/').trim()
}

export function stripQuotes(input: string): string {
  const trimmed = input.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (typeof parsed === 'string') {
        return parsed.trim()
      }
    } catch {
      // Fall through to simple outer quote stripping.
    }
    return trimmed.slice(1, -1)
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function shortPathLabel(rawPath: string): string {
  const normalized = normalizeSlashes(stripQuotes(rawPath))
  const parts = normalized.split('/').filter(Boolean)
  const tail = parts.at(-1)
  const parent = parts.at(-2)
  if (tail && parent) {
    return `${parent}/${tail}`
  }
  return tail ?? normalized
}

export function isSkillPath(rawPath: string): boolean {
  const lower = normalizeSlashes(stripQuotes(rawPath)).toLowerCase()
  return (
    lower.endsWith('/skill.md') ||
    lower === 'skill.md' ||
    lower.includes('/.agents/skills/') ||
    lower.includes('/.claude/skills/') ||
    lower.includes('/builtin/skills/') ||
    (lower.includes('/skills/') && lower.endsWith('.md'))
  )
}

export function isDocPath(rawPath: string): boolean {
  const lower = normalizeSlashes(stripQuotes(rawPath)).toLowerCase()
  const base = lower.split('/').at(-1) ?? lower
  if (isSkillPath(lower)) {
    return false
  }
  return (
    base === 'agents.md' ||
    base === 'claude.md' ||
    base === 'readme.md' ||
    base === 'styleguide.md' ||
    base === 'contributing.md' ||
    lower.includes('/docs/') ||
    lower.endsWith('.md') ||
    lower.endsWith('.mdx')
  )
}

export function extractFilePathFromArgs(args: unknown): string | null {
  if (typeof args === 'string') {
    const trimmed = stripQuotes(args)
    if (trimmed.startsWith('{')) {
      try {
        return extractFilePathFromArgs(JSON.parse(trimmed))
      } catch {
        return null
      }
    }
    return trimmed.length > 0 ? trimmed : null
  }
  if (!args || typeof args !== 'object') {
    return null
  }
  const obj = args as Record<string, unknown>
  for (const key of [
    'file_path',
    'filePath',
    'path',
    'Path',
    'TargetFile',
    'AbsolutePath',
    'notebook_path',
    'skill',
    'skill_name'
  ]) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      return stripQuotes(val)
    }
  }
  return null
}

function extractCommandString(args: unknown): string | null {
  if (!args || typeof args !== 'object') {
    return null
  }
  const obj = args as Record<string, unknown>
  for (const key of ['command', 'CommandLine', 'cmd', 'script']) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      return stripQuotes(val)
    }
  }
  return null
}

export function classifyToolCall(toolName: string, args: unknown): ToolClassification {
  const lower = toolName.trim().toLowerCase()
  const filePath = extractFilePathFromArgs(args)

  if (SKILL_TOOLS.has(lower)) {
    return {
      category: 'skills',
      skillLabel: filePath ? shortPathLabel(filePath) : 'skill'
    }
  }
  if (EDIT_TOOLS.has(lower)) {
    return { category: 'codeEdit', counter: 'edit' }
  }
  if (TERMINAL_TOOLS.has(lower)) {
    const cmd = extractCommandString(args)
    if (cmd && /skill\.md/i.test(cmd)) {
      return { category: 'skills', skillLabel: 'SKILL.md', counter: 'command' }
    }
    return { category: 'terminal', counter: 'command' }
  }
  if (READ_TOOLS.has(lower) || filePath) {
    if (filePath && isSkillPath(filePath)) {
      return { category: 'skills', skillLabel: shortPathLabel(filePath), counter: 'read' }
    }
    if (filePath && isDocPath(filePath)) {
      return { category: 'docs', docLabel: shortPathLabel(filePath), counter: 'read' }
    }
    if (READ_TOOLS.has(lower)) {
      return { category: 'codeRead', counter: 'read' }
    }
  }
  return { category: 'chat' }
}

export function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const ms = Date.parse(raw)
    return Number.isFinite(ms) ? ms : null
  }
  return null
}

export function textLengthOf(value: unknown): number {
  if (typeof value === 'string') {
    return value.length
  }
  if (Array.isArray(value)) {
    let total = 0
    for (const item of value) {
      total += textLengthOf(item)
    }
    return total
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    if (typeof obj.text === 'string') {
      return obj.text.length
    }
    if (typeof obj.content === 'string') {
      return obj.content.length
    }
    if (Array.isArray(obj.content)) {
      return textLengthOf(obj.content)
    }
    try {
      return JSON.stringify(value).length
    } catch {
      return 0
    }
  }
  return 0
}
