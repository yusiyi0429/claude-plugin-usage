import type { On, RenderSurface } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'

const PANE = {
  plugin: 'plugin-usage',
  component: 'Pane',
  requestId: 'plugin-usage',
  props: {
    title: 'Plugin 使用情况',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const DAY = 24 * 60 * 60 * 1000
const NOW = 100 * DAY

const FILES: Record<string, string> = {
  '/home/me/.claude.json': JSON.stringify({
    pluginUsage: {
      'pstack@cursor-plugins': { usageCount: 12, lastUsedAt: NOW - 2 * 60 * 60 * 1000 },
      'playwright@inline': { usageCount: 30, lastUsedAt: NOW - 3 * DAY },
      'cc-plugin-diff@builtin': { usageCount: 0, lastUsedAt: 1 },
      'world@old-market': { usageCount: 7, lastUsedAt: NOW - 40 * DAY },
    },
    skillUsage: {
      'pstack:poteto-mode': { usageCount: 5 },
      'pstack:setup-pstack': { usageCount: 2 },
    },
  }),
  '/home/me/.claude/plugins/installed_plugins.json': JSON.stringify({
    plugins: { 'pstack@cursor-plugins': [{}], 'gopls-lsp@claude-plugins-official': [{}] },
  }),
  '/home/me/.claude/settings.json': JSON.stringify({
    enabledPlugins: { 'pstack@cursor-plugins': true, 'gopls-lsp@claude-plugins-official': false },
  }),
}

const TREND = {
  // Monday 30 November to Sunday 6 December 2026. world and juice are gone:
  // world still has a row in ~/.claude.json, juice has none left.
  days: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'],
  total: [1, 0, 1, 2, 1, 4, 1],
  plugins: {
    pstack: [1, 0, 0, 2, 0, 3, 1],
    playwright: [0, 0, 0, 0, 0, 1, 0],
    world: [0, 0, 0, 0, 1, 0, 0],
    juice: [0, 0, 1, 0, 0, 0, 0],
  },
  // Connectors: claude.ai's (a tool prefix that is their id) and the person's
  // own MCP servers. Figma is set up but unused this week.
  connectors: {
    counts: {
      Notion: [0, 2, 0, 0, 1, 0, 3],
      codegraph: [0, 0, 0, 0, 0, 1, 0],
    },
    prefixes: {
      'aaaa0001-0000-4000-8000-000000000001': 'Notion',
      claude_ai_Notion: 'Notion',
      'aaaa0002-0000-4000-8000-000000000002': 'Figma',
      codegraph: 'codegraph',
    },
    kinds: { Notion: 'claudeai', Figma: 'claudeai', codegraph: 'local' },
    configured: ['Notion', 'Figma', 'codegraph'],
  },
}

const NOTION = 'mcp__aaaa0001-0000-4000-8000-000000000001__notion-search'

type Loaded = { name: string; scope: string; state: 'enabled' | 'disabled' | 'failed' }[]

// What the session has loaded: world and juice are not among them.
const LOADED: Loaded = [
  { name: 'pstack', scope: 'user', state: 'enabled' },
  { name: 'playwright', scope: 'session', state: 'enabled' },
  { name: 'gopls-lsp', scope: 'user', state: 'disabled' },
  { name: 'cc-plugin-diff', scope: 'builtin', state: 'enabled' },
]

const engine = (
  on: On,
  files = FILES,
  trendOut: string | null = JSON.stringify(TREND),
  language: string | null = 'chinese',
  loaded: Loaded | null = LOADED,
) => {
  // The panes opened, by id.
  const opened: string[] = []

  on('config.list', () => ({
    value:
      language === null
        ? []
        : [{ key: 'language', label: 'Language', kind: 'string', value: language, provider: { kind: 'user' }, isLocked: false }],
  }) as never)
  // A stand-in for a call on $ answers { value: what it resolves to }: here { value, version }.
  on('state.get', { plugin: 'engine', key: 'plugins' }, () => ({ value: { value: loaded ?? undefined, version: 1 } }) as never)
  on('clock.now', () => ({ value: NOW }))
  on('command.register', () => ({ value: { command: 'plugin-usage' } }))
  on('ui.open', (_, e) => {
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('env.get', () => ({ value: '/home/me' }))
  on('fs.read', (_, e) => {
    const text = files[e.path]

    if (text === undefined) {
      throw new Error(`ENOENT ${e.path}`)
    }

    return { value: text }
  })
  on('process.run', () =>
    trendOut === null
      ? { value: { exitCode: 127, stdout: '', stderr: 'not found', isStdoutTruncated: false, isStderrTruncated: false } }
      : { value: { exitCode: 0, stdout: trendOut, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } },
  )

  return { opened }
}

const CARDS = ['desktop', 'vscode', 'mobile'] as const

type Pane = Mounted<RenderSurface, 'Pane'>

const last = async <P extends RenderSurface>(ui: Mounted<P, 'Pane'>, text: RegExp, type?: string) =>
  (await (ui as unknown as Pane).findAll(type ? { type, text } : { text })).at(-1)?.text

const rowKeys = async <P extends RenderSurface>(ui: Mounted<P, 'Pane'>) =>
  (await (ui as unknown as Pane).findAll({ type: 'Box' }))
    .map(one => one.key ?? '')
    .filter(key => key.startsWith('row-'))

// The start reads in the background; the command reads again and is awaited,
// so every check below meets the data, not the loading state.
const settle = async ($: Engine) => {
  await $.command.run({
    command: 'plugin-usage',
    args: '',
    origin: { kind: 'sdk' },
    presentation: { isFullscreen: false, columns: 80 },
  } as never)
}

const sessionStart = async ($: Engine) => {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'mcp__plugin_playwright_playwright__browser_click' })
  await $.tool.call({ tool: 'mcp__plugin_playwright_playwright__browser_snapshot' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await settle($)
}

// Uninstalled plugins show nowhere: no row, not in the facts, not in the week.
const WEEK_ALT = '近 7 天每天的插件调用：一 1, 二 0, 三 0, 四 2, 五 0, 六 4, 日 1'

test('cards: the week as bars, the facts and the ranked rows', async ($, on) => {
  engine(on)
  await sessionStart($)

  for (const surface of CARDS) {
    const ui = await $.ui.mount({ ...PANE, surface })

    // The week: its total, and a bar a day drawn as SVG, today's last.
    expect(await last(ui, /^8 次插件调用$/, 'Text')).toBeTruthy()
    const [chart, ...sparks] = await ui.findAll({ type: 'Svg' })
    expect(chart?.props.alt).toBe(WEEK_ALT)
    expect(String(chart?.props.source)).toMatch(/^<svg [^>]*>.*>今天<\/text><\/svg>$/)

    // The facts, a column each; this session's two playwright calls.
    expect(await last(ui, /^2已安装1已启用2用过1从未用过$/, 'Box')).toBeTruthy()
    expect(await last(ui, /^playwright 2$/, 'Text')).toBeTruthy()

    // Rows rank by the week first: pstack (7), then playwright (1).
    expect(await rowKeys(ui)).toEqual(['row-pstack@cursor-plugins', 'row-playwright@inline'])
    // The plugins' page holds the plugins' sparks alone: connectors have a page.
    expect(sparks.map(one => one.props.alt)).toEqual([
      'pstack: 1, 0, 0, 2, 0, 3, 1',
      'playwright: 0, 0, 0, 0, 0, 1, 0',
    ])
    expect(await ui.find({ key: 'conn-Notion' })).toBeUndefined()
    expect(await last(ui, /^pstackcursor-plugins7累计 12⌄$/, 'Box')).toBeTruthy()
    expect(await ui.find({ text: /world|juice|已卸载/ })).toBeUndefined()

    // Built-in plugins sit outside the facts and the list, in a group of their own.
    expect(await ui.find({ text: /cc-plugin-diff/ })).toBeUndefined()
    expect(await last(ui, /^Claude Code 内置插件 1$/, 'Text')).toBeTruthy()
    await ui.press({ key: 'builtin' })
    expect(await last(ui, /^diff$/, 'Text')).toBeTruthy()
    await ui.press({ key: 'builtin' })

    // pstack is on and used; gopls is off: nothing to suggest.
    expect(await ui.find({ text: /已启用但/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('terminal: the same, in characters', async ($, on) => {
  engine(on)
  await sessionStart($)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect(await last(ui, /^8$/)).toBe('8')
  expect(await last(ui, /一\s+二.*日/)).toBeTruthy()
  expect(await last(ui, /已安装 2.*用过 2.*从未用过 1/)).toBeTruthy()
  expect(await last(ui, /本会话\s+playwright 2/)).toBeTruthy()

  const rows = (await ui.findAll({ text: /^\S+\s+\S{7}\s+(\d+|–)\s+(\d+|–)/ })).map(one => one.text.split(/\s+/)[0])
  expect([...new Set(rows)]).toEqual(['pstack', 'playwright'])
  expect(await last(ui, /^pstack\s+▃·{2}▅·█▃\s+7\s+12$/)).toBeTruthy()
  expect(await ui.find({ text: /world|juice|已卸载/ })).toBeUndefined()

  expect(await ui.find({ text: /^cc-plugin-diff\s/ })).toBeUndefined()
  await ui.press({ key: 'builtin' })
  expect(await last(ui, /^diff\s*$/)).toBeTruthy()
  await ui.unmount()
})

test('without the session list, the install list decides what is gone', async ($, on) => {
  engine(on, FILES, JSON.stringify(TREND), 'chinese', null)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await last(ui, /^8 次插件调用$/, 'Text')).toBeTruthy()
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe(WEEK_ALT)
  expect(await rowKeys(ui)).toEqual(['row-pstack@cursor-plugins', 'row-playwright@inline'])
  expect(await ui.find({ text: /world|juice/ })).toBeUndefined()
  await ui.unmount()
})

test('a plugin the session has loaded counts, whatever the install list says', async ($, on) => {
  engine(on, FILES, JSON.stringify(TREND), 'chinese', [...LOADED, { name: 'world', scope: 'session', state: 'enabled' }])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await last(ui, /^9 次插件调用$/, 'Text')).toBeTruthy()
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe(WEEK_ALT.replace('五 0', '五 1'))
  expect(await rowKeys(ui)).toEqual(['row-pstack@cursor-plugins', 'row-playwright@inline', 'row-world@old-market'])
  expect(await ui.find({ text: /juice|已卸载/ })).toBeUndefined()
  await ui.unmount()
})

test('tabs and the detail of one plugin', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'tab-idle' })
  expect(await rowKeys(ui)).toEqual(['row-gopls-lsp@claude-plugins-official'])

  await ui.press({ key: 'tab-all' })
  expect(await rowKeys(ui)).toEqual([
    'row-pstack@cursor-plugins',
    'row-playwright@inline',
    'row-gopls-lsp@claude-plugins-official',
  ])

  await ui.press({ key: 'tab-used' })
  expect((await rowKeys(ui))[0]).toBe('row-pstack@cursor-plugins')

  // The chevron opens the detail under its row, and closes it again.
  await ui.press({ key: 'open-pstack@cursor-plugins' })
  expect(await last(ui, /^\/pstack:poteto-mode5$/, 'Box')).toBeTruthy()
  expect(await last(ui, /^已安装 · 已启用$/, 'Text')).toBeTruthy()
  await ui.press({ key: 'open-pstack@cursor-plugins' })
  expect(await ui.find({ text: /poteto-mode/ })).toBeUndefined()
  await ui.unmount()

  // The terminal picks one from a list instead.
  const text = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await text.select({ key: 'detail', value: 'pstack@cursor-plugins' })
  expect(await last(text, /poteto-mode/)).toMatch(/poteto-mode\s+5$/)
  await text.select({ key: 'detail', value: '' })
  expect(await text.find({ text: /poteto-mode/ })).toBeUndefined()
  await text.unmount()
})

// The app's own servers (ccd_*, visualize) and plugins' servers are not connectors.
const connectorCalls = async ($: Engine) => {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: NOTION })
  await $.tool.call({ tool: NOTION })
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan' })
  await $.tool.call({ tool: 'mcp__visualize__show_widget' })
  await $.tool.call({ tool: 'mcp__plugin_playwright_playwright__browser_click' })
  await settle($)
}

test('connectors: a page of their own, with their week, this session and the unused ones', async ($, on) => {
  engine(on)
  await connectorCalls($)

  for (const surface of CARDS) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'section-connectors' })

    // Their week: Notion's and codegraph's calls a day, as bars.
    expect(await last(ui, /^7 次连接器调用$/, 'Text')).toBeTruthy()
    const [chart, ...sparks] = await ui.findAll({ type: 'Svg' })
    expect(chart?.props.alt).toBe('近 7 天每天的连接器调用：一 0, 二 2, 三 0, 四 0, 五 1, 六 1, 日 3')
    expect(await last(ui, /^3已连接2近 7 天用过1本会话用过1近 7 天没用$/, 'Box')).toBeTruthy()

    // Ranked by the week: Notion (6), then codegraph (1).
    const keys = (await ui.findAll({ type: 'Box' })).map(one => one.key ?? '').filter(key => key.startsWith('conn-'))
    expect(keys).toEqual(['conn-Notion', 'conn-codegraph'])
    expect(await last(ui, /^Notionclaude\.ai · 本会话 26$/, 'Box')).toBeTruthy()
    expect(await last(ui, /^codegraph本机1$/, 'Box')).toBeTruthy()
    expect(sparks.map(one => String(one.props.alt))).toEqual([
      'Notion: 0, 2, 0, 0, 1, 0, 3',
      'codegraph: 0, 0, 0, 0, 0, 1, 0',
    ])

    // The unused ones, a chip each, never cut off in one long line.
    expect(await last(ui, /^近 7 天没用 1$/, 'Text')).toBeTruthy()
    expect((await ui.find({ key: 'idle-Figma' }))?.text).toBe('Figma')
    expect(await ui.find({ text: /ccd_turn|visualize/ })).toBeUndefined()
    expect(await rowKeys(ui)).toEqual([])

    await ui.press({ key: 'section-plugins' })
    expect(await ui.find({ key: 'conn-Notion' })).toBeUndefined()
    await ui.unmount()
  }

  const text = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await text.find({ text: /^Notion\s/ })).toBeUndefined()
  await text.press({ key: 'section-connectors' })
  expect(await last(text, /^7\s*次连接器调用 · 近 7 天$/)).toBeTruthy()
  expect(await last(text, /已连接 3.*近 7 天用过 2.*本会话用过 1.*近 7 天没用 1/)).toBeTruthy()
  expect(await last(text, /^Notion\s+·▅··▃·█\s+6\s+本会话 2$/)).toBeTruthy()
  expect(await last(text, /^codegraph\s+·{5}█·\s+1$/)).toBeTruthy()
  expect(await last(text, /近 7 天没用：Figma/)).toBeTruthy()
  await text.unmount()
})

