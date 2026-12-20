# 接口契约（唯一权威文档）

基址 `https://jiaoren.xfeixie.com`。返回信封：成功 `{ok:true,data}`，失败 `{ok:false,code,msg}`，HTTP 状态码照实给。类型见 `shared/types.ts`。

## 给 AI / 脚本（API Key：`Authorization: Bearer <key>`、`X-Api-Key` 或 `?key=`）

| 方法 路径 | 入参 | 返回 | 错误码 |
|---|---|---|---|
| POST `/mcp` | MCP JSON-RPC（Streamable HTTP，无状态）。initialize、tools/list、tools/call 均须提供 API Key 或 OAuth 访问令牌 | 工具：`notify(title, body?)`、`ask(question, details?, options?, questions?, wait_seconds≤290)`、`get_reply(id, wait_seconds?)` | 工具结果 isError |
| GET/DELETE `/mcp` | — | 405 | — |
| POST `/api/v1/notify` | `{title≤120, body?≤8000, source?}` | MessageView | BAD_KEY 401, BAD_TITLE/BAD_BODY 400 |
| POST `/api/v1/ask` | `{title 或 question, body 或 details, options?: string[], questions?: QuestionItem[], wait_seconds?≤55}` | MessageView（含 replies） | 同上, BAD_QUESTIONS 400 |
| GET `/api/v1/messages/:id?wait=秒(≤55)` | — | MessageView | NOT_FOUND 404 |
| GET/POST `/send/:key?title=&desp=` | Server酱风格 | MessageView | 同 notify |

## 网页（登录态：HttpOnly Cookie `jr_sid`）

| 方法 路径 | 入参 | 返回 |
|---|---|---|
| GET `/api/health` | — | `{status:'ok'}` |
| GET `/api/config` | — | PublicConfigView；当前全部免费，items 为空，paypalReady 为 false，通知和提问不限条数，freeDailyLimit、proDailyLimit 及 MeView.dailyLimit 均为 null |
| POST `/api/auth/email/start` | `{email, lang}` | `{sent}`；BAD_EMAIL 400, TOO_MANY 429 |
| POST `/api/auth/email/verify` | `{email, code}` | MeView + Set-Cookie；BAD_CODE 400 |
| POST `/api/auth/wechat/ticket` | — | TicketView（二维码指向 ai.xfeixie.com/jiaoren-w/t/:ticket） |
| GET `/api/auth/wechat/ticket/:id` | — | `{status: pending|done|expired}`，done 时 Set-Cookie |
| POST `/api/auth/logout` | — | `{done}` |
| GET `/api/me` | — | MeView；AUTH_REQUIRED 401 |
| POST `/api/me/rotate-key` | — | MeView |
| POST `/api/me/bind-wechat` | — | TicketView |
| GET `/api/me/bind-wechat/:id` | — | `{status}`；WECHAT_TAKEN 409 在扫码页显示 |
| POST `/api/me/test` | `{lang}` | MessageView |
| GET `/api/me/messages?limit` | — | MessageView[] |
| POST `/api/pay/order` | — | 410 BILLING_DISABLED |
| GET `/api/cashier/order-status?rid` | — | 410 BILLING_DISABLED |
| GET `/api/reply/:token` | — | ReplyPageView（免登录） |
| POST `/api/reply/:token` | `{text, answers: Answer[]}` | ReplyPageView；EMPTY_REPLY/BAD_REPLY 400 |

## 直出页面与回调

| 路径 | 说明 |
|---|---|
| `https://ai.xfeixie.com/api/wallet/jiaoren-entry?order=` | 410 BILLING_DISABLED |
| `https://ai.xfeixie.com/jiaoren-w/t/:ticket` | 微信扫码登录/绑定页（转发到 `/w/t/:ticket`） |
| POST `/api/payment/wechat-notify` | 410 BILLING_DISABLED |
| GET `/api/wallet/paypal-return?rid=&cancelled=` | 410 BILLING_DISABLED |
| `/app`、`/r/:token`、`/` | 控制台、回复页、官网 |

### Codex onboarding
MCP initialize instructions and protected tool descriptions include credential setup. Authentication failures retain the OAuth HTTP 401 challenge. Use JIAOREN_KEY for local Bearer configuration.
