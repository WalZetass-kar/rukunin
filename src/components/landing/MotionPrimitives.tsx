import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type Lenis from 'lenis';

interface WordRevealTitleProps {
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  text: string;
  className?: string;
  immediate?: boolean;
}

/**
 * Splits a heading into words and smoothly reveals them in view without
 * pulling heavy GSAP/ScrollTrigger bundles into the initial mobile payload.
 */
export const WordRevealTitle: React.FC<WordRevealTitleProps> = ({
  as = 'h2',
  id,
  text,
  className = '',
  immediate = false,
}) => {
  const Tag = as;

  if (immediate) {
    return (
      <Tag id={id} className={className}>
        {text}
      </Tag>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <Tag id={id} className={className}>
        {text}
      </Tag>
    </motion.div>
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

const CARD_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Reusable Motion wrapper for smooth card entrance and tactile civic hover lift.
 */
export const MotionCard: React.FC<MotionCardProps> = ({
  children,
  className = '',
  delay = 0,
  hoverLift = true,
  immediate = false,
  as = 'div',
}) => {
  const Component = as === 'article' ? motion.article : motion.div;

  return (
    <Component
      initial={{ opacity: 0, y: 18 }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : {
            whileInView: { opacity: 1, y: 0 },
            viewport: { once: true, amount: 0.05 },
          })}
      transition={{ duration: 0.42, delay, ease: CARD_EASE }}
      whileHover={
        hoverLift
          ? {
              y: -3,
              transition: { duration: 0.18, ease: 'easeOut' },
            }
          : undefined
      }
      className={className}
    >
      {children}
    </Component>
  );
};

/**
 * Mounts Lenis smooth scrolling synchronized with GSAP ScrollTrigger on the landing page,
 * and cleans up cleanly when transitioning into the authenticated workspace.
 */
export function useLandingLenis(): React.MutableRefObject<Lenis | null> {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Preserve native hardware momentum scrolling on touch/mobile devices for optimal mobile performance
    if (window.matchMedia('(pointer: coarse)').matches) return;

    let cancelled = false;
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

    return () => {
      cancelled = true;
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
