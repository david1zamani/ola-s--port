import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CMSProvider } from './context/CMSContext';

// Code-split routes so the public homepage stays tiny and /admin loads on demand
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const BrandProjectDetailPage = lazy(() =>
  import('./pages/BrandProjectDetailPage').then((m) => ({
    default: m.BrandProjectDetailPage,
  }))
);
const TechnicalAnalysisCategoryPage = lazy(() =>
  import('./pages/TechnicalAnalysisCategoryPage').then((m) => ({
    default: m.TechnicalAnalysisCategoryPage,
  }))
);
const TradeRecordDetailPage = lazy(() =>
  import('./pages/TradeRecordDetailPage').then((m) => ({
    default: m.TradeRecordDetailPage,
  }))
);
const AdminCMSPage = lazy(() =>
  import('./pages/AdminCMSPage').then((m) => ({ default: m.AdminCMSPage }))
);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-[#070708] text-zinc-400 flex items-center justify-center font-mono text-xs tracking-widest uppercase">
    <div className="flex items-center gap-2.5">
      <span className="w-2 h-2 rounded-full bg-zinc-400 animate-pulse" />
      <span>Loading ODS...</span>
    </div>
  </div>
);

export const App: React.FC = () => {
  return (
    <CMSProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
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
        </Suspense>
      </BrowserRouter>
    </CMSProvider>
  );
};

export default App;
