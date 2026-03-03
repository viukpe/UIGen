# MCP Configuration Cheatsheet

**MCP (Model Context Protocol)** — Anthropic's open protocol for giving Claude access to external tools (browser, filesystem, APIs, etc.). Each MCP server runs as a **separate process** that Claude spawns and communicates with.

---

## Transport Types

| Type | How it runs | Has a port? |
|------|-------------|-------------|
| `stdio` | subprocess via stdin/stdout | No |
| `SSE` | HTTP server-sent events | Yes |
| `HTTP` | plain HTTP | Yes |

Most common MCP servers (Playwright, filesystem) use `stdio` — no ports involved.

---

## Config Locations

### 1. Claude Desktop (GUI app) — Global
```
~/Library/Application Support/Claude/claude_desktop_config.json
```
- Applies to all chats in the Claude Desktop app
- **Restart Claude Desktop** after any changes

### 2. Claude Code CLI — User Level (Global)
```
~/.claude/settings.json           ← mcpServers key
~/.claude/plugins/                ← plugins installed via Claude Code marketplace
```
- Applies to **every** Claude Code session, in any folder
- Plugins store their own `.mcp.json` inside their plugin directory

### 3. Claude Code CLI — Project Level
```
<project-root>/.mcp.json
```
- Only active when Claude Code is opened in that specific folder
- Safe to commit to git — good for sharing with your team

---

## Config Format (same shape everywhere)

```json
{
  "mcpServers": {
    "my-server": {
      "command": "npx",
      "args": ["-y", "@some/mcp-package", "/optional/arg"],
      "env": {
        "API_KEY": "your-secret-key"
      }
    }
  }
}
```

- `command` — how to launch the server (`npx`, `node`, `python`, etc.)
- `args` — arguments passed to the command
- `env` — environment variables injected into the server process (use for API keys)

---

## Common MCP Servers

| Package | Purpose |
|---------|---------|
| `@playwright/mcp@latest` | Browser automation |
| `@modelcontextprotocol/server-filesystem` | File read/write (scoped to dirs you specify) |
| `@modelcontextprotocol/server-github` | GitHub API |
| `@modelcontextprotocol/server-slack` | Slack |
| `@modelcontextprotocol/server-postgres` | PostgreSQL |

---

## How to View Active Servers

```bash
# Claude Code CLI
claude mcp list

# Claude Desktop
# Settings → Developer → MCP Servers
```

---

## Precedence / Load Order (Claude Code)

```
Project .mcp.json  >  ~/.claude/settings.json  >  ~/.claude/plugins/
```

> Claude Desktop and Claude Code CLI configs are **independent** — they do not share.

---

## Tips & Gotchas

- `-y` in npx args skips the install confirmation prompt
- Changes to Claude Desktop config require a **restart**; Claude Code picks them up on the next session
- Scope `server-filesystem` to the minimum directories needed (security)
- Use the `env` block for secrets — don't hardcode API keys in `args`
- Claude Code plugins store their MCP config as `.mcp.json` inside the plugin dir — same format as everywhere else
- To add a project-level MCP for the whole team, commit `.mcp.json` to the repo root
