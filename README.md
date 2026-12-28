<h1 align="center">米家桌面版 · macOS 增强分支</h1>

<p align="center">在 macOS 上按房间控制米家设备、查看多路摄像头，并对讲。</p>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md" lang="en">English</a></p>

<p align="center">
  <strong>本项目基于 <a href="https://github.com/ALittlePandaMan/mijia-desktop">ALittlePandaMan/mijia-desktop</a> 二次开发</strong>
</p>

## 关于本项目

这是 [米家桌面版](https://github.com/ALittlePandaMan/mijia-desktop) 的个人维护分支，面向 macOS 使用场景补充原项目未覆盖的桌面适配。原始项目由 ALittlePandaMan 开发并采用 MIT 许可，本分支保留其全部版权与许可声明，修改部分同样以 MIT 发布。

本分支当前基于上游 `c59eb74`（上游发布 v0.1.10 前的主干）。上游随后单独发布了包含 30 个提交的 v0.1.10，内容和本分支的 0.1.10 不同，且尚未合并到本分支；上游同步将另行评估处理。

上游项目主要面向 Windows，macOS 属于实验支持。本分支的目标只有一个：让 macOS 上的日常使用体验接近原生应用。

### 相对上游的改动

- **原生窗口外观**：使用系统标题栏 Overlay 模式，获得 macOS 原生圆角、阴影与红黄绿按钮，前端不再绘制窗口按钮、标题和图标；标题栏高度与按钮位置按系统栅格对齐。
- **应用图标**：重新生成 macOS 图标，主体缩至画布 82% 并居中留白，与系统图标视觉尺寸一致。
- **菜单栏图标**：改用高分辨率模板图（template image），随深色/浅色菜单栏自动着色，不再模糊。
- **摄像头音频**：macOS 的 WebKit 不提供 WebCodecs 音频编解码，因此监听改为 Rust 侧 Opus 解码、对讲改为 Rust 侧 Opus 编码，沿用系统默认输入输出设备，切换耳机即时生效。
- **对讲与通话画面**：修复首次开通话后画面倒放、通话中画面冻结和上行声音沙哑的问题；打开声音或通话不再重建解码器，通话期间保持实时画面。
- **凭据存储**：macOS 版本把应用机密保存在应用数据目录的私有文件（权限 600），避免自签名构建反复触发钥匙串授权弹窗。
- **界面精简**：登录页去掉装饰插画与标题文字，改为纯色背景居中扫码；主页标题栏不再显示图标与名称。
- **窗口尺寸**：默认窗口改为 1120×860，更贴合 Mac 屏幕比例；退出后记住上次调整的大小和位置，下次启动恢复。

## 下载与安装

发布包以 macOS 为准，正式构建提供 Intel（x64）与 Apple Silicon（arm64）两种 DMG，分别由对应架构的 Mac 运行 `bash scripts/build-macos.sh` 生成。

本分支源码发布于 [KBDZequalsCK/MiJia-Desktop](https://github.com/KBDZequalsCK/MiJia-Desktop)，下载页列出各版本的实际发布包。0.1.10 是基于上游 `c59eb74` 构建并本地签名验证的版本，未合并上游后续 v0.1.10 的提交；`.dmg` 与应用归档由 `bash scripts/build-macos.sh` 生成到本地 `releases/macos-x64/`，再作为 GitHub Release 资产发布，不纳入 Git 仓库。当前已发布的 `v0.1.10` 为 Intel（x64）构建，Apple Silicon（arm64）构建发布后会自动出现在下载页。

首次打开需要**右键 → 打开**：应用使用本地自签名证书，未经 Apple 公证。

## 从源码构建

需要 Node.js、Rust 1.98.1、Xcode Command Line Tools。若本地依赖被清理（例如 `node_modules/` 被移走），重新开发或运行前端测试前必须先执行 `npm ci` 恢复依赖；`src-tauri/target/` 会在首次 Rust 构建时重新生成。

```bash
npm ci
npm run tauri -- dev          # 开发模式
bash scripts/build-macos.sh   # 构建 .app 与 .dmg
```

首次构建前可运行一次 `bash scripts/setup-macos-signing.sh` 生成本地代码签名证书。使用稳定证书后，macOS 才能长期记住钥匙串与应用权限；没有证书时使用临时签名，重新打包后系统会再次询问权限。

产物默认写入工作区的 `releases/` 目录，源码目录内不保留构建产物。

## 功能

设备管理与场景、以房间为单位的卡片控制、多路摄像头监控与回看、截图与录像、插件商店、MCP 接入，均沿用上游实现。完整功能说明、设备适配列表与插件开发文档请参阅上游仓库：

- [设备适配](https://github.com/KBDZequalsCK/MiJia-Desktop/blob/main/docs/DEVICE_COVERAGE.md)
- [视频播放与兼容性](https://github.com/KBDZequalsCK/MiJia-Desktop/blob/main/docs/VIDEO_PLAYBACK.md)
- [插件开发](https://github.com/KBDZequalsCK/MiJia-Desktop/blob/main/docs/PLUGIN_DEVELOPMENT.md)
- [MCP 接入](https://github.com/KBDZequalsCK/MiJia-Desktop/blob/main/docs/MCP.md)

## 平台说明

- 仅支持 macOS 12 及更高版本，实时画面使用 WebKit 系统解码。
- 部分 H.265 或非常规摄像机流可能无法播放。
- 应用内更新在 macOS 上不可用，请手动替换应用。

## 反馈

请在本仓库的 Issues 提交问题，并附上版本号、macOS 版本与脱敏后的复现步骤。属于上游通用问题的内容，也可以同步反馈到[上游仓库](https://github.com/ALittlePandaMan/mijia-desktop/issues)。

## 许可

原创代码采用 [MIT 许可](LICENSE)。第三方素材、字体及依赖遵循各自许可，详见[第三方声明](docs/THIRD_PARTY_NOTICES.md)。本项目与小米、米家无隶属关系。
