import { describe, expect, it } from 'vitest'
import {
  extractLocalSchemaRefs,
  extractTopLevelJsonSchema,
  normalizeMonacoSchemaUri,
  resolveLocalJsonSchemaTarget
} from './monaco-json-schema-utils'

describe('extractTopLevelJsonSchema', () => {
  it('extracts top-level $schema from standard JSON and JSONC with comments', () => {
    expect(
      extractTopLevelJsonSchema('{\n  "$schema": "../../kit.docs.schema.json",\n  "name": "a"\n}')
    ).toBe('../../kit.docs.schema.json')

    expect(
      extractTopLevelJsonSchema(
        '\uFEFF// leading comment\n{\n  /* block */\n  "other": { "$schema": "./nested.json" },\n  "$schema": "./node_modules/@gabriel.pmtt/engineering-kit/schema.json"\n}'
      )
    ).toBe('./node_modules/@gabriel.pmtt/engineering-kit/schema.json')
  })

  it('ignores $schema nested inside child objects or arrays', () => {
    expect(
      extractTopLevelJsonSchema(
        '{\n  "nested": { "$schema": "./wrong.json" },\n  "arr": [{ "$schema": "./also-wrong.json" }]\n}'
      )
    ).toBeNull()
  })

  it('extracts $schema even when later JSON content is mid-edit and syntactically invalid', () => {
    expect(extractTopLevelJsonSchema('{\n  "$schema": "./schema.json",\n  "incomplete": ')).toBe(
      './schema.json'
    )
  })
})

describe('resolveLocalJsonSchemaTarget', () => {
  it('resolves relative paths against Windows paths and vscode-remote model URIs', () => {
    const target = resolveLocalJsonSchemaTarget(
      '../../kit.docs.schema.json',
      'C:\\repo\\docs\\guide\\page.json',
      'vscode-remote://a1b2c3d4e5f60708/c%3A/repo/docs/guide/page.json'
    )
    expect(target).not.toBeNull()
    expect(target?.diskPath).toBe('C:/repo/kit.docs.schema.json')
    expect(target?.monacoUri).toBe(
      'vscode-remote://a1b2c3d4e5f60708/c%3A/repo/kit.docs.schema.json'
    )
    expect(target?.normalizedMonacoUri).toBe(
      normalizeMonacoSchemaUri('vscode-remote://a1b2c3d4e5f60708/c%3A/repo/kit.docs.schema.json')
    )
  })

  it('resolves ./node_modules relative paths on POSIX and file:// model URIs', () => {
    const target = resolveLocalJsonSchemaTarget(
      './node_modules/@gabriel.pmtt/engineering-kit/schema.json',
      '/Users/dev/project/config.json',
      'file:///Users/dev/project/config.json'
    )
    expect(target).not.toBeNull()
    expect(target?.diskPath).toBe(
      '/Users/dev/project/node_modules/@gabriel.pmtt/engineering-kit/schema.json'
    )
    expect(target?.monacoUri).toBe(
      'file:///Users/dev/project/node_modules/%40gabriel.pmtt/engineering-kit/schema.json'
    )
    expect(target?.normalizedMonacoUri).toBe(
      'file:///Users/dev/project/node_modules/@gabriel.pmtt/engineering-kit/schema.json'
    )
  })

  it('resolves file:// schema URIs and ignores http(s) and internal # refs', () => {
    const fileTarget = resolveLocalJsonSchemaTarget(
      'file:///C:/repo/kit.docs.schema.json',
      'C:\\repo\\docs\\page.json',
      'file:///c%3A/repo/docs/page.json'
    )
    expect(fileTarget?.diskPath).toBe('C:/repo/kit.docs.schema.json')
    expect(fileTarget?.monacoUri).toBe('file:///C:/repo/kit.docs.schema.json')

    expect(
      resolveLocalJsonSchemaTarget(
        'https://json.schemastore.org/package.json',
        '/repo/package.json',
        'file:///repo/package.json'
      )
    ).toBeNull()

    expect(
      resolveLocalJsonSchemaTarget('#/definitions/foo', '/repo/a.json', 'file:///repo/a.json')
    ).toBeNull()
  })
})

describe('extractLocalSchemaRefs', () => {
  it('collects unique local $ref file targets while skipping internal pointers and http URLs', () => {
    const refs = extractLocalSchemaRefs({
      properties: {
        a: { $ref: './common.schema.json#/definitions/A' },
        b: { $ref: './common.schema.json#/definitions/B' },
        c: { $ref: '#/definitions/Local' },
        d: { $ref: 'https://example.com/remote.schema.json' },
        e: { $ref: '../shared/base.schema.json' }
      }
    })
    expect(refs).toEqual(['./common.schema.json', '../shared/base.schema.json'])
  })
})
