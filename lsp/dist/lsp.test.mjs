// src/__tests__/lsp.test.ts
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as join2 } from "node:path";
import test from "node:test";
import { TextDocument } from "vscode-languageserver-textdocument";
import { Position as Position3 } from "vscode-languageserver/node";

// src/wxml/projectResolver.ts
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
var MAX_READ_BYTES = 512 * 1024;
var safeReadFile = (filePath) => {
  try {
    if (!existsSync(filePath)) return null;
    const content = readFileSync(filePath, "utf8");
    return content.length <= MAX_READ_BYTES ? content : null;
  } catch {
    return null;
  }
};
var uriToPath = (uri) => {
  try {
    return uri.startsWith("file://") ? fileURLToPath(uri) : null;
  } catch {
    return null;
  }
};
var pathToUri = (filePath) => pathToFileURL(filePath).href;
var findMiniProgramRoot = (filePath) => {
  let current = dirname(filePath);
  for (let depth = 0; depth < 10; depth += 1) {
    if (existsSync(join(current, "app.json"))) {
      return current;
    }
    const srcCandidate = join(current, "src", "app.json");
    if (existsSync(srcCandidate)) {
      return join(current, "src");
    }
    if (existsSync(join(current, "project.config.json"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return dirname(filePath);
};
var stripExtension = (filePath) => {
  const ext = extname(filePath);
  return ext ? filePath.slice(0, -ext.length) : filePath;
};
var findExistingWithExts = (basePathWithoutExt, exts) => {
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
var resolveRelativeAssetPath = (fromFilePath, specifier, appRoot) => {
  if (!specifier || specifier.startsWith("http://") || specifier.startsWith("https://")) {
    return null;
  }
  const clean = specifier.replace(/['"]/g, "").trim();
  if (!clean) return null;
  return clean.startsWith("/") ? resolve(appRoot, clean.slice(1)) : resolve(dirname(fromFilePath), clean);
};
var parseUsingComponentsFromJson = (jsonPath) => {
  const raw = safeReadFile(jsonPath);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed.usingComponents && typeof parsed.usingComponents === "object" ? parsed.usingComponents : {};
  } catch {
    return {};
  }
};
var extractScriptProperties = (scriptPath) => {
  const raw = safeReadFile(scriptPath);
  if (!raw) return [];
  const propsIdx = raw.search(/\bproperties\s*:\s*\{/);
  if (propsIdx < 0) return [];
  const sliceStart = raw.indexOf("{", propsIdx);
  let depth = 0;
  let sliceEnd = raw.length;
  for (let i = sliceStart; i < raw.length; i += 1) {
    if (raw[i] === "{") depth += 1;
    else if (raw[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        sliceEnd = i + 1;
        break;
      }
    }
  }
  const block = raw.slice(sliceStart, sliceEnd);
  const uri = pathToUri(scriptPath);
  const baseLine = raw.slice(0, sliceStart).split("\n").length - 1;
  const results = [];
  const lines = block.split("\n");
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
          detail: line.trim()
        });
      }
    }
    for (const ch of line) {
      if (ch === "{") braceDepth += 1;
      else if (ch === "}") braceDepth -= 1;
    }
  }
  return results;
};
var resolveCustomComponents = (wxmlPath) => {
  const appRoot = findMiniProgramRoot(wxmlPath);
  const basePath = stripExtension(wxmlPath);
  const globalMap = parseUsingComponentsFromJson(join(appRoot, "app.json"));
  const localMap = parseUsingComponentsFromJson(`${basePath}.json`);
  const merged = [
    ...Object.entries(globalMap).map(([k, v]) => [k, v, join(appRoot, "app.json")]),
    ...Object.entries(localMap).map(([k, v]) => [k, v, `${basePath}.json`])
  ];
  const out = /* @__PURE__ */ new Map();
  for (const [tagName, spec, ownerJsonPath] of merged) {
    const resolvedBase = resolveRelativeAssetPath(ownerJsonPath, spec, appRoot);
    if (!resolvedBase) continue;
    const baseNoExt = stripExtension(resolvedBase);
    const wxmlFile = findExistingWithExts(baseNoExt, [".wxml"]);
    const scriptFile = findExistingWithExts(baseNoExt, [".ts", ".js"]);
    out.set(tagName, {
      tagName,
      targetBase: baseNoExt,
      wxmlUri: wxmlFile ? pathToUri(wxmlFile) : void 0,
      scriptUri: scriptFile ? pathToUri(scriptFile) : void 0,
      properties: scriptFile ? extractScriptProperties(scriptFile) : []
    });
  }
  return out;
};
var extractScriptSymbols = (wxmlPath) => {
  const scriptPath = findExistingWithExts(stripExtension(wxmlPath), [".ts", ".js"]);
  if (!scriptPath) return { methods: [], dataFields: [] };
  const raw = safeReadFile(scriptPath);
  if (!raw) return { methods: [], dataFields: [] };
  const uri = pathToUri(scriptPath);
  const lines = raw.split("\n");
  const methods = [];
  const dataFields = [];
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const methodMatch = line.match(
      /^\s{2,6}(?:async\s+)?([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\([^)]*\)\s*(?::\s*[^=>{]+)?\{/
    );
    if (methodMatch && !["if", "for", "while", "switch", "catch", "constructor", "onLoad", "onShow", "onHide", "onUnload", "onReady"].includes(
      methodMatch[1]
    ) && !seen.has(`m:${methodMatch[1]}`)) {
      seen.add(`m:${methodMatch[1]}`);
      methods.push({
        name: methodMatch[1],
        uri,
        line: i,
        column: line.indexOf(methodMatch[1]),
        detail: line.trim()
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
        detail: line.trim()
      });
    }
  }
  return { methods, dataFields };
};
var collectWxssClasses = (wxmlPath) => {
  const appRoot = findMiniProgramRoot(wxmlPath);
  const basePath = stripExtension(wxmlPath);
  const queue = [
    `${basePath}.wxss`,
    join(appRoot, "app.wxss"),
    join(appRoot, "app.css")
  ];
  const visited = /* @__PURE__ */ new Set();
  const classes = [];
  const seenNames = /* @__PURE__ */ new Set();
  while (queue.length > 0) {
    const file = queue.shift();
    if (visited.has(file)) continue;
    visited.add(file);
    const content = safeReadFile(file);
    if (!content) continue;
    const uri = pathToUri(file);
    const lines = content.split("\n");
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
          detail: line.trim()
        });
      }
    }
  }
  return classes;
};

