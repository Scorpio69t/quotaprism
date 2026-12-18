/**
 * Layout CSS-parse assertions (R1 review lock tests).
 *
 * jsdom has no layout engine — layout/size acceptance is verified by parsing
 * the stylesheet, never by DOM pixel measurement (see R1 test policy). Each
 * test pins one review finding to its prototype source.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const appCss = `${readFileSync(join(here, "styles.css"), "utf8")}\n${readFileSync(
  join(here, "styles", "tokens.css"),
  "utf8",
)}`;

const normalize = (value: string): string => value.trim().replace(/\s+/g, " ");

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

const { blocks, media } = parseCss(appCss);

function mediaBody(fragment: string): string {
  for (const [prelude, body] of media) {
    if (prelude.includes(fragment)) return body;
  }
  throw new Error(`missing media block: ${fragment}`);
}

test("F11: at 1020px the dashboard right column stacks below the main column", () => {
  const nested = parseCss(mediaBody("max-width: 1020px"));
  const grid = parseDeclarations(nested.blocks.get(".dash-grid") ?? "");
  expect(grid.get("grid-template-columns")).toBe("1fr");
});

test("F12: q-line keeps the prototype 112px | 1fr | 76px tracks", () => {
  const line = parseDeclarations(blocks.get(".q-line") ?? "");
  expect(line.get("grid-template-columns")).toBe("112px minmax(0, 1fr) 76px");
});

test("F13: at 1240px the value column merges into the quota line", () => {
  const nested = parseCss(mediaBody("max-width: 1240px"));
  for (const selector of [".row-val", ".row-go"]) {
    const rule = parseDeclarations(nested.blocks.get(selector) ?? "");
    expect(rule.get("display"), `${selector} hidden at compact`).toBe("none");
  }
  const qval = parseDeclarations(nested.blocks.get(".q-val") ?? "");
  expect(qval.get("display"), "q-val shown at compact").toBe("block");
  expect(qval.get("font-size")).toBe("17px");
  // …and it stays hidden at wide sizes
  const wide = parseDeclarations(blocks.get(".q-val") ?? "");
  expect(wide.get("display")).toBe("none");
});

/**
 * Source-ordered `display` rules for a target class, with cascade context
 * (R2 review lock: the F13 media-block check alone cannot see a later
 * unconditional rule overriding it — the effective value must be computed).
 */
type DisplayRule = {
  selector: string;
  display: string;
  spec: number;
  order: number;
  maxWidth: number | null;
};

function displayRulesFor(css: string, target: string): DisplayRule[] {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: DisplayRule[] = [];
  let order = 0;
  const process = (text: string, maxWidth: number | null): void => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open === -1) break;
      const selector = normalize(text.slice(i, open));
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth > 0) {
        const ch = text[j];
        if (ch === "{") depth += 1;
        else if (ch === "}") depth -= 1;
        j += 1;
      }
      const body = text.slice(open + 1, j - 1);
      if (selector.startsWith("@")) {
        const width = /max-width:\s*(\d+)px/.exec(selector);
        process(body, width ? Number(width[1]) : maxWidth);
      } else if (selector) {
        for (const part of selector.split(",").map(normalize)) {
          if (!part || !new RegExp(`\\.${target}\\b`).test(part)) continue;
          const display = /display:\s*([^;]+);/.exec(body);
          if (display) {
            out.push({
              selector: part,
              display: normalize(display[1]),
              spec: (part.match(/[.:#\[]/g) ?? []).length,
              order: (order += 1),
              maxWidth,
            });
          }
        }
      }
      i = j;
    }
  };
  process(noComments, null);
  return out;
}

function effectiveDisplay(rules: DisplayRule[], width: number): string | null {
  let winner: DisplayRule | null = null;
  for (const rule of rules) {
    if (rule.maxWidth !== null && width > rule.maxWidth) continue;
    if (
      !winner ||
      rule.spec > winner.spec ||
      (rule.spec === winner.spec && rule.order > winner.order)
    ) {
      winner = rule;
    }
  }
  return winner?.display ?? null;
}

