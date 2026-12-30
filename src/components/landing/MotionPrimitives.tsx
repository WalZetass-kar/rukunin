import React, { useEffect, useRef, useState } from 'react';
import type Lenis from 'lenis';

interface WordRevealTitleProps {
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  text: string;
  className?: string;
  immediate?: boolean;
}

/**
 * Lightweight, zero-dependency heading reveal using IntersectionObserver + CSS transitions.
 */
export const WordRevealTitle: React.FC<WordRevealTitleProps> = ({
  as = 'h2',
  id,
  text,
  className = '',
  immediate = false,
}) => {
  const Tag = as;
  const ref = useRef<HTMLHeadingElement>(null);
  const [shown, setShown] = useState(immediate);

  useEffect(() => {
    if (immediate || shown) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setShown(true);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [immediate, shown]);

  return (
    <Tag
      ref={ref}
      id={id}
      className={`${className} ${
        immediate
          ? ''
          : `transition-all duration-400 ease-out ${shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2.5'}`
      }`}
    >
      {text}
    </Tag>
  );
};

interface MotionCardProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  hoverLift?: boolean;
  immediate?: boolean;
  as?: 'div' | 'article';
}

/**
 * Lightweight CSS-driven card reveal & hover lift without heavy JS animation runtimes.
 */
export const MotionCard: React.FC<MotionCardProps> = ({
  children,
  className = '',
  delay = 0,
  hoverLift = true,
  immediate = false,
  as = 'div',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(immediate);

  useEffect(() => {
    if (immediate || shown) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setShown(true);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [immediate, shown]);

  const Component = as;
  const hoverClass = hoverLift ? 'md:hover:-translate-y-0.5' : '';

  return (
    <Component
      ref={ref as React.RefObject<HTMLDivElement>}
      style={delay > 0 ? { transitionDelay: `${Math.min(delay, 0.35)}s` } : undefined}
      className={`transition-all duration-350 ease-out ${hoverClass} ${
        shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      } ${className}`}
    >
      {children}
    </Component>
  );
};

/**
 * Lazily mounts Lenis smooth scrolling on desktop pointer devices only,
 * keeping mobile touch scrolling 100% native and blocking-free.
 */
export function useLandingLenis(): React.MutableRefObject<Lenis | null> {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;

    let cancelled = false;
    let started = false;
    let rafId = 0;
    let lenisInstance: Lenis | null = null;
    const prevScrollBehavior = document.documentElement.style.scrollBehavior;

    const onNativeWindowScroll = () => {
      if (
        lenisInstance &&
        lenisInstance.isScrolling === 'smooth' &&
        Math.abs(window.scrollY - lenisInstance.animatedScroll) > 120
      ) {
        lenisInstance.reset();
      }
    };

    const startLenis = () => {
      if (cancelled || started) return;
      started = true;
      void import('lenis').then(({ default: LenisCtor }) => {
        if (cancelled) return;
        document.documentElement.style.scrollBehavior = 'auto';
        const lenis = new LenisCtor({
          duration: 1.0,
          easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
          smoothWheel: true,
        });
        lenisInstance = lenis;
        lenisRef.current = lenis;

        window.addEventListener('scroll', onNativeWindowScroll, { passive: true });
        const loop = (time: number) => {
          if (cancelled) return;
          lenis.raf(time);
          rafId = window.requestAnimationFrame(loop);
        };
        rafId = window.requestAnimationFrame(loop);
      });
    };

    // Defer loading & RAF loop until the user actually scrolls with a wheel on desktop
    window.addEventListener('wheel', startLenis, { once: true, passive: true });

    return () => {
      cancelled = true;
      window.removeEventListener('wheel', startLenis);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onNativeWindowScroll);
      if (lenisInstance) {
        lenisInstance.destroy();
        lenisInstance = null;
      }
      lenisRef.current = null;
      document.documentElement.style.scrollBehavior = prevScrollBehavior;
    };
  }, []);

  return lenisRef;
}
