import { describe, expect, it } from 'vitest'
import { classifyToolCall, finalizeSessionDiagnostics } from './context-xray-classifier'
import { resolveSessionProject } from './context-xray-attribution'
import {
  parseAntigravityTranscriptLines,
  parseClaudeTranscriptLines,
  parseCodexTranscriptLines
} from './context-xray-parsers'
import {
  extractTranscriptTurnSnapshots,
  pickMatchingTurnSnapshot
} from './context-xray-turn-scanner'

describe('context-xray-classifier', () => {
  it('classifies Windows and POSIX skill, doc, code, edit, and terminal tool calls', () => {
    expect(
      classifyToolCall('read_file', {
        Path: 'C:\\Users\\dev\\.agents\\skills\\orca-cli\\SKILL.md'
      })
    ).toMatchObject({ category: 'skills', skillLabel: 'orca-cli/SKILL.md', counter: 'read' })

    expect(classifyToolCall('Read', { file_path: '/repo/docs/STYLEGUIDE.md' })).toMatchObject({
      category: 'docs',
      docLabel: 'docs/STYLEGUIDE.md',
      counter: 'read'
    })

    expect(classifyToolCall('Read', { file_path: '/repo/src/index.ts' })).toMatchObject({
      category: 'codeRead',
      counter: 'read'
    })

    expect(classifyToolCall('edit_file', { Path: '/repo/src/index.ts' })).toMatchObject({
      category: 'codeEdit',
      counter: 'edit'
    })

    expect(classifyToolCall('run_command', { CommandLine: 'pnpm test' })).toMatchObject({
      category: 'terminal',
      counter: 'command'
    })
  })

  it('parses Claude JSONL turns, dedupes usage, and attributes tool_result sizes to tool categories', () => {
    const lines = [
      JSON.stringify({
        sessionId: 'c1',
        cwd: '/work/orca',
        gitBranch: 'feat/pet',
        timestamp: '2026-12-09T10:00:00Z',
        requestId: 'req-1',
        message: {
          id: 'msg-1',
          model: 'claude-sonnet-4-5',
          usage: {
            input_tokens: 1000,
            output_tokens: 200,
            cache_read_input_tokens: 5000,
            cache_creation_input_tokens: 100
          },
          content: [
            {
              type: 'tool_use',
              id: 't1',
              name: 'Read',
              input: { file_path: '/work/orca/AGENTS.md' }
            },
            {
              type: 'tool_use',
              id: 't2',
              name: 'Read',
              input: { file_path: '/home/u/.claude/skills/foo/SKILL.md' }
            }
          ]
        }
      }),
      JSON.stringify({
        sessionId: 'c1',
        timestamp: '2026-12-09T10:02:00Z',
        message: {
          content: [
            { type: 'tool_result', tool_use_id: 't1', content: 'A'.repeat(400) },
            { type: 'tool_result', tool_use_id: 't2', content: 'B'.repeat(240) }
          ]
        }
      })
    ]

    const result = parseClaudeTranscriptLines('fallback', lines)
    expect(result.turns).toBe(1)
    expect(result.inputTokens).toBe(1000)
    expect(result.cacheReadTokens).toBe(5000)
    expect(result.outputTokens).toBe(200)
    expect(result.docsRead).toEqual(['orca/AGENTS.md'])
    expect(result.skillsRead).toEqual(['foo/SKILL.md'])
    expect(result.categoryChars.docs).toBeGreaterThanOrEqual(400)
    expect(result.categoryChars.skills).toBeGreaterThanOrEqual(240)
  })

  it('parses Codex JSONL cumulative token_count and response_item tool calls', () => {
    const lines = [
      JSON.stringify({
        timestamp: '2026-12-09T11:00:00Z',
        type: 'session_meta',
        payload: { id: 'cx1', cwd: 'H:\\dev\\repos\\orca', git: { branch: 'main' } }
      }),
      JSON.stringify({
        timestamp: '2026-12-09T11:01:00Z',
        type: 'turn_context',
        payload: { model: 'gpt-5.2-codex' }
      }),
      JSON.stringify({
        timestamp: '2026-12-09T11:01:30Z',
        type: 'response_item',
        payload: {
          type: 'function_call',
          call_id: 'call_1',
          name: 'exec_command',
          arguments: '{"cmd":"pnpm test"}'
        }
      }),
      JSON.stringify({
        timestamp: '2026-12-09T11:01:40Z',
        type: 'response_item',
        payload: { type: 'function_call_output', call_id: 'call_1', output: 'X'.repeat(300) }
      }),
      JSON.stringify({
        timestamp: '2026-12-09T11:02:00Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: {
              input_tokens: 10000,
              cached_input_tokens: 7000,
              output_tokens: 450
            }
          }
        }
      })
    ]

    const result = parseCodexTranscriptLines('fallback', lines)
    expect(result.sessionId).toBe('cx1')
    expect(result.branch).toBe('main')
    expect(result.inputTokens).toBe(3000)
    expect(result.cacheReadTokens).toBe(7000)
    expect(result.outputTokens).toBe(450)
    expect(result.commandCount).toBe(1)
    expect(result.categoryChars.terminal).toBeGreaterThanOrEqual(300)
  })

  it('parses Antigravity transcript turns with exact tokens and skill/doc attribution', () => {
    const lines = [
      JSON.stringify({
        type: 'USER_INPUT',
        created_at: '2026-12-10T01:43:02Z',
        content: 'hello orca'
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-10T01:43:05Z',
        model: 'gemini-4-neon-high',
        input_tokens: 4000,
        cache_read_tokens: 8000,
        output_tokens: 300,
        tool_calls: [
          {
            name: 'read_file',
            args: { Path: 'H:\\dev\\repos\\orca\\docs\\STYLEGUIDE.md' }
          }
        ]
      }),
      JSON.stringify({
        type: 'GENERIC',
        created_at: '2026-12-10T01:43:06Z',
        content: 'D'.repeat(500)
      })
    ]

    const result = parseAntigravityTranscriptLines('conv-1', lines)
    expect(result.turns).toBe(1)
    expect(result.inputTokens).toBe(4000)
    expect(result.cacheReadTokens).toBe(8000)
    expect(result.outputTokens).toBe(300)
    expect(result.docsRead).toEqual(['docs/STYLEGUIDE.md'])
    expect(result.categoryChars.docs).toBeGreaterThanOrEqual(500)
  })

  it('unescapes Antigravity JSON-quoted Windows paths and resolves them to the registered project', () => {
    const lines = [
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-10T01:43:05Z',
        model: 'gemini-4-neon-medium',
        input_tokens: 1000,
        cache_read_tokens: 0,
        output_tokens: 100,
        tool_calls: [
          {
            name: 'read_file',
            args: {
              Path: JSON.stringify('H:\\dev\\repos\\engineering-kit\\docs\\README.md')
            }
          }
        ]
      })
    ]

    const metrics = parseAntigravityTranscriptLines('conv-2', lines)
    expect(metrics.touchedPaths).toEqual(['H:\\dev\\repos\\engineering-kit\\docs\\README.md'])
    const resolved = resolveSessionProject(
      metrics,
      [
        {
          key: 'engineering kit',
          label: 'Engineering Kit',
          normalizedPath: 'h:/dev/repos/engineering-kit'
        }
      ],
      [{ key: 'engineering kit', label: 'Engineering Kit' }]
    )
    expect(resolved).toEqual({ key: 'engineering kit', label: 'Engineering Kit' })

    const workspaceMetrics = parseAntigravityTranscriptLines('conv-2-ws', [
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-14T10:00:00Z',
        input_tokens: 500,
        cache_read_tokens: 0,
        output_tokens: 50,
        tool_calls: [
          {
            name: 'read_file',
            args: {
              Path: JSON.stringify(
                'C:\\Users\\gabri\\orca\\workspaces\\engineering-kit\\Kit-Align-And-CLI-Fixes\\kit\\index.ts'
              )
            }
          }
        ]
      })
    ])
    expect(
      resolveSessionProject(
        workspaceMetrics,
        [
          {
            key: 'engineering kit',
            label: 'Engineering Kit',
            normalizedPath: 'f:/dev/repos/engineering-kit'
          }
        ],
        [{ key: 'engineering kit', label: 'Engineering Kit' }]
      )
    ).toEqual({ key: 'engineering kit', label: 'Engineering Kit' })

    const botMetrics = parseAntigravityTranscriptLines('conv-bot', [
      JSON.stringify({
        type: 'USER_INPUT',
        created_at: '2026-12-14T10:00:00Z',
        content:
          '<USER_REQUEST> [Orca: your other chats active in the last 48 h, newest first. `orca bot chats` lists them.]'
      })
    ])
    expect(botMetrics.isAutomationHint).toBe(true)
  })

  it('tracks peak turn tokens, thinking/tools split, re-reads, edit loops, failed commands, and top consumers', () => {
    const lines = [
      JSON.stringify({
        type: 'USER_INPUT',
        created_at: '2026-12-10T10:00:00Z',
        content: 'fix the tests'
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-10T10:00:10Z',
        model: 'gemini-4-neon-high',
        input_tokens: 2000,
        cache_read_tokens: 8000,
        output_tokens: 500,
        tool_calls: [
          { name: 'read_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'read_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'read_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'edit_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'edit_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'edit_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'edit_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'edit_file', args: { Path: '/repo/src/app.ts' } },
          { name: 'run_command', args: { CommandLine: 'pnpm test' } }
        ]
      }),
      ...Array.from({ length: 8 }, (_, idx) =>
        JSON.stringify({
          type: 'GENERIC',
          created_at: `2026-12-10T10:00:${String(11 + idx).padStart(2, '0')}Z`,
          content: 'C'.repeat(200)
        })
      ),
      JSON.stringify({
        type: 'GENERIC',
        created_at: '2026-12-10T10:00:25Z',
        content: `Command failed with exit code 1\n${'E'.repeat(1200)}`
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-10T10:00:35Z',
        model: 'gemini-4-neon-high',
        input_tokens: 3000,
        cache_read_tokens: 15000,
        output_tokens: 400
      })
    ]

    const metrics = parseAntigravityTranscriptLines('conv-diag', lines)
    const diagnostics = finalizeSessionDiagnostics(metrics)
    expect(metrics.peakTurnTokens).toBe(18400)
    expect(metrics.thinkingDurationMs).toBe(20000)
    expect(metrics.toolsDurationMs).toBe(15000)
    expect(metrics.failedCommandCount).toBe(1)
    expect(diagnostics.reReadFileCount).toBe(1)
    expect(diagnostics.editLoopCount).toBe(1)
    expect(diagnostics.topConsumers[0]).toMatchObject({ label: 'src/app.ts', kind: 'code' })
    expect(diagnostics.topConsumers.find((c) => c.kind === 'terminal')).toMatchObject({
      label: 'pnpm test',
      failedCount: 1
    })
  })

  it('slices multi-round transcripts and picks the round matching a response timestamp', () => {
    const lines = [
      JSON.stringify({
        type: 'USER_INPUT',
        created_at: '2026-12-10T10:00:00Z',
        content: 'first prompt'
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-10T10:00:05Z',
        input_tokens: 1000,
        cache_read_tokens: 2000,
        output_tokens: 200,
        tool_calls: [{ name: 'read_file', args: { Path: '/repo/docs/A.md' } }]
      }),
      JSON.stringify({
        type: 'USER_INPUT',
        created_at: '2026-12-10T10:05:00Z',
        content: 'second prompt'
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-10T10:05:10Z',
        input_tokens: 3000,
        cache_read_tokens: 6000,
        output_tokens: 500,
        tool_calls: [{ name: 'run_command', args: { CommandLine: 'pnpm test' } }]
      })
    ]

    const rounds = extractTranscriptTurnSnapshots('antigravity', 'conv-rounds', lines)
    expect(rounds).toHaveLength(2)
    expect(rounds[0]).toMatchObject({
      roundIndex: 1,
      totalRounds: 2,
      promptPreview: 'first prompt',
      totalTokens: 3200,
      chatTotalTokens: 12700,
      docsRead: ['docs/A.md']
    })
    expect(rounds[1]).toMatchObject({
      roundIndex: 2,
      totalRounds: 2,
      promptPreview: 'second prompt',
      totalTokens: 9500,
      commandCount: 1
    })

    const matchedFirst = pickMatchingTurnSnapshot(rounds, Date.parse('2026-12-10T10:00:06Z'))
    expect(matchedFirst?.roundIndex).toBe(1)
    const matchedSecond = pickMatchingTurnSnapshot(rounds, Date.parse('2026-12-10T10:05:11Z'))
    expect(matchedSecond?.roundIndex).toBe(2)
  })
})
