import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { AppConfig } from '../config/AppConfig';

export type DB = Database.Database;
let conn: DB | null = null;

// 唯一数据库出口：单例连接，WAL + 外键
export function db(): DB {
  if (conn) return conn;
  fs.mkdirSync(path.dirname(AppConfig.DB_FILE), { recursive: true });
  conn = new Database(AppConfig.DB_FILE);
  conn.pragma('journal_mode = WAL');
  conn.pragma('foreign_keys = ON');
  conn.pragma('busy_timeout = 3000');
  return conn;
}

export function tx<T>(fn: () => T): T {
  return db().transaction(fn)();
}