// src/wxml/service.ts
import { existsSync as existsSync2 } from "node:fs";
import {
  CompletionItemKind,
  DiagnosticSeverity,
  InsertTextFormat,
  Location,
  MarkupKind,
  Position,
  Range
} from "vscode-languageserver/node";

// src/wxml/catalog.ts
var COMMON_WXML_ATTRS = [
  { name: "id", description: "Unique identifier of the component in the page." },
  { name: "class", description: "Style classes defined in `.wxss` or global stylesheets." },
  { name: "style", description: "Inline style string supporting dynamic `{{}}` expressions." },
  { name: "hidden", description: "Hide the component when truthy (keeps layout node)." },
  { name: "slot", description: "Target named `<slot>` inside a custom component." },
  { name: "wx:if", description: "Conditionally render this block when expression is truthy." },
  { name: "wx:elif", description: "Else-if conditional branch following `wx:if`." },
  { name: "wx:else", description: "Else conditional branch following `wx:if` / `wx:elif`." },
  { name: "wx:for", description: "Render element repeatedly over an array or object (`{{items}}`)." },
  { name: "wx:for-item", description: "Alias variable name for current loop item (default: `item`)." },
  { name: "wx:for-index", description: "Alias variable name for current loop index (default: `index`)." },
  { name: "wx:key", description: "Unique key field or `*this` for list diffing in `wx:for`." },
  { name: "data-*", description: "Custom dataset attribute passed in `e.currentTarget.dataset`." },
  { name: "bindtap", description: "Bubble tap event handler method name.", type: "event" },
  { name: "catchtap", description: "Non-bubbling tap event handler method name.", type: "event" },
  { name: "bindlongpress", description: "Long press event handler (>350ms).", type: "event" },
  { name: "bindtouchstart", description: "Touch start event handler.", type: "event" },
  { name: "bindtouchmove", description: "Touch move event handler.", type: "event" },
  { name: "bindtouchend", description: "Touch end event handler.", type: "event" },
  { name: "mark:*", description: "Event mark metadata attached up the event target chain." }
];
var BOOL_VALUES = ["true", "false"];
var NATIVE_WXML_TAGS = [
  {
    name: "view",
    description: "View container (equivalent to HTML `div`).",
    attrs: [
      { name: "hover-class", description: "Class applied while pressed.", values: ["none"] },
      { name: "hover-stop-propagation", description: "Stop hover state bubbling.", values: BOOL_VALUES },
      { name: "hover-start-time", description: "Delay before hover class applies (ms)." },
      { name: "hover-stay-time", description: "Duration hover class remains after release (ms)." }
    ]
  },
  {
    name: "text",
    description: "Inline text container. Supports text selection and newline decoding.",
    attrs: [
      { name: "selectable", description: "Allow long-press text selection (deprecated in newer libs; use `user-select`).", values: BOOL_VALUES },
      { name: "user-select", description: "Allow user text selection.", values: BOOL_VALUES },
      { name: "space", description: "Render continuous whitespace.", values: ["ensp", "emsp", "nbsp"] },
      { name: "decode", description: "Decode HTML character entities (`&nbsp;`, `&lt;`, etc.).", values: BOOL_VALUES }
    ]
  },
  {
    name: "image",
    description: "Image component.",
    selfClosing: true,
    attrs: [
      { name: "src", description: "Image URL or local package path." },
      {
        name: "mode",
        description: "Image crop/scale mode.",
        values: [
          "scaleToFill",
          "aspectFit",
          "aspectFill",
          "widthFix",
          "heightFix",
          "top",
          "bottom",
          "center",
          "left",
          "right"
        ]
      },
      { name: "lazy-load", description: "Lazy-load image when entering viewport.", values: BOOL_VALUES },
      { name: "webp", description: "Enable WebP decoding on iOS/Android.", values: BOOL_VALUES },
      { name: "show-menu-by-longpress", description: "Show long-press image action menu.", values: BOOL_VALUES },
      { name: "binderror", description: "Triggered when image fails to load.", type: "event" },
      { name: "bindload", description: "Triggered when image finishes loading.", type: "event" }
    ]
  },
  {
    name: "scroll-view",
    description: "Scrollable container. Requires explicit height for vertical scrolling.",
    attrs: [
      { name: "scroll-x", description: "Enable horizontal scroll.", values: BOOL_VALUES },
      { name: "scroll-y", description: "Enable vertical scroll.", values: BOOL_VALUES },
      { name: "upper-threshold", description: "Distance from top/left to fire `bindscrolltoupper` (px)." },
      { name: "lower-threshold", description: "Distance from bottom/right to fire `bindscrolltolower` (px)." },
      { name: "scroll-top", description: "Vertical scroll offset." },
      { name: "scroll-left", description: "Horizontal scroll offset." },
      { name: "scroll-into-view", description: "Element `id` to scroll into view." },
      { name: "scroll-with-animation", description: "Animate scroll position updates.", values: BOOL_VALUES },
      { name: "enable-flex", description: "Enable flexbox layout on `scroll-view`.", values: BOOL_VALUES },
      { name: "enhanced", description: "Enable enhanced scroll-view physics and APIs.", values: BOOL_VALUES },
      { name: "show-scrollbar", description: "Show native scrollbar (with `enhanced`).", values: BOOL_VALUES },
      { name: "bindscrolltoupper", description: "Fired at top/left threshold.", type: "event" },
      { name: "bindscrolltolower", description: "Fired at bottom/right threshold.", type: "event" },
      { name: "bindscroll", description: "Fired continuously during scroll.", type: "event" }
    ]
  },
  {
    name: "swiper",
    description: "Carousel / slider container. Children must be `<swiper-item>`.",
    attrs: [
      { name: "indicator-dots", description: "Show pagination indicator dots.", values: BOOL_VALUES },
      { name: "indicator-color", description: "Inactive dot color." },
      { name: "indicator-active-color", description: "Active dot color." },
      { name: "autoplay", description: "Auto-advance slides.", values: BOOL_VALUES },
      { name: "current", description: "Active slide index." },
      { name: "interval", description: "Auto-advance interval (ms)." },
      { name: "duration", description: "Slide transition duration (ms)." },
      { name: "circular", description: "Wrap around seamlessly from last to first slide.", values: BOOL_VALUES },
      { name: "vertical", description: "Swipe vertically.", values: BOOL_VALUES },
      { name: "previous-margin", description: "Reveal margin before active slide (px/rpx)." },
      { name: "next-margin", description: "Reveal margin after active slide (px/rpx)." },
      { name: "bindchange", description: "Fired when active index changes.", type: "event" }
    ]
  },
  {
    name: "swiper-item",
    description: "Single slide item placed directly inside `<swiper>`.",
    attrs: [{ name: "item-id", description: "Identifier of this swiper item." }]
  },
  {
    name: "button",
    description: "Native Mini Program button with open-ability and form hooks.",
    attrs: [
      { name: "size", description: "Button size.", values: ["default", "mini"] },
      { name: "type", description: "Preset button style.", values: ["primary", "default", "warn"] },
      { name: "plain", description: "Transparent background with border.", values: BOOL_VALUES },
      { name: "disabled", description: "Disable interaction.", values: BOOL_VALUES },
      { name: "loading", description: "Show leading loading spinner.", values: BOOL_VALUES },
      { name: "form-type", description: "Form action when inside `<form>`.", values: ["submit", "reset"] },
      {
        name: "open-type",
        description: "Native capability invoked on tap.",
        values: ["contact", "share", "getPhoneNumber", "getUserInfo", "openSetting", "feedback"]
      },
      { name: "hover-class", description: "Class applied while pressed." }
    ]
  },
  {
    name: "input",
    description: "Single-line text input box.",
    selfClosing: true,
    attrs: [
      { name: "value", description: "Current input value." },
      { name: "model:value", description: "Two-way binding to page/component data field." },
      { name: "type", description: "Keyboard input type.", values: ["text", "number", "idcard", "digit", "safe-password", "nickname"] },
      { name: "password", description: "Mask text input.", values: BOOL_VALUES },
      { name: "placeholder", description: "Placeholder hint when empty." },
      { name: "placeholder-style", description: "Inline CSS for placeholder." },
      { name: "placeholder-class", description: "Class name for placeholder." },
      { name: "disabled", description: "Disable input.", values: BOOL_VALUES },
      { name: "maxlength", description: "Maximum character count (-1 for unlimited)." },
      { name: "focus", description: "Focus the input." },
      { name: "confirm-type", description: "Keyboard return key label.", values: ["send", "search", "next", "go", "done"] },
      { name: "bindinput", description: "Fired on keyboard input.", type: "event" },
      { name: "bindfocus", description: "Fired when input receives focus.", type: "event" },
      { name: "bindblur", description: "Fired when input loses focus.", type: "event" },
      { name: "bindconfirm", description: "Fired when return key is tapped.", type: "event" }
    ]
  },
  {
    name: "textarea",
    description: "Multi-line text input.",
    attrs: [
      { name: "value", description: "Input value." },
      { name: "placeholder", description: "Placeholder text." },
      { name: "placeholder-class", description: "Class for placeholder." },
      { name: "disabled", description: "Disable input.", values: BOOL_VALUES },
      { name: "maxlength", description: "Maximum length (-1 for unlimited)." },
      { name: "auto-height", description: "Automatically grow height with content.", values: BOOL_VALUES },
      { name: "bindinput", description: "Fired on text change.", type: "event" },
      { name: "bindconfirm", description: "Fired when confirm button is tapped.", type: "event" }
    ]
  },
  {
    name: "picker",
    description: "Bottom popup picker supporting selector, multiSelector, time, date, region.",
    attrs: [
      { name: "mode", description: "Picker mode.", values: ["selector", "multiSelector", "time", "date", "region"] },
      { name: "range", description: "Array options for `selector`/`multiSelector`." },
      { name: "range-key", description: "Object key to display when `range` holds objects." },
      { name: "value", description: "Selected value/index." },
      { name: "disabled", description: "Disable picker.", values: BOOL_VALUES },
      { name: "bindchange", description: "Fired when selection changes.", type: "event" },
      { name: "bindcancel", description: "Fired when cancelled.", type: "event" }
    ]
  },
  {
    name: "form",
    description: "Form container collecting named `<input>` / `<switch>` values on submit.",
    attrs: [
      { name: "report-submit", description: "Return `formId` on submit.", values: BOOL_VALUES },
      { name: "bindsubmit", description: "Fired on form submission.", type: "event" },
      { name: "bindreset", description: "Fired on form reset.", type: "event" }
    ]
  },
  {
    name: "switch",
    description: "Toggle switch control.",
    selfClosing: true,
    attrs: [
      { name: "checked", description: "Checked state.", values: BOOL_VALUES },
      { name: "disabled", description: "Disable switch.", values: BOOL_VALUES },
      { name: "type", description: "Display style.", values: ["switch", "checkbox"] },
      { name: "color", description: "Active tint color." },
      { name: "bindchange", description: "Fired when toggled.", type: "event" }
    ]
  },
  {
    name: "checkbox",
    description: "Checkbox control inside `<checkbox-group>`.",
    attrs: [
      { name: "value", description: "Value included in `<checkbox-group>` change event." },
      { name: "checked", description: "Checked state.", values: BOOL_VALUES },
      { name: "disabled", description: "Disable checkbox.", values: BOOL_VALUES },
      { name: "color", description: "Checkmark/border tint color." }
    ]
  },
  {
    name: "checkbox-group",
    description: "Group wrapper for `<checkbox>` items.",
    attrs: [{ name: "bindchange", description: "Fired with array of checked values.", type: "event" }]
  },
  {
    name: "radio",
    description: "Radio button inside `<radio-group>`.",
    attrs: [
      { name: "value", description: "Radio option value." },
      { name: "checked", description: "Selected state.", values: BOOL_VALUES },
      { name: "disabled", description: "Disable option.", values: BOOL_VALUES },
      { name: "color", description: "Tint color." }
    ]
  },
  {
    name: "radio-group",
    description: "Group wrapper for `<radio>` options.",
    attrs: [{ name: "bindchange", description: "Fired with selected option value.", type: "event" }]
  },
  {
    name: "slider",
    description: "Range slider control.",
    selfClosing: true,
    attrs: [
      { name: "min", description: "Minimum value." },
      { name: "max", description: "Maximum value." },
      { name: "step", description: "Increment step." },
      { name: "value", description: "Current value." },
      { name: "show-value", description: "Display numeric value next to track.", values: BOOL_VALUES },
      { name: "bindchange", description: "Fired after drag completes.", type: "event" }
    ]
  },
  {
    name: "navigator",
    description: "Declarative page/mini-program navigation link.",
    attrs: [
      { name: "url", description: "Target page route within the Mini Program." },
      {
        name: "open-type",
        description: "Navigation transition type.",
        values: ["navigate", "redirect", "switchTab", "reLaunch", "navigateBack", "exit"]
      },
      { name: "delta", description: 'Pages to pop when `open-type="navigateBack"`.' },
      { name: "hover-class", description: "Class applied while pressed.", values: ["none"] }
    ]
  },
  {
    name: "rich-text",
    description: "Renders sanitized HTML string or node tree.",
    attrs: [
      { name: "nodes", description: "HTML string or VNode array." },
      { name: "space", description: "Whitespace rendering mode.", values: ["ensp", "emsp", "nbsp"] }
    ]
  },
  {
    name: "web-view",
    description: "Fullscreen embedded H5 WebView container.",
    attrs: [
      { name: "src", description: "HTTPS web URL." },
      { name: "bindmessage", description: "Receives messages posted by web page.", type: "event" },
      { name: "bindload", description: "Fired when page loads.", type: "event" },
      { name: "binderror", description: "Fired on load failure.", type: "event" }
    ]
  },
  {
    name: "icon",
    description: "Built-in Mini Program system icon.",
    selfClosing: true,
    attrs: [
      {
        name: "type",
        description: "Icon kind.",
        values: ["success", "success_no_circle", "info", "warn", "waiting", "cancel", "download", "search", "clear"]
      },
      { name: "size", description: "Icon size (px)." },
      { name: "color", description: "Icon color." }
    ]
  },
  {
    name: "progress",
    description: "Horizontal progress bar.",
    selfClosing: true,
    attrs: [
      { name: "percent", description: "Completion percentage (0-100)." },
      { name: "show-info", description: "Display percentage label.", values: BOOL_VALUES },
      { name: "active", description: "Animate fill left-to-right.", values: BOOL_VALUES }
    ]
  },
  {
    name: "block",
    description: "Virtual grouping wrapper (does not render a DOM node; ideal for `wx:if` / `wx:for`).",
    attrs: []
  },
  {
    name: "template",
    description: "Defines (`name`) or instantiates (`is`, `data`) a WXML template fragment.",
    attrs: [
      { name: "name", description: "Template definition name." },
      { name: "is", description: "Template name to render." },
      { name: "data", description: "Object properties passed into the template scope (`{{...obj}}`)." }
    ]
  },
  {
    name: "slot",
    description: "Content projection placeholder inside a custom component.",
    attrs: [{ name: "name", description: "Named slot identifier (requires `multipleSlots: true`)." }]
  },
  {
    name: "wxs",
    description: "WeiXin Script (ES5) module evaluated in the view layer.",
    attrs: [
      { name: "module", description: "Exported module variable name usable in `{{module.fn()}}`." },
      { name: "src", description: "Relative path to `.wxs` file." }
    ]
  },
  {
    name: "import",
    description: "Imports `<template>` definitions from another `.wxml` file.",
    selfClosing: true,
    attrs: [{ name: "src", description: "Path to `.wxml` file containing `<template>` definitions." }]
  },
  {
    name: "include",
    description: "Inlines non-`<template>` markup from another `.wxml` file.",
    selfClosing: true,
    attrs: [{ name: "src", description: "Path to `.wxml` file to inline." }]
  },
  {
    name: "movable-area",
    description: "Bounds container for `<movable-view>`.",
    attrs: [{ name: "scale-area", description: "Handle multi-touch pinch anywhere in area.", values: BOOL_VALUES }]
  },
  {
    name: "movable-view",
    description: "Draggable child inside `<movable-area>`.",
    attrs: [
      { name: "direction", description: "Allowed drag axes.", values: ["all", "vertical", "horizontal", "none"] },
      { name: "inertia", description: "Enable momentum after release.", values: BOOL_VALUES },
      { name: "x", description: "X-axis offset." },
      { name: "y", description: "Y-axis offset." },
      { name: "bindchange", description: "Fired during movement.", type: "event" }
    ]
  },
  {
    name: "cover-view",
    description: "Text view capable of rendering above native components.",
    attrs: []
  },
  {
    name: "cover-image",
    description: "Image view capable of rendering above native components.",
    attrs: [{ name: "src", description: "Image path or URL." }]
  },
  {
    name: "page-container",
    description: "Popup container integrated with system back gesture.",
    attrs: [
      { name: "show", description: "Control visibility.", values: BOOL_VALUES },
      { name: "position", description: "Slide-in edge.", values: ["top", "bottom", "right", "center"] },
      { name: "round", description: "Round container corners.", values: BOOL_VALUES },
      { name: "overlay", description: "Show backdrop overlay.", values: BOOL_VALUES },
      { name: "bindleave", description: "Fired when closing.", type: "event" }
    ]
  },
  {
    name: "external-element",
    description: "TCMPP host native view container (e.g. `<vmax>` ad component).",
    attrs: [
      { name: "type", description: "Native element type name." },
      { name: "data", description: "Payload bound to native element." }
    ]
  },
  {
    name: "canvas",
    description: "Drawing canvas.",
    attrs: [
      { name: "type", description: "Canvas 2D / WebGL mode.", values: ["2d", "webgl"] },
      { name: "canvas-id", description: "Legacy canvas ID." }
    ]
  },
  {
    name: "video",
    description: "Native video player.",
    attrs: [
      { name: "src", description: "Video resource URL." },
      { name: "controls", description: "Show playback controls.", values: BOOL_VALUES },
      { name: "autoplay", description: "Auto-start playback.", values: BOOL_VALUES }
    ]
  }
];
var TAG_MAP = new Map(
  NATIVE_WXML_TAGS.map((tag) => [tag.name, tag])
);
var COMMON_ATTR_MAP = new Map(
  COMMON_WXML_ATTRS.map((attr) => [attr.name, attr])
);
var findTagSpec = (tagName) => TAG_MAP.get(tagName);
var findAttrSpec = (tagName, attrName) => {
  const tagSpec = TAG_MAP.get(tagName);
  const specific = tagSpec?.attrs.find((attr) => attr.name === attrName);
  if (specific) return specific;
  const exact = COMMON_ATTR_MAP.get(attrName);
  if (exact) return exact;
  if (attrName.startsWith("data-")) return COMMON_ATTR_MAP.get("data-*");
  if (attrName.startsWith("mark:")) return COMMON_ATTR_MAP.get("mark:*");
  if (/^(bind|catch|mut-bind|capture-bind|capture-catch):?[a-zA-Z0-9_-]+$/.test(attrName)) {
    return { name: attrName, description: "Mini Program event listener binding.", type: "event" };
  }
  return void 0;
};

