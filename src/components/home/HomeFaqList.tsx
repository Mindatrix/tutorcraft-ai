'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import type { HomeFaq } from './homeData';

// "Câu hỏi thường gặp" (trang bìa v2, 23/12/2026): each question is a button (≥ 48 px) that opens its
// answer right under it (aria-expanded, aria-controls). Several can be open at once.

export default function HomeFaqList({ items }: { items: HomeFaq[] }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const ids = useId();
  const flip = (i: number) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <ul className="divide-y divide-tc-line border-y border-tc-line" data-home-faq>
      {items.map((f, i) => {
        const on = open.has(i);
        return (
          <li key={f.q}>
            <h3>
              <button
                type="button"
                id={`${ids}-q${i}`}
                aria-expanded={on}
                aria-controls={`${ids}-a${i}`}
                onClick={() => flip(i)}
                className="flex min-h-12 w-full items-center justify-between gap-4 py-4 text-left text-lg font-semibold text-tc-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
              >
                {f.q}
                <Plus className={`h-5 w-5 shrink-0 text-tc-sea-text motion-safe:transition-transform motion-safe:duration-300 ${on ? 'rotate-45' : ''}`} aria-hidden="true" />
              </button>
            </h3>
            <div id={`${ids}-a${i}`} role="region" aria-labelledby={`${ids}-q${i}`} hidden={!on} className="pb-5 pr-9 text-base leading-relaxed text-tc-ash">
              <p>{f.a}</p>
              {f.link && (
                <Link href={f.link.href} className="mt-2 inline-flex min-h-11 items-center font-semibold text-tc-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus">
                  {f.link.label}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
