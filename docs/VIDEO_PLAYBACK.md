# 视频播放与兼容解码（macOS 分支）

本仓库是面向 macOS 的上游二次开发分支，播放链路以 WebKit 的系统播放能力为准，与上游 Windows 版的 FFmpeg 兼容解码方案不同。本文描述当前分支的实时播放、声音与对讲实现；更完整的协议与机型核对可参阅[摄像机兼容性核对](CAMERA_COMPATIBILITY_AUDIT.md)。

## 连接路径

CS2 摄像机仍需通过米家云端授权。详情页、预览卡片和监控墙优先使用局域网直连；本地发现最多等约 1.2 秒，局域网认证最多等约 3 秒。跨网段、网卡无法确定或直连失败时自动改用中继或点对点路径。云端提供对等连接标识时，客户端会在认证前比对设备响应，防止相同内网地址连错设备。

协议 1（TUTK）机型会按云端协商结果尝试区域目录、接入节点、UDP 点对点或中继；诊断中的 `directory`、`rendezvous`、`punch` 分别对应这些阶段。符合条件的自有 `mijia.camera.v3`、`chuangmi.camera.ipc009` 等机型在原生连接不可用且设备清醒、隐私与权限条件满足时，可回退为只读云直播。已取消的会话不会再尝试连接；一个会话只在认证成功的路径上启动一次视频。

## 实时播放链路

Rust 端 `src-tauri/src/camera.rs` 的工作线程拉取并解密摄像机媒体包，经 `camera/ts.rs` 重新封装为 MPEG-TS，再通过有界事件队列（`camera/queue.rs`）和 IPC 推送给前端。前端 `src/native-video.ts` 使用 mpegts.js，通过自定义 IPC Loader 把数据喂给 `<video>` 的 MediaSource，优先走系统解码。

`src/software-video.ts` 与 `src-tauri/src/camera_decode.rs` 组成的兼容解码器依赖 WebView2 的共享缓冲桥接，只在 Windows 生效；macOS 的 WebKit 不提供该桥接，系统解码失败时按播放错误处理，不会切换到软件解码。因此部分 H.265 或非常规摄像机流在 macOS 上可能无法播放。

为保持直播画面连续，链路包含以下约束：

- 直播 `MediaSource.duration` 保持为 `Infinity`（不可用时回退 `1e9`），避免播到已缓冲末端时触发 `ended`。
- `leaveEnded()` 在元素进入 `ended` 后跳到最新缓冲帧，防止 `play()` 从头重播历史画面。
- WebKit 在音频会话切换（开启声音或对讲）时可能自行暂停直播元素，`native-video.ts` 监听 `pause` 并以 250ms 间隔、最多 20 次恢复请求中的播放状态。
- `LiveGop` 只缓存最近一个关键帧起始、不超过 4MB 的直播数据；积压或缺失关键帧时从下一关键帧恢复。
- 首次接入音轨会让 MSE 时间轴重新锚定。`camera-page.ts` 用最长边不超过 1280 的静帧（`liveShot` / `holdFrame`）遮盖重锚瞬间并跳到缓冲末端，避免倒放或黑屏；静帧只覆盖短暂过渡，下一帧呈现后即释放。

## 声音与对讲

`src/camera-audio.ts` 的 `CameraAudio` 负责监听播放与麦克风采集。macOS 的 WebKit 不提供 WebCodecs 音频编解码，因此：

- **监听**：Rust 端 `camera/media_control.rs` 在 macOS 上把摄像机的 Opus 音轨解码为 48kHz PCM 再发给前端播放；PCMA/PCMU/RAW PCM 仍由页面解码。
- **对讲**：页面把麦克风音频重采样并低通滤波为 16kHz 单声道 PCM（`PCM1` 包），Rust 端编码为 Opus 后通过 0x104 发送。控制序列为 0x106 `speakerStart` → 等待 0x107 确认 → 0x108 `speakerStop`。
- **开关联动**：点击通话时先启动麦克风，同时自动开启摄像机声音；通话进行中保持扬声器开启，声音按钮不可关闭。打开声音或通话都会进入等待确认状态，取消、失败或会话关闭时统一清理麦克风、音频上下文和状态标记。

摄像机开启对讲时会重发参数集，并可能暂停视频轨。后端 `observe_change` 只标记等待下一个关键帧，保留正在运行的解码器并调用 `mux.restart()` 保持传输时钟前进；前端在通话结束后 900ms 重连以取回实时画面。通话状态的显示与清理规则见 [摄像头通话状态提示](CAMERA_TALKING_STATUS.md)。

## 回放与诊断

存储卡回看、看家助手和云录像沿用上游的会话与事件模型；倍速切换使用 0x10f 指令，倍速播放时静音并禁用声音按钮。回看与直播共用播放状态、资源释放和错误处理。

播放异常可打开页面内的**脱敏诊断**并复制 JSON，其中 `media.decoder`、`media.decode_stage` 用于区分系统播放与等待关键帧超时，`transport.route`、`transport.lan_status` 和云读取阶段码用于定位协商、局域网、中继或云直播阶段的失败。诊断不含令牌、签名、地址或视频内容。

## 平台边界

- 不提供 Windows 的 FFmpeg 兼容解码组件，也没有 `mijia-media-probe` 等 Windows 专用离线探针命令。
- macOS 构建与签名步骤见 [发布维护](RELEASING.md) 与 README。
- 模拟传输与离线样本通过，不等于各型号摄像机的真实音视频行为已经验收。
