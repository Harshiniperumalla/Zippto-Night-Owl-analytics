import { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Check, Search, X } from 'lucide-react';
import type { AnalyticsPayload } from '../types';

interface QuestionsViewProps {
  data: AnalyticsPayload;
}

export function QuestionsView({ data }: QuestionsViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [openSql, setOpenSql] = useState<number | null>(6);
  const [copiedNum, setCopiedNum] = useState<number | null>(null);

  const categories = ['ALL', ...Array.from(new Set(data.questions12.map((q) => q.category)))];

  const tokens = search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const filtered = data.questions12.filter((q) => {
    if (category !== 'ALL' && q.category !== category) return false;
    if (tokens.length > 0) {
      const haystack = `q${q.num} ${q.num} ${q.category} ${q.question} ${q.answer} ${q.detail} ${q.sql}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    }
    return true;
  });

  const handleCopy = async (num: number, sql: string) => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedNum(num);
      setTimeout(() => setCopiedNum(null), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            The 12 Business Questions (M3)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Every answer verified against cleaned, delivered orders (IST timestamps, duplicates &amp; test rows removed) with reproducible SQL.
          </p>
        </div>
        <a
          href="/api/export/sql"
          className="inline-flex items-center px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Download Full .sql File
        </a>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="relative flex-1 max-w-md"
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Q1–Q12, topic, answer, or SQL..."
              aria-label="Search 12 business questions"
              className="w-full h-9 pl-9 pr-8 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-900/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
          <div className="flex flex-wrap items-center gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {cat === 'ALL' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between px-1 text-xs text-slate-500">
          <span>
            Showing {filtered.length} of {data.questions12.length} questions
            {search.trim() ? ` matching "${search.trim()}"` : ''}
          </span>
          {(search.trim() || category !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('ALL');
              }}
              className="text-indigo-900 font-medium hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Answer Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="text-sm text-slate-600">
              No matching questions found for {search.trim() ? `"${search.trim()}"` : category}.
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('ALL');
              }}
              className="inline-flex items-center px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
            >
              Clear search &amp; filters
            </button>
          </div>
        ) : (
          filtered.map((q) => {
            const isOpen = openSql === q.num;
            return (
              <div key={q.num} className="transition-colors">
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 hover:bg-slate-50/70">
                  <div className="space-y-1 max-w-3xl">
                    <div className="text-xs font-medium text-slate-500">
                      Q{q.num} · {q.category}
                    </div>
                    <h2 className="text-sm font-semibold text-slate-900">{q.question}</h2>
                    <div className="text-sm font-mono font-semibold text-indigo-900 pt-0.5 tabular-nums">
                      {q.answer}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{q.detail}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setOpenSql(isOpen ? null : q.num)}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      {isOpen ? 'Hide SQL' : 'Show SQL'}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 bg-slate-50 border-t border-slate-100">
                    <div className="flex items-center justify-between py-2">
                      <span className="text-xs font-medium text-slate-500">PostgreSQL / DuckDB Query</span>
                      <button
                        onClick={() => handleCopy(q.num, q.sql)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                      >
                        {copiedNum === q.num ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy SQL
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-3.5 rounded-md bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                      <code>{q.sql}</code>
                    </pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
