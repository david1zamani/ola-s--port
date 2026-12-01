import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CMSProvider } from './context/CMSContext';
import { HomePage } from './pages/HomePage';
import { BrandProjectDetailPage } from './pages/BrandProjectDetailPage';
import { TechnicalAnalysisCategoryPage } from './pages/TechnicalAnalysisCategoryPage';
import { TradeRecordDetailPage } from './pages/TradeRecordDetailPage';
import { AdminCMSPage } from './pages/AdminCMSPage';

export const App: React.FC = () => {
  useEffect(() => {
    const applyRequestedTextAndMobileEdits = () => {
      const attributes = ['alt', 'title', 'aria-label'];

      document.querySelectorAll<HTMLElement>('*').forEach((element) => {
        attributes.forEach((attribute) => {
          const value = element.getAttribute(attribute);
          if (value?.includes('Olar Design Studio')) {
            element.setAttribute(attribute, value.replace(/Olar Design Studio/g, 'ODS'));
          }
        });

        if (/^0[1-4]\s*\/\/\s*Discipline$/.test((element.textContent || '').trim())) {
          const parentMobileHero = element.closest('.lg\\:hidden');
          if (parentMobileHero) {
            (element as HTMLElement).style.display = 'none';
          }
        }
      });

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let textNode = walker.nextNode();
      while (textNode) {
        if (textNode.nodeValue?.includes('Olar Design Studio')) {
          textNode.nodeValue = textNode.nodeValue.replace(/Olar Design Studio/g, 'ODS');
        }
        textNode = walker.nextNode();
      }
    };

    applyRequestedTextAndMobileEdits();

    const observer = new MutationObserver(() => {
      applyRequestedTextAndMobileEdits();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });

    return () => observer.disconnect();
  }, []);

  return (
    <CMSProvider>
      <BrowserRouter>
        <Routes>
          {/* Main Homepage with Restructured Hero and Streamlined Previews */}
          <Route path="/" element={<HomePage />} />

          {/* Dedicated Brand Design Project Routes */}
          <Route
            path="/portfolio/brand-design/:slug"
            element={<BrandProjectDetailPage />}
          />

          {/* Video Editing uses inline 4-column clickable video grids (no detail pages) */}
          <Route
            path="/portfolio/video-editing/*"
            element={<Navigate to="/#video-editing" replace />}
          />

          {/* Dedicated Technical Analysis Category & Trade Record Routes */}
          <Route
            path="/portfolio/technical-analysis/:slug"
            element={<TechnicalAnalysisCategoryPage />}
          />
          <Route
            path="/portfolio/technical-analysis/:slug/:tradeId"
            element={<TradeRecordDetailPage />}
          />

          {/* Secure Drag-and-Drop Visual Editorial CMS */}
          <Route path="/admin" element={<AdminCMSPage />} />
          <Route path="/cms" element={<Navigate to="/admin" replace />} />

          {/* Catch-all redirect to Home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </CMSProvider>
  );
};

export default App;
