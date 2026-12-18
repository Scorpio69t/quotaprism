/**
 * Token anti-drift tests (slice S1-tokens).
 *
 * Compares the app token layer (apps/desktop/src/styles.css + styles/tokens.css)
 * against the design source of truth:
 *   - design/prototype-v3/css/app.css   :root / [data-theme] blocks and .mark-* gradients
 *   - design/prototype-v3/index.html    first #gBrand gradient stops (duplicate id follows; ignore)
 *
 * Values are compared after whitespace normalisation only — colour spelling and
 * case must stay character-identical to the design source ("逐字相等").
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..", "..");
const prototypeCssPath = join(
  repoRoot,
  "design",
  "prototype-v3",
  "css",
  "app.css",
);
const prototypeHtmlPath = join(
  repoRoot,
  "design",
  "prototype-v3",
  "index.html",
);
const appStylesPath = join(here, "styles.css");
const appTokensPath = join(here, "styles", "tokens.css");

const prototypeCss = readFileSync(prototypeCssPath, "utf8");
const prototypeHtml = readFileSync(prototypeHtmlPath, "utf8");
const appStylesCss = readFileSync(appStylesPath, "utf8");
const appTokensCss = readFileSync(appTokensPath, "utf8");

const normalize = (value: string): string => value.trim().replace(/\s+/g, " ");

/** Collect `--name: value` declarations from a declaration list. */
function customProperties(blockBody: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(blockBody)) !== null) {
    out.set(match[1], normalize(match[2]));
  }
  return out;
}

/**
 * Parse `selector { body }` blocks with brace matching (comments stripped).
 * Repeated selectors are concatenated so later declarations win, matching CSS cascade.
 * At-rules (`@media …`) go into `media` with their nested body intact.
 */
function parseCss(css: string): {
  blocks: Map<string, string>;
  media: Map<string, string>;
} {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = new Map<string, string>();
  const media = new Map<string, string>();
  let i = 0;
  const n = noComments.length;
  while (i < n) {
    const open = noComments.indexOf("{", i);
    if (open === -1) break;
    const selector = normalize(noComments.slice(i, open));
    let depth = 1;
    let j = open + 1;
    while (j < n && depth > 0) {
      const ch = noComments[j];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      j += 1;
    }
    const body = noComments.slice(open + 1, j - 1);
    if (selector.startsWith("@")) {
      const prev = media.get(selector);
      media.set(selector, prev === undefined ? body : `${prev}\n${body}`);
    } else if (selector) {
      for (const part of selector.split(",").map((s) => normalize(s))) {
        if (!part) continue;
        const prev = blocks.get(part);
        blocks.set(part, prev === undefined ? body : `${prev}\n${body}`);
      }
    }
    i = j;
  }
  return { blocks, media };
}

