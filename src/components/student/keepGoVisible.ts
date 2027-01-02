import type { FocusEvent } from 'react';

/**
 * Hướng 1 (bước 5): on a phone the on-screen keyboard must not hide the main button of a form.
 * On focus of a box, once the keyboard is up, scroll just enough that the form's main button
 * (data-st-go) sits above the keyboard, never so far that the box itself leaves the screen.
 * visualViewport is the part of the page the keyboard leaves visible (Safari, Chrome).
 */
export function keepGoVisible(e: FocusEvent<HTMLInputElement>) {
  const box = e.currentTarget;
  const go = box.form?.querySelector<HTMLElement>('[data-st-go]');
  if (!go) return;
  window.setTimeout(() => {
    const vv = window.visualViewport;
    const top = vv ? vv.offsetTop : 0;
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const over = go.getBoundingClientRect().bottom + 12 - bottom;
    const room = box.getBoundingClientRect().top - top - 12;
    const by = Math.min(over, room);
    if (by > 0) window.scrollBy({ top: by });
  }, 320);
}
