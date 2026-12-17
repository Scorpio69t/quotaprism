import { copy, pick, type Language } from "../i18n";

const DOT_COLS = 6;
const DOT_ROWS = 8;
export const DOT_COUNT = DOT_COLS * DOT_ROWS;

/** Lit dots for a percentage: round(pct / 100 * 48), clamped to 0..48. */
export function litDotCount(value: number | null): number {
  if (value === null) return 0;
  const share = Math.max(0, Math.min(100, value)) / 100;
  return Math.round(share * DOT_COUNT);
}

export type DotColumn = {
  key: string;
  /** Two-line column caption: short window label over short provider name. */
  windowLabel: string;
  providerLabel: string;
  value: number | null;
  low: boolean;
  focus: boolean;
};

/**
 * Dot-matrix window chart (views.js:181-204): one 6×8 column per window, dots
 * light bottom-up (~2.1% each), value on top, short label below. Low columns
 * use the amber meter gradient, unknown columns stay unlit gray, the focus
 * column gets a bright edge.
 */
export function DotChart({
  columns,
  language,
}: {
  columns: DotColumn[];
  language: Language;
}) {
  return (
    <div
      className="dot-chart"
      role="img"
      aria-label={pick(copy.window_quota_dot_chart, language)}
    >
      {columns.map((column) => {
        const onCount = litDotCount(column.value);
        // 48 direct children in visual order (top row first); lighting counts
        // from the bottom-left (views.js:181-204).
        const dots = [];
        for (let visualRow = 0; visualRow < DOT_ROWS; visualRow += 1) {
          const row = DOT_ROWS - 1 - visualRow;
          for (let col = 0; col < DOT_COLS; col += 1) {
            const index = row * DOT_COLS + col; // 0 = bottom-left
            const on = column.value !== null && index < onCount;
            dots.push(
              <span key={`${row}-${col}`} className={on ? "dot on" : "dot"} />,
            );
          }
        }
        return (
          <div
            key={column.key}
            className={[
              "dot-col",
              column.low ? "is-low" : "",
              column.value === null ? "is-unknown" : "",
              column.focus ? "is-focus" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span className="dot-col-val num">
              {column.value === null ? (
                "—"
              ) : (
                <>
                  <span>{Math.round(column.value)}</span>
                  <span className="pct">%</span>
                </>
              )}
            </span>
            <div className="dot-stack" aria-hidden="true">
              {dots}
            </div>
            <span
              className="dot-col-label"
              title={`${column.windowLabel} · ${column.providerLabel}`}
            >
              <span className="dot-col-window">{column.windowLabel}</span>
              <span className="dot-col-provider">{column.providerLabel}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
