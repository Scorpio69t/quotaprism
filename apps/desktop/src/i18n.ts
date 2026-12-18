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
  removeDemo: { zh: "移除演示数据", en: "Remove demo data" },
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
        zh: "语言、刷新节奏与启动行为。设置会自动保存，并在主窗口与托盘之间同步。",
        en: "Language, refresh cadence, and launch behavior. Settings are saved automatically and synced across the main window and tray.",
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
  themeDarkDesc: {
    zh: "OLED 黑 + 电光蓝焦点",
    en: "OLED black + electric blue focus",
  },
  themeLightDesc: { zh: "纸灰白 + 墨色文字", en: "Paper gray + ink text" },
  themeSystemDesc: { zh: "随系统明暗自动切换", en: "Follow OS appearance" },
  materialLanguage: { zh: "质感语言", en: "Material language" },
  materialDesc: {
    zh: "OLED 深黑壳、单一电光蓝焦点卡、Bahnschrift 数字、点阵计量。",
    en: "OLED black shell, a single electric-blue focal card, Bahnschrift numerals, dot-matrix meters.",
  },
  plannedBadge: { zh: "Planned", en: "Planned" },

  // ---- consolidated UI copy (S6) ----
  balance_insufficient_for_api_calls: {
    zh: "余额不足以调用 API",
    en: "Balance insufficient for API calls",
  },
  includes_demo_data: { zh: "包含演示数据。", en: "Includes demo data." },
  demo_accounts_are_simulated_connected_accoun: {
    zh: "Demo 账户为模拟数据；已连接账户来自官方 API。",
    en: "Demo accounts are simulated; connected accounts use the official API.",
  },
  you_re_exploring_with_demo_data: {
    zh: "你正在查看演示数据。",
    en: "You're exploring with demo data.",
  },
  these_accounts_and_values_are_simulated: {
    zh: "这些账户和值均为模拟数据。",
    en: "These accounts and values are simulated.",
  },
  refreshing_accounts: { zh: "正在刷新账户…", en: "Refreshing accounts…" },
  awaiting_data: { zh: "等待数据", en: "Awaiting data" },
  no_percentage_reported: { zh: "未报告百分比", en: "No percentage reported" },
  some_percentages_unavailable: {
    zh: "部分百分比不可用",
    en: "Some percentages unavailable",
  },
  no_low_limits_reported: { zh: "未报告低额度", en: "No low limits reported" },
  connected_accounts_request_data_from_the_off: {
    zh: "已连接账户仅向官方 API 请求数据。",
    en: "Connected accounts request data from the official API only.",
  },
  no_credentials_or_network_connection_needed_: {
    zh: "此演示无需凭据或网络连接。",
    en: "No credentials or network connection needed for this demo.",
  },
  built_for_a_little_peace_of_mind: {
    zh: "为安心使用而设计。",
    en: "Built for a little peace of mind.",
  },
  your_space_your_data: {
    zh: "你的空间，你的数据",
    en: "YOUR SPACE, YOUR DATA",
  },
  enter_an_alias_and_api_key: {
    zh: "请输入账户名称和密钥。",
    en: "Enter an alias and API key.",
  },
  account_alias: { zh: "账户名称", en: "Account alias" },
  cancel: { zh: "取消", en: "Cancel" },
  connecting: { zh: "正在连接…", en: "Connecting…" },
  verify_and_connect: { zh: "验证并连接", en: "Verify and connect" },
  normal: { zh: "正常", en: "Normal" },
  low: { zh: "偏低", en: "Low" },
  unknown: { zh: "未知", en: "Unknown" },
  simulated: { zh: "模拟数据", en: "Simulated" },
  official_api_exp: { zh: "官方 API · 实验性", en: "Official API · Exp." },
  official_api_verified: {
    zh: "官方 API · 已验证",
    en: "Official API · Verified",
  },
  official_api: { zh: "官方 API", en: "Official API" },
  granted_balance: { zh: "赠送余额", en: "Granted balance" },
  topped_up_balance: { zh: "充值余额", en: "Topped-up balance" },
  accounts: { zh: "账户", en: "Accounts" },
  clear_filter: { zh: "清除筛选", en: "Clear filter" },
  sort_accounts: { zh: "账户排序", en: "Sort accounts" },
  default_order: { zh: "默认顺序", en: "Default order" },
  lowest_remaining_first: { zh: "最低剩余优先", en: "Lowest remaining first" },
  remove_account: { zh: "移除账户", en: "Remove account" },
  removing: { zh: "正在删除…", en: "Removing…" },
  confirm_removal: { zh: "确认删除", en: "Confirm removal" },
  seconds: { zh: " 秒", en: " seconds" },
  account_removed_but_the_window_could_not_upd: {
    zh: "账户已删除，但窗口未能更新，请重新加载。",
    en: "Account removed, but the window could not update. Reload it.",
  },
  could_not_fully_remove_the_account_check_you: {
    zh: "无法完整删除账户，请检查系统凭据库后重试。",
    en: "Could not fully remove the account. Check your system credential store and retry.",
  },
  hide: { zh: "隐藏", en: "Hide" },
  show: { zh: "显示", en: "Show" },
  details_for: { zh: "详情：", en: "details for" },
  balance_sufficient_for_api_calls: {
    zh: "余额足以调用 API",
    en: "Balance sufficient for API calls",
  },
  no_balance_reported: { zh: " · 未报告余额", en: " · No balance reported" },
  remove_account_2: { zh: "删除账户", en: "Remove account" },
  remove: { zh: "确定移除 “", en: "Remove “" },
  its_local_snapshot_and_the_key_in_the_system: {
    zh: "” 吗？本地快照会被删除，系统凭据库中的密钥也会一并移除。",
    en: "”? Its local snapshot and the key in the system credential store will be removed.",
  },
  window_quota_dot_chart: {
    zh: "各窗口占比点阵图",
    en: "Window quota dot chart",
  },
  quota_focus: { zh: "额度焦点", en: "Quota focus" },
  demo_preview: { zh: "Demo 预览", en: "Demo preview" },
  local_overview_2: { zh: "本地总览", en: "Local overview" },
  quota_view: { zh: "额度视图", en: "Quota view" },
  remaining: { zh: "剩余", en: "Remaining" },
  used: { zh: "已用", en: "Used" },
  no_window_reports_this_value: {
    zh: "所有窗口的剩余与已用均未报告",
    en: "No window reports this value",
  },
  unknown_is_not_zero_stays_as_until_the_provi: {
    zh: "未知不等于零：保持 — 显示，等待供应商返回可用数据。",
    en: "Unknown is not zero: stays as — until the provider reports a value.",
  },
  one_column_per_window_dots_scale_with_share_: {
    zh: "每列一个窗口，点数与占比成正比（每点约 2.1%）",
    en: "One column per window; dots scale with share (~2.1% each)",
  },
  dots_one_column_per_window_2_1_each: {
    zh: "点阵 · 每列一个窗口 · 每点约 2.1%",
    en: "Dots · one column per window · ~2.1% each",
  },
  overview: { zh: "总览", en: "Overview" },
  connect_account: { zh: "连接账户", en: "Connect account" },
  primary_navigation: { zh: "主导航", en: "Primary navigation" },
  local_first_status: { zh: "本地优先状态", en: "Local-first status" },
  local_first_data_stays_on_device: {
    zh: "本地优先 · 数据仅存本机",
    en: "Local-first · data stays on this device",
  },
  data_is_stored_locally_credentials_stay_in_y: {
    zh: "数据保存在本机；凭据保存在系统凭据库。已连接账户仅向官方 API 请求数据。",
    en: "Data is stored locally; credentials stay in your system credential store. Connected accounts request data from the official API only.",
  },
  quick_actions: { zh: "快捷操作", en: "Quick actions" },
  refresh: { zh: "刷新全部", en: "Refresh" },
  status_overview: { zh: "状态概览", en: "Status overview" },
  copy: { zh: " 个", en: "" },
  includes_demo: { zh: "包含演示", en: "INCLUDES DEMO" },
  demo_mode: { zh: "演示模式", en: "DEMO MODE" },
  search_accounts: { zh: "搜索账户", en: "Search accounts" },
  filter_by_name_alias_or_source: {
    zh: "按名称、别名或来源筛选",
    en: "Filter by name, alias, or source",
  },
  filters_account_cards_without_changing_sort: {
    zh: "仅筛选账户卡片，不改变排序",
    en: "Filters account cards without changing sort",
  },
  notifications: { zh: "通知", en: "Notifications" },
  quota_alerts: { zh: "额度通知", en: "Quota alerts" },
  locate_account: { zh: "定位到账户", en: "Locate account" },
  no_quota_alerts_right_now: {
    zh: "暂无额度预警。",
    en: "No quota alerts right now.",
  },
  refresh_accounts: { zh: "刷新账户", en: "Refresh accounts" },
  refresh_demo: { zh: "刷新演示数据", en: "Refresh demo" },
  toggle_theme: { zh: "切换主题", en: "Toggle theme" },
  demo: { zh: "Demo", en: "Demo" },
  updated: { zh: "更新于", en: "Updated" },
  redacted_diagnostics: { zh: "脱敏诊断", en: "redacted diagnostics" },
  accounts_2: { zh: "账户数", en: "accounts" },
  status: { zh: "状态", en: "status" },
  normal_2: { zh: "正常", en: "normal" },
  low_2: { zh: "偏低", en: "low" },
  unknown_2: { zh: "未知", en: "unknown" },
  redacted_diagnostics_copied: {
    zh: "已复制脱敏诊断",
    en: "Redacted diagnostics copied",
  },
  copy_failed_try_again: {
    zh: "复制失败，请重试",
    en: "Copy failed, try again",
  },
  local_vault: { zh: "本地保险库", en: "Local vault" },
  cloud_sync: { zh: "云端同步", en: "cloud sync" },
  keys_live_in_the_system_credential_store_sna: {
    zh: "密钥保存在系统凭据库，快照保存在本机 SQLite；不上传账户数据。",
    en: "Keys live in the system credential store, snapshots in local SQLite. Nothing is uploaded.",
  },
  local_only: { zh: "仅限本机", en: "LOCAL ONLY" },
  refresh_2: { zh: "刷新", en: "Refresh" },
  copy_redacted_diagnostics: {
    zh: "复制脱敏诊断",
    en: "Copy redacted diagnostics",
  },

  // ---- settings (persisted in SQLite, synced across windows) ----
  settingsNote: {
    zh: "设置会自动保存到本机数据库，并在主窗口与托盘面板之间同步。",
    en: "Settings are saved automatically to the local database and synced between the main window and tray panel.",
  },
  refreshIntervalLabel: { zh: "刷新周期", en: "Refresh interval" },
  interval1Min: { zh: "1 分", en: "1 min" },
  interval5Min: { zh: "5 分", en: "5 min" },
  interval15Min: { zh: "15 分", en: "15 min" },
  intervalHint: {
    zh: "按周期自动刷新已启用的账户；手动刷新始终可用。",
    en: "Automatically refreshes enabled accounts on this cadence; manual refresh is always available.",
  },
  launchAtStartup: { zh: "开机启动", en: "Launch at login" },
  launchHint: {
    zh: "登录系统后自动启动托盘；需要明确授权（后续版本支持）。",
    en: "Starts the tray after login; requires explicit permission (planned).",
  },
  alertThreshold: { zh: "预警阈值", en: "Alert threshold" },
  thresholdHint: {
    zh: "默认 15%；调整后总览的偏低状态与最高已用卡片立即更新。",
    en: "Defaults to 15%; adjusting immediately updates low states and the hero focus.",
  },
  notificationsEnabled: { zh: "低额度提醒", en: "Low quota alerts" },
  notificationsEnabledDesc: {
    zh: "自动刷新成功后，对剩余低于阈值的账户发送系统通知；Demo 数据与过期快照不触发提醒。",
    en: "Sends a system notification when a refresh succeeds and an account drops below the threshold; demo data and stale snapshots never alert.",
  },
  quietHoursLabel: { zh: "静默时段", en: "Quiet hours" },
  quietHoursDesc: {
    zh: "23:00–08:00 不发送系统通知。",
    en: "Suppresses system notifications between 23:00 and 08:00.",
  },
  trayHintTitle: { zh: "找不到托盘图标？", en: "Can't find the tray icon?" },
  trayHintBody: {
    zh: "QuotaPrism 关闭主窗口后仍在后台监控。Windows 11 默认把新托盘图标收在任务栏右下角的 ^ 溢出区：点击 ^ 找到 QuotaPrism 图标，按住左键拖到任务栏即可常驻；鼠标停留在图标上即可打开快捷面板。",
    en: "QuotaPrism keeps monitoring after the main window closes. Windows 11 hides new tray icons in the ^ overflow area near the clock: click ^, find QuotaPrism, and hold the left button to drag it onto the taskbar. Hover the icon to open the quick panel.",
  },
  trayHintDismiss: { zh: "知道了", en: "Got it" },
  localDatabase: { zh: "本机数据库", en: "Local database" },
  localDatabaseDesc: {
    zh: "SQLite 单库，仅保存规范化快照与账户元数据；不保存原始 HTTP 响应。",
    en: "Single SQLite database with normalized snapshots and account metadata; raw HTTP responses are never stored.",
  },
  credentialStorage: { zh: "凭据存储", en: "Credential storage" },
  credentialStorageDesc: {
    zh: "Windows Credential Manager / macOS Keychain；失败时不降级为明文。",
    en: "Windows Credential Manager / macOS Keychain; never falls back to plaintext.",
  },
  osStoreChip: { zh: "系统凭据库", en: "OS store" },
  cloudSyncLabel: { zh: "云端同步", en: "Cloud sync" },
  cloudSyncDesc: {
    zh: "关闭：没有任何遥测或上传；导出诊断内容已脱敏。",
    en: "Off: no telemetry or uploads; exported diagnostics are redacted.",
  },
  notEnabled: { zh: "未启用", en: "Off" },
  aboutTagline: {
    zh: "额度棱镜 · 每一份额度，尽在掌握",
    en: "Every quota, in clear view",
  },
  versionLabel: { zh: "版本", en: "Version" },
  buildInfo: { zh: "构建信息", en: "Build info" },
  diagnosticsDesc: {
    zh: "导出仅含版本与计数的诊断摘要，不含密钥或原始响应。",
    en: "Exports a summary with version and counts only — never keys or raw responses.",
  },
  // ---- account detail (R2-account-detail) ----
  accountDetail: { zh: "账户详情", en: "Account detail" },
  back: { zh: "返回", en: "Back" },
  viewDetails: { zh: "查看详情", en: "View details" },
  refreshNow: { zh: "立即刷新", en: "Refresh now" },
  refreshingNow: { zh: "刷新中…", en: "Refreshing…" },
  renameAlias: { zh: "重命名", en: "Rename alias" },
  save: { zh: "保存", en: "Save" },
  enabledAccount: { zh: "启用账户", en: "Enabled" },
  skipScheduledRefreshes: {
    zh: "停用后跳过自动刷新",
    en: "Skip scheduled refreshes",
  },
  windowDetails: { zh: "窗口明细", en: "Window details" },
  dataNotes: { zh: "数据说明", en: "Data notes" },
  sourceFreshness: { zh: "来源与新鲜度", en: "Source & freshness" },
  accountActions: { zh: "账户操作", en: "Account actions" },
  evidence: { zh: "接入状态", en: "Evidence" },
  lastSuccess: { zh: "最近成功", en: "Last success" },
  freshnessLabel: { zh: "数据新鲜度", en: "Freshness" },
  fresh: { zh: "新鲜", en: "Fresh" },
  lastError: { zh: "最近错误", en: "Last error" },
  noneValue: { zh: "无", en: "None" },
  currenciesLabel: { zh: "币种", en: "Currencies" },
  quotaPercentage: { zh: "额度百分比", en: "Quota percentage" },
  notApplicable: { zh: "不适用", en: "Not applicable" },
  apiAvailability: { zh: "API 调用可用性", en: "API availability" },
  balanceSufficientValue: { zh: "余额充足", en: "Sufficient" },
  balanceInsufficientValue: { zh: "余额不足", en: "Insufficient" },
  balancesApartFromQuota: {
    zh: "余额独立于配额窗口显示，不生成百分比。",
    en: "Balances are shown apart from quota windows, without percentages.",
  },
  balanceComposition: { zh: "余额构成", en: "Balance composition" },
  availableIncludesGranted: {
    zh: "可用余额包含赠送与充值部分，不重复求和",
    en: "Available includes granted and topped-up; not summed again",
  },
  percentagesNote: { zh: "百分比", en: "Percentages" },
  balanceNotCreditQuota: {
    zh: "余额不是积分配额，不生成百分比",
    en: "A balance is not a credit quota; no percentages",
  },
  requestScope: { zh: "请求范围", en: "Request scope" },
  getBalanceOnly: {
    zh: "仅 GET 余额接口，不调用模型",
    en: "GET balance endpoint only; no model calls",
  },
  selectWindow: { zh: "选择窗口", en: "Select window" },
  limitLabel: { zh: "上限", en: "Limit" },
  detailLoadError: { zh: "无法加载账户详情", en: "Could not load the account" },
  accountNotFound: { zh: "账户不存在或已被移除", en: "Account not found" },
  accountNotFoundBody: {
    zh: "它可能已被移除。返回总览查看其余账户。",
    en: "It may have been removed. Return to the overview to see the remaining accounts.",
  },
  backToDashboard: { zh: "返回仪表盘", en: "Back to dashboard" },
  fundsAvailable: { zh: "余额可用", en: "Funds available" },
  removeDangerHint: {
    zh: "移除账户会删除本机快照与系统凭据库中的密钥引用；跨存储操作不具备原子性。",
    en: "Removing the account deletes its local snapshot and the credential reference in the system credential store; cross-store removal is not atomic.",
  },
  evidenceDemo: { zh: "离线模拟数据", en: "Offline demo data" },
  evidenceExperimental: {
    zh: "Experimental · 实验性接入",
    en: "Experimental integration",
  },
  evidenceVerified: { zh: "已通过只读验证", en: "Read-only verified" },
  evidenceUnverified: {
    zh: "未验证的只读接入",
    en: "Read-only integration, unverified",
  },
  // ---- connect page v3 (R3-connect-v3, views.js renderConnect) ----
  chooseProvider: { zh: "选择供应商", en: "Choose a provider" },
  realAccountsReadonly: {
    zh: "真实账户 · 只读",
    en: "Real accounts · read-only",
  },
  chipExperimental: { zh: "Experimental", en: "Experimental" },
  chipReadonly: { zh: "只读", en: "Read-only" },
  chipNoModelCalls: { zh: "不调用模型", en: "No model calls" },
  moreProvidersPlanned: {
    zh: "更多供应商仍在证据整理或适配计划中：",
    en: "More providers are still gathering evidence or planned:",
  },
  chooseAnotherProvider: { zh: "更换供应商", en: "Change provider" },
  regionLabel: { zh: "账号站点", en: "Account region" },
  regionHelp: {
    zh: "国内站与国际站的账号和 API Key 相互独立，请选择密钥所属站点。",
    en: "China and Global accounts and API keys are independent; choose where the key was created.",
  },
  experimentalAccess: { zh: "实验性接入", en: "Experimental" },
  aliasOpt: { zh: "仅本机展示", en: "Local display only" },
  aliasPlaceholder: {
    zh: "例如：个人 API / 团队账户",
    en: "e.g. Personal API / Team",
  },
  apiKeyLabel: { zh: "API Key", en: "API Key" },
  keyOpt: { zh: "只读查询权限即可", en: "Read-only scope is enough" },
  keyPlaceholder: {
    zh: "粘贴只读 API Key",
    en: "Paste your read-only API key",
  },
  keyHelp: {
    zh: "验证成功后写入系统凭据库；不会回显或写入 SQLite。",
    en: "Stored in the system credential store after verification; never echoed or written to SQLite.",
  },
  hideKey: { zh: "隐藏密钥", en: "Hide key" },
  showKey: { zh: "显示密钥", en: "Show key" },
  verificationFailed: {
    zh: "无法完成只读验证",
    en: "Read-only verification failed",
  },
  connectFlowTitle: { zh: "连接流程", en: "Connect flow" },
  flowStepProvider: { zh: "选择供应商", en: "Choose a provider" },
  flowStepCredentials: { zh: "填写凭据", en: "Enter credentials" },
  flowStepVerify: { zh: "验证并连接", en: "Verify & connect" },
  securityTitle: { zh: "安全边界", en: "Security boundaries" },
  securityStorage: { zh: "存储", en: "Storage" },
  securityStorageValue: { zh: "系统凭据库", en: "OS credential store" },
  securityNetwork: { zh: "网络", en: "Network" },
  securityNetworkValue: {
    zh: "固定 HTTPS 目的地",
    en: "Fixed HTTPS host",
  },
  securityRedirects: { zh: "重定向", en: "Redirects" },
  securityRedirectsValue: { zh: "拒绝", en: "Rejected" },
  securityBodyLimit: { zh: "响应上限", en: "Body limit" },
  securityBodyLimitValue: { zh: "512 KiB · 15 s", en: "512 KiB · 15 s" },
  readOnlyNoteTitle: {
    zh: "只做一次只读验证",
    en: "One read-only verification request",
  },
} as const;

