import { atom, read, update } from 'claude-code'
import type { ElementTable, EngineInterface as Engine, Register } from 'claude-code'

import type {
  ConnectorKind,
  Connectors,
  Filter,
  Lang,
  PluginRow,
  Section,
  SessionHit,
  SessionHits,
  SkillCount,
  Totals,
  Trend,
} from '../types'

const PANE = 'plugin-usage'
const DAY = 24 * 60 * 60 * 1000
const STALE_DAYS = 30
const TREND_DAYS = 7
const TREND_EVERY = 10 * 60 * 1000
const CHART_ROWS = 4
const NAME_WIDTH = 20

// Change a tag when that value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const totals = atom({ plugin: 'plugin-usage', key: 'totals' } as const, null, {
  shape: 'totals-3',
})
const trend = atom({ plugin: 'plugin-usage', key: 'trend' } as const, null, {
  shape: 'trend-3',
})
const session = atom({ plugin: 'plugin-usage', key: 'session' } as const, {}, {
  shape: 'session-1',
})
// This session's MCP calls outside plugins, by the tool name's server part;
// which of them are connectors is decided when drawing.
const connectorSession = atom({ plugin: 'plugin-usage', key: 'connectorSession' } as const, {}, {
  shape: 'session-1',
})
const filter = atom({ plugin: 'plugin-usage', key: 'filter' } as const, 'used', {
  shape: 'filter-2',
})
const section = atom({ plugin: 'plugin-usage', key: 'section' } as const, 'plugins', {
  shape: 'section-1',
})
const expanded = atom({ plugin: 'plugin-usage', key: 'expanded' } as const, null, {
  shape: 'expanded-1',
})
const showBuiltin = atom({ plugin: 'plugin-usage', key: 'showBuiltin' } as const, false)
const lang = atom({ plugin: 'plugin-usage', key: 'lang' } as const, 'en', { shape: 'lang-1' })

type Usage = Record<string, { usageCount?: number; lastUsedAt?: number }>

// ---------- words ----------

// The pane speaks the language Claude Code's `language` setting names:
// Chinese when it names Chinese, English otherwise (and when it is unset).
const WORDS = {
  zh: {
    title: 'Plugin 使用情况',
    command: '打开 Plugin 使用情况面板',
    opened: 'Plugin 使用情况面板已打开。',
    week: (days: number) => `次插件调用 · 近 ${days} 天`,
    lastDays: (days: number) => `近 ${days} 天`,
    calls: '次插件调用',
    today: '今天',
    chartAlt: (days: number, list: string) => `近 ${days} 天每天的插件调用：${list}`,
    plugins: '插件',
    totalOf: (count: number) => `累计 ${count}`,
    builtinTitle: 'Claude Code 内置插件',
    builtinNote: '在后台工作，不计调用',
    weekdays: ['一', '二', '三', '四', '五', '六', '日'],
    facts: ['已安装', '已启用', '用过', '从未用过'],
    session: '本会话',
    tabs: { used: '用过的', all: '全部', idle: '从未用过' } satisfies Record<Filter, string>,
    loading: '读取中…',
    empty: '这里没有插件。',
    columns: ['插件', '近 7 天', '7天', '累计'],
    disabled: '已停用',
    detail: '看一个插件的详情',
    none: '不看',
    local: '本地',
    installed: (is: boolean) => (is ? '已安装' : '不在安装列表'),
    enabled: (is: boolean | null) => (is === null ? '无启用开关' : is ? '已启用' : '已停用'),
    uses: (count: number, ago: string, here?: number) =>
      `累计 ${count} 次 · 最近 ${ago}${here ? ` · 本会话 ${here} 次` : ''}`,
    stale: (days: number) => `已启用但 ${days} 天没用：`,
    list: '、',
    builtin: (count: number) => `Claude Code 内置插件 · ${count} 个，在后台工作，不计调用`,
    times: (count: number) => `${count} 次`,
    sections: { plugins: '插件', connectors: '连接器' } satisfies Record<Section, string>,
    connectorCalls: '次连接器调用',
    connectorWeek: (days: number) => `次连接器调用 · 近 ${days} 天`,
    connectorChartAlt: (days: number, list: string) => `近 ${days} 天每天的连接器调用：${list}`,
    connectorFacts: ['已连接', '近 7 天用过', '本会话用过', '近 7 天没用'],
    connectorColumns: ['连接器', '近 7 天', '7天'],
    connectorEmpty: '没有连接器。',
    kinds: { claudeai: 'claude.ai', local: '本机' } satisfies Record<ConnectorKind, string>,
    here: (count: number) => `本会话 ${count}`,
    connectorIdle: (days: number) => `近 ${days} 天没用：`,
    idleTitle: (days: number) => `近 ${days} 天没用`,
    show: '展开',
    hide: '收起',
    refresh: '刷新',
    footer: (ago: string) => `更新于 ${ago} · 累计来自 ~/.claude.json，7 天来自会话记录`,
    never: '从未',
    now: '刚刚',
    minutes: (n: number) => `${n} 分钟前`,
    hours: (n: number) => `${n} 小时前`,
    days: (n: number) => `${n} 天前`,
    errors: {
      'no-home': '读不到 HOME',
      'no-config': '读不到 ~/.claude.json',
      'no-python': '没能统计近 7 天的记录（需要 python3）',
    } as Record<string, string>,
  },
  en: {
    title: 'Plugin usage',
    command: 'Open the plugin usage pane',
    opened: 'Plugin usage pane opened.',
    week: (days: number) => `plugin calls · last ${days} days`,
    lastDays: (days: number) => `Last ${days} days`,
    calls: 'plugin calls',
    today: 'Today',
    chartAlt: (days: number, list: string) => `Plugin calls per day, last ${days} days: ${list}`,
    plugins: 'Plugins',
    totalOf: (count: number) => `${count} total`,
    builtinTitle: 'Built-in plugins',
    builtinNote: 'Claude Code’s own, at work in the background, not counted',
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    facts: ['Installed', 'Enabled', 'Used', 'Never used'],
    session: 'This session',
    tabs: { used: 'Used', all: 'All', idle: 'Never used' } satisfies Record<Filter, string>,
    loading: 'Loading…',
    empty: 'No plugins here.',
    columns: ['Plugin', '7 days', '7d', 'Total'],
    disabled: 'disabled',
    detail: 'Details for',
    none: 'None',
    local: 'local',
    installed: (is: boolean) => (is ? 'installed' : 'not in the install list'),
    enabled: (is: boolean | null) => (is === null ? 'no on/off switch' : is ? 'enabled' : 'disabled'),
    uses: (count: number, ago: string, here?: number) =>
      `${count} uses · last ${ago}${here ? ` · ${here} this session` : ''}`,
    stale: (days: number) => `Enabled, unused for ${days} days: `,
    list: ', ',
    builtin: (count: number) =>
      `Claude Code built-in plugins · ${count}, at work in the background, not counted`,
    times: (count: number) => `${count}`,
    sections: { plugins: 'Plugins', connectors: 'Connectors' } satisfies Record<Section, string>,
    connectorCalls: 'connector calls',
    connectorWeek: (days: number) => `connector calls · last ${days} days`,
    connectorChartAlt: (days: number, list: string) =>
      `Connector calls per day, last ${days} days: ${list}`,
    connectorFacts: ['Connected', 'Used, 7 days', 'Used here', 'Unused, 7 days'],
    connectorColumns: ['Connector', '7 days', '7d'],
    connectorEmpty: 'No connectors.',
    kinds: { claudeai: 'claude.ai', local: 'local' } satisfies Record<ConnectorKind, string>,
    here: (count: number) => `${count} this session`,
    connectorIdle: (days: number) => `Unused in ${days} days: `,
    idleTitle: (days: number) => `Unused in ${days} days`,
    show: 'Show',
    hide: 'Hide',
    refresh: 'Refresh',
    footer: (ago: string) => `Updated ${ago} · totals from ~/.claude.json, 7 days from transcripts`,
    never: 'never',
    now: 'just now',
    minutes: (n: number) => `${n}m ago`,
    hours: (n: number) => `${n}h ago`,
    days: (n: number) => `${n}d ago`,
    errors: {
      'no-home': 'HOME is not set',
      'no-config': 'Cannot read ~/.claude.json',
      'no-python': 'Could not count the last 7 days (needs python3)',
    } as Record<string, string>,
  },
} as const

