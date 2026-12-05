import { useCallback } from "react";
import { useBeforeUnload, useBlocker, type BlockerFunction } from "react-router-dom";

/** Protect drafts on both in-app navigation and browser refresh/close. */
export function useUnsavedChanges(dirty: boolean | (() => boolean)) {
  const isDirty = useCallback(() => typeof dirty === "function" ? dirty() : dirty, [dirty]);
  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      isDirty() &&
      `${currentLocation.pathname}${currentLocation.search}` !==
        `${nextLocation.pathname}${nextLocation.search}`,
    [isDirty],
  );
  const blocker = useBlocker(shouldBlock);
  useBeforeUnload(
    useCallback(
      (event) => {
        if (isDirty()) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [isDirty],
    ),
  );
  return blocker;
}