export type SettingsSectionId = (typeof copy.settingsSections)[number]["id"];

/* ---------- S6: formatting helpers (own the remaining zh/en branches) ---------- */

export function isZh(language: Language): boolean {
  return language === "zh";
}

/** Narrow persisted settings strings back to the UI Language union. */
export function asLanguage(value: string): Language {
  return value === "en" ? "en" : "zh";
}

/** Hero footnote counts (views.js:285). */
export function heroFootCounts(
  windows: number,
  accounts: number,
  language: Language,
): string {
  return language === "zh"
    ? `${windows} 个窗口 · ${accounts} 个账户`
    : `${windows} ${windows === 1 ? "window" : "windows"} · ${accounts} ${accounts === 1 ? "account" : "accounts"}`;
}

/** Window-low notification description (App low-alerts). */
export function lowWindowAlert(
  percent: number,
  threshold: number,
  language: Language,
): string {
  return language === "zh"
    ? `剩余 ${percent}%，低于 ${threshold}% 预警阈值。`
    : `${percent}% remaining, below the ${threshold}% threshold.`;
}

/** Overview status line — "N needs attention". */
export function needsAttention(count: number, language: Language): string {
  return language === "zh" ? `${count} 项需要关注` : `${count} needs attention`;
}

/** Unit word after an amount ("32 / 100 requests", "… 积分"). */
export function unitLabel(
  unit: string,
  value: string | null,
  language: Language,
): string {
  if (unit === "percent") return "%";
  return language === "zh"
    ? ((
        { request: "次", token: "Token", credit: "积分" } as Record<
          string,
          string
        >
      )[unit] ?? unit)
    : `${unit}${value === "1" ? "" : "s"}`;
}