type Words = (typeof WORDS)[Lang]

const FILTERS: Filter[] = ['used', 'all', 'idle']
const SECTIONS: Section[] = ['plugins', 'connectors']
const GLANCE_TOP = 3

// Only marketplace plugins are listed in installed_plugins.json; inline,
// built-in and synced ones never are, so their absence says nothing.
const LOCAL_SOURCES = ['inline', 'builtin', 'synced', '']

const BLOCKS = ' ▁▂▃▄▅▆▇█'

// ---------- data ----------

const splitKey = (key: string) => {
  const at = key.lastIndexOf('@')

  return at > 0
    ? { name: key.slice(0, at), source: key.slice(at + 1) }
    : { name: key, source: '' }
}

const readJson = async ($: Engine, path: string): Promise<Record<string, unknown>> => {
  try {
    return JSON.parse(await $.fs.read(path)) as Record<string, unknown>
  } catch {
    return {}
  }
}

// The `/config` row first (the value in force); the user settings file when
// the menu has no such row.
const detectLang = async ($: Engine): Promise<Lang> => {
  let value: unknown

  try {
    value = (await $.config.list()).find(row => row.key === 'language')?.value
  } catch {
    value = undefined
  }

  if (value === undefined || value === null || value === '') {
    const home = await $.env.get('HOME')
    value = home ? (await readJson($, `${home}/.claude/settings.json`)).language : undefined
  }

  return /chinese|中文|汉语|漢語|华语|華語|普通话|mandarin|cantonese|^zh/i.test(String(value ?? ''))
    ? 'zh'
    : 'en'
}

const loadTotals = async ($: Engine): Promise<Totals> => {
  const now = await $.clock.now()
  const home = await $.env.get('HOME')

  if (!home) {
    return { rows: [], readAt: now, error: 'no-home' }
  }

  const config = await readJson($, `${home}/.claude.json`)
  const installed = await readJson($, `${home}/.claude/plugins/installed_plugins.json`)
  const settings = await readJson($, `${home}/.claude/settings.json`)

  const pluginUsage = (config.pluginUsage ?? {}) as Usage
  const skillUsage = (config.skillUsage ?? {}) as Usage
  const enabled = (settings.enabledPlugins ?? {}) as Record<string, boolean>
  const installedKeys = Object.keys((installed.plugins ?? {}) as Record<string, unknown>)

  const keys = new Set([...Object.keys(pluginUsage), ...installedKeys])
  const rows: PluginRow[] = [...keys].map(key => {
    const { name, source } = splitKey(key)
    const usage = pluginUsage[key] ?? {}
    const skills: SkillCount[] = Object.entries(skillUsage)
      .filter(([skill]) => skill.startsWith(`${name}:`))
      .map(([skill, one]) => ({ name: skill.slice(name.length + 1), count: one.usageCount ?? 0 }))
      .sort((a, b) => b.count - a.count)

    return {
      key,
      name,
      source,
      count: usage.usageCount ?? 0,
      lastUsedAt: (usage.usageCount ?? 0) > 0 ? (usage.lastUsedAt ?? 0) : 0,
      skillUses: skills.reduce((sum, one) => sum + one.count, 0),
      skills,
      isInstalled: installedKeys.includes(key),
      isEnabled: enabled[key] ?? null,
    }
  })

  return { rows, readAt: now, error: Object.keys(config).length === 0 ? 'no-config' : null }
}

// The per-day counts come from the transcripts, scanned by scripts/trend.py.
const loadTrend = async ($: Engine, known: string[]): Promise<Trend> => {
  const now = await $.clock.now()
  const script = `${$.plugin.root}/scripts/trend.py`
  const init = { stdin: JSON.stringify(known), timeoutMs: 60_000 }

  for (const python of ['python3', '/usr/bin/python3']) {
    try {
      const run = await $.process.run([python, '-I', script, String(TREND_DAYS)], init)

      if (run.exitCode === 0) {
        const parsed = JSON.parse(run.stdout) as Pick<Trend, 'days' | 'total' | 'plugins'> &
          Partial<Pick<Trend, 'connectors'>>

        return {
          days: parsed.days,
          total: parsed.total,
          plugins: parsed.plugins,
          connectors: { ...NO_CONNECTORS, ...parsed.connectors },
          readAt: now,
          error: null,
        }
      }
    } catch {
      // try the next interpreter
    }
  }

  return { days: [], total: [], plugins: {}, connectors: NO_CONNECTORS, readAt: now, error: 'no-python' }
}