function parseDeclarations(body: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /([\w-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    out.set(match[1], normalize(match[2]));
  }
  return out;
}

/** App stylesheet = styles.css plus the styles/tokens.css it @imports. */
const appCss = `${appStylesCss}\n${appTokensCss}`;

const proto = parseCss(prototypeCss);
const app = parseCss(appCss);

const protoRoot = customProperties(proto.blocks.get(":root") ?? "");
const protoDark = customProperties(
  proto.blocks.get('[data-theme="dark"]') ?? "",
);
const protoLight = customProperties(
  proto.blocks.get('[data-theme="light"]') ?? "",
);
const appRoot = customProperties(app.blocks.get(":root") ?? "");
const appDark = customProperties(app.blocks.get('[data-theme="dark"]') ?? "");
const appLight = customProperties(app.blocks.get('[data-theme="light"]') ?? "");

function expectTokensMatch(
  label: string,
  source: Map<string, string>,
  target: Map<string, string>,
): void {
  // F3: an empty source must fail — a parse regression would otherwise make
  // every comparison vacuously pass
  expect(
    source.size,
    `${label}: prototype token block missing`,
  ).toBeGreaterThan(0);
  expect(target.size, `${label}: app token block missing`).toBeGreaterThan(0);
  for (const [name, value] of source) {
    expect(target.get(name), `${label}: ${name}`).toBe(value);
  }
}

test("shared :root tokens match design/prototype-v3/css/app.css:7-21 verbatim", () => {
  expect(protoRoot.size).toBeGreaterThan(0);
  expectTokensMatch(":root", protoRoot, appRoot);
  expect(appRoot.get("--hero-1")).toBe("#2f8df5");
  expect(appRoot.get("--hero-2")).toBe("#2452e0");
  expect(appRoot.get("--hero-3")).toBe("#201463");
  expect(appRoot.get("--ease")).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
});

test("dark theme tokens match design/prototype-v3/css/app.css:24-75 verbatim", () => {
  expectTokensMatch('[data-theme="dark"]', protoDark, appDark);
  expect(appDark.get("--shell")).toBe("#050506");
  expect(appDark.get("--surface")).toBe("#101113");
  expect(appDark.get("--brand")).toBe("#a78bfa");
  expect(appDark.get("--meter-fill")).toBe(
    "linear-gradient(90deg, #5b8fd6, #8fbdf5)",
  );
  expect(appDark.get("--focus-ring")).toBe("rgba(167, 139, 250, 0.6)");
});

test("light theme tokens match design/prototype-v3/css/app.css:78-129 verbatim", () => {
  expectTokensMatch('[data-theme="light"]', protoLight, appLight);
  expect(appLight.get("--shell")).toBe("#f6f6f7");
  expect(appLight.get("--surface")).toBe("#ffffff");
  expect(appLight.get("--brand")).toBe("#8b5cf6");
  expect(appLight.get("--meter-fill")).toBe(
    "linear-gradient(90deg, #3b6fc9, #6fa0e6)",
  );
  expect(appLight.get("--focus-ring")).toBe("rgba(139, 92, 246, 0.55)");
});

test("hero focal-card gradient tokens are shared across themes", () => {
  for (const theme of [appDark, appLight]) {
    // hero-1..3 live on :root (shared), themes must not override them
    expect(theme.has("--hero-1")).toBe(false);
    expect(theme.has("--hero-2")).toBe(false);
    expect(theme.has("--hero-3")).toBe(false);
  }
  expect(appRoot.get("--hero-1")).toBe(protoRoot.get("--hero-1"));
  expect(appRoot.get("--hero-2")).toBe(protoRoot.get("--hero-2"));
  expect(appRoot.get("--hero-3")).toBe(protoRoot.get("--hero-3"));
});

const markClasses = [
  "mark-atlas",
  "mark-nova",
  "mark-orbit",
  "mark-deepseek",
  "mark-openrouter",
] as const;

test("vendor mark gradients match design/prototype-v3/css/app.css:1307-1311 verbatim", () => {
  for (const name of markClasses) {
    const protoBody = proto.blocks.get(`.${name}`);
    const appBody = app.blocks.get(`.${name}`);
    expect(protoBody, `prototype .${name} missing`).toBeTruthy();
    expect(appBody, `app .${name} missing`).toBeTruthy();
    const protoBg = parseDeclarations(protoBody ?? "").get("background");
    const appBg = parseDeclarations(appBody ?? "").get("background");
    expect(appBg, `.${name} background`).toBe(protoBg);
    expect(appBg, `.${name} gradient shape`).toMatch(
      /^linear-gradient\(145deg, #[0-9a-f]{6}, #[0-9a-f]{6}\)$/,
    );
  }
  expect(
    parseDeclarations(app.blocks.get(".mark-atlas") ?? "").get("background"),
  ).toBe("linear-gradient(145deg, #5b8fd6, #2f5fa8)");
  expect(
    parseDeclarations(app.blocks.get(".mark-nova") ?? "").get("background"),
  ).toBe("linear-gradient(145deg, #f6b16b, #c2621c)");
  expect(
    parseDeclarations(app.blocks.get(".mark-orbit") ?? "").get("background"),
  ).toBe("linear-gradient(145deg, #6b7280, #3f444d)");
  expect(
    parseDeclarations(app.blocks.get(".mark-deepseek") ?? "").get("background"),
  ).toBe("linear-gradient(145deg, #8b5cf6, #6d28d9)");
  expect(
    parseDeclarations(app.blocks.get(".mark-openrouter") ?? "").get(
      "background",
    ),
  ).toBe("linear-gradient(145deg, #6366f1, #4338ca)");
});

test("provider-mark keeps a fallback plate that vendor marks override", () => {
  // Regression: marks must never render as transparent white text. Real account
  // ids are account-{uuid} and only .mark-* classes carry vendor gradients, so
  // the base rule has to declare a fallback background.
  const base = parseDeclarations(app.blocks.get(".provider-mark") ?? "");
  const fallback = base.get("background");
  expect(
    fallback,
    ".provider-mark must declare a fallback background",
  ).toBeTruthy();
  expect(fallback).toMatch(/^linear-gradient\(/);

  // The vendor rules must appear after the .provider-mark rule in source order
  // (equal specificity — later wins), or the fallback would override them.
  const baseIdx = appCss.indexOf(".provider-mark {");
  expect(baseIdx, ".provider-mark rule missing").toBeGreaterThanOrEqual(0);
  for (const name of markClasses) {
    const idx = appCss.indexOf(`.${name} {`);
    expect(idx, `.${name} rule missing`).toBeGreaterThan(baseIdx);
  }
});

/** First #gBrand stop colours in index.html (a duplicate id follows — browsers take the first). */
function firstGBrandStops(html: string): [string, string] {
  const gradientRe =
    /<linearGradient\b[^>]*\bid="gBrand"[^>]*>([\s\S]*?)<\/linearGradient>/g;
  const first = gradientRe.exec(html);
  expect(first, "gBrand gradient missing from index.html").toBeTruthy();
  const body = first?.[1] ?? "";
  const stopRe = /stop-color="([^"]+)"/g;
  const stops: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = stopRe.exec(body)) !== null) {
    stops.push(match[1]);
  }
  expect(stops.length, "gBrand must have two stops").toBeGreaterThanOrEqual(2);
  return [stops[0], stops[1]];
}

