import React from 'react';
import { CustomCursor } from '../components/CustomCursor';
import { Navbar } from '../components/Navbar';
import { CinematicHero } from '../components/CinematicHero';
import { BrandDesignSection } from '../components/BrandDesignSection';
import { VideoEditingSection } from '../components/VideoEditingSection';
import { TechnicalAnalysisSection } from '../components/TechnicalAnalysisSection';
import { WorkflowSection } from '../components/WorkflowSection';
import { AboutSection } from '../components/AboutSection';
import { ContactSection } from '../components/ContactSection';
import { Footer } from '../components/Footer';
import { useCMS } from '../context/CMSContext';
import { INITIAL_SITE_SECTIONS } from '../data/initialCmsData';

const SECTION_COMPONENTS: Record<string, React.ComponentType> = {
  hero: CinematicHero,
  'brand-design': BrandDesignSection,
  'video-editing': VideoEditingSection,
  'technical-analysis': TechnicalAnalysisSection,
  workflow: WorkflowSection,
  about: AboutSection,
  contact: ContactSection,
};

export const HomePage: React.FC = () => {
  const { database } = useCMS();
  const orderedSections = (
    database.siteSections && database.siteSections.length > 0
      ? database.siteSections
      : INITIAL_SITE_SECTIONS
  )
    .filter((s) => s.visible !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <div className="relative min-h-screen bg-[#070708] text-zinc-100 selection:bg-zinc-200 selection:text-zinc-950">
      {/* Film Grain Texture for High-End Cinematic Feel */}
      <div className="film-grain" />

      {/* Fluid Interactive Cursor */}
      <CustomCursor />

      {/* Navigation Header */}
      <Navbar />

      {/* Main Content (Dynamically Ordered & Visibility-Controlled via CMS) */}
      <main className="relative">
        {orderedSections.map((sec) => {
          const Component = SECTION_COMPONENTS[sec.id];
          if (!Component) return null;
          return <Component key={sec.id} />;
        })}
      </main>

      {/* Editorial Footer */}
      <Footer />
    </div>
  );
};
