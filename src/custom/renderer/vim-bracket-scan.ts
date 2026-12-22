export type BracketScanPos = {
  line: number
  ch: number
}

export type BracketScanConfig = {
  bracketRegex?: RegExp
  maxScanLines?: number
}

export type BracketLineSource = {
  lineCount: number
  getLine: (line: number) => string
}

const MATCHING_BRACKETS: Record<string, { pair: string; dir: 1 | -1 }> = {
  '(': { pair: ')', dir: 1 },
  ')': { pair: '(', dir: -1 },
  '[': { pair: ']', dir: 1 },
  ']': { pair: '[', dir: -1 },
  '{': { pair: '}', dir: 1 },
  '}': { pair: '{', dir: -1 },
  '<': { pair: '>', dir: 1 },
  '>': { pair: '<', dir: -1 }
}

const DEFAULT_MAX_SCAN_LINES = 50_000

/**
 * Replaces monaco-vim's broken `CMAdapter.prototype.scanForBracket` (which caps at 10 bracket
 * matches, wraps around document boundaries, and dereferences `null` when no bracket exists).
 * Follows CodeMirror's contract: `dir > 0` starts at `pos`; `dir < 0` starts strictly before `pos`.
 */
export function scanForBracketInLines(
  source: BracketLineSource,
  pos: BracketScanPos,
  dir: number,
  config?: BracketScanConfig
): BracketScanPos | undefined {
  const { lineCount, getLine } = source
  if (lineCount <= 0 || dir === 0) {
    return undefined
  }

  const step: 1 | -1 = dir > 0 ? 1 : -1
  const bracketRegex = config?.bracketRegex
  const maxScanLines = config?.maxScanLines ?? DEFAULT_MAX_SCAN_LINES
  const stack: string[] = []

  let line: number
  let startCh: number

  if (step === 1) {
    if (pos.line >= lineCount) {
      return undefined
    }
    line = Math.max(0, pos.line)
    startCh = pos.line < 0 ? 0 : Math.max(0, pos.ch)
  } else {
    if (pos.line < 0) {
      return undefined
    }
    line = Math.min(lineCount - 1, pos.line)
    const lineText = getLine(line)
    startCh =
      pos.line >= lineCount ? lineText.length - 1 : Math.min(pos.ch - 1, lineText.length - 1)
  }

  const endLine =
    step === 1 ? Math.min(lineCount - 1, line + maxScanLines) : Math.max(0, line - maxScanLines)

  for (
    let currentLine = line;
    step === 1 ? currentLine <= endLine : currentLine >= endLine;
    currentLine += step
  ) {
    const text = getLine(currentLine)
    let ch = currentLine === line ? startCh : step === 1 ? 0 : text.length - 1

    for (; step === 1 ? ch < text.length : ch >= 0; ch += step) {
      const char = text[ch]
      const entry = MATCHING_BRACKETS[char]
      if (!entry) {
        continue
      }
      if (bracketRegex) {
        bracketRegex.lastIndex = 0
        if (!bracketRegex.test(char)) {
          continue
        }
      }

      if (entry.dir === step) {
        stack.push(char)
      } else if (stack.length === 0) {
        return { line: currentLine, ch }
      } else {
        const top = stack.at(-1)
        if (top && MATCHING_BRACKETS[top]?.pair === char) {
          stack.pop()
        } else {
          return undefined
        }
      }
    }
  }

  return undefined
}
