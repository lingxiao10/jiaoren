import net from 'node:net';
import { execFileSync } from 'node:child_process';

// 端口自检：被占用就报错并打印占用者（nginx 写死了端口，不能顺延）
export class Port {
  static check(port: number, host: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const srv = net.createServer();
      srv.once('error', (e: NodeJS.ErrnoException) => {
        if (e.code !== 'EADDRINUSE') return reject(e);
        reject(new Error(`端口 ${port} 已被占用：${this.owner(port)}`));
      });
      srv.listen(port, host, () => srv.close(() => resolve()));
    });
  }
  static owner(port: number): string {
    try {
      const cmd = process.platform === 'win32' ? 'netstat' : 'lsof';
      const args = process.platform === 'win32' ? ['-ano'] : ['-i:' + port, '-sTCP:LISTEN', '-n', '-P'];
      return execFileSync(cmd, args, { encoding: 'utf8', timeout: 3000 }).trim().split('\n').slice(0, 3).join(' | ');
    } catch {
      return 'unknown';
    }
  }
}
