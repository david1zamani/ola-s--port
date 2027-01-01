import React, { useEffect, useRef, useState } from 'react';
import { Film } from 'lucide-react';
import { getThumbnailInfo, isVideoAssetUrl } from '../../utils/thumbnailCache';

interface OptimizedThumbnailProps {
  src?: string;
  alt: string;
  className?: string;
  maxWidth?: number;
  fallbackSrc?: string;
  objectFit?: 'cover' | 'contain';
  autoTrim?: boolean;
  smartFit?: boolean;
  containerAspectRatio?: number;
  imgClassName?: string;
}

export const OptimizedThumbnail: React.FC<OptimizedThumbnailProps> = React.memo(
  ({
    src,
    alt,
    className = '',
    maxWidth = 280,
    fallbackSrc = '/images/brand-showcase-1.jpg',
    objectFit = 'cover',
    autoTrim = false,
    smartFit = false,
    containerAspectRatio = 16 / 11,
    imgClassName = '',
  }) => {
    const rawSrc = (src || fallbackSrc || '').trim();
    const isVideo = isVideoAssetUrl(rawSrc);
    const holderRef = useRef<HTMLDivElement | null>(null);
    const [isNearViewport, setIsNearViewport] = useState(false);
    const [resolvedSrc, setResolvedSrc] = useState<string>('');
    const [aspectRatio, setAspectRatio] = useState<number | null>(null);

    useEffect(() => {
      setResolvedSrc('');
      setAspectRatio(null);
    }, [rawSrc, maxWidth, autoTrim]);

    useEffect(() => {
      const el = holderRef.current;
      if (!el || isVideo) return;

      if (typeof IntersectionObserver === 'undefined') {
        setIsNearViewport(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setIsNearViewport(true);
            observer.disconnect();
          }
        },
        { rootMargin: '160px' }
      );
      observer.observe(el);
      return () => observer.disconnect();
    }, [isVideo, rawSrc]);

    useEffect(() => {
      if (!isNearViewport || isVideo || !rawSrc) return;
      let cancelled = false;
      void getThumbnailInfo(rawSrc, maxWidth, { autoTrim }).then((info) => {
        if (!cancelled) {
          setResolvedSrc(info.url);
          if (info.aspectRatio && Number.isFinite(info.aspectRatio) && info.aspectRatio > 0) {
            setAspectRatio(info.aspectRatio);
          }
        }
      });
      return () => {
        cancelled = true;
      };
    }, [isNearViewport, isVideo, rawSrc, maxWidth, autoTrim]);

    const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        setAspectRatio(img.naturalWidth / img.naturalHeight);
      }
    };

    if (isVideo) {
      return (
        <div
          ref={holderRef}
          className={`flex items-center justify-center bg-zinc-900 text-zinc-400 ${className}`}
        >
          <Film className="w-4 h-4" />
        </div>
      );
    }

    // When smartFit is enabled, fill edge-to-edge cleanly if the image ratio closely matches
    // the card box; otherwise show the full uncropped design over a soft blurred matching backdrop.
    const ratioMismatch =
      smartFit && aspectRatio !== null
        ? Math.max(aspectRatio / containerAspectRatio, containerAspectRatio / aspectRatio) > 1.24
        : false;

    const useSmartContain = smartFit && (ratioMismatch || aspectRatio === null);

    return (
      <div ref={holderRef} className={`relative overflow-hidden bg-zinc-900 ${className}`}>
        {resolvedSrc ? (
          useSmartContain ? (
            <>
              <img
                src={resolvedSrc}
                alt=""
                aria-hidden="true"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-xl opacity-55 pointer-events-none select-none"
              />
              <img
                src={resolvedSrc}
                alt={alt}
                decoding="async"
                onLoad={handleImgLoad}
                className={`absolute inset-0 w-full h-full object-contain object-center ${imgClassName}`}
              />
            </>
          ) : (
            <img
              src={resolvedSrc}
              alt={alt}
              decoding="async"
              onLoad={handleImgLoad}
              className={`absolute inset-0 w-full h-full object-center ${
                objectFit === 'contain' ? 'object-contain' : 'object-cover'
              } ${imgClassName}`}
            />
          )
        ) : (
          <div className="absolute inset-0 w-full h-full bg-zinc-900/90 animate-pulse" />
        )}
      </div>
    );
  }
);
