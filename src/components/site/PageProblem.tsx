import type { ReactNode } from 'react';

// Nút quay về (02/01/2027): the body of the 404 and error pages (app/not-found, app/error,
// app/global-error). One message, one main button, a secondary link; never the technical details.

export function PageProblem({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main data-tc-page data-tc-h1 data-page-problem className="flex min-h-[100dvh] w-full items-center justify-center bg-tc-paper px-4 py-10 text-tc-ink">
      <div className="w-full max-w-md space-y-4 text-center">
        <h1 className="font-display text-3xl font-extrabold">{title}</h1>
        <p className="text-lg text-tc-ash">{lead}</p>
        <div className="flex flex-col items-center gap-2">{children}</div>
      </div>
    </main>
  );
}
