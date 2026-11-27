import { existsSync } from 'node:fs';
import {
  CompletionItem,
  CompletionItemKind,
  Diagnostic,
  DiagnosticSeverity,
  Hover,
  InsertTextFormat,
  Location,
  MarkupKind,
  Position,
  Range,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import {
  COMMON_WXML_ATTRS,
  findAttrSpec,
  findTagSpec,
  NATIVE_WXML_TAGS,
} from './catalog';
import {
  findLastUnquotedLtGt,
  getWordAt,
  tokenizeWxmlTags,
} from './parser';
import {
  collectWxssClasses,
  type CustomComponentInfo,
  extractScriptSymbols,
  findMiniProgramRoot,
  pathToUri,
  resolveCustomComponents,
  resolveRelativeAssetPath,
  uriToPath,
} from './projectResolver';

interface OpenTagContext {
  kind: 'tag-name' | 'attr-name' | 'attr-value';
  tagName: string;
  attrName?: string;
}

const detectTagContext = (textBeforeCursor: string): OpenTagContext | null => {
  const { lastLt, lastGt } = findLastUnquotedLtGt(textBeforeCursor);
  if (lastLt < 0 || lastGt > lastLt) return null;

  const snippet = textBeforeCursor.slice(lastLt + 1);
  if (snippet.startsWith('!') || snippet.startsWith('/')) return null;

  const tagMatch = snippet.match(/^([a-zA-Z0-9_-]*)$/);
  if (tagMatch) {
    return { kind: 'tag-name', tagName: tagMatch[1] };
  }

  const nameMatch = snippet.match(/^([a-zA-Z0-9_-]+)/);
  if (!nameMatch) return null;
  const tagName = nameMatch[1];

  const attrValMatch = snippet.match(/([a-zA-Z0-9_:-]+)\s*=\s*["'][^"']*$/);
  if (attrValMatch) {
    return { kind: 'attr-value', tagName, attrName: attrValMatch[1] };
  }
  return { kind: 'attr-name', tagName };
};

const extractMustacheIdentifier = (lineText: string, col: number): string | null => {
  const openIdx = lineText.lastIndexOf('{{', col);
  const closeBefore = lineText.lastIndexOf('}}', col);
  if (openIdx < 0 || closeBefore > openIdx) return null;
  const closeIdx = lineText.indexOf('}}', openIdx);
  if (closeIdx >= 0 && col > closeIdx) return null;
  const { word } = getWordAt(lineText, col, /[a-zA-Z0-9_$]/);
  return word || null;
};

export const provideWxmlCompletions = (
  doc: TextDocument,
  position: Position,
): CompletionItem[] => {
  const wxmlPath = uriToPath(doc.uri);
  const offset = doc.offsetAt(position);
  const textBefore = doc.getText(Range.create(Position.create(0, 0), position));
  const customComponents: Map<string, CustomComponentInfo> = wxmlPath
    ? resolveCustomComponents(wxmlPath)
    : new Map();

  const ctx = detectTagContext(textBefore);
  if (!ctx) {
    const lineText = doc.getText(
      Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0)),
    );
    const mustacheIdent = extractMustacheIdentifier(lineText, position.character);
    if (mustacheIdent !== null && wxmlPath) {
      const { dataFields, methods } = extractScriptSymbols(wxmlPath);
      return [...dataFields, ...methods].map((sym) => ({
        label: sym.name,
        kind: CompletionItemKind.Field,
        detail: sym.detail,
      }));
    }
    return [];
  }

  if (ctx.kind === 'tag-name') {
    const nativeItems: CompletionItem[] = NATIVE_WXML_TAGS.map((tag) => ({
      label: tag.name,
      kind: CompletionItemKind.Keyword,
      detail: 'WXML built-in',
      documentation: { kind: MarkupKind.Markdown, value: tag.description },
      insertTextFormat: InsertTextFormat.Snippet,
      insertText: tag.selfClosing ? `${tag.name} $0 />` : `${tag.name}$1>$0</${tag.name}>`,
    }));
    const customItems: CompletionItem[] = Array.from(customComponents.values()).map((comp) => ({
      label: comp.tagName,
      kind: CompletionItemKind.Class,
      detail: `Component (${comp.targetBase})`,
      insertTextFormat: InsertTextFormat.Snippet,
      insertText: `${comp.tagName} $1/>`,
    }));
    return [...customItems, ...nativeItems];
  }

  if (ctx.kind === 'attr-name') {
    const tagSpec = findTagSpec(ctx.tagName);
    const customComp = customComponents.get(ctx.tagName);
    const customPropItems: CompletionItem[] = (customComp?.properties ?? []).map((prop) => ({
      label: prop.name,
      kind: CompletionItemKind.Property,
      detail: `${ctx.tagName} property`,
      documentation: prop.detail,
      insertTextFormat: InsertTextFormat.Snippet,
      insertText: `${prop.name}="$0"`,
    }));
    const specAttrs = [...(tagSpec?.attrs ?? []), ...COMMON_WXML_ATTRS];
    return [
      ...customPropItems,
      ...specAttrs.map((attr) => ({
        label: attr.name,
        kind: attr.type === 'event' ? CompletionItemKind.Event : CompletionItemKind.Property,
        detail: tagSpec ? `${tagSpec.name} attr` : 'WXML common attr',
        documentation: { kind: MarkupKind.Markdown, value: attr.description },
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: attr.name.endsWith('*')
          ? `${attr.name.slice(0, -1)}$1="$0"`
          : `${attr.name}="$0"`,
      })),
    ];
  }

  const attrName = ctx.attrName ?? '';
  if (attrName === 'class' && wxmlPath) {
    return collectWxssClasses(wxmlPath).map((cls) => ({
      label: cls.name,
      kind: CompletionItemKind.Color,
      detail: cls.detail ?? 'WXSS class',
    }));
  }

  if (wxmlPath && /^(bind|catch|mut-bind):?[a-zA-Z0-9_-]+$/.test(attrName)) {
    return extractScriptSymbols(wxmlPath).methods.map((fn) => ({
      label: fn.name,
      kind: CompletionItemKind.Method,
      detail: fn.detail ?? 'Page/Component method',
    }));
  }

  const attrSpec = findAttrSpec(ctx.tagName, attrName);
  if (attrSpec?.values) {
    return attrSpec.values.map((val) => ({
      label: val,
      kind: CompletionItemKind.EnumMember,
      detail: `${attrName} value`,
    }));
  }
  void offset;
  return [];
};

export const provideWxmlHover = (doc: TextDocument, position: Position): Hover | null => {
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0)),
  );
  const { word, start } = getWordAt(line, position.character);
  if (!word) return null;

  if (start > 0 && (line[start - 1] === '<' || line.slice(Math.max(0, start - 2), start) === '</')) {
    const tag = findTagSpec(word);
    if (tag) {
      return {
        contents: { kind: MarkupKind.Markdown, value: `**<${tag.name}>**\n\n${tag.description}` },
      };
    }
    const wxmlPath = uriToPath(doc.uri);
    const custom = wxmlPath ? resolveCustomComponents(wxmlPath).get(word) : undefined;
    if (custom) {
      const propNames = custom.properties.map((p) => `\`${p.name}\``).join(', ');
      return {
        contents: {
          kind: MarkupKind.Markdown,
          value: `**<${custom.tagName}>** custom component\n\nPath: \`${custom.targetBase}\`${
            propNames ? `\n\nProperties: ${propNames}` : ''
          }`,
        },
      };
    }
  }

  const textBefore = doc.getText(Range.create(Position.create(0, 0), position));
  const ctx = detectTagContext(textBefore);
  const attr = findAttrSpec(ctx?.tagName ?? '', word);
  if (!attr) return null;
  const valuesText = attr.values ? `\n\nValues: ${attr.values.map((v) => `\`${v}\``).join(', ')}` : '';
  return {
    contents: {
      kind: MarkupKind.Markdown,
      value: `**${attr.name}**\n\n${attr.description}${valuesText}`,
    },
  };
};

export const provideWxmlDefinition = (
  doc: TextDocument,
  position: Position,
): Location | null => {
  const wxmlPath = uriToPath(doc.uri);
  if (!wxmlPath) return null;
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0)),
  );
  const { word, start } = getWordAt(line, position.character);

  // 1. Custom component tag (<hero-card>) -> component .wxml
  if (
    word &&
    start > 0 &&
    (line[start - 1] === '<' || line.slice(Math.max(0, start - 2), start) === '</')
  ) {
    const comp = resolveCustomComponents(wxmlPath).get(word);
    const targetUri = comp?.wxmlUri ?? comp?.scriptUri;
    if (targetUri) {
      return Location.create(targetUri, Range.create(0, 0, 0, 0));
    }
  }

  // 2. src="..." in <import>, <include>, <wxs>
  const srcMatch = line.match(/src\s*=\s*["']([^"']+)["']/);
  if (srcMatch) {
    const srcStart = line.indexOf(srcMatch[1]);
    if (position.character >= srcStart && position.character <= srcStart + srcMatch[1].length) {
      const targetPath = resolveRelativeAssetPath(wxmlPath, srcMatch[1], findMiniProgramRoot(wxmlPath));
      if (targetPath && existsSync(targetPath)) {
        return Location.create(pathToUri(targetPath), Range.create(0, 0, 0, 0));
      }
    }
  }

  // 3. class="..." token -> .wxss / app.wxss selector
  const beforeOnLine = line.slice(0, position.character);
  const classAttrMatch = beforeOnLine.match(/\bclass\s*=\s*["'][^"']*$/);
  if (classAttrMatch && word) {
    const hit = collectWxssClasses(wxmlPath).find((cls) => cls.name === word);
    if (hit) {
      return Location.create(
        hit.uri,
        Range.create(hit.line, hit.column, hit.line, hit.column + hit.name.length),
      );
    }
  }

  // 4. Event handler or mustache {{prop}} -> sibling .ts/.js
  const eventMatch = beforeOnLine.match(/\b(?:bind|catch|mut-bind):?[a-zA-Z0-9_-]+\s*=\s*["'][^"']*$/);
  const mustacheWord = extractMustacheIdentifier(line, position.character);
  const targetIdent = eventMatch ? word : mustacheWord;
  if (targetIdent) {
    const { methods, dataFields } = extractScriptSymbols(wxmlPath);
    const hit = [...methods, ...dataFields].find((sym) => sym.name === targetIdent);
    if (hit) {
      return Location.create(
        hit.uri,
        Range.create(hit.line, hit.column, hit.line, hit.column + hit.name.length),
      );
    }
  }

  return null;
};

export const provideWxmlDiagnostics = (doc: TextDocument): Diagnostic[] => {
  const text = doc.getText();
  const diagnostics: Diagnostic[] = [];
  const stack: Array<{ tag: string; offset: number }> = [];

  for (const token of tokenizeWxmlTags(text)) {
    const { tag, attrsText, isClose, isSelfClose, offset, length } = token;

    if (!isClose) {
      if (/\bwx:for\s*=/.test(attrsText) && !/\bwx:key\s*=/.test(attrsText)) {
        const startPos = doc.positionAt(offset);
        const endPos = doc.positionAt(offset + tag.length + 1);
        diagnostics.push({
          severity: DiagnosticSeverity.Warning,
          range: Range.create(startPos, endPos),
          source: 'wxml-lsp',
          message: `<${tag}> uses wx:for without wx:key (add wx:key="*this" or a unique field).`,
        });
      }

      if (['import', 'include', 'wxs'].includes(tag)) {
        const srcMatch = attrsText.match(/\bsrc\s*=\s*["']([^"']+)["']/);
        const wxmlPath = uriToPath(doc.uri);
        if (srcMatch && wxmlPath) {
          const resolved = resolveRelativeAssetPath(wxmlPath, srcMatch[1], findMiniProgramRoot(wxmlPath));
          if (!resolved || !existsSync(resolved)) {
            const startPos = doc.positionAt(offset);
            const endPos = doc.positionAt(offset + Math.min(length, 40));
            diagnostics.push({
              severity: DiagnosticSeverity.Error,
              range: Range.create(startPos, endPos),
              source: 'wxml-lsp',
              message: `Referenced file not found: "${srcMatch[1]}".`,
            });
          }
        }
      }

      if (!isSelfClose) {
        stack.push({ tag, offset });
      }
      continue;
    }

    if (stack.length === 0) {
      diagnostics.push({
        severity: DiagnosticSeverity.Error,
        range: Range.create(doc.positionAt(offset), doc.positionAt(offset + length)),
        source: 'wxml-lsp',
        message: `Unexpected closing tag </${tag}>.`,
      });
      continue;
    }

    const top = stack[stack.length - 1];
    if (top.tag === tag) {
      stack.pop();
    } else {
      diagnostics.push({
        severity: DiagnosticSeverity.Error,
        range: Range.create(doc.positionAt(offset), doc.positionAt(offset + length)),
        source: 'wxml-lsp',
        message: `Expected </${top.tag}> before </${tag}>.`,
      });
      const matchIdx = [...stack].reverse().findIndex((item) => item.tag === tag);
      if (matchIdx >= 0) {
        stack.splice(stack.length - 1 - matchIdx, matchIdx + 1);
      }
    }
  }

  for (const unclosed of stack) {
    diagnostics.push({
      severity: DiagnosticSeverity.Error,
      range: Range.create(
        doc.positionAt(unclosed.offset),
        doc.positionAt(unclosed.offset + unclosed.tag.length + 1),
      ),
      source: 'wxml-lsp',
      message: `Unclosed <${unclosed.tag}> tag.`,
    });
  }

  return diagnostics;
};
