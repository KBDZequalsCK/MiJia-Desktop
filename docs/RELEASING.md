# 发布维护

## 版本与检查

使用 `npm run version:set -- <SemVer>` 同步桌面和网站的清单、锁文件、Tauri 配置与 MCP 参考中的应用版本，再运行 `npm run version:check`。

Build 工作流在推送 `main`、提交面向 `main` 的 Pull Request 或手动启动时运行，检查前端、Rust、离线浏览器、MCP 参考及分发文件。自动化使用模拟账号和设备传输。

## 分发内容

正式 Release 包含六个附件：

- `mijia-desktop-v<版本>-macos-x64.dmg`
- `mijia-desktop-v<版本>-macos-x64.app.tar.gz`
- `mijia-desktop-v<版本>-macos-arm64.dmg`
- `mijia-desktop-v<版本>-macos-arm64.app.tar.gz`
- `SHA256SUMS`
- `SHA256.json`

分发文档和许可由 `scripts/distribution-files.mjs` 统一列出，不包含开发审查、测试输出或私有备份。

Release 工作流分别在 Intel 和 Apple Silicon runner 上构建，核对 Mach-O 架构、应用签名、DMG、版本和提交。汇总任务再次核对文件名、大小及 SHA-256，然后创建草稿、上传附件并公开。普通 CI 只有读取权限，发布任务才授予 `contents:write`。

## 本地签名与构建

首次构建前可运行 `bash scripts/setup-macos-signing.sh` 创建本地证书 `Mijia Desktop Local Signing`。稳定证书让 macOS 持续记住同一应用的权限；没有证书时使用临时签名，重新打包后系统可能再次询问权限。

```bash
npm ci
PATH="$HOME/.cargo/bin:$PATH" bash scripts/build-macos.sh
```

脚本检查版本、重新生成 macOS 图标、构建并签名 `.app`，验证 DMG，再生成应用归档。产物写入 `releases/macos-x64/` 或 `releases/macos-arm64/`。Intel 与 Apple Silicon 包分别在对应架构的 Mac 上构建。

## 依赖与发布

依赖变动后执行 `cargo fetch --locked` 和 `npm run licenses`，核对锁文件、许可清单和来源。只删除清单已不再引用的生成许可内容，保留素材、字体、协议参考和需要随附的源码。

标签必须为 `v<版本>`，并指向已经通过检查的 `main` 提交。`scripts/release-artifacts.mjs` 和 `scripts/publish-release.mjs` 会复核 `GITHUB_SHA`、标签、版本及全部附件；校验失败时停止发布。

手动更新应用见 [更新应用](APP_UPDATES.md)。