test('a connector call before the week is read still counts', async ($, on) => {
  engine(on, FILES, null)
  await connectorCalls($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'section-connectors' })
  expect(await last(ui, /^aaaa0001claude\.ai · 本会话 2–$/, 'Box')).toBeTruthy()
  expect(await ui.find({ text: /ccd_turn|visualize/ })).toBeUndefined()
  await ui.unmount()
})

test('no python and no config: messages, not a crash', async ($, on) => {
  engine(on, {}, null)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle($)

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await last(ui, /读不到 ~\/\.claude\.json/, 'Text')).toBeTruthy()
    expect(await last(ui, /需要 python3/, 'Text')).toBeTruthy()
    expect(await ui.find({ type: 'Svg' })).toBeUndefined()
    await ui.unmount()
  }
})

test('English when the language setting is not Chinese, or unset', async ($, on) => {
  engine(on, FILES, JSON.stringify(TREND), null)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await last(ui, /^Last 7 days$/, 'Text')).toBeTruthy()
  expect(await last(ui, /^8 plugin calls$/, 'Text')).toBeTruthy()
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe(
    'Plugin calls per day, last 7 days: Mo 1, Tu 0, We 0, Th 2, Fr 0, Sa 4, Su 1',
  )
  expect(await last(ui, /^2Installed1Enabled2Used1Never used$/, 'Box')).toBeTruthy()
  expect((await ui.find({ key: 'section-connectors' }))?.text).toBe('Connectors')
  expect(await ui.find({ text: /已安装|本会话|刷新|今天|连接器/ })).toBeUndefined()

  await ui.press({ key: 'section-connectors' })
  expect(await last(ui, /^7 connector calls$/, 'Text')).toBeTruthy()
  expect(await last(ui, /^3Connected2Used, 7 days0Used here1Unused, 7 days$/, 'Box')).toBeTruthy()
  expect(await last(ui, /^Unused in 7 days 1$/, 'Text')).toBeTruthy()
  expect(await ui.find({ text: /已连接|本会话|刷新|今天|连接器/ })).toBeUndefined()
  await ui.press({ key: 'section-plugins' })
  await ui.unmount()

  const text = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await last(text, /plugin calls · last 7 days/)).toBeTruthy()
  expect(await last(text, /Mo\s+Tu.*Su/)).toBeTruthy()
  expect(await last(text, /Installed 2.*Never used 1/)).toBeTruthy()
  await text.unmount()
})