const NO_CONNECTORS: Connectors = { counts: {}, prefixes: {}, kinds: {}, configured: [] }
const CONNECTOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// A tool name's server part to its connector's name, or null when the server
// is no connector (the app's own, a plugin's). Before the transcripts are read,
// a claude.ai connector still shows: by its id's first part, or its spelled name.
const connectorOf = (prefix: string, known: Connectors | undefined) => {
  const named = known?.prefixes[prefix]

  if (named) return named
  if (CONNECTOR_ID.test(prefix)) return prefix.slice(0, 8)
  if (prefix.startsWith('claude_ai_')) return prefix.slice('claude_ai_'.length).replace(/_/g, ' ')

  return null
}

// The plugins this session has loaded, by name: inline, built-in and synced
// ones too, which no install list names. Undefined where the engine has none.
const loadedNames = async ($: Engine): Promise<string[] | undefined> => {
  try {
    return (await $.state.get({ plugin: 'engine', key: 'plugins' })).value?.map(one => one.name)
  } catch {
    return undefined
  }
}

const refresh = async ($: Engine, withTrend: boolean) => {
  const spoken = await detectLang($)
  await update($, lang, () => spoken)

  const next = await loadTotals($)
  await update($, totals, () => next)

  if (withTrend) {
    const known = [...next.rows.map(row => row.name), ...((await loadedNames($)) ?? [])]
    const days = await loadTrend($, [...new Set(known)])
    await update($, trend, () => days)
  }
}

// `mcp__plugin_<plugin>_<server>__<tool>`: the plugin is the longest known name
// that the middle part starts with, else the part before its first `_`.
const pluginOfTool = (tool: string, known: string[]) => {
  if (!tool.startsWith('mcp__plugin_')) {
    return null
  }

  const middle = tool.slice('mcp__plugin_'.length).split('__')[0] ?? ''
  const match = known
    .filter(name => middle.startsWith(`${name}_`))
    .sort((a, b) => b.length - a.length)[0]

  return match ?? middle.split('_')[0] ?? null
}

const tally = (hits: SessionHits, name: string, now: number): SessionHits => ({
  ...hits,
  [name]: { calls: (hits[name]?.calls ?? 0) + 1, lastAt: now },
})

const hit = async ($: Engine, plugin: string) => {
  const now = await $.clock.now()
  await update($, session, hits => tally(hits, plugin, now))
}

const hitServer = async ($: Engine, prefix: string) => {
  const now = await $.clock.now()
  await update($, connectorSession, hits => tally(hits, prefix, now))
}

// ---------- drawing helpers ----------

const ago = (w: Words, now: number, at: number) => {
  if (at <= 0) return w.never

  const minutes = Math.max(0, Math.round((now - at) / 60000))

  if (minutes < 1) return w.now
  if (minutes < 60) return w.minutes(minutes)
  if (minutes < 60 * 24) return w.hours(Math.round(minutes / 60))

  return w.days(Math.round(minutes / 60 / 24))
}

// `YYYY-MM-DD` read as a calendar date, so no clock or time zone moves it.
const weekday = (w: Words, iso: string) => {
  const [year, month, day] = iso.split('-').map(Number)
  const index = (new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)).getUTCDay() + 6) % 7

  return w.weekdays[index] ?? ''
}

// Columns a string takes in a monospaced face: CJK and full-width forms take two.
const width = (text: string) =>
  [...text].reduce((sum, char) => sum + (/[⺀-鿿가-힯＀-￯]/.test(char) ? 2 : 1), 0)

const pad = (text: string, columns: number, isLeft = false) => {
  const fitted = width(text) > columns ? `${[...text].slice(0, columns - 1).join('')}…` : text
  const fill = ' '.repeat(Math.max(0, columns - width(fitted)))

  return isLeft ? fill + fitted : fitted + fill
}

const spark = (values: number[]) => {
  const top = Math.max(1, ...values)

  return values
    .map(value => (value === 0 ? '·' : BLOCKS[Math.max(1, Math.round((value / top) * 8))]))
    .join('')
}

// One text row per chart line, top first; each day is a column three wide.
const chartRows = (values: number[]) => {
  const top = Math.max(1, ...values)

  return Array.from({ length: CHART_ROWS }, (_, row) =>
    values
      .map(value => {
        const eighths = Math.round((value / top) * CHART_ROWS * 8)
        const fill = Math.min(8, Math.max(0, eighths - (CHART_ROWS - 1 - row) * 8))

        return `${BLOCKS[fill]?.repeat(2) ?? '  '} `
      })
      .join(''),
  )
}

// ---------- drawings, for the surfaces with `Svg` ----------

// No hook can read whether the app is light or dark, so the drawings use
// colors that read on both: Claude's orange and a neutral grey.
const ORANGE = '#D97757'
const GREY = '#8C8A84'
const HOVER = '#8C8A841A'
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif"

const round = (value: number) => Math.round(value * 10) / 10

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const svg = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
  `viewBox="0 0 ${width} ${height}" font-family="${FONT}">${body}</svg>`

// The week chart's height: in px for its picture, in lines for the Box that
// holds it (a desktop line is 20px). Each wheel tick redraws the pane, and the
// desktop lifts the picture out of the page on screen before it swaps pages; a
// button holding focus is let go in between, the page is measured without the
// chart, and the scroll drops by its height. The Box keeps the chart's room.
const WEEK_HEIGHT = 132
const WEEK_LINES = 7

