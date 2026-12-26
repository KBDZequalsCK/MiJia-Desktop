# 平台支持与数据

## 支持平台

正式版提供 Windows 10/11 x64 的 NSIS 安装程序和便携 ZIP。Windows ARM64 实验版也提供这两种包，不含 x64 遥测和 PawnIO。

Windows 运行需要 WebView2 Runtime。安装程序检测缺失或低于 111.0.1661.34 的运行时，按需联网引导安装或更新。便携版需完整解压。电脑无法联网时，可先由管理员或当前用户安装微软的 WebView2 Evergreen 对应架构的 独立安装程序。[微软离线安装说明](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution#offline-deployment)

Windows Authenticode 商业代码签名尚未配置。应用内更新使用独立的 Tauri/Minisign 签名并校验版本。

## macOS 分支与 Linux 实验版

本仓库是 macOS 增强分支，发布以 macOS 为准。当前分支基于上游 `c59eb74`（上游 v0.1.10 发布前的主干），未合并上游后续 v0.1.10 的提交。在 Intel 或 Apple Silicon Mac 上用原生终端运行 `bash scripts/build-macos.sh`，按当前架构生成 `.app`、`.dmg` 与应用归档到 `releases/macos-x64/` 或 `releases/macos-arm64/`。构建沿用本地签名配置，未做公证；Intel 与 Apple Silicon 包需分别在对应架构的 Mac 上构建。

Linux 沿用上游实验支持，尚未完成真机验收。请在目标系统安装 Tauri 2 的构建依赖、仓库指定的 Node.js 和 Rust，运行 `npm ci`。Linux x64 需要 WebKitGTK 4.1、Secret Service、DEB 和 RPM 打包工具。运行 `npm run tauri -- build --ci --target x86_64-unknown-linux-gnu -- --locked`，再运行 `node scripts/package-artifacts.mjs linux-x64`。如需额外收集 AppImage，请在同一次构建中指定 `--bundles deb,rpm,appimage`，收集时设置 `MIJIA_INCLUDE_APPIMAGE=1`。

macOS 不含桌面卡片、Windows 原生通知、Windows 硬件代理及 Windows 专用兼容解码组件；实时画面使用 WebKit 系统播放，部分 H.265 或非常规摄像机流可能无法播放，应用内更新需手动替换应用。

## 账号与数据

Windows 用户数据目录为 `%LOCALAPPDATA%/io.mijiadesktop.client`，macOS 为应用数据目录。账号、各业务会话、助手令牌及 MCP 密钥由系统凭据库或后端的系统保护存储管理，不回退为公开明文文件；macOS 分支把应用机密保存在应用数据目录的权限 600 私有文件，避免本地签名构建反复触发钥匙串授权弹窗。

更新不清空账号、MCP 设置、家庭勾选、设备偏好或桌面布局。截图和录像默认保存到系统“视频/米家Desktop”目录；没有标准视频目录时使用用户目录下的 `Videos`。可在设置中更改位置，既有路径继续有效，更新不搬迁或删除媒体。

## 功能边界

- 设备能力取决于型号、固件、账号权限和服务响应；设备在线不代表所有功能均可用。
- 摄像机事件与录像日期使用 UTC+8，与后台查询一致；电脑处于其他时区也保持同一日期边界。
- Windows 包随附 FFmpeg 兼容解码组件，覆盖授权会话的 H.264、HEVC 和支持的音轨；macOS 分支不包含该组件，也不启用依赖 WebView2 共享缓冲的兼容播放器，只能使用 WebKit 系统解码（详见 [视频播放与兼容解码](VIDEO_PLAYBACK.md)）。摄像机和对讲能力还取决于型号及权限。客户端无需 Go 或 Java 运行时。
- 监控的全屋范围独立于 MCP 家庭选择。切换监控范围不自动建立视频连接。
- 桌面卡片默认每屏关闭；屏幕关闭或断开时保留记录。跨屏仅允许已开启的屏幕，四边留白作用于工作区。
- MCP 仅提供本机 Streamable HTTP 与预配置 Bearer 认证，不提供标准 OAuth 自动发现。助手首版仅支持已验证的中国区服务组合；家庭列表参数不证明云端强隔离。
- 任务取消不能撤销已经发生的硬件动作。云端成功报告与设备实测核验分别表达，不用云端文字改写确认状态。

## 验证范围

CI 运行前端、Rust、浏览器 Mock、文档、能力及源码检查，所有自动化设备写入使用模拟传输。模拟测试不替代原生 Windows 鼠标、混合 DPI、多屏热插拔、各型号音视频和真实设备行为验收。

安装升级失败恢复、跨版本更新流程及未完成的真实设备／混合 DPI 场景不宣称已经通过。后续问题请在 [GitHub Issues](https://github.com/ALittlePandaMan/mijia-desktop/issues) 提供版本、系统和脱敏复现步骤，勿附账号令牌、密钥或家庭画面。
