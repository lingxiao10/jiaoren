type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | ((e: Event) => void) | undefined>;

// 极简 DOM 构造：只用 textContent / setAttribute，不拼 innerHTML
export function h(tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

export function mount(root: HTMLElement, ...nodes: Node[]): void {
  root.replaceChildren(...nodes);
}

export async function copyText(text: string, btn: HTMLElement, done: string, normal: string): Promise<void> {
  await navigator.clipboard.writeText(text).catch(() => undefined);
  btn.textContent = done;
  setTimeout(() => { btn.textContent = normal; }, 1500);
}

export function fmtTime(ms: number): string {
  return new Date(ms).toLocaleString();
}
