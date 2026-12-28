import type {Glyph} from './site-icon';
import type {SiteLocale} from './site-header';

type Copy = [title: string, description: string];
type Section = [zh: Copy, en: Copy];
type Topic = {icon: Glyph; heading: Section; sections: Section[]};

const topics = {
  guide: {
    icon: 'home',
    heading: [
      ['米家桌面版使用指南', '从安装到扫码登录，找到家庭和房间里的设备，再把常用操作放到手边。'],
      ['Getting started with Mijia Desktop', 'Choose a build, sign in with Xiaomi Home and find your devices by home and room.'],
    ],
    sections: [
      [['选择 Mac 安装包', '需要 macOS 12 或更高版本。点按屏幕左上角 Apple 菜单中的「关于本机」，查看「芯片」（macOS 12 显示为「处理器」）：Apple 芯片选择 arm64 安装包，Intel 选择 x64 安装包。推荐使用 DMG，打开后将应用拖入「应用程序」；也可使用 .app.tar.gz 应用归档，完整解压后将应用移到「应用程序」。'],
       ['Choose your Mac build', 'Requires macOS 12 or later. Open the Apple menu at the top left and choose About This Mac, then check Chip (or Processor on macOS 12): choose the arm64 package for Apple silicon or the x64 package for Intel. We recommend the DMG: open it and drag the app into Applications. Alternatively, extract the .app.tar.gz archive and move the app into Applications.']],
      [['用手机扫码', '在电脑上点击「获取登录二维码」。打开手机米家 App，使用扫码功能扫描二维码，在手机上确认登录。二维码过期时，重新获取后再扫一次。'],
       ['Sign in by QR code', 'Select 获取登录二维码 (Get QR code) on the computer. Scan it with the Xiaomi Home mobile app and approve the sign-in on your phone. Request a fresh code if it expires.']],
      [['找到家庭和房间', '点击左上角的家庭名称切换家庭。在「全屋」查找设备，也可以按房间浏览。找不到设备时，先核对手机端的账号、家庭和共享权限。'],
       ['Find your home and room', 'Select the home name at the top left to switch homes. Browse 全屋 (All Home) or choose a room. If a device is missing, check the account, home and sharing permissions on your phone.']],
      [['整理设备卡片', '点击设备名称区域打开详情，右上角的快捷按钮可直接操作。右键点击卡片（触屏可长按）在菜单中选择小、中、大尺寸。支持大卡片的设备可直接调节亮度、温度或窗帘位置。'],
       ['Arrange your cards', 'Select the name on a card to see details. The corner shortcut controls the device directly. Right-click a card (or long-press on a touchscreen) to choose small, medium, or large size in its menu. Supported large cards offer brightness, temperature or curtain controls.']],
      [['手动更新应用', 'macOS 版通过手动替换应用更新，不提供应用内下载或安装。退出当前应用，打开新版 DMG 将应用拖入「应用程序」，或解压 .app.tar.gz 后替换「应用程序」中的旧版本，再重新打开。账号、家庭选择、设备偏好和卡片布局会保留。'],
       ['Update by replacing the app', 'Mijia Desktop on macOS updates by manual replacement rather than in-app download. Quit the app, open the new DMG and drag it into Applications (or extract the .app.tar.gz and replace the old copy in Applications), then relaunch. Your account, home selection, device preferences and card layouts are kept.']],
      [['macOS 12 及以上', '需要 macOS 12 或更高版本。应用使用本地签名，未经 Apple 公证。请核对来源与 SHA-256 校验值；首次启动若被拦截，请右键点击应用选择「打开」（Open），或前往「系统设置 → 隐私与安全性」（System Settings → Privacy & Security）选择「仍要打开」（Open Anyway）。'],
       ['macOS 12 and later', 'Requires macOS 12 or later. The app is locally signed and not notarized by Apple. Verify the source and SHA-256 checksum. On first launch, right-click the app and choose Open (「打开」), or go to System Settings → Privacy & Security (系统设置 → 隐私与安全性) and select Open Anyway (「仍要打开」).']],
    ],
  },
  download: {
    icon: 'download',
    heading: [
      ['按 Mac 处理器选择米家桌面版', '为 macOS 12 及以上的 Apple Silicon（arm64）或 Intel（x64）Mac 选择 DMG 磁盘映像或 .app.tar.gz 应用归档。安装前可以在 GitHub 正式版页面下载 SHA256SUMS，核对文件校验值。'],
      ['Choose a package for your Mac processor', 'Pick a DMG disk image or .app.tar.gz app archive for Apple silicon (arm64) or Intel (x64) on macOS 12 or later. Compare its checksum with SHA256SUMS on the GitHub release page before installing.'],
    ],
    sections: [],
  },
  camera: {
    icon: 'grid',
    heading: [
      ['在电脑上查看米家摄像头', '设置多路监控、打开独立小窗，了解录像保存位置和不同型号的播放限制。'],
      ['Watch Xiaomi Home cameras on your computer', 'Set up a camera wall, open a floating player and find recordings saved on your computer.'],
    ],
    sections: [
      [['设置多路监控', '进入「设置 → 监控设置」，选择监控范围和摄像机。可以只看当前家庭，也可以组合多个家庭的画面。进入监控后，将鼠标移到画面上可显示该路的工具栏。'],
       ['Build a camera wall', 'Open 设置 → 监控设置 (Settings → Monitoring). Choose cameras from the current home or across homes. Move the pointer over a feed to reveal its toolbar.']],
      [['只看一路画面', '在摄像机卡片右上角选择「小窗模式」，可将画面置顶，最多同时打开四个小窗。单路全屏时，支持手动云台的机型可以用方向键逐步转动。'],
       ['Keep one feed in view', 'Use 小窗模式 (Mini player) on the camera card to pin a feed above other windows. You can open up to four. In single-camera full screen, use the arrow keys to move a supported pan-and-tilt camera one step at a time.']],
      [['保存截图和录像', '在画面工具栏选择截图或录像。文件默认保存在系统的「视频／米家Desktop」目录，也可以在设置中更改位置。连续录像会自动分段，磁盘满时不会覆盖旧文件。'],
       ['Save snapshots and recordings', 'Use the snapshot and recording buttons on the feed toolbar. Files go to Videos/米家Desktop by default. Change the folder in Settings. Continuous recording saves segments and does not overwrite older files when storage fills up.']],
      [['排查播放失败', '确认手机端已授权查看且摄像机没有休眠。部分旧机型的远程中继仍受限，可先在同一路由器下测试。实时画面使用 WebKit 系统解码，部分 H.265 或非常规摄像机流可能无法播放。'],
       ['Troubleshoot playback', 'Check viewing permissions and sleep mode on the phone. Remote relay support varies on older models. Try the same router first. Live video uses WebKit system decoding, so some H.265 or nonstandard camera streams may not play.']],
    ],
  },
  mcp: {
    icon: 'code',
    heading: [
      ['米家 MCP 接入指南', '让支持 Model Context Protocol 的 AI 助手查询米家设备、控制家电和启动场景。'],
      ['Connect an AI assistant with MCP', 'Use Model Context Protocol to query Xiaomi Home sensors, control appliances and run scenes from a compatible AI assistant.'],
    ],
    sections: [
      [['选择家庭', '使用米家 App 扫码登录后，在「设置 → MCP」查看助手连接状态并开启服务。当前和新发现的家庭默认勾选，可取消不需要的家庭。全部取消后，客户端不会提交助手操作。'],
       ['Select homes', 'After QR sign-in, open 设置 → MCP (Settings → MCP), check the assistant connection and enable the service. Current and newly discovered homes are selected by default. Clear all selections to stop assistant submissions.']],
      [['配置本机连接', '在支持 Streamable HTTP 的助手中添加本机服务地址，将设置中提供的访问密钥作为 Bearer 凭据填写到 Authorization 请求头。请勿将密钥放在提示词、截图或公开配置里。'],
       ['Configure a local connection', 'Add the local server address to a client that supports Streamable HTTP. Set the Authorization header with the Bearer key from Settings. Keep the key out of chat prompts, screenshots and public configuration files.']],
      [['先试一次查询', '可以先问「客厅的温度是多少？」。设备匹配和操作由米家云端处理，目前支持已验证的中国区服务组合。客户端会传递所选家庭，云端是否严格隔离仍取决于服务端。'],
       ['Try a read first', 'Ask “What is the living room temperature?” Xiaomi Home handles matching and execution in the cloud. Support currently covers verified mainland China service combinations. Desktop passes selected homes to the service. Enforcement depends on the cloud.']],
    ],
  },
  faq: {
    icon: 'cloud',
    heading: [
      ['米家桌面版常见问题', '排查扫码登录、家庭设备缺失、摄像头播放和软件更新问题。'],
      ['Frequently asked questions', 'Troubleshoot sign-in, missing devices, camera playback and updates in Mijia Desktop.'],
    ],
    sections: [
      [['扫码后没有进入首页怎么办？', '先查看弹出的错误提示。若登录服务连接失败，点击首页左上角账号头像选择「设置」（或从菜单栏图标菜单选择「设置」），进入「网络」，检查系统代理或自定义 HTTP、HTTPS 代理的地址和端口，然后重新获取二维码。'],
       ['Why am I still on the sign-in page?', 'Check the error message. For a connection failure, click the account avatar at the top left of Home and choose 设置 (Settings) (or choose 设置 from the menu bar icon menu), then open 网络 (Network). Check the system proxy or custom HTTP or HTTPS proxy address and port, then request a new QR code.']],
      [['手机里有设备，电脑上为什么找不到？', '核对登录账号、当前家庭和共享权限，再查看「全屋」。同一品类的设备可能使用不同协议，具体读数和控制会随型号及固件变化。'],
       ['Why is a device missing?', 'Check the account, active home and sharing permissions, then look in All Home. Models in the same family can use different protocols, so readings and controls may vary by firmware.']],
      [['更新后版本号没有变化怎么办？', '先在「设置 → 关于」确认版本号。macOS 版需手动替换应用更新：退出正在运行的旧客户端，从下载页下载与 Mac 处理器匹配的 Apple Silicon 或 Intel 安装包，打开 DMG 将应用拖入「应用程序」（或解压 .app.tar.gz 后将应用移到「应用程序」），替换旧版本后再重新打开。'],
       ['Why does the old version still open?', 'Check 设置 → 关于 (Settings → About). On macOS, updates are installed by manual replacement: quit the old client, download the Apple silicon or Intel package matching your Mac processor from the download page, drag the app from the DMG into Applications (or extract the .app.tar.gz and move the app into Applications) to replace the old copy, then reopen it.']],
      [['如何反馈设备问题？', '在「设置 → 关于 → 问题反馈」中选择设备，说明发生问题的操作和现象。提交前检查截图，遮挡个人信息。可用反馈编号在官网查询已公开的处理进展。'],
       ['How do I report a problem?', 'Open 设置 → 关于 → 问题反馈 (Settings → About → Feedback), select a device and describe the steps and what happened. Redact personal details in screenshots. Use your report number to look up published updates on the website.']],
    ],
  },
  changelog: {
    icon: 'folder',
    heading: [
      ['米家桌面版更新日志', '查看正式版的新增功能、设备兼容性改进与修复。点击版本号可查看该版发布文件。'],
      ['Mijia Desktop release notes', 'Browse features, compatibility changes and fixes. Select a version number for its release files.'],
    ],
    sections: [],
  },
} satisfies Record<string, Topic>;

export type Slug = keyof typeof topics;
export const slugs = Object.keys(topics) as Slug[];
export function topic(slug: Slug, locale: SiteLocale) {
  const entry: Topic = topics[slug];
  const i = locale === 'en' ? 1 : 0;
  const [title, description] = entry.heading[i];
  return {title, description, icon: entry.icon, sections: entry.sections.map(pair => pair[i])};
}