/**
 * Amount line for a quota window (F17, views.js:20-34): "amount / limit unit"
 * with no view prefix or suffix — the same shape in both languages.
 */
export function amountLine(parts: {
  word: string;
  amount: string;
  limit: string | null;
  unit: string;
  view: string;
  hasLimit?: boolean;
}): string {
  const limit =
    parts.limit !== null && parts.hasLimit !== false ? ` / ${parts.limit}` : "";
  const unit = parts.unit === "%" ? "%" : ` ${parts.unit}`;
  return `${parts.amount}${limit}${unit}`;
}

/** Connect-flow title and security note (views.js connect copy). */
export function connectTitle(providerName: string, language: Language): string {
  return language === "zh" ? `连接 ${providerName}` : `Connect ${providerName}`;
}

/** Connect-flow error copy (per provider, [zh, en] via Pair). */
export type PairFn = (providerName: string) => Pair;

export const connectErrors: Record<string, PairFn> = {
  auth_required: (p) => ({
    zh: `${p} 拒绝了此密钥，请检查后重试。`,
    en: `${p} rejected this key. Check it and try again.`,
  }),
  permission_denied: (p) => ({
    zh: `此密钥没有读取 ${p} 账户数据的权限。`,
    en: `This key cannot read ${p} account data.`,
  }),
  rate_limited: (p) => ({
    zh: `${p} 请求过于频繁，请稍后重试。`,
    en: `${p} is rate limiting requests. Wait and try again.`,
  }),
  network_error: (p) => ({
    zh: `无法连接 ${p}，请检查网络。`,
    en: `Could not connect to ${p}. Check your connection.`,
  }),
  timeout: (p) => ({
    zh: `${p} 响应超时，请重试。`,
    en: `${p} did not respond in time. Try again.`,
  }),
  tls_error: (p) => ({
    zh: `无法验证 ${p} 连接。`,
    en: `Could not verify the ${p} connection.`,
  }),
  invalid_provider_response: (p) => ({
    zh: `${p} 返回的数据格式不受支持。`,
    en: `${p} returned an unsupported response.`,
  }),
  invalid_credential: () => ({
    zh: "请输入不含空格或换行的密钥。",
    en: "Enter a key without spaces or line breaks.",
  }),
  invalid_account_alias: () => ({
    zh: "请输入 1–100 个字符的账户名称。",
    en: "Enter an alias of 1–100 characters.",
  }),
  secret_store_error: () => ({
    zh: "系统凭据库不可用，请解锁后重试。",
    en: "The system credential store is unavailable. Unlock it and retry.",
  }),
  secret_cleanup_failed: () => ({
    zh: "账户保存及凭据清理失败，请检查系统凭据库中的 QuotaPrism 条目。",
    en: "The account could not be saved and credential cleanup failed. Check the QuotaPrism entry in your system credential store.",
  }),
  event_error: () => ({
    zh: "账户已连接，但窗口未能更新，请重新加载。",
    en: "The account was connected, but the window could not update. Reload it.",
  }),
  no_active_plan: (p) => ({
    zh: `${p} 未返回生效中的套餐额度，请确认使用的是套餐订阅 Key 且已开通对应套餐。`,
    en: `${p} returned no active plan quota. Check that this is a subscription key with an active plan.`,
  }),
  provider_error: (p) => ({
    zh: `${p} 返回了错误，请稍后重试。`,
    en: `${p} returned an error. Try again later.`,
  }),
};

