"""Count plugin use per local day over the last N days from Claude Code transcripts.

Reads ~/.claude/projects/**/*.jsonl changed in the window. A use is one of:
an MCP tool call of a plugin's server (mcp__plugin_<plugin>_<server>__<tool>),
a Skill tool call of a plugin skill (<plugin>:<skill>), or a typed plugin slash
command (<command-name>/<plugin>:<skill></command-name>). stdin may carry a JSON
list of known plugin names, used to split mcp__plugin_<plugin>_<server>.

Connector calls are counted apart: an MCP tool call of a claude.ai connector
(mcp__<connector id>__<tool> in the desktop app, mcp__claude_ai_<Name>__<tool>
in the terminal) or of an MCP server the person configured in ~/.claude.json.
The app's own servers (ccd_*, visualize, ...) are neither.
Prints one JSON object.
"""
import datetime as dt
import glob
import json
import os
import re
import sys
import time
from urllib.parse import urlparse

DAYS = int(sys.argv[1]) if len(sys.argv) > 1 else 7
COMMAND = re.compile(r"<command-name>/([A-Za-z0-9_.-]+):[A-Za-z0-9_.-]+</command-name>")
CONNECTOR_ID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
SESSIONS = "~/Library/Application Support/Claude/claude-code-sessions/*/*/local_*.json"
NAME_FILES = 30
# The desktop app lists its own servers beside the connectors, with an id too.
APP_SERVERS = {"visualize"}
APP_HOSTS = ("claudemcpcontent.com",)

started = time.time()
try:
    known = sorted(json.loads(sys.stdin.read() or "[]"), key=len, reverse=True)
except ValueError:
    known = []

today = dt.date.today()
days = [today - dt.timedelta(days=DAYS - 1 - i) for i in range(DAYS)]
index = {d: i for i, d in enumerate(days)}
window_start = dt.datetime.combine(days[0], dt.time()).timestamp()

plugins = {}
seen = set()
files = 0


def plugin_of_tool(name):
    middle = name[len("mcp__plugin_"):].split("__")[0]
    for k in known:
        if middle.startswith(k + "_"):
            return k
    return middle.split("_")[0] or None


def count(plugin, stamp, ident, into=plugins):
    if not plugin or ident in seen:
        return
    seen.add(ident)
    try:
        when = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00")).astimezone().date()
    except (ValueError, AttributeError):
        return
    i = index.get(when)
    if i is None:
        return
    into.setdefault(plugin, [0] * DAYS)[i] += 1


def read_json(path):
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return {}


# A server's name as a tool name spells it.
def spelled(name):
    return re.sub(r"[^A-Za-z0-9_-]", "_", name)


def is_app_server(one):
    host = urlparse(str(one.get("url", ""))).hostname or ""
    return str(one.get("name", "")) in APP_SERVERS or host.endswith(APP_HOSTS)


# The connectors' names and tool-name prefixes: claude.ai's from the desktop
# app's session files (its id is the prefix there; a connector need not be in
# the account's ever-connected list, which the terminal keeps) and from the
# names the account has ever connected; the person's own from ~/.claude.json.
def load_connectors():
    config = read_json(os.path.expanduser("~/.claude.json"))
    ever = {
        str(one)[len("claude.ai "):]
        for one in config.get("claudeAiMcpEverConnected") or []
        if str(one).startswith("claude.ai ")
    }
    prefixes, kinds, configured = {}, {}, []

    files = sorted(glob.glob(os.path.expanduser(SESSIONS)), key=os.path.getmtime, reverse=True)
    newest = True
    for path in files[:NAME_FILES]:
        servers = read_json(path).get("remoteMcpServersConfig")
        if not isinstance(servers, list):
            continue
        for one in servers:
            if not isinstance(one, dict):
                continue
            uuid, name = str(one.get("uuid", "")), str(one.get("name", ""))
            if not (CONNECTOR_ID.match(uuid) and name) or is_app_server(one):
                continue
            prefixes.setdefault(uuid, name)
            kinds[name] = "claudeai"
            if newest and name not in configured:
                configured.append(name)
        newest = False

    for name in ever:
        prefixes.setdefault("claude_ai_" + spelled(name), name)
        kinds.setdefault(name, "claudeai")

    own = dict(config.get("mcpServers") or {})
    for project in (config.get("projects") or {}).values():
        if isinstance(project, dict):
            for name in project.get("mcpServers") or {}:
                own.setdefault(name, None)
    for name in own:
        prefixes.setdefault(spelled(name), name)
        kinds.setdefault(name, "local")
    configured += [name for name in config.get("mcpServers") or {} if name not in configured]

    return prefixes, kinds, configured


prefixes, kinds, configured = load_connectors()
connectors = {}


def connector_of_tool(name):
    prefix = name[len("mcp__"):].split("__")[0]
    if prefix in prefixes:
        return prefixes[prefix]
    if CONNECTOR_ID.match(prefix):
        kinds.setdefault(prefix[:8], "claudeai")
        return prefix[:8]
    if prefix.startswith("claude_ai_"):
        named = prefix[len("claude_ai_"):].replace("_", " ")
        kinds.setdefault(named, "claudeai")
        return named
    return None


root = os.path.expanduser("~/.claude/projects")
for folder, _, names in os.walk(root):
    for name in names:
        if not name.endswith(".jsonl"):
            continue
        path = os.path.join(folder, name)
        try:
            if os.path.getmtime(path) < window_start:
                continue
            handle = open(path, encoding="utf-8", errors="ignore")
        except OSError:
            continue
        files += 1
        with handle:
            for line in handle:
                has_tool = '"tool_use"' in line and ("mcp__" in line or '"Skill"' in line)
                has_command = "<command-name>/" in line and ":" in line
                if not (has_tool or has_command):
                    continue
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                stamp = row.get("timestamp")
                content = (row.get("message") or {}).get("content")
                if has_tool and isinstance(content, list):
                    for block in content:
                        if not isinstance(block, dict) or block.get("type") != "tool_use":
                            continue
                        tool = block.get("name", "")
                        ident = block.get("id") or id(block)
                        if tool.startswith("mcp__plugin_"):
                            count(plugin_of_tool(tool), stamp, ident)
                        elif tool.startswith("mcp__"):
                            count(connector_of_tool(tool), stamp, ident, connectors)
                        elif tool == "Skill":
                            skill = str((block.get("input") or {}).get("skill", ""))
                            if ":" in skill:
                                count(skill.split(":")[0], stamp, ident)
                if has_command:
                    text = content if isinstance(content, str) else json.dumps(content, ensure_ascii=False)
                    match = COMMAND.search(text or "")
                    if match:
                        count(match.group(1), stamp, "cmd:" + str(row.get("uuid")))

total = [sum(v[i] for v in plugins.values()) for i in range(DAYS)]
print(json.dumps({
    "days": [d.isoformat() for d in days],
    "total": total,
    "plugins": plugins,
    "connectors": {
        "counts": connectors,
        "prefixes": prefixes,
        "kinds": kinds,
        "configured": configured,
    },
    "files": files,
    "ms": round((time.time() - started) * 1000),
}, ensure_ascii=False))