// src/wxml/service.ts
var getWordAt = (lineText, charIndex, pattern = /[a-zA-Z0-9_:-]/) => {
  let start = charIndex;
  while (start > 0 && pattern.test(lineText[start - 1])) start -= 1;
  let end = charIndex;
  while (end < lineText.length && pattern.test(lineText[end])) end += 1;
  return { word: lineText.slice(start, end), start, end };
};
var detectTagContext = (textBeforeCursor) => {
  const lastLt = textBeforeCursor.lastIndexOf("<");
  const lastGt = textBeforeCursor.lastIndexOf(">");
  if (lastLt < 0 || lastGt > lastLt) return null;
  const snippet = textBeforeCursor.slice(lastLt + 1);
  if (snippet.startsWith("!") || snippet.startsWith("/")) return null;
  const tagMatch = snippet.match(/^([a-zA-Z0-9_-]*)$/);
  if (tagMatch) {
    return { kind: "tag-name", tagName: tagMatch[1] };
  }
  const nameMatch = snippet.match(/^([a-zA-Z0-9_-]+)/);
  if (!nameMatch) return null;
  const tagName = nameMatch[1];
  const attrValMatch = snippet.match(/([a-zA-Z0-9_:-]+)\s*=\s*["'][^"']*$/);
  if (attrValMatch) {
    return { kind: "attr-value", tagName, attrName: attrValMatch[1] };
  }
  return { kind: "attr-name", tagName };
};
var extractMustacheIdentifier = (lineText, col) => {
  const openIdx = lineText.lastIndexOf("{{", col);
  const closeBefore = lineText.lastIndexOf("}}", col);
  if (openIdx < 0 || closeBefore > openIdx) return null;
  const closeIdx = lineText.indexOf("}}", openIdx);
  if (closeIdx >= 0 && col > closeIdx) return null;
  const { word } = getWordAt(lineText, col, /[a-zA-Z0-9_$]/);
  return word || null;
};
var provideWxmlCompletions = (doc, position) => {
  const wxmlPath = uriToPath(doc.uri);
  const offset = doc.offsetAt(position);
  const textBefore = doc.getText(Range.create(Position.create(0, 0), position));
  const customComponents = wxmlPath ? resolveCustomComponents(wxmlPath) : /* @__PURE__ */ new Map();
  const ctx = detectTagContext(textBefore);
  if (!ctx) {
    const lineText = doc.getText(
      Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0))
    );
    const mustacheIdent = extractMustacheIdentifier(lineText, position.character);
    if (mustacheIdent !== null && wxmlPath) {
      const { dataFields, methods } = extractScriptSymbols(wxmlPath);
      return [...dataFields, ...methods].map((sym) => ({
        label: sym.name,
        kind: CompletionItemKind.Field,
        detail: sym.detail
      }));
    }
    return [];
  }
  if (ctx.kind === "tag-name") {
    const nativeItems = NATIVE_WXML_TAGS.map((tag) => ({
      label: tag.name,
      kind: CompletionItemKind.Keyword,
      detail: "WXML built-in",
      documentation: { kind: MarkupKind.Markdown, value: tag.description },
      insertTextFormat: InsertTextFormat.Snippet,
      insertText: tag.selfClosing ? `${tag.name} $0 />` : `${tag.name}$1>$0</${tag.name}>`
    }));
    const customItems = Array.from(customComponents.values()).map((comp) => ({
      label: comp.tagName,
      kind: CompletionItemKind.Class,
      detail: `Component (${comp.targetBase})`,
      insertTextFormat: InsertTextFormat.Snippet,
      insertText: `${comp.tagName} $1/>`
    }));
    return [...customItems, ...nativeItems];
  }
  if (ctx.kind === "attr-name") {
    const tagSpec = findTagSpec(ctx.tagName);
    const customComp = customComponents.get(ctx.tagName);
    const customPropItems = (customComp?.properties ?? []).map((prop) => ({
      label: prop.name,
      kind: CompletionItemKind.Property,
      detail: `${ctx.tagName} property`,
      documentation: prop.detail,
      insertTextFormat: InsertTextFormat.Snippet,
      insertText: `${prop.name}="$0"`
    }));
    const specAttrs = [...tagSpec?.attrs ?? [], ...COMMON_WXML_ATTRS];
    return [
      ...customPropItems,
      ...specAttrs.map((attr) => ({
        label: attr.name,
        kind: attr.type === "event" ? CompletionItemKind.Event : CompletionItemKind.Property,
        detail: tagSpec ? `${tagSpec.name} attr` : "WXML common attr",
        documentation: { kind: MarkupKind.Markdown, value: attr.description },
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: attr.name.endsWith("*") ? `${attr.name.slice(0, -1)}$1="$0"` : `${attr.name}="$0"`
      }))
    ];
  }
  const attrName = ctx.attrName ?? "";
  if (attrName === "class" && wxmlPath) {
    return collectWxssClasses(wxmlPath).map((cls) => ({
      label: cls.name,
      kind: CompletionItemKind.Color,
      detail: cls.detail ?? "WXSS class"
    }));
  }
  if (wxmlPath && /^(bind|catch|mut-bind):?[a-zA-Z0-9_-]+$/.test(attrName)) {
    return extractScriptSymbols(wxmlPath).methods.map((fn) => ({
      label: fn.name,
      kind: CompletionItemKind.Method,
      detail: fn.detail ?? "Page/Component method"
    }));
  }
  const attrSpec = findAttrSpec(ctx.tagName, attrName);
  if (attrSpec?.values) {
    return attrSpec.values.map((val) => ({
      label: val,
      kind: CompletionItemKind.EnumMember,
      detail: `${attrName} value`
    }));
  }
  void offset;
  return [];
};
var provideWxmlHover = (doc, position) => {
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0))
  );
  const { word, start } = getWordAt(line, position.character);
  if (!word) return null;
  if (start > 0 && (line[start - 1] === "<" || line.slice(Math.max(0, start - 2), start) === "</")) {
    const tag = findTagSpec(word);
    if (tag) {
      return {
        contents: { kind: MarkupKind.Markdown, value: `**<${tag.name}>**

${tag.description}` }
      };
    }
    const wxmlPath = uriToPath(doc.uri);
    const custom = wxmlPath ? resolveCustomComponents(wxmlPath).get(word) : void 0;
    if (custom) {
      const propNames = custom.properties.map((p) => `\`${p.name}\``).join(", ");
      return {
        contents: {
          kind: MarkupKind.Markdown,
          value: `**<${custom.tagName}>** custom component

Path: \`${custom.targetBase}\`${propNames ? `

Properties: ${propNames}` : ""}`
        }
      };
    }
  }
  const textBefore = doc.getText(Range.create(Position.create(0, 0), position));
  const ctx = detectTagContext(textBefore);
  const attr = findAttrSpec(ctx?.tagName ?? "", word);
  if (!attr) return null;
  const valuesText = attr.values ? `

Values: ${attr.values.map((v) => `\`${v}\``).join(", ")}` : "";
  return {
    contents: {
      kind: MarkupKind.Markdown,
      value: `**${attr.name}**

