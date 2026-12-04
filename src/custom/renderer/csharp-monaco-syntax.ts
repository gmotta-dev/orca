import type * as Monaco from 'monaco-editor'

const csharpLanguage: Monaco.languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.cs',

  brackets: [
    { open: '{', close: '}', token: 'delimiter.curly' },
    { open: '[', close: ']', token: 'delimiter.square' },
    { open: '(', close: ')', token: 'delimiter.parenthesis' },
    { open: '<', close: '>', token: 'delimiter.angle' }
  ],

  controlKeywords:
    'if else switch case while do for foreach in break continue goto return throw try catch finally yield await when'.split(
      ' '
    ),

  constantKeywords: ['true', 'false', 'null', 'default'],

  typeDeclarationKeywords: ['class', 'struct', 'interface', 'enum', 'record'],

  namespaceFollows: ['namespace', 'using'],

  keywords:
    'abstract add alias allows and as ascending assembly async base bool by byte char checked const decimal delegate descending double dynamic equals event explicit extern field file fixed float from get global group implicit init int internal into is join let lock long managed method nameof new nint not notnull nuint object on operator or orderby out override param params partial private protected public readonly ref remove required sbyte scoped sealed select set short sizeof stackalloc static string this typeof uint ulong unchecked unmanaged unsafe ushort var virtual void volatile where with'.split(
      ' '
    ),

  operators:
    '=> ??= ?? || && == != <= >= <<= >>= >>>= << >> >>> ++ -- += -= *= /= %= &= |= ^= = + - * / % ! ~ & | ^ ? :'.split(
      ' '
    ),

  symbols: /[=><!~?:&|+\-*/^%]+/,
  escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})/,

  tokenizer: {
    root: [
      { include: '@whitespace' },

      // Standalone attributes at line start: [ApiController], [HttpGet("...")], [ProducesResponseType<T>(...)]
      [
        /\[(?=\s*(?:assembly|module|field|event|method|param|property|return|type)\s*:|\s*[A-Z]\w*)/,
        { token: 'delimiter.square', next: '@attribute' }
      ],

      // Member access: .Method(...) -> function, .Property -> key
      [/(\.)(\s*)([a-zA-Z_]\w*)(?=\s*(?:<[^<>{};()]+>\s*)?\()/, ['delimiter', '', 'function']],
      [/(\.)(\s*)([a-zA-Z_]\w*)/, ['delimiter', '', 'key']],

      // Function / method declarations and invocations (excluding keywords)
      [
        /@?[a-zA-Z_]\w*(?=\s*(?:<[^<>{};()]+>\s*)?\()/,
        {
          cases: {
            '@controlKeywords': 'keyword.flow',
            '@constantKeywords': 'constant',
            '@keywords': 'keyword',
            '@default': 'function'
          }
        }
      ],

      // Keywords, types, and variables
      [
        /@?[a-zA-Z_]\w*/,
        {
          cases: {
            '@namespaceFollows': { token: 'keyword', next: '@namespace' },
            '@typeDeclarationKeywords': { token: 'keyword', next: '@typeDeclaration' },
            new: { token: 'keyword', next: '@afterNew' },
            '@controlKeywords': 'keyword.flow',
            '@constantKeywords': 'constant',
            '@keywords': 'keyword',
            '^[A-Z]\\w*$': 'type',
            '@default': 'variable'
          }
        }
      ],

      // Interpolated string close braces
      [
        /}/,
        {
          cases: {
            '$S2==interpolatedstring': { token: 'string.quote', next: '@pop' },
            '$S2==litinterpstring': { token: 'string.quote', next: '@pop' },
            '$S2==rawinterpstring': { token: 'string.quote', next: '@pop' },
            '@default': '@brackets'
          }
        }
      ],

      [/[{}()[\]]/, '@brackets'],
      [/[<>](?!@symbols)/, '@brackets'],
      [
        /@symbols/,
        {
          cases: {
            '@operators': 'operator',
            '@default': ''
          }
        }
      ],

      // Numbers (float, hex, binary, integer with _ separators and C# suffixes)
      [/[0-9][0-9_]*\.[0-9_]+(?:[eE][+-]?[0-9_]+)?[fFdDmM]?/, 'number.float'],
      [/0[xX][0-9a-fA-F_]+[uUlL]*/, 'number.hex'],
      [/0[bB][01_]+[uUlL]*/, 'number.hex'],
      [/[0-9][0-9_]*(?:[eE][+-]?[0-9_]+)?[fFdDmMuUlL]*/, 'number'],

      [/[;,.]/, 'delimiter'],

      // Raw strings (C# 11+)
      [/\$"""/, { token: 'string.quote', next: '@rawinterpstring' }],
      [/"""/, { token: 'string.quote', next: '@rawstring' }],

      // Verbatim / interpolated / regular strings
      [/(?:\$@|@\$)"/, { token: 'string.quote', next: '@litinterpstring' }],
      [/@"/, { token: 'string.quote', next: '@litstring' }],
      [/\$"/, { token: 'string.quote', next: '@interpolatedstring' }],
      [/"([^"\\]|\\.)*$/, 'string.invalid'],
      [/"/, { token: 'string.quote', next: '@string' }],

      // Characters
      [/'[^\\']'/, 'string'],
      [/(')(@escapes)(')/, ['string', 'string.escape', 'string']],
      [/'/, 'string.invalid']
    ],

    namespace: [
      { include: '@whitespace' },
      [/var\b/, { token: 'keyword', next: '@pop' }],
      [/static\b/, 'keyword'],
      [/[a-zA-Z_]\w*/, 'type.namespace'],
      [/[.=]/, 'delimiter'],
      ['', '', '@pop']
    ],

    typeDeclaration: [
      { include: '@whitespace' },
      [/struct\b|class\b|ref\b/, 'keyword'],
      [/[a-zA-Z_]\w*/, { token: 'type', next: '@pop' }],
      ['', '', '@pop']
    ],

    afterNew: [
      { include: '@whitespace' },
      [/[A-Z]\w*/, { token: 'type', next: '@pop' }],
      ['', '', '@pop']
    ],

    attribute: [
      { include: '@whitespace' },
      [/\b(?:assembly|module|field|event|method|param|property|return|type)(?=\s*:)/, 'keyword'],
      [/[A-Z]\w*/, 'annotation'],
      [/</, { token: 'delimiter.angle', next: '@attributeGeneric' }],
      [/\(/, { token: 'delimiter.parenthesis', next: '@attributeArgs' }],
      [/[,.:]/, 'delimiter'],
      [/\]/, { token: 'delimiter.square', next: '@pop' }],
      ['', '', '@pop']
    ],

    attributeGeneric: [
      { include: '@whitespace' },
      [/[A-Z]\w*/, 'type'],
      [/@?[a-z_]\w*/, { cases: { '@keywords': 'keyword', '@default': 'type' } }],
      [/</, { token: 'delimiter.angle', next: '@push' }],
      [/>/, { token: 'delimiter.angle', next: '@pop' }],
      [/[,?.[\]]/, 'delimiter']
    ],

    attributeArgs: [
      [/\)/, { token: 'delimiter.parenthesis', next: '@pop' }],
      [/\(/, { token: 'delimiter.parenthesis', next: '@push' }],
      { include: '@root' }
    ],

    comment: [
      [/[^/*]+/, 'comment'],
      [/\*\//, 'comment', '@pop'],
      [/[/*]/, 'comment']
    ],

    string: [
      [/[^\\"]+/, 'string'],
      [/@escapes/, 'string.escape'],
      [/\\./, 'string.escape.invalid'],
      [/"/, { token: 'string.quote', next: '@pop' }]
    ],

    litstring: [
      [/[^"]+/, 'string'],
      [/""/, 'string.escape'],
      [/"/, { token: 'string.quote', next: '@pop' }]
    ],

    litinterpstring: [
      [/[^"{]+/, 'string'],
      [/""/, 'string.escape'],
      [/\{\{/, 'string.escape'],
      [/\}\}/, 'string.escape'],
      [/\{/, { token: 'string.quote', next: 'root.litinterpstring' }],
      [/"/, { token: 'string.quote', next: '@pop' }]
    ],

    interpolatedstring: [
      [/[^\\"{]+/, 'string'],
      [/@escapes/, 'string.escape'],
      [/\\./, 'string.escape.invalid'],
      [/\{\{/, 'string.escape'],
      [/\}\}/, 'string.escape'],
      [/\{/, { token: 'string.quote', next: 'root.interpolatedstring' }],
      [/"/, { token: 'string.quote', next: '@pop' }]
    ],

    rawstring: [
      [/"""/, { token: 'string.quote', next: '@pop' }],
      [/[^"]+/, 'string'],
      [/"/, 'string']
    ],

    rawinterpstring: [
      [/"""/, { token: 'string.quote', next: '@pop' }],
      [/\{\{/, 'string.escape'],
      [/\}\}/, 'string.escape'],
      [/\{/, { token: 'string.quote', next: 'root.rawinterpstring' }],
      [/[^"{]+/, 'string'],
      [/"/, 'string']
    ],

    whitespace: [
      [/^[ \t\v\f]*#\s*\w+/, 'metatag'],
      [/[ \t\v\f\r\n]+/, ''],
      [/\/\*/, 'comment', '@comment'],
      [/\/\/\/.*$/, 'comment.doc'],
      [/\/\/.*$/, 'comment']
    ]
  }
}

let csharpRegistered = false

export function registerEnhancedCSharpSyntax(monaco: Pick<typeof Monaco, 'languages'>): void {
  if (csharpRegistered) {
    return
  }
  csharpRegistered = true

  // Replaces Monaco's minimal built-in C# Monarch grammar with richer type, method, attribute, and member highlighting.
  monaco.languages.registerTokensProviderFactory('csharp', {
    create: async () => csharpLanguage
  })
}
