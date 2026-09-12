import React from 'react';
import { parseMarkdown } from './markdownParser';
import {
  TitleCard, SummaryCard, KeyPointsCard, TechnologiesCard,
  ArchitectureCard, ResultsCard, ConceptsCard, CodeBlockCard,
  ReferencesCard, ConclusionCard, GenericCard, TechnicalDetailsCard,
  CitationChips,
} from './ResponseCards';

const COMPONENT_MAP = {
  title: ({ s }) => <TitleCard title={s.title} />,
  summary: ({ s }) => (
    <SummaryCard
      title={s.title}
      text={s.plainText || s.items?.join(' ')}
    />
  ),
  keyPoints: ({ s }) => <KeyPointsCard title={s.title} items={s.items} />,
  technologies: ({ s }) => <TechnologiesCard title={s.title} items={s.items} />,
  architecture: ({ s }) => <ArchitectureCard title={s.title} text={s.plainText} items={s.items} />,
  results: ({ s }) => <ResultsCard title={s.title} text={s.plainText} items={s.items} />,
  concepts: ({ s }) => <ConceptsCard title={s.title} pairs={s.pairs} items={s.items} />,
  references: ({ s }) => <ReferencesCard title={s.title} items={s.items} />,
  conclusion: ({ s }) => <ConclusionCard title={s.title} text={s.plainText} items={s.items} />,
  technicalDetails: ({ s }) => <TechnicalDetailsCard title={s.title} text={s.plainText} items={s.items} />,
  code: ({ s }) =>
    s.codeBlocks?.length
      ? s.codeBlocks.map((b, i) => <CodeBlockCard key={i} lang={b.lang} code={b.code} />)
      : null,
  generic: ({ s }) => (
    <GenericCard title={s.title} text={s.plainText} items={s.items} />
  ),
};

/**
 * AIResponseContainer
 * Parses the raw Markdown answer and renders each section as a dedicated card.
 */
export default function AIResponseContainer({ answer, citations }) {
  const sections = React.useMemo(() => parseMarkdown(answer), [answer]);

  if (!sections?.length) {
    return (
      <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-4 shadow-sm">
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
          {answer}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sections.map((s, idx) => {
        const Renderer = COMPONENT_MAP[s.type] || COMPONENT_MAP.generic;
        return (
          <div
            key={idx}
            className="animate-fadeSlideUp"
            style={{ animationDelay: `${idx * 60}ms`, animationFillMode: 'both' }}
          >
            <Renderer s={s} />
          </div>
        );
      })}

      {citations?.length > 0 && (
        <div
          className="animate-fadeSlideUp"
          style={{ animationDelay: `${sections.length * 60}ms`, animationFillMode: 'both' }}
        >
          <CitationChips citations={citations} />
        </div>
      )}
    </div>
  );
}
