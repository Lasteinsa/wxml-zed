import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  CSSFormatConfiguration,
  getCSSLanguageService,
  newCSSDataProvider,
  Stylesheet,
} from 'vscode-css-languageservice';
import {
  ColorInformation,
  ColorPresentation,
  CompletionItem,
  CompletionItemKind,
  Diagnostic,
  DiagnosticSeverity,
  DocumentSymbol,
  Hover,
  Location,
  MarkupKind,
  Position,
  Range,
  TextEdit,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { findMiniProgramRoot, pathToUri, resolveRelativeAssetPath, uriToPath } from '../wxml/projectResolver';

const WXSS_CUSTOM_DATA = newCSSDataProvider({
  version: 1.1,
  atDirectives: [
    { name: '@apply', description: 'Tailwind CSS utility composition directive.' },
    { name: '@theme', description: 'Tailwind CSS v4 theme token block.' },
    { name: '@source', description: 'Tailwind CSS v4 content source directive.' },
    { name: '@utility', description: 'Tailwind CSS v4 custom utility directive.' },
    { name: '@custom-variant', description: 'Tailwind CSS v4 custom variant directive.' },
  ],
  properties: [
    { name: 'rpx', description: 'WeChat Mini Program responsive pixel unit (750rpx = full screen width).' },
  ],
});

const cssService = getCSSLanguageService({
  customDataProviders: [WXSS_CUSTOM_DATA],
});

const IGNORED_TAILWIND_DIAGNOSTICS = /@(theme|apply|source|utility|custom-variant)\b/;

const parseSheet = (doc: TextDocument): Stylesheet => cssService.parseStylesheet(doc);

export const provideWxssDiagnostics = (doc: TextDocument): Diagnostic[] => {
  const sheet = parseSheet(doc);
  const raw = cssService.doValidation(doc, sheet);
  const text = doc.getText();
  const wxssPath = uriToPath(doc.uri);

  const filtered = raw.filter((diag) => {
    const start = doc.offsetAt(diag.range.start);
    const end = doc.offsetAt(diag.range.end);
    const snippet = text.slice(Math.max(0, start - 16), Math.min(text.length, end + 8));
    if (/\d+(?:\.\d+)?rpx\b/i.test(snippet) && /unknown unit|unexpected|expected/i.test(diag.message)) {
      return false;
    }
    if (IGNORED_TAILWIND_DIAGNOSTICS.test(snippet)) {
      return false;
    }
    return true;
  });

  if (wxssPath) {
    const appRoot = findMiniProgramRoot(wxssPath);
    const importRegex = /@import\s+['"]([^'"]+)['"]\s*;/g;
    for (const match of text.matchAll(importRegex)) {
      const target = match[1];
      const resolved = resolveRelativeAssetPath(wxssPath, target, appRoot)
        ?? resolve(dirname(wxssPath), target);
      if (!existsSync(resolved) && !existsSync(`${resolved}.wxss`)) {
        const offset = match.index ?? 0;
        filtered.push({
          severity: DiagnosticSeverity.Error,
          range: Range.create(doc.positionAt(offset), doc.positionAt(offset + match[0].length)),
          source: 'wxss-lsp',
          message: `Imported stylesheet not found: "${target}".`,
        });
      }
    }
  }

  return filtered;
};

export const provideWxssCompletions = (
  doc: TextDocument,
  position: Position,
): CompletionItem[] => {
  const sheet = parseSheet(doc);
  const list = cssService.doComplete(doc, position, sheet);
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0)),
  );
  const items = list.items;
  if (/\d+(?:\.\d+)?[a-zA-Z]*$/.test(line.slice(0, position.character))) {
    return [
      {
        label: 'rpx',
        kind: CompletionItemKind.Unit,
        detail: 'WeChat responsive pixel (1rpx = 0.5px @ 375px screen)',
      },
      ...items,
    ];
  }
  return items;
};

export const provideWxssHover = (doc: TextDocument, position: Position): Hover | null => {
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0)),
  );
  const rpxRegex = /(-?\d+(?:\.\d+)?)rpx\b/g;
  for (const match of line.matchAll(rpxRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (position.character >= start && position.character <= end) {
      const rpxVal = Number(match[1]);
      const pxVal = (rpxVal / 2).toFixed(rpxVal % 2 === 0 ? 0 : 1);
      return {
        contents: {
          kind: MarkupKind.Markdown,
          value: `\`${match[0]}\` -> **${pxVal}px** on a 375px (iPhone 750rpx) screen`,
        },
        range: Range.create(position.line, start, position.line, end),
      };
    }
  }

  const sheet = parseSheet(doc);
  return cssService.doHover(doc, position, sheet);
};

export const provideWxssDefinition = (
  doc: TextDocument,
  position: Position,
): Location | null => {
  const wxssPath = uriToPath(doc.uri);
  if (!wxssPath) return null;
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0)),
  );
  const match = line.match(/@import\s+['"]([^'"]+)['"]/);
  if (!match) return null;

  const target = resolveRelativeAssetPath(wxssPath, match[1], findMiniProgramRoot(wxssPath));
  if (!target) return null;
  const resolved = existsSync(target)
    ? target
    : existsSync(`${target}.wxss`)
      ? `${target}.wxss`
      : null;
  if (!resolved) return null;
  return Location.create(pathToUri(resolved), Range.create(0, 0, 0, 0));
};

export const provideWxssColors = (doc: TextDocument): ColorInformation[] =>
  cssService.findDocumentColors(doc, parseSheet(doc));

export const provideWxssColorPresentations = (
  doc: TextDocument,
  color: ColorInformation['color'],
  range: Range,
): ColorPresentation[] =>
  cssService.getColorPresentations(doc, parseSheet(doc), color, range);

export const provideWxssSymbols = (doc: TextDocument): DocumentSymbol[] =>
  cssService.findDocumentSymbols2(doc, parseSheet(doc));

export const provideWxssFormat = (
  doc: TextDocument,
  range: Range,
  options: CSSFormatConfiguration,
): TextEdit[] => cssService.format(doc, range, options);
