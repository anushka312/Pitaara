import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

export const REPO_ROOT = path.resolve(import.meta.dirname, "..");

/**
 * Loads .env.local into process.env (without overwriting existing env vars).
 */
export function loadEnvLocal() {
  const envPath = path.join(REPO_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return false;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = value;
    }
  }
  return true;
}

const moduleCache = new Map();
const nodeRequire = createRequire(import.meta.url);

function resolveTsPath(specifier, fromDir) {
  let target;
  if (specifier.startsWith("@/")) {
    target = path.join(REPO_ROOT, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    target = path.resolve(fromDir, specifier);
  } else {
    return null;
  }

  for (const candidate of [
    target,
    `${target}.ts`,
    `${target}.tsx`,
    path.join(target, "index.ts"),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

/**
 * Loads a TypeScript module from the repo using the installed `typescript` compiler.
 * Stubs `server-only` so server helpers can be unit-tested in Node with mocked fetch().
 */
export function loadTsModule(relativePath) {
  const fullPath = path.isAbsolute(relativePath)
    ? relativePath
    : path.join(REPO_ROOT, relativePath);

  if (moduleCache.has(fullPath)) {
    return moduleCache.get(fullPath).exports;
  }

  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: fullPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      strict: true,
    },
  });

  const mod = { exports: {} };
  moduleCache.set(fullPath, mod);

  const localRequire = (specifier) => {
    if (specifier === "server-only") return {};
    const resolved = resolveTsPath(specifier, path.dirname(fullPath));
    if (resolved) return loadTsModule(resolved);
    return nodeRequire(specifier);
  };

  const wrapped = vm.runInThisContext(
    `(function (exports, require, module, __filename, __dirname) { ${outputText}\n})`,
    { filename: fullPath }
  );
  wrapped(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

export function createTestRunner(stageTitle) {
  const results = [];
  console.log(`\n=== ${stageTitle} ===`);

  async function test(name, fn) {
    try {
      await fn();
      results.push({ name, status: "PASS" });
      console.log(`  PASS  ${name}`);
    } catch (error) {
      results.push({ name, status: "FAIL", error });
      console.log(`  FAIL  ${name}`);
      console.log(`        ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function skip(name, reason) {
    results.push({ name, status: "SKIP", reason });
    console.log(`  SKIP  ${name} (${reason})`);
  }

  function finish() {
    const passed = results.filter((r) => r.status === "PASS").length;
    const failed = results.filter((r) => r.status === "FAIL").length;
    const skipped = results.filter((r) => r.status === "SKIP").length;
    console.log(`Summary: ${passed} passed, ${failed} failed, ${skipped} skipped`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  }

  return { test, skip, finish };
}

export function hasSarvamKey() {
  return Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim());
}

export function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}
