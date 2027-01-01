import React, { useState, useRef, useMemo, useDeferredValue, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Save,
  Send,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Trash2,
  Upload,
  Image as ImageIcon,
  Check,
  ExternalLink,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
  Lock,
  LogOut,
  Monitor,
  Tablet,
  Smartphone,
  RefreshCw,
  Palette,
  Film,
  Search,
  Copy,
  SlidersHorizontal,
  LayoutGrid,
} from 'lucide-react';
import { useCMS, CMSContext } from '../context/CMSContext';
import { CMSEditorPreviewProvider } from '../context/CMSEditorContext';
import { cmsUrl, cmsBaseHeaders } from '../config/cmsApi';
import { Navbar } from '../components/Navbar';
import { CinematicHero } from '../components/CinematicHero';
import { BrandDesignSection } from '../components/BrandDesignSection';
import { VideoEditingSection } from '../components/VideoEditingSection';
import { TechnicalAnalysisSection } from '../components/TechnicalAnalysisSection';
import { WorkflowSection } from '../components/WorkflowSection';
import { AboutSection } from '../components/AboutSection';
import { ContactSection } from '../components/ContactSection';
import { Footer } from '../components/Footer';
import { SiteContentEditor, SiteEditorSectionType } from '../components/cms/SiteContentEditor';
import { OptimizedThumbnail } from '../components/cms/OptimizedThumbnail';
import {
  INITIAL_SITE_CONTENT,
  INITIAL_SITE_SECTIONS,
  mergeSiteContent,
} from '../data/initialCmsData';
import type {
  BrandCategory,
  BrandProject,
  VideoProject,
  VideoGridItem,
  TradeRecord,
  TradingCategory,
  SiteContentConfig,
  HeroMetric,
} from '../types';

const normalizePickerHex = (val: string): string => {
  const clean = (val || '').trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(clean)) return clean;
  if (/^#[0-9A-Fa-f]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return '#18181B';
};

const BRAND_CATEGORIES: BrandCategory[] = [
  'Logo Branding',
  'Social Media Design',
  'Flyers',
];

const PREVIEW_SECTION_COMPONENTS: Record<string, React.ComponentType> = {
  hero: CinematicHero,
  'brand-design': BrandDesignSection,
  'video-editing': VideoEditingSection,
  'technical-analysis': TechnicalAnalysisSection,
  workflow: WorkflowSection,
  about: AboutSection,
  contact: ContactSection,
};

const AdminLivePreviewCanvas = React.memo<{
  visibleSections: Array<{ id: string }>;
}>(({ visibleSections }) => (
  <div className="pointer-events-auto">
    <Navbar embeddedPreview />
    {visibleSections.map((sec) => {
      const Comp = PREVIEW_SECTION_COMPONENTS[sec.id];
      if (!Comp) return null;
      return <Comp key={sec.id} />;
    })}
    <Footer />
  </div>
));

