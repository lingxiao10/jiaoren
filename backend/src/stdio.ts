import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Migrations } from './logic_realize/Migrations';
import { Account } from './logic_realize/Account';
import { buildServer } from './server/McpRoute';
import type { AccountRow } from './logic_struct/AccountStruct';

// 本地 stdio 入口：给 Glama 之类的源码检查器、以及想在本地用 stdio 接入的客户端使用。
// 远程部署仍用 index.ts 的 Streamable HTTP；stdio 模式不启动 HTTP 和后台任务。
function accountFromEnv(): AccountRow | null {
  const key = process.env.JIAOREN_API_KEY ?? '';
  if (!key) return null;
  try {
    return Account.byApiKey(key);
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  Migrations.up();
  const key = process.env.JIAOREN_API_KEY ?? '';
  const server = buildServer(accountFromEnv(), Boolean(key), 'stdio');
  await server.connect(new StdioServerTransport());
}

void main();
