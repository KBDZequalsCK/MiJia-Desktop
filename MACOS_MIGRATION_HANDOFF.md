# macOS 精简交接

更新于 2026-12-28。本文供下一次对话或 agent 接续当前工作区。macOS 精简与发布归属改动已提交并推送到 `origin`（`KBDZequalsCK/MiJia-Desktop`）的 `main`；本文只记录最新状态。

## 目标与边界

- 项目只面向 macOS 12+，发布 Intel x64 与 Apple Silicon arm64。
- 删除 Windows 专用运行入口、桌面卡片、原生通知、应用更新器、硬件代理、遥测服务及交叉解码构建链。
- 保留 macOS 的设备控制、家庭/场景、摄像头、插件、MCP、账号隔离和现有用户设置。
- 自动化只能使用模拟传输和离线媒体，不能发送真实设备写入。

## 当前状态速览

| 项目 | 现状 |
| --- | --- |
| 平台 | 仅 macOS 12+；Intel（`macos-x64`）与 Apple Silicon（`macos-arm64`）构建脚本齐备 |
| 已发布资产 | GitHub release `v0.1.10` 只含 **x64** 的 DMG 与 `.app.tar.gz`；arm64 尚未发布，下载页因此只列 Intel 包 |
| 仓库归属 | 项目仓库、发布、下载、CI 守卫与 Pages 全部指向 `KBDZequalsCK/MiJia-Desktop`；上游 `ALittlePandaMan/mijia-desktop` 仅保留致谢、上游 issues 入口与独立插件仓库引用（remote `upstream` 只读保留，**不要向 `upstream` 推送**） |
| 发布标签规则 | 代码与网站只接受 `v<package.json 版本>`（当前版本 `0.1.10`，即 `v0.1.10`），与 `release.yml` 触发条件和 `scripts/publish-release.mjs` 一致；旧标签 `v0.1.10-macos` 已删除 |
| 标签指向与 Release 资产 | `v0.1.10` 标签刻意保持在 `7ec94f9`，而 Release 资产是后来基于 `882d311` 本地正式签名构建并手动 `--clobber` 上传的包。不要把 `v0.1.10` 移到当前 `main`：移动/重推 tag 会触发 `release.yml`，其 `HEAD == origin/main` 校验与 `--clobber` 上传会构建 CI 包并覆盖本地签名资产 |
| GitHub Pages | 已开启 `build_type=workflow` 并上线：`https://kbdzequalsck.github.io/MiJia-Desktop/`（`/`、`/download/`、`/guide/`、`/en/`、`/demo/index.html`、`/sitemap.xml` 实测 200，无上游站点残留） |
| 调试构建 | 已随磁盘清理删除（`target/debug` 与 `target/x86_64-apple-darwin/debug` 已清空）；需要时运行 `PATH="$HOME/.cargo/bin:$PATH" npm run tauri -- build --debug --bundles app` 重建（ad-hoc 签名） |
| 正式构建 | `src-tauri/target/x86_64-apple-darwin/release/bundle/macos/米家Desktop.app`（`Mijia Desktop Local Signing` 证书签名） |
| 可分发包 | `releases/macos-x64/`：两个安装包 + `build.json` + `SHA256SUMS` + `SHA256.json`（已作为 release 资产上传） |
| `/Applications` | `米家Desktop.app` 是指向正式构建目录的 Finder 别名，随重新构建自动指向新版本；不要拷贝或替换它 |

已推送到 `origin/main` 的提交：`882d311`（整体迁移）、`c51d9ab`（`website/app/stats-snapshot.ts` 显式类型，修复空 `downloads` 被推断为 `never[]` 导致网站 CI `tsc` 失败）、`a65010a`（网站直接发布本仓库 Pages，Pages 已上线且 Website workflow 通过）。

## 已完成的主要改动

### 后台与原生

