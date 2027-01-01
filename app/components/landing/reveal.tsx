"use client";

import { useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type RefObject } from "react";

/**
 * Fades and lifts its content in the first time it scrolls into view.
 * The text is in the HTML from the start, so search engines and browsers without JavaScript still see it;
 * only browsers that run scripts hide it until then (see .reveal in globals.css).
 */
export function Reveal({
  children,
  as: Tag = "div",
  delay = 0,
  className = "",
  from = "up",
}: {
  children: ReactNode;
  as?: ElementType;
  /** Milliseconds to wait, so items in a row arrive one after another. */
  delay?: number;
  className?: string;
  from?: "up" | "left" | "right" | "zoom";
}) {
  const ref = useRef<HTMLElement>(null);
  const shown = useInView(ref);

  return (
    <Tag
      ref={ref}
      data-from={from}
      data-shown={shown || undefined}
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
      className={`reveal ${className}`}
    >
      {children}
    </Tag>
  );
}

/** True once the element has come into view. It stays true, so nothing hides again. */
export function useInView(ref: RefObject<Element | null>, margin = "0px 0px -10% 0px"): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return;
    if (typeof IntersectionObserver === "undefined") {
      // Very old browsers: show straight away.
      const timer = setTimeout(() => setInView(true));
      return () => clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, inView, margin]);

  return inView;
}