${attr.description}${valuesText}`
    }
  };
};
var provideWxmlDefinition = (doc, position) => {
  const wxmlPath = uriToPath(doc.uri);
  if (!wxmlPath) return null;
  const line = doc.getText(
    Range.create(Position.create(position.line, 0), Position.create(position.line + 1, 0))
  );
  const { word, start } = getWordAt(line, position.character);
  if (word && start > 0 && (line[start - 1] === "<" || line.slice(Math.max(0, start - 2), start) === "</")) {
    const comp = resolveCustomComponents(wxmlPath).get(word);
    const targetUri = comp?.wxmlUri ?? comp?.scriptUri;
    if (targetUri) {
      return Location.create(targetUri, Range.create(0, 0, 0, 0));
    }
  }
  const srcMatch = line.match(/src\s*=\s*["']([^"']+)["']/);
  if (srcMatch) {
    const srcStart = line.indexOf(srcMatch[1]);
    if (position.character >= srcStart && position.character <= srcStart + srcMatch[1].length) {
      const targetPath = resolveRelativeAssetPath(wxmlPath, srcMatch[1], findMiniProgramRoot(wxmlPath));
      if (targetPath && existsSync2(targetPath)) {
        return Location.create(pathToUri(targetPath), Range.create(0, 0, 0, 0));
      }
    }
  }
  const beforeOnLine = line.slice(0, position.character);
  const classAttrMatch = beforeOnLine.match(/\bclass\s*=\s*["'][^"']*$/);
  if (classAttrMatch && word) {
    const hit = collectWxssClasses(wxmlPath).find((cls) => cls.name === word);
    if (hit) {
      return Location.create(
        hit.uri,
        Range.create(hit.line, hit.column, hit.line, hit.column + hit.name.length)
      );
    }
  }
  const eventMatch = beforeOnLine.match(/\b(?:bind|catch|mut-bind):?[a-zA-Z0-9_-]+\s*=\s*["'][^"']*$/);
  const mustacheWord = extractMustacheIdentifier(line, position.character);
  const targetIdent = eventMatch ? word : mustacheWord;
  if (targetIdent) {
    const { methods, dataFields } = extractScriptSymbols(wxmlPath);
    const hit = [...methods, ...dataFields].find((sym) => sym.name === targetIdent);
    if (hit) {
      return Location.create(
        hit.uri,
        Range.create(hit.line, hit.column, hit.line, hit.column + hit.name.length)
      );
    }
  }
  return null;
};
var VOID_OR_OPTIONAL = /* @__PURE__ */ new Set(["import", "include"]);
var provideWxmlDiagnostics = (doc) => {
  const text = doc.getText();
  const diagnostics = [];
  const stack = [];
  const tagRegex = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9_-]+)([^>]*?)(\/?)>/g;
  for (const match of text.matchAll(tagRegex)) {
    const full = match[0];
    if (full.startsWith("<!--")) continue;
    const isClose = match[1] === "/";
    const tag = match[2];
    const attrsText = match[3] ?? "";
    const isSelfClose = match[4] === "/" || VOID_OR_OPTIONAL.has(tag);
    const offset = match.index ?? 0;
    if (!isClose) {
      if (/\bwx:for\s*=/.test(attrsText) && !/\bwx:key\s*=/.test(attrsText)) {
        const startPos = doc.positionAt(offset);
        const endPos = doc.positionAt(offset + tag.length + 1);
        diagnostics.push({
          severity: DiagnosticSeverity.Warning,
          range: Range.create(startPos, endPos),
          source: "wxml-lsp",
          message: `<${tag}> uses wx:for without wx:key (add wx:key="*this" or a unique field).`
        });
      }
      if (["import", "include", "wxs"].includes(tag)) {
        const srcMatch = attrsText.match(/\bsrc\s*=\s*["']([^"']+)["']/);
        const wxmlPath = uriToPath(doc.uri);
        if (srcMatch && wxmlPath) {
          const resolved = resolveRelativeAssetPath(wxmlPath, srcMatch[1], findMiniProgramRoot(wxmlPath));
          if (!resolved || !existsSync2(resolved)) {
            const startPos = doc.positionAt(offset);
            const endPos = doc.positionAt(offset + Math.min(full.length, 40));
            diagnostics.push({
              severity: DiagnosticSeverity.Error,
              range: Range.create(startPos, endPos),
              source: "wxml-lsp",
              message: `Referenced file not found: "${srcMatch[1]}".`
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
        range: Range.create(doc.positionAt(offset), doc.positionAt(offset + full.length)),
        source: "wxml-lsp",
        message: `Unexpected closing tag </${tag}>.`
      });
      continue;
    }
    const top = stack[stack.length - 1];
    if (top.tag === tag) {
      stack.pop();
    } else {
      diagnostics.push({
        severity: DiagnosticSeverity.Error,
        range: Range.create(doc.positionAt(offset), doc.positionAt(offset + full.length)),
        source: "wxml-lsp",
        message: `Expected </${top.tag}> before </${tag}>.`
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
        doc.positionAt(unclosed.offset + unclosed.tag.length + 1)
      ),
      source: "wxml-lsp",
      message: `Unclosed <${unclosed.tag}> tag.`
    });
  }
  return diagnostics;
};

// src/wxss/service.ts
import { existsSync as existsSync3 } from "node:fs";
import { dirname as dirname2, resolve as resolve2 } from "node:path";
import {
  getCSSLanguageService,
  newCSSDataProvider
} from "vscode-css-languageservice";
import {
  CompletionItemKind as CompletionItemKind2,
  DiagnosticSeverity as DiagnosticSeverity2,
  Location as Location2,
  MarkupKind as MarkupKind2,
  Position as Position2,
  Range as Range2
} from "vscode-languageserver/node";
var WXSS_CUSTOM_DATA = newCSSDataProvider({
  version: 1.1,
  atDirectives: [
    { name: "@apply", description: "Tailwind CSS utility composition directive." },
    { name: "@theme", description: "Tailwind CSS v4 theme token block." },
    { name: "@source", description: "Tailwind CSS v4 content source directive." },
    { name: "@utility", description: "Tailwind CSS v4 custom utility directive." },
    { name: "@custom-variant", description: "Tailwind CSS v4 custom variant directive." }
  ],
  properties: [
    { name: "rpx", description: "WeChat Mini Program responsive pixel unit (750rpx = full screen width)." }
  ]
});
var cssService = getCSSLanguageService({
  customDataProviders: [WXSS_CUSTOM_DATA]
});
var IGNORED_TAILWIND_DIAGNOSTICS = /@(theme|apply|source|utility|custom-variant)\b/;
var parseSheet = (doc) => cssService.parseStylesheet(doc);
var provideWxssDiagnostics = (doc) => {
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
      const resolved = resolveRelativeAssetPath(wxssPath, target, appRoot) ?? resolve2(dirname2(wxssPath), target);
      if (!existsSync3(resolved) && !existsSync3(`${resolved}.wxss`)) {
        const offset = match.index ?? 0;
        filtered.push({
          severity: DiagnosticSeverity2.Error,
          range: Range2.create(doc.positionAt(offset), doc.positionAt(offset + match[0].length)),
          source: "wxss-lsp",
          message: `Imported stylesheet not found: "${target}".`
        });
      }
    }
  }
  return filtered;
};
var provideWxssCompletions = (doc, position) => {
  const sheet = parseSheet(doc);
  const list = cssService.doComplete(doc, position, sheet);
  const line = doc.getText(
    Range2.create(Position2.create(position.line, 0), Position2.create(position.line + 1, 0))
  );
  const items = list.items;
  if (/\d+(?:\.\d+)?[a-zA-Z]*$/.test(line.slice(0, position.character))) {
    return [
      {
        label: "rpx",
        kind: CompletionItemKind2.Unit,
        detail: "WeChat responsive pixel (1rpx = 0.5px @ 375px screen)"
      },
      ...items
    ];
  }
  return items;
};
var provideWxssHover = (doc, position) => {
  const line = doc.getText(
    Range2.create(Position2.create(position.line, 0), Position2.create(position.line + 1, 0))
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
          kind: MarkupKind2.Markdown,
          value: `\`${match[0]}\` -> **${pxVal}px** on a 375px (iPhone 750rpx) screen`
        },
        range: Range2.create(position.line, start, position.line, end)
      };
    }
  }
  const sheet = parseSheet(doc);
  return cssService.doHover(doc, position, sheet);
};
var provideWxssDefinition = (doc, position) => {
  const wxssPath = uriToPath(doc.uri);
  if (!wxssPath) return null;
  const line = doc.getText(
    Range2.create(Position2.create(position.line, 0), Position2.create(position.line + 1, 0))
  );
  const match = line.match(/@import\s+['"]([^'"]+)['"]/);
  if (!match) return null;
  const target = resolveRelativeAssetPath(wxssPath, match[1], findMiniProgramRoot(wxssPath));
  if (!target) return null;
  const resolved = existsSync3(target) ? target : existsSync3(`${target}.wxss`) ? `${target}.wxss` : null;
  if (!resolved) return null;
  return Location2.create(pathToUri(resolved), Range2.create(0, 0, 0, 0));
};

