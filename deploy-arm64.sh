#!/usr/bin/env bash
# 在飞牛 NAS 上执行：原位替换现有 TrackFerry 程序，保留数据目录和原文件名。
set -euo pipefail
BIN="${1:-}"
TARGET="/vol3/@appcenter/trackferry/server/trackferry-amd64"
fail(){ echo "错误：$*" >&2; exit 1; }
[ "$(uname -m)" = "aarch64" ] || fail "当前设备不是 ARM64：$(uname -m)"
[ -n "$BIN" ] && [ -s "$BIN" ] || fail "用法：sudo $0 /path/to/trackferry-arm64-luoxue"
file "$BIN" | grep -qiE 'ELF 64-bit.*ARM aarch64' || fail "文件不是 Linux ARM64 ELF"
[ -x "$TARGET" ] || fail "找不到现有程序：$TARGET"
command -v trim-cli >/dev/null || fail "找不到 trim-cli，请先确认飞牛应用服务管理命令"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="${TARGET}.official-${STAMP}"
echo "停止 TrackFerry"
trim-cli app stop trackferry --yes
cp -a "$TARGET" "$BACKUP"
install -o trackferry -g trackferry -m 755 "$BIN" "$TARGET"
if ! "$TARGET" version; then
  echo "新程序版本检查失败，恢复备份" >&2
  cp -a "$BACKUP" "$TARGET"
  trim-cli app start trackferry --yes || true
  exit 1
fi
trim-cli app start trackferry --yes
echo "替换完成。旧程序备份：$BACKUP"
echo "数据目录及 lx.json、落雪脚本、数据库均未改动。"
