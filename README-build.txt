# TrackFerry 1.17.0 ARM64 + 落雪备用取址

此构建针对飞牛 fnOS / Linux ARM64（RK3566）。基于官方 TrackFerry **v1.17.0** 与仓库内的 `trackferry-luoxue.patch`。

- 不制作 FPK，不升级 TrackFerry 版本。
- 落雪只在在线音源已有歌曲、但没有可用完整播放地址时作为备用取址；不参与搜索。
- 构建产物是 Linux ARM64 单文件程序，部署时保留现有文件名 `trackferry-amd64`。
- 不修改现有数据目录、`lx.json`、落雪脚本和数据库。

## 部署

1. 从 Actions 下载 `trackferry-1.17.0-luoxue-linux-arm64` artifact 并解压。
2. 将 `trackferry-arm64-luoxue` 和 `deploy-arm64.sh` 放到 NAS 同一目录。
3. 先确认应用已按用户 README 中的路径安装，然后执行：

   ```bash
   sudo bash ./deploy-arm64.sh ./trackferry-arm64-luoxue
   ```

脚本会停止应用、备份旧二进制、替换并检查版本后重启。若版本检查失败会恢复旧文件。建议保留备份，首次启动后检查日志及落雪取址功能。
