import { createContext, useContext, useLayoutEffect, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

const UnsavedContext = createContext<Dispatch<SetStateAction<boolean>>>(() => {});

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  useLayoutEffect(() => {
    if (!dirty) return;
    const confirmLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", confirmLeave);
    return () => window.removeEventListener("beforeunload", confirmLeave);
  }, [dirty]);
  return <UnsavedContext.Provider value={setDirty}>{children}</UnsavedContext.Provider>;
}

export function useUnsavedChanges(dirty: boolean) {
  const report = useContext(UnsavedContext);
  useLayoutEffect(() => {
    report(dirty);
  }, [dirty, report]);
}
