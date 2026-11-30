#!/usr/bin/env bash
# 一次性：把叫人的微信支付入口和微信扫码页挂到 ai.xfeixie.com（root 执行，先备份、语法检查失败自动回滚）
set -euo pipefail
CONF=/www/server/panel/vhost/nginx/ai.xfeixie.com.conf
INC=/www/server/nginx/conf/jiaoren-wechat-entry.conf
NGX=/www/server/nginx/sbin/nginx
cp /home/claudeuser/projects/jiaoren/deploy/jiaoren-wechat-entry.nginx.conf "$INC"
if ! grep -q 'jiaoren-wechat-entry.conf' "$CONF"; then
  cp "$CONF" "$CONF.bak-jiaoren-$(date +%s)"
  sed -i "s#^\(\s*\)include /www/server/nginx/conf/clootee-wechat-entry.conf;#&\n\1include $INC;#" "$CONF"
fi
grep -n 'wechat-entry' "$CONF"
if $NGX -t; then $NGX -s reload; echo reloaded; else B=$(ls -t "$CONF".bak-jiaoren-* | head -1); cp "$B" "$CONF"; echo 'nginx -t 失败，已回滚'; exit 1; fi