test('minimized to a widget: both weeks at a glance, no controls', async ($, on) => {
  engine(on)
  await connectorCalls($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } })
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect(await last(ui, /^8 次插件调用$/, 'Text')).toBeTruthy()
  expect(await last(ui, /^pstack 7 · playwright 1$/, 'Text')).toBeTruthy()
  expect(await last(ui, /^7 次连接器调用$/, 'Text')).toBeTruthy()
  expect(await last(ui, /^Notion 6 · codegraph 1$/, 'Text')).toBeTruthy()
  await ui.unmount()
})

// The desktop's line is 20px (`.cds-root`, 1.25rem); a Box's minHeight counts lines.
const LINE_PX = 20

type Drawn = { type?: string; props?: Record<string, unknown>; children?: unknown }

// Each picture of a drawn tree, with the element that holds it.
const pictures = (node: unknown, holder?: Drawn): [Drawn, Drawn | undefined][] => {
  if (node === null || typeof node !== 'object') return []
  const one = node as Drawn
  const own: [Drawn, Drawn | undefined][] = one.type === 'Svg' ? [[one, holder]] : []
  return [...own, ...[one.children].flat().flatMap(child => pictures(child, one))]
}

// A wheel tick asks the pane again, and the desktop draws the same tree anew:
// it lifts each picture out of the page on screen into the new one, then swaps
// the pages. A button holding focus is let go in between, and the page is
// measured without the pictures: the scroll drops by their height. So a picture
// taller than a line sits alone in a Box whose minHeight keeps its room.
test('scrolling redraws the same tree, each tall picture in a Box that keeps its room', async ($, on) => {
  engine(on)
  await connectorCalls($)

  for (const section of ['plugins', 'connectors'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await ui.press({ key: `section-${section}` })

    const before = JSON.stringify(await ui.drawn())
    await ui.redraw({ ...PANE.props, scroll: { offset: 12, bodyRows: 40 } })
    expect(JSON.stringify(await ui.drawn())).toBe(before)

    const tall = pictures(await ui.drawn()).filter(([svg]) => !(Number(svg.props?.height) <= LINE_PX))
    expect(tall.length).toBeGreaterThan(0)
    const loose = tall.filter(
      ([svg, box]) =>
        !(
          box?.type === 'Box' &&
          [box.children].flat().length === 1 &&
          Number(box.props?.minHeight) * LINE_PX >= Number(svg.props?.height)
        ),
    )
    expect(loose.map(([svg]) => String(svg.props?.alt))).toEqual([])
    await ui.unmount()
  }
})

// The pane waits to be asked: a new session opens nothing, /plugin-usage opens it.
test('a new session opens no pane; /plugin-usage opens it', async ($, on) => {
  const { opened } = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toEqual([])

  await settle($)
  expect(opened).toEqual(['plugin-usage'])
})
