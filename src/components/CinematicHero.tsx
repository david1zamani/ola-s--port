import React, { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useCMS } from '../context/CMSContext';
import { useEditorPreview } from '../context/CMSEditorContext';
import { OptimizedThumbnail } from './cms/OptimizedThumbnail';

// Concise editorial mobile category descriptions
const MOBILE_CATEGORY_DESCRIPTIONS: Record<string, string> = {
  'Brand Design': 'Visual identities, creative direction and brand systems.',
  'Video Editing': 'Cinematic storytelling, motion graphics and visual experiences.',
  'Technical Analysis': 'Market insights, chart analysis and trading strategies.',
};

// Parse metric strings like "45+", "180M+", "94%", "1:5.0", or non-numeric "GBP/USD"
function parseMetricParts(targetValue: string): {
  animatable: boolean;
  prefix: string;
  targetNum: number;
  decimals: number;
  suffix: string;
} {
  const trimmed = (targetValue || '').trim();
  if (!/\d/.test(trimmed)) {
    return { animatable: false, prefix: '', targetNum: 0, decimals: 0, suffix: '' };
  }

  // Handle ratio values like "1:5.0" -> animate 1:0.0 to 1:5.0
  const ratioMatch = trimmed.match(/^(\d+:\s*)(\d+(?:\.\d+)?)(.*)$/);
  if (ratioMatch) {
    const numStr = ratioMatch[2];
    const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
    return {
      animatable: true,
      prefix: ratioMatch[1],
      targetNum: parseFloat(numStr),
      decimals,
      suffix: ratioMatch[3] || '',
    };
  }

  // Standard leading/numeric/suffix values like "45+", "180M+", "94%", "+42%"
  const stdMatch = trimmed.match(/^([^0-9]*)(\d+(?:\.\d+)?)(.*)$/);
  if (stdMatch) {
    const numStr = stdMatch[2];
    const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
    return {
      animatable: true,
      prefix: stdMatch[1] || '',
      targetNum: parseFloat(numStr),
      decimals,
      suffix: stdMatch[3] || '',
    };
  }

  return { animatable: false, prefix: '', targetNum: 0, decimals: 0, suffix: '' };
}

// Smooth 60fps Count-Up Number for Simplified Metrics (No Card Backgrounds/Borders)
const AnimatedMetric: React.FC<{
  targetValue: string;
  numericValue?: number;
  suffix?: string;
  isActive: boolean;
  reducedMotion: boolean;
  slideKey?: string | number;
}> = ({ targetValue, isActive, reducedMotion, slideKey }) => {
  const [displayValue, setDisplayValue] = useState<string>(targetValue);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const parsed = parseMetricParts(targetValue);
    if (!parsed.animatable || reducedMotion) {
      setDisplayValue(targetValue);
      return;
    }

    const formatVal = (val: number) =>
      `${parsed.prefix}${
        parsed.decimals > 0 ? val.toFixed(parsed.decimals) : Math.round(val).toString()
      }${parsed.suffix}`;

    // Start immediately from 0 to prevent flashing final value before counting
    setDisplayValue(formatVal(0));

    const duration = 950; // ms
    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentVal = parsed.targetNum * eased;

      if (progress >= 1) {
        setDisplayValue(targetValue);
      } else {
        setDisplayValue(formatVal(currentVal));
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isActive, targetValue, reducedMotion, slideKey]);

  return <span className="tabular-nums font-mono">{displayValue}</span>;
};

