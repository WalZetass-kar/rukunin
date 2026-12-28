import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { motion } from 'motion/react';

gsap.registerPlugin(ScrollTrigger);

interface WordRevealTitleProps {
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  text: string;
  className?: string;
  immediate?: boolean;
}

/**
 * Splits a heading into words clipped inside inline wrappers and animates
 * each word upward using GSAP (+ ScrollTrigger for below-the-fold sections).
 */
export const WordRevealTitle: React.FC<WordRevealTitleProps> = ({
  as = 'h2',
  id,
  text,
  className = '',
  immediate = false,
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const words = text.trim().split(/\s+/);

  useEffect(() => {
    const el = headingRef.current;
    if (!el) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const ctx = gsap.context(() => {
      const tokens = el.querySelectorAll('.word-reveal-token');
      if (tokens.length === 0) return;

      const rect = el.getBoundingClientRect();
      const alreadyInView = immediate || rect.top < window.innerHeight * 0.99;

      gsap.from(tokens, {
        yPercent: 90,
        opacity: 0,
        duration: 0.56,
        stagger: immediate ? 0.045 : 0.035,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        ...(alreadyInView
          ? {}
          : {
              scrollTrigger: {
                trigger: el,
                start: 'top 98%',
                once: true,
              },
            }),
      });
    }, headingRef);

    return () => ctx.revert();
  }, [immediate, text]);

  const Tag = as;

  return (
    <Tag ref={headingRef} id={id} aria-label={text} className={className}>
      {words.map((word, index) => (
        <React.Fragment key={`${word}-${index}`}>
          <span
            aria-hidden="true"
            className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]"
          >
            <span className="word-reveal-token inline-block will-change-transform">
              {word}
            </span>
          </span>
          {index < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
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

    const prevScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';

    const lenis = new Lenis({
      duration: 1.0,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    const onLenisScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on('scroll', onLenisScroll);

    // Prevent Lenis wheel inertia from pulling back programmatic window.scrollTo jumps
    const onNativeWindowScroll = () => {
      if (lenis.isScrolling === 'smooth' && Math.abs(window.scrollY - lenis.animatedScroll) > 120) {
        lenis.reset();
      }
      ScrollTrigger.update();
    };
    window.addEventListener('scroll', onNativeWindowScroll, { passive: true });

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const refreshId = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(refreshId);
      window.removeEventListener('scroll', onNativeWindowScroll);
      gsap.ticker.remove(tick);
      lenis.off('scroll', onLenisScroll);
      lenis.destroy();
      lenisRef.current = null;
      document.documentElement.style.scrollBehavior = prevScrollBehavior;
    };
  }, []);

  return lenisRef;
}