export const connectErrorFallback: PairFn = () => ({
  zh: "连接失败，请检查账户后重试。",
  en: "Connection failed. Check the account and try again.",
});

/* ---------- Row/window copy table (moved from App.tsx) ---------- */
export type Copy = {
  remaining: string;
  used: string;
  remainingUnavailable: string;
  usedUnavailable: string;
  lowRemaining: string;
  nextRecovery: string;
  resets: string;
  balance: string;
  source: string;
  simulatedDemo: string;
  simulatedData: string;
  updated: string;
  emptyDescription: string;
};

export const rowCopy: Record<Language, Copy> = {
  en: {
    remaining: "Remaining",
    used: "Used",
    remainingUnavailable: "Remaining amount unavailable",
    usedUnavailable: "Used amount unavailable",
    lowRemaining: "Low remaining",
    nextRecovery: "Next recovery",
    resets: "Resets",
    balance: "Balance",
    source: "Source",
    simulatedDemo: "Simulated demo",
    simulatedData: "Simulated data",
    updated: "Updated",
    emptyDescription:
      "Connect a provider account, or load Demo data to get started.",
  },
  zh: {
    remaining: "剩余",
    used: "已用",
    remainingUnavailable: "剩余数量不可用",
    usedUnavailable: "已用数量不可用",
    lowRemaining: "剩余偏低",
    nextRecovery: "下次恢复",
    resets: "重置",
    balance: "余额",
    source: "来源",
    simulatedDemo: "模拟演示",
    simulatedData: "模拟数据",
    updated: "更新于",
    emptyDescription: "连接供应商账户，或加载 Demo 数据开始体验。",
  },
};

