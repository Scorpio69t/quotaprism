import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  AccountDetail,
  AccountSummary,
  AddAccountInput,
  Overview,
  ProviderSummary,
  RefreshStatus,
  UpdateAccountInput,
} from "./generated/types";

export const ipc = {
  getOverview: () => invoke<Overview>("get_overview"),
  getRefreshStatus: () => invoke<RefreshStatus>("get_refresh_status"),
  refresh: () => invoke<void>("refresh"),
  listProviders: () => invoke<ProviderSummary[]>("list_providers"),
  listAccounts: () => invoke<AccountSummary[]>("list_accounts"),
  getAccount: (accountId: string) =>
    invoke<AccountDetail>("get_account", { accountId }),
  addAccount: (input: AddAccountInput) =>
    invoke<AccountSummary>("add_account", { input }),
  connectOpenRouter: (alias: string, apiKey: string) =>
    invoke<AccountSummary>("connect_openrouter", { alias, apiKey }),
  connectDeepSeek: (alias: string, apiKey: string) =>
    invoke<AccountSummary>("connect_deepseek", { alias, apiKey }),
  updateAccount: (accountId: string, input: UpdateAccountInput) =>
    invoke<AccountSummary>("update_account", { accountId, input }),
  removeAccount: (accountId: string) =>
    invoke<boolean>("remove_account", { accountId }),
  loadDemo: () => invoke<Overview>("load_demo"),
  removeDemo: () => invoke<Overview>("remove_demo"),
  showDashboard: () => invoke<void>("show_dashboard"),
  hidePanel: () => invoke<void>("hide_panel"),
  setPanelPinned: (pinned: boolean) =>
    invoke<void>("set_panel_pinned", { pinned }),
  onRefresh: (handler: () => void) => listen("quota://updated", handler),
  onRefreshStatus: (handler: (event: { payload: RefreshStatus }) => void) =>
    listen("refresh://state", handler),
  onAccountsChanged: (handler: () => void) =>
    listen("accounts://changed", handler),
};
