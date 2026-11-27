import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { Position } from 'vscode-languageserver/node';
import { pathToUri } from '../wxml/projectResolver';
import {
  provideWxmlCompletions,
  provideWxmlDefinition,
  provideWxmlDiagnostics,
  provideWxmlHover,
} from '../wxml/service';
import {
  provideWxssCompletions,
  provideWxssDefinition,
  provideWxssDiagnostics,
  provideWxssHover,
} from '../wxss/service';

const makeDoc = (filePath: string, lang: 'wxml' | 'wxss', content: string) =>
  TextDocument.create(pathToUri(filePath), lang, 1, content);

test('WXML completions, hover, go-to-definition, and diagnostics work across component/wxss/ts files', () => {
  const root = mkdtempSync(join(tmpdir(), 'wxml-zed-test-'));
  try {
    mkdirSync(join(root, 'components/badge'), { recursive: true });
    mkdirSync(join(root, 'pages/demo'), { recursive: true });

    writeFileSync(join(root, 'app.json'), '{"pages":["pages/demo/index"]}');
    writeFileSync(join(root, 'app.wxss'), '.global-pill { padding: 8rpx; }\n');
    writeFileSync(join(root, 'components/badge/index.wxml'), '<text>{{label}}</text>\n');
    writeFileSync(
      join(root, 'components/badge/index.ts'),
      'Component({\n  properties: {\n    label: { type: String, value: "" },\n  },\n});\n',
    );
    writeFileSync(
      join(root, 'pages/demo/index.json'),
      '{"usingComponents":{"my-badge":"/components/badge/index"}}',
    );
    writeFileSync(join(root, 'pages/demo/index.wxss'), '.hero-box {\n  width: 100rpx;\n}\n');
    writeFileSync(
      join(root, 'pages/demo/index.ts'),
      'Page({\n  data: {\n    title: "Hi",\n  },\n  onTapHero() {\n    console.log("tap");\n  },\n});\n',
    );

    const wxmlPath = join(root, 'pages/demo/index.wxml');

    const tagCompletions = provideWxmlCompletions(
      makeDoc(wxmlPath, 'wxml', '<my'),
      Position.create(0, 3),
    );
    assert.ok(tagCompletions.some((i) => i.label === 'my-badge'));
    assert.ok(tagCompletions.some((i) => i.label === 'view'));

    const attrCompletions = provideWxmlCompletions(
      makeDoc(wxmlPath, 'wxml', '<my-badge '),
      Position.create(0, 10),
    );
    assert.ok(attrCompletions.some((i) => i.label === 'label'));

    const classCompletions = provideWxmlCompletions(
      makeDoc(wxmlPath, 'wxml', '<view class="'),
      Position.create(0, 13),
    );
    assert.ok(classCompletions.some((i) => i.label === 'hero-box'));
    assert.ok(classCompletions.some((i) => i.label === 'global-pill'));

    const hover = provideWxmlHover(
      makeDoc(wxmlPath, 'wxml', '<scroll-view scroll-y>'),
      Position.create(0, 3),
    );
    assert.ok(hover);

    const sampleDoc = makeDoc(
      wxmlPath,
      'wxml',
      '<my-badge class="hero-box" bindtap="onTapHero" label="{{title}}" />\n<view wx:for="{{items}}"></view>\n',
    );
    const compDef = provideWxmlDefinition(sampleDoc, Position.create(0, 3));
    assert.ok(compDef?.uri.endsWith('/components/badge/index.wxml'));

    const classDef = provideWxmlDefinition(sampleDoc, Position.create(0, 20));
    assert.ok(classDef?.uri.endsWith('/pages/demo/index.wxss'));

    const handlerDef = provideWxmlDefinition(sampleDoc, Position.create(0, 40));
    assert.ok(handlerDef?.uri.endsWith('/pages/demo/index.ts'));
    assert.equal(handlerDef?.range.start.line, 4);

    const diags = provideWxmlDiagnostics(sampleDoc);
    assert.equal(diags.length, 1);
    assert.match(diags[0].message, /wx:key/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('WXSS accepts rpx without warnings, provides px hover, and resolves @import', () => {
  const root = mkdtempSync(join(tmpdir(), 'wxss-zed-test-'));
  try {
    writeFileSync(join(root, 'app.json'), '{}');
    writeFileSync(join(root, 'tokens.wxss'), '.card { color: #18181b; }\n');
    const mainWxss = join(root, 'index.wxss');
    const doc = makeDoc(
      mainWxss,
      'wxss',
      '@import "./tokens.wxss";\n.box {\n  width: 240rpx;\n  height: 12rpx;\n}\n',
    );

    const diags = provideWxssDiagnostics(doc);
    assert.deepEqual(diags, []);

    const hover = provideWxssHover(doc, Position.create(2, 12));
    assert.ok(hover);
    assert.match(JSON.stringify(hover), /120px/);

    const def = provideWxssDefinition(doc, Position.create(0, 12));
    assert.ok(def?.uri.endsWith('/tokens.wxss'));

    const completions = provideWxssCompletions(
      makeDoc(mainWxss, 'wxss', '.box { margin: 16'),
      Position.create(0, 17),
    );
    assert.ok(completions.some((i) => i.label === 'rpx'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('WXML resolves <wxs src> / global app.json components and WXSS tolerates Tailwind directives', () => {
  const root = mkdtempSync(join(tmpdir(), 'wxml-global-test-'));
  try {
    mkdirSync(join(root, 'src/components/float-btn'), { recursive: true });
    mkdirSync(join(root, 'src/shared/wxs'), { recursive: true });
    mkdirSync(join(root, 'src/pages/home'), { recursive: true });

    writeFileSync(
      join(root, 'src/app.json'),
      JSON.stringify({
        pages: ['pages/home/index'],
        usingComponents: { 'float-btn': '/components/float-btn/index' },
      }),
    );
    writeFileSync(join(root, 'src/components/float-btn/index.wxml'), '<view>C</view>\n');
    writeFileSync(join(root, 'src/shared/wxs/format.wxs'), 'module.exports = { fmt: function(v) { return v; } };\n');

    const homeWxml = join(root, 'src/pages/home/index.wxml');
    const doc = makeDoc(
      homeWxml,
      'wxml',
      '<wxs src="../../shared/wxs/format.wxs" module="fmt" />\n<float-btn />\n<wxs src="./missing.wxs" module="bad" />\n',
    );
    const wxsDef = provideWxmlDefinition(doc, Position.create(0, 15));
    assert.ok(wxsDef?.uri.endsWith('/src/shared/wxs/format.wxs'));

    const floatDef = provideWxmlDefinition(doc, Position.create(1, 3));
    assert.ok(floatDef?.uri.endsWith('/src/components/float-btn/index.wxml'));

    const diags = provideWxmlDiagnostics(doc);
    assert.equal(diags.length, 1);
    assert.match(diags[0].message, /missing\.wxs/);

    const wxssDoc = makeDoc(
      join(root, 'src/pages/home/index.wxss'),
      'wxss',
      '.pill {\n  @apply flex items-center;\n  padding: 16rpx;\n}\n',
    );
    assert.deepEqual(provideWxssDiagnostics(wxssDoc), []);

    const exprDoc = makeDoc(
      homeWxml,
      'wxml',
      '<view>\n  <wxs module="m">module.exports = { gt: function(a, b) { return a > b && a < 10; } };</wxs>\n  <float-btn wx:if="{{count > 0}}" />\n</view>\n',
    );
    assert.deepEqual(provideWxmlDiagnostics(exprDoc), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