/** Refresh-interval label for a window-memory interval value (0 = manual). */
export function intervalLabel(seconds: number, language: Language): string {
  if (seconds === 60) return pick(copy.interval1Min, language);
  if (seconds === 300) return pick(copy.interval5Min, language);
  if (seconds === 900) return pick(copy.interval15Min, language);
  return pick(copy.manualInterval, language);
}

/** Hero low-threshold chip and status-card threshold meta. */
export function heroLowChip(threshold: number, language: Language): string {
  return language === "zh"
    ? `低于 ${threshold}% 预警线`
    : `Below ${threshold}% threshold`;
}

export function thresholdMeta(threshold: number, language: Language): string {
  return language === "zh" ? `预警线 ${threshold}%` : `Threshold ${threshold}%`;
}

/** Shell view titles and context lines (TopBar). */
export const shellTitles: Record<string, Pair> = {
  overview: { zh: "仪表盘", en: "Dashboard" },
  connect: { zh: "连接账户", en: "Connect account" },
  settings: { zh: "设置", en: "Settings" },
};

export const shellContexts: Record<string, Pair> = {
  overview: {
    zh: "本地优先 · 数据仅存本机",
    en: "Local-first · data stays on this device",
  },
  connect: { zh: "只读查询 · 不调用模型", en: "Read-only · no model calls" },
  settings: {
    zh: "偏好自动保存 · 主窗口与托盘同步",
    en: "Saved automatically · synced with the tray",
  },
};

