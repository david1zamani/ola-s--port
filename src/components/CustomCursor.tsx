import React, { useEffect, useRef, useState } from 'react';

export const CustomCursor: React.FC = () => {
  const [isHovered, setIsHovered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const isVisibleRef = useRef(false);
  const isHoveredRef = useRef(false);
  const posRef = useRef({ x: -100, y: -100 });
  const trailingRef = useRef({ x: -100, y: -100 });
  const ringElRef = useRef<HTMLDivElement | null>(null);
  const dotElRef = useRef<HTMLDivElement | null>(null);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const applyTransforms = () => {
      if (dotElRef.current) {
        dotElRef.current.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0) translate(-50%, -50%)`;
      }
      if (ringElRef.current) {
        ringElRef.current.style.transform = `translate3d(${trailingRef.current.x}px, ${trailingRef.current.y}px, 0) translate(-50%, -50%)`;
      }
    };

    const tick = () => {
      const dx = posRef.current.x - trailingRef.current.x;
      const dy = posRef.current.y - trailingRef.current.y;
      if (Math.abs(dx) < 0.15 && Math.abs(dy) < 0.15) {
        trailingRef.current.x = posRef.current.x;
        trailingRef.current.y = posRef.current.y;
        applyTransforms();
        rafIdRef.current = null;
        return;
      }
      trailingRef.current.x += dx * 0.22;
      trailingRef.current.y += dy * 0.22;
      applyTransforms();
      rafIdRef.current = requestAnimationFrame(tick);
    };

    const startAnim = () => {
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(tick);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      if (!isVisibleRef.current) {
        isVisibleRef.current = true;
        trailingRef.current.x = e.clientX;
        trailingRef.current.y = e.clientY;
        setIsVisible(true);
      }

      const target = e.target as HTMLElement | null;
      const nextHovered = Boolean(
        target &&
          (target.closest('button') || target.closest('a') || target.closest('[data-cursor-hover]'))
      );
      if (nextHovered !== isHoveredRef.current) {
        isHoveredRef.current = nextHovered;
        setIsHovered(nextHovered);
      }

      if (dotElRef.current) {
        dotElRef.current.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0) translate(-50%, -50%)`;
      }
      startAnim();
    };

    const handleMouseLeave = () => {
      isVisibleRef.current = false;
      setIsVisible(false);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {/* Subtle Grayscale Follower Ring */}
      <div
        ref={ringElRef}
        className="fixed left-0 top-0 rounded-full border border-white/20 bg-white/[0.03] transition-[width,height] duration-200 ease-out will-change-transform"
        style={{
          transform: `translate3d(${trailingRef.current.x}px, ${trailingRef.current.y}px, 0) translate(-50%, -50%)`,
          width: isHovered ? '44px' : '28px',
          height: isHovered ? '44px' : '28px',
        }}
      />
      {/* Center Precision Dot */}
      <div
        ref={dotElRef}
        className="fixed left-0 top-0 rounded-full bg-zinc-200 transition-[width,height] duration-100 ease-out will-change-transform"
        style={{
          transform: `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0) translate(-50%, -50%)`,
          width: isHovered ? '5px' : '3.5px',
          height: isHovered ? '5px' : '3.5px',
        }}
      />
    </div>
  );
};
