#!/usr/bin/env bash
# 一次性：以 root 为 jiaoren.xfeixie.com 建 nginx 站点并签发 HTTPS 证书（acme.sh 自动续期）。
# 用法：sudo bash /home/claudeuser/projects/jiaoren/deploy/provision-root.sh
set -euo pipefail
D=jiaoren.xfeixie.com
SRC=/home/claudeuser/projects/jiaoren/deploy/jiaoren.nginx.conf
VHOST=/www/server/panel/vhost/nginx/$D.conf
CERT=/www/server/panel/vhost/cert/$D
NGX=/www/server/nginx/sbin/nginx
[ "$(id -u)" = 0 ] || { echo '请用 root 运行'; exit 1; }
[ -e "$VHOST" ] && grep -q ssl_certificate "$VHOST" && [ -s "$CERT/fullchain.pem" ] && { echo "已配置过：$VHOST"; exit 0; }
mkdir -p /www/wwwroot/$D/acme "$CERT"
# 第一步：只开 80 端口给 ACME 验证
sed -n '1,/^}/p' "$SRC" > "$VHOST"
$NGX -t && $NGX -s reload
/root/.acme.sh/acme.sh --issue -d $D -w /www/wwwroot/$D/acme --keylength ec-256 --server letsencrypt || [ $? = 2 ]
/root/.acme.sh/acme.sh --install-cert -d $D --ecc \
  --fullchain-file "$CERT/fullchain.pem" --key-file "$CERT/privkey.pem" \
  --reloadcmd "$NGX -s reload"
chmod 600 "$CERT/privkey.pem"
# 第二步：完整站点（80 跳 443，443 反代 127.0.0.1:19885）
cp "$SRC" "$VHOST"
$NGX -t && $NGX -s reload
echo "完成：https://$D/"
