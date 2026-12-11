"""Check scripts/trend.py against a made-up home folder.

Run: python3 -I tests/trend_check.py   (exits 0 when every check holds)
"""
import datetime as dt
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "scripts", "trend.py")
NOTION = "aaaa0001-0000-4000-8000-000000000001"
FIGMA = "aaaa0002-0000-4000-8000-000000000002"
VISUALIZE = "6f616b42-0000-4000-8000-000000000000"
DRIVE = "aaaa0003-0000-4000-8000-000000000003"


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(text)


def use(tool, when, ident, **extra):
    block = {"type": "tool_use", "id": ident, "name": tool, "input": extra}
    return json.dumps({"timestamp": when, "message": {"role": "assistant", "content": [block]}})


with tempfile.TemporaryDirectory() as home:
    now = dt.datetime.now().astimezone()
    today = now.isoformat()
    yesterday = (now - dt.timedelta(days=1)).isoformat()

    write(os.path.join(home, ".claude.json"), json.dumps({
        "mcpServers": {"codegraph": {"type": "stdio"}},
        "projects": {"/p": {"mcpServers": {"my.server": {"type": "http"}}}},
        "claudeAiMcpEverConnected": ["claude.ai Notion", "claude.ai Figma"],
    }))
    write(
        os.path.join(home, "Library/Application Support/Claude/claude-code-sessions/a/b/local_1.json"),
        json.dumps({"remoteMcpServersConfig": [
            {"uuid": NOTION, "name": "Notion", "url": "https://mcp.notion.com/mcp"},
            {"uuid": FIGMA, "name": "Figma", "url": "https://mcp.figma.com/mcp"},
            {"uuid": VISUALIZE, "name": "visualize", "url": "https://sandbox.example/mcp"},
            # A connector missing from the ever-connected list still counts.
            {"uuid": DRIVE, "name": "Google Drive", "url": "https://drivemcp.googleapis.com/mcp/v1"},
            {"uuid": "6f616b42-1111-4222-8333-444444444444", "name": "widgets",
             "url": "https://sandbox.claudemcpcontent.com/mcp"},
        ]}),
    )
    write(os.path.join(home, ".claude/projects/p/s.jsonl"), "\n".join([
        use(f"mcp__{NOTION}__notion-search", today, "1"),
        use(f"mcp__{NOTION}__notion-fetch", yesterday, "2"),
        use("mcp__claude_ai_Notion__notion-search", today, "3"),
        use("mcp__codegraph__codegraph_explore", today, "4"),
        use("mcp__my_server__ping", today, "5"),
        use("mcp__ffffffff-1111-4222-8333-444444444444__x", today, "6"),
        # Not connectors: the app's own servers and a plugin's.
        use("mcp__ccd_turn__update_plan", today, "7"),
        use("mcp__visualize__show_widget", today, "8"),
        use("mcp__plugin_playwright_playwright__browser_click", today, "9"),
        # The same call written twice counts once.
        use(f"mcp__{NOTION}__notion-search", today, "1"),
    ]) + "\n")

    env = {"HOME": home, "PATH": os.environ.get("PATH", "")}
    run = subprocess.run(
        [sys.executable, "-I", SCRIPT, "7"], input=json.dumps(["playwright"]),
        capture_output=True, text=True, env=env, check=True,
    )
    out = json.loads(run.stdout)
    c = out["connectors"]

    failures = []

    def check(label, got, want):
        if got != want:
            failures.append(f"{label}: got {got!r}, want {want!r}")

    check("Notion", c["counts"].get("Notion"), [0, 0, 0, 0, 0, 1, 2])
    check("codegraph", c["counts"].get("codegraph"), [0, 0, 0, 0, 0, 0, 1])
    check("project server", c["counts"].get("my.server"), [0, 0, 0, 0, 0, 0, 1])
    check("unknown connector id", c["counts"].get("ffffffff"), [0, 0, 0, 0, 0, 0, 1])
    check("names counted", sorted(c["counts"]), ["Notion", "codegraph", "ffffffff", "my.server"])
    check("plugins untouched", out["plugins"].get("playwright"), [0, 0, 0, 0, 0, 0, 1])
    check("prefix of Notion", c["prefixes"].get(NOTION), "Notion")
    check("prefix of claude_ai_Notion", c["prefixes"].get("claude_ai_Notion"), "Notion")
    check("prefix of my_server", c["prefixes"].get("my_server"), "my.server")
    check("visualize is no connector", "visualize" in json.dumps(c), False)
    check("kinds", {k: c["kinds"].get(k) for k in ("Notion", "codegraph", "my.server")},
          {"Notion": "claudeai", "codegraph": "local", "my.server": "local"})
    check("prefix of Google Drive", c["prefixes"].get(DRIVE), "Google Drive")
    check("app host is no connector", "widgets" in json.dumps(c), False)
    check("configured", sorted(c["configured"]), ["Figma", "Google Drive", "Notion", "codegraph"])

    if failures:
        print("\n".join(failures))
        sys.exit(1)
    print("trend.py: all checks hold")
