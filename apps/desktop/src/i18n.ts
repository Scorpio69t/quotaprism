/**
 * Locale + copy dictionary.
 *
 * `localeFor` is the single language → BCP-47 mapping: it feeds
 * Intl.DateTimeFormat (App date lines) and document.documentElement.lang.
 * `t`/`pick` select from zh/en copy — every user-visible string lives in the
 * dictionary below or in the per-slice copy tables keyed by Pair.
 */

export type Language = "en" | "zh";
export type Pair = { zh: string; en: string };

export function localeFor(language: Language): string {
  return language === "zh" ? "zh-CN" : "en-US";
}

export function t(language: Language, zh: string, en: string): string {
  return language === "zh" ? zh : en;
}

export function pick(pair: Pair, language: Language): string {
  return language === "zh" ? pair.zh : pair.en;
}

/** Slice S5 copy: state layer, banners, tray panel v3, settings. */
export const copy = {
  // five-state layer
  loading: { zh: "正在加载账户…", en: "Loading accounts…" },
  emptyHeroTitle: { zh: "还没有可显示的账户", en: "No accounts yet" },
  emptyHeroBody: {
    zh: "连接一个只读的真实账户，或加载离线 Demo 数据来体验额度总览。",
    en: "Connect a read-only provider account, or load offline demo data to explore the overview.",
  },
  addAccount: { zh: "连接账户", en: "Add account" },
  loadDemo: { zh: "加载 Demo 数据", en: "Load demo data" },
  // banners (RefreshStatus.error.code classified in Banner.tsx)
  stalePrefix: {
    zh: "正在显示上次成功的数据。",
    en: "Showing the last successful data.",
  },
  previousPrefix: { zh: "正在显示之前的数据。", en: "Showing previous data. " },
  couldNotUpdate: { zh: "无法更新账户：", en: "Could not update accounts: " },
  reconnect: { zh: "重新连接", en: "Reconnect" },
  retryRefresh: { zh: "重试刷新", en: "Retry refresh" },
  tryAgain: { zh: "重试", en: "Try again" },
  stale: { zh: "过期", en: "Stale" },
  // tray panel v3
  trayPanel: { zh: "托盘快捷面板", en: "Tray quick panel" },
  trayNotes: {
    zh: "贴近系统托盘的轻量窗口：一眼查看剩余与预警，展开账户详情，或跳转到完整仪表盘。",
    en: "A lightweight panel anchored to the system tray: glance at remaining quota and alerts, expand an account, or jump to the full dashboard.",
  },
  settingsNavLabel: { zh: "设置分类", en: "Settings sections" },
  trayAlerts: (n: number, language: Language): string =>
    language === "zh" ? `${n} 个预警` : `${n} alert${n === 1 ? "" : "s"}`,
  trayAccounts: (n: number, language: Language): string =>
    language === "zh" ? `${n} 个账户` : `${n} account${n === 1 ? "" : "s"}`,
  trayNoAccounts: { zh: "还没有账户", en: "No accounts yet" },
  localReadonly: { zh: "本地 · 只读监控", en: "Local · read-only" },
  pinnedChip: { zh: "已固定", en: "Pinned" },
  refreshAll: { zh: "刷新全部", en: "Refresh all" },
  pinPanel: { zh: "固定面板", en: "Pin panel" },
  unpinPanel: { zh: "取消固定面板", en: "Unpin panel" },
  settings: { zh: "设置", en: "Settings" },
  openDashboard: { zh: "打开仪表盘", en: "Open dashboard" },
  source: { zh: "数据来源", en: "Source" },
  lastUpdated: { zh: "最近更新", en: "Last updated" },
  interval: { zh: "刷新周期", en: "Interval" },
  manualInterval: { zh: "手动", en: "Manual" },
  expand: (name: string, expanded: boolean, language: Language): string =>
    language === "zh"
      ? `${expanded ? "收起" : "展开"} ${name} 详情`
      : `${expanded ? "Collapse" : "Expand"} ${name} details`,
  lowLine: (threshold: number, language: Language): string =>
    language === "zh"
      ? `剩余偏低 · 低于 ${threshold}% 阈值`
      : `Low · below ${threshold}% threshold`,
  available: { zh: "可用余额", en: "Available balance" },
  notReported: { zh: "未报告", en: "Not reported" },
  balance: { zh: "余额", en: "Balance" },
  // settings page
  settingsSections: [
    {
      id: "general",
      label: { zh: "常规", en: "General" },
      desc: {
        zh: "语言、刷新节奏与启动行为。变更会立刻应用到本次会话。",
        en: "Language, refresh cadence, and launch behavior. Changes apply immediately in this session.",
      },
      implemented: true,
    },
    {
      id: "appearance",
      label: { zh: "外观", en: "Appearance" },
      desc: {
        zh: "深色为主视觉，浅色为配套主题；两套主题共享同一语义 token。",
        en: "Dark is the primary look; light is the companion theme. Both share the same semantic tokens.",
      },
      implemented: true,
    },
    {
      id: "accounts",
      label: { zh: "账户", en: "Accounts" },
      desc: {
        zh: "停用后自动刷新会跳过该账户；凭据引用与快照仍然保留。",
        en: "Disabled accounts are skipped by scheduled refreshes; their credential reference and snapshot remain.",
      },
      implemented: false,
    },
    {
      id: "notifications",
      label: { zh: "通知", en: "Notifications" },
      desc: {
        zh: "只对已成功刷新且未过期的快照进行提醒；未知值不触发预警。",
        en: "Alerts are driven only by fresh, successfully refreshed snapshots; unknown values never trigger alerts.",
      },
      implemented: false,
    },
    {
      id: "privacy",
      label: { zh: "数据与隐私", en: "Data & privacy" },
      desc: {
        zh: "所有账户元数据、快照与设置只保存在本机；凭据只进入系统凭据库。",
        en: "Account metadata, snapshots, and settings stay local; credentials go only to the OS credential store.",
      },
      implemented: false,
    },
    {
      id: "about",
      label: { zh: "关于", en: "About" },
      desc: {
        zh: "本地优先的 AI 额度与订阅监控应用。",
        en: "A local-first monitor for AI quotas and subscriptions.",
      },
      implemented: false,
    },
  ],
  languageLabel: { zh: "语言", en: "Language" },
  english: { zh: "英文", en: "English" },
  chinese: { zh: "中文", en: "Chinese" },
  themeLabel: { zh: "主题", en: "Theme" },
  themeDark: { zh: "深色", en: "Dark" },
  themeLight: { zh: "浅色", en: "Light" },
  themeSystem: { zh: "跟随系统", en: "System" },
  plannedBadge: { zh: "Planned", en: "Planned" },
} as const;

export type SettingsSectionId = (typeof copy.settingsSections)[number]["id"];
