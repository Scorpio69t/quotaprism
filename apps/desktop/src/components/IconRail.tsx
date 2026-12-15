import { useState } from "react";
import {
  KeyRound,
  LayoutGrid,
  PanelLeft,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { t, type Language } from "../i18n";
import { Popover } from "./Popover";

export type ShellView = "overview" | "connect" | "tray" | "settings";

type IconRailProps = {
  view: ShellView;
  onViewChange: (view: ShellView) => void;
  language: Language;
};

/** Brand logo mark — gBrand gradient (design/prototype-v3/index.html:14-17). */
function BrandGauge() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="brand-gauge"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="gBrand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2F8DF5" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <path
        d="m12 14 4-4"
        fill="none"
        stroke="url(#gBrand)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.34 19a10 10 0 1 1 17.32 0"
        fill="none"
        stroke="url(#gBrand)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * 76px icon rail (DESIGN.md:55): brand gauge, four primary navigation buttons
 * (aria-current on the active one) and the bottom "local-first" shield button
 * with an explanatory popover.
 */
export function IconRail({ view, onViewChange, language }: IconRailProps) {
  const [noteOpen, setNoteOpen] = useState(false);
  const items: Array<{
    id: ShellView;
    label: string;
    icon: typeof LayoutGrid;
  }> = [
    {
      id: "overview",
      label: t(language, "总览", "Overview"),
      icon: LayoutGrid,
    },
    {
      id: "connect",
      label: t(language, "连接账户", "Connect account"),
      icon: KeyRound,
    },
    {
      id: "tray",
      label: t(language, "托盘面板", "Tray panel"),
      icon: PanelLeft,
    },
    {
      id: "settings",
      label: t(language, "设置", "Settings"),
      icon: SlidersHorizontal,
    },
  ];
  return (
    <aside className="rail">
      <div className="rail-logo" aria-hidden="true">
        <BrandGauge />
      </div>
      <nav
        className="rail-nav"
        aria-label={t(language, "主导航", "Primary navigation")}
      >
        {items.map((item) => {
          const active = view === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={active ? "rail-btn active" : "rail-btn"}
              aria-label={item.label}
              title={item.label}
              aria-current={active ? "page" : undefined}
              onClick={() => onViewChange(item.id)}
            >
              <Icon size={20} aria-hidden="true" />
            </button>
          );
        })}
      </nav>
      <div className="rail-bottom">
        <Popover
          label={t(language, "本地优先状态", "Local-first status")}
          open={noteOpen}
          onOpenChange={setNoteOpen}
          trigger={
            <button
              type="button"
              className="rail-avatar"
              aria-label={t(language, "本地优先状态", "Local-first status")}
              title={t(
                language,
                "本地优先 · 数据仅存本机",
                "Local-first · data stays on device",
              )}
            >
              <ShieldCheck size={18} aria-hidden="true" />
            </button>
          }
        >
          <h3>{t(language, "本地优先", "Private by design")}</h3>
          <p className="popover-text">
            {t(
              language,
              "数据保存在本机；凭据保存在系统凭据库。已连接账户仅向官方 API 请求数据。",
              "Data is stored locally; credentials stay in your system credential store. Connected accounts request data from the official API only.",
            )}
          </p>
        </Popover>
      </div>
    </aside>
  );
}
