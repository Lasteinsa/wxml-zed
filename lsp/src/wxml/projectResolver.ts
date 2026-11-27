import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export interface SymbolLoc {
  name: string;
  uri: string;
  line: number;
  column: number;
  detail?: string;
}

export interface CustomComponentInfo {
  tagName: string;
  targetBase: string;
  wxmlUri?: string;
  scriptUri?: string;
  properties: SymbolLoc[];
}

const MAX_READ_BYTES = 512 * 1024;

const safeReadFile = (filePath: string): string | null => {
  try {
    if (!existsSync(filePath)) return null;
    const content = readFileSync(filePath, 'utf8');
    return content.length <= MAX_READ_BYTES ? content : null;
  } catch {
    return null;
  }
};

export const uriToPath = (uri: string): string | null => {
  try {
    return uri.startsWith('file://') ? fileURLToPath(uri) : null;
  } catch {
    return null;
  }
};

export const pathToUri = (filePath: string): string => pathToFileURL(filePath).href;

export const findMiniProgramRoot = (filePath: string): string => {
  let current = dirname(filePath);
  for (let depth = 0; depth < 10; depth += 1) {
    if (existsSync(join(current, 'app.json'))) {
      return current;
    }
    const srcCandidate = join(current, 'src', 'app.json');
    if (existsSync(srcCandidate)) {
      return join(current, 'src');
    }
    if (existsSync(join(current, 'project.config.json'))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return dirname(filePath);
};

const stripExtension = (filePath: string): string => {
  const ext = extname(filePath);
  return ext ? filePath.slice(0, -ext.length) : filePath;
};

export const findExistingWithExts = (
  basePathWithoutExt: string,
  exts: readonly string[],
): string | null => {
  for (const ext of exts) {
    const direct = `${basePathWithoutExt}${ext}`;
    if (existsSync(direct)) return direct;
  }
  for (const ext of exts) {
    const indexed = join(basePathWithoutExt, `index${ext}`);
    if (existsSync(indexed)) return indexed;
  }
  return null;
};

export const resolveRelativeAssetPath = (
  fromFilePath: string,
  specifier: string,
  appRoot: string,
): string | null => {
  if (!specifier || specifier.startsWith('http://') || specifier.startsWith('https://')) {
    return null;
  }
  const clean = specifier.replace(/['"]/g, '').trim();
  if (!clean) return null;
  return clean.startsWith('/')
    ? resolve(appRoot, clean.slice(1))
    : resolve(dirname(fromFilePath), clean);
};

const parseUsingComponentsFromJson = (jsonPath: string): Record<string, string> => {
  const raw = safeReadFile(jsonPath);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { usingComponents?: Record<string, string> };
    return parsed.usingComponents && typeof parsed.usingComponents === 'object'
      ? parsed.usingComponents
      : {};
  } catch {
    return {};
  }
};

const extractScriptProperties = (scriptPath: string): SymbolLoc[] => {
  const raw = safeReadFile(scriptPath);
  if (!raw) return [];
  const propsIdx = raw.search(/\bproperties\s*:\s*\{/);
  if (propsIdx < 0) return [];

  const sliceStart = raw.indexOf('{', propsIdx);
  let depth = 0;
  let sliceEnd = raw.length;
  for (let i = sliceStart; i < raw.length; i += 1) {
    if (raw[i] === '{') depth += 1;
    else if (raw[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        sliceEnd = i + 1;
        break;
      }
    }
  }

  const block = raw.slice(sliceStart, sliceEnd);
  const uri = pathToUri(scriptPath);
  const baseLine = raw.slice(0, sliceStart).split('\n').length - 1;
  const results: SymbolLoc[] = [];
  const lines = block.split('\n');
  let braceDepth = 0;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (braceDepth === 1) {
      const m = line.match(/^\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/);
      if (m) {
        results.push({
          name: m[1],
          uri,
          line: baseLine + idx,
          column: line.indexOf(m[1]),
          detail: line.trim(),
        });
      }
    }
    for (const ch of line) {
      if (ch === '{') braceDepth += 1;
      else if (ch === '}') braceDepth -= 1;
    }
  }
  return results;
};

export const resolveCustomComponents = (wxmlPath: string): Map<string, CustomComponentInfo> => {
  const appRoot = findMiniProgramRoot(wxmlPath);
  const basePath = stripExtension(wxmlPath);
  const globalMap = parseUsingComponentsFromJson(join(appRoot, 'app.json'));
  const localMap = parseUsingComponentsFromJson(`${basePath}.json`);
  const merged: Array<[string, string, string]> = [
    ...Object.entries(globalMap).map(([k, v]): [string, string, string] => [k, v, join(appRoot, 'app.json')]),
    ...Object.entries(localMap).map(([k, v]): [string, string, string] => [k, v, `${basePath}.json`]),
  ];

  const out = new Map<string, CustomComponentInfo>();
  for (const [tagName, spec, ownerJsonPath] of merged) {
    const resolvedBase = resolveRelativeAssetPath(ownerJsonPath, spec, appRoot);
    if (!resolvedBase) continue;
    const baseNoExt = stripExtension(resolvedBase);
    const wxmlFile = findExistingWithExts(baseNoExt, ['.wxml']);
    const scriptFile = findExistingWithExts(baseNoExt, ['.ts', '.js']);
    out.set(tagName, {
      tagName,
      targetBase: baseNoExt,
      wxmlUri: wxmlFile ? pathToUri(wxmlFile) : undefined,
      scriptUri: scriptFile ? pathToUri(scriptFile) : undefined,
      properties: scriptFile ? extractScriptProperties(scriptFile) : [],
    });
  }
  return out;
};

export const extractScriptSymbols = (wxmlPath: string): {
  methods: SymbolLoc[];
  dataFields: SymbolLoc[];
} => {
  const scriptPath = findExistingWithExts(stripExtension(wxmlPath), ['.ts', '.js']);
  if (!scriptPath) return { methods: [], dataFields: [] };
  const raw = safeReadFile(scriptPath);
  if (!raw) return { methods: [], dataFields: [] };

  const uri = pathToUri(scriptPath);
  const lines = raw.split('\n');
  const methods: SymbolLoc[] = [];
  const dataFields: SymbolLoc[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const methodMatch = line.match(
      /^\s{2,6}(?:async\s+)?([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\([^)]*\)\s*(?::\s*[^=>{]+)?\{/,
    );
    if (
      methodMatch &&
      !['if', 'for', 'while', 'switch', 'catch', 'constructor', 'onLoad', 'onShow', 'onHide', 'onUnload', 'onReady'].includes(
        methodMatch[1],
      ) &&
      !seen.has(`m:${methodMatch[1]}`)
    ) {
      seen.add(`m:${methodMatch[1]}`);
      methods.push({
        name: methodMatch[1],
        uri,
        line: i,
        column: line.indexOf(methodMatch[1]),
        detail: line.trim(),
      });
    }

    const propMatch = line.match(/^\s{4,8}([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/);
    if (propMatch && !seen.has(`d:${propMatch[1]}`)) {
      seen.add(`d:${propMatch[1]}`);
      dataFields.push({
        name: propMatch[1],
        uri,
        line: i,
        column: line.indexOf(propMatch[1]),
        detail: line.trim(),
      });
    }
  }
  return { methods, dataFields };
};

export const collectWxssClasses = (wxmlPath: string): SymbolLoc[] => {
  const appRoot = findMiniProgramRoot(wxmlPath);
  const basePath = stripExtension(wxmlPath);
  const queue = [
    `${basePath}.wxss`,
    join(appRoot, 'app.wxss'),
    join(appRoot, 'app.css'),
  ];
  const visited = new Set<string>();
  const classes: SymbolLoc[] = [];
  const seenNames = new Set<string>();

  while (queue.length > 0) {
    const file = queue.shift()!;
    if (visited.has(file)) continue;
    visited.add(file);
    const content = safeReadFile(file);
    if (!content) continue;
    const uri = pathToUri(file);
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const importMatch = line.match(/@import\s+['"]([^'"]+)['"]/);
      if (importMatch) {
        const imported = resolveRelativeAssetPath(file, importMatch[1], appRoot);
        if (imported) queue.push(imported);
      }

      const classRegex = /\.([a-zA-Z_][a-zA-Z0-9_-]*)/g;
      for (const m of line.matchAll(classRegex)) {
        const name = m[1];
        if (seenNames.has(name)) continue;
        seenNames.add(name);
        classes.push({
          name,
          uri,
          line: i,
          column: (m.index ?? 0) + 1,
          detail: line.trim(),
        });
      }
    }
  }
  return classes;
};
