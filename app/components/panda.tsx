import { useId, type ReactNode } from "react";

const INK = "#1F2937";

/** The parts of the panda's face, drawn around the centre of its head. */
export function Face({ cx, cy, happy = false }: { cx: number; cy: number; happy?: boolean }) {
  return (
    <>
      {/* The sprout from the Sansom logo. */}
      <path d={`M${cx} ${cy - 37}v-9`} stroke="#EA580C" strokeWidth="3" strokeLinecap="round" />
      <path d={`M${cx} ${cy - 44}c-9 1-14-4-15-12 9-1 14 4 15 12Z`} fill="#F97316" />
      <path d={`M${cx} ${cy - 46}c1-8 6-13 15-13 0 9-6 14-15 13Z`} fill="#FB923C" />
      {/* Ears, then the head. */}
      <circle cx={cx - 32} cy={cy - 30} r="15" fill={INK} />
      <circle cx={cx + 32} cy={cy - 30} r="15" fill={INK} />
      <circle cx={cx - 32} cy={cy - 30} r="7" fill="#374151" />
      <circle cx={cx + 32} cy={cy - 30} r="7" fill="#374151" />
      <ellipse cx={cx} cy={cy} rx="44" ry="39" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="2" />
      {/* Eye patches lean outwards, like a real panda's. */}
      <ellipse cx={cx - 18} cy={cy - 2} rx="10.5" ry="14" fill={INK} transform={`rotate(38 ${cx - 18} ${cy - 2})`} />
      <ellipse cx={cx + 18} cy={cy - 2} rx="10.5" ry="14" fill={INK} transform={`rotate(-38 ${cx + 18} ${cy - 2})`} />
      {happy ? (
        // Smiling eyes, closed in two little arcs.
        <path
          d={`M${cx - 20} ${cy - 2}q4-5 8 0M${cx + 12} ${cy - 2}q4-5 8 0`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      ) : (
      <g className="panda-eyes">
        {[-16, 16].map((dx) => (
          <g key={dx}>
            <circle cx={cx + dx} cy={cy - 4} r="4.4" fill="#FFFFFF" />
            <circle cx={cx + dx + 0.6} cy={cy - 3.4} r="2.5" fill="#111827" />
            <circle cx={cx + dx + 1.5} cy={cy - 4.6} r="0.9" fill="#FFFFFF" />
          </g>
        ))}
      </g>
      )}
      <circle cx={cx - 29} cy={cy + 13} r="5.5" fill="#FDA4AF" opacity="0.55" />
      <circle cx={cx + 29} cy={cy + 13} r="5.5" fill="#FDA4AF" opacity="0.55" />
      <path d={`M${cx - 6} ${cy + 10}q6-4 12 0q-3 5-6 5t-6-5Z`} fill={INK} />
      <path
        d={`M${cx} ${cy + 15}v3m0 0q-4 4-8 1m8-1q4 4 8 1`}
        fill="none"
        stroke={INK}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  );
}

/** Sansom's panda, as a round face for buttons and avatars. */
export function PandaFace({ happy = false, className = "size-10" }: { happy?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={`panda ${className}`}>
      <Face cx={60} cy={68} happy={happy} />
    </svg>
  );
}

const confetti = ["#F97316", "#FBBF24", "#10B981", "#38BDF8", "#FB7185", "#A78BFA"];

/** A short burst of confetti from the middle of its parent, for a moment worth cheering. */
export function ConfettiBurst() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * Math.PI * 2;
        const distance = 46 + (i % 3) * 18;
        return (
          <span
            key={i}
            className="confetti-piece"
            style={{
              background: confetti[i % confetti.length],
              ["--x" as string]: `${Math.round(Math.cos(angle) * distance * 1.8)}px`,
              ["--y" as string]: `${Math.round(Math.sin(angle) * distance - 24)}px`,
              ["--r" as string]: `${(i % 2 ? 1 : -1) * (180 + i * 20)}deg`,
              borderRadius: i % 3 === 0 ? "9999px" : "2px",
            }}
          />
        );
      })}
    </span>
  );
}

/** An empty list, kept company by the panda. */
export function PandaEmpty({
  title,
  children,
  happy = false,
  className = "p-8",
}: {
  title: string;
  children?: ReactNode;
  happy?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <PandaFace happy={happy} className="panda-float size-16" />
      <p className="mt-3 font-semibold text-slate-800">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}

/**
 * The panda peeking over the top edge of a card, paws on the edge. Place its bottom on the edge.
 * When shy, it covers its eyes with its paws.
 */
export function PandaPeek({ shy = false, className = "w-32" }: { shy?: boolean; className?: string }) {
  const clip = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 140 100" className={`panda ${className}`} data-shy={shy || undefined}>
      <defs>
        <clipPath id={clip}>
          <rect width="140" height="90" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <Face cx={70} cy={70} />
      </g>
      {[
        { x: 46, move: "translate(10px, -26px)" },
        { x: 94, move: "translate(-10px, -26px)" },
      ].map((paw) => (
        <g key={paw.x} className="panda-paw" style={{ ["--paw-move" as string]: paw.move }}>
          <ellipse cx={paw.x} cy={90} rx="13" ry="9" fill={INK} />
          <path
            d={`M${paw.x - 5} ${84}v3m5-4v3m5-2v3`}
            stroke="#4B5563"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}
