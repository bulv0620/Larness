import { create } from "zustand";

interface AttachmentDropState {
  /** Files dropped on the conversation surface and not yet handed to the Composer. */
  pending: File[];
  enqueue: (files: File[]) => void;
  /** Hands the batch over once; the Composer applies its attachment rules. */
  take: () => File[];
}

/**
 * A short-lived hand-off between the conversation drop surface and the
 * Composer. Files stay in memory only and are cleared by the first Composer
 * that consumes them.
 */
export const useAttachmentDropStore = create<AttachmentDropState>((set, get) => ({
  pending: [],
  enqueue: (files) => {
    if (files.length === 0) return;
    set((state) => ({ pending: [...state.pending, ...files] }));
  },
  take: () => {
    const pending = get().pending;
    if (pending.length > 0) set({ pending: [] });
    return pending;
  },
}));