export const AdminCMSPage: React.FC = () => {
  const cmsCtx = useCMS();
  const {
    database,
    isAdmin,
    adminToken,
    isSaving,
    hasUnsavedChanges,
    login,
    logout,
    saveDraft,
    flushSave,
    publishAll,
    reorder,
    uploadMedia,
    fetchMediaList,
    selectedComponentId,
    setSelectedComponentId,
    previewMode,
    setPreviewMode,
  } = cmsCtx;

  // Defer live preview updates so typing in right-panel inputs stays 0ms responsive
  // Also omit volatile isSaving/hasUnsavedChanges/isLoading flags so background auto-save doesn't re-render the full preview canvas
  const deferredDatabase = useDeferredValue(database);
  const previewCmsValue = useMemo(
    () => ({
      database: deferredDatabase,
      isLoading: false,
      isSaving: false,
      hasUnsavedChanges: false,
      isAdmin,
      adminToken,
      previewMode,
      setPreviewMode,
      login,
      logout,
      saveDraft,
      flushSave,
      publishAll,
      setItemStatus: cmsCtx.setItemStatus,
      reorder,
      uploadMedia,
      fetchMediaList,
      refreshContent: cmsCtx.refreshContent,
      selectedComponentId,
      setSelectedComponentId,
    }),
    [
      deferredDatabase,
      isAdmin,
      adminToken,
      previewMode,
      setPreviewMode,
      login,
      logout,
      saveDraft,
      flushSave,
      publishAll,
      cmsCtx.setItemStatus,
      reorder,
      uploadMedia,
      fetchMediaList,
      cmsCtx.refreshContent,
      selectedComponentId,
      setSelectedComponentId,
    ]
  );

  // Authentication State
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  // Editor Layout & UI State
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [mobilePanel, setMobilePanel] = useState<'structure' | 'preview' | 'properties'>('structure');
  const [activeTab, setActiveTab] = useState<'properties' | 'media'>('properties');
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [showSectionOrder, setShowSectionOrder] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Focused nested indices (when clicking a specific clip or workflow card in preview)
  const [focusedVideoClipIndex, setFocusedVideoClipIndex] = useState<number | null>(null);
  const [focusedWorkflowStepIndex, setFocusedWorkflowStepIndex] = useState<number | null>(null);

  // Media Upload & Library State
  const [mediaList, setMediaList] = useState<
    Array<{ url: string; name: string; size?: number; mtime?: string }>
  >([]);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTargetField, setUploadTargetField] = useState<string | null>(null);
  const [mediaPickTarget, setMediaPickTarget] = useState<string | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);

  // Inline CMS Color & Gallery URL input state for Brand Projects
  const [newBrandColor, setNewBrandColor] = useState('#FFFFFF');
  const [newGalleryUrl, setNewGalleryUrl] = useState('');

  // Cloud Persistence Status (Supabase vs Local Disk)
  const [storageStatus, setStorageStatus] = useState<{
    provider: 'supabase' | 'local';
    configured: boolean;
    connected: boolean;
    bucket: string | null;
    lastError: string | null;
  } | null>(null);

  const siteContent = useMemo(
    () => mergeSiteContent(database.siteContent || INITIAL_SITE_CONTENT),
    [database.siteContent]
  );

  const siteSections = useMemo(
    () =>
      (database.siteSections && database.siteSections.length > 0
        ? database.siteSections
        : INITIAL_SITE_SECTIONS
      )
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [database.siteSections]
  );

  const visiblePreviewSections = useMemo(
    () => siteSections.filter((s) => s.visible !== false),
    [siteSections]
  );

  const updateSiteContentSection = <K extends keyof SiteContentConfig>(
    sectionKey: K,
    patch: Partial<SiteContentConfig[K]>
  ) => {
    const nextSiteContent: SiteContentConfig = {
      ...siteContent,
      [sectionKey]: {
        ...siteContent[sectionKey],
        ...patch,
      },
    };
    void saveDraft({ siteContent: nextSiteContent });
  };

  // Drag and Drop State
  const [draggedItem, setDraggedItem] = useState<{
    collection: 'brandProjects' | 'videoProjects' | 'tradeRecords';
    id: string;
    index: number;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3000);
  };

  const mediaFetchingRef = useRef(false);

  const loadLiveMedia = useCallback(async () => {
    if (mediaFetchingRef.current) return;
    mediaFetchingRef.current = true;
    try {
      const list = await fetchMediaList();
      if (list) {
        setMediaList(list);
      }
    } finally {
      mediaFetchingRef.current = false;
    }
  }, [fetchMediaList]);

  React.useEffect(() => {
    if (!isAdmin) return;
    void loadLiveMedia();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    fetch(cmsUrl('/status'), {
      headers: cmsBaseHeaders(adminToken),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && !controller.signal.aborted) setStorageStatus(data);
      })
      .catch(() => {})
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isAdmin, adminToken, loadLiveMedia]);

  // Smoothly scroll preview container directly (never scrollIntoView, which hijacks root/iframe viewport)
  const scrollPreviewToComponent = useCallback((id: string) => {
    const container = previewScrollRef.current;
    if (!container) return;

    let targetDomId = '';
    if (id === 'hero' || id.startsWith('hero-slide-')) targetDomId = 'hero';
    else if (id === 'section-brand' || id.startsWith('brand-')) targetDomId = 'brand-design';
    else if (id === 'section-video' || id.startsWith('video-')) targetDomId = 'video-editing';
    else if (
      id === 'section-analysis' ||
      id.startsWith('trade-cat-') ||
      id.startsWith('trade-rec-')
    ) {
      targetDomId = 'technical-analysis';
    } else if (id === 'site-workflow') targetDomId = 'workflow';
    else if (id === 'site-about') targetDomId = 'about';
    else if (id === 'site-contact') targetDomId = 'contact';
    else if (id === 'site-branding') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    } else if (id === 'site-footer') {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      return;
    }

    if (targetDomId) {
      const el = container.querySelector(`#${targetDomId}`) as HTMLElement | null;
      if (el) {
        const containerRect = container.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const targetTop = container.scrollTop + (elRect.top - containerRect.top);
        container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      }
    }
  }, []);

  const selectComponent = useCallback((id: string, opts?: { scrollPreview?: boolean }) => {
    setSelectedComponentId(id);
    setActiveTab('properties');
    setMediaPickTarget(null);
    if (!id.startsWith('video-')) setFocusedVideoClipIndex(null);
    if (id !== 'site-workflow') setFocusedWorkflowStepIndex(null);
    if (opts?.scrollPreview) {
      scrollPreviewToComponent(id);
    }
    if (window.innerWidth < 1024) {
      setMobilePanel('properties');
    }
  }, [setSelectedComponentId, scrollPreviewToComponent]);

  const handlePreviewSelect = useCallback(
    (id: string) => selectComponent(id),
    [selectComponent]
  );

  const editorPreviewContextValue = useMemo(
    () => ({
      isEditorPreview: true,
      selectedComponentId,
      selectComponent: handlePreviewSelect,
      focusedVideoClipIndex,
      setFocusedVideoClipIndex,
      focusedWorkflowStepIndex,
      setFocusedWorkflowStepIndex,
    }),
    [selectedComponentId, handlePreviewSelect, focusedVideoClipIndex, focusedWorkflowStepIndex]
  );

  const openMediaPickerFor = (targetField: string) => {
    setMediaPickTarget(targetField);
    setActiveTab('media');
    void loadLiveMedia();
  };

  const triggerUploadFor = (field: string) => {
    setUploadTargetField(field);
    fileInputRef.current?.click();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingAuth(true);
    setAuthError(null);
    const res = await login(passwordInput);
    setIsSubmittingAuth(false);
    if (!res.success) {
      setAuthError(res.error || 'Authentication failed');
    }
  };

  // Apply an image/media URL to whichever target field was requested (upload or media library click)
  const applyMediaUrlToTarget = (url: string, targetField: string | null) => {
    if (!targetField || targetField === 'mediaTab') return;

    if (targetField === 'siteBranding:logoImage') {
      updateSiteContentSection('branding', { logoImage: url });
      return;
    }
    if (targetField === 'siteAbout:image') {
      updateSiteContentSection('about', { image: url });
      return;
    }
    if (!selectedComponentId) return;

    if (targetField === 'brandGallery:add' && selectedComponentId.startsWith('brand-')) {
      const brandId = selectedComponentId.replace('brand-', '');
      const project = database.brandProjects.find((p) => p.id === brandId);
      if (project) {
        applyFieldChange('galleryImages', [...(project.galleryImages || []), url], true);
      }
      return;
    }

    if (targetField.startsWith('brandGallery:replace:') && selectedComponentId.startsWith('brand-')) {
      const replaceIdx = parseInt(targetField.replace('brandGallery:replace:', ''), 10);
      const brandId = selectedComponentId.replace('brand-', '');
      const project = database.brandProjects.find((p) => p.id === brandId);
      if (project && !Number.isNaN(replaceIdx)) {
        const next = [...(project.galleryImages || [])];
        next[replaceIdx] = url;
        applyFieldChange('galleryImages', next, true);
      }
      return;
    }

    if (targetField.startsWith('videoItem:') && selectedComponentId.startsWith('video-')) {
      const [, itemField, rawIndex] = targetField.split(':');
      const itemIndex = parseInt(rawIndex, 10);
      const videoId = selectedComponentId.replace('video-', '');
      const section = database.videoProjects.find((v) => v.id === videoId);
      if (section && !Number.isNaN(itemIndex)) {
        const items = [...(section.recentVideos || [])];
        if (items[itemIndex]) {
          items[itemIndex] = { ...items[itemIndex], [itemField]: url };
          applyFieldChange('recentVideos', items, true);
        }
      }
      return;
    }

    applyFieldChange(targetField, url, true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingMedia(true);
    try {
      const res = await uploadMedia(file);
      setIsUploadingMedia(false);
      e.target.value = '';

      if (res && res.url) {
        showToast(`Uploaded ${res.filename} to Supabase`);
        void loadLiveMedia();
        applyMediaUrlToTarget(res.url, uploadTargetField);
      } else {
        showToast('Upload failed — check connection');
      }
    } catch {
      setIsUploadingMedia(false);
      showToast('Error uploading file');
    }
  };

  // Page Section Visibility & Reorder
  const handleToggleSectionVisible = (sectionId: string) => {
    const next = siteSections.map((s) =>
      s.id === sectionId ? { ...s, visible: s.visible === false ? true : false } : s
    );
    void saveDraft({ siteSections: next }, { immediate: true });
    showToast('Updated section visibility');
  };

  const handleMoveSiteSection = (sectionId: string, dir: -1 | 1) => {
    const idx = siteSections.findIndex((s) => s.id === sectionId);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= siteSections.length) return;
    const next = [...siteSections];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    const reindexed = next.map((s, i) => ({ ...s, order: i }));
    void saveDraft({ siteSections: reindexed }, { immediate: true });
    showToast('Reordered page sections');
  };

  // Drag and drop reordering
  const handleDragStart = (
    collection: 'brandProjects' | 'videoProjects' | 'tradeRecords',
    id: string,
    index: number
  ) => {
    setDraggedItem({ collection, id, index });
  };

  const handleDrop = (
    collection: 'brandProjects' | 'videoProjects' | 'tradeRecords',
    targetIndex: number
  ) => {
    if (!draggedItem || draggedItem.collection !== collection) return;

    const items = [...database[collection]] as Array<{ id: string }>;
    const [moved] = items.splice(draggedItem.index, 1);
    items.splice(targetIndex, 0, moved);

    const orderedIds = items.map((i) => i.id);
    void reorder(collection, orderedIds);
    setDraggedItem(null);
    showToast(`Reordered ${collection}`);
  };

  // Move Brand Card up/down within its category
  const handleMoveBrandInCategory = (
    category: BrandCategory,
    brandId: string,
    dir: -1 | 1
  ) => {
    const inCat = database.brandProjects.filter((p) => p.category === category);
    const idx = inCat.findIndex((p) => p.id === brandId);
    const targetIdx = idx + dir;
    if (idx === -1 || targetIdx < 0 || targetIdx >= inCat.length) return;

    const reorderedCat = [...inCat];
    const [moved] = reorderedCat.splice(idx, 1);
    reorderedCat.splice(targetIdx, 0, moved);

    // Rebuild full brandProjects list preserving category positions
    let catCursor = 0;
    const nextAll = database.brandProjects.map((p, i) => {
      if (p.category === category) {
        const replacement = reorderedCat[catCursor++];
        return { ...replacement, order: i };
      }
      return { ...p, order: i };
    });
    void saveDraft({ brandProjects: nextAll }, { immediate: true });
    showToast(`Reordered ${category} card`);
  };

  const handleToggleBrandStatus = (brandId: string) => {
    const target = database.brandProjects.find((p) => p.id === brandId);
    if (!target) return;
    const nextStatus: 'draft' | 'published' =
      target.status === 'published' ? 'draft' : 'published';
    const next = database.brandProjects.map((p) =>
      p.id === brandId ? { ...p, status: nextStatus } : p
    );
    void saveDraft({ brandProjects: next }, { immediate: true });
    showToast(nextStatus === 'published' ? 'Published brand card' : 'Set brand card to draft');
  };

  const handleDuplicateBrandProject = (project: BrandProject) => {
    const newId = `brand-${Date.now()}`;
    const copy: BrandProject = {
      ...project,
      id: newId,
      slug: `${project.slug || project.id}-copy-${Date.now().toString().slice(-4)}`,
      title: `${project.title} (Copy)`,
      status: 'draft',
      order: database.brandProjects.length,
    };
    void saveDraft({ brandProjects: [...database.brandProjects, copy] }, { immediate: true });
    selectComponent(`brand-${newId}`, { scrollPreview: true });
    showToast('Duplicated brand card');
  };

  // Accurate per-category (and cross-category) drag-and-drop for trade cards
  const handleDropTrade = (targetCategorySlug: string, targetTradeId: string) => {
    if (!draggedItem || draggedItem.collection !== 'tradeRecords') return;
    if (draggedItem.id === targetTradeId) {
      setDraggedItem(null);
      return;
    }

    const draggedTrade = database.tradeRecords.find((t) => t.id === draggedItem.id);
    if (!draggedTrade) {
      setDraggedItem(null);
      return;
    }

    const targetCategory = database.tradingCategories.find((c) => c.slug === targetCategorySlug);
    const updatedDragged: TradeRecord = {
      ...draggedTrade,
      categorySlug: targetCategorySlug,
      ticker: targetCategory ? targetCategory.name : draggedTrade.ticker,
    };

    const remaining = database.tradeRecords.filter((t) => t.id !== draggedItem.id);
    const targetCatTrades = remaining
      .filter((t) => t.categorySlug === targetCategorySlug)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const otherTrades = remaining.filter((t) => t.categorySlug !== targetCategorySlug);

    const targetPos = targetCatTrades.findIndex((t) => t.id === targetTradeId);
    if (targetPos === -1) {
      targetCatTrades.push(updatedDragged);
    } else {
      targetCatTrades.splice(targetPos, 0, updatedDragged);
    }

    const reindexedTarget = targetCatTrades.map((t, idx) => ({ ...t, order: idx }));
    void saveDraft({ tradeRecords: [...otherTrades, ...reindexedTarget] }, { immediate: true });
    setDraggedItem(null);
    showToast('Reordered trade gallery');
  };

  const handleMoveTradeInCategory = (
    categorySlug: string,
    tradeId: string,
    direction: -1 | 1
  ) => {
    const catTrades = database.tradeRecords
      .filter((t) => t.categorySlug === categorySlug)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const idx = catTrades.findIndex((t) => t.id === tradeId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= catTrades.length) return;

    const reorderedCat = [...catTrades];
    const [moved] = reorderedCat.splice(idx, 1);
    reorderedCat.splice(targetIdx, 0, moved);
    const reindexedCat = reorderedCat.map((t, i) => ({ ...t, order: i }));

    const otherTrades = database.tradeRecords.filter((t) => t.categorySlug !== categorySlug);
    void saveDraft({ tradeRecords: [...otherTrades, ...reindexedCat] }, { immediate: true });
    showToast('Updated trade order');
  };

  const handleDeleteTradeRecord = (tradeId: string) => {
    const nextRecords = database.tradeRecords.filter((t) => t.id !== tradeId);
    void saveDraft({ tradeRecords: nextRecords }, { immediate: true });
    if (selectedComponentId === `trade-rec-${tradeId}`) {
      setSelectedComponentId(null);
    }
    showToast('Deleted trade card');
  };

  const handleAssignTradeCategory = (tradeId: string, newCategorySlug: string) => {
    const targetCat = database.tradingCategories.find((c) => c.slug === newCategorySlug);
    const existingInTarget = database.tradeRecords.filter(
      (t) => t.categorySlug === newCategorySlug && t.id !== tradeId
    );
    const nextRecords = database.tradeRecords.map((t) =>
      t.id === tradeId
        ? {
            ...t,
            categorySlug: newCategorySlug,
            ticker: targetCat ? targetCat.name : t.ticker,
            order: existingInTarget.length,
          }
        : t
    );
    void saveDraft({ tradeRecords: nextRecords }, { immediate: true });
    showToast(`Assigned trade to ${targetCat?.name || newCategorySlug}`);
  };

  const handleToggleTradeStatus = (tradeId: string) => {
    const target = database.tradeRecords.find((t) => t.id === tradeId);
    if (!target) return;
    const nextStatus: 'draft' | 'published' =
      target.status === 'published' ? 'draft' : 'published';
    const nextRecords = database.tradeRecords.map((t) =>
      t.id === tradeId ? { ...t, status: nextStatus } : t
    );
    void saveDraft({ tradeRecords: nextRecords }, { immediate: true });
    showToast(nextStatus === 'published' ? 'Published trade card' : 'Unpublished trade card');
  };

  const handleToggleVideoStatus = (videoId: string) => {
    const target = database.videoProjects.find((v) => v.id === videoId);
    if (!target) return;
    const nextStatus: 'draft' | 'published' =
      target.status === 'published' ? 'draft' : 'published';
    const next = database.videoProjects.map((v) =>
      v.id === videoId ? { ...v, status: nextStatus } : v
    );
    void saveDraft({ videoProjects: next }, { immediate: true });
    showToast(nextStatus === 'published' ? 'Published video section' : 'Set video section to draft');
  };

  // Helper to apply field changes into the draft database
  const applyFieldChange = (fieldPath: string, value: any, immediate = false) => {
    if (!selectedComponentId) return;

    // 1. Hero Slide
    if (selectedComponentId.startsWith('hero-slide-')) {
      const slideIdx = parseInt(selectedComponentId.replace('hero-slide-', ''), 10);
      const newSlides = database.heroConfig.slides.map((s, idx) =>
        idx === slideIdx ? { ...s, [fieldPath]: value } : s
      );
      void saveDraft(
        { heroConfig: { ...database.heroConfig, slides: newSlides } },
        { immediate }
      );
      return;
    }

    // 2. Hero Interval
    if (selectedComponentId === 'hero') {
      if (fieldPath === 'intervalMs') {
        void saveDraft(
          { heroConfig: { ...database.heroConfig, intervalMs: Number(value) } },
          { immediate }
        );
      }
      return;
    }

    // 3. Brand Project
    if (selectedComponentId.startsWith('brand-')) {
      const id = selectedComponentId.replace('brand-', '');
      const newProjects = database.brandProjects.map((p) => {
        if (p.id !== id) return p;
        // Keep coverImage and legacy image field synchronized
        if (fieldPath === 'coverImage') {
          return { ...p, coverImage: value, image: value };
        }
        return { ...p, [fieldPath]: value };
      });
      void saveDraft({ brandProjects: newProjects }, { immediate });
      return;
    }

    // 4. Video Project
    if (selectedComponentId.startsWith('video-')) {
      const id = selectedComponentId.replace('video-', '');
      const newProjects = database.videoProjects.map((v) => {
        if (v.id !== id) return v;
        if (fieldPath === 'coverImage') {
          return { ...v, coverImage: value, image: value };
        }
        return { ...v, [fieldPath]: value };
      });
      void saveDraft({ videoProjects: newProjects }, { immediate });
      return;
    }

    // 5. Trading Category
    if (selectedComponentId.startsWith('trade-cat-')) {
      const id = selectedComponentId.replace('trade-cat-', '');
      const newCategories = database.tradingCategories.map((c) =>
        c.id === id ? { ...c, [fieldPath]: value } : c
      );
      void saveDraft({ tradingCategories: newCategories }, { immediate });
      return;
    }

    // 6. Trade Record
    if (selectedComponentId.startsWith('trade-rec-')) {
      const id = selectedComponentId.replace('trade-rec-', '');
      const newRecords = database.tradeRecords.map((t) =>
        t.id === id ? { ...t, [fieldPath]: value } : t
      );
      void saveDraft({ tradeRecords: newRecords }, { immediate });
      return;
    }
  };

  // Add Project / Trade Record Helpers
  const handleAddBrandProject = (category: BrandCategory = 'Logo Branding') => {
    const newId = `brand-${Date.now()}`;
    const defaultImg =
      mediaList[0]?.url ||
      database.brandProjects.find((p) => p.category === category)?.coverImage ||
      '/images/brand-showcase-1.jpg';
    const newProject: BrandProject = {
      id: newId,
      slug: `new-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`,
      title: `NEW ${category.toUpperCase()} PROJECT`,
      client: 'Studio Client',
      category,
      year: String(new Date().getFullYear()),
      shortCaption: 'Concise project overview for homepage card preview',
      description: 'Comprehensive editorial case study and brand strategy description.',
      strategy: 'Strategic brand positioning architecture.',
      colors: ['#070708', '#18181B', '#A1A1AA', '#FFFFFF'],
      coverImage: defaultImg,
      image: defaultImg,
      galleryImages: [defaultImg],
      status: 'published',
      order: database.brandProjects.length,
    };
    void saveDraft(
      { brandProjects: [...database.brandProjects, newProject] },
      { immediate: true }
    );
    selectComponent(`brand-${newId}`, { scrollPreview: true });
    showToast(`Added new ${category} card`);
  };

  const handleAddVideoProject = () => {
    const newId = `video-${Date.now()}`;
    const fallbackThumb =
      database.videoProjects[0]?.coverImage || '/images/video-showcase-1.jpg';
    const newVideo: VideoProject = {
      id: newId,
      slug: `new-video-section-${Date.now()}`,
      title: 'NEW VIDEO SECTION',
      client: 'ODS Production',
      duration: '01:30',
      format: '4K DCI ProRes',
      role: 'Lead Editor & Colorist',
      views: '1.2M',
      shortCaption: 'Tap to explore recent video projects in a 4-column grid',
      description: 'Curated clickable video edits.',
      coverImage: fallbackThumb,
      image: fallbackThumb,
      aspectRatio: '16:9 Widescreen',
      tags: ['Video Editing', 'Motion'],
      recentVideos: [
        {
          id: `clip-${Date.now()}-1`,
          title: 'Featured Recent Edit 01',
          client: 'Studio Client',
          duration: '01:20',
          thumbnail: fallbackThumb,
          videoUrl: '',
          aspectRatio: '16:9',
          date: '2026',
        },
        {
          id: `clip-${Date.now()}-2`,
          title: 'Featured Recent Edit 02',
          client: 'Studio Client',
          duration: '00:55',
          thumbnail: fallbackThumb,
          videoUrl: '',
          aspectRatio: '16:9',
          date: '2026',
        },
      ],
      status: 'published',
      order: database.videoProjects.length,
    };
    void saveDraft({ videoProjects: [...database.videoProjects, newVideo] }, { immediate: true });
    selectComponent(`video-${newId}`, { scrollPreview: true });
    showToast('Added new Video section');
  };

  const handleAddTradeRecord = (categorySlug: string) => {
    const newId = `trade-${Date.now()}`;
    const matchedCat = database.tradingCategories.find((c) => c.slug === categorySlug);
    const ticker = matchedCat?.name || categorySlug.toUpperCase();
    const existingCount = database.tradeRecords.filter(
      (t) => t.categorySlug === categorySlug
    ).length;
    const newTrade: TradeRecord = {
      id: newId,
      categorySlug,
      ticker,
      title: `${ticker} Trade Setup`,
      date: new Date().toISOString().split('T')[0],
      timeframe: '4H • 15m',
      strategy: matchedCat?.strategy?.split('//')[0]?.trim() || 'Order Flow',
      setupType: 'Liquidity Sweep',
      riskReward: '1 : 5.0',
      outcome: '',
      pnlPercentage: '',
      entryPrice: '',
      exitPrice: '',
      stopLoss: '',
      takeProfit: '',
      chartImage: matchedCat?.coverImage || '/images/tech-analysis-showcase-1.jpg',
      description: '',
      analysisNotes: [],
      status: 'published',
      order: existingCount,
    };
    void saveDraft({ tradeRecords: [...database.tradeRecords, newTrade] }, { immediate: true });
    selectComponent(`trade-rec-${newId}`, { scrollPreview: true });
    showToast(`Added new trade card to ${ticker}`);
  };

  const handleDeleteBrandProject = (id: string) => {
    void saveDraft(
      { brandProjects: database.brandProjects.filter((p) => p.id !== id) },
      { immediate: true }
    );
    if (selectedComponentId === `brand-${id}`) setSelectedComponentId('section-brand');
    showToast('Deleted brand card');
  };

  const handleDeleteVideoProject = (id: string) => {
    void saveDraft(
      { videoProjects: database.videoProjects.filter((v) => v.id !== id) },
      { immediate: true }
    );
    if (selectedComponentId === `video-${id}`) setSelectedComponentId('section-video');
    showToast('Deleted video section');
  };

  const handleAddTradingCategory = () => {
    const newId = `cat-${Date.now()}`;
    const fallbackCover =
      database.tradingCategories[0]?.coverImage || '/images/tech-analysis-showcase-1.jpg';
    const newCat: TradingCategory = {
      id: newId,
      slug: `instrument-${Date.now().toString().slice(-4)}`,
      name: 'XAU/USD',
      market: 'Commodities',
      focusAsset: 'XAU/USD',
      weeklyHigh: '2,750.00',
      spread: '0.8 Pips',
      strategy: 'Liquidity Sweep & Institutional Order Block',
      description:
        'Institutional liquidity structure and multi-timeframe order flow execution.',
      coverImage: fallbackCover,
      status: 'published',
      order: database.tradingCategories.length,
    };
    void saveDraft(
      { tradingCategories: [...database.tradingCategories, newCat] },
      { immediate: true }
    );
    selectComponent(`trade-cat-${newId}`, { scrollPreview: true });
    showToast('Added new Technical Analysis instrument page');
  };

  const handleDeleteTradingCategory = (id: string) => {
    const cat = database.tradingCategories.find((c) => c.id === id);
    void saveDraft(
      {
        tradingCategories: database.tradingCategories.filter((c) => c.id !== id),
        tradeRecords: cat
          ? database.tradeRecords.filter((t) => t.categorySlug !== cat.slug)
          : database.tradeRecords,
      },
      { immediate: true }
    );
    if (selectedComponentId === `trade-cat-${id}`) setSelectedComponentId('section-analysis');
    showToast('Deleted instrument page');
  };

  // If not authenticated, render Login Shield
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#070708] text-zinc-100 flex items-center justify-center p-6 selection:bg-zinc-200 selection:text-zinc-950">
        <div className="w-full max-w-md p-8 rounded-2xl bg-[#0c0c10] border border-white/[0.09] shadow-2xl relative z-10">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center">
              <Lock className="w-5 h-5 text-zinc-200" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-white">ODS Editorial CMS</h1>
              <p className="text-xs font-mono text-zinc-500">
                Visual Page Architecture &amp; Content Management
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-widest text-zinc-400 mb-2">
                Administrator Password
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password"
                className="w-full px-4 py-2.5 rounded-xl bg-black/60 border border-white/15 text-sm font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-400 transition-colors"
                autoFocus
              />
            </div>

            {authError && (
              <p className="text-xs font-mono text-red-400 bg-red-950/40 p-2.5 rounded-lg border border-red-800/40">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmittingAuth || !passwordInput}
              className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmittingAuth ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                'Authenticate & Open CMS'
              )}
            </button>

            <div className="text-center pt-3 border-t border-white/[0.06]">
              <Link to="/" className="text-xs font-mono text-zinc-500 hover:text-zinc-300">
                &larr; Return to Public Website
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Active Selected Entity for Right Panel Properties Editor
  const currentSelectedEntity = (() => {
    if (!selectedComponentId) return null;

    if (
      selectedComponentId === 'site-branding' ||
      selectedComponentId === 'section-brand' ||
      selectedComponentId === 'section-video' ||
      selectedComponentId === 'section-analysis' ||
      selectedComponentId === 'site-workflow' ||
      selectedComponentId === 'site-about' ||
      selectedComponentId === 'site-contact' ||
      selectedComponentId === 'site-footer'
    ) {
      return { type: selectedComponentId as SiteEditorSectionType, data: siteContent };
    }
    if (selectedComponentId.startsWith('hero-slide-')) {
      const idx = parseInt(selectedComponentId.replace('hero-slide-', ''), 10);
      return { type: 'hero-slide' as const, data: database.heroConfig.slides[idx], index: idx };
    }
    if (selectedComponentId === 'hero') {
      return { type: 'hero-general' as const, data: database.heroConfig };
    }
    if (selectedComponentId.startsWith('brand-')) {
      const id = selectedComponentId.replace('brand-', '');
      const p = database.brandProjects.find((x) => x.id === id);
      return p ? { type: 'brand-project' as const, data: p } : null;
    }
    if (selectedComponentId.startsWith('video-')) {
      const id = selectedComponentId.replace('video-', '');
      const v = database.videoProjects.find((x) => x.id === id);
      return v ? { type: 'video-project' as const, data: v } : null;
    }
    if (selectedComponentId.startsWith('trade-cat-')) {
      const id = selectedComponentId.replace('trade-cat-', '');
      const c = database.tradingCategories.find((x) => x.id === id);
      return c ? { type: 'trading-category' as const, data: c } : null;
    }
    if (selectedComponentId.startsWith('trade-rec-')) {
      const id = selectedComponentId.replace('trade-rec-', '');
      const t = database.tradeRecords.find((x) => x.id === id);
      return t ? { type: 'trade-record' as const, data: t } : null;
    }
    return null;
  })();

  const q = sidebarQuery.trim().toLowerCase();
  const matchesQuery = (...fields: Array<string | undefined>) => {
    if (!q) return true;
    return fields.some((f) => (f || '').toLowerCase().includes(q));
  };

  const getBrandCategoryHeading = (cat: BrandCategory) => {
    if (cat === 'Logo Branding') return siteContent.sectionHeaders.brandTabLogos || 'Logo Branding';
    if (cat === 'Social Media Design')
      return siteContent.sectionHeaders.brandTabSocial || 'Social Media Design';
    return siteContent.sectionHeaders.brandTabFlyers || 'Flyers';
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#070708] text-zinc-100 flex flex-col selection:bg-zinc-200 selection:text-zinc-950">
      {/* Hidden File Upload Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* CMS Header Bar */}
      <header className="sticky top-0 z-50 bg-[#0c0c10] border-b border-white/[0.09] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="flex items-center gap-2 group"
            title="Return to Public Website"
          >
            <img
              src={siteContent.branding.logoImage || '/images/ods-logo.png'}
              alt={siteContent.branding.logoAlt || 'ODS'}
              className="w-7 h-7 object-contain rounded-full border border-white/10"
            />
            <span className="font-display font-bold text-sm tracking-tight text-white group-hover:text-zinc-300">
              ODS Visual CMS
            </span>
          </Link>

          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
              isSaving
                ? 'bg-sky-950/60 border-sky-700/50 text-sky-300'
                : hasUnsavedChanges
                ? 'bg-amber-950/60 border-amber-700/50 text-amber-300'
                : 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300'
            }`}
          >
            {isSaving ? 'Syncing...' : hasUnsavedChanges ? 'Pending Sync' : 'Cloud Synced'}
          </span>

          {storageStatus && (
            <span
              title={
                storageStatus.lastError
                  ? storageStatus.lastError
                  : storageStatus.provider === 'supabase'
                  ? `Persistent Cloud Sync active (bucket: ${storageStatus.bucket || 'portfolio-media'})`
                  : 'Local Disk Mode — configure Supabase CMS API for permanent cloud persistence'
              }
              className={`hidden xl:inline-flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded border ${
                storageStatus.provider === 'supabase' && storageStatus.connected
                  ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300'
                  : 'bg-amber-950/50 border-amber-700/40 text-amber-300'
              }`}
            >
              {storageStatus.provider === 'supabase' && storageStatus.connected
                ? 'Supabase DB + Storage'
                : 'Check Storage'}
            </span>
          )}
        </div>

        {/* Viewport Width Controls for Center Preview (Desktop+) */}
        <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-black/60 border border-white/10 text-xs font-mono">
          <button
            type="button"
            onClick={() => setViewportMode('desktop')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewportMode === 'desktop'
                ? 'bg-zinc-200 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
            title="Desktop 100% View"
          >
            <Monitor className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('tablet')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewportMode === 'tablet'
                ? 'bg-zinc-200 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
            title="Tablet 768px View"
          >
            <Tablet className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('mobile')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewportMode === 'mobile'
                ? 'bg-zinc-200 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
            title="Mobile 390px View"
          >
            <Smartphone className="w-4 h-4" />
          </button>
        </div>

        {/* Action Controls: Draft Toggle, Save, Publish All, Logout */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:flex items-center gap-1 bg-black/50 p-1 rounded-lg border border-white/10 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setPreviewMode('draft')}
              className={`px-2 py-1 rounded transition-colors ${
                previewMode === 'draft'
                  ? 'bg-zinc-200 text-zinc-950 font-semibold'
                  : 'text-zinc-400'
              }`}
            >
              Draft
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('published')}
              className={`px-2 py-1 rounded transition-colors ${
                previewMode === 'published'
                  ? 'bg-zinc-200 text-zinc-950 font-semibold'
                  : 'text-zinc-400'
              }`}
            >
              Live
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              const ok = await flushSave();
              showToast(ok ? 'Saved to Supabase!' : 'Save failed — please retry');
            }}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-zinc-100 font-mono text-xs font-semibold border border-white/15 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void publishAll().then((ok) =>
                showToast(
                  ok
                    ? 'All changes published live to Supabase!'
                    : 'Publish failed — check connection'
                )
              )
            }
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-mono text-xs font-semibold shadow transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Publish All</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-white transition-colors"
            title="Logout of CMS"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Panel Switcher (< lg) */}
      <div className="lg:hidden sticky top-[52px] z-40 bg-[#0b0b0f] border-b border-white/[0.08] px-3 py-2 grid grid-cols-3 gap-1.5 text-xs font-mono">
        <button
          type="button"
          onClick={() => setMobilePanel('structure')}
          className={`py-1.5 rounded-lg font-semibold ${
            mobilePanel === 'structure'
              ? 'bg-zinc-100 text-zinc-950'
              : 'bg-white/[0.04] text-zinc-400'
          }`}
        >
          Sections
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('preview')}
          className={`py-1.5 rounded-lg font-semibold ${
            mobilePanel === 'preview'
              ? 'bg-zinc-100 text-zinc-950'
              : 'bg-white/[0.04] text-zinc-400'
          }`}
        >
          Live Preview
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('properties')}
          className={`py-1.5 rounded-lg font-semibold ${
            mobilePanel === 'properties'
              ? 'bg-emerald-400 text-zinc-950'
              : 'bg-white/[0.04] text-zinc-400'
          }`}
        >
          Edit Selected
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2 rounded-xl bg-zinc-100 text-zinc-950 font-mono text-xs shadow-2xl flex items-center gap-2 border border-white/20 animate-fade-in">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Three Functional Areas (Left: Structure & Cards, Center: Live Click-to-Edit Preview, Right: Full Properties Editor) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:overflow-hidden">
        {/* LEFT PANEL: Full Page Structure Tree (3 cols) */}
        <aside
          className={`${
            mobilePanel === 'structure' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-3 min-h-0 bg-[#09090c] border-r border-white/[0.08] p-4 overflow-y-auto lg:h-full flex-col justify-between`}
        >
          <div className="space-y-5">
            {/* Search Bar */}
            <div className="space-y-2 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 font-semibold">
                  All Sections &amp; Cards
                </span>
                <button
                  type="button"
                  onClick={() => setShowSectionOrder((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                    showSectionOrder
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                  title="Show, hide, or reorder homepage sections"
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Layout</span>
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sidebarQuery}
                  onChange={(e) => setSidebarQuery(e.target.value)}
                  placeholder="Search cards, sections, trades..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/60 border border-white/10 text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-400"
                />
              </div>

              {/* Collapsible Homepage Section Visibility & Order */}
              {showSectionOrder && (
                <div className="mt-2 p-2 rounded-xl bg-black/50 border border-white/10 space-y-1">
                  <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500 block px-1 pb-1">
                    Homepage Section Order &amp; Visibility
                  </span>
                  {siteSections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-white/[0.02] text-[11px] font-mono"
                    >
                      <span
                        className={`truncate ${
                          sec.visible === false ? 'text-zinc-600 line-through' : 'text-zinc-200'
                        }`}
                      >
                        {sec.label}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveSiteSection(sec.id, -1)}
                          disabled={idx === 0}
                          className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-25"
                          title="Move section up"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveSiteSection(sec.id, 1)}
                          disabled={idx === siteSections.length - 1}
                          className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-25"
                          title="Move section down"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSectionVisible(sec.id)}
                          className={`p-1 rounded ${
                            sec.visible === false
                              ? 'text-zinc-600 hover:text-zinc-300'
                              : 'text-emerald-400 hover:text-emerald-300'
                          }`}
                          title={sec.visible === false ? 'Show section' : 'Hide section'}
                        >
                          {sec.visible === false ? (
                            <EyeOff className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 0. GLOBAL BRANDING & NAVBAR */}
            {matchesQuery('site branding navbar logo header menu') && (
              <div>
                <button
                  type="button"
                  onClick={() => selectComponent('site-branding', { scrollPreview: true })}
                  className={`w-full flex items-center justify-between p-2 rounded-lg text-left border transition-colors ${
                    selectedComponentId === 'site-branding'
                      ? 'bg-zinc-800 border-emerald-400/70 text-white'
                      : 'bg-black/30 border-white/[0.06] hover:bg-white/[0.04] text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-display font-semibold">
                    <Layers className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Navbar, Logo &amp; Global</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">Global</span>
                </button>
              </div>
            )}

            {/* 1. HERO SECTION */}
            {matchesQuery('hero slide brand design video editing technical analysis') && (
              <div>
                <div
                  onClick={() => selectComponent('hero', { scrollPreview: true })}
                  className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${
                    selectedComponentId === 'hero'
                      ? 'bg-zinc-800 text-white ring-1 ring-emerald-400/60'
                      : 'hover:bg-white/[0.04] text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-display font-semibold">
                    <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Cinematic Hero</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">
                    {database.heroConfig.intervalMs}ms
                  </span>
                </div>

                <div className="ml-2 mt-1.5 space-y-1">
                  {database.heroConfig.slides.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => selectComponent(`hero-slide-${idx}`, { scrollPreview: true })}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-xs font-mono flex items-center justify-between gap-2 border transition-colors ${
                        selectedComponentId === `hero-slide-${idx}`
                          ? 'bg-zinc-800 border-emerald-400/70 text-white font-semibold'
                          : 'bg-black/30 border-white/[0.04] text-zinc-400 hover:text-zinc-200 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <OptimizedThumbnail
                          src={s.imageSrc || '/images/portrait-front.png'}
                          alt={s.discipline}
                          maxWidth={120}
                          fallbackSrc="/images/portrait-front.png"
                          className="w-6 h-4 rounded border border-white/10 shrink-0"
                        />
                        <span className="truncate">
                          {idx + 1}. {s.discipline}
                        </span>
                      </div>
                      <span className="text-[9px] text-zinc-500 shrink-0">Slide</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. BRAND DESIGN SECTION (Grouped by Logo Branding, Social Media Design, Flyers) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => selectComponent('section-brand', { scrollPreview: true })}
                  className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-display font-semibold transition-colors ${
                    selectedComponentId === 'section-brand'
                      ? 'bg-zinc-800 text-white ring-1 ring-emerald-400/70'
                      : 'text-zinc-200 hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Brand Design ({database.brandProjects.length})</span>
                  <span className="inline-flex items-center gap-1 text-[9px] font-mono text-zinc-400">
                    <SlidersHorizontal className="w-3 h-3" />
                    Header
                  </span>
                </button>
              </div>

              {/* 3 Clean Category Sub-Groups */}
              {BRAND_CATEGORIES.map((category) => {
                const catCards = database.brandProjects.filter(
                  (p) =>
                    p.category === category &&
                    matchesQuery(p.title, p.client, p.category, p.shortCaption, p.badgeLabel)
                );
                if (q && catCards.length === 0) return null;

                return (
                  <div
                    key={category}
                    className="rounded-xl bg-black/35 border border-white/[0.06] p-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-semibold truncate">
                        {getBrandCategoryHeading(category)} ({catCards.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddBrandProject(category)}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-zinc-100 hover:text-zinc-950 text-zinc-300 text-[10px] font-mono transition-colors shrink-0"
                        title={`Add new ${category} card`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Card</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      {catCards.map((p, cIdx) => {
                        const isSelected = selectedComponentId === `brand-${p.id}`;
                        return (
                          <div
                            key={p.id}
                            onClick={() => selectComponent(`brand-${p.id}`, { scrollPreview: true })}
                            className={`group px-1.5 py-1.5 rounded-lg border text-[11px] font-mono flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-zinc-800 border-emerald-400/70 text-white'
                                : 'bg-black/40 border-white/[0.05] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <OptimizedThumbnail
                                src={p.coverImage || p.image || '/images/brand-showcase-1.jpg'}
                                alt={p.title}
                                maxWidth={120}
                                className="w-7 h-5 rounded border border-white/10 shrink-0"
                              />
                              <span className="truncate">{p.title}</span>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveBrandInCategory(category, p.id, -1);
                                }}
                                disabled={cIdx === 0}
                                title="Move up"
                                className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveBrandInCategory(category, p.id, 1);
                                }}
                                disabled={cIdx === catCards.length - 1}
                                title="Move down"
                                className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleBrandStatus(p.id);
                                }}
                                title="Toggle published/draft"
                                className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                                  p.status === 'published'
                                    ? 'bg-emerald-950 text-emerald-400'
                                    : 'bg-amber-950 text-amber-400'
                                }`}
                              >
                                {p.status === 'published' ? 'pub' : 'draft'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {catCards.length === 0 && (
                        <div className="text-[10px] font-mono text-zinc-600 px-2 py-1">
                          No cards in {category}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 3. VIDEO EDITING SECTION */}
            <div>
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <button
                  type="button"
                  onClick={() => selectComponent('section-video', { scrollPreview: true })}
                  className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-display font-semibold transition-colors ${
                    selectedComponentId === 'section-video'
                      ? 'bg-zinc-800 text-white ring-1 ring-emerald-400/70'
                      : 'text-zinc-200 hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Video Editing ({database.videoProjects.length})</span>
                  <span className="inline-flex items-center gap-1 text-[9px] font-mono text-zinc-400">
                    <SlidersHorizontal className="w-3 h-3" />
                    Header
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleAddVideoProject}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white shrink-0"
                  title="Add Video Section"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                {database.videoProjects
                  .filter((v) => matchesQuery(v.title, v.client, v.shortCaption))
                  .map((v, idx) => {
                    const isSelected = selectedComponentId === `video-${v.id}`;
                    return (
                      <div
                        key={v.id}
                        draggable
                        onDragStart={() => handleDragStart('videoProjects', v.id, idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDrop('videoProjects', idx)}
                        onClick={() => selectComponent(`video-${v.id}`, { scrollPreview: true })}
                        className={`group px-2 py-1.5 rounded-lg border text-xs font-mono flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-zinc-800 border-emerald-400/70 text-white'
                            : 'bg-black/40 border-white/[0.05] text-zinc-400 hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-zinc-600 cursor-grab shrink-0" />
                          <OptimizedThumbnail
                            src={v.coverImage || v.image || '/images/video-showcase-1.jpg'}
                            alt={v.title}
                            maxWidth={120}
                            fallbackSrc="/images/video-showcase-1.jpg"
                            className="w-6 h-4 rounded border border-white/10 shrink-0"
                          />
                          <span className="truncate">{v.title}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[9px] text-zinc-500">
                            {(v.recentVideos || []).length}v
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleVideoStatus(v.id);
                            }}
                            className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                              v.status === 'published'
                                ? 'bg-emerald-950 text-emerald-400'
                                : 'bg-amber-950 text-amber-400'
                            }`}
                          >
                            {v.status === 'published' ? 'pub' : 'draft'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* 4. TECHNICAL ANALYSIS CATEGORIES & TRADES */}
            <div>
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <button
                  type="button"
                  onClick={() => selectComponent('section-analysis', { scrollPreview: true })}
                  className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-display font-semibold transition-colors ${
                    selectedComponentId === 'section-analysis'
                      ? 'bg-zinc-800 text-white ring-1 ring-emerald-400/70'
                      : 'text-zinc-200 hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Technical Analysis ({database.tradingCategories.length})</span>
                  <span className="inline-flex items-center gap-1 text-[9px] font-mono text-zinc-400">
                    <SlidersHorizontal className="w-3 h-3" />
                    Header
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleAddTradingCategory}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white shrink-0"
                  title="Add Technical Analysis Instrument Page"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2">
                {database.tradingCategories.map((c) => {
                  const isCatSelected = selectedComponentId === `trade-cat-${c.id}`;
                  const catTrades = database.tradeRecords
                    .filter((t) => t.categorySlug === c.slug)
                    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

                  const matchingTrades = catTrades.filter((t) =>
                    matchesQuery(c.name, c.market, t.title, t.date, t.description)
                  );
                  if (q && !matchesQuery(c.name, c.market, c.strategy) && matchingTrades.length === 0) {
                    return null;
                  }

                  return (
                    <div
                      key={c.id}
                      onDragOver={(e) => e.preventDefault()}
                      className="rounded-xl bg-black/35 border border-white/[0.06] p-2"
                    >
                      <div
                        onClick={() => selectComponent(`trade-cat-${c.id}`, { scrollPreview: true })}
                        className={`flex items-center justify-between cursor-pointer py-1 px-1.5 rounded-lg ${
                          isCatSelected
                            ? 'bg-zinc-800 text-white font-semibold ring-1 ring-emerald-400/60'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-mono truncate">
                            {c.name} ({catTrades.length})
                          </span>
                          <Link
                            to={`/portfolio/technical-analysis/${c.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={`Open ${c.name} public gallery`}
                            className="text-zinc-500 hover:text-zinc-200 p-0.5"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddTradeRecord(c.slug);
                          }}
                          className="text-[10px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded hover:bg-white/10 flex items-center gap-0.5 shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Trade</span>
                        </button>
                      </div>

                      {/* Trade cards in this category */}
                      <div className="mt-1.5 space-y-1 pl-1">
                        {matchingTrades.map((t, tIdx) => {
                          const isTradeSelected = selectedComponentId === `trade-rec-${t.id}`;
                          return (
                            <div
                              key={t.id}
                              draggable
                              onDragStart={() => handleDragStart('tradeRecords', t.id, tIdx)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.stopPropagation();
                                handleDropTrade(c.slug, t.id);
                              }}
                              onClick={() =>
                                selectComponent(`trade-rec-${t.id}`, { scrollPreview: true })
                              }
                              className={`group px-1.5 py-1.5 rounded text-[11px] font-mono flex items-center justify-between gap-1.5 cursor-pointer border transition-colors ${
                                isTradeSelected
                                  ? 'bg-zinc-800 border-emerald-400/70 text-white'
                                  : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <GripVertical className="w-3 h-3 text-zinc-600 cursor-grab shrink-0" />
                                <span className="truncate">{t.title || t.date || t.ticker}</span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveTradeInCategory(c.slug, t.id, -1);
                                  }}
                                  disabled={tIdx === 0}
                                  title="Move up"
                                  className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveTradeInCategory(c.slug, t.id, 1);
                                  }}
                                  disabled={tIdx === matchingTrades.length - 1}
                                  title="Move down"
                                  className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleTradeStatus(t.id);
                                  }}
                                  title={
                                    t.status === 'published'
                                      ? 'Click to unpublish'
                                      : 'Click to publish'
                                  }
                                  className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                                    t.status === 'published'
                                      ? 'bg-emerald-950 text-emerald-400'
                                      : 'bg-amber-950 text-amber-400'
                                  }`}
                                >
                                  {t.status === 'published' ? 'pub' : 'draft'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteTradeRecord(t.id);
                                  }}
                                  title="Delete trade card"
                                  className="p-0.5 text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {catTrades.length === 0 && (
                          <div className="text-[10px] font-mono text-zinc-600 px-2 py-1">
                            No trades assigned yet
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. EDITORIAL PAGE SECTIONS (100% CMS Editable) */}
            <div className="pt-2 border-t border-white/[0.08] space-y-1">
              <div className="p-1.5 text-xs font-display font-semibold text-zinc-300">
                <span>Editorial Page Sections</span>
              </div>
              {[
                {
                  id: 'site-workflow',
                  label: 'Workflow Section',
                  tag: `${siteContent.workflow.steps.length} Steps`,
                },
                { id: 'site-about', label: 'About & Studio Image', tag: 'Manifesto' },
                { id: 'site-contact', label: 'Contact & Social Links', tag: 'Inquiry' },
                { id: 'site-footer', label: 'Footer & Studio Info', tag: 'Global' },
              ]
                .filter((sec) => matchesQuery(sec.label, sec.tag))
                .map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectComponent(sec.id, { scrollPreview: true })}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-mono flex items-center justify-between border transition-colors ${
                      selectedComponentId === sec.id
                        ? 'bg-zinc-800 border-emerald-400/70 text-white font-semibold'
                        : 'bg-black/40 border-white/[0.05] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                    }`}
                  >
                    <span className="truncate">{sec.label}</span>
                    <span className="text-[9px] text-zinc-500 shrink-0">{sec.tag}</span>
                  </button>
                ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-white/[0.08] text-[10px] font-mono text-zinc-500">
            Click ANY section header or card in the preview to edit it live.
          </div>
        </aside>

        {/* CENTER PANEL: Live Interactive Click-to-Edit Preview (6 cols) */}
        <main
          ref={previewScrollRef}
          className={`${
            mobilePanel === 'preview' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-6 min-h-0 bg-[#050507] p-3 sm:p-4 flex-col items-center justify-start overflow-y-auto lg:h-full`}
        >
          <div
            className={`w-full transition-all duration-300 rounded-2xl overflow-hidden border border-white/[0.08] bg-[#070708] shadow-2xl ${
              viewportMode === 'tablet'
                ? 'max-w-[768px]'
                : viewportMode === 'mobile'
                ? 'max-w-[390px]'
                : 'max-w-full'
            }`}
          >
            <CMSContext.Provider value={previewCmsValue}>
              <CMSEditorPreviewProvider value={editorPreviewContextValue}>
                <AdminLivePreviewCanvas visibleSections={visiblePreviewSections} />
              </CMSEditorPreviewProvider>
            </CMSContext.Provider>
          </div>
        </main>

        {/* RIGHT PANEL: Full Properties Editor & Media Manager (3 cols) */}
        <aside
          className={`${
            mobilePanel === 'properties' ? 'block' : 'hidden lg:block'
          } lg:col-span-3 min-h-0 bg-[#09090c] border-l border-white/[0.08] p-4 overflow-y-auto lg:h-full`}
        >
          {/* Tabs: Component Properties vs Media Library */}
          <div className="flex items-center gap-3 pb-3 mb-4 border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('properties');
                setMediaPickTarget(null);
              }}
              className={`text-xs font-mono uppercase tracking-wider pb-1 transition-colors ${
                activeTab === 'properties'
                  ? 'text-zinc-100 border-b-2 border-emerald-400 font-semibold'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Properties Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('media')}
              className={`text-xs font-mono uppercase tracking-wider pb-1 transition-colors ${
                activeTab === 'media'
                  ? 'text-zinc-100 border-b-2 border-emerald-400 font-semibold'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Media Library ({mediaList.length})
            </button>
          </div>

          {activeTab === 'properties' ? (
            <div>
              {currentSelectedEntity ? (
                <div className="space-y-4 text-xs font-mono">
                  {/* Entity Type Label + Quick Status Toggle */}
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                    <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-semibold truncate">
                      {currentSelectedEntity.type.replace(/-/g, ' ')}
                    </span>
                    {(currentSelectedEntity.data as any)?.status && (
                      <button
                        type="button"
                        onClick={() => {
                          const newStatus =
                            (currentSelectedEntity.data as any).status === 'published'
                              ? 'draft'
                              : 'published';
                          applyFieldChange('status', newStatus, true);
                          showToast(`Set to ${newStatus}`);
                        }}
                        className={`text-[10px] px-2 py-0.5 rounded font-semibold transition-colors shrink-0 ${
                          (currentSelectedEntity.data as any).status === 'published'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : 'bg-amber-950 text-amber-400 border border-amber-800'
                        }`}
                      >
                        {(currentSelectedEntity.data as any).status} (Toggle)
                      </button>
                    )}
                  </div>

                  {/* 0. Global Branding, Section Headers, Workflow, About, Contact & Footer Editors */}
                  {(currentSelectedEntity.type === 'site-branding' ||
                    currentSelectedEntity.type === 'section-brand' ||
                    currentSelectedEntity.type === 'section-video' ||
                    currentSelectedEntity.type === 'section-analysis' ||
                    currentSelectedEntity.type === 'site-workflow' ||
                    currentSelectedEntity.type === 'site-about' ||
                    currentSelectedEntity.type === 'site-contact' ||
                    currentSelectedEntity.type === 'site-footer') && (
                    <SiteContentEditor
                      sectionType={currentSelectedEntity.type}
                      siteContent={siteContent}
                      onUpdateSection={updateSiteContentSection}
                      onTriggerUpload={triggerUploadFor}
                      onPickMedia={() =>
                        openMediaPickerFor(
                          currentSelectedEntity.type === 'site-branding'
                            ? 'siteBranding:logoImage'
                            : 'siteAbout:image'
                        )
                      }
                      onToast={showToast}
                      focusedWorkflowStepIndex={focusedWorkflowStepIndex}
                    />
                  )}

                  {/* 1. Hero Slide Properties */}
                  {currentSelectedEntity.type === 'hero-slide' &&
                    (() => {
                      const slideData = currentSelectedEntity.data as any;
                      const slideMetrics: HeroMetric[] = slideData.metrics || [];

                      const updateMetric = (mIdx: number, patch: Partial<HeroMetric>) => {
                        const nextMetrics = slideMetrics.map((m, idx) =>
                          idx === mIdx ? { ...m, ...patch } : m
                        );
                        applyFieldChange('metrics', nextMetrics);
                      };

                      const addMetric = () => {
                        applyFieldChange(
                          'metrics',
                          [
                            ...slideMetrics,
                            { label: 'New Metric', value: '100%', numericValue: 100, suffix: '%' },
                          ],
                          true
                        );
                        showToast('Added hero metric');
                      };

                      const removeMetric = (mIdx: number) => {
                        applyFieldChange(
                          'metrics',
                          slideMetrics.filter((_, i) => i !== mIdx),
                          true
                        );
                        showToast('Removed hero metric');
                      };

                      return (
                        <>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Category Name (Mobile Hero Title &amp; Badge)
                            </label>
                            <input
                              type="text"
                              value={slideData.discipline || ''}
                              onChange={(e) => applyFieldChange('discipline', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Desktop Eyebrow Label
                            </label>
                            <input
                              type="text"
                              value={slideData.disciplineLabel || slideData.discipline}
                              onChange={(e) => applyFieldChange('disciplineLabel', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">Primary Heading</label>
                            <textarea
                              rows={2}
                              value={slideData.title}
                              onChange={(e) => applyFieldChange('title', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white focus:outline-none focus:border-zinc-400"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Desktop Supporting Description
                            </label>
                            <textarea
                              rows={3}
                              value={slideData.description}
                              onChange={(e) => applyFieldChange('description', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white focus:outline-none focus:border-zinc-400"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Mobile Hero Overlay Description
                            </label>
                            <textarea
                              rows={2}
                              value={slideData.mobileDescription || ''}
                              placeholder="Short cinematic overlay text shown on mobile..."
                              onChange={(e) =>
                                applyFieldChange('mobileDescription', e.target.value)
                              }
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white focus:outline-none focus:border-zinc-400"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Animated Typewriter Supporting Phrase
                            </label>
                            <input
                              type="text"
                              value={slideData.supportingPhrase || ''}
                              onChange={(e) =>
                                applyFieldChange('supportingPhrase', e.target.value)
                              }
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white focus:outline-none focus:border-zinc-400"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1.5">
                              Hero Image URL / Upload
                            </label>
                            <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#0a0a0d] border border-white/10 mb-2">
                              <OptimizedThumbnail
                                src={slideData.imageSrc || '/images/portrait-front.png'}
                                alt={slideData.discipline}
                                maxWidth={480}
                                fallbackSrc="/images/portrait-front.png"
                                objectFit="contain"
                                className="w-full h-full bg-[#09090c]"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={slideData.imageSrc}
                                onChange={(e) => applyFieldChange('imageSrc', e.target.value)}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white focus:outline-none focus:border-zinc-400 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => triggerUploadFor('imageSrc')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] shrink-0"
                                title="Upload replacement image"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openMediaPickerFor('imageSrc')}
                                className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10px] shrink-0"
                                title="Pick from Media Library"
                              >
                                Lib
                              </button>
                            </div>
                          </div>

                          {/* Hero Slide Metrics Editor */}
                          <div className="pt-3 border-t border-white/[0.08] space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-zinc-300 font-semibold">
                                Slide Metrics ({slideMetrics.length})
                              </label>
                              <button
                                type="button"
                                onClick={addMetric}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[10px]"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            </div>
                            {slideMetrics.map((m, mIdx) => (
                              <div
                                key={mIdx}
                                className="p-2 rounded-lg bg-black/50 border border-white/10 flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  placeholder="Label"
                                  value={m.label}
                                  onChange={(e) => updateMetric(mIdx, { label: e.target.value })}
                                  className="flex-1 min-w-0 px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                />
                                <input
                                  type="text"
                                  placeholder="45+"
                                  value={m.value}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const num = parseFloat(raw.replace(/[^0-9.]/g, ''));
                                    const suf = raw.replace(/^[0-9.,\s]+/, '');
                                    updateMetric(mIdx, {
                                      value: raw,
                                      numericValue: Number.isNaN(num) ? undefined : num,
                                      suffix: suf,
                                    });
                                  }}
                                  className="w-20 px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeMetric(mIdx)}
                                  className="p-1 text-zinc-500 hover:text-red-400 shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}

                  {/* 2. Hero General Settings */}
                  {currentSelectedEntity.type === 'hero-general' && (
                    <div className="space-y-4">
                      <div>
                        <label className="text-zinc-400 block mb-1">
                          Slide Rotation Duration (ms)
                        </label>
                        <input
                          type="number"
                          step={500}
                          min={3000}
                          max={12000}
                          value={(currentSelectedEntity.data as any).intervalMs}
                          onChange={(e) => applyFieldChange('intervalMs', e.target.value)}
                          className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                        />
                        <p className="text-[10px] text-zinc-500 mt-1">
                          Default 5500ms (5.5 seconds per discipline slide).
                        </p>
                      </div>
                      <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-zinc-400 block">
                          Jump to Slide Editor
                        </span>
                        {database.heroConfig.slides.map((s, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => selectComponent(`hero-slide-${idx}`)}
                            className="w-full px-3 py-2 rounded-lg bg-black/50 hover:bg-white/[0.06] border border-white/10 text-left text-zinc-200 flex items-center justify-between"
                          >
                            <span>
                              Slide {idx + 1}: {s.discipline}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 3. Brand Project Card Properties (Logo Branding / Social Media / Flyers) */}
                  {currentSelectedEntity.type === 'brand-project' &&
                    (() => {
                      const brandData = currentSelectedEntity.data as BrandProject;
                      const brandColors = brandData.colors || [];
                      const brandGallery = brandData.galleryImages || [];

                      const handleAddBrandColor = () => {
                        const trimmed = newBrandColor.trim();
                        if (!trimmed) return;
                        const hex = trimmed.startsWith('#')
                          ? trimmed.toUpperCase()
                          : `#${trimmed.toUpperCase()}`;
                        applyFieldChange('colors', [...brandColors, hex], true);
                        setNewBrandColor('#FFFFFF');
                        showToast(`Added color ${hex}`);
                      };

                      const handleUpdateBrandColor = (idx: number, val: string) => {
                        const next = [...brandColors];
                        next[idx] = val.toUpperCase();
                        applyFieldChange('colors', next);
                      };

                      const handleRemoveBrandColor = (idx: number) => {
                        const next = brandColors.filter((_, i) => i !== idx);
                        applyFieldChange('colors', next, true);
                        showToast('Removed color');
                      };

                      const handleRemoveGalleryImage = (idx: number) => {
                        const next = brandGallery.filter((_, i) => i !== idx);
                        applyFieldChange('galleryImages', next, true);
                        showToast('Removed gallery asset');
                      };

                      const handleMoveGalleryImage = (idx: number, dir: -1 | 1) => {
                        const target = idx + dir;
                        if (target < 0 || target >= brandGallery.length) return;
                        const next = [...brandGallery];
                        const [moved] = next.splice(idx, 1);
                        next.splice(target, 0, moved);
                        applyFieldChange('galleryImages', next, true);
                      };

                      const handleAddGalleryByUrl = () => {
                        const url = newGalleryUrl.trim();
                        if (!url) return;
                        applyFieldChange('galleryImages', [...brandGallery, url], true);
                        setNewGalleryUrl('');
                        showToast('Added image URL to brand grid');
                      };

                      return (
                        <>
                          {/* Visual Cover Image Preview + Upload + Library Picker */}
                          <div>
                            <label className="text-zinc-400 block mb-1.5">
                              Card Cover Image
                            </label>
                            <div className="relative aspect-[16/11] w-full rounded-xl overflow-hidden bg-[#0a0a0d] border border-white/10 mb-2">
                              <OptimizedThumbnail
                                src={
                                  brandData.coverImage ||
                                  brandData.image ||
                                  '/images/brand-showcase-1.jpg'
                                }
                                alt={brandData.title}
                                maxWidth={480}
                                autoTrim={brandData.category !== 'Logo Branding'}
                                smartFit={brandData.category !== 'Logo Branding'}
                                containerAspectRatio={16 / 11}
                                className="w-full h-full bg-[#0a0a0d]"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={brandData.coverImage || brandData.image || ''}
                                onChange={(e) => applyFieldChange('coverImage', e.target.value)}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => triggerUploadFor('coverImage')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] shrink-0"
                                title="Upload replacement cover image"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openMediaPickerFor('coverImage')}
                                className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10px] shrink-0"
                                title="Choose from Media Library"
                              >
                                Lib
                              </button>
                            </div>
                          </div>

                          {/* Category & Custom Badge Pill */}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-zinc-400 block mb-1">Card Section Tab</label>
                              <select
                                value={brandData.category}
                                onChange={(e) => applyFieldChange('category', e.target.value, true)}
                                className="w-full px-2 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              >
                                <option value="Logo Branding">Logo Branding</option>
                                <option value="Social Media Design">Social Media Design</option>
                                <option value="Flyers">Flyers</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">
                                Card Badge Pill <span className="text-zinc-600">(Opt)</span>
                              </label>
                              <input
                                type="text"
                                placeholder={getBrandCategoryHeading(brandData.category)}
                                value={brandData.badgeLabel || ''}
                                onChange={(e) => applyFieldChange('badgeLabel', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">Card Title</label>
                            <input
                              type="text"
                              value={brandData.title}
                              onChange={(e) => applyFieldChange('title', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-zinc-400 block mb-1">Client Name</label>
                              <input
                                type="text"
                                value={brandData.client}
                                onChange={(e) => applyFieldChange('client', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">Year</label>
                              <input
                                type="text"
                                value={brandData.year || ''}
                                onChange={(e) => applyFieldChange('year', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Homepage Card Caption
                            </label>
                            <textarea
                              rows={2}
                              value={brandData.shortCaption || ''}
                              onChange={(e) => applyFieldChange('shortCaption', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-zinc-400 block mb-1">Highlight / Metrics</label>
                              <input
                                type="text"
                                value={brandData.metrics || ''}
                                onChange={(e) => applyFieldChange('metrics', e.target.value)}
                                placeholder="e.g. Global Rebrand"
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">URL Slug</label>
                              <input
                                type="text"
                                value={brandData.slug || ''}
                                onChange={(e) => applyFieldChange('slug', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                          </div>

                          {/* Detail Page Case Study Fields */}
                          <div className="pt-3 border-t border-white/[0.08] space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-semibold">
                                Brand Detail Page Content
                              </span>
                              <Link
                                to={`/portfolio/brand-design/${brandData.slug || brandData.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:text-emerald-300"
                              >
                                <span>Open Live Page</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">
                                Full Editorial Description
                              </label>
                              <textarea
                                rows={3}
                                value={brandData.description}
                                onChange={(e) => applyFieldChange('description', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">
                                Strategic Positioning
                              </label>
                              <textarea
                                rows={2}
                                value={brandData.strategy || ''}
                                onChange={(e) => applyFieldChange('strategy', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">
                                Campaign Architecture
                              </label>
                              <textarea
                                rows={2}
                                value={brandData.campaignExplanation || ''}
                                onChange={(e) =>
                                  applyFieldChange('campaignExplanation', e.target.value)
                                }
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">
                                Design Objectives (one per line)
                              </label>
                              <textarea
                                rows={3}
                                value={(brandData.designObjectives || []).join('\n')}
                                onChange={(e) =>
                                  applyFieldChange(
                                    'designObjectives',
                                    e.target.value
                                      .split('\n')
                                      .map((s) => s.trim())
                                      .filter(Boolean)
                                  )
                                }
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                          </div>

                          {/* CMS Color Architecture Editor */}
                          <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                            <label className="text-zinc-300 font-semibold flex items-center gap-1.5">
                              <Palette className="w-3.5 h-3.5 text-zinc-400" />
                              <span>Color Architecture ({brandColors.length})</span>
                            </label>

                            <div className="space-y-1.5">
                              {brandColors.map((hex, cIdx) => (
                                <div
                                  key={cIdx}
                                  className="flex items-center gap-1.5 p-1.5 rounded-lg bg-black/50 border border-white/10"
                                >
                                  <input
                                    type="color"
                                    value={normalizePickerHex(hex)}
                                    onChange={(e) => handleUpdateBrandColor(cIdx, e.target.value)}
                                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                                    title="Pick swatch color"
                                  />
                                  <input
                                    type="text"
                                    value={hex}
                                    onChange={(e) => handleUpdateBrandColor(cIdx, e.target.value)}
                                    className="flex-1 min-w-0 px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveBrandColor(cIdx)}
                                    className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-red-950/40 transition-colors shrink-0"
                                    title="Remove color"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="color"
                                value={normalizePickerHex(newBrandColor)}
                                onChange={(e) => setNewBrandColor(e.target.value.toUpperCase())}
                                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                                title="Choose new color"
                              />
                              <input
                                type="text"
                                value={newBrandColor}
                                onChange={(e) => setNewBrandColor(e.target.value)}
                                placeholder="#FFFFFF"
                                className="flex-1 min-w-0 px-2 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={handleAddBrandColor}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] shrink-0"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            </div>
                          </div>

                          {/* Brand Gallery Assets (3-Column Grid) Editor */}
                          <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-zinc-300 font-semibold flex items-center gap-1.5">
                                <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />
                                <span>Brand Grid Assets ({brandGallery.length})</span>
                              </label>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => triggerUploadFor('brandGallery:add')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[10px]"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Upload</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openMediaPickerFor('brandGallery:add')}
                                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[10px]"
                                >
                                  Lib
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {brandGallery.map((imgUrl, gIdx) => (
                                <div
                                  key={gIdx}
                                  className="rounded-lg overflow-hidden bg-black border border-white/10"
                                >
                                  <div className="relative aspect-[4/3] bg-zinc-950">
                                    <OptimizedThumbnail
                                      src={imgUrl}
                                      alt={`Asset ${gIdx + 1}`}
                                      maxWidth={280}
                                      autoTrim={brandData.category !== 'Logo Branding'}
                                      smartFit={brandData.category !== 'Logo Branding'}
                                      containerAspectRatio={4 / 3}
                                      className="w-full h-full bg-zinc-950"
                                    />
                                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] text-zinc-300">
                                      0{gIdx + 1}
                                    </span>
                                  </div>
                                  <div className="p-1 bg-[#0e0e12] flex items-center justify-between gap-0.5">
                                    <div className="flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => handleMoveGalleryImage(gIdx, -1)}
                                        disabled={gIdx === 0}
                                        className="p-1 text-zinc-500 hover:text-white disabled:opacity-25"
                                        title="Move left"
                                      >
                                        <ChevronLeft className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleMoveGalleryImage(gIdx, 1)}
                                        disabled={gIdx === brandGallery.length - 1}
                                        className="p-1 text-zinc-500 hover:text-white disabled:opacity-25"
                                        title="Move right"
                                      >
                                        <ChevronRight className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <div className="flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          triggerUploadFor(`brandGallery:replace:${gIdx}`)
                                        }
                                        className="p-1 text-zinc-400 hover:text-white"
                                        title="Replace image"
                                      >
                                        <Upload className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveGalleryImage(gIdx)}
                                        className="p-1 text-zinc-500 hover:text-red-400"
                                        title="Remove image"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={newGalleryUrl}
                                onChange={(e) => setNewGalleryUrl(e.target.value)}
                                placeholder="Paste image URL to add..."
                                className="flex-1 min-w-0 px-2.5 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                              />
                              <button
                                type="button"
                                onClick={handleAddGalleryByUrl}
                                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[10px] shrink-0"
                              >
                                Add URL
                              </button>
                            </div>
                          </div>

                          {/* Duplicate & Delete Brand Card */}
                          <div className="pt-2 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleDuplicateBrandProject(brandData)}
                              className="py-2 rounded-lg text-xs font-semibold bg-white/[0.06] hover:bg-white/15 text-zinc-200 border border-white/10 inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Duplicate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBrandProject(brandData.id)}
                              className="py-2 rounded-lg text-xs font-semibold bg-red-950/50 hover:bg-red-900/70 text-red-300 border border-red-800/50 inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </>
                      );
                    })()}

                  {/* 4. Video Editing Section & 4-Column Grid Projects */}
                  {currentSelectedEntity.type === 'video-project' &&
                    (() => {
                      const videoSec = currentSelectedEntity.data as VideoProject;
                      const recentVideos = videoSec.recentVideos || [];

                      const handleAddRecentVideo = () => {
                        const isReel =
                          videoSec.title.toLowerCase().includes('short') ||
                          videoSec.title.toLowerCase().includes('reel') ||
                          videoSec.aspectRatio?.includes('9:16');
                        const newClip: VideoGridItem = {
                          id: `clip-${Date.now()}`,
                          title: `New Video Project 0${recentVideos.length + 1}`,
                          client: videoSec.client || 'ODS Production',
                          duration: '01:00',
                          thumbnail: videoSec.coverImage || '/images/video-showcase-1.jpg',
                          videoUrl: '',
                          aspectRatio: isReel ? '9:16' : '16:9',
                          date: String(new Date().getFullYear()),
                        };
                        applyFieldChange('recentVideos', [...recentVideos, newClip], true);
                        setFocusedVideoClipIndex(recentVideos.length);
                        showToast('Added video to 4-column grid');
                      };

                      const handleUpdateRecentVideo = (
                        idx: number,
                        field: keyof VideoGridItem,
                        val: string
                      ) => {
                        const next = recentVideos.map((item, i) =>
                          i === idx ? { ...item, [field]: val } : item
                        );
                        applyFieldChange('recentVideos', next);
                      };

                      const handleRemoveRecentVideo = (idx: number) => {
                        const next = recentVideos.filter((_, i) => i !== idx);
                        applyFieldChange('recentVideos', next, true);
                        setFocusedVideoClipIndex(null);
                        showToast('Removed video from grid');
                      };

                      const handleMoveRecentVideo = (idx: number, dir: -1 | 1) => {
                        const target = idx + dir;
                        if (target < 0 || target >= recentVideos.length) return;
                        const next = [...recentVideos];
                        const [moved] = next.splice(idx, 1);
                        next.splice(target, 0, moved);
                        applyFieldChange('recentVideos', next, true);
                      };

                      return (
                        <>
                          {/* Section Cover Preview + Upload */}
                          <div>
                            <label className="text-zinc-400 block mb-1.5">
                              Section Cover Image
                            </label>
                            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-white/10 mb-2">
                              <OptimizedThumbnail
                                src={
                                  videoSec.coverImage ||
                                  videoSec.image ||
                                  '/images/video-showcase-1.jpg'
                                }
                                alt={videoSec.title}
                                maxWidth={480}
                                fallbackSrc="/images/video-showcase-1.jpg"
                                className="w-full h-full"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={videoSec.coverImage || videoSec.image || ''}
                                onChange={(e) => applyFieldChange('coverImage', e.target.value)}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => triggerUploadFor('coverImage')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] shrink-0"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openMediaPickerFor('coverImage')}
                                className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10px] shrink-0"
                              >
                                Lib
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">Video Section Title</label>
                            <input
                              type="text"
                              value={videoSec.title}
                              onChange={(e) => applyFieldChange('title', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Section Short Caption
                            </label>
                            <textarea
                              rows={2}
                              value={videoSec.shortCaption || ''}
                              onChange={(e) => applyFieldChange('shortCaption', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-zinc-400 block mb-1">Default Client</label>
                              <input
                                type="text"
                                value={videoSec.client || ''}
                                onChange={(e) => applyFieldChange('client', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">Format</label>
                              <input
                                type="text"
                                value={videoSec.format || ''}
                                onChange={(e) => applyFieldChange('format', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                          </div>

                          {/* 4-Column Clickable Video Grid Items Manager */}
                          <div className="pt-3 border-t border-white/[0.08] space-y-3">
                            <div className="flex items-center justify-between">
                              <label className="text-zinc-300 font-semibold flex items-center gap-1.5">
                                <Film className="w-3.5 h-3.5 text-zinc-400" />
                                <span>4-Grid Video Cards ({recentVideos.length})</span>
                              </label>
                              <button
                                type="button"
                                onClick={handleAddRecentVideo}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[10px]"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Video</span>
                              </button>
                            </div>

                            <div className="space-y-3">
                              {recentVideos.map((clip, clipIdx) => (
                                <div
                                  key={clip.id || clipIdx}
                                  className={`p-2.5 rounded-xl bg-black/50 border space-y-2 ${
                                    focusedVideoClipIndex === clipIdx
                                      ? 'border-emerald-400 ring-1 ring-emerald-400/60'
                                      : 'border-white/10'
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-zinc-300 uppercase font-semibold">
                                      Video Card 0{clipIdx + 1}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleMoveRecentVideo(clipIdx, -1)}
                                        disabled={clipIdx === 0}
                                        className="p-1 rounded text-zinc-500 hover:text-white disabled:opacity-30"
                                        title="Move up"
                                      >
                                        <ChevronUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleMoveRecentVideo(clipIdx, 1)}
                                        disabled={clipIdx === recentVideos.length - 1}
                                        className="p-1 rounded text-zinc-500 hover:text-white disabled:opacity-30"
                                        title="Move down"
                                      >
                                        <ChevronDown className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveRecentVideo(clipIdx)}
                                        className="p-1 rounded text-zinc-500 hover:text-red-400"
                                        title="Delete video"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Mini Clip Thumbnail Preview */}
                                  <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-zinc-950 border border-white/10">
                                    <OptimizedThumbnail
                                      src={
                                        clip.thumbnail ||
                                        videoSec.coverImage ||
                                        '/images/video-showcase-1.jpg'
                                      }
                                      alt={clip.title}
                                      maxWidth={360}
                                      fallbackSrc="/images/video-showcase-1.jpg"
                                      className="w-full h-full"
                                    />
                                  </div>

                                  <input
                                    type="text"
                                    placeholder="Video Title"
                                    value={clip.title}
                                    onChange={(e) =>
                                      handleUpdateRecentVideo(clipIdx, 'title', e.target.value)
                                    }
                                    className="w-full px-2.5 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                  />

                                  <div className="grid grid-cols-2 gap-1.5">
                                    <input
                                      type="text"
                                      placeholder="Client"
                                      value={clip.client || ''}
                                      onChange={(e) =>
                                        handleUpdateRecentVideo(clipIdx, 'client', e.target.value)
                                      }
                                      className="px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                    />
                                    <input
                                      type="text"
                                      placeholder="Year / Date"
                                      value={clip.date || ''}
                                      onChange={(e) =>
                                        handleUpdateRecentVideo(clipIdx, 'date', e.target.value)
                                      }
                                      className="px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                    />
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <input
                                      type="text"
                                      placeholder="01:30"
                                      value={clip.duration || ''}
                                      onChange={(e) =>
                                        handleUpdateRecentVideo(
                                          clipIdx,
                                          'duration',
                                          e.target.value
                                        )
                                      }
                                      className="px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                    />
                                    <select
                                      value={clip.aspectRatio || '16:9'}
                                      onChange={(e) =>
                                        handleUpdateRecentVideo(
                                          clipIdx,
                                          'aspectRatio',
                                          e.target.value
                                        )
                                      }
                                      className="px-1.5 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                    >
                                      <option value="16:9">16:9</option>
                                      <option value="9:16">9:16</option>
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[10px] text-zinc-500 block mb-0.5">
                                      Thumbnail Image
                                    </label>
                                    <div className="flex gap-1">
                                      <input
                                        type="text"
                                        placeholder="Image URL"
                                        value={clip.thumbnail || ''}
                                        onChange={(e) =>
                                          handleUpdateRecentVideo(
                                            clipIdx,
                                            'thumbnail',
                                            e.target.value
                                          )
                                        }
                                        className="flex-1 min-w-0 px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          triggerUploadFor(`videoItem:thumbnail:${clipIdx}`)
                                        }
                                        className="p-1 rounded bg-zinc-100 hover:bg-white text-zinc-950 shrink-0"
                                        title="Upload thumbnail"
                                      >
                                        <Upload className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openMediaPickerFor(`videoItem:thumbnail:${clipIdx}`)
                                        }
                                        className="px-1.5 py-1 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[9px] shrink-0"
                                      >
                                        Lib
                                      </button>
                                    </div>
                                  </div>

                                  <div>
                                    <label className="text-[10px] text-zinc-500 block mb-0.5">
                                      Video File / URL (MP4, YouTube, Vimeo, Drive)
                                    </label>
                                    <div className="flex gap-1">
                                      <input
                                        type="text"
                                        placeholder="Paste URL or upload MP4"
                                        value={clip.videoUrl || ''}
                                        onChange={(e) =>
                                          handleUpdateRecentVideo(
                                            clipIdx,
                                            'videoUrl',
                                            e.target.value
                                          )
                                        }
                                        className="flex-1 min-w-0 px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[10px]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          triggerUploadFor(`videoItem:videoUrl:${clipIdx}`)
                                        }
                                        className="p-1 rounded bg-white/10 hover:bg-white/20 text-white shrink-0"
                                        title="Upload video file (MP4/WebM/MOV)"
                                      >
                                        <Upload className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteVideoProject(videoSec.id)}
                              className="w-full py-2 rounded-lg text-xs font-semibold bg-red-950/50 hover:bg-red-900/70 text-red-300 border border-red-800/50 inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Video Section</span>
                            </button>
                          </div>
                        </>
                      );
                    })()}

                  {/* 5. Trading Category Properties */}
                  {currentSelectedEntity.type === 'trading-category' &&
                    (() => {
                      const catData = currentSelectedEntity.data as TradingCategory;
                      return (
                        <>
                          <div>
                            <label className="text-zinc-400 block mb-1.5">
                              Category Chart / Cover Image
                            </label>
                            <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-black border border-white/10 mb-2">
                              <OptimizedThumbnail
                                src={
                                  catData.coverImage || '/images/tech-analysis-showcase-1.jpg'
                                }
                                alt={catData.name}
                                maxWidth={480}
                                fallbackSrc="/images/tech-analysis-showcase-1.jpg"
                                className="w-full h-full"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={catData.coverImage || ''}
                                onChange={(e) => applyFieldChange('coverImage', e.target.value)}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => triggerUploadFor('coverImage')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] shrink-0"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openMediaPickerFor('coverImage')}
                                className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10px] shrink-0"
                              >
                                Lib
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-zinc-400 block mb-1">Instrument Name</label>
                              <input
                                type="text"
                                value={catData.name}
                                onChange={(e) => applyFieldChange('name', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">Market</label>
                              <select
                                value={catData.market}
                                onChange={(e) => applyFieldChange('market', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              >
                                <option value="Forex">Forex</option>
                                <option value="Crypto">Crypto</option>
                                <option value="Indices">Indices</option>
                                <option value="Commodities">Commodities</option>
                              </select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-zinc-400 block mb-1">Focus Asset</label>
                              <input
                                type="text"
                                value={catData.focusAsset}
                                onChange={(e) => applyFieldChange('focusAsset', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-400 block mb-1">URL Slug</label>
                              <input
                                type="text"
                                value={catData.slug}
                                onChange={(e) => applyFieldChange('slug', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Weekly High &amp; Typical Spread
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={catData.weeklyHigh}
                                onChange={(e) => applyFieldChange('weeklyHigh', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                              <input
                                type="text"
                                value={catData.spread}
                                onChange={(e) => applyFieldChange('spread', e.target.value)}
                                className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">Strategy Framework</label>
                            <textarea
                              rows={2}
                              value={catData.strategy}
                              onChange={(e) => applyFieldChange('strategy', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Page Description / Liquidity Overview
                            </label>
                            <textarea
                              rows={3}
                              value={catData.description}
                              onChange={(e) => applyFieldChange('description', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>

                          <div className="pt-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleAddTradeRecord(catData.slug)}
                              className="flex-1 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Trade to {catData.name}</span>
                            </button>
                            <Link
                              to={`/portfolio/technical-analysis/${catData.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 hover:text-white border border-white/10"
                              title={`Preview ${catData.name} page`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteTradingCategory(catData.id)}
                            className="w-full py-2 rounded-lg text-xs font-semibold bg-red-950/50 hover:bg-red-900/70 text-red-300 border border-red-800/50 inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Instrument Page</span>
                          </button>
                        </>
                      );
                    })()}

                  {/* 6. Trade Card Properties (4-Column Trade Gallery CMS) */}
                  {currentSelectedEntity.type === 'trade-record' &&
                    (() => {
                      const tradeData = currentSelectedEntity.data as TradeRecord;
                      return (
                        <>
                          <div>
                            <label className="text-zinc-400 block mb-1.5">
                              Trade Chart Screenshot
                            </label>
                            <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#0a0a0d] border border-white/10 mb-2">
                              <OptimizedThumbnail
                                src={
                                  tradeData.chartImage || '/images/tech-analysis-showcase-1.jpg'
                                }
                                alt={tradeData.title || tradeData.ticker}
                                maxWidth={480}
                                fallbackSrc="/images/tech-analysis-showcase-1.jpg"
                                objectFit="contain"
                                className="w-full h-full bg-[#09090c]"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={tradeData.chartImage || ''}
                                onChange={(e) => applyFieldChange('chartImage', e.target.value)}
                                placeholder="Chart screenshot URL"
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => triggerUploadFor('chartImage')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] shrink-0"
                                title="Upload or replace trade screenshot"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openMediaPickerFor('chartImage')}
                                className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10px] shrink-0"
                              >
                                Lib
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Assigned Technical Analysis Page
                            </label>
                            <select
                              value={tradeData.categorySlug}
                              onChange={(e) =>
                                handleAssignTradeCategory(tradeData.id, e.target.value)
                              }
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            >
                              {database.tradingCategories.map((cat) => (
                                <option key={cat.id} value={cat.slug}>
                                  {cat.name} ({cat.market})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Trade Title <span className="text-zinc-600">(Optional)</span>
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Weekly High Liquidity Sweep"
                              value={tradeData.title || ''}
                              onChange={(e) => applyFieldChange('title', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">Trade Date</label>
                            <input
                              type="date"
                              value={
                                /^\d{4}-\d{2}-\d{2}$/.test(tradeData.date || '')
                                  ? tradeData.date
                                  : ''
                              }
                              onChange={(e) => applyFieldChange('date', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white [color-scheme:dark]"
                            />
                            {tradeData.date && !/^\d{4}-\d{2}-\d{2}$/.test(tradeData.date) && (
                              <input
                                type="text"
                                value={tradeData.date}
                                onChange={(e) => applyFieldChange('date', e.target.value)}
                                className="mt-1.5 w-full px-3 py-1 rounded bg-black/60 border border-white/10 text-zinc-300 text-[11px]"
                              />
                            )}
                          </div>

                          <div>
                            <label className="text-zinc-400 block mb-1">
                              Short Description / Trading Note{' '}
                              <span className="text-zinc-600">(Optional)</span>
                            </label>
                            <textarea
                              rows={3}
                              placeholder="Concise setup summary or execution note..."
                              value={tradeData.description || ''}
                              onChange={(e) => applyFieldChange('description', e.target.value)}
                              className="w-full px-3 py-1.5 rounded bg-black/60 border border-white/10 text-white"
                            />
                          </div>

                          <details className="rounded-lg bg-black/30 border border-white/[0.06] p-2.5">
                            <summary className="text-[11px] text-zinc-400 cursor-pointer select-none">
                              Optional Metadata (Timeframe, R:R, Levels)
                            </summary>
                            <div className="mt-3 space-y-2.5">
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  placeholder="Timeframe"
                                  value={tradeData.timeframe || ''}
                                  onChange={(e) => applyFieldChange('timeframe', e.target.value)}
                                  className="w-full px-2.5 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                />
                                <input
                                  type="text"
                                  placeholder="Risk : Reward"
                                  value={tradeData.riskReward || ''}
                                  onChange={(e) => applyFieldChange('riskReward', e.target.value)}
                                  className="w-full px-2.5 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                />
                              </div>
                              <input
                                type="text"
                                placeholder="Outcome (e.g. Target Hit +100 Pips)"
                                value={tradeData.outcome || ''}
                                onChange={(e) => applyFieldChange('outcome', e.target.value)}
                                className="w-full px-2.5 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                              />
                              <div className="grid grid-cols-3 gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Entry"
                                  value={tradeData.entryPrice || ''}
                                  onChange={(e) => applyFieldChange('entryPrice', e.target.value)}
                                  className="w-full px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                />
                                <input
                                  type="text"
                                  placeholder="Stop"
                                  value={tradeData.stopLoss || ''}
                                  onChange={(e) => applyFieldChange('stopLoss', e.target.value)}
                                  className="w-full px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                />
                                <input
                                  type="text"
                                  placeholder="Target"
                                  value={tradeData.takeProfit || ''}
                                  onChange={(e) => applyFieldChange('takeProfit', e.target.value)}
                                  className="w-full px-2 py-1 rounded bg-black/60 border border-white/10 text-white text-[11px]"
                                />
                              </div>
                            </div>
                          </details>

                          <div className="pt-2 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleTradeStatus(tradeData.id)}
                              className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                                tradeData.status === 'published'
                                  ? 'bg-amber-950/60 hover:bg-amber-900/70 text-amber-300 border-amber-700/50'
                                  : 'bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border-emerald-700/50'
                              }`}
                            >
                              {tradeData.status === 'published' ? 'Unpublish' : 'Publish Trade'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTradeRecord(tradeData.id)}
                              className="py-2 rounded-lg text-xs font-semibold bg-red-950/50 hover:bg-red-900/70 text-red-300 border border-red-800/50 inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </>
                      );
                    })()}

                  {/* Explicit Save Draft Button */}
                  <div className="pt-4 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await flushSave();
                        showToast(ok ? 'Changes saved to Supabase!' : 'Save failed — please retry');
                      }}
                      disabled={isSaving}
                      className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSaving ? 'Saving to Supabase...' : 'Save Draft to Supabase'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-20 text-center text-zinc-500 font-mono text-xs">
                  Click any section header or card in the live preview or left sidebar to edit it.
                </div>
              )}
            </div>
          ) : (
            /* Media Library Tab */
            <div className="space-y-4">
              {mediaPickTarget && (
                <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-600/40 text-[11px] font-mono text-emerald-300 flex items-center justify-between gap-2">
                  <span>Click any image below to apply it</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaPickTarget(null);
                      setActiveTab('properties');
                    }}
                    className="text-zinc-300 hover:text-white underline shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => triggerUploadFor(mediaPickTarget || 'mediaTab')}
                disabled={isUploadingMedia}
                className="w-full py-2.5 rounded-xl border border-dashed border-white/20 hover:border-white/40 text-xs font-mono text-zinc-200 hover:text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-50 bg-white/[0.02] hover:bg-white/[0.05]"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {isUploadingMedia ? 'Uploading to Supabase...' : 'Upload New Image / Video'}
                </span>
              </button>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                  <span>Supabase Cloud Assets ({mediaList.length})</span>
                  <button
                    type="button"
                    onClick={loadLiveMedia}
                    className="hover:text-zinc-300 flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {mediaList.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        if (mediaPickTarget) {
                          applyMediaUrlToTarget(item.url, mediaPickTarget);
                          setMediaPickTarget(null);
                          setActiveTab('properties');
                          showToast(`Applied ${item.name}`);
                          return;
                        }
                        if (!selectedComponentId) {
                          navigator.clipboard?.writeText(item.url);
                          showToast(`Copied URL for ${item.name}`);
                          return;
                        }
                        if (selectedComponentId === 'site-branding') {
                          updateSiteContentSection('branding', { logoImage: item.url });
                        } else if (selectedComponentId === 'site-about') {
                          updateSiteContentSection('about', { image: item.url });
                        } else if (selectedComponentId.startsWith('hero-slide-')) {
                          applyFieldChange('imageSrc', item.url, true);
                        } else if (selectedComponentId.startsWith('trade-rec-')) {
                          applyFieldChange('chartImage', item.url, true);
                        } else if (
                          selectedComponentId.startsWith('brand-') ||
                          selectedComponentId.startsWith('video-') ||
                          selectedComponentId.startsWith('trade-cat-')
                        ) {
                          applyFieldChange('coverImage', item.url, true);
                        } else {
                          navigator.clipboard?.writeText(item.url);
                          showToast(`Copied URL for ${item.name}`);
                          return;
                        }
                        setActiveTab('properties');
                        showToast(`Applied ${item.name}`);
                      }}
                      className="group relative flex flex-col rounded-lg overflow-hidden bg-zinc-900 border border-white/10 hover:border-emerald-400/60 cursor-pointer transition-all"
                    >
                      <div className="relative aspect-video w-full bg-black overflow-hidden">
                        <OptimizedThumbnail
                          src={item.url}
                          alt={item.name}
                          maxWidth={320}
                          className="w-full h-full group-hover:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] font-mono text-white p-1 text-center transition-opacity">
                          Click to Apply
                        </div>
                      </div>
                      <div className="p-1.5 bg-[#0e0e12]">
                        <p
                          className="text-[10px] font-mono text-zinc-300 truncate"
                          title={item.name}
                        >
                          {item.name}
                        </p>
                        {item.size ? (
                          <p className="text-[9px] font-mono text-zinc-500">
                            {(item.size / 1024).toFixed(1)} KB
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
