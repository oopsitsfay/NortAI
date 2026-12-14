"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** True when the person asked the OS for less motion. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** Becomes true once the element has scrolled into view (and stays true). */
export function useInView<T extends Element>(rootMargin = "0px 0px -12% 0px") {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView, rootMargin]);
  return [ref, inView] as const;
}

/** Fades and lifts its children in when they scroll into view. `delay` is in ms. */
export function Reveal({
  children,
  delay = 0,
  className,
  as: Tag = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "header";
}) {
  const [ref, inView] = useInView<HTMLElement>();
  return (
    <Tag
      ref={ref as React.Ref<never>}
      className={cn("reveal", inView && "reveal-in", className)}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}

/** Types `text` out a few characters at a time once `start` is true. */
export function Typewriter({
  text,
  start = true,
  speed = 18,
  className,
  caret = true,
}: {
  text: string;
  start?: boolean;
  speed?: number;
  className?: string;
  caret?: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
  }, [text]);
  useEffect(() => {
    if (!start || reduced) return;
    if (n >= text.length) return;
    const id = window.setTimeout(() => setN((v) => Math.min(text.length, v + 2)), speed);
    return () => window.clearTimeout(id);
  }, [n, start, text, speed, reduced]);
  const shown = reduced ? text : text.slice(0, n);
  const typing = !reduced && start && n < text.length;
  return (
    <span className={className}>
      {/* Screen readers get the whole line at once. */}
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {shown}
        {caret && typing && <span className="type-caret" />}
      </span>
    </span>
  );
}

/** Counts up to `value` once visible. */
export function CountUp({ value, className, duration = 900 }: { value: number; className?: string; duration?: number }) {
  const [ref, inView] = useInView<HTMLSpanElement>();
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduced) {
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, duration, reduced]);
  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {shown}
    </span>
  );
}
