import { createContext, useContext, useEffect, useId } from "react";

/**
 * A phone sheet (a named Shell region) lends its close button to the first Panel inside it, so the sheet has one header
 * row (the panel's title with the close button beside it) instead of a close button on a row of its own.
 */
export interface SheetContextValue {
  /** The sheet's name, for the close button's label. */
  label: string;
  /** Whether the sheet is open as a sheet now (a phone); false on larger screens, where nothing is lent. */
  active: boolean;
  owner: string | null;
  claim: (id: string) => void;
  release: (id: string) => void;
  close: () => void;
}

export const SheetContext = /* @__PURE__ */ createContext<SheetContextValue | null>(null);

/** The sheet's close action when this panel is the one that shows it, else undefined. */
export function useSheetClose(): { label: string; close: () => void } | undefined {
  const sheet = useContext(SheetContext);
  const id = useId();
  const claim = sheet?.claim;
  const release = sheet?.release;
  useEffect(() => {
    if (!claim || !release) return;
    claim(id);
    return () => release(id);
  }, [claim, release, id]);
  return sheet && sheet.active && sheet.owner === id ? { label: sheet.label, close: sheet.close } : undefined;
}
