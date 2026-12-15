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