- 删除 WebView2 休眠协议、`desktop_frontend_idle` 心跳和对应前端测试；macOS 继续使用可见性变化暂停/恢复工作。
- `src-tauri/src/resources.rs` 只跟踪主窗口和独立监控窗口，不再管理桌面卡片宿主。
- 删除原生窗口电源请求及“全屏监控时保持唤醒”的无效 UI。
- 删除 `notifications/`、`app_update*`、`hardware-broker/`、`telemetry-service/`、`desktop_widgets/` 和 Windows 资源文件。
- `src-tauri/src/app_runtime.rs` 提供静态不可用更新状态，以及项目/更新日志链接（现指向本仓库）。
- `src-tauri/src/device_identity.rs` 保留主页和设备路由共用的物理身份计算。
- 普通主页卡片不再借用 `desktop_widget_control`；`src/api.ts` 直接调用新增的 `change_home_card`，原生入口位于 `src-tauri/src/lib.rs`。
- 摄像头预览只保留主窗口/图库路径，插件图片只允许主窗口。
- `src/fryer.ts` 保留此前的分钟/到期边界计时优化；MCP 账号监视保留直接比较会话身份的优化。

### 前端与设置

- 删除 `widget.html`、`src/widget*.ts`、`src/widget-host.ts`、`src/desktop-widgets*`、`src/host-frames*` 及桌面样式。
- 删除原生通知设置、应用更新回执/下载/自动检查，以及 `src/platform.ts`。
- “关于”保留版本、GitHub、反馈、更新日志和 Star 提示；更新相关控件已移除，`scripts/check-settings-style.mjs` 第 254–258 行以反向断言守住这一点。
- `src/ui/settings-view-state.ts` 与 `settings-page.ts` 不再包含通知和桌面卡片分类。
- 摄像机删除桌面卡片全屏特殊分支；普通镜头全屏保持原路径。

### 构建、发布与网站

- `.github/workflows/ci.yml` 只运行 macOS x64；`release.yml` 只构建 macOS x64/arm64。
- `scripts/release-platforms.mjs` 只包含两个 macOS 目标，资产名为 `mijia-desktop-v<版本>-<平台>.<ext>`。
- `scripts/package-artifacts.mjs` 只检查 Mach-O、代码签名、DMG 和应用归档。
- 不再生成更新器签名或 `latest.json`；发布保留 `SHA256SUMS` 与 `SHA256.json`。
- 网站下载页、SEO 和发布解析只保留 macOS；`website/app/windows-release.ts` 已改名为 `release.ts`。
- `src-tauri/icons/` 只保留 `icon.icns`、`icon.png` 和 `tray-template.png`；`src/assets/brand/provenance.json` 已重新生成，只列 `icon.icns` 与 `icon.png`。
- `scripts/generate-notices.mjs` 使用当前 Mac 架构过滤 Cargo metadata，遥测输入已移除。
- 许可清单已重新生成：先前删除 237 个不再被引用的 Cargo 许可目录与遥测来源，移除 `keyring` 后又删除 `keyring-3.6.3`、`security-framework-3.7.0`、`security-framework-sys-2.17.0`，共 240 个。
- `docs/PLATFORMS.md`、`APP_UPDATES.md`、`RELEASING.md`、`PERFORMANCE.md` 和 `AGENTS.md` 已改为当前 macOS 行为。

## 阶段 3 可选清理：Windows 条件编译与软件回退（已完成）

四条线并行实施，文件互不重叠。

- **Rust（`src-tauri/`）**：`src-tauri/src` 中 `cfg(windows)`、`cfg(target_os = "windows")`、`cfg(not(windows))` 归零，`windows_sys`/`webview2_com`/`mijia_hardware_broker`/`crate::notifications` 引用清零。删除从未在 macOS 编译的 `camera/lan.rs`、`camera/network_health.rs`、`plugins/system/session.rs` 和整个 `plugins/telemetry/` 目录；删除软件解码宿主 `camera_decode.rs` 及其 6 个 `camera_decode_*` IPC、`playback_options` 插件与 `--camera-force-software` 开关；删除 WinRT/Windows 硬件后端（`plugins/windows.rs` 随之删除），保留 `plugins/contract`、`plugins/sdk`、插件 DTO、`localHttp` 引擎与 `watch_devices` 的 `Ok(Value::Null)` 契约。`Cargo.toml` 移除已无引用的 `keyring`，`Cargo.lock` 随之更新。
  - **保留的用户兼容面**：`autoCheckUpdates` 设置字段、`camera-mini-windows-v1.json`（`windows` 指浮动窗口）、`@peripheral:` 卡片 ID 前缀、插件 secret 服务名、macOS Opus 音频路径、`cloud_assistant` 的 `USER_AGENT`、栈预算测试名中的 `windows` 字样。
  - **仍保留的 Windows 时代字样（均无害）**：`src-tauri/src/camera_mini.rs` 与 `src-tauri/src/detached_monitor.rs` 的**拒绝命令负向测试**里仍列 `camera_decode_open`，用于断言这个已删除的命令永不被放行；它们不是 IPC 注册。
