# 米家Desktop 宣传页

[项目官网](https://kbdzequalsck.github.io/MiJia-Desktop/)、[英文介绍页](https://kbdzequalsck.github.io/MiJia-Desktop/en/)和[交互演示](https://kbdzequalsck.github.io/MiJia-Desktop/demo/)使用 Next.js 静态导出，并提供 [llms.txt](public/llms.txt) 便于 AI 检索工具读取准确的项目定位与链接。这里维护中英文介绍、MCP 说明、设备界面演示和监控示例。设备演示使用模拟数据，监控演示使用四幅合成场景呈现[主项目 README](../README.md#功能)中的多路摄像头监控。

## 本地开发

使用仓库 .node-version 指定的 Node.js 版本，在 website 目录运行：

    npm ci
    npm run dev

开发地址为 [http://localhost:3000/](http://localhost:3000/)。构建和类型检查会从同仓桌面源码生成所需组件，并验证导出文件的 SHA-256。生成的 demo/desktop、public/demo 和 out 目录由构建管理。

    npm run check
    npm run indexnow:test
    npm run build
    npm run demo:check
    npm run demo:cards:check
    npm run preview

站点部署在 GitHub Pages 的项目路径下，CI 构建与静态检查使用 `NEXT_PUBLIC_SITE_ORIGIN=https://kbdzequalsck.github.io`、`NEXT_PUBLIC_SITE_BASE_PATH=/MiJia-Desktop`。本地不带环境变量构建时默认按根路径导出，静态产物位于 `out`。

## 发布与素材

Website 工作流在 PR 中执行检查，合并到 main 后发布到 GitHub Pages。正式版发布工作流完成后自动刷新网站，手动发布或编辑 GitHub Release 也会排队刷新。站点每日重建，采集 GitHub 星标和正式版 macOS 安装包（DMG 与 .app.tar.gz）的累计下载次数。

静态首页先显示构建快照中的星标数、累计下载量和下载链接。浏览器加载后读取 GitHub 的仓库统计、正式版 macOS 安装包（DMG 与 .app.tar.gz）的累计下载量及最新正式版链接。遇到限流、离线或超时时保留快照。使用 `npm run stats:sync` 更新源码快照，也可用 `npm run stats:sync -- --use-gh` 走本地 GitHub CLI。网盘入口位于 `app/download-page.tsx` 的下载页（`/download/` 与 `/en/download/`），网盘文件由维护者更新。

### 设备问题反馈

本分支站点的问题反馈链接指向本仓库的 [GitHub Issues](https://github.com/KBDZequalsCK/MiJia-Desktop/issues)。上游独立反馈服务只接受上游域名来源，不在此站点接入；相关服务源码保留在 `feedback/` 目录。

### 上游 VPS 部署说明（存档）

上游官网使用 VPS 同步与 IndexNow 推送。本仓库的 Website 工作流不再运行这两步，而是把完整静态导出 `out` 直接发布到本仓库的 GitHub Pages（子路径 `/MiJia-Desktop`）。以下为上游 VPS 方案说明，供参考。在使用 systemd 的 Linux VPS 上一次性以管理员权限运行 `sh website/deploy/vps/install.sh`。现有 Caddy 站点需使用 `/srv/mijia-website/current`，且该路径应为指向现有发布目录的符号链接。

`mijia-website-sync.timer` 每五分钟检查一次发布。服务以专用系统用户读取 GitHub Pages，校验包大小与 SHA-256 后发布到新目录，再原子切换 `current`。同步失败时继续使用当前版本。GitHub 无需保存 VPS SSH 凭据。

安装后可用 `systemctl start mijia-website-sync.service` 立即同步，用 `journalctl -u mijia-website-sync.service` 检查结果。需要手动回滚时先停止 `mijia-website-sync.timer`，再将 `current` 指回上一版。自动清理只处理该服务生成的旧发布。

Website 工作流在根路径构建阶段生成各收录页面的实质内容摘要，并在 VPS 完成同步且 `public/c8f43e91a7b24d609e51c3a87f204b6d.txt` 在线验证通过后，通过 IndexNow 仅推送新增、实质更新或删除的页面；每日星标与累计下载量波动不会触发重复推送。

原创代码采用项目的 [MIT 许可证](../LICENSE)。图片、字体和依赖的权利说明见[第三方声明](public/licenses/THIRD_PARTY_NOTICES.md)及[监控素材声明](public/licenses/demo-media-NOTICE.md)。
