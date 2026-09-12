import React from 'react';
import {
  FileText, Star, Cpu, GitBranch, Code2, TrendingUp,
  Lightbulb, BookOpen, CheckCircle, ChevronDown, ChevronUp,
  Copy, ExternalLink, Hash,
} from 'lucide-react';

// ─────────────────────────────────────────────────────────────
// Shared primitives
// ─────────────────────────────────────────────────────────────

function SectionWrapper({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

function SectionHeader({ icon: Icon, title, iconBg = 'bg-blue-50 dark:bg-blue-900/30', iconColor = 'text-blue-600 dark:text-blue-400' }) {
  return (
    <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-50 dark:border-slate-700">
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
        <Icon className={`h-4 w-4 ${iconColor}`} />
      </div>
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 tracking-tight">{title}</h3>
    </div>
  );
}

function InlineBadge({ text }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
      {text}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// Title card
// ─────────────────────────────────────────────────────────────
export function TitleCard({ title }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-900/30">
        <Hash className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
      </div>
      <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">{title}</h2>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Summary card
// ─────────────────────────────────────────────────────────────
export function SummaryCard({ title, text }) {
  return (
    <SectionWrapper>
      <SectionHeader icon={FileText} title={title || 'Summary'} iconBg="bg-blue-50 dark:bg-blue-900/30" iconColor="text-blue-600 dark:text-blue-400" />
      <div className="px-5 py-4">
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{text}</p>
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Key Points card
// ─────────────────────────────────────────────────────────────
export function KeyPointsCard({ title, items }) {
  if (!items?.length) return null;
  return (
    <SectionWrapper>
      <SectionHeader icon={Star} title={title || 'Key Points'} iconBg="bg-amber-50 dark:bg-amber-900/30" iconColor="text-amber-500 dark:text-amber-400" />
      <ul className="divide-y divide-slate-50 dark:divide-slate-700">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-3 px-5 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-700/40 transition-colors">
            <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40">
              <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400">{i + 1}</span>
            </div>
            <span className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{stripInlineMarkdown(item)}</span>
          </li>
        ))}
      </ul>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Technologies card — renders as badges
// ─────────────────────────────────────────────────────────────
export function TechnologiesCard({ title, items }) {
  if (!items?.length) return null;

  const COLORS = [
    'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-700',
    'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-700',
    'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700',
    'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700',
    'bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-700',
    'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-700',
  ];

  return (
    <SectionWrapper>
      <SectionHeader icon={Cpu} title={title || 'Technologies'} iconBg="bg-purple-50 dark:bg-purple-900/30" iconColor="text-purple-600 dark:text-purple-400" />
      <div className="flex flex-wrap gap-2 px-5 py-4">
        {items.map((tech, i) => {
          const label = stripInlineMarkdown(tech).replace(/^[-*•]\s*/, '').trim();
          if (!label) return null;
          return (
            <span
              key={i}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${COLORS[i % COLORS.length]}`}
            >
              <Cpu className="h-3 w-3 opacity-70" />
              {label}
            </span>
          );
        })}
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Architecture card
// ─────────────────────────────────────────────────────────────
export function ArchitectureCard({ title, text, items }) {
  return (
    <SectionWrapper>
      <SectionHeader icon={GitBranch} title={title || 'Architecture'} iconBg="bg-indigo-50 dark:bg-indigo-900/30" iconColor="text-indigo-600 dark:text-indigo-400" />
      <div className="px-5 py-4 space-y-3">
        {text && <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{text}</p>}
        {items?.length > 0 && (
          <ol className="space-y-2">
            {items.map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-800 text-[9px] font-bold text-indigo-700 dark:text-indigo-300">
                  {i + 1}
                </span>
                <span className="text-sm text-slate-700 dark:text-slate-300">{stripInlineMarkdown(step)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Results / Achievements card
// ─────────────────────────────────────────────────────────────
export function ResultsCard({ title, items, text }) {
  return (
    <SectionWrapper>
      <SectionHeader icon={TrendingUp} title={title || 'Results'} iconBg="bg-emerald-50 dark:bg-emerald-900/30" iconColor="text-emerald-600 dark:text-emerald-400" />
      <div className="px-5 py-4 space-y-2">
        {text && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>}
        {items?.length > 0 && (
          <ul className="space-y-2">
            {items.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span className="text-sm text-slate-700 dark:text-slate-300">{stripInlineMarkdown(item)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Concepts / Glossary — accordion
// ─────────────────────────────────────────────────────────────
export function ConceptsCard({ title, pairs, items }) {
  const [open, setOpen] = React.useState(true);

  const entries = pairs?.length
    ? pairs
    : items?.map((i) => {
        const colonIdx = i.indexOf(':');
        return colonIdx > -1
          ? { key: i.slice(0, colonIdx).trim(), value: i.slice(colonIdx + 1).trim() }
          : { key: i, value: '' };
      }) ?? [];

  if (!entries.length) return null;

  return (
    <SectionWrapper>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full text-left"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-50 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-900/30">
              <Lightbulb className="h-4 w-4 text-amber-500 dark:text-amber-400" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title || 'Key Concepts'}</h3>
          </div>
          {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
        </div>
      </button>
      {open && (
        <dl className="divide-y divide-slate-50 dark:divide-slate-700">
          {entries.map(({ key, value }, i) => (
            <div key={i} className="px-5 py-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">{key}</dt>
              {value && <dd className="text-sm text-slate-700 dark:text-slate-300">{value}</dd>}
            </div>
          ))}
        </dl>
      )}
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Code block card
// ─────────────────────────────────────────────────────────────
export function CodeBlockCard({ lang, code }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <SectionWrapper>
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">{lang || 'code'}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-md bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
        >
          <Copy className="h-3 w-3" />
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto px-5 py-4 text-[12px] leading-relaxed text-slate-800 dark:text-slate-200 font-mono bg-slate-50/50 dark:bg-slate-900/50">
        <code>{code}</code>
      </pre>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// References card — chips
// ─────────────────────────────────────────────────────────────
export function ReferencesCard({ title, items }) {
  if (!items?.length) return null;
  return (
    <SectionWrapper>
      <SectionHeader icon={BookOpen} title={title || 'References'} iconBg="bg-slate-100 dark:bg-slate-700" iconColor="text-slate-500 dark:text-slate-400" />
      <div className="flex flex-wrap gap-2 px-5 py-4">
        {items.map((ref, i) => {
          const isUrl = /^https?:\/\//.test(ref.trim());
          return isUrl ? (
            <a
              key={i}
              href={ref.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:border-blue-300 dark:hover:border-blue-500 transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              {ref.trim()}
            </a>
          ) : (
            <span
              key={i}
              className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              {stripInlineMarkdown(ref)}
            </span>
          );
        })}
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Conclusion card
// ─────────────────────────────────────────────────────────────
export function ConclusionCard({ title, text, items }) {
  const body = text || items?.join(' ') || '';
  if (!body) return null;
  return (
    <SectionWrapper>
      <SectionHeader icon={CheckCircle} title={title || 'Conclusion'} iconBg="bg-emerald-50 dark:bg-emerald-900/30" iconColor="text-emerald-600 dark:text-emerald-400" />
      <div className="px-5 py-4">
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{body}</p>
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Citation chips row
// ─────────────────────────────────────────────────────────────
export function CitationChips({ citations }) {
  if (!Array.isArray(citations) || citations.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">Sources</p>
      <div className="flex flex-wrap gap-1.5">
        {citations.map((c, i) => {
          const label = typeof c === 'string'
            ? c
            : [c.document_title, c.page_number ? `p.${c.page_number}` : ''].filter(Boolean).join(' · ');
          return (
            <span
              key={i}
              className="inline-flex items-center gap-1 rounded-full border border-blue-100 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/30 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300"
            >
              <BookOpen className="h-3 w-3" />
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Generic section fallback
// ─────────────────────────────────────────────────────────────
export function GenericCard({ title, text, items }) {
  return (
    <SectionWrapper>
      {title && <SectionHeader icon={FileText} title={title} />}
      <div className="px-5 py-4 space-y-2">
        {text && <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{text}</p>}
        {items?.length > 0 && (
          <ul className="space-y-1.5">
            {items.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                {stripInlineMarkdown(item)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Technical details meta-wrapper
// ─────────────────────────────────────────────────────────────
export function TechnicalDetailsCard({ title, text, items }) {
  return (
    <SectionWrapper>
      <SectionHeader icon={Code2} title={title || 'Technical Details'} iconBg="bg-rose-50 dark:bg-rose-900/30" iconColor="text-rose-500 dark:text-rose-400" />
      <div className="px-5 py-4 space-y-2">
        {text && <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{text}</p>}
        {items?.length > 0 && (
          <ul className="space-y-2">
            {items.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                {stripInlineMarkdown(item)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionWrapper>
  );
}

// ─────────────────────────────────────────────────────────────
// Strip bold/italic markdown for plain display
// ─────────────────────────────────────────────────────────────
function stripInlineMarkdown(text = '') {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .trim();
}
