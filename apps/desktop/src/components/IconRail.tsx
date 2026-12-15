import {
  KeyRound,
  LayoutGrid,
  PanelLeft,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { copy, pick, type Language } from "../i18n";

export type ShellView = "overview" | "connect" | "tray" | "settings";

type IconRailProps = {
  view: ShellView;
  onViewChange: (view: ShellView) => void;
  language: Language;
  /** F6: the local-first note is a toast (views.js show-local-note), never a
   * popover — the rail sits inside .app-window where overflow clips a dropdown. */
  onToast: (message: string) => void;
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
 * (aria-current on the active one) and the bottom "local-first" shield button.
 * The shield explains itself with a toast (F6, prototype app.js:486-488).
 */
export function IconRail({
  view,
  onViewChange,
  language,
  onToast,
}: IconRailProps) {
  const items: Array<{
    id: ShellView;
    label: string;
    icon: typeof LayoutGrid;
  }> = [
    {
      id: "overview",
      label: pick(copy.overview, language),
      icon: LayoutGrid,
    },
    {
      id: "connect",
      label: pick(copy.connect_account, language),
      icon: KeyRound,
    },
    {
      id: "tray",
      label: pick(copy.tray_panel, language),
      icon: PanelLeft,
    },
    {
      id: "settings",
      label: pick(copy.settings, language),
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
        aria-label={pick(copy.primary_navigation, language)}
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
        <button
          type="button"
          className="rail-avatar"
          aria-label={pick(copy.local_first_status, language)}
          title={pick(copy.local_first_data_stays_on_device, language)}
          onClick={() =>
            onToast(
              pick(copy.data_is_stored_locally_credentials_stay_in_y, language),
            )
          }
        >
          <ShieldCheck size={18} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