test("brand logo gradient matches first gBrand in design/prototype-v3/index.html:14-17", () => {
  const [from, to] = firstGBrandStops(prototypeHtml);
  expect(from).toBe("#2F8DF5");
  expect(to).toBe("#8B5CF6");
  expect(appRoot.get("--brand-logo-from")).toBe(from);
  expect(appRoot.get("--brand-logo-to")).toBe(to);
  const logo = appRoot.get("--brand-logo") ?? "";
  expect(logo).toContain(from);
  expect(logo).toContain(to);
});

test("type scale includes hero 64px and the <=1240px 52px step", () => {
  expect(appRoot.get("--fs-hero")).toBe("64px");
  expect(appRoot.get("--fs-hero-compact")).toBe("52px");
  expect(appRoot.get("--fs-topbar")).toBe("30px");
  expect(appRoot.get("--fs-section")).toBe("22px");
  expect(appRoot.get("--fs-row-value")).toBe("21px");
  expect(appRoot.get("--fs-body")).toBe("13px");
  expect(appRoot.get("--fs-meta")).toBe("10.5px");

  const heroRule = parseDeclarations(app.blocks.get(".hero-number") ?? "");
  expect(heroRule.get("font-size")).toBe("var(--fs-hero)");
  expect(heroRule.get("font-weight")).toBe("var(--fw-hero)");
  expect(heroRule.get("font-family")).toBe("var(--font-num)");

  // media map keys are the raw at-rule preludes, e.g. "@media (max-width: 1240px)"
  let narrow: string | undefined;
  for (const [prelude, body] of app.media) {
    if (
      prelude.includes("max-width: 1240px") ||
      prelude.includes("max-width:1240px")
    ) {
      narrow = body;
    }
  }
  expect(narrow, "missing max-width:1240px media block").toBeTruthy();
  const nested = parseCss(narrow ?? "");
  const heroNarrow = parseDeclarations(nested.blocks.get(".hero-number") ?? "");
  expect(heroNarrow.get("font-size")).toBe("var(--fs-hero-compact)");
});

test("focus-visible uses a 2px lavender ring with 2px offset", () => {
  const rule = parseDeclarations(app.blocks.get(":focus-visible") ?? "");
  expect(rule.get("outline")).toBe("2px solid var(--focus-ring)");
  expect(rule.get("outline-offset")).toBe("2px");
});

test("prefers-reduced-motion disables CSS transitions and animations", () => {
  let reduce: string | undefined;
  for (const [prelude, body] of app.media) {
    if (prelude.includes("prefers-reduced-motion")) {
      reduce = body;
    }
  }
  expect(reduce, "missing prefers-reduced-motion block").toBeTruthy();
  const body = reduce ?? "";
  expect(body).toMatch(/transition-duration:\s*0\.001ms\s*!important/);
  expect(body).toMatch(/animation-duration:\s*0\.001ms\s*!important/);
});

