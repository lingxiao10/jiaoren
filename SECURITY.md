# Security / 安全

Please report vulnerabilities privately via GitHub Security Advisories ("Report a vulnerability" on this repo), not in public issues. 请通过仓库的 “Report a vulnerability” 私下报告漏洞。

Design guarantees we treat as security bugs if broken:

- A message can only be delivered to the owner of the API key / OAuth token that sent it (their verified email, the WeChat account they bound themselves, channels they added).
- A WeChat account can only be bound by its owner scanning and authorizing in WeChat.
- Reply links, sessions, tickets and OAuth codes are unguessable; OAuth codes are single-use with PKCE (S256); refresh tokens rotate.
- No secrets in the repository; all credentials come from environment variables.