/** Window label for a quota window (zh translates known ids; en keeps the provider label). */
export function quotaLabelFor(
  quota: { windowId: string; label: string },
  language: Language,
): string {
  if (language === "en") return quota.label;
  const labels: Record<string, string> = {
    rolling: "5 小时窗口",
    "five-hour": "5 小时窗口",
    weekly: "每周窗口",
    credits: "积分窗口",
    tokens: "Token 额度",
    "monthly-total": "月度总额度",
    "monthly-code": "月度 Code 额度",
    "mcp-monthly": "MCP 月用量",
    "token-plan-period": "Token Plan 周期积分",
    "usage-total": "总用量",
    "usage-daily": "今日用量（UTC）",
    "usage-weekly": "本周用量（UTC）",
    "usage-monthly": "本月用量（UTC）",
    "free-model-daily": "免费模型等级额度 · 每日（UTC）",
    "key-limit-daily": "密钥积分上限 · 每日",
    "key-limit-weekly": "密钥积分上限 · 每周",
    "key-limit-monthly": "密钥积分上限 · 每月",
    "key-limit-unlimited": "密钥积分上限 · 无限制",
    "key-limit": "密钥积分上限",
  };
  const byLabel: Record<string, string> = {
    "5-hour window": "5 小时窗口",
    "Weekly window": "每周窗口",
    "Monthly credits": "积分窗口",
    "Token allowance": "Token 额度",
    "Monthly total quota": "月度总额度",
    "Monthly Code quota": "月度 Code 额度",
    "MCP usage · monthly": "MCP 月用量",
    "Token Plan credits": "Token Plan 周期积分",
  };
  if (quota.windowId === "key-limit") {
    const suffix = quota.label.endsWith("· daily")
      ? "key-limit-daily"
      : quota.label.endsWith("· weekly")
        ? "key-limit-weekly"
        : quota.label.endsWith("· monthly")
          ? "key-limit-monthly"
          : quota.label.endsWith("· unlimited")
            ? "key-limit-unlimited"
            : "key-limit";
    return labels[suffix];
  }
  return labels[quota.windowId] ?? byLabel[quota.label] ?? quota.label;
}

/* ---------- R1: short labels, relative time, unified periods, misc copy ---------- */

/** Dot-chart column short label: known ids map, else the label's first segment. */
export function quotaShortLabel(
  windowId: string,
  label: string,
  language: Language,
): string {
  const shorts: Record<string, Pair> = {
    rolling: { zh: "5 小时", en: "5h" },
    "five-hour": { zh: "5 小时", en: "5h" },
    weekly: { zh: "每周", en: "Weekly" },
    credits: { zh: "积分", en: "Credits" },
    tokens: { zh: "Token", en: "Token" },
    "monthly-total": { zh: "月总额", en: "Mo. total" },
    "monthly-code": { zh: "月 Code", en: "Mo. Code" },
    "mcp-monthly": { zh: "MCP 月", en: "MCP" },
    "token-plan-period": { zh: "周期积分", en: "Credits" },
    "usage-total": { zh: "总用量", en: "Total" },
    "usage-daily": { zh: "今日", en: "Daily" },
    "usage-weekly": { zh: "本周", en: "Weekly" },
    "usage-monthly": { zh: "本月", en: "Monthly" },
  };
  const hit = shorts[windowId];
  if (hit) return pick(hit, language);
  const byLabel: Record<string, Pair> = {
    "5-hour window": { zh: "5 小时", en: "5h" },
    "Weekly window": { zh: "每周", en: "Weekly" },
    "Monthly total quota": { zh: "月总额", en: "Mo. total" },
    "Monthly Code quota": { zh: "月 Code", en: "Mo. Code" },
    "MCP usage · monthly": { zh: "MCP 月", en: "MCP" },
    "Token Plan credits": { zh: "周期积分", en: "Credits" },
  };
  const byLabelHit = byLabel[label];
  if (byLabelHit) return pick(byLabelHit, language);
  const segment = label.split("·")[0].trim();
  return segment.split(/[\s]/)[0] || segment;
}

/**
 * Short provider caption for the hero dot chart (two-line column label).
 * Strips region suffixes so "GLM Coding Plan (CN)" becomes "GLM"; full names
 * stay visible in the focus block and account rows.
 */
export function providerShortName(
  providerName: string,
  language: Language,
): string {
  const base = providerName
    .replace(/\s*\((?:CN|Global)\)\s*$/i, "")
    .trim()
    .toLowerCase();
  if (base.includes("kimi") && base.includes("open platform")) {
    return pick({ zh: "Kimi 平台", en: "Kimi Platform" }, language);
  }
  if (base.includes("kimi")) return "Kimi Code";
  if (base.includes("minimax")) return "MiniMax";
  if (base.includes("glm")) return "GLM";
  if (base.includes("mimo") && base.includes("token plan")) return "MiMo Plan";
  if (base.includes("mimo")) return "MiMo";
  if (base.includes("deepseek")) return "DeepSeek";
  if (base.includes("openrouter")) return "OpenRouter";
  return providerName.trim().split(/\s+/)[0] || providerName.trim();
}

/** Relative freshness (prototype data.js agoLabel): 刚刚 / x 分钟前 / x 小时前… */
export function agoLabel(value: string, language: Language): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60000);
  if (!Number.isFinite(diff) || minutes < 1)
    return language === "zh" ? "刚刚" : "just now";
  if (minutes < 60)
    return language === "zh" ? `${minutes} 分钟前` : `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)
    return language === "zh" ? `${hours} 小时前` : `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return language === "zh" ? `${days} 天前` : `${days} d ago`;
}

