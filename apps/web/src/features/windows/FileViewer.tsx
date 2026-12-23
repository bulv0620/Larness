import type { FileDocument } from "@larness/shared";
import Editor from "@monaco-editor/react";
import { useTheme } from "@/app/ThemeProvider";
import { LARNESS_MONACO_DARK, LARNESS_MONACO_LIGHT } from "@/lib/monaco";

export default function FileViewer({ doc }: { doc: FileDocument }) {
  const { resolved } = useTheme();

  return (
    <Editor
      height="100%"
      path={doc.path}
      defaultLanguage={doc.language}
      value={doc.content}
      theme={resolved === "dark" ? LARNESS_MONACO_DARK : LARNESS_MONACO_LIGHT}
      options={{
        readOnly: true,
        domReadOnly: true,
        automaticLayout: true,
        minimap: { enabled: false },
        glyphMargin: false,
        folding: false,
        lineNumbersMinChars: 3,
        lineDecorationsWidth: 23,
        fontSize: 13,
        lineHeight: 21,
        fontFamily:
          'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
        padding: { top: 0, bottom: 0 },
        scrollBeyondLastLine: false,
        renderLineHighlight: "none",
        wordWrap: "off",
        smoothScrolling: true,
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
      }}
    />
  );
}
