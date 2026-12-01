# Contributing / 参与贡献

Thanks for helping! 欢迎参与。

1. Fork, create a branch, keep each PR focused on one change.
2. `cd backend && pnpm install && pnpm exec tsc -p tsconfig.json && pnpm test` must pass; `cd frontend && pnpm install && pnpm run build` must pass. CI runs the same.
3. Code layout (backend): `config/` constants · `helper/` generic utilities · `logic_struct/` validation & orchestration · `logic_realize/` SQL / external APIs · `server/` HTTP only. One module = one `XxxStruct` + `Xxx` pair; only the owning module writes its tables.
4. Database changes: append a step to `logic_realize/Migrations.ts` — never edit or drop existing steps.
5. User-facing text goes through `i18n/trans.json` with both `zh` and `en`.
6. Never commit secrets. Configuration is via environment variables (see `.env.example`).

New delivery channels are welcome as long as they are free for end users and the user binds them themselves (scan / authorize / paste their own webhook).
