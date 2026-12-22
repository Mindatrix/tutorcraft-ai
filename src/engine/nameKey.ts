// Text folding for student accounts (owner, 08/12/2026): the same key when a tutor adds a name and
// when the student types it at sign-in. Accents dropped, đ → d, lower case, spaces squeezed:
// "  Bình  An " and "binh an" are the same student. Also used to search the tutor help panel.

/** Vietnamese text without accents, lower case, single spaces. */
export function foldVi(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}