- **前端媒体链路（`src/`）**：删除 `src/software-video.ts`（WebView2 共享缓冲软件解码器，macOS 永不可用）及其测试，`camera_decode_*`/`chrome.webview`/`sharedbufferreceived`/`MIJIA_CAMERA_FORCE_SOFTWARE__` 引用清零。播放失败直接上报系统解码原因（`network`/`decode`/`unsupported`/`format`/`timeout`），不再用软件回退掩盖真实错误，也不再持久化 `preference.software=true` 让镜头永久跳过 MSE。`media-surface.ts` 只保留原生 `<video>`，并为缺少 `requestVideoFrameCallback` 的旧 WebKit 提供 `loadeddata`/`canplay`/`timeupdate` 回退。
- **前端窗口框架（`src/ui/desktop-frame.ts`）**：macOS 原生标题栏成为唯一路径，不再绘制自绘图标、标题和最小化/最大化/关闭按钮，`--desktop-title-height` 固定 32px，标题栏左侧保留 84px 红黄绿按钮让位；相关夹具同步改为原生标题栏断言。
- **网站（`website/`）**：SEO、下载页、指南、FAQ、`llms.txt` 和分享图改为 macOS 12+ 口径；删除 `/widgets/` 与 `/en/widgets/` 指南（sitemap 由 17 条降为 15 条）；补齐英文 0.1.10 更新说明；下载统计标签与 IndexNow 摘要正则同步改为 macOS 安装包。历史版本日志按 AGENTS 要求保留原平台事实。

两个遗留脚本问题已定位并修复，原因都是删除桌面小组件后遗留的夹具假设，不是产品缺陷：

- `scripts/check-monitor-catalog.mjs`：删除 `if(widget)` 夹具分支时，`camera_card_preview_open` / `camera_card_preview_read` 的通用实现被提升到 `if(main)` 之前，抢先拦截了 gallery 作用域的预览请求并强制要求 `did === camera-a`，导致 gallery 双镜头预览一开就抛 "Preview must use the selected main camera"。已把两个分支移回 `if(main)` 内，并在 gallery 用例之前保留主窗口非 gallery 预览的实现。
- `scripts/check-feedback-guide.mjs`：原用 `emit("desktop-widget-open", …)` 在独立桌面小组件窗口打开设备详情；改写成在主窗口合成点击 `.device-card-open` 后，引导层 capture 阶段的点击拦截（`src/ui/feedback-guide.ts:343-345`）把点击吞掉。已改为在独立标签页（`device&window=device-fixture`）打开详情页，符合 `src/main.ts:817` 只有 `label==='main'` 才挂载引导控制器的实际行为。

## 发布归属与标签统一（已完成）

