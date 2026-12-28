"use client";

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { ProfileSheetModal } from "@/components/profile/ProfileSheet";

interface ProfileSheetContextValue {
  openProfile: (usernameOrId: string) => void;
  closeProfile: () => void;
}

const ProfileSheetContext = createContext<ProfileSheetContextValue>({
  openProfile: () => {},
  closeProfile: () => {},
});

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<string | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  const openProfile = useCallback((usernameOrId: string) => {
    const cleaned = usernameOrId.trim().replace(/^@/, "");
    if (!cleaned) return;
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      lastFocusRef.current = document.activeElement;
    }
    setTarget(cleaned);
  }, []);

  const closeProfile = useCallback(() => {
    setTarget(null);
    const prev = lastFocusRef.current;
    lastFocusRef.current = null;
    if (prev && typeof prev.focus === "function") {
      setTimeout(() => prev.focus(), 0);
    }
  }, []);

  const value = useMemo(
    () => ({ openProfile, closeProfile }),
    [openProfile, closeProfile]
  );

  return (
    <ProfileSheetContext.Provider value={value}>
      {children}
      <ProfileSheetModal target={target} onClose={closeProfile} />
    </ProfileSheetContext.Provider>
  );
}

export function useProfileSheet(): ProfileSheetContextValue {
  return useContext(ProfileSheetContext);
}
