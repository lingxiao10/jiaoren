// 各家 AI 工具的接入片段（key 为空时用占位符）
export const MCP_URL = `${location.origin}/mcp`;

export function snippets(key: string, rulesText: string) {
  const k = key || 'YOUR_KEY';
  const cursorCfg = { url: MCP_URL, headers: { Authorization: `Bearer ${k}` } };
  return {
    kilo: JSON.stringify({ mcp: { jiaoren: { type: 'remote', ...cursorCfg, timeout: 300000 } } }, null, 2),
    connector: MCP_URL,
    claude: `claude mcp add --transport http jiaoren ${MCP_URL} --header "Authorization: Bearer ${k}"`,
    cursor: JSON.stringify({ mcpServers: { jiaoren: cursorCfg } }, null, 2),
    cursorLink: `cursor://anysphere.cursor-deeplink/mcp/install?name=jiaoren&config=${btoa(JSON.stringify(cursorCfg))}`,
    vscode: JSON.stringify({ servers: { jiaoren: { type: 'http', url: MCP_URL, headers: { Authorization: `Bearer ${k}` } } } }, null, 2),
    codex: `[mcp_servers.jiaoren]\nurl = "${MCP_URL}?key=${k}"`,
    other: `${MCP_URL}?key=${k}`,
    curl: `curl "${location.origin}/send/${k}?title=Build%20finished&desp=All%20tests%20passed"`,
    hooks: JSON.stringify({
      hooks: { Stop: [{ hooks: [{ type: 'command', command: `curl -s "${location.origin}/send/${k}?title=Claude%20Code%20stopped" >/dev/null` }] }] },
    }, null, 2),
    rules: rulesText,
  };
}