- `website/app/release.ts`：`project` 改为 `KBDZequalsCK/MiJia-Desktop`；标签规则收敛为 `v<版本>`；资产名按 `mijia-desktop-v<版本>-macos-<架构>.<ext>` 匹配，与 `scripts/release-platforms.mjs` 产出的文件名一致。资产名与标签解耦，因此标签改名不会让下载链接失配。
- 同步改到本仓库：应用内「GitHub」与「更新日志」入口（`src-tauri/src/app_runtime.rs`）、发布说明文档链接（`scripts/publish-release.mjs`）、示例快照来源（`scripts/export-showcase.mjs`）、网站 CI 守卫（`.github/workflows/website.yml` 四处）、SEO 作者与 `sameAs`（`website/app/seo.ts`）、页脚开发者署名（`website/app/site-footer.tsx`）、首页开源文案（`website/app/promo.tsx`）、`llms.txt` 仓库与文档链接、品牌图标来源标注（`website/public/brand-icon-provenance.json`）、反馈页与 VPS 同步的旧链接（`website/feedback/public/entry.js`、`website/deploy/vps/sync.py` 及其测试）、IndexNow 测试夹具、README 文档链接、插件开发技能文档的源码链接。
- **保留指向旧仓库的地方属于正确的归属或独立仓库**：README 的「基于…二次开发」与致谢、上游 issues 反馈入口、`docs/PLUGIN_PUBLISHING.md` 与插件目录仓库（`mijia-desktop-plugin-registry`）、MCHOSE HUB 插件仓库、`website/public/licenses/THIRD_PARTY_NOTICES.md` 的示例 UI 上游来源声明、插件测试里的仓库名桩数据。
- **标签统一**：历史 release 用的是 `v0.1.10-macos`，与流水线约定（`v${version}`）、`scripts/version.mjs` 的版本检查、以及 `website/app/notes.ts` 的 `v`+版本 匹配规则都冲突——后者会让网站更新日志页不显示 0.1.10 条目。已改为唯一标签 `v0.1.10`（旧的 `v0.1.10-macos` git tag 已删除，仓库中只剩一个标签），并重新上传构建产物：`mijia-desktop-v0.1.10-macos-x64.dmg`、`.app.tar.gz`、`SHA256SUMS`、`SHA256.json`、`build.json`（随后已两次重新构建并上传正式签名包（含小窗按钮修复与通话编码队列修复）：当前 `build.json` 的 commit 为 `9219437aa1340f7ffc8c37afa1f8b73341add447`（`unsignedLocal: false`）。实测字节数与 SHA256：DMG 29847644 字节 / `f7e5e2bcbe6f7e5c3d0aaad6dcafc08b538d02a3b4d382a0ecd04246ab8fea34`；`.app.tar.gz` 29935591 字节 / `fb12eca60754cab840c08acebbaa45633aa6c1c1f864e73678353a8b25598535`（上传后重新下载回本地与 `SHA256SUMS` 逐一比对一致，且新二进制内已无旧的挂断文案））。`website/app/release.ts` 的标签规则同步收敛为只接受 `v<版本>`，资产名仍按 `mijia-desktop-v<版本>-macos-<架构>.<ext>` 匹配，因此标签改名不会让下载链接失配。
- 标签统一的连带修复：网站更新日志页此前因 `snapshot.published` 只有 `v0.1.10-macos` 而匹配不到 `v0.1.10`，0.1.10 的中英文条目都不显示；现在快照为 `published: ["v0.1.10"]`，两页均正常显示。
- 文案随之更正：README（中英）说明本仓库已发布 GitHub Release、当前 `v0.1.10` 为 Intel（x64）构建；`llms.txt`、SEO 描述与首页开源文案改为"按 Mac 处理器提供安装包"，不再宣称已同时提供两种架构的发布包。
- **GitHub Pages 部署**：网站已改部署到本仓库的 Pages（`https://kbdzequalsck.github.io/MiJia-Desktop/`，已在 GitHub 开启 `build_type=workflow`）。`seo.ts` 的站点根地址按 `NEXT_PUBLIC_SITE_ORIGIN`（默认 `https://kbdzequalsck.github.io`）与 `NEXT_PUBLIC_SITE_BASE_PATH` 拼接；CI 设置 `NEXT_PUBLIC_SITE_BASE_PATH=/MiJia-Desktop`，`upload-pages-artifact` 直接上传完整导出 `website/out`，不再走上游的跳转壳、VPS 同步打包与 IndexNow 推送（`indexnow` job 已移除，`pages-redirects`/`package-vps-site` 脚本与其单元测试仍保留）。问题反馈链接改指本仓库 GitHub Issues（上游反馈服务只接受上游域名来源）。另新增 `website/app/stats-snapshot.ts` 为 `github-stats.json` 显式声明类型，避免空 `downloads` 被推断为 `never[]` 导致 CI 的 `tsc` 失败。

## 当前验证基线

以下均为本工作区实际跑通的结果（真实无头 Chrome，全程离线、真实设备写入 0）：

