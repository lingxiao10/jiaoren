import { EventEmitter } from 'node:events';

const bus = new EventEmitter();
bus.setMaxListeners(0);

// 进程内长等待：wait 在 key 被 wake 或超时后返回（true=被唤醒）
export class Waiter {
  static wait(key: string, ms: number, signal?: AbortSignal): Promise<boolean> {
    if (!(ms > 0)) return Promise.resolve(false);
    return new Promise((resolve) => {
      const done = (woke: boolean) => {
        clearTimeout(timer);
        bus.off(key, onWake);
        signal?.removeEventListener('abort', onAbort);
        resolve(woke);
      };
      const onWake = () => done(true);
      const onAbort = () => done(false);
      const timer = setTimeout(() => done(false), ms);
      bus.on(key, onWake);
      signal?.addEventListener('abort', onAbort);
    });
  }
  static wake(key: string): void {
    bus.emit(key);
  }
}
