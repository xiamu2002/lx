# TrackFerry 1.18.0 ARM64 + 落雪备用取址

此构建针对飞牛 fnOS / Linux ARM64（RK3566），基于官方 TrackFerry **v1.18.0** 与本仓库的 \`trackferry-luoxue.patch\`。

- 不制作 FPK，不改变飞牛软件中心的安装管理方式。
- 落雪只在在线音源已有歌曲、但没有可用完整播放地址时作为备用取址；不参与搜索。
- 构建产物是 Linux ARM64 单文件程序；部署时保留当前安装文件名 \`trackferry-arm64\`。
- 不修改现有数据目录、\`lx.json\`、落雪脚本和数据库。
- 保留小爱音箱严格接管相关补丁。

## 部署

1. 从 GitHub Actions 下载 \`trackferry-1.18.0-luoxue-formdata-linux-arm64\` artifact 并解压。
2. 将 \`trackferry-arm64-luoxue\` 和 \`deploy-arm64.sh\` 放到 NAS 同一目录。
3. 在飞牛软件中心停止 TrackFerry，然后执行：

   \`\`\`bash
   sudo bash ./deploy-arm64.sh ./trackferry-arm64-luoxue
   \`\`\`

脚本会检查架构、确认原程序已停止、备份旧二进制、替换并自检。它不会自行启停应用，替换后请回到飞牛软件中心启动。

目标路径：\`/vol1/@appcenter/trackferry/server/trackferry-arm64\`。

## 验证范围

CI 的桥接测试覆盖 LX 官方 callback 用法、取消函数、文本形式的 \`resp.body\`、HTTP 状态响应和 multipart \`formData\`。CI 通过不等于已在 RK3566 实机上验证网易云或咪咕真实取址；部署后仍需用实际音源脚本和歌曲验证。
