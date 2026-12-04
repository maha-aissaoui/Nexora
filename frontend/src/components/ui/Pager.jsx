import { ChevronLeft, ChevronRight } from 'lucide-react';

function pageWindow(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1]);
  const list = [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  return list.flatMap((p, i) => (i > 0 && p - list[i - 1] > 1 ? ['gap-' + p, p] : [p]));
}

export default function Pager({ page, pages, from, to, total, onPage, noun = 'incidents' }) {
  return (
    <nav className="pager" aria-label="Pagination">
      <span>{total === 0 ? `No ${noun}` : `Showing ${from}–${to} of ${total} ${noun}`}</span>
      {pages > 1 && (
        <div className="pager__nav">
          <button type="button" className="btn btn--sm icon-btn" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page"><ChevronLeft size={14} /></button>
          {pageWindow(page, pages).map((p) => (typeof p === 'string'
            ? <span key={p} className="muted" aria-hidden="true">…</span>
            : <button key={p} type="button" className="btn btn--sm icon-btn" onClick={() => onPage(p)} aria-current={p === page ? 'page' : undefined} aria-label={`Page ${p}`}>{p}</button>))}
          <button type="button" className="btn btn--sm icon-btn" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page"><ChevronRight size={14} /></button>
        </div>
      )}
    </nav>
  );
}