| 检查 | 结果 |
| --- | --- |
| 前端 `npm test` | 100 个文件，1454 项通过（含 `monitor-tile` 与 `camera-audio` 新增回归测试） |
| 前端 `npm run check` | 零类型错误 |
| Rust `cargo test --locked --lib` | 893 项通过，13 项按条件忽略 |
| Rust `cargo check --locked --all-targets` | 通过 |
| 卡片动画 `check-card-motion.mjs` | 106 项 |
| 完整生命周期 `check-lifecycle-browser.mjs` | 171 项 |
| 监控目录 `check-monitor-catalog.mjs` | 218 项 |
| 摄像机小窗 `check-camera-mini.mjs` | 26 项（内嵌真实 H.264 样本，驱动真实 `mpegts.js` + MSE 解码） |
| 设置 `check-settings-style.mjs` | 101 项 |
| 生产 UI `check-production-ui.mjs` | 66 项 |
| 插件 `check-plugins-ui.mjs` | 273 项 |
| 插件更新 `check-plugin-updates-ui.mjs` | 81 项 |
| 触摸 `check-touch.mjs` | 300 项 |
| 卡片模板/样式/尺寸/交互/说明 | 84 / 28 / 26 / 43 / 25 项 |
| 独立脚本 `check-feedback-guide.mjs` | 通过 |
| 网站 `check`、`build`、`demo:check`、`indexnow:test`（6 项）、`demo:cards:check` | 通过；sitemap 15 条，`/widgets/` 不再导出 |
| 源码、能力矩阵、分发文件、生产边界、版本检查 | 通过；设备绑定未变化 |
| 调试 `.app` | 构建期曾通过 `codesign --verify --deep --strict`（ad-hoc 签名，最低系统版本 12.0）；现已随 debug 缓存清理删除 |
| 正式 `.app` | `codesign --verify --deep --strict` 通过，签名身份 `Mijia Desktop Local Signing` |

`check-production-boundary.mjs` 已增加 `existsSync` 判断，以便正确处理 Git 索引中已删除的路径。

## 小窗截图/录像按钮偶发卡死的真实缺陷修复（已修复并验证）

在排查完整 macOS CI `check-camera-mini.mjs` 不稳定失败时定位并修复了一个真实产品缺陷（`src/ui/monitor-tile.ts`）：

- **根因**：小窗（mini）中 `Tile.update()` 只在 `play()` 时调用一次，按钮可用性依赖 `updateButtons()`。`paintPrimaryFrame()` 原先只在 `!ready || changed`（首次出帧或分辨率变化）时才调用 `updateButtons()`。切换镜头或切换画质时解码器重建、`hasMediaFrame` 短暂为假，若 `updateButtons()` 恰好在此期间执行（例如截图 `perform()` 的 `finally`），`截图`/`录像` 按钮被禁用；随后同分辨率画面恢复时 `updateButtons()` 不再触发，两个按钮永久卡死在禁用态（此时视频实际 `readyState=4` 正常播放）。
- **修复**：`Tile` 记录上次 `updateButtons()` 时的媒体可用性指纹 `frameButtonsKey()`（`playing`、主视频 `hasMediaFrame`、`hasDecodedVideo`、副视频 `hasMediaFrame`）；`onFrame` 对任意镜头帧都在指纹变化时调用 `updateButtons()`，不变时不产生额外 DOM 写入。按钮状态与画面实际可用性保持一致（AGENTS 的同一帧状态一致性要求）。
- **测试**：
  - 新增 `src/ui/monitor-tile.test.ts` 两项单元测试（已验证旧代码红、新代码绿）。
  - `scripts/check-camera-mini.mjs`：双击改为无内部 sleep 的 `quickTap` 并 `until` 等待全屏（原 `tap()` 每次自带 `delay(35)`，CI 负载高时两次抬起间隔超 `DOUBLE_TAP_MS=300` 变成两次单击）；截图/录像点击改为 `pressUntil`——只在 mock 传输层记录证明命令**从未提交**且按钮可用时补点，绝不重放已提交命令，也不多点一次关闭录像；失败日志附带 `toolClicks` 与 `disabledHistory` 便于定位。
  - 验证结果：CI 同组 `check-camera-mini.mjs`（26 项）+ `check-lifecycle-browser.mjs`（171 项）一起通过；`check-camera-mini.mjs` 连续 10 次全过；`npm test`（1453 项）、`tsc`、`source:check`、`distribution-files.test.mjs`、`git diff --check` 均通过。
  - CI 后续又暴露 `check-lifecycle-browser.mjs` 首条对讲上行用例（`Y2 lan encodes synthetic opus...`）在 CI 冷启动音频栈下偶发失败（`macos-15-intel` 无头 Chrome 新 profile 首次拉起音频图/Opus 编码超过原 2.5 秒上限）：`scripts/resource-lifecycle-fixture.ts` 保持全部断言不变，把条件等待上限放宽到 15 秒（满足条件或出现 `wrongSize`/停止通话立即提前退出，健康运行零额外耗时），并在失败 Error 中附带 `packets`/`wrongSize`/`talking`/采集与播放 `AudioContext` 状态诊断。本地连续 3 轮 171/171 通过。

