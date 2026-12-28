import type { Metadata } from 'next';
import githubStats from './stats-snapshot';
import { latestReleasePage, repository } from './release';

export const siteOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://kbdzequalsck.github.io';
const basePath = process.env.NEXT_PUBLIC_SITE_BASE_PATH || '';
export const homepage = `${siteOrigin}${basePath}/`;
export const englishPage = homepage + 'en/';
export const demoPage = homepage + 'demo/';
export const baiduSiteVerification = 'codeva-guo2VT4FLW';

const licenseUrl = `${repository}/blob/main/LICENSE`;
const authorUrl = 'https://github.com/KBDZequalsCK';
const softwareVersion = githubStats.latestRelease?.tag.replace(/^v/, '');
const directDownloadUrl = githubStats.latestRelease?.downloads.find(
  (file) => file.platform === 'macos-arm64' && file.label === 'dmg',
)?.url ?? latestReleasePage;

const languageAlternates = {
  'zh-CN': homepage,
  en: englishPage,
  'x-default': homepage,
};

const zhName = '米家 Desktop';
const zhTitle = '米家桌面版 - 米家电脑版开源客户端 · Mijia Desktop';
const zhDescription =
  '下载米家桌面版（Mijia Desktop），在 macOS 上按房间管理米家设备、查看多路摄像头监控、用 MCP 连接 AI 助手。按 Mac 处理器提供 DMG 磁盘映像与应用归档，并提供在线演示。第三方开源项目。';
const zhImage = {
  url: homepage + 'social-preview.png',
  width: 1200,
  height: 630,
  alt: '米家 Desktop（Mijia Desktop）在 macOS 上提供设备管理、多路监控和智能家居 MCP',
};

export const zhMetadata: Metadata = {
  title: zhTitle,
  description: zhDescription,
  keywords: [
    '米家桌面版',
    '米家电脑版',
    '米家客户端',
    '米家 macOS',
    '米家电脑控制',
    '米家摄像头电脑版',
    '米家多路监控',
    '米家 Mac 客户端',
    '米家 MCP',
    'mijia-desktop',
    'Mijia Desktop',
    'Xiaomi Home Desktop',
  ],
  metadataBase: new URL(homepage),
  alternates: {
    canonical: homepage,
    languages: languageAlternates,
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: {
      ...(process.env.BING_SITE_VERIFICATION ? {'msvalidate.01': process.env.BING_SITE_VERIFICATION} : {}),
      'baidu-site-verification': baiduSiteVerification,
    },
  },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    alternateLocale: ['en_US'],
    siteName: zhName,
    url: homepage,
    title: zhTitle,
    description: zhDescription,
    images: [{ ...zhImage, type: 'image/png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: zhTitle,
    description: zhDescription,
    images: [zhImage],
  },
};

const enName = 'Mijia Desktop';
const enTitle = 'Mijia Desktop — Open-Source Xiaomi Home Client for macOS';
const enDescription =
  'Download the independent Xiaomi Home client for macOS 12 and later. Manage rooms, monitor cameras and connect AI assistants via MCP. DMG disk images and app archives are published per Mac processor.';
const enImage = {
  url: homepage + 'social-preview.png',
  width: 1200,
  height: 630,
  alt: 'Mijia Desktop for macOS: smart home device control, multi-camera monitoring, and MCP',
};

export const enMetadata: Metadata = {
  title: enTitle,
  description: enDescription,
  keywords: [
    'Mijia Desktop',
    'mijia-desktop',
    'Xiaomi Home Desktop',
    'Mi Home macOS',
    'Xiaomi Home Mac Client',
    'Mi Home Desktop Client',
    'Xiaomi Camera Viewer Mac',
    'Xiaomi Home MCP',
  ],
  metadataBase: new URL(homepage),
  alternates: {
    canonical: englishPage,
    languages: languageAlternates,
  },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    alternateLocale: ['zh_CN'],
    siteName: enName,
    url: englishPage,
    title: enTitle,
    description: enDescription,
    images: [{ ...enImage, type: 'image/png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: enTitle,
    description: enDescription,
    images: [enImage],
  },
};

const applicationId = homepage + '#software';
const authorId = homepage + '#author';

export function buildStructuredData(locale: 'zh-CN' | 'en') {
  const isEn = locale === 'en';
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': homepage + '#website',
        name: isEn ? enName : zhName,
        alternateName: ['Mijia Desktop', '米家桌面版', '米家电脑版', 'Xiaomi Home Desktop'],
        url: isEn ? englishPage : homepage,
        inLanguage: locale,
        about: { '@id': applicationId },
        publisher: { '@id': authorId },
      },
      {
        '@type': 'Person',
        '@id': authorId,
        name: 'KBDZequalsCK',
        url: authorUrl,
      },
      {
        '@type': 'SoftwareApplication',
        '@id': applicationId,
        name: isEn ? enName : zhName,
        alternateName: [
          'Mijia Desktop',
          'mijia-desktop',
          '米家桌面版',
          '米家电脑版',
          '米家 Mac 客户端',
          'Xiaomi Home Desktop',
          'Mi Home macOS',
          'Xiaomi Home Mac Client',
        ],
        description: isEn ? enDescription : zhDescription,
        url: isEn ? englishPage : homepage,
        sameAs: repository,
        image: homepage + 'social-preview.png',
        screenshot: homepage + 'social-preview.png',
        author: { '@id': authorId },
        applicationCategory: 'UtilitiesApplication',
        applicationSubCategory: isEn ? 'Smart Home Desktop Client' : '智能家居桌面客户端',
        operatingSystem: ['macOS 12+'],
        processorRequirements: 'Apple silicon (arm64) / Intel (x64)',
        softwareRequirements: isEn ? 'macOS 12 or later' : 'macOS 12 或更高版本',
        softwareVersion,
        inLanguage: ['zh-CN', 'en'],
        installUrl: (isEn ? englishPage : homepage) + 'download/',
        downloadUrl: directDownloadUrl,
        releaseNotes: (isEn ? englishPage : homepage) + 'changelog/',
        featureList: isEn
          ? [
              'Room-based Xiaomi Home (Mi Home) smart device control on macOS',
              'Customizable in-app room card sizes with direct large-card controls',
              'Multi-camera monitoring wall with local snapshots and recording',
              'Built-in Model Context Protocol (MCP) server for AI assistants',
              'DMG disk image and .app.tar.gz archive per Mac processor',
            ]
          : [
              'macOS 按房间控制米家智能设备',
              '可切换小、中、大尺寸的首页设备卡片与大卡片快捷控制',
              '米家摄像头多路监控同屏查看、截图与录像',
              '内置智能家居 Model Context Protocol (MCP) 服务接入 AI 助手',
              '按 Mac 处理器提供 DMG 磁盘映像和 .app.tar.gz 应用归档',
            ],
        isAccessibleForFree: true,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: isEn ? 'USD' : 'CNY',
          url: latestReleasePage,
        },
        license: licenseUrl,
      },
    ],
  };
}
