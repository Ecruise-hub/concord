import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const spec = read("../../../docs/openapi.yaml");
const api = read("../src/api.ts");
const authApi = read("../src/auth-api.ts");

/** `/api/assets/:id` becomes `/api/assets/{id}`, the form OpenAPI paths use. */
const template = (path: string) => path.replace(/:([A-Za-z][A-Za-z0-9]*)/g, "{$1}");

/** Every route registered on `receiver` in a source file, under `prefix`. */
function routes(source: string, prefix: string, receiver: string): string[] {
  const re = new RegExp(`\\b${receiver}\\.(get|post|put|patch|delete)\\(\\s*"([^"]+)"`, "g");
  return [...source.matchAll(re)].map((m) => `${m[1].toUpperCase()} ${prefix}${template(m[2])}`);
}

/** The operations under `paths:`, with the method line that opens each one. */
function documented(yaml: string): string[] {
  const lines = yaml.split("\n");
  const start = lines.indexOf("paths:");
  expect(start).toBeGreaterThan(-1);
  const found: string[] = [];
  let path: string | undefined;
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break; // the next top-level key
    const at = /^ {2}(\/\S+):\s*$/.exec(line);
    if (at) {
      path = at[1];
      continue;
    }
    const method = /^ {4}(get|post|put|patch|delete):\s*$/.exec(line);
    if (method && path) found.push(`${method[1].toUpperCase()} ${path}`);
  }
  return found;
}

describe("docs/openapi.yaml", () => {
  it("is an OpenAPI 3.1 document", () => {
    expect(spec.startsWith("openapi: 3.1")).toBe(true);
  });

  it("describes every route the server registers, and nothing else", () => {
    const registered = [
      ...routes(api, "", "app"),
      ...routes(api, "/api", "priv"),
      ...routes(authApi, "/api/auth", "app"),
    ].sort();
    const described = documented(spec).sort();
    expect(described).toEqual(registered);
    expect(new Set(described).size).toBe(described.length);
  });

  it("keeps every operation inside /api and gives each a summary", () => {
    const paths = [...spec.matchAll(/^ {2}(\/\S+):\s*$/gm)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(path.startsWith("/api/")).toBe(true);
    expect(spec.match(/^\s{6}summary: /gm)?.length ?? 0).toBeGreaterThanOrEqual(documented(spec).length);
  });
});
