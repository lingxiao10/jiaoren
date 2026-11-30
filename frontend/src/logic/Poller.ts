// 轮询：每 intervalMs 调一次 check，返回 true 即停；超时回调 onTimeout；失败静默重试
export function poll(check: () => Promise<boolean>, intervalMs: number, timeoutMs: number, onTimeout: () => void): () => void {
  let stopped = false;
  const deadline = Date.now() + timeoutMs;
  const tick = async () => {
    if (stopped) return;
    if (Date.now() > deadline) { stopped = true; onTimeout(); return; }
    const done = await check().catch(() => false);
    if (done) { stopped = true; return; }
    if (!stopped) setTimeout(tick, intervalMs);
  };
  setTimeout(tick, intervalMs);
  return () => { stopped = true; };
}
