---
name: jiaoren
description: Reach your human on their phone (WeChat or email) and wait for the answer. Use when a long task finishes or fails while the user may be away, when you need a decision between options, or before any irreversible action (delete, deploy, publish, pay). Uses the TaskPing MCP tools notify / ask / get_reply, or curl with JIAOREN_KEY.
---

# TaskPing（通知助手）: ask your human on WeChat

TaskPing delivers your message to the owner of the API key as a WeChat service notice (or email). They tap an option or type a reply on their phone; `ask` returns that answer to you in the same turn.

## When to use

- **Before irreversible or risky actions**: deleting data/branches, deploying to production, publishing, spending money, mass emails. Ask with explicit options.
- **When blocked on a choice** only the human can make (product decision, which of two approaches, credentials they must create themselves).
- **When a long task finishes or fails** and the user is probably away: send `notify`.
- If the user's instructions say "check in with me via TaskPing after each step", call `ask` after each step instead of ending the turn.

Do **not** use it for trivial confirmations you can decide yourself, and never ask for passwords or secrets.

## How

Preferred: the MCP tools (server `jiaoren`, URL `https://jiaoren.xfeixie.com/mcp`, header `Authorization: Bearer $JIAOREN_KEY`).

- `notify(title, body?)` — returns immediately.
- `ask(question, details?, options?, wait_seconds?)` — blocks up to `wait_seconds` (default 120, max 290). Keep `question` short (it shows on the lock screen); put context, what you did, and the risk in `details`. Give 2–4 concrete `options`, e.g. `["Deploy now", "Deploy tonight 23:00", "Don't deploy, wait for me"]`.
- If the result says no reply yet, continue with other safe work and call `get_reply(id, wait_seconds)` later. Never proceed with the irreversible action without an answer.

Fallback without MCP (shell):

```bash
curl -s -X POST https://jiaoren.xfeixie.com/api/v1/ask \
  -H "Authorization: Bearer $JIAOREN_KEY" -H 'Content-Type: application/json' \
  -d '{"title":"Deploy v2.3 to production?","body":"All 312 tests pass. Migration adds one column.","options":["Deploy","Wait for me"],"wait_seconds":55}'
```

Then poll `GET https://jiaoren.xfeixie.com/api/v1/messages/<id>?wait=55` with the same header until `status` is `answered`.

## Setup (tell the user if the key is missing)

1. Sign in at https://jiaoren.xfeixie.com/app (WeChat scan or email code) and copy the key.
2. `export JIAOREN_KEY=jr_...` (or put it in the MCP config header).
Free, unlimited notices and questions.
