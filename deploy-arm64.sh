#!/usr/bin/env bash
# 飞牛 fnOS / RK3566 ARM64 专用部署脚本。
# 先在飞牛软件中心停止 TrackFerry，再执行：sudo ./deploy-arm64.sh [新二进制路径]
set -euo pipefail
BIN="\${1:-$(cd "$(dirname "$0")" && pwd)/trackferry-arm64-luoxue}"
TARGET="/vol1/@appcenter/trackferry/server/trackferry-arm64"
fail() { echo "错误：$*" >&2; exit 1; }
[ "$(uname -m)" = "aarch64" ] || fail "当前设备不是 ARM64：$(uname -m)"
[ -s "$BIN" ] || fail "找不到 ARM64 程序：$BIN"
file "$BIN" | grep -q 'ELF 64-bit.*ARM aarch64' || fail "程序不是 Linux ARM64 ELF"
[ -f "$TARGET" ] || fail "找不到飞牛现有程序：$TARGET"
id trackferry >/dev/null 2>&1 || fail "系统中不存在 trackferry 运行用户"
if pgrep -f "^$\{TARGET//./\\.}([[:space:]]|$)" >/dev/null 2>&1; then
  fail "TrackFerry 仍在运行。请先在飞牛软件中心停止 TrackFerry，再执行本脚本。"
fi
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$\{TARGET}.backup-lxapi-$\{STAMP}"
TMP="$\{TARGET}.new.$$"
cleanup() { rm -f "$TMP"; }
trap cleanup EXIT
cp -a "$TARGET" "$BACKUP"
install -o trackferry -g trackferry -m 755 "$BIN" "$TMP"
"$TMP" version >/dev/null || fail "新程序版本自检失败；原程序未替换"
mv -f "$TMP" "$TARGET"
trap - EXIT
echo "更新完成：$TARGET"
echo "旧程序备份：$BACKUP"
echo "数据目录、数据库、lx.json 和落雪脚本均未修改。"
echo "现在请回到飞牛软件中心启动 TrackFerry。"
