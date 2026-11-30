import { AppConfig } from '../config/AppConfig';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Level = keyof typeof LEVELS;

// 统一日志出口：带级别开关，业务代码禁止直接 console.*
export class Logger {
  static log(level: Level, where: string, msg: string): void {
    if (LEVELS[level] < LEVELS[AppConfig.LOG_LEVEL]) return;
    const line = `${new Date().toISOString()} ${level.toUpperCase()} [${where}] ${msg}`;
    if (level === 'error' || level === 'warn') process.stderr.write(line + '\n');
    else process.stdout.write(line + '\n');
  }
  static debug(where: string, msg: string): void { this.log('debug', where, msg); }
  static info(where: string, msg: string): void { this.log('info', where, msg); }
  static warn(where: string, msg: string): void { this.log('warn', where, msg); }
  static error(where: string, msg: string): void { this.log('error', where, msg); }
}