// src/__tests__/lsp.test.ts
var makeDoc = (filePath, lang, content) => TextDocument.create(pathToUri(filePath), lang, 1, content);
test("WXML completions, hover, go-to-definition, and diagnostics work across component/wxss/ts files", () => {
  const root = mkdtempSync(join2(tmpdir(), "wxml-zed-test-"));
  try {
    mkdirSync(join2(root, "components/badge"), { recursive: true });
    mkdirSync(join2(root, "pages/demo"), { recursive: true });
    writeFileSync(join2(root, "app.json"), '{"pages":["pages/demo/index"]}');
    writeFileSync(join2(root, "app.wxss"), ".global-pill { padding: 8rpx; }\n");
    writeFileSync(join2(root, "components/badge/index.wxml"), "<text>{{label}}</text>\n");
    writeFileSync(
      join2(root, "components/badge/index.ts"),
      'Component({\n  properties: {\n    label: { type: String, value: "" },\n  },\n});\n'
    );
    writeFileSync(
      join2(root, "pages/demo/index.json"),
      '{"usingComponents":{"my-badge":"/components/badge/index"}}'
    );
    writeFileSync(join2(root, "pages/demo/index.wxss"), ".hero-box {\n  width: 100rpx;\n}\n");
    writeFileSync(
      join2(root, "pages/demo/index.ts"),
      'Page({\n  data: {\n    title: "Hi",\n  },\n  onTapHero() {\n    console.log("tap");\n  },\n});\n'
    );
    const wxmlPath = join2(root, "pages/demo/index.wxml");
    const tagCompletions = provideWxmlCompletions(
      makeDoc(wxmlPath, "wxml", "<my"),
      Position3.create(0, 3)
    );
    assert.ok(tagCompletions.some((i) => i.label === "my-badge"));
    assert.ok(tagCompletions.some((i) => i.label === "view"));
    const attrCompletions = provideWxmlCompletions(
      makeDoc(wxmlPath, "wxml", "<my-badge "),
      Position3.create(0, 10)
    );
    assert.ok(attrCompletions.some((i) => i.label === "label"));
    const classCompletions = provideWxmlCompletions(
      makeDoc(wxmlPath, "wxml", '<view class="'),
      Position3.create(0, 13)
    );
    assert.ok(classCompletions.some((i) => i.label === "hero-box"));
    assert.ok(classCompletions.some((i) => i.label === "global-pill"));
    const hover = provideWxmlHover(
      makeDoc(wxmlPath, "wxml", "<scroll-view scroll-y>"),
      Position3.create(0, 3)
    );
    assert.ok(hover);
    const sampleDoc = makeDoc(
      wxmlPath,
      "wxml",
      '<my-badge class="hero-box" bindtap="onTapHero" label="{{title}}" />\n<view wx:for="{{items}}"></view>\n'
    );
    const compDef = provideWxmlDefinition(sampleDoc, Position3.create(0, 3));
    assert.ok(compDef?.uri.endsWith("/components/badge/index.wxml"));
    const classDef = provideWxmlDefinition(sampleDoc, Position3.create(0, 20));
    assert.ok(classDef?.uri.endsWith("/pages/demo/index.wxss"));
    const handlerDef = provideWxmlDefinition(sampleDoc, Position3.create(0, 40));
    assert.ok(handlerDef?.uri.endsWith("/pages/demo/index.ts"));
    assert.equal(handlerDef?.range.start.line, 4);
    const diags = provideWxmlDiagnostics(sampleDoc);
    assert.equal(diags.length, 1);
    assert.match(diags[0].message, /wx:key/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("WXSS accepts rpx without warnings, provides px hover, and resolves @import", () => {
  const root = mkdtempSync(join2(tmpdir(), "wxss-zed-test-"));
  try {
    writeFileSync(join2(root, "app.json"), "{}");
    writeFileSync(join2(root, "tokens.wxss"), ".card { color: #18181b; }\n");
    const mainWxss = join2(root, "index.wxss");
    const doc = makeDoc(
      mainWxss,
      "wxss",
      '@import "./tokens.wxss";\n.box {\n  width: 240rpx;\n  height: 12rpx;\n}\n'
    );
    const diags = provideWxssDiagnostics(doc);
    assert.deepEqual(diags, []);
    const hover = provideWxssHover(doc, Position3.create(2, 12));
    assert.ok(hover);
    assert.match(JSON.stringify(hover), /120px/);
    const def = provideWxssDefinition(doc, Position3.create(0, 12));
    assert.ok(def?.uri.endsWith("/tokens.wxss"));
    const completions = provideWxssCompletions(
      makeDoc(mainWxss, "wxss", ".box { margin: 16"),
      Position3.create(0, 17)
    );
    assert.ok(completions.some((i) => i.label === "rpx"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("WXML resolves <wxs src> / global app.json components and WXSS tolerates Tailwind directives", () => {
  const root = mkdtempSync(join2(tmpdir(), "wxml-global-test-"));
  try {
    mkdirSync(join2(root, "src/components/float-btn"), { recursive: true });
    mkdirSync(join2(root, "src/shared/wxs"), { recursive: true });
    mkdirSync(join2(root, "src/pages/home"), { recursive: true });
    writeFileSync(
      join2(root, "src/app.json"),
      JSON.stringify({
        pages: ["pages/home/index"],
        usingComponents: { "float-btn": "/components/float-btn/index" }
      })
    );
    writeFileSync(join2(root, "src/components/float-btn/index.wxml"), "<view>C</view>\n");
    writeFileSync(join2(root, "src/shared/wxs/format.wxs"), "module.exports = { fmt: function(v) { return v; } };\n");
    const homeWxml = join2(root, "src/pages/home/index.wxml");
    const doc = makeDoc(
      homeWxml,
      "wxml",
      '<wxs src="../../shared/wxs/format.wxs" module="fmt" />\n<float-btn />\n<wxs src="./missing.wxs" module="bad" />\n'
    );
    const wxsDef = provideWxmlDefinition(doc, Position3.create(0, 15));
    assert.ok(wxsDef?.uri.endsWith("/src/shared/wxs/format.wxs"));
    const floatDef = provideWxmlDefinition(doc, Position3.create(1, 3));
    assert.ok(floatDef?.uri.endsWith("/src/components/float-btn/index.wxml"));
    const diags = provideWxmlDiagnostics(doc);
    assert.equal(diags.length, 1);
    assert.match(diags[0].message, /missing\.wxs/);
    const wxssDoc = makeDoc(
      join2(root, "src/pages/home/index.wxss"),
      "wxss",
      ".pill {\n  @apply flex items-center;\n  padding: 16rpx;\n}\n"
    );
    assert.deepEqual(provideWxssDiagnostics(wxssDoc), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
