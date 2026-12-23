import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import CssWorker from "monaco-editor/language/css/css.worker.js?worker";
import HtmlWorker from "monaco-editor/language/html/html.worker.js?worker";
import JsonWorker from "monaco-editor/language/json/json.worker.js?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";

(
  self as unknown as {
    MonacoEnvironment?: { getWorker: (_moduleId: string, label: string) => Worker };
  }
).MonacoEnvironment = {
  getWorker: (_moduleId, label) => {
    if (label === "typescript" || label === "javascript") return new TsWorker();
    if (label === "json") return new JsonWorker();
    if (label === "css" || label === "scss" || label === "less") return new CssWorker();
    if (label === "html" || label === "handlebars" || label === "razor") return new HtmlWorker();
    return new EditorWorker();
  },
};

loader.config({ monaco });

const lightTokens = {
  comment: "747a86",
  string: "256b4b",
  keyword: "5848a8",
  number: "9a4a1e",
  fn: "2f5b9e",
  type: "855a12",
  delimiter: "4a5260",
  text: "39414e",
};

const darkTokens = {
  comment: "8d94a1",
  string: "86d6ae",
  keyword: "c4b5fd",
  number: "f0a07b",
  fn: "a8c4ff",
  type: "f0c27b",
  delimiter: "a3a8b2",
  text: "c9ced8",
};

function tokenRules(tokens: typeof lightTokens) {
  return [
    { token: "comment", foreground: tokens.comment },
    { token: "string", foreground: tokens.string },
    { token: "keyword", foreground: tokens.keyword },
    { token: "number", foreground: tokens.number },
    { token: "number.hex", foreground: tokens.number },
    { token: "type", foreground: tokens.type },
    { token: "type.identifier", foreground: tokens.type },
    { token: "identifier", foreground: tokens.text },
    { token: "variable", foreground: tokens.text },
    { token: "delimiter", foreground: tokens.delimiter },
    { token: "tag", foreground: tokens.keyword },
    { token: "attribute.name", foreground: tokens.type },
    { token: "attribute.value", foreground: tokens.string },
    { token: "metatag", foreground: tokens.keyword },
  ];
}

/** Monaco surfaces mirror the V3.2.1 content background in both themes. */
export const LARNESS_MONACO_LIGHT = "larness-light";
export const LARNESS_MONACO_DARK = "larness-dark";

monaco.editor.defineTheme(LARNESS_MONACO_LIGHT, {
  base: "vs",
  inherit: true,
  rules: tokenRules(lightTokens),
  colors: {
    "editor.background": "#ffffff",
    "editor.foreground": "#1d1d1f",
    "editorGutter.background": "#ffffff",
    "editorLineNumber.foreground": "#656a74",
    "editorLineNumber.activeForeground": "#1d1d1f",
    "editor.lineHighlightBackground": "#00000000",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#e5ecfc",
    "editor.inactiveSelectionBackground": "#e9ebef",
    "editorCursor.foreground": "#4769b2",
    "editorIndentGuide.background1": "#e9ebef",
    "editorIndentGuide.activeBackground1": "#dde0e6",
    "editorWhitespace.foreground": "#dde0e6",
    "scrollbarSlider.background": "#dde0e680",
    "scrollbarSlider.hoverBackground": "#c5cad4",
    "scrollbarSlider.activeBackground": "#a0a5ae",
  },
});

monaco.editor.defineTheme(LARNESS_MONACO_DARK, {
  base: "vs-dark",
  inherit: true,
  rules: tokenRules(darkTokens),
  colors: {
    "editor.background": "#191b1f",
    "editor.foreground": "#f5f5f7",
    "editorGutter.background": "#191b1f",
    "editorLineNumber.foreground": "#949aa5",
    "editorLineNumber.activeForeground": "#f5f5f7",
    "editor.lineHighlightBackground": "#00000000",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#22304c",
    "editor.inactiveSelectionBackground": "#24272d",
    "editorCursor.foreground": "#a8c4ff",
    "editorIndentGuide.background1": "#ffffff13",
    "editorIndentGuide.activeBackground1": "#ffffff26",
    "editorWhitespace.foreground": "#ffffff1f",
    "scrollbarSlider.background": "#ffffff1f",
    "scrollbarSlider.hoverBackground": "#ffffff33",
    "scrollbarSlider.activeBackground": "#ffffff4d",
  },
});
