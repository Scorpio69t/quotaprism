import { copy, pick, type Language } from "../i18n";

/**
 * Loading skeleton (states page): role=status with the loading text for
 * assistive tech, blocks sized like the hero card and account rows so the
 * layout does not jump when data lands.
 */
export function Skeleton({ language }: { language: Language }) {
  return (
    <div
      className="skeleton-blocks"
      role="status"
      aria-label={pick(copy.loading, language)}
    >
      <span className="sr-only">{pick(copy.loading, language)}</span>
      <div className="skel-hero skel" />
      <div className="skel-row skel" />
      <div className="skel-row skel" />
      <div className="skel-row skel" />
    </div>
  );
}
