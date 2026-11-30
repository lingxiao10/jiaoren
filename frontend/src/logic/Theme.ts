export type Theme = 'light' | 'dark';

// 主题持久化在本机偏好里（不是工作上下文），切换即时生效
export function currentTheme(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}
export function setTheme(next: Theme): void {
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
}