test("F13/R2: the arrow column hides at <=1240px by cascade, not by source order", () => {
  // the R2 review finding: an unconditional .row-go rule placed after the
  // 1240px media block resurrects the button at compact sizes — the effective
  // (specificity + source order) value is what the browser applies
  const rules = displayRulesFor(appCss, "row-go");
  expect(rules.length).toBeGreaterThan(0);
  expect(effectiveDisplay(rules, 1200)).toBe("none");
  expect(effectiveDisplay(rules, 1240)).toBe("none");
  // wide sizes show the standalone arrow entry
  expect(effectiveDisplay(rules, 1440)).toBe("grid");
});

test("F23: value text never stacks per character and the meter track keeps its width", () => {
  expect(appCss).not.toMatch(/overflow-wrap:\s*anywhere/);
  const sub = parseDeclarations(blocks.get(".q-sub-text") ?? "");
  expect(sub.get("white-space")).toBe("nowrap");
  expect(sub.get("text-overflow")).toBe("ellipsis");
  const delta = parseDeclarations(blocks.get(".row-delta") ?? "");
  expect(delta.get("white-space")).toBe("nowrap");
  // the grid must fill its flex parent, or the 1fr meter track shrinks to 0
  const grid = parseDeclarations(blocks.get(".row-grid") ?? "");
  expect(grid.get("flex")).toBe("1");
  expect(grid.get("grid-template-columns")).toContain("minmax(0, 1fr)");
});

test("F24: dashboard columns share the prototype 14px gap", () => {
  const grid = parseDeclarations(blocks.get(".dash-grid") ?? "");
  expect(grid.get("gap")).toBe("14px");
  const main = parseDeclarations(blocks.get(".dash-main") ?? "");
  expect(main.get("gap")).toBe("14px");
});

test("F37: tray panel frame is 400x580 (panel window fills its viewport)", () => {
  const tray = parseDeclarations(blocks.get(".tray-panel") ?? "");
  expect(tray.get("width")).toBe("400px");
  expect(tray.get("height")).toBe("580px");
  const panelWindow = parseDeclarations(
    blocks.get(".app.panel .tray-panel") ?? "",
  );
  expect(panelWindow.get("width")).toBe("100%");
  expect(panelWindow.get("height")).toBe("100vh");
});

test("F26: modal action buttons are 36px tall", () => {
  const actions = parseDeclarations(blocks.get(".modal-actions .btn") ?? "");
  expect(actions.get("height")).toBe("36px");
});

/* ---------- R3 review locks (connect form gap + side-column breakpoints) ---------- */

/** Source-ordered `grid-template-columns` rules for an exact selector part. */
function columnRulesFor(css: string, target: string): DisplayRule[] {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: DisplayRule[] = [];
  let order = 0;
  const process = (text: string, maxWidth: number | null): void => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open === -1) break;
      const selector = normalize(text.slice(i, open));
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth > 0) {
        const ch = text[j];
        if (ch === "{") depth += 1;
        else if (ch === "}") depth -= 1;
        j += 1;
      }
      const body = text.slice(open + 1, j - 1);
      if (selector.startsWith("@")) {
        const width = /max-width:\s*(\d+)px/.exec(selector);
        process(body, width ? Number(width[1]) : maxWidth);
      } else if (selector) {
        for (const part of selector.split(",").map(normalize)) {
          if (part !== `.${target}`) continue;
          const columns = /grid-template-columns:\s*([^;]+);/.exec(body);
          if (columns) {
            out.push({
              selector: part,
              display: normalize(columns[1]),
              spec: (part.match(/[.:#\[]/g) ?? []).length,
              order: (order += 1),
              maxWidth,
            });
          }
        }
      }
      i = j;
    }
  };
  process(noComments, null);
  return out;
}

test("R3: the connect form stacks its fields at the prototype 14px gap", () => {
  // views.js:815 — display:flex;flex-direction:column;gap:14px
  const form = parseDeclarations(blocks.get(".connect-form") ?? "");
  expect(form.get("display")).toBe("flex");
  expect(form.get("flex-direction")).toBe("column");
  expect(form.get("gap")).toBe("14px");
});

test("R3: connect/detail side columns narrow to 300px at <=1240px and stack at <=1020px", () => {
  // prototype app.css:4093-4098 — .dash-grid,.detail-grid,.connect-grid 300px
  for (const target of ["connect-grid", "detail-grid"]) {
    const rules = columnRulesFor(appCss, target);
    expect(rules.length).toBeGreaterThan(0);
    expect(effectiveDisplay(rules, 1440)).toBe("minmax(0, 1fr) 336px");
    expect(effectiveDisplay(rules, 1240)).toBe("minmax(0, 1fr) 300px");
    expect(effectiveDisplay(rules, 1080)).toBe("minmax(0, 1fr) 300px");
    expect(effectiveDisplay(rules, 900)).toBe("1fr");
  }
});