// Restrained Typewriter / Progressive Reveal Supporting Phrase
const TypewriterText: React.FC<{
  text: string;
  isActive: boolean;
  reducedMotion: boolean;
}> = ({ text, isActive, reducedMotion }) => {
  const [displayed, setDisplayed] = useState('');

  useEffect(() => {
    if (!isActive) {
      setDisplayed('');
      return;
    }

    if (reducedMotion) {
      setDisplayed(text);
      return;
    }

    setDisplayed('');
    let idx = 0;
    const speed = 22; // ms per char
    const timer = setInterval(() => {
      idx++;
      setDisplayed(text.slice(0, idx));
      if (idx >= text.length) {
        clearInterval(timer);
      }
    }, speed);

    return () => clearInterval(timer);
  }, [text, isActive, reducedMotion]);

  return (
    <span className="inline-block">
      {displayed}
      {!reducedMotion && displayed.length < text.length && (
        <span className="inline-block w-1.5 h-3.5 bg-zinc-400 ml-1 animate-pulse align-middle" />
      )}
    </span>
  );
};

export const CinematicHero: React.FC<{ onSelectSection?: () => void }> = ({ onSelectSection }) => {
  const { database } = useCMS();
  const { isEditorPreview, selectedComponentId, selectComponent } = useEditorPreview();
  const heroConfig = database.heroConfig;
  const slides =
    heroConfig.slides && heroConfig.slides.length === 3
      ? heroConfig.slides
      : [
          {
            discipline: 'Brand Design' as const,
            disciplineLabel: '01 // Brand Design',
            title: 'Brand Systems &\nVisual Identity',
            subtitle: 'Logo Architecture • Social Media Systems • Event Collateral',
            tagline: 'Great design should feel invisible.',
            description:
              'Engineering monolithic vector emblems, viral educational carousels, and tactile event posters engineered for visual authority.',
            supportingPhrase:
              'We create distinctive visual identities and engaging designs that make brands stand out and connect with their audience.',
            imageSrc: '/images/portrait-front.png',
            metrics: [
              { label: 'Brand Systems', value: '45+', numericValue: 45, suffix: '+' },
              { label: 'Social Reach', value: '180M+', numericValue: 180, suffix: 'M+' },
              { label: 'Flyer Runs', value: '120+', numericValue: 120, suffix: '+' },
            ],
          },
          {
            discipline: 'Video Editing' as const,
            disciplineLabel: '02 // Video Editing',
            title: 'Cinematic Editing &\nMotion Direction',
            subtitle: 'Commercial Trailers • DaVinci Color Science • Sound Architecture',
            tagline: 'Pacing that pulses. Imagery that endures.',
            description:
              'Cutting commercial trailers, high-velocity automotive spots, and narrative reels with surgical sound design and DaVinci Resolve color mastering.',
            supportingPhrase:
              'Frame-accurate precision matching audio frequencies with kinetic cuts.',
            imageSrc: '/images/video-showcase-1.jpg',
            metrics: [
              { label: 'Timeline Edits', value: '650+', numericValue: 650, suffix: '+' },
              { label: 'Retention Lift', value: '42%', numericValue: 42, suffix: '%' },
              { label: '4K Deliveries', value: '100%', numericValue: 100, suffix: '%' },
            ],
          },
          {
            discipline: 'Technical Analysis' as const,
            disciplineLabel: '03 // Technical Analysis',
            title: 'Quantitative Flow &\nInstitutional Structure',
            subtitle: 'GBP/USD Specialization • Dec Edge Execution • 1:5 RR Target',
            tagline: 'Dec Edge Strategy. Systematic 1:5 RR execution.',
            description:
              'Deconstructing GBP/USD across Weekly, Daily, and 4H timeframes. Identifying predatory liquidity sweeps and protected order blocks with Volume Profile POC.',
            supportingPhrase:
              'Systematic execution targeting institutional order flow imbalances.',
            imageSrc: '/images/tech-analysis-showcase-1.jpg',
            metrics: [
              { label: 'Target RR', value: '1:5.0', numericValue: 5, suffix: '.0 RR' },
              { label: 'Focus Asset', value: 'GBP/USD', numericValue: 1, suffix: ' Asset' },
              { label: 'Win Focus', value: '94%', numericValue: 94, suffix: '%' },
            ],
          },
        ];

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const transitionTimeoutRef = useRef<number | null>(null);

  // Check prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // IntersectionObserver to pause autoplay when hero leaves view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Sync active slide when a specific hero slide is selected in the CMS Admin Editor
  useEffect(() => {
    if (isEditorPreview && selectedComponentId?.startsWith('hero-slide-')) {
      const idx = parseInt(selectedComponentId.replace('hero-slide-', ''), 10);
      if (!Number.isNaN(idx) && idx >= 0 && idx < slides.length) {
        setActiveSlideIndex(idx);
        setIsTransitioning(false);
      }
    }
  }, [isEditorPreview, selectedComponentId, slides.length]);

  // Single synchronized 3-Slide Rotation (Brand Design -> Video Editing -> Technical Analysis -> Repeat)
  const intervalMs = heroConfig.intervalMs || 5500;
  useEffect(() => {
    // Pause background slide rotation inside CMS Editor Preview so edits never shift mid-keystroke
    if (!isVisible || isPaused || isEditorPreview) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;

      if (reducedMotion) {
        setActiveSlideIndex((prev) => (prev + 1) % slides.length);
      } else {
        setIsTransitioning(true);
        if (transitionTimeoutRef.current) {
          window.clearTimeout(transitionTimeoutRef.current);
        }
        transitionTimeoutRef.current = window.setTimeout(() => {
          setActiveSlideIndex((prev) => (prev + 1) % slides.length);
          setIsTransitioning(false);
        }, 240);
      }
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
      if (transitionTimeoutRef.current) {
        window.clearTimeout(transitionTimeoutRef.current);
      }
    };
  }, [isVisible, isPaused, isEditorPreview, reducedMotion, intervalMs, slides.length]);

  const currentSlide = slides[activeSlideIndex] || slides[0];
  const mobileCategoryDescription =
    currentSlide.mobileDescription ||
    MOBILE_CATEGORY_DESCRIPTIONS[currentSlide.discipline] ||
    currentSlide.description;

  const handlePointerEnter = () => {
    // Only pause on true hover-capable fine pointers (never stick paused on mobile touch taps)
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      setIsPaused(true);
    }
  };

  const handlePointerLeave = () => {
    setIsPaused(false);
  };

  const handleSelectSection = () => {
    if (isEditorPreview) {
      selectComponent(`hero-slide-${activeSlideIndex}`);
    }
    if (onSelectSection) {
      onSelectSection();
    }
  };

  const isHeroSelected =
    isEditorPreview &&
    (selectedComponentId === 'hero' || selectedComponentId?.startsWith('hero-slide-'));

  return (
    <section
      ref={sectionRef}
      id="hero"
      onClick={handleSelectSection}
      onMouseEnter={handlePointerEnter}
      onMouseLeave={handlePointerLeave}
      className={`relative w-full bg-[#070708] ${
        isEditorPreview ? 'pt-10 pb-10 lg:pt-16 lg:pb-16 cursor-pointer group/hero' : 'pt-[68px] pb-10 lg:pt-32 lg:pb-20 lg:min-h-[92vh]'
      } flex flex-col justify-center overflow-hidden border-b border-white/[0.06] ${
        isHeroSelected ? 'ring-2 ring-inset ring-emerald-400/80' : isEditorPreview ? 'hover:ring-1 hover:ring-inset hover:ring-white/25' : ''
      }`}
    >
      {/* Editor-Only Quick Slide Switcher Bar (Never shown on public site) */}
      {isEditorPreview && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 z-30 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-[10px] font-mono"
        >
          <span className="inline-flex items-center gap-1 text-emerald-400 px-1.5">
            <Pencil className="w-2.5 h-2.5" />
            Hero:
          </span>
          {slides.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setActiveSlideIndex(idx);
                selectComponent(`hero-slide-${idx}`);
              }}
              className={`px-2 py-0.5 rounded-full transition-colors ${
                selectedComponentId === `hero-slide-${idx}` || activeSlideIndex === idx
                  ? 'bg-emerald-400 text-zinc-950 font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {idx + 1}. {s.discipline.split(' ')[0]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => selectComponent('hero')}
            className={`px-2 py-0.5 rounded-full transition-colors ${
              selectedComponentId === 'hero'
                ? 'bg-zinc-100 text-zinc-950 font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Timing
          </button>
        </div>
      )}
      {/* Subtle Restrained Ambient Lighting */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 70% 40%, rgba(255, 255, 255, 0.03) 0%, transparent 70%), radial-gradient(circle at 20% 80%, #0d0d10 0%, #070708 80%)',
        }}
      />

      {/* ===================================================================== */}
      {/* MOBILE CINEMATIC HERO (< lg): Image-First 16:9 / 60svh Stage          */}
      {/* ===================================================================== */}
      <div className="relative z-10 w-full lg:hidden">
        {/* Dominant 16:9 Cinematic Image Container (~60% Mobile Viewport Height) */}
        <div className="mobile-hero-stage relative w-full overflow-hidden bg-[#070708]">
          {/* Pre-mounted Stacked Slides for Zero-Flicker Cinematic Crossfade (active slide only in editor preview) */}
          {slides.map((slide, idx) => {
            const isCurrent = idx === activeSlideIndex;
            if (isEditorPreview && !isCurrent) return null;
            const isPortrait = slide.discipline === 'Brand Design';
            if (isEditorPreview) {
              return (
                <OptimizedThumbnail
                  key={slide.discipline}
                  src={slide.imageSrc || '/images/portrait-front.png'}
                  alt={`${slide.discipline} Showcase`}
                  maxWidth={640}
                  className="absolute inset-0 w-full h-full z-[1]"
                />
              );
            }
            return (
              <img
                key={slide.discipline}
                src={slide.imageSrc || '/images/portrait-front.png'}
                alt={`${slide.discipline} Showcase`}
                width={1280}
                height={720}
                loading={idx === 0 ? 'eager' : 'lazy'}
                {...({ fetchpriority: idx === 0 ? 'high' : 'low' } as Record<string, string>)}
                decoding="async"
                aria-hidden={!isCurrent}
                className={`absolute inset-0 w-full h-full object-cover select-none will-change-transform transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isPortrait ? 'object-[50%_18%]' : 'object-center'
                } ${
                  isCurrent
                    ? 'opacity-100 scale-100 z-[1]'
                    : 'opacity-0 scale-[1.04] z-0 pointer-events-none'
                }`}
              />
            );
          })}

          {/* Soft Top Scrim to Blend Cleanly With Navbar */}
          <div className="absolute inset-x-0 top-0 h-20 z-[2] pointer-events-none bg-gradient-to-b from-[#070708]/65 to-transparent" />

          {/* Editorial Bottom Gradient Overlay for High-Contrast Text & Metrics */}
          <div
            className="absolute inset-x-0 bottom-0 h-[72%] z-[2] pointer-events-none"
            style={{
              background:
                'linear-gradient(to top, rgba(7, 7, 8, 0.96) 0%, rgba(7, 7, 8, 0.78) 38%, rgba(7, 7, 8, 0.32) 70%, rgba(7, 7, 8, 0) 100%)',
            }}
          />

          {/* Bottom Portion Overlay: Animated Category Reveal + Integrated Metrics */}
          <div
            aria-live="polite"
            className="absolute inset-x-0 bottom-0 z-[3] px-5 sm:px-8 pb-5 sm:pb-7"
          >
            {/* Animated Portfolio Category Title & Description (Stable Height, Zero Layout Shift) */}
            <div className="min-h-[68px] flex flex-col justify-end">
              <h1
                className={`font-display font-extrabold text-3xl sm:text-4xl leading-[1.02] tracking-tight text-white transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isTransitioning && !reducedMotion
                    ? 'opacity-0 translate-y-3'
                    : 'opacity-100 translate-y-0'
                }`}
              >
                {currentSlide.discipline}
              </h1>

              <p
                className={`mt-1.5 text-[13px] sm:text-sm text-zinc-200/90 font-sans leading-snug max-w-[36ch] transition-[opacity,transform] duration-500 delay-75 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isTransitioning && !reducedMotion
                    ? 'opacity-0 translate-y-2'
                    : 'opacity-100 translate-y-0'
                }`}
              >
                {mobileCategoryDescription}
              </p>
            </div>

            {/* Integrated Portfolio Metrics Directly Over Bottom of Hero Image (No Cards/Boxes) */}
            <div
              className={`mt-4 pt-3.5 border-t border-white/15 grid grid-cols-3 gap-3 transition-[opacity,transform] duration-500 delay-100 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isTransitioning && !reducedMotion
                  ? 'opacity-0 translate-y-2'
                  : 'opacity-100 translate-y-0'
              }`}
            >
              {currentSlide.metrics.map((metric, idx) => (
                <div key={`${activeSlideIndex}-${idx}`} className="flex flex-col min-w-0">
                  <div className="text-lg sm:text-xl font-display font-bold text-white leading-none tracking-tight">
                    <AnimatedMetric
                      targetValue={metric.value}
                      numericValue={metric.numericValue}
                      suffix={metric.suffix}
                      isActive={!isTransitioning}
                      reducedMotion={reducedMotion || isEditorPreview}
                      slideKey={`${activeSlideIndex}-${idx}`}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-zinc-300/80 uppercase tracking-wider truncate mt-1.5">
                    {metric.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Restrained Editorial Headline & Phrase Below the Image (Zero Redundant Clutter) */}
        <div className="px-5 sm:px-8 pt-6">
          <p
            className={`font-display font-bold text-xl sm:text-2xl leading-[1.12] tracking-tight text-zinc-100 min-h-[52px] transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${
              isTransitioning && !reducedMotion
                ? 'opacity-0 translate-y-1.5'
                : 'opacity-100 translate-y-0'
            }`}
          >
            {currentSlide.title.replace(/\n/g, ' ')}
          </p>

          <div className="mt-2.5 flex items-start gap-2 text-[11px] sm:text-xs font-mono text-zinc-400 min-h-[34px]">
            <span className="text-zinc-600 shrink-0">//</span>
            <TypewriterText
              key={`mobile-${activeSlideIndex}-${currentSlide.supportingPhrase}`}
              text={currentSlide.supportingPhrase || currentSlide.tagline}
              isActive={!isTransitioning}
              reducedMotion={reducedMotion || isEditorPreview}
            />
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP HERO (lg+): Preserved Existing 12-Column Editorial Layout     */}
      {/* ===================================================================== */}
      <div className="hidden lg:block relative z-10 w-full max-w-7xl mx-auto px-12 my-auto">
        <div className="grid grid-cols-12 gap-14 items-center">
          {/* LEFT COLUMN: Discipline Label, Primary Headline, Concise Statement */}
          <div className="col-span-6 flex flex-col justify-center">
            <div
              aria-live="polite"
              className={`min-h-[220px] flex flex-col justify-center transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isTransitioning && !reducedMotion
                  ? 'opacity-0 translate-y-1.5'
                  : 'opacity-100 translate-y-0'
              }`}
            >
              {/* Discipline Label */}
              <div className="flex items-center gap-2.5 mb-3">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                <span className="text-xs font-mono tracking-widest text-zinc-400 uppercase">
                  {currentSlide.disciplineLabel || currentSlide.discipline}
                </span>
                <span className="text-[10px] font-mono text-zinc-600">
                  [{activeSlideIndex + 1} / 3]
                </span>
              </div>

              {/* Clear Primary Heading */}
              <h1 className="font-display font-extrabold text-[58px] leading-[0.98] tracking-tight text-zinc-100">
                {currentSlide.title.split('\n').map((line, i) => (
                  <span key={i} className="block">
                    {line}
                  </span>
                ))}
              </h1>

              {/* One Concise Supporting Statement */}
              <p className="mt-4 text-sm text-zinc-400 font-sans leading-relaxed max-w-lg">
                {currentSlide.description}
              </p>
            </div>
          </div>

          {/* RIGHT COLUMN: Hero Picture, Metrics, and Supporting Phrase Below */}
          <div className="col-span-6 flex flex-col items-center justify-center">
            {/* Hero Image Presentation */}
            <div className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden bg-[#0a0a0d] border border-white/[0.08] shadow-[0_20px_60px_rgba(0,0,0,0.85)] flex items-center justify-center">
              {/* Subtle Ambient Glow Behind Subject */}
              <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.06)_0%,transparent_70%)]" />

              {/* Main Image with Restrained Crossfade (active slide only in editor preview) */}
              {slides.map((slide, idx) => {
                const isCurrent = idx === activeSlideIndex;
                if (isEditorPreview && !isCurrent) return null;
                if (isEditorPreview) {
                  return (
                    <OptimizedThumbnail
                      key={`desktop-${slide.discipline}`}
                      src={slide.imageSrc || '/images/portrait-front.png'}
                      alt={`${slide.discipline} Showcase`}
                      maxWidth={720}
                      objectFit="contain"
                      className="absolute inset-0 w-full h-full z-[1] bg-transparent"
                    />
                  );
                }
                return (
                  <img
                    key={`desktop-${slide.discipline}`}
                    src={slide.imageSrc || '/images/portrait-front.png'}
                    alt={`${slide.discipline} Showcase`}
                    width={1024}
                    height={576}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    {...({ fetchpriority: idx === 0 ? 'high' : 'low' } as Record<string, string>)}
                    decoding="async"
                    aria-hidden={!isCurrent}
                    className={`absolute inset-0 w-full h-full object-contain object-center select-none transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      isCurrent
                        ? 'opacity-100 scale-100 z-[1]'
                        : 'opacity-0 scale-[0.99] z-0 pointer-events-none'
                    }`}
                  />
                );
              })}

              {/* Natural Edge Vignette */}
              <div className="absolute inset-0 z-[2] pointer-events-none bg-gradient-to-t from-[#070708]/80 via-transparent to-[#070708]/30" />

              {/* Minimalist Bottom-Right Tag */}
              <div className="absolute bottom-3 right-4 z-[3] px-2.5 py-1 rounded bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-mono text-zinc-400">
                {currentSlide.discipline}
              </div>
            </div>

            {/* Metrics & Supporting Phrase Positioned Just Below the Hero Section Picture */}
            <div className="w-full mt-6 pt-5 border-t border-white/[0.08]">
              <div className="grid grid-cols-3 gap-6">
                {currentSlide.metrics.map((metric, idx) => (
                  <div key={`desktop-${activeSlideIndex}-${idx}`} className="flex flex-col">
                    <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider truncate">
                      {metric.label}
                    </div>
                    <div className="text-2xl font-display font-bold text-zinc-100 mt-1">
                      <AnimatedMetric
                        targetValue={metric.value}
                        numericValue={metric.numericValue}
                        suffix={metric.suffix}
                        isActive={!isTransitioning}
                        reducedMotion={reducedMotion || isEditorPreview}
                        slideKey={`desktop-${activeSlideIndex}-${idx}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs font-mono text-zinc-400 min-h-[24px]">
                <span className="text-zinc-600 shrink-0">//</span>
                <TypewriterText
                  key={`desktop-${activeSlideIndex}-${currentSlide.supportingPhrase}`}
                  text={currentSlide.supportingPhrase || currentSlide.tagline}
                  isActive={!isTransitioning}
                  reducedMotion={reducedMotion || isEditorPreview}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
