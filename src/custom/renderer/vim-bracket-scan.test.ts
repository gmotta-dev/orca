import { describe, expect, it } from 'vitest'
import { scanForBracketInLines, type BracketLineSource } from './vim-bracket-scan'

function fromText(text: string): BracketLineSource {
  const lines = text.split('\n')
  return {
    lineCount: lines.length,
    getLine: (line) => lines[line] ?? ''
  }
}

/** Mirrors monaco-vim's `selectCompanionObject` range calculation for `a{` / `i{`. */
function selectBraceObject(
  source: BracketLineSource,
  cursor: { line: number; ch: number },
  inclusive: boolean
) {
  const curChar = source.getLine(cursor.line).charAt(cursor.ch)
  const offset = curChar === '{' ? 1 : 0
  const anchor = { line: cursor.line, ch: cursor.ch + offset }
  const start = scanForBracketInLines(source, anchor, -1, { bracketRegex: /[{}]/ })
  const end = scanForBracketInLines(source, anchor, 1, { bracketRegex: /[{}]/ })
  if (!start || !end) {
    return null
  }
  return inclusive
    ? { start, end: { line: end.line, ch: end.ch + 1 } }
    : { start: { line: start.line, ch: start.ch + 1 }, end }
}

describe('scanForBracketInLines', () => {
  const jsxBlock = [
    '{MARKETPLACE_CATEGORIES.map((category) => (',
    '  <SheetItem',
    '    testID={`marketplace-category-${category}`}',
    '    active={draft.includes(category)}',
    '    onPress={() => toggle(category)}',
    '    variant={{ selection: "multi" }}',
    '    key={category}',
    '  >',
    '    {MARKETPLACE_CATEGORY_LABELS[category]}',
    '  </SheetItem>',
    '))}'
  ].join('\n')

  it('finds outer braces across >10 nested braces from opening brace, interior, and closing brace', () => {
    const source = fromText(jsxBlock)
    const expectedAround = { start: { line: 0, ch: 0 }, end: { line: 10, ch: 3 } }
    const expectedInner = { start: { line: 0, ch: 1 }, end: { line: 10, ch: 2 } }

    // On opening `{`
    expect(selectBraceObject(source, { line: 0, ch: 0 }, true)).toEqual(expectedAround)
    expect(selectBraceObject(source, { line: 0, ch: 0 }, false)).toEqual(expectedInner)

    // Inside `<SheetItem`
    expect(selectBraceObject(source, { line: 1, ch: 5 }, true)).toEqual(expectedAround)

    // On closing `}`
    expect(selectBraceObject(source, { line: 10, ch: 2 }, true)).toEqual(expectedAround)
  })

  it('selects the innermost brace pair when cursor is inside nested braces', () => {
    const source = fromText(jsxBlock)
    // Cursor on `"multi"` inside `variant={{ selection: "multi" }}`
    const line5 = source.getLine(5)
    const multiCol = line5.indexOf('multi')
    const innerOpen = line5.indexOf('{', line5.indexOf('{') + 1)
    const innerClose = line5.indexOf('}')

    expect(selectBraceObject(source, { line: 5, ch: multiCol }, true)).toEqual({
      start: { line: 5, ch: innerOpen },
      end: { line: 5, ch: innerClose + 1 }
    })
  })

  it('handles opening brace at the end of a line without skipping the next line', () => {
    const source = fromText(['function f() {', '  return 1', '}'].join('\n'))
    expect(selectBraceObject(source, { line: 0, ch: 13 }, true)).toEqual({
      start: { line: 0, ch: 13 },
      end: { line: 2, ch: 1 }
    })
  })

  it('returns undefined without wrapping around or throwing when unmatched or empty', () => {
    const unmatched = fromText('const a = 1\nconst b = { x: 2 }\nconst c = 3')
    expect(selectBraceObject(unmatched, { line: 0, ch: 0 }, true)).toBeNull()
    expect(selectBraceObject(unmatched, { line: 2, ch: 5 }, true)).toBeNull()

    const noBrackets = fromText('plain text without brackets')
    expect(
      scanForBracketInLines(noBrackets, { line: 0, ch: 5 }, -1, { bracketRegex: /[{}]/ })
    ).toBeUndefined()
    expect(
      scanForBracketInLines(noBrackets, { line: 0, ch: 5 }, 1, { bracketRegex: /[{}]/ })
    ).toBeUndefined()
  })
})
