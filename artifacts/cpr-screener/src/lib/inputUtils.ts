import type { ChangeEvent } from "react";

/**
 * onChange helper for View-name inputs: always store the text in capitals
 * (like the Symbol box), without letting the caret jump to the end when
 * editing in the middle of the text.
 */
export function upperCaseInput(
  e: ChangeEvent<HTMLInputElement>,
  set: (v: string) => void,
) {
  const el = e.target;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  set(el.value.toUpperCase());
  requestAnimationFrame(() => {
    try {
      if (start !== null && end !== null) el.setSelectionRange(start, end);
    } catch {
      // input may have unmounted
    }
  });
}
