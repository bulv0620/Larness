import { create } from "zustand";

export interface AuthConnectionNotice {
  message: string;
  retry: () => void;
  dismiss: () => void;
}

interface ConnectionNoticeState {
  authNotice: AuthConnectionNotice | null;
  setAuthNotice: (notice: AuthConnectionNotice | null) => void;
}

/**
 * The auth revalidation failure is one global connection source. It is kept in
 * a small store so it can appear in the session title anomaly entry when a
 * conversation title exists, and stays a standalone toast where it does not.
 */
export const useConnectionNoticeStore = create<ConnectionNoticeState>((set) => ({
  authNotice: null,
  setAuthNotice: (authNotice) =>
    set((state) => (state.authNotice === authNotice ? state : { authNotice })),
}));