test("primary button palette is white/black in dark and inverted in light", () => {
  expect(appDark.get("--primary-bg")).toBe("#ffffff");
  expect(appDark.get("--primary-text")).toBe("#0a0a0b");
  expect(appLight.get("--primary-bg")).toBe("#15161a");
  expect(appLight.get("--primary-text")).toBe("#ffffff");
  const btn = parseDeclarations(app.blocks.get(".btn-primary") ?? "");
  expect(btn.get("background")).toBe("var(--primary-bg)");
  expect(btn.get("color")).toBe("var(--primary-text)");
});

test("mark gradients and the fallback plate live in styles/tokens.css (F2)", () => {
  // The anti-drift source of truth for the marks is the token layer — the
  // values must equal design/prototype-v3/css/app.css:1307-1311 verbatim.
  const tokenLayer = parseCss(appTokensCss);
  for (const name of [...markClasses, "provider-mark"]) {
    const body = tokenLayer.blocks.get(`.${name}`);
    expect(body, `.${name} must be defined in styles/tokens.css`).toBeTruthy();
  }
  expect(
    parseDeclarations(tokenLayer.blocks.get(".provider-mark") ?? "").get(
      "background",
    ),
  ).toBe("linear-gradient(145deg, #3a3f4a, #1c1f26)");
  for (const name of markClasses) {
    const appBg = parseDeclarations(
      tokenLayer.blocks.get(`.${name}`) ?? "",
    ).get("background");
    const protoBg = parseDeclarations(proto.blocks.get(`.${name}`) ?? "").get(
      "background",
    );
    expect(appBg, `.${name} literal`).toBe(protoBg);
    expect(appBg, `.${name} literal`).toMatch(
      /^linear-gradient\(145deg, #[0-9a-f]{6}, #[0-9a-f]{6}\)$/,
    );
  }
});

test("glass surfaces keep a blur and prefers-reduced-transparency turns it off (F4)", () => {
  for (const selector of [".popover", ".vault-card", ".toast"]) {
    const rule = parseDeclarations(app.blocks.get(selector) ?? "");
    const blur = rule.get("backdrop-filter");
    expect(blur, `${selector} backdrop-filter`).toMatch(/^blur\(/);
    expect(blur, `${selector} saturate`).toContain("saturate(");
  }
  let reduce: string | undefined;
  for (const [prelude, body] of app.media) {
    if (prelude.includes("prefers-reduced-transparency")) {
      reduce = body;
    }
  }
  expect(reduce, "missing prefers-reduced-transparency block").toBeTruthy();
  const nested = parseCss(reduce ?? "");
  for (const selector of [
    ".vault-card",
    ".toast",
    ".modal-scrim",
    ".popover",
  ]) {
    const rule = parseDeclarations(nested.blocks.get(selector) ?? "");
    expect(rule.get("backdrop-filter"), `${selector} reduced`).toBe("none");
    expect(rule.get("-webkit-backdrop-filter"), `${selector} reduced`).toBe(
      "none",
    );
  }
});

test("segmented track uses the prototype translucent fills (F5)", () => {
  const seg = parseDeclarations(app.blocks.get(".segmented") ?? "");
  expect(seg.get("background")).toBe("rgba(0, 0, 0, 0.25)");
  const light = parseDeclarations(
    app.blocks.get('[data-theme="light"] .segmented') ?? "",
  );
  expect(light.get("background")).toBe("rgba(255, 255, 255, 0.55)");
});

test("prefers-contrast: more borders cover the modal card too (F28)", () => {
  let more: string | undefined;
  for (const [prelude, body] of app.media) {
    if (prelude.includes("prefers-contrast: more")) {
      more = body;
    }
  }
  expect(more, "missing prefers-contrast: more block").toBeTruthy();
  const nested = parseCss(more ?? "");
  const rule = nested.blocks.get(".modal-card");
  expect(rule, ".modal-card missing from the contrast list").toBeTruthy();
  expect(parseDeclarations(rule ?? "").get("border-width")).toBe("2px");
});
