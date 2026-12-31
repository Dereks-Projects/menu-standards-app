/*
 * Location: menu-standards-app/src/components/ui/TipKeys.tsx
 *
 * Lets the Escape key put a tooltip away (Tip.tsx, decision 113). A
 * tooltip covers what is under it, so there must be a way to dismiss it
 * without moving the pointer or the focus (WCAG 2.2, 1.4.13).
 *
 * How: pressing Escape sets data-tips="off" on the page, and
 * Tip.module.css hides every tooltip while that is set. The next time the
 * pointer moves or the focus changes, it is cleared, so tooltips work
 * again.
 *
 * It draws nothing. A screen that shows tooltips includes it once.
 *
 * A browser file: it listens for keys.
 */

"use client";

import { useEffect } from "react";

export function TipKeys() {
  useEffect(() => {
    const root = document.documentElement;
    const putAway = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        root.dataset.tips = "off";
      }
    };
    const bringBack = () => {
      delete root.dataset.tips;
    };
    document.addEventListener("keydown", putAway);
    document.addEventListener("pointermove", bringBack);
    document.addEventListener("focusin", bringBack);
    return () => {
      document.removeEventListener("keydown", putAway);
      document.removeEventListener("pointermove", bringBack);
      document.removeEventListener("focusin", bringBack);
      bringBack();
    };
  }, []);
  return null;
}
