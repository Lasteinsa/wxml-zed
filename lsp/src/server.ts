import {
  createConnection,
  Diagnostic,
  InitializeResult,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import {
  provideWxmlCompletions,
  provideWxmlDefinition,
  provideWxmlDiagnostics,
  provideWxmlHover,
} from './wxml/service';
import {
  provideWxssColorPresentations,
  provideWxssColors,
  provideWxssCompletions,
  provideWxssDefinition,
  provideWxssDiagnostics,
  provideWxssFormat,
  provideWxssHover,
  provideWxssSymbols,
} from './wxss/service';

const isWxssDocument = (doc: TextDocument): boolean =>
  doc.languageId === 'wxss' || doc.uri.endsWith('.wxss');

const isWxmlDocument = (doc: TextDocument): boolean =>
  doc.languageId === 'wxml' || doc.uri.endsWith('.wxml');

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

const validateDocument = (doc: TextDocument): void => {
  let diagnostics: Diagnostic[] = [];
  if (isWxmlDocument(doc)) {
    diagnostics = provideWxmlDiagnostics(doc);
  } else if (isWxssDocument(doc)) {
    diagnostics = provideWxssDiagnostics(doc);
  }
  void connection.sendDiagnostics({ uri: doc.uri, diagnostics });
};

connection.onInitialize((): InitializeResult => ({
  capabilities: {
    textDocumentSync: TextDocumentSyncKind.Incremental,
    completionProvider: {
      resolveProvider: false,
      triggerCharacters: ['<', ' ', ':', '-', '"', "'", '.', '/', '@'],
    },
    hoverProvider: true,
    definitionProvider: true,
    colorProvider: true,
    documentSymbolProvider: true,
    documentFormattingProvider: true,
  },
}));

documents.onDidOpen((event) => validateDocument(event.document));
documents.onDidChangeContent((change) => validateDocument(change.document));
documents.onDidClose((event) => {
  void connection.sendDiagnostics({ uri: event.document.uri, diagnostics: [] });
});

connection.onCompletion((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc) return [];
  if (isWxmlDocument(doc)) return provideWxmlCompletions(doc, params.position);
  if (isWxssDocument(doc)) return provideWxssCompletions(doc, params.position);
  return [];
});

connection.onHover((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc) return null;
  if (isWxmlDocument(doc)) return provideWxmlHover(doc, params.position);
  if (isWxssDocument(doc)) return provideWxssHover(doc, params.position);
  return null;
});

connection.onDefinition((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc) return null;
  if (isWxmlDocument(doc)) return provideWxmlDefinition(doc, params.position);
  if (isWxssDocument(doc)) return provideWxssDefinition(doc, params.position);
  return null;
});

connection.onDocumentColor((params) => {
  const doc = documents.get(params.textDocument.uri);
  return doc && isWxssDocument(doc) ? provideWxssColors(doc) : [];
});

connection.onColorPresentation((params) => {
  const doc = documents.get(params.textDocument.uri);
  return doc && isWxssDocument(doc)
    ? provideWxssColorPresentations(doc, params.color, params.range)
    : [];
});

connection.onDocumentSymbol((params) => {
  const doc = documents.get(params.textDocument.uri);
  return doc && isWxssDocument(doc) ? provideWxssSymbols(doc) : [];
});

connection.onDocumentFormatting((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc || !isWxssDocument(doc)) return [];
  const lastLine = Math.max(0, doc.lineCount - 1);
  const fullRange = {
    start: { line: 0, character: 0 },
    end: { line: lastLine, character: Number.MAX_SAFE_INTEGER },
  };
  return provideWxssFormat(doc, fullRange, {
    tabSize: params.options.tabSize,
    insertSpaces: params.options.insertSpaces,
  });
});

documents.listen(connection);
connection.listen();
