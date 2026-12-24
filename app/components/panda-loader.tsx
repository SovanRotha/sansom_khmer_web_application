"use client";

import { useEffect, useState } from "react";
import { Face } from "./panda";

const INK = "#1F2937";

/** Sansom's panda, dancing to music only it can hear, while something loads. */
export function DancingPanda({ className = "size-28" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 190" className={`panda panda-dance overflow-visible ${className}`}>
      <ellipse className="pd-shadow" cx="80" cy="182" rx="38" ry="5" fill="#0F172A" opacity="0.18" />
      {/* Music notes float up from its side. */}
      <g fill="#F97316" fontFamily="system-ui, sans-serif" fontWeight="700">
        <text className="pd-note" x="128" y="96" fontSize="20">♪</text>
        <text className="pd-note pd-note-2" x="18" y="92" fontSize="18">♫</text>
        <text className="pd-note pd-note-3" x="136" y="128" fontSize="15">♪</text>
      </g>
      <g className="pd-bounce">
        <g className="pd-leg">
          <ellipse cx="62" cy="168" rx="13" ry="10" fill={INK} />
        </g>
        <g className="pd-leg pd-leg-2">
          <ellipse cx="98" cy="168" rx="13" ry="10" fill={INK} />
        </g>
        <g className="pd-hips">
          <ellipse cx="80" cy="136" rx="33" ry="31" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="2" />
          <ellipse cx="80" cy="142" rx="18" ry="16" fill="#FFF7ED" />
          <g className="pd-arm">
            <ellipse cx="48" cy="130" rx="10" ry="19" fill={INK} transform="rotate(20 48 130)" />
          </g>
          <g className="pd-arm pd-arm-2">
            <ellipse cx="112" cy="130" rx="10" ry="19" fill={INK} transform="rotate(-20 112 130)" />
          </g>
          <g className="pd-head">
            <Face cx={80} cy={76} />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** Steps through the messages every few seconds and stays on the last one. */
function useRotating(messages: string[]): string {
  const [index, setIndex] = useState(0);
  const count = messages.length;

  useEffect(() => {
    if (count < 2) return;
    const timer = window.setInterval(() => setIndex((current) => current + 1), 2800);
    return () => window.clearInterval(timer);
  }, [count]);

  return messages[Math.min(index, count - 1)] ?? "";
}

/**
 * The dancing panda with a line of text under it. Long waits pass several
 * `messages`, shown one after another, so it is clear things are still moving.
 */
export function PandaLoader({
  messages,
  size = "md",
  className = "",
}: {
  messages: string[];
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const message = useRotating(messages);
  const pandaSize = { sm: "size-16", md: "size-28", lg: "size-40" }[size];
  const textSize = size === "sm" ? "text-xs" : "text-sm";

  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-2 text-center ${className}`}>
      <DancingPanda className={pandaSize} />
      <p key={message} className={`panda-loader-text max-w-xs font-medium text-slate-600 ${textSize}`}>
        {message}
      </p>
    </div>
  );
}

/** A chat bubble that says what the AI is doing, for beside the dancing panda. */
export function PandaThinking({ messages }: { messages: string[] }) {
  const message = useRotating(messages);
  return (
    <p role="status" aria-live="polite" className="rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
      <span key={message} className="panda-loader-text inline-block">{message}</span>
    </p>
  );
}