// A bar a day, its count over it and its day under it; today in full orange.
const weekChart = (values: number[], labels: string[], width: number) => {
  const height = WEEK_HEIGHT
  const top = 20
  const base = 104
  const slot = width / Math.max(1, values.length)
  const bar = Math.min(30, Math.round(slot * 0.5))
  const most = Math.max(1, ...values)
  const last = values.length - 1

  const bars = values.map((value, i) => {
    const isToday = i === last
    const middle = round(slot * i + slot / 2)
    const tall = value === 0 ? 2 : Math.max(4, ((base - top) * value) / most)
    const y = round(base - tall)
    const paint =
      value === 0
        ? `fill="${GREY}" fill-opacity="0.35"`
        : `fill="${ORANGE}"${isToday ? '' : ' fill-opacity="0.45"'}`
    const ink = isToday ? ORANGE : GREY
    const weight = isToday ? 600 : 500

    return (
      `<rect x="${round(middle - bar / 2)}" y="${y}" width="${bar}" height="${round(tall)}" ` +
      `rx="${round(Math.min(4, tall / 2))}" ${paint}/>` +
      (value > 0
        ? `<text x="${middle}" y="${round(y - 6)}" text-anchor="middle" font-size="11" ` +
          `font-weight="${weight}" fill="${ink}">${value}</text>`
        : '') +
      `<text x="${middle}" y="${height - 8}" text-anchor="middle" font-size="11" ` +
      `font-weight="${weight}" fill="${ink}">${escape(labels[i] ?? '')}</text>`
    )
  })

  return svg(
    width,
    height,
    `<line x1="0" y1="${base + 0.5}" x2="${width}" y2="${base + 0.5}" stroke="${GREY}" ` +
      `stroke-opacity="0.25"/>${bars.join('')}`,
  )
}

// Seven small bars for a row of the list.
const SPARK_WIDTH = 60
const SPARK_HEIGHT = 20

const sparkChart = (values: number[]) => {
  const most = Math.max(1, ...values)
  const bars = values.map((value, i) => {
    const tall = value === 0 ? 2 : Math.max(3, ((SPARK_HEIGHT - 2) * value) / most)
    const paint = value === 0 ? `fill="${GREY}" fill-opacity="0.35"` : `fill="${ORANGE}"`

    return (
      `<rect x="${i * 9}" y="${round(SPARK_HEIGHT - tall)}" width="6" height="${round(tall)}" ` +
      `rx="${round(Math.min(1.5, tall / 2))}" ${paint}/>`
    )
  })

  return svg(SPARK_WIDTH, SPARK_HEIGHT, bars.join(''))
}

const isGone = (row: PluginRow) => !row.isInstalled && !LOCAL_SOURCES.includes(row.source)
const isBuiltin = (row: PluginRow) => row.source === 'builtin'
const isUsed = (row: PluginRow) => row.count > 0 || row.skillUses > 0

// ---------- the pane ----------

type ConnectorRow = { name: string; kind: ConnectorKind; values: number[]; week: number; here: number }

type View = {
  section: Section
  placement: string
  connectorRows: ConnectorRow[]
  connectorWeek: number
  connectorDaily: number[]
  connectorFacts: number[]
  connectorIdle: string[]
  topPlugins: [string, number][]
  w: Words
  now: number
  data: Totals | null
  days: Trend | null
  hits: SessionHits
  show: Filter
  open: string | null
  isShowingBuiltin: boolean
  shown: PluginRow[]
  openRow: PluginRow | undefined
  builtin: PluginRow[]
  sessionRows: [string, SessionHit][]
  stale: PluginRow[]
  facts: number[]
  daily: number[]
  week: number
  columns: number
  updated: string
  weekOf: (name: string) => number[]
  weekSum: (name: string) => number
  status: (row: PluginRow) => string
  error: (code: string | null | undefined) => string | null
  onFilter: (one: Filter) => Promise<unknown>
  onSection: (one: Section) => Promise<unknown>
  onOpen: (key: string | null) => Promise<unknown>
  onBuiltin: () => Promise<unknown>
  onRefresh: () => Promise<unknown>
}

type Cards = ElementTable<'desktop' | 'vscode' | 'mobile'>

