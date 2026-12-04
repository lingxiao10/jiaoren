# Install TaskPing (Jiaoren) in Cline

TaskPing is a **remote** MCP server (Streamable HTTP). Do not clone the repository and do not start a local process.

1. Get a free API key at https://jiaoren.xfeixie.com/app (WeChat scan or email code). The key starts with `jr_`.
2. Add this entry to Cline's MCP settings file (`cline_mcp_settings.json`):

```json
{
  "mcpServers": {
    "jiaoren": {
      "type": "streamableHttp",
      "url": "https://jiaoren.xfeixie.com/mcp",
      "headers": { "Authorization": "Bearer YOUR_KEY" },
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

3. Save the file and restart/reload the MCP servers in Cline. Three tools should appear: `notify`, `ask`, `get_reply`.
4. Test: ask Cline to call `notify` with `{"title": "Cline test"}`. The key owner receives it on WeChat or email.

## Verification without a key

`initialize` and `tools/list` are public, so this returns the three tool definitions:

```sh
curl -s https://jiaoren.xfeixie.com/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## Notes

- `ask` blocks until the human replies (default 120 s, max 290 s). If there is no answer yet it returns the message id; call `get_reply` later.
- Browser-based OAuth 2.1 clients can add the URL without headers; Cline uses the API key above.
- If the key is wrong, tool calls return a readable "Invalid TaskPing API key" message.
