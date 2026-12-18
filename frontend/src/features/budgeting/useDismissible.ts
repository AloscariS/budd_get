import { useEffect, type RefObject } from "react";

export function useDismissible(
  open: boolean,
  panel: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLElement | null>,
  close: () => void,
  pointerScope?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!open) return;
    function pointerDown(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (pointerScope && !pointerScope.current?.contains(event.target)) return;
      if (
        !panel.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        close();
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", pointerDown, true);
    document.addEventListener("keydown", keyDown, true);
    return () => {
      document.removeEventListener("pointerdown", pointerDown, true);
      document.removeEventListener("keydown", keyDown, true);
    };
  }, [open, panel, trigger, close, pointerScope]);
}
