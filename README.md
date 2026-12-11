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

The pane has two pages, **Plugins** and **Connectors**. At the bottom of each: when the numbers were read, where they come from, and **Refresh**. The desktop app draws cards with bar charts and, minimized, the two weekly totals. The terminal draws the same in characters. The pane speaks Chinese when Claude Code's `language` setting names Chinese, and English otherwise.

The pictures show the pane as the desktop app draws it, in dark mode, with made-up data. The numbered dots were added for this guide.

### Plugins page

<table>
<tr>
<td width="50%" valign="top"><img src="docs/plugins-en.png" alt="The Plugins page" width="380"></td>
<td valign="top">

1. Plugin calls per day over the last 7 days. Today's bar is the bright one.
2. How many plugins are installed, enabled, ever used and never used.
3. The plugins called in this session, with their counts.
4. The plugin list, ranked by calls in the last 7 days. Each row has 7 daily bars, the 7-day count and the all-time total. **Used**, **All** and **Never used** choose which plugins it lists.
5. The arrow at the end of a row opens it: whether the plugin is installed and enabled, its total uses and last use, and each of its skills with its count.
6. Plugins that are enabled but haven't been used for 30 days.
7. Claude Code's built-in plugins, in a group of their own: they work in the background and aren't counted. **Show** lists them.

</td>
</tr>
</table>

### Connectors page

<table>
<tr>
<td width="50%" valign="top"><img src="docs/connectors-en.png" alt="The Connectors page" width="380"></td>
<td valign="top">

1. Connector calls per day over the last 7 days.
2. How many connectors are connected, used in the last 7 days, used in this session, and unused for 7 days.
3. The connectors used in the last 7 days, ranked by calls. Both claude.ai connectors and your own MCP servers (shown as "local") count; a row notes this session's calls when there are any.
4. The connectors unused for 7 days.

</td>
</tr>
</table>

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

**使用**：输入 `/plugin-usage` 打开面板，它不会自己弹出来。面板分「插件」「连接器」两页，每页底部写着数据的更新时间和来源，旁边是「刷新」按钮；Claude Code 的 `language` 设置为中文时显示中文，否则显示英文。

下面的图是桌面 app 画出的面板（深色模式，数据是编造的），圆圈数字是为说明加的。

**插件页**

<table>
<tr>
<td width="50%" valign="top"><img src="docs/plugins-zh.png" alt="插件页" width="380"></td>
<td valign="top">

1. 近 7 天每天的插件调用次数，亮的那根是今天。
2. 已安装、已启用、用过、从未用过的插件各有几个。
3. 本会话调用过的插件和次数。
4. 插件列表，按近 7 天的调用次数排序。每行有 7 天的小柱图、近 7 天次数和累计次数；「用过的」「全部」「从未用过」决定列出哪些插件。
5. 点行尾的箭头展开：是否已安装、已启用，累计次数和最近一次使用，以及每个技能各用了几次。
6. 已启用但 30 天没用过的插件。
7. Claude Code 内置插件单独成组：它们在后台工作，不计调用。点「展开」列出它们。

</td>
</tr>
</table>

**连接器页**

<table>
<tr>
<td width="50%" valign="top"><img src="docs/connectors-zh.png" alt="连接器页" width="380"></td>
<td valign="top">

1. 近 7 天每天的连接器调用次数。
2. 已连接、近 7 天用过、本会话用过、近 7 天没用的连接器各有几个。
3. 近 7 天用过的连接器，按调用次数排序。claude.ai 连接器和你自己配置的 MCP server（标「本机」）都算在内；本会话用过的会注明次数。
4. 近 7 天没用过的连接器。

</td>
</tr>
</table>

**依赖**：近 7 天的统计需要 `python3`；没有它，面板仍显示累计次数。

**读取的内容**：只读本机文件（`~/.claude.json`、`~/.claude/plugins/installed_plugins.json`、`~/.claude/settings.json`、`~/.claude/projects/` 下近 7 天的会话记录，以及 macOS 上桌面 app 的会话文件），不向任何地方发送数据。
