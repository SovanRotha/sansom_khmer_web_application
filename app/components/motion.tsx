"use client";

import { useEffect, useRef, useState } from "react";
import { PandaLoader } from "./panda-loader";

/** A grey shape that shimmers while what it stands for loads. */
export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton block rounded-md ${className}`} />;
}

/** Rows of placeholder lines, each with a round icon spot, for a list that is loading. */
export function SkeletonList({ rows = 4, label = "Loading", className = "p-5" }: { rows?: number; label?: string; className?: string }) {
  return (
    <div className={`space-y-5 ${className}`}>
      <PandaLoader size="sm" messages={[`${label}…`]} />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={`h-3.5 ${["w-2/5", "w-1/2", "w-1/3", "w-3/5"][i % 4]}`} />
            <Skeleton className={`h-3 ${["w-4/5", "w-3/5", "w-2/3", "w-1/2"][i % 4]}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that counts up to its value when it first shows, and glides to each new value. */
export function CountUp({ value, format, duration = 700 }: { value: number; format: (value: number) => string; duration?: number }) {
  const [shown, setShown] = useState(() => (reduceMotion() ? value : 0));
  const from = useRef(shown);

  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const progress = reduceMotion() ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = begin + (value - begin) * eased;
      from.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return <>{format(shown)}</>;
}
