// 业务错误：code 给前端翻译（t('err.' + code)），http 照实给状态码，detail 只进日志
export class AppError extends Error {
  constructor(public code: string, public http: number, public detail = '') {
    super(`${code}${detail ? ': ' + detail : ''}`);
  }
}
