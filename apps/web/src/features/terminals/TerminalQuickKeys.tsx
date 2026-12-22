const QUICK_KEYS = [
  { id: "esc", label: "Esc", data: "\x1b" },
  { id: "tab", label: "Tab", data: "\t" },
  { id: "ctrl-c", label: "Ctrl+C", data: "\x03" },
  { id: "ctrl-d", label: "Ctrl+D", data: "\x04" },
  { id: "ctrl-l", label: "Ctrl+L", data: "\x0c" },
  { id: "up", label: "↑", data: "\x1b[A" },
  { id: "down", label: "↓", data: "\x1b[B" },
  { id: "left", label: "←", data: "\x1b[D" },
  { id: "right", label: "→", data: "\x1b[C" },
] as const;

export function TerminalQuickKeys({
  inputDisabled,
  copyDisabled = false,
  onSend,
  onCopy,
  onPaste,
}: {
  inputDisabled: boolean;
  copyDisabled?: boolean;
  onSend: (data: string) => void;
  onCopy: () => void;
  onPaste: () => void;
}) {
  return (
    <fieldset className="res321-term-quickkeys" aria-label="终端快捷键">
      {QUICK_KEYS.map((key) => (
        <button
          key={key.id}
          type="button"
          className="res321-term-key"
          aria-label={key.label}
          disabled={inputDisabled}
          onClick={() => onSend(key.data)}
        >
          {key.label}
        </button>
      ))}
      <button type="button" className="res321-term-key" disabled={copyDisabled} onClick={onCopy}>
        复制
      </button>
      <button type="button" className="res321-term-key" disabled={inputDisabled} onClick={onPaste}>
        粘贴
      </button>
    </fieldset>
  );
}
