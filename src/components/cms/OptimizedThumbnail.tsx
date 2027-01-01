import React, { useEffect, useRef, useState } from 'react';
import { Film } from 'lucide-react';
import { getThumbnailUrl, isVideoAssetUrl } from '../../utils/thumbnailCache';

interface OptimizedThumbnailProps {
  src?: string;
  alt: string;
  className?: string;
  maxWidth?: number;
  fallbackSrc?: string;
  objectFit?: 'cover' | 'contain';
}

export const OptimizedThumbnail: React.FC<OptimizedThumbnailProps> = React.memo(
  ({
    src,
    alt,
    className = '',
    maxWidth = 280,
    fallbackSrc = '/images/brand-showcase-1.jpg',
    objectFit = 'cover',
  }) => {
    const rawSrc = (src || fallbackSrc || '').trim();
    const isVideo = isVideoAssetUrl(rawSrc);
    const holderRef = useRef<HTMLDivElement | null>(null);
    const [isNearViewport, setIsNearViewport] = useState(false);
    const [resolvedSrc, setResolvedSrc] = useState<string>('');

    useEffect(() => {
      setResolvedSrc('');
    }, [rawSrc, maxWidth]);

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
      void getThumbnailUrl(rawSrc, maxWidth).then((url) => {
        if (!cancelled) {
          setResolvedSrc(url);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [isNearViewport, isVideo, rawSrc, maxWidth]);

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

    return (
      <div ref={holderRef} className={`relative overflow-hidden bg-zinc-900 ${className}`}>
        {resolvedSrc ? (
          <img
            src={resolvedSrc}
            alt={alt}
            decoding="async"
            className={`absolute inset-0 w-full h-full object-center ${
              objectFit === 'contain' ? 'object-contain' : 'object-cover'
            }`}
          />
        ) : (
          <div className="absolute inset-0 w-full h-full bg-zinc-900/90 animate-pulse" />
        )}
      </div>
    );
  }
);
