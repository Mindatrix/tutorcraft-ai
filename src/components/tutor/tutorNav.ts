// The tutor menu (N2, 21/12/2026): one list, in this order, every item on a route that exists
// (Đạt chose each one); "Công cụ" (N4) opens the tools page /tools. The Game Studio (/tutor/create) is not
// an item: it opens from "Soạn bài mới" on Bàn làm việc, and lights "Giao bài" (making a lesson
// belongs with giving it). Hướng 1 (Đạt, 22/12/2026): the item is called "Bài"; on a phone the bar at the
// bottom shows Bàn làm việc, Bài, Lớp and "Thêm", which opens Kết quả, Chơi trên lớp and Công cụ.

export type TutorNavId = 'home' | 'lessons' | 'classes' | 'results' | 'play' | 'tools';

export interface TutorNavItem {
  id: TutorNavId;
  label: string;
  href: string;
}

export const TUTOR_HOME = '/tutor';
export const TUTOR_CREATE = '/tutor/create';
export const TUTOR_LESSONS = '/flashcard-demo/giao-bai?source=api';
export const TUTOR_RESULTS = '/flashcard-demo/bao-cao-o-nha?source=api';

export const TUTOR_NAV: readonly TutorNavItem[] = [
  { id: 'home', label: 'Bàn làm việc', href: TUTOR_HOME },
  { id: 'lessons', label: 'Bài', href: TUTOR_LESSONS },
  { id: 'classes', label: 'Lớp', href: '/tutor/classes' },
  { id: 'results', label: 'Kết quả', href: TUTOR_RESULTS },
  // A class match needs a battle (/tutor/match?battle=…): it starts from the battle list.
  { id: 'play', label: 'Chơi trên lớp', href: '/tutor/battles' },
  // N4: every tool on one page (open without signing in).
  { id: 'tools', label: 'Công cụ', href: '/tools' },
];

/** The phone's bottom bar: these three, then "Thêm". */
export const TUTOR_NAV_PHONE: readonly TutorNavId[] = ['home', 'lessons', 'classes'];
/** What "Thêm" opens on a phone (with the account and sign-out). */
export const TUTOR_NAV_MORE: readonly TutorNavId[] = ['results', 'play', 'tools'];

/** The pages of TutorShell, as they name themselves. */
export type TutorPage = 'home' | 'create' | 'lessons' | 'results' | 'battles' | 'match' | 'classes';

/** The menu item a page lights up (aria-current). The Studio (create) lights "Giao bài". */
export function tutorNavCurrent(page: TutorPage): TutorNavId | null {
  if (page === 'home') return 'home';
  if (page === 'create' || page === 'lessons') return 'lessons';
  if (page === 'results') return 'results';
  if (page === 'classes') return 'classes';
  if (page === 'battles' || page === 'match') return 'play';
  return null;
}
