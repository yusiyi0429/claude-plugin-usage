# plugin-usage

A Claude Code pane that shows how often each plugin and connector is used: in this session, over the last 7 days, and overall.

[中文说明](#中文)

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install plugin-usage --marketplace yusiyi0429/claude-plugin-usage
```

Answer `y` to add the marketplace, then pick a scope (Enter keeps the user scope).

From a shell:

```bash
claude plugin install plugin-usage --marketplace yusiyi0429/claude-plugin-usage
```

In the Claude desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `yusiyi0429/claude-plugin-usage`, then **Add plugin**.

## Use

Type `/plugin-usage` to open the pane. It never opens by itself.

- **Plugins**: calls per day over the last 7 days; how many plugins are installed, enabled, used and never used; this session's calls; a list ranked by the week, with each plugin's 7-day bars and all-time total, and its skills on demand. Plugins enabled but unused for 30 days are pointed out, and Claude Code's built-in plugins get a group of their own.
- **Connectors**: claude.ai connectors and your own MCP servers: calls per day, the ones used this week and in this session, and the ones unused for 7 days.

The desktop app draws cards with bar charts and, minimized, the two weekly totals. The terminal draws the same in characters. The pane speaks Chinese when Claude Code's `language` setting names Chinese, and English otherwise.

## Requirements

`python3` on the `PATH` (or at `/usr/bin/python3`) for the 7-day counts. Without it the pane still shows the all-time totals.

## What it reads

Only files on your computer, and it sends nothing anywhere:

- `~/.claude.json`: all-time plugin and skill use counts, and your MCP servers
- `~/.claude/plugins/installed_plugins.json` and `~/.claude/settings.json`: what is installed and enabled
- transcripts under `~/.claude/projects/` changed in the last 7 days: the per-day counts
- on macOS, the desktop app's session files under `~/Library/Application Support/Claude/claude-code-sessions/`: the names of claude.ai connectors

## Tests

```bash
claude plugin test .
python3 -I tests/trend_check.py
```

## 中文

一个 Claude Code 面板，显示每个插件和连接器用了多少次：本会话、近 7 天、累计。

**安装**：在 Claude Code 终端会话里输入

```
/plugin install plugin-usage --marketplace yusiyi0429/claude-plugin-usage
```

按 `y` 添加 marketplace，再选安装范围（回车即用户范围）。在 shell 里：`claude plugin install plugin-usage --marketplace yusiyi0429/claude-plugin-usage`。在 Claude 桌面 app 里（`/plugin` 不可用）：点输入框旁的 **+**，选 **Plugins**，用 `yusiyi0429/claude-plugin-usage` **Add marketplace**，再 **Add plugin**。

**使用**：输入 `/plugin-usage` 打开面板，它不会自己弹出来。面板分「插件」「连接器」两页；Claude Code 的 `language` 设置为中文时显示中文，否则显示英文。

**依赖**：近 7 天的统计需要 `python3`；没有它，面板仍显示累计次数。

**读取的内容**：只读本机文件（`~/.claude.json`、`~/.claude/plugins/installed_plugins.json`、`~/.claude/settings.json`、`~/.claude/projects/` 下近 7 天的会话记录，以及 macOS 上桌面 app 的会话文件），不向任何地方发送数据。
