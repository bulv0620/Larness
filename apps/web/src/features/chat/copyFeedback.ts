import { useCallback, useState } from "react";
import { copyText } from "@/lib/browser";

export interface CopyNotice {
  message: string;
  tone: "success" | "error";
}

/**
 * One clipboard action plus its transient feedback. Failures never fall back to
 * an inline bar or resize the button; callers render the unified Toast.
 */
export function useCopyFeedback() {
  const [notice, setNotice] = useState<CopyNotice | null>(null);
  const copy = useCallback((text: string, successMessage: string) => {
    void copyText(text)
      .then(() => setNotice({ message: successMessage, tone: "success" }))
      .catch(() => setNotice({ message: "复制失败，请手动选择文本", tone: "error" }));
  }, []);
  const clear = useCallback(() => setNotice(null), []);
  return { notice, copy, clear };
}