## 复跑指引

只重跑受本次改动影响的检查，不要整套重复。

```bash
# 网站（改动涉及 website/app、website/scripts、website/public、website/data）
rm -rf website/out
npm run --prefix website check
npm run --prefix website build
npm run --prefix website demo:check
npm run --prefix website indexnow:test
npm run --prefix website demo:cards:check

# 静态与边界
npm run source:check
npm run capabilities:check
node --test scripts/distribution-files.test.mjs
node scripts/check-production-boundary.mjs --dist
npm run version:check
git diff --check
```

改动 `src-tauri/` 时再跑：

```bash
PATH="$HOME/.cargo/bin:$PATH" cargo test --manifest-path src-tauri/Cargo.toml --locked --lib
PATH="$HOME/.cargo/bin:$PATH" npm run mcp:docs:check
```

改动 `src/` 时再跑 `npm test`；改动浏览器场景时只重跑对应脚本。

打包（注意 `cargo` 不在默认 PATH，必须带上）：

```bash
PATH="$HOME/.cargo/bin:$PATH" npm run tauri -- build --debug --bundles app   # 只产 .app
PATH="$HOME/.cargo/bin:$PATH" bash scripts/build-macos.sh                    # 正式签名构建，约 16 分钟
```

## 仍需后续处理的遗留项

- **arm64 发布资产缺失**：代码与流水线都支持 `macos-arm64`，但 GitHub release 目前只有 x64。发布 arm64 后跑一次 `npm run stats:sync`（或等网站 CI 每日刷新）即可出现在下载页。
- `website/feedback/feedback-vocabulary.json` 仍保留 `videoRuntime`/`videoRender` 等旧诊断枚举：它是 Rust 与 Python 共用的封闭词表，服务端需继续接受旧客户端上报，故不随前端类型收窄而删除。
- 历史版本日志（`website/app/notes.ts` 的 0.1.0–0.1.9、`CHANGELOG.md`）按 AGENTS 要求保留原平台事实，不改写为 macOS-only。
- Rust 仍有既有的未使用导入/测试名警告（`cargo test` 输出 11 条），未在平台精简任务中顺带修复。
- `cfg(windows)` 之外的跨平台共享分支（如 `plugins/contract` 的 Windows 相关枚举）保留，因插件契约需兼容既有插件。

## 本机磁盘清理与缓存注意事项（2026-12-28）

- 已清理约 35 GB（32.9 GiB）本机空间：`src-tauri/target/debug`（约 30 GB）、`src-tauri/target/x86_64-apple-darwin/debug`（约 0.8 GB）、`website/.next` 与 `website/out`、`.cache` 下历史浏览器回归日志，以及系统临时目录 `$TMPDIR` 中残留的 49 个 `mijia-offline-browser-*` Chrome profile（2.3 GB）和 `mijia-desktop-options-*` 测试临时目录（69 MB）。
- **保留** `src-tauri/target/release`（约 558 MB）：Cargo 在 `--target x86_64-apple-darwin` 时仍把宿主 proc-macro（如 `serde_derive` 的 `.dylib`）放在这里。曾因编译中途删除它导致后续 bin 编译报 `E0463: can't find crate for serde_derive`（当时 lib 已把 dylib 映射进内存所以编完，后续新起的 bin 进程找不到磁盘文件）。**绝不要在 `cargo`/`tauri build` 运行期间清理任何 `target/` 子目录。**
- 保留正式 release 目标缓存 `src-tauri/target/x86_64-apple-darwin/release`（约 1.9 GB），其中 `bundle/macos/米家Desktop.app` 是 `/Applications/米家Desktop.app` Finder 别名指向的最新本地证书签名包（`Authority=Mijia Desktop Local Signing`，`codesign --verify --deep --strict` 与生产边界检查均通过，构建 commit 为 `9219437`）。构建过程只原地更新该 `.app`，未拷贝或修改 `/Applications` 别名，未启动或替换运行进程。

