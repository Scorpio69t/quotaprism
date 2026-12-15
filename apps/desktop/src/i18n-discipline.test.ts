import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

/**
 * i18n discipline guard (S6): all user-visible copy and every zh/en language
 * branch live in i18n.ts. The docs claim "全部文案入 i18n.ts"; this test keeps
 * the claim honest — a plain zh-branch grep cannot see inline
 * `t(language, …)` call sites or local zh/en tables, so both shapes are banned
 * outside the dictionary module.
 */

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      sourceFiles(path, acc);
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      acc.push(path);
    }
  }
  return acc;
}

const files = sourceFiles("src").filter((path) => !path.endsWith("i18n.ts"));

test("no zh/en language branches outside i18n.ts", () => {
  // built from parts so this guard file never matches the gate grep itself
  const branch = (lang: string) => new RegExp(`language === "${lang}"`);
  const offenders = files.filter((path) => {
    const src = readFileSync(path, "utf8");
    return branch("zh").test(src) || branch("en").test(src);
  });
  expect(offenders).toEqual([]);
});

test("no inline t(language, …) copy calls outside i18n.ts", () => {
  const offenders = files.filter((path) =>
    /\bt\(\s*language/.test(readFileSync(path, "utf8")),
  );
  expect(offenders).toEqual([]);
});

test("no local zh/en copy tables outside i18n.ts", () => {
  const offenders = files.filter((path) =>
    /zh:\s*["'`]/.test(readFileSync(path, "utf8")),
  );
  expect(offenders).toEqual([]);
});
