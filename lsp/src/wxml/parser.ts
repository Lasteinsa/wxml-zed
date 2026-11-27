export interface ParsedWxmlTag {
  tag: string;
  attrsText: string;
  isClose: boolean;
  isSelfClose: boolean;
  offset: number;
  length: number;
}

const VOID_OR_OPTIONAL = new Set(['import', 'include']);

export const getWordAt = (
  lineText: string,
  charIndex: number,
  pattern = /[a-zA-Z0-9_:-]/,
): { word: string; start: number; end: number } => {
  let start = charIndex;
  while (start > 0 && pattern.test(lineText[start - 1])) start -= 1;
  let end = charIndex;
  while (end < lineText.length && pattern.test(lineText[end])) end += 1;
  return { word: lineText.slice(start, end), start, end };
};

export const findLastUnquotedLtGt = (
  text: string,
): { lastLt: number; lastGt: number } => {
  let lastLt = -1;
  let lastGt = -1;
  let quote: '"' | "'" | null = null;
  let inComment = false;

  for (let i = 0; i < text.length; i += 1) {
    if (inComment) {
      if (text.startsWith('-->', i)) {
        inComment = false;
        i += 2;
      }
      continue;
    }
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (text.startsWith('<!--', i)) {
      inComment = true;
      i += 3;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '<') {
      lastLt = i;
    } else if (ch === '>') {
      lastGt = i;
    }
  }
  return { lastLt, lastGt };
};

export const tokenizeWxmlTags = (text: string): ParsedWxmlTag[] => {
  const tags: ParsedWxmlTag[] = [];
  let i = 0;

  while (i < text.length) {
    if (text[i] !== '<') {
      i += 1;
      continue;
    }
    if (text.startsWith('<!--', i)) {
      const endComment = text.indexOf('-->', i + 4);
      i = endComment >= 0 ? endComment + 3 : text.length;
      continue;
    }

    const headerMatch = text.slice(i, i + 80).match(/^<(\/?)([a-zA-Z0-9_-]+)/);
    if (!headerMatch) {
      i += 1;
      continue;
    }

    const isClose = headerMatch[1] === '/';
    const tag = headerMatch[2];
    const attrsStart = i + headerMatch[0].length;
    let cursor = attrsStart;
    let quote: '"' | "'" | null = null;

    while (cursor < text.length) {
      const ch = text[cursor];
      if (quote) {
        if (ch === '\\') cursor += 2;
        else {
          if (ch === quote) quote = null;
          cursor += 1;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        cursor += 1;
        continue;
      }
      if (ch === '>') break;
      cursor += 1;
    }

    if (cursor >= text.length) break;
    const rawBody = text.slice(attrsStart, cursor);
    const trimmed = rawBody.trimEnd();
    const isSelfClose = !isClose && (trimmed.endsWith('/') || VOID_OR_OPTIONAL.has(tag));
    const attrsText = trimmed.endsWith('/') ? trimmed.slice(0, -1) : rawBody;
    const fullLen = cursor + 1 - i;

    tags.push({ tag, attrsText, isClose, isSelfClose, offset: i, length: fullLen });
    i = cursor + 1;

    if (!isClose && !isSelfClose && tag === 'wxs') {
      const endWxs = text.indexOf('</wxs>', i);
      if (endWxs >= 0) i = endWxs;
    }
  }
  return tags;
};
