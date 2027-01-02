// Nút quay về (02/01/2027): the links between a deck's pages and Báo cáo luyện tập (?deck=<id>).

/** Nút quay về (02/01/2027): a deck id as the links put it (letters, digits, - and _). */
export function validReportDeckId(raw: string | null): string | null {
  return raw && /^[A-Za-z0-9_-]{1,80}$/.test(raw) ? raw : null;
}

/** The report's way back: the deck it came from ("Bộ thẻ") when known, else Thư viện. */
export function reportBack(deckId: string | null): { href: string; label: string } {
  const id = validReportDeckId(deckId);
  return id ? { href: `/flashcard-demo/deck/${encodeURIComponent(id)}`, label: 'Bộ thẻ' } : { href: '/flashcard-demo', label: 'Thư viện' };
}

/** The link to the report from a deck's pages (DeckDetailView, PracticeView). */
export function reportHref(deckId: string): string {
  const id = validReportDeckId(deckId);
  return id ? `/flashcard-demo/report?deck=${encodeURIComponent(id)}` : '/flashcard-demo/report';
}
