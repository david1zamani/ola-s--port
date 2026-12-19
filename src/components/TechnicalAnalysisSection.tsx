import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Pencil } from 'lucide-react';
import { useCMS } from '../context/CMSContext';
import { useEditorPreview } from '../context/CMSEditorContext';
import { INITIAL_SITE_CONTENT } from '../data/initialCmsData';
import { OptimizedThumbnail } from './cms/OptimizedThumbnail';

export const TechnicalAnalysisSection: React.FC = () => {
  const { database } = useCMS();
  const { isEditorPreview, selectedComponentId, selectComponent } = useEditorPreview();
  const headers = database.siteContent?.sectionHeaders || INITIAL_SITE_CONTENT.sectionHeaders;
  const tradingCategories = database.tradingCategories;
  const tradeRecords = database.tradeRecords;

  const [selectedSlug, setSelectedSlug] = useState<string>(
    tradingCategories[0]?.slug || 'gbp-usd'
  );

  // Auto-select category in preview when a trading category or trade card is selected in CMS
  useEffect(() => {
    if (!isEditorPreview || !selectedComponentId) return;
    if (selectedComponentId.startsWith('trade-cat-')) {
      const id = selectedComponentId.replace('trade-cat-', '');
      const found = tradingCategories.find((c) => c.id === id);
      if (found) setSelectedSlug(found.slug);
    } else if (selectedComponentId.startsWith('trade-rec-')) {
      const id = selectedComponentId.replace('trade-rec-', '');
      const rec = tradeRecords.find((t) => t.id === id);
      if (rec) setSelectedSlug(rec.categorySlug);
    }
  }, [isEditorPreview, selectedComponentId, tradingCategories, tradeRecords]);

  const activeCategory =
    tradingCategories.find((c) => c.slug === selectedSlug) || tradingCategories[0];

  const categoryTrades = tradeRecords.filter(
    (t) => t.categorySlug === (activeCategory?.slug || 'gbp-usd') && t.status === 'published'
  );

  const isSectionHeaderSelected = isEditorPreview && selectedComponentId === 'section-analysis';
  const highLabel = headers.analysisMetricHighLabel || 'Weekly High';
  const spreadLabel = headers.analysisMetricSpreadLabel || 'Spread';
  const cardCta = headers.analysisCardCta || 'See More';
  const terminalCta = headers.analysisTerminalCta || 'Open Category Gallery';
  const methodologyLabel = headers.analysisMethodologyLabel || 'Execution Methodology';

  return (
    <section
      id="technical-analysis"
      className={`relative w-full py-20 md:py-24 bg-[#070708] border-b border-white/[0.06] overflow-hidden ${
        isSectionHeaderSelected ? 'ring-2 ring-inset ring-emerald-400/70' : ''
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 md:px-12 relative z-10">
        {/* Header (Click-to-Edit in CMS Preview) */}
        <div
          onClick={() => {
            if (isEditorPreview) selectComponent('section-analysis');
          }}
          className={`flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 mb-10 border-b border-white/[0.08] ${
            isEditorPreview
              ? 'cursor-pointer rounded-xl p-3 -mx-3 transition-all hover:bg-white/[0.02] hover:ring-1 hover:ring-white/20'
              : ''
          }`}
        >
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
              <span className="text-xs font-mono uppercase tracking-widest text-zinc-400">
                {headers.analysisEyebrow}
              </span>
              {isEditorPreview && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[9px] font-mono uppercase">
                  <Pencil className="w-2.5 h-2.5" />
                  Edit Section Header
                </span>
              )}
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl md:text-4xl text-zinc-100 tracking-tight leading-[1.12]">
              {headers.analysisTitle}
            </h2>
          </div>

          <div className="text-xs font-mono text-zinc-500">
            {headers.analysisSubtitle}
          </div>
        </div>

        {/* Supported Instrument Categories Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {tradingCategories.map((cat) => {
            const isSelected = cat.slug === activeCategory?.slug;
            const isCmsSelected =
              isEditorPreview && selectedComponentId === `trade-cat-${cat.id}`;
            const tradesCount = tradeRecords.filter(
              (t) => t.categorySlug === cat.slug && t.status === 'published'
            ).length;
            const catRoute = `/portfolio/technical-analysis/${cat.slug}`;

            return (
              <div
                key={cat.id}
                onClick={() => {
                  setSelectedSlug(cat.slug);
                  if (isEditorPreview) {
                    selectComponent(`trade-cat-${cat.id}`);
                  }
                }}
                className={`relative p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                  isCmsSelected
                    ? 'bg-[#121217] border-emerald-400 ring-2 ring-emerald-400/70 shadow-xl'
                    : isSelected
                    ? 'bg-[#121217] border-zinc-500 shadow-xl'
                    : 'bg-[#0a0a0d] border-white/[0.07] hover:border-white/[0.15]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isSelected ? 'bg-zinc-100' : 'bg-zinc-600'
                        }`}
                      />
                      <h3 className="font-display font-bold text-lg text-zinc-100 tracking-tight">
                        {cat.name}
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-zinc-400 border border-white/[0.06]">
                      {cat.market}
                    </span>
                  </div>

                  {/* Simplified Clean Metrics (Preserving Weekly High, Spread, Strategy) */}
                  <div className="grid grid-cols-2 gap-3 py-3 border-y border-white/[0.06] text-xs font-mono">
                    <div>
                      <span className="text-[10px] text-zinc-500 uppercase block">{highLabel}</span>
                      <span className="text-zinc-200 font-semibold">{cat.weeklyHigh || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-500 uppercase block">{spreadLabel}</span>
                      <span className="text-zinc-200 font-semibold">{cat.spread || '—'}</span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-zinc-400 font-sans line-clamp-2 leading-relaxed">
                    {cat.strategy}
                  </p>
                </div>

                {/* Minimalist Floating 'See More' Action */}
                <div className="mt-5 pt-3 border-t border-white/[0.05] flex items-center justify-between">
                  <span className="text-[11px] font-mono text-zinc-500">
                    {tradesCount} {tradesCount === 1 ? 'Trade Record' : 'Trade Records'}
                  </span>
                  {isEditorPreview ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSlug(cat.slug);
                        selectComponent(`trade-cat-${cat.id}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-emerald-400 hover:text-zinc-950 text-zinc-300 text-xs font-mono border border-white/10 transition-colors"
                    >
                      <span>{cardCta}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <Link
                      to={catRoute}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`View trade records for ${cat.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-zinc-100 hover:text-zinc-950 text-zinc-300 text-xs font-mono border border-white/10 transition-colors"
                    >
                      <span>{cardCta}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Instrument Interactive Chart Terminal Preview */}
        {activeCategory && (
          <div
            onClick={() => {
              if (isEditorPreview) selectComponent(`trade-cat-${activeCategory.id}`);
            }}
            className={`rounded-2xl bg-[#0c0c10] border border-white/[0.09] shadow-2xl overflow-hidden ${
              isEditorPreview ? 'cursor-pointer hover:border-emerald-400/50 transition-colors' : ''
            }`}
          >
            {/* Terminal Top Bar */}
            <div className="px-6 py-4 bg-[#101015] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Activity className="w-4 h-4 text-zinc-400" />
                <span className="font-display font-bold text-sm text-zinc-100 tracking-tight">
                  {activeCategory.name} Analysis Terminal
                </span>
                <span className="text-xs font-mono text-zinc-500">
                  Focus: {activeCategory.focusAsset}
                </span>
              </div>

              {isEditorPreview ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectComponent(`trade-cat-${activeCategory.id}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-emerald-400 text-xs font-mono font-semibold transition-colors shadow"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit {activeCategory.name} Details</span>
                </button>
              ) : (
                <Link
                  to={`/portfolio/technical-analysis/${activeCategory.slug}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white text-xs font-mono font-semibold transition-colors shadow"
                >
                  <span>View Full {activeCategory.name} Trade Gallery</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            {/* Terminal Body */}
            <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-white/[0.08] bg-[#070708]">
                  {isEditorPreview ? (
                    <OptimizedThumbnail
                      src={activeCategory.coverImage || '/images/tech-analysis-showcase-1.jpg'}
                      alt={`${activeCategory.name} Chart`}
                      maxWidth={640}
                      fallbackSrc="/images/tech-analysis-showcase-1.jpg"
                      className="w-full h-full"
                    />
                  ) : (
                    <img
                      src={activeCategory.coverImage || '/images/tech-analysis-showcase-1.jpg'}
                      alt={`${activeCategory.name} Chart`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-center"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-3 text-xs font-mono text-zinc-300 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded border border-white/10">
                    Strategy: {activeCategory.strategy}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-500 block mb-2">
                    {methodologyLabel}
                  </span>
                  <h4 className="font-display font-bold text-xl text-zinc-100 mb-3">
                    {activeCategory.name} Technical Framework
                  </h4>
                  <p className="text-xs sm:text-sm text-zinc-400 font-sans leading-relaxed">
                    {activeCategory.description}
                  </p>
                </div>

                <div className="mt-6 pt-5 border-t border-white/[0.08] flex items-center justify-between text-xs font-mono text-zinc-400">
                  <span>Published Trades: {categoryTrades.length}</span>
                  {isEditorPreview ? (
                    <span className="text-emerald-300 font-semibold">
                      Edit Trades in Sidebar &rarr;
                    </span>
                  ) : (
                    <Link
                      to={`/portfolio/technical-analysis/${activeCategory.slug}`}
                      className="text-zinc-200 hover:text-white inline-flex items-center gap-1 font-semibold"
                    >
                      {terminalCta} &rarr;
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
