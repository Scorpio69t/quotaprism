/**
 * Minimal ambient types for the Node APIs used by src/tokens.test.ts.
 * The desktop package intentionally ships without @types/node (DOM-only app);
 * this shim covers the filesystem reads the anti-drift test needs at compile time.
 */
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function readdirSync(path: string): string[];
  export function statSync(path: string): { isDirectory(): boolean };
}

declare module "node:path" {
  export function dirname(path: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