/** Unified period words (data.js:85/114/142 + expanded rows). */
export const periodWords = {
  rolling: { zh: "滚动", en: "Rolling" },
  fixed: { zh: "固定周期", en: "Fixed period" },
  unknown: { zh: "周期未提供", en: "Period unavailable" },
} as const;

/** Search no-results (views.js:471-474). */
export function noMatch(query: string, language: Language): string {
  return language === "zh"
    ? `没有匹配 “${query}” 的账户`
    : `No accounts match “${query}”`;
}

/** Locate fallback copy (notification action never fails silently — F7). */
export const locateFailed: Pair = {
  zh: "未能定位到该账户行。",
  en: "Could not locate the account row.",
};

/** Tray empty state body (views.js:1137-1138); the title reuses trayNoAccounts. */
export const trayEmptyBody: Pair = {
  zh: "在仪表盘中连接只读账户后，这里会显示快捷额度概览。",
  en: "Connect a read-only account from the dashboard to see a quick overview here.",
};

/* ---------- R2-account-detail helpers ---------- */

/** Detail-page note word: "label · remaining|used" (views.js detail-note). */
export function detailNoteLine(
  label: string,
  view: "remaining" | "used",
  language: Language,
): string {
  return language === "zh"
    ? `${label} · ${view === "remaining" ? "剩余" : "已用"}`
    : `${label} · ${view === "remaining" ? "remaining" : "used"}`;
}

/** Window count meta ("N 个窗口" / "N windows"). */
export function windowsCount(count: number, language: Language): string {
  return language === "zh"
    ? `${count} 个窗口`
    : `${count} ${count === 1 ? "window" : "windows"}`;
}

/**
 * Evidence status line for the detail page (views.js evidenceStatusLabel).
 * Unverified tiers never claim read-only verification.
 */
export function evidenceText(
  source: "demo" | "official_api",
  status:
    | "planned"
    | "experimental"
    | "verified"
    | "unsupported"
    | "disabled"
    | undefined,
  language: Language,
): string {
  if (source === "demo") return pick(copy.evidenceDemo, language);
  if (status === "experimental")
    return pick(copy.evidenceExperimental, language);
  if (status === "verified") return pick(copy.evidenceVerified, language);
  return pick(copy.evidenceUnverified, language);
}

/** Detail hero big amount for balance accounts: "CNY 49.5889" (unknown = —). */
export function currencySymbol(currency: string): string {
  if (currency === "CNY") return "¥";
  if (currency === "USD") return "$";
  return `${currency} `;
}

export function moneyText(amount: string | null, currency: string): string {
  return amount === null ? "—" : `${currencySymbol(currency)}${amount}`;
}

/* ---------- R3-connect-v3: provider picker data (views.js:747-771) ---------- */

export type ConnectProviderId =
  | "deepseek"
  | "openrouter"
  | "kimi-code"
  | "kimi-open-platform"
  | "minimax"
  | "glm-coding"
  | "mimo-balance"
  | "mimo-token-plan";

export type ConnectRegion = {
  id: string;
  adapter: string;
  label: Pair;
};

export type ConnectProviderEntry = {
  id: ConnectProviderId;
  name: string;
  mark: string;
  letter: string;
  tagline: Pair;
  desc: Pair;
  keyPlaceholder?: Pair;
  regions?: readonly ConnectRegion[];
};

const regionCn: Pair = { zh: "国内站", en: "China" };
const regionGlobal: Pair = { zh: "国际站", en: "Global" };