## 通话编码器队列偶发挂断的真实缺陷修复（已修复）

CI `Build` 的 `check-lifecycle-browser.mjs` 多次在首条对讲用例（`Y2 lan encodes synthetic opus...`）失败。在临时分支 `debug/talk-uplink-ci` 上用 24 组真实 `macos-15-intel` 样本诊断拿到确切消息（临时分支只用于诊断、从未合入 `main`，诊断完成后已删除）：

- **根因**：CI Chrome 为 159（本机 Chrome 158 不复现）。`src/camera-audio.ts` 旧逻辑在 `AudioEncoder.encodeQueueSize` 瞬时超过 8 帧（约 160ms）时直接 `fail('本机音频编码未及时完成，通话已结束。')` 挂断通话。Chrome 159 的 Opus 编码器启动初期后台消费延迟会瞬时越过 8 帧，导致第一批 5 个上行包尚未产出（`packets:0`、`trackEndedEvent:false`）通话就被 `stopMicrophone()` 关闭。这对真实 Intel Mac 用户的通话开局同样是隐患。
- **修复**：瞬时排队突发不再挂断通话；超过既有 `MICROPHONE_QUEUE_LIMIT`（50 帧）时丢弃超出的实时输入帧以限制延迟累积，并同步推进 `samples` 计数保证时间戳单调递增，编码器排空后自动恢复编码。真正的编码器 `error` 回调仍正常结束通话。
- **测试**：`src/camera-audio.test.ts` 新增 1 项单测覆盖突发/过载丢帧/恢复；`resource-lifecycle-fixture.ts` 失败详情记录 stage 消息序列与 `ended` 事件来源；`check-lifecycle-browser.mjs` 的 `open()` 对零 `startupErrors` 且零 IPC 的干净 Vite 重载最多重试导航 3 次（单次 `until` 上限放宽到 30s），真实断言失败仍立即抛出。
- `scripts/check-browser.mjs` 已修复临时 Chrome profile 泄漏（此前每次运行残留一个目录到 `$TMPDIR`）：`finally` 中关闭浏览器连接、等待 Vite/Chrome 退出（3 秒兜底 SIGKILL）后删除 `profile`。实测连跑后 `$TMPDIR` 中 `mijia-offline-browser-*` 残留数为 0，测试 26/26 通过。

## 工作区注意事项

- 用户当前运行的 App 是构建产物的替身（`/Applications/米家Desktop.app` 指向 `src-tauri/target/x86_64-apple-darwin/release/bundle/macos/米家Desktop.app`）：不要挂载或安装 DMG，不要往 `/Applications` 拷贝，也不要启动或替换正在运行的 App；打包复核只做静态 `.app` 检查与 `codesign --verify`。
- 本机 `/etc/hosts` 被 Steam++ 写入，把 `github.com` 等指向 `127.0.0.1`（Steam++ 在 443 监听转发）。`gh api` / `gh run` 经 Steam++ 可用，但 `git push` 走 `github.com` 会超时。**不要修改 `/etc/hosts`，不要结束 Steam++ 进程**。已验证的推送方法：用 `nslookup github.com 223.5.5.5` 取真实 IP，在本机临时起一个只转发 CONNECT 到该真实 IP:443 的 HTTP 代理，执行 `git -c http.proxy=http://127.0.0.1:<port> push origin main`（只推 `origin`，绝不推 `upstream`），完成后关闭临时代理。
- `dist/`、`.cache/`、`.tools/`、网站构建输出和 Rust 编译缓存可以重新生成；不要把它们当作源码证据提交。
