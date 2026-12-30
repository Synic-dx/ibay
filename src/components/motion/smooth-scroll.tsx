"use client";
/**
 * FEATURE: Smooth scroll + scroll-linked motion
 * WHAT: Lenis is the only smooth-scroll engine. GSAP's ticker drives it, and
 *       every Lenis scroll updates ScrollTrigger, so reveal animations measure
 *       the same position the page shows.
 * WHEN IT STAYS OFF: prefers-reduced-motion, coarse pointers (phones already
 *       have native momentum, and Lenis would fight bottom sheets), and inside
 *       anything that scrolls on its own: sheets, the chat dock, Mayu, the map
 *       and horizontal rails (Lenis' `prevent` skips them).
 * CLEANUP: the ticker callback, Lenis and ScrollTrigger refresh hooks are all
 *       removed on unmount.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const OWN_SCROLL = "[data-lenis-prevent],[role=dialog],.sheet,.dock,.mayu,.maplibregl-map,.hrail,.carousel,.stories,.chiprow,.dsc-m,.dmenu,textarea";

export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    if (reduce.matches || coarse.matches) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      smoothWheel: true,
      // Anything that scrolls on its own keeps native scrolling.
      prevent: (node) => node instanceof Element && !!node.closest(OWN_SCROLL),
    });
    document.documentElement.classList.add("lenis-on");
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Stop while a modal is open, so the page behind it never drifts.
    const mo = new MutationObserver(() => {
      if (document.querySelector("[role=dialog][data-state=open]")) lenis.stop();
      else lenis.start();
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state"] });

    // Fonts and lazy images change the page height; re-measure triggers.
    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    window.addEventListener("load", refresh);

    const off = () => lenis.destroy();
    reduce.addEventListener("change", off);
    return () => {
      reduce.removeEventListener("change", off);
      window.removeEventListener("load", refresh);
      mo.disconnect();
      gsap.ticker.remove(tick);
      lenis.destroy();
      document.documentElement.classList.remove("lenis-on");
    };
  }, []);

  // New page: triggers belong to the old DOM, so measure again.
  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return null;
}
