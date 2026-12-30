"use client";
/**
 * FEATURE: Word-by-word heading reveal
 * WHAT: Renders a heading whose words rise in with a small stagger, either on
 *       load (the hero) or when it scrolls into view (section headings).
 * ACCESSIBILITY: screen readers get the whole sentence once (a visually hidden
 *       copy); the split words are aria-hidden. Only plain text is split, so no
 *       link or inline markup is ever broken up.
 * NO JS / REDUCED MOTION: the words are visible by default. GSAP only hides
 *       them at the moment it starts animating, and skips that entirely under
 *       prefers-reduced-motion.
 */
import { Fragment, useLayoutEffect, useRef, type ElementType } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type Props = {
  text: string;
  as?: ElementType;
  className?: string;
  /** "load" plays once on mount; "scroll" plays when 85% down the viewport. */
  on?: "load" | "scroll";
  delay?: number;
};

export function SplitHeading({ text, as: Tag = "h2", className, on = "scroll", delay = 0 }: Props) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const words = el.querySelectorAll<HTMLElement>(".split-w > span");
    const ctx = gsap.context(() => {
      gsap.from(words, {
        yPercent: 110,
        opacity: 0,
        duration: 0.7,
        ease: "power3.out",
        stagger: 0.045,
        delay,
        ...(on === "scroll" ? { scrollTrigger: { trigger: el, start: "top 88%", once: true } } : {}),
      });
    }, el);
    return () => ctx.revert();
  }, [text, on, delay]);

  const words = text.split(" ");
  return (
    <Tag ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <Fragment key={i}>
            <span className="split-w">
              <span>{w}</span>
            </span>
            {i < words.length - 1 ? " " : null}
          </Fragment>
        ))}
      </span>
    </Tag>
  );
}
