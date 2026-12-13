import { Paperclip } from "lucide-react";
import "./conversation-drop.css";

/**
 * Visual-only drop target hint over the conversation. It never intercepts the
 * drag: `pointer-events-none` keeps every drag event on the elements below and
 * lets the surface handlers keep the state in sync.
 */
export function ConversationDropOverlay() {
  return (
    <div
      aria-hidden="true"
      data-testid="conversation-drop-overlay"
      className="conversation-drop pointer-events-none"
    >
      <div data-testid="conversation-drop-card" className="conversation-drop-card">
        <Paperclip
          className="conversation-drop-icon"
          size={16}
          strokeWidth={1.7}
          aria-hidden="true"
        />
        <div className="conversation-drop-copy">
          <p className="conversation-drop-title">松开以添加附件</p>
          <p className="conversation-drop-hint">图片、文档或代码文件 · 单个最大 20 MiB</p>
        </div>
      </div>
    </div>
  );
}