/** Selectable read-only providers on the connect page. */
export const connectProviders: readonly ConnectProviderEntry[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    mark: "deepseek",
    letter: "D",
    tagline: {
      zh: "余额查询 · 官方 API",
      en: "Balance · Official API",
    },
    keyPlaceholder: {
      zh: "粘贴 DeepSeek API Key",
      en: "Paste your DeepSeek API key",
    },
    desc: {
      zh: "读取官方 API 账户余额：可用、赠送与充值金额按币种分别显示，不推算额度百分比。",
      en: "Reads official account balances: available, granted, and topped-up amounts per currency, with no invented percentages.",
    },
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    mark: "openrouter",
    letter: "OR",
    tagline: {
      zh: "Key 限额与用量 · 官方 API",
      en: "Key limits & usage · Official API",
    },
    keyPlaceholder: {
      zh: "粘贴 OpenRouter API Key",
      en: "Paste your OpenRouter API key",
    },
    desc: {
      zh: "读取 API Key 的限额、剩余积分、日/周/月累计用量与免费模型等级计数；不把累计用量当作周期已用。",
      en: "Reads key limits, remaining credits, daily/weekly/monthly usage, and free-model tier counts without treating total usage as period usage.",
    },
  },
  {
    id: "kimi-code",
    name: "Kimi Code",
    mark: "kimi",
    letter: "KC",
    tagline: {
      zh: "套餐额度 · 5 小时 / 周 / 月",
      en: "Plan quota · 5-hour / weekly / monthly",
    },
    keyPlaceholder: {
      zh: "粘贴 Kimi Code 专属 API Key",
      en: "Paste your Kimi Code API key",
    },
    desc: {
      zh: "读取 Kimi Code 套餐的 5 小时窗口、7 天与月额度及重置时间；使用 Kimi Code 专属 API Key，不消耗模型额度。国内站与国际站账号体系独立。",
      en: "Reads Kimi Code 5-hour windows plus weekly and monthly quotas with reset times, using a Kimi Code API key without spending model quota. China and Global accounts are separate.",
    },
    regions: [
      { id: "cn", adapter: "kimi-code-cn", label: regionCn },
      { id: "global", adapter: "kimi-code-global", label: regionGlobal },
    ],
  },
  {
    id: "kimi-open-platform",
    name: "Kimi Open Platform",
    mark: "kimi",
    letter: "KP",
    tagline: {
      zh: "开放平台余额 · 官方 API",
      en: "Open Platform balance · Official API",
    },
    keyPlaceholder: {
      zh: "粘贴所选站点的开放平台 API Key",
      en: "Paste the Open Platform API key for the chosen site",
    },
    desc: {
      zh: "读取 Kimi 开放平台的可用、代金券与现金余额（国内站人民币、国际站美元）；这是余额，不代表推理配额。两站 API Key 不可混用。",
      en: "Reads Kimi Open Platform available, voucher and cash balances (CNY in China, USD Globally); this is a balance, not an inference quota. Keys are not interchangeable between sites.",
    },
    regions: [
      {
        id: "cn",
        adapter: "kimi-open-platform-cn",
        label: regionCn,
      },
      {
        id: "global",
        adapter: "kimi-open-platform-global",
        label: regionGlobal,
      },
    ],
  },
  {
    id: "minimax",
    name: "MiniMax M Plan",
    mark: "minimax",
    letter: "MM",
    tagline: {
      zh: "M Plan 用量 · 5 小时 / 周",
      en: "M Plan usage · 5-hour / weekly",
    },
    keyPlaceholder: {
      zh: "粘贴 M Plan 订阅 Key（非按量付费）",
      en: "Paste your M Plan subscription key (not PAYG)",
    },
    desc: {
      zh: "读取 MiniMax M Plan 订阅 Key 的 5 小时与周窗口已用百分比和重置时间；按量付费 Key 与订阅 Key 不能混用。国内站与国际站账号独立。",
      en: "Reads MiniMax M Plan 5-hour and weekly used percentages with reset times using a subscription key; pay-as-you-go keys are separate. China and Global accounts are independent.",
    },
    regions: [
      { id: "cn", adapter: "minimax-cn", label: regionCn },
      { id: "global", adapter: "minimax-global", label: regionGlobal },
    ],
  },
  {
    id: "glm-coding",
    name: "GLM Coding Plan",
    mark: "glm",
    letter: "GL",
    tagline: {
      zh: "Coding Plan 额度 · 5 小时 / 周",
      en: "Coding Plan quota · 5-hour / weekly",
    },
    keyPlaceholder: {
      zh: "粘贴 Coding Plan 专用 API Key",
      en: "Paste your Coding Plan API key",
    },
    desc: {
      zh: "读取 GLM Coding Plan 的 5 小时、周窗口已用百分比与重置时间，以及 MCP 月用量；使用 Coding Plan 专用 API Key。国内站与国际站账号独立。",
      en: "Reads GLM Coding Plan 5-hour and weekly used percentages with reset times plus the monthly MCP allowance, using a Coding Plan API key. China and Global accounts are independent.",
    },
    regions: [
      { id: "cn", adapter: "glm-coding-cn", label: regionCn },
      { id: "global", adapter: "glm-coding-global", label: regionGlobal },
    ],
  },
  {
    id: "mimo-balance",
    name: "Xiaomi MiMo",
    mark: "mimo",
    letter: "Mi",
    tagline: {
      zh: "API 余额 · 官方 API",
      en: "API balance · Official API",
    },
    keyPlaceholder: {
      zh: "粘贴普通 API Key（sk- 开头）",
      en: "Paste your normal sk- API key",
    },
    desc: {
      zh: "使用普通 API Key（sk-）读取小米 MiMo 平台账户的总可用、赠金与现金余额，不推算额度百分比。",
      en: "Reads Xiaomi MiMo total available, gift and cash balances with a normal sk- API key, with no invented percentages.",
    },
  },
  {
    id: "mimo-token-plan",
    name: "MiMo Token Plan",
    mark: "mimo",
    letter: "TP",
    tagline: {
      zh: "套餐积分 · 官方 API",
      en: "Plan credits · Official API",
    },
    keyPlaceholder: {
      zh: "粘贴 Token Plan 专属 Key（tp- 开头）",
      en: "Paste your Token Plan tp- key",
    },
    desc: {
      zh: "使用 Token Plan 专属 API Key（tp-）读取当前计费周期的积分总额、已用、剩余与重置时间。",
      en: "Reads current-period total, used and remaining Token Plan credits with reset time using a Token Plan tp- API key.",
    },
  },
];

/** Static planned chips (views.js planned-block) — not selectable. */
export const plannedProviders: Array<{ name: string; note: Pair }> = [
  {
    name: "通义千问 / 百炼",
    note: {
      zh: "官方额度查询需控制台会话，暂无 API Key 接口",
      en: "Quota query needs a console session; no API-key endpoint yet",
    },
  },
  {
    name: "腾讯混元 TokenHub",
    note: {
      zh: "云 API 需 SecretId/SecretKey（TC3 签名），适配待接入",
      en: "Cloud API needs SecretId/SecretKey (TC3 signing); adapter pending",
    },
  },
  { name: "Codex", note: { zh: "Planned", en: "Planned" } },
  { name: "Claude Code", note: { zh: "Planned", en: "Planned" } },
];

/** Read-only verification note (views.js security note card). */
export function readOnlyNote(
  providerName: string | null,
  language: Language,
): string {
  return providerName
    ? language === "zh"
      ? `只向 ${providerName} 的官方只读端点发送请求；不调用模型、不读取浏览器数据、不向第三方发送凭据。失败不会保存密钥。`
      : `Only the official read-only ${providerName} endpoint is called. No model requests, no browser data, no third-party credential sharing. Failed attempts save nothing.`
    : language === "zh"
      ? "仅向你所选供应商的官方只读端点发送请求；不调用模型、不读取浏览器数据、不向第三方发送凭据。"
      : "Only the chosen provider's official read-only endpoint is called. No model requests, no browser data, no third-party credential sharing.";
}
