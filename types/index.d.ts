export type SkillCount = { name: string; count: number }

export type PluginRow = {
  key: string
  name: string
  source: string
  count: number
  lastUsedAt: number
  skillUses: number
  skills: SkillCount[]
  isInstalled: boolean
  isEnabled: boolean | null
}

export type Totals = { rows: PluginRow[]; readAt: number; error: string | null }

export type ConnectorKind = 'claudeai' | 'local'

// claude.ai connectors and the person's own MCP servers, by name.
export type Connectors = {
  counts: Record<string, number[]>
  // A tool name's server part (`mcp__<prefix>__<tool>`) to the connector's name.
  prefixes: Record<string, string>
  kinds: Record<string, ConnectorKind>
  configured: string[]
}

export type Trend = {
  days: string[]
  total: number[]
  plugins: Record<string, number[]>
  connectors: Connectors
  readAt: number
  error: string | null
}

export type SessionHit = { calls: number; lastAt: number }

export type SessionHits = Record<string, SessionHit>

export type Filter = 'used' | 'all' | 'idle'

// Which page of the pane shows: the plugins or the connectors.
export type Section = 'plugins' | 'connectors'

export type Lang = 'zh' | 'en'

declare module 'claude-code' {
  interface PluginState {
    'plugin-usage': {
      totals: Shaped<Totals | null>
      trend: Shaped<Trend | null>
      session: Shaped<SessionHits>
      connectorSession: Shaped<SessionHits>
      filter: Shaped<Filter>
      section: Shaped<Section>
      expanded: Shaped<string | null>
      showBuiltin: boolean
      lang: Shaped<Lang>
    }
  }
}