// One plugin: its name and source, the week as bars, the week's and the
// overall count, and a chevron that opens its detail under it.
const cardRow = (t: Cards, v: View, row: PluginRow) => {
  const { Box, Button, Svg, Text } = t
  const { w } = v
  const isOpen = row.key === v.open
  const found = v.weekOf(row.name)
  const values = found.length ? found : Array<number>(TREND_DAYS).fill(0)
  const sum = v.weekSum(row.name)
  const label = v.status(row)

  return (
    <Box
      key={`row-${row.key}`}
      flexDirection="column"
      paddingX="md"
      paddingY="sm"
      hover={{ backgroundColor: HOVER }}
    >
      <Box alignItems="center" gap="md">
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text weight="medium" wrap="truncate-end">
            {row.name}
          </Text>
          <Text size="caption" dimColor wrap="truncate-end">
            {row.source || w.local}
            {label && <Text color="warning"> · {label}</Text>}
          </Text>
        </Box>
        <Svg
          source={sparkChart(values)}
          alt={`${row.name}: ${values.join(', ')}`}
          width={SPARK_WIDTH}
          height={SPARK_HEIGHT}
        />
        <Box flexDirection="column" alignItems="flex-end" minWidth={8}>
          <Text weight="medium" tabular dimColor={sum === 0}>
            {sum ? String(sum) : '–'}
          </Text>
          <Text size="caption" dimColor tabular>
            {w.totalOf(row.count)}
          </Text>
        </Box>
        <Button
          key={`open-${row.key}`}
          label={isOpen ? '⌃' : '⌄'}
          plain
          dimColor
          onPress={() => v.onOpen(isOpen ? null : row.key)}
        />
      </Box>

      {isOpen && (
        <Box flexDirection="column" gap="xs" paddingTop="sm">
          <Text size="caption" dimColor>
            {w.installed(row.isInstalled)} · {w.enabled(row.isEnabled)}
          </Text>
          <Text size="caption" dimColor>
            {w.uses(row.count, ago(w, v.now, row.lastUsedAt), v.hits[row.name]?.calls)}
          </Text>
          {row.skills.slice(0, 8).map(skill => (
            <Box justifyContent="space-between" gap="md">
              <Text size="footnote" mono wrap="truncate-end">
                /{row.name}:{skill.name}
              </Text>
              <Text size="footnote" dimColor tabular>
                {String(skill.count)}
              </Text>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}

// The week of one page: its total, then a bar a day, today's last.
const weekCard = (
  t: Cards,
  v: View,
  values: number[],
  unit: string,
  alt: (days: number, list: string) => string,
) => {
  const { Box, Svg, Text } = t
  const { w, days } = v
  const trendError = v.error(days?.error)
  // The body's width less the card's own sides, so the chart is not scaled
  // down inside its fixed height.
  const chartWidth = Math.max(240, Math.min(640, Math.round(v.columns * 8) - 64))

  return (
    <Box flexDirection="column" gap="sm" borderStyle="round" paddingX="lg" paddingY="md">
      <Box flexDirection="column">
        <Text size="footnote" dimColor>
          {w.lastDays(TREND_DAYS)}
        </Text>
        <Text>
          <Text size="title" weight="semibold" tabular>
            {days ? String(values.reduce((sum, value) => sum + value, 0)) : '…'}
          </Text>
          <Text dimColor> {unit}</Text>
        </Text>
      </Box>
      {trendError && (
        <Text size="footnote" color="warning">
          {trendError}
        </Text>
      )}
      {days && !days.error && (
        <Box flexDirection="column" minHeight={WEEK_LINES}>
          <Svg
            source={weekChart(
              values,
              days.days.map((iso, i) => (i === days.days.length - 1 ? w.today : weekday(w, iso))),
              chartWidth,
            )}
            height={WEEK_HEIGHT}
            alt={alt(
              TREND_DAYS,
              days.days.map((iso, i) => `${weekday(w, iso)} ${values[i] ?? 0}`).join(', '),
            )}
          />
        </Box>
      )}
    </Box>
  )
}

// Four facts, a column each.
const factsRow = (t: Cards, labels: readonly string[], values: number[]) => {
  const { Box, Text } = t

  return (
    <Box gap="md" flexWrap="wrap">
      {labels.map((label, i) => (
        <Box flexDirection="column" flexGrow={1} minWidth={10}>
          <Text size="heading" weight="semibold" tabular>
            {String(values[i] ?? 0)}
          </Text>
          <Text size="caption" dimColor>
            {label}
          </Text>
        </Box>
      ))}
    </Box>
  )
}

// The plugins' page: the week, the facts, this session, then the list.
const pluginCards = (t: Cards, v: View) => {
  const { Box, Button, Text } = t
  const { w } = v

  return (
    <Box flexDirection="column" gap="lg">
      {weekCard(t, v, v.daily, w.calls, w.chartAlt)}
      {factsRow(t, w.facts, v.facts)}

      {v.sessionRows.length > 0 && (
        <Box gap="sm" flexWrap="wrap" alignItems="center">
          <Text size="footnote" dimColor>
            {w.session}
          </Text>
          {v.sessionRows.map(([name, one]) => (
            <Box borderStyle="round" paddingX="sm">
              <Text size="footnote">
                {name}{' '}
                <Text dimColor tabular>
                  {String(one.calls)}
                </Text>
              </Text>
            </Box>
          ))}
        </Box>
      )}

      {/* The list: a heading with the tabs, then one card of rows. */}
      <Box flexDirection="column" gap="sm">
        <Box justifyContent="space-between" alignItems="center" gap="sm" flexWrap="wrap">
          <Text size="heading" weight="semibold">
            {w.plugins}
          </Text>
          <Box gap="xs">
            {FILTERS.map(one => (
              <Button
                key={`tab-${one}`}
                label={w.tabs[one]}
                variant={one === v.show ? 'primary' : 'secondary'}
                onPress={() => v.onFilter(one)}
              />
            ))}
          </Box>
        </Box>

        {v.data === null && <Text dimColor>{w.loading}</Text>}
        {v.data !== null && v.shown.length === 0 && <Text dimColor>{w.empty}</Text>}
        {v.shown.length > 0 && (
          <Box flexDirection="column" borderStyle="round" paddingY="xs">
            {v.shown.map(row => cardRow(t, v, row))}
          </Box>
        )}
      </Box>

      {v.stale.length > 0 && (
        <Box gap="sm" alignItems="flex-start">
          <Text size="footnote" color="warning">
            ●
          </Text>
          <Text size="footnote" wrap="wrap">
            <Text dimColor>{w.stale(STALE_DAYS)}</Text>
            {v.stale.map(row => row.name).join(w.list)}
          </Text>
        </Box>
      )}

      {v.builtin.length > 0 && (
        <Box flexDirection="column" gap="sm">
          <Box justifyContent="space-between" alignItems="center" gap="md">
            <Box flexDirection="column" flexShrink={1}>
              <Text size="footnote" weight="medium">
                {w.builtinTitle}{' '}
                <Text dimColor tabular>
                  {String(v.builtin.length)}
                </Text>
              </Text>
              <Text size="caption" dimColor>
                {w.builtinNote}
              </Text>
            </Box>
            <Button
              key="builtin"
              label={v.isShowingBuiltin ? w.hide : w.show}
              variant="secondary"
              onPress={v.onBuiltin}
            />
          </Box>
          {v.isShowingBuiltin && (
            <Box gap="xs" flexWrap="wrap">
              {v.builtin.map(row => (
                <Box borderStyle="round" paddingX="sm">
                  <Text size="caption" dimColor>
                    {row.name.replace(/^cc-plugin-/, '')}
                  </Text>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}

// The connectors' page: their week, the facts, a card of the used ones, and
// the unused ones as chips that wrap, so none is cut off.
const connectorCards = (t: Cards, v: View) => {
  const { Box, Svg, Text } = t
  const { w } = v

  return (
    <Box flexDirection="column" gap="lg">
      {weekCard(t, v, v.connectorDaily, w.connectorCalls, w.connectorChartAlt)}
      {factsRow(t, w.connectorFacts, v.connectorFacts)}

      {v.connectorRows.length === 0 && v.connectorIdle.length === 0 && (
        <Text dimColor>{v.days ? w.connectorEmpty : w.loading}</Text>
      )}

      {v.connectorRows.length > 0 && (
        <Box flexDirection="column" gap="sm">
          <Text size="heading" weight="semibold">
            {w.tabs.used}
          </Text>
          <Box flexDirection="column" borderStyle="round" paddingY="xs">
            {v.connectorRows.map(row => (
              <Box
                key={`conn-${row.name}`}
                alignItems="center"
                gap="md"
                paddingX="md"
                paddingY="sm"
                hover={{ backgroundColor: HOVER }}
              >
                <Box flexDirection="column" flexGrow={1} flexShrink={1}>
                  <Text weight="medium" wrap="truncate-end">
                    {row.name}
                  </Text>
                  <Text size="caption" dimColor wrap="truncate-end">
                    {w.kinds[row.kind]}
                    {row.here > 0 ? ` · ${w.here(row.here)}` : ''}
                  </Text>
                </Box>
                <Svg
                  source={sparkChart(row.values)}
                  alt={`${row.name}: ${row.values.join(', ')}`}
                  width={SPARK_WIDTH}
                  height={SPARK_HEIGHT}
                />
                <Box flexDirection="column" alignItems="flex-end" minWidth={8}>
                  <Text weight="medium" tabular dimColor={row.week === 0}>
                    {row.week ? String(row.week) : '–'}
                  </Text>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {v.connectorIdle.length > 0 && (
        <Box flexDirection="column" gap="sm">
          <Text size="footnote" weight="medium">
            {w.idleTitle(TREND_DAYS)}{' '}
            <Text dimColor tabular>
              {String(v.connectorIdle.length)}
            </Text>
          </Text>
          <Box gap="xs" flexWrap="wrap">
            {v.connectorIdle.map(name => (
              <Box key={`idle-${name}`} borderStyle="round" paddingX="sm">
                <Text size="caption" dimColor>
                  {name}
                </Text>
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

// A total and its busiest names, a line each.
const glanceLine = (t: Cards, key: string, total: string, unit: string, top: string[]) => {
  const { Box, Text } = t

  return (
    <Box key={key} flexDirection="column">
      <Text size="footnote">
        <Text weight="semibold" tabular>
          {total}
        </Text>
        <Text dimColor> {unit}</Text>
      </Text>
      {top.length > 0 && (
        <Text size="caption" dimColor wrap="truncate-end">
          {top.join(' · ')}
        </Text>
      )}
    </Box>
  )
}

// The desktop's minimized pane: the two weeks at a glance, no controls, as
// clicks may not reach it.
const drawGlance = (t: Cards, v: View) => {
  const { Box, Text } = t
  const { w, days } = v
  const used = v.connectorRows.filter(row => row.week > 0).slice(0, GLANCE_TOP)

  return (
    <Box flexDirection="column" gap="xs" paddingX="sm" paddingY="xs">
      <Text size="caption" dimColor>
        {w.lastDays(TREND_DAYS)}
      </Text>
      {glanceLine(
        t,
        'glance-plugins',
        days ? String(v.week) : '…',
        w.calls,
        v.topPlugins.map(([name, count]) => `${name} ${count}`),
      )}
      {glanceLine(
        t,
        'glance-connectors',
        days ? String(v.connectorWeek) : '…',
        w.connectorCalls,
        used.map(row => `${row.name} ${row.week}`),
      )}
    </Box>
  )
}

// Desktop, the editor and the phones: cards, real bars, the app's own type.
// Two pages, the plugins and the connectors, so neither sits under the other.
const drawCards = (t: Cards, v: View) => {
  const { Box, Button, Text } = t
  const { w } = v
  const configError = v.error(v.data?.error)

  if (v.placement === 'widget') {
    return drawGlance(t, v)
  }

  return (
    <Box flexDirection="column" gap="lg">
      {configError && <Text color="error">{configError}</Text>}

      <Box gap="xs">
        {SECTIONS.map(one => (
          <Button
            key={`section-${one}`}
            label={w.sections[one]}
            variant={one === v.section ? 'primary' : 'secondary'}
            onPress={() => v.onSection(one)}
          />
        ))}
      </Box>

      {v.section === 'connectors' ? connectorCards(t, v) : pluginCards(t, v)}

      <Box justifyContent="space-between" alignItems="center" gap="md">
        <Text size="caption" dimColor wrap="wrap">
          {v.updated}
        </Text>
        <Button key="refresh" label={w.refresh} variant="secondary" onPress={v.onRefresh} />
      </Box>
    </Box>
  )
}

type Chars = ElementTable<'terminal'>

// The week in characters: the total, then a column of blocks a day.
const textWeek = (t: Chars, v: View, values: number[], unit: string) => {
  const { Box, Text } = t
  const { w, days } = v
  const trendError = v.error(days?.error)

  return (
    <Box flexDirection="column">
      <Box gap={1} alignItems="flex-end">
        <Text bold>{days ? String(values.reduce((sum, value) => sum + value, 0)) : '…'}</Text>
        <Text dimColor>{unit}</Text>
      </Box>
      {trendError && <Text color="warning">{trendError}</Text>}
      {days && !days.error && (
        <Box flexDirection="column" marginTop={1} overflowX="scroll">
          <Text dimColor>{values.map(value => pad(String(value || ''), 2, true) + ' ').join('')}</Text>
          {chartRows(values).map(line => (
            <Text color="claude">{line}</Text>
          ))}
          <Text dimColor>
            {days.days.map((iso, i) => (
              <Text bold={i === days.days.length - 1}>{pad(weekday(w, iso), 2) + ' '}</Text>
            ))}
          </Text>
        </Box>
      )}
    </Box>
  )
}

const textFacts = (t: Chars, labels: readonly string[], values: number[]) => {
  const { Text } = t

  return (
    <Text dimColor>
      {labels.map((label, i) => (
        <Text>
          {i > 0 ? '  ·  ' : ''}
          {label} <Text bold>{String(values[i] ?? 0)}</Text>
        </Text>
      ))}
    </Text>
  )
}

const pluginText = (t: Chars, v: View) => {
  const { Box, Button, Select, Text } = t
  const { w, openRow } = v

  return (
    <Box flexDirection="column" gap={1}>
      {textWeek(t, v, v.daily, w.week(TREND_DAYS))}
      {textFacts(t, w.facts, v.facts)}

      {v.sessionRows.length > 0 && (
        <Text>
          <Text dimColor>{w.session}  </Text>
          {v.sessionRows.map(([name, one], i) => `${i > 0 ? ' · ' : ''}${name} ${one.calls}`).join('')}
        </Text>
      )}

      <Box flexDirection="column" gap={1}>
        <Box gap={1} flexWrap="wrap">
          {FILTERS.map(one => (
            <Button
              key={`tab-${one}`}
              label={w.tabs[one]}
              variant={one === v.show ? 'primary' : 'secondary'}
              onPress={() => v.onFilter(one)}
            />
          ))}
        </Box>

        {v.data === null && <Text dimColor>{w.loading}</Text>}
        {v.data !== null && v.shown.length === 0 && <Text dimColor>{w.empty}</Text>}

        {v.shown.length > 0 && (
          <Box flexDirection="column" overflowX="scroll">
            <Text dimColor>
              {pad(w.columns[0], NAME_WIDTH)} {pad(w.columns[1], TREND_DAYS)} {pad(w.columns[2], 4, true)}{' '}
              {pad(w.columns[3], 6, true)}
            </Text>
            {v.shown.map(row => {
              const label = v.status(row)
              const values = v.weekOf(row.name)

              return (
                <Text>
                  <Text bold={row.key === v.open}>{pad(row.name, NAME_WIDTH)}</Text>{' '}
                  <Text color="claude">{spark(values.length ? values : Array<number>(TREND_DAYS).fill(0))}</Text>{' '}
                  {pad(String(v.weekSum(row.name) || '–'), 4, true)}{' '}
                  <Text dimColor>{pad(String(row.count || '–'), 6, true)}</Text>
                  {label && <Text color="warning"> {label}</Text>}
                </Text>
              )
            })}
          </Box>
        )}

        {v.shown.length > 0 && (
          <Select
            key="detail"
            label={w.detail}
            value={v.open ?? ''}
            options={[
              { value: '', label: w.none },
              ...v.shown.map(row => ({ value: row.key, label: row.name })),
            ]}
            onSelect={value => v.onOpen(value || null)}
          />
        )}

        {openRow && (
          <Box flexDirection="column" paddingLeft={2}>
            <Text>
              <Text bold>{openRow.name}</Text>
              <Text dimColor>
                {'  '}@{openRow.source || w.local} · {w.installed(openRow.isInstalled)} ·{' '}
                {w.enabled(openRow.isEnabled)}
              </Text>
            </Text>
            <Text dimColor>
              {w.uses(openRow.count, ago(w, v.now, openRow.lastUsedAt), v.hits[openRow.name]?.calls)}
            </Text>
            {openRow.skills.slice(0, 8).map(skill => (
              <Text>
                {pad(`/${openRow.name}:${skill.name}`, 32)}
                <Text dimColor>{pad(String(skill.count), 5, true)}</Text>
              </Text>
            ))}
          </Box>
        )}
      </Box>

      {v.stale.length > 0 && (
        <Text wrap="wrap">
          <Text color="warning">● </Text>
          <Text dimColor>{w.stale(STALE_DAYS)}</Text>
          {v.stale.map(row => row.name).join(w.list)}
        </Text>
      )}

      {v.builtin.length > 0 && (
        <Box flexDirection="column">
          <Box gap={1} alignItems="center">
            <Text dimColor>{w.builtin(v.builtin.length)}</Text>
            <Button key="builtin" label={v.isShowingBuiltin ? w.hide : w.show} plain onPress={v.onBuiltin} />
          </Box>
          {v.isShowingBuiltin && (
            <Box flexDirection="column">
              {v.builtin.map(row => (
                <Text dimColor>
                  {pad(row.name.replace(/^cc-plugin-/, ''), NAME_WIDTH)} {row.count > 0 ? w.times(row.count) : ''}
                </Text>
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}

const connectorText = (t: Chars, v: View) => {
  const { Box, Text } = t
  const { w } = v

  return (
    <Box flexDirection="column" gap={1}>
      {textWeek(t, v, v.connectorDaily, w.connectorWeek(TREND_DAYS))}
      {textFacts(t, w.connectorFacts, v.connectorFacts)}

      {v.connectorRows.length === 0 && v.connectorIdle.length === 0 && (
        <Text dimColor>{v.days ? w.connectorEmpty : w.loading}</Text>
      )}

      {v.connectorRows.length > 0 && (
        <Box flexDirection="column" overflowX="scroll">
          <Text dimColor>
            {pad(w.connectorColumns[0], NAME_WIDTH)} {pad(w.connectorColumns[1], TREND_DAYS)}{' '}
            {pad(w.connectorColumns[2], 4, true)}
          </Text>
          {v.connectorRows.map(row => (
            <Text>
              {pad(row.name, NAME_WIDTH)} <Text color="claude">{spark(row.values)}</Text>{' '}
              {pad(String(row.week || '–'), 4, true)}
              {row.here > 0 && <Text dimColor>  {w.here(row.here)}</Text>}
            </Text>
          ))}
        </Box>
      )}

      {v.connectorIdle.length > 0 && (
        <Text dimColor wrap="wrap">
          {w.connectorIdle(TREND_DAYS)}
          {v.connectorIdle.join(w.list)}
        </Text>
      )}
    </Box>
  )
}

// The terminal: one monospaced face, so the chart and the table are drawn in
// characters and lined up in columns. The same two pages as the cards.
const drawText = (t: Chars, v: View) => {
  const { Box, Button, Text } = t
  const { w } = v
  const configError = v.error(v.data?.error)

  return (
    <Box flexDirection="column" gap={1}>
      {configError && <Text color="error">{configError}</Text>}

      <Box gap={1}>
        {SECTIONS.map(one => (
          <Button
            key={`section-${one}`}
            label={w.sections[one]}
            variant={one === v.section ? 'primary' : 'secondary'}
            onPress={() => v.onSection(one)}
          />
        ))}
      </Box>

      {v.section === 'connectors' ? connectorText(t, v) : pluginText(t, v)}

      <Box gap={1} alignItems="center">
        <Button key="refresh" label={w.refresh} variant="secondary" onPress={v.onRefresh} />
        {v.updated && <Text dimColor>{v.updated}</Text>}
      </Box>
    </Box>
  )
}

// ---------- hooks ----------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const spoken = await detectLang($)
    await update($, lang, () => spoken)
    await $.command.register({ name: 'plugin-usage', description: WORDS[spoken].command })
    void refresh($, true)

    return next(e)
  })

  on('command.run', { command: 'plugin-usage' }, async $ => {
    await refresh($, true)
    const w = WORDS[await read($, lang)]
    await $.ui.open({ id: PANE, title: w.title })

    return { text: w.opened }
  })

  // A change of the language setting redraws the pane in the new language.
  on('config.set', async ($, e, next) => {
    const result = await next(e)

    if (e.key === 'language') {
      const spoken = await detectLang($)
      await update($, lang, () => spoken)
    }

    return result
  })

  on('tool.call', async ($, e, next) => {
    // Counting never stands in a tool call's way.
    try {
      const known = ((await read($, totals))?.rows ?? []).map(row => row.name)
      const plugin = pluginOfTool(e.tool, known)

      if (plugin) {
        await hit($, plugin)
      } else if (e.tool.startsWith('mcp__')) {
        await hitServer($, e.tool.slice('mcp__'.length).split('__')[0] ?? '')
      }
    } catch {
      // a call left uncounted
    }

    return next(e)
  })

  on('skill.prompt', async ($, e, next) => {
    if (e.pluginName) {
      await hit($, e.pluginName)
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    const last = (await read($, trend))?.readAt ?? 0
    await refresh($, (await $.clock.now()) - last > TREND_EVERY)

    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const w = WORDS[await read($, lang)]
    const data = await read($, totals)
    const days = await read($, trend)
    const hits = await read($, session)
    const now = await $.clock.now()

    // A plugin no longer here is left out of everything, its calls this week
    // too: the session's own list says what is here, else the install list.
    const loaded = await loadedNames($)
    const here = new Set(loaded ?? (data?.rows ?? []).filter(row => !isGone(row)).map(row => row.name))
    const rows = (data?.rows ?? []).filter(row => here.has(row.name))
    const daily = (days?.days ?? []).map((_, i) =>
      Object.entries(days?.plugins ?? {}).reduce(
        (sum, [name, values]) => sum + (here.has(name) ? (values[i] ?? 0) : 0),
        0,
      ),
    )

    // Claude Code's own plugins (`cc-plugin-*@builtin`) mostly work in the
    // background and are never counted: they get a group of their own.
    const all = rows.filter(row => !isBuiltin(row))
    const show = await read($, filter)
    const open = await read($, expanded)

    const weekOf = (name: string) => days?.plugins[name] ?? []
    const weekSum = (name: string) => weekOf(name).reduce((sum, value) => sum + value, 0)

    // Connectors: this session's calls joined to the transcripts' by name.
    const known = days?.connectors
    const hereBy: Record<string, number> = {}

    for (const [prefix, one] of Object.entries(await read($, connectorSession))) {
      const name = connectorOf(prefix, known)

      if (name) hereBy[name] = (hereBy[name] ?? 0) + one.calls
    }

    const connectorRows = [...new Set([...Object.keys(known?.counts ?? {}), ...Object.keys(hereBy)])]
      .map(name => {
        const values = known?.counts[name] ?? Array<number>(TREND_DAYS).fill(0)

        return {
          name,
          kind: known?.kinds[name] ?? 'claudeai',
          values,
          week: values.reduce((sum, value) => sum + value, 0),
          here: hereBy[name] ?? 0,
        }
      })
      .filter(row => row.week > 0 || row.here > 0)
      .sort((a, b) => b.week - a.week || b.here - a.here || a.name.localeCompare(b.name))

    const connectorIdle = (known?.configured ?? []).filter(
      name => !connectorRows.some(row => row.name === name),
    )
    const connectorDaily = (days?.days ?? []).map((_, i) =>
      connectorRows.reduce((sum, row) => sum + (row.values[i] ?? 0), 0),
    )

    const v: View = {
      section: await read($, section),
      placement: e.props.placement,
      connectorRows,
      connectorWeek: connectorRows.reduce((sum, row) => sum + row.week, 0),
      connectorDaily,
      connectorFacts: [
        new Set([...(known?.configured ?? []), ...connectorRows.map(row => row.name)]).size,
        connectorRows.filter(row => row.week > 0).length,
        connectorRows.filter(row => row.here > 0).length,
        connectorIdle.length,
      ],
      connectorIdle,
      topPlugins: all
        .map(row => [row.name, weekSum(row.name)] as [string, number])
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, GLANCE_TOP),
      w,
      now,
      data,
      days,
      hits,
      show,
      open,
      isShowingBuiltin: await read($, showBuiltin),
      shown: all
        .filter(row => (show === 'used' ? isUsed(row) : show === 'idle' ? !isUsed(row) : true))
        .sort(
          (a, b) =>
            weekSum(b.name) - weekSum(a.name) ||
            b.count - a.count ||
            b.lastUsedAt - a.lastUsedAt ||
            a.name.localeCompare(b.name),
        ),
      openRow: all.find(row => row.key === open),
      builtin: rows.filter(isBuiltin).sort((a, b) => a.name.localeCompare(b.name)),
      sessionRows: Object.entries(hits).sort(([, a], [, b]) => b.calls - a.calls),
      stale: all.filter(
        row => row.isInstalled && row.isEnabled !== false && now - row.lastUsedAt > STALE_DAYS * DAY,
      ),
      facts: [
        all.filter(row => row.isInstalled).length,
        all.filter(row => row.isEnabled === true).length,
        all.filter(isUsed).length,
        all.filter(row => !isUsed(row)).length,
      ],
      daily,
      week: daily.reduce((sum, value) => sum + value, 0),
      columns: e.props.bodyColumns,
      updated: data ? w.footer(ago(w, now, Math.min(data.readAt, days?.readAt ?? data.readAt))) : '',
      weekOf,
      weekSum,
      status: row => (row.isEnabled === false ? w.disabled : ''),
      error: code => (code ? (w.errors[code] ?? code) : null),
      onFilter: one => update($, filter, () => one),
      onSection: one => update($, section, () => one),
      onOpen: key => update($, expanded, () => key),
      onBuiltin: () => update($, showBuiltin, value => !value),
      onRefresh: () => refresh($, true),
    }

    // Only the terminal lacks `Svg`: it keeps the chart drawn in characters.
    return e.surface === 'terminal'
      ? drawText($.ui.resolve(e) as Chars, v)
      : drawCards($.ui.resolve(e) as Cards, v)
  })
}
