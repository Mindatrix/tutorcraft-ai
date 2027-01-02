// Deep links from the tutor help (HelpPanel) to the real control on "Lớp của tôi"
// (owner, 22/12/2026): /tutor/classes?focus=<target>. The page opens what is needed (the first class,
// the menu of a student, the stored classes), scrolls to the control marked data-help-target="<target>"
// and rings it in the focus colour for about 3 seconds. It only shows the place: nothing is pressed.

export const HELP_TARGETS = [
  'create-class',
  'class-code',
  'copy-class-code',
  'new-code',
  'reset-all-pins',
  'archive',
  'archived-toggle',
  'restore',
  'add-students',
  'add-students-submit',
  'student-list',
  'class-results',
  'reset-pin',
  'unlock',
  'sign-out-all',
  'rename',
  'delete-student',
] as const;
export type HelpTarget = (typeof HELP_TARGETS)[number];

/** What has to be open before the control shows: nothing, a class, a student's menu, a stored class. */
export type HelpScope = 'page' | 'class' | 'student' | 'archived';
export const HELP_SCOPE: Record<HelpTarget, HelpScope> = {
  'create-class': 'page',
  'archived-toggle': 'page',
  'class-code': 'class',
  'copy-class-code': 'class',
  'new-code': 'class',
  'reset-all-pins': 'class',
  archive: 'class',
  'add-students': 'class',
  'add-students-submit': 'class',
  'student-list': 'class',
  'class-results': 'class',
  'reset-pin': 'student',
  unlock: 'student',
  'sign-out-all': 'student',
  rename: 'student',
  'delete-student': 'student',
  restore: 'archived',
};

export const HELP_FOCUS_PARAM = 'focus';
/** Sent by the help when the tutor is already on the class page (the page stays mounted). */
export const HELP_FOCUS_EVENT = 'tc-help-focus';

export const isHelpTarget = (v: unknown): v is HelpTarget => typeof v === 'string' && (HELP_TARGETS as readonly string[]).includes(v);

export const helpHref = (target: HelpTarget) => `/tutor/classes?${HELP_FOCUS_PARAM}=${target}`;

/** The target in a URL query ("?focus=reset-pin"), or null. */
export function readHelpFocus(search: string): HelpTarget | null {
  const v = new URLSearchParams(search).get(HELP_FOCUS_PARAM);
  return isHelpTarget(v) ? v : null;
}

/** The control shown when the target cannot be: no locked student → the student list, and so on. */
export function helpFallback(target: HelpTarget): HelpTarget | null {
  if (HELP_SCOPE[target] === 'student' || target === 'class-results') return 'student-list';
  if (target === 'student-list') return 'add-students';
  if (target === 'restore') return 'archive';
  return null;
}

/** Whose menu to open for a student target: a locked student to unlock, else the first one. */
export function pickHelpStudent<S extends { id: string; lockedUntil?: number | null; lockedForever?: boolean }>(target: HelpTarget, students: S[]): string | null {
  if (!students.length) return null;
  if (target === 'unlock') return (students.find((s) => s.lockedForever || s.lockedUntil) ?? null)?.id ?? null;
  return students[0].id;
}

export const HELP_FLASH_MS = 3000;

/**
 * Waits (up to ~3 s) for the control to show, scrolls to it (no animation when the tutor asks for
 * reduced motion), moves keyboard focus to it and rings it for HELP_FLASH_MS. Falls back to the
 * fallback control when the target never shows (for example "Mở khoá" when no student is locked).
 */
export function flashHelpTarget(target: HelpTarget, fallback: HelpTarget | null = helpFallback(target)): () => void {
  let stopped = false;
  let tries = 0;
  let clear: number | undefined;
  const find = (t: HelpTarget) => document.querySelector<HTMLElement>(`[data-help-target="${t}"]`);
  const ring = (el: HTMLElement) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    if (el.matches('button, a[href], input, textarea, select, summary')) el.focus({ preventScroll: true });
    el.setAttribute('data-help-flash', '');
    clear = window.setTimeout(() => el.removeAttribute('data-help-flash'), HELP_FLASH_MS);
  };
  const look = () => {
    if (stopped) return;
    const el = find(target) ?? (tries > 20 && fallback ? find(fallback) : null);
    if (el) return ring(el);
    if (++tries < 30) window.setTimeout(look, 100);
  };
  look();
  return () => {
    stopped = true;
    if (clear) window.clearTimeout(clear);
  };
}
