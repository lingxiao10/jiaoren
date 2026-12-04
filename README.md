# 通知助手 · TaskPing

**做完微信告诉你，有事微信问你。**

在 Codex、Claude Code 或 Kilo Code 接入 MCP 后，告诉 AI「做完用微信通知我」。需要确认时，点开公众号消息卡片，选一个答案或回一句话，AI 就能取回你的决定。

用微信扫描控制台二维码绑定账号，按提示关注公众号。关注后，在微信会话列表长按公众号，选择「置顶聊天」。

TaskPing sends task results and questions to WeChat. Open a question card to reply from your phone.

[Website / 官网](https://jiaoren.xfeixie.com) · [Get a free key / 免费获取 Key](https://jiaoren.xfeixie.com/app) · [llms.txt](https://jiaoren.xfeixie.com/llms.txt)

[![ci](https://github.com/lingxiao10/jiaoren/actions/workflows/ci.yml/badge.svg)](https://github.com/lingxiao10/jiaoren/actions/workflows/ci.yml) [![TaskPing MCP connector](https://glama.ai/mcp/connectors/io.github.lingxiao10/jiaoren/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.lingxiao10/jiaoren) [![Add to Cursor](https://img.shields.io/badge/Add_to-Cursor-black)](https://cursor.com/en/install-mcp?name=jiaoren&config=eyJ1cmwiOiJodHRwczovL2ppYW9yZW4ueGZlaXhpZS5jb20vbWNwIiwiaGVhZGVycyI6eyJBdXRob3JpemF0aW9uIjoiQmVhcmVyIFlPVVJfS0VZIn19) [![Install in VS Code](https://img.shields.io/badge/Install_in-VS_Code-0098FF)](https://insiders.vscode.dev/redirect/mcp/install?name=jiaoren&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A//jiaoren.xfeixie.com/mcp%22%2C%22headers%22%3A%7B%22Authorization%22%3A%22Bearer%20YOUR_KEY%22%7D%7D)

## Try it on Glama / 在 Glama 上试用

Jiaoren is listed on [Glama](https://glama.ai/mcp/servers/lingxiao10/jiaoren), and the hosted endpoint is scored on the [TaskPing connector page](https://glama.ai/mcp/connectors/io.github.lingxiao10/jiaoren): browse its tools and quality score, or test the endpoint online with the [MCP Inspector](https://glama.ai/mcp/inspector) before installing anything.

## Self-host with Docker (stdio) / Docker 自部署

Build once, then run it as a local stdio MCP server with a key from your own deployment:

```sh
docker build -t taskping .
docker run -i --rm -v taskping-data:/app/data -e JIAOREN_API_KEY=jr_your_key taskping
```

The hosted service uses Streamable HTTP; the image exposes the same three tools over stdio. Without a key it still answers `tools/list`, which is what source checkers such as Glama inspect.

## Tools / 三个工具

| Tool | What it does |
|---|---|
| `notify(title, body?)` | Push a notice to your phone. Doesn't wait. 发通知，不等回复。 |
| `ask(question, details?, options?, questions?, wait_seconds?)` | Ask and **block until you answer** (default 120 s, max 290 s). Single choice via `options`, or a small form via `questions`. 提问并等你回复。 |
| `get_reply(id, wait_seconds?)` | Check / keep waiting for a late reply. A late reply is never lost. 之后再查回复。 |

## Install / 接入（3 分钟）

1. Sign in at **https://jiaoren.xfeixie.com/app** (WeChat scan or email code) and copy your key. 用微信扫码或邮箱登录，复制 Key。
2. Add the remote MCP server (Streamable HTTP): `https://jiaoren.xfeixie.com/mcp`

**Claude.ai / Claude Desktop / ChatGPT** — no key needed: add a custom connector with the URL `https://jiaoren.xfeixie.com/mcp`, sign in, click Allow (OAuth).

**Claude Code plugin** (MCP + skill + "ping me when Claude stops" hook) — then `export JIAOREN_KEY=jr_...`
```text
/plugin install jiaoren --marketplace lingxiao10/jiaoren
```

**Agent Skill** (Claude Code, OpenClaw, Codex and other skill-aware agents)
```bash
npx skills add lingxiao10/jiaoren
```

**Claude Code (MCP only)**
```bash
claude mcp add --transport http jiaoren https://jiaoren.xfeixie.com/mcp --header "Authorization: Bearer YOUR_KEY"
```

**Cursor** (`~/.cursor/mcp.json`) / **Cline / Windsurf / Cherry Studio**
```json
{ "mcpServers": { "jiaoren": { "url": "https://jiaoren.xfeixie.com/mcp", "headers": { "Authorization": "Bearer YOUR_KEY" } } } }
```

**VS Code** (`.vscode/mcp.json`)
```json
{ "servers": { "jiaoren": { "type": "http", "url": "https://jiaoren.xfeixie.com/mcp", "headers": { "Authorization": "Bearer YOUR_KEY" } } } }
```

**Codex** (`~/.codex/config.toml`)
```toml
[mcp_servers.jiaoren]
url = "https://jiaoren.xfeixie.com/mcp?key=YOUR_KEY"
```

Clients that only take a URL: `https://jiaoren.xfeixie.com/mcp?key=YOUR_KEY`

### Make your agent check in with you / 让 AI 每一步都来问你

Put this in `CLAUDE.md`, `AGENTS.md` or Cursor rules:

> When the task finishes, send me the result on WeChat with jiaoren notify. When you need my decision, use ask and continue after reading my reply.
>
> 任务完成时，用 jiaoren 的 notify 把结果发到我的微信。需要我决定时，用 ask 发问题；拿到我的回复后再继续。

### No MCP? One line of curl / 不用 MCP，一行 curl

```bash
curl "https://jiaoren.xfeixie.com/send/YOUR_KEY?title=Build%20finished&desp=All%20tests%20passed"
```

Claude Code hook (`~/.claude/settings.json`) — ping me every time Claude stops:
```json
{ "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": "curl -s \"https://jiaoren.xfeixie.com/send/YOUR_KEY?title=Claude%20Code%20stopped\" >/dev/null" } ] } ] } }
```

Step-by-step guides: [Claude Code](https://jiaoren.xfeixie.com/guide/claude-code-wechat) · [Cursor](https://jiaoren.xfeixie.com/guide/cursor-wechat) · [Codex](https://jiaoren.xfeixie.com/guide/codex-wechat) · [human-in-the-loop MCP](https://jiaoren.xfeixie.com/guide/human-in-the-loop-mcp) · [all](https://jiaoren.xfeixie.com/guide/)

REST: `POST /api/v1/notify`, `POST /api/v1/ask`, `GET /api/v1/messages/{id}?wait=55` — see [llms.txt](https://jiaoren.xfeixie.com/llms.txt) and [connect.md](connect.md).

## Pricing / 价格

All features are currently free. Send unlimited notices and questions. 所有功能暂时免费，发送通知和提问不限条数。

## Why / 为什么做这个

Long-running agents stall on "should I…?" while you're away from the keyboard. Push-only tools tell you something happened; TaskPing lets you **answer**, and the agent continues without a new prompt. In China the fastest way to reach a person is WeChat, so messages arrive as WeChat service notices; everyone else gets email.

## Privacy / 安全

Messages go only to the key owner. Reply links are unguessable random URLs. We never see your code — only the text your agent chooses to send. Don't send secrets through it.

## Self-hosting / 自部署

TypeScript (Express + better-sqlite3 + `@modelcontextprotocol/sdk`) backend, Vite frontend. `pnpm install` in `backend/` and `frontend/`, then `npm run start` (builds to temp dirs, swaps `dist/` atomically, restarts under pm2).

All secrets come from environment variables — see [`.env.example`](.env.example). Nothing secret lives in this repo. Every channel is optional: with only `JIAOREN_RESEND_API_KEY` you get email + browser push; add your own WeChat official account (服务号) credentials for WeChat delivery, a BotFather token for Telegram, a Slack app for "Add to Slack".

## Security model / 防滥用

- A message is only ever delivered to the owner of the API key / OAuth token that sent it: their own verified email, the WeChat account they bound by scanning with that WeChat, and channels they added themselves. There is no way to address another user or an arbitrary WeChat ID.
- WeChat binding requires the person to scan and authorize inside their own WeChat (official-account OAuth), so an OpenID can't be claimed by someone else.
- Login codes are rate-limited per email and per IP; reply links are unguessable random tokens; OAuth uses PKCE with single-use codes and rotating refresh tokens.

MIT License.
