# wxml-zed

Zed editor extension providing full **WXML**, **WXSS**, and **WXS** language support for WeChat / Tencent TCMPP Mini Programs.

## Features

- **WXML** (`tree-sitter-wxml` + LSP):
  - Autocompletion for built-in components, directives (`wx:*`, `bind*`, `catch*`, `model:*`), attributes, enum values, custom components from `usingComponents`, component `properties`, and `.wxss` classes
  - Hover documentation for tags and attributes
  - Go-to-Definition for custom components, event handlers / data bindings in sibling `.ts`/`.js`, classes in `.wxss` / `app.wxss`, and `<import>` / `<include>` / `<wxs>` `src` paths
  - Diagnostics for unclosed/mismatched tags, `wx:for` without `wx:key`, and broken `src` paths
- **WXSS** (`tree-sitter-css` + CSS LSP):
  - Validated `rpx` units (no false unknown-unit warnings) with `rpx -> px` hover conversion
  - WeChat component tag selectors, color decorators, formatting, and `@import "*.wxss"` Go-to-Definition + broken import diagnostics
  - Tolerates Tailwind CSS v4 directives (`@theme`, `@apply`, `@source`, `@utility`, `@custom-variant`)
- **WXS** (`tree-sitter-javascript`): syntax highlighting, brackets, and indentation

## Local Build & Install in Zed

```bash
cd lsp && npm install && npm run build && npm test && cd ..
cargo build --release --target wasm32-wasip2
```

1. Uninstall the older `WXML` extension in Zed Extensions if installed (so it does not conflict with `.wxml`).
2. Open the Command Palette (`Ctrl+Shift+P`), run **`zed: install dev extension`**, and select this folder.
3. (Optional) To also get Tailwind class completion inside `.wxml`, add to `~/.config/zed/settings.json`:

```json
{
  "languages": {
    "WXML": {
      "language_servers": ["wxml-lsp", "tailwindcss-language-server", "..."]
    }
  }
}
```