test("R2: the detail top bar groups back + title at the left", () => {
  const group = parseDeclarations(blocks.get(".topbar-left") ?? "");
  expect(group.get("display")).toBe("flex");
  expect(group.get("gap")).toBe("12px");
});

/** CSS specificity of a class/element selector; :where() contributes nothing. */
function selectorSpecificity(selector: string): number {
  const light = selector.replace(/:where\([^()]*\)/g, "");
  const ids = (light.match(/#/g) ?? []).length;
  const classes = (light.match(/\./g) ?? []).length;
  const elements = (light.match(/[a-zA-Z][a-zA-Z0-9-]*/g) ?? []).length;
  return ids * 100 + classes * 10 + elements;
}

test("R2: colour chip variants outrank the detail-note chip rule", () => {
  // the note chip rule must stay at (0,1,0) via :where(), so .chip.green /
  // .chip.amber win by specificity — never by source order (R1/R2 cascade
  // lesson: .detail-note .chip used to clobber the green balance chip amber)
  const noteRule = ".detail-note :where(.chip)";
  expect(
    blocks.has(noteRule),
    "note chip rule must wrap .chip in :where()",
  ).toBe(true);
  const green = parseDeclarations(blocks.get(".chip.green") ?? "");
  expect(green.get("background")).toBe("var(--green-soft)");
  expect(green.get("color")).toBe("var(--green-text)");
  expect(selectorSpecificity(".chip.green")).toBeGreaterThan(
    selectorSpecificity(noteRule),
  );
  expect(selectorSpecificity(".chip.amber")).toBeGreaterThan(
    selectorSpecificity(noteRule),
  );
});

test("R5: meter bars grow transform-only with no layout jitter", () => {
  const fill = parseDeclarations(blocks.get(".meter-fill") ?? "");
  expect(fill.get("transform-origin")).toBe("left center");
  // growth is gsap scaleX on the fill — height/min-width are static sizing
  expect(fill.has("width")).toBe(false);
  expect(fill.has("transition")).toBe(false);
});

test("R5: press feedback stays an instant CSS scale", () => {
  const active = parseDeclarations(blocks.get(".btn:active") ?? "");
  expect(active.get("transform")).toBe("scale(0.97)");
  expect(active.has("transition")).toBe(false);
});

test("R5: the toast is driven by the motion entry alone", () => {
  // CSS keyframes win the cascade over GSAP inline styles (Cascading 4) and
  // used to silently replace the unified toastIn/toastOut tweens
  const toast = parseDeclarations(blocks.get(".toast") ?? "");
  expect(toast.has("animation")).toBe(false);
  const out = parseDeclarations(blocks.get(".toast--out") ?? "");
  expect(out.has("animation")).toBe(false);
  expect(appCss).not.toMatch(/@keyframes\s+toast-in/);
  expect(appCss).not.toMatch(/@keyframes\s+toast-out/);
});

test("polish: dot captions are two-line without ellipsis and row source tags stay whole", () => {
  const label = parseDeclarations(blocks.get(".dot-col-label") ?? "");
  expect(label.get("display")).toBe("flex");
  expect(label.get("flex-direction")).toBe("column");
  expect(label.has("text-overflow")).toBe(false);
  expect(label.has("overflow")).toBe(false);
  expect(
    parseDeclarations(blocks.get(".dot-col-window") ?? "").get("color"),
  ).toBe("rgba(255, 255, 255, 0.62)");
  const meta = parseDeclarations(blocks.get(".row-id > .row-meta") ?? "");
  expect(meta.get("display")).toBe("flex");
  const alias = parseDeclarations(blocks.get(".row-id .row-alias") ?? "");
  expect(alias.get("text-overflow")).toBe("ellipsis");
  const source = parseDeclarations(blocks.get(".row-id .src-tag") ?? "");
  expect(source.get("flex")).toBe("none");
  const vault = parseDeclarations(blocks.get(".vault-card") ?? "");
  expect(vault.has("flex")).toBe(false);
  const sideCard = parseDeclarations(blocks.get(".dash-side .card") ?? "");
  expect(sideCard.get("padding")).toBe("14px 16px");
});
