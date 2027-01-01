/** Line icons, drawn in the text colour around them. */
const paths = {
  plus: ["M12 5v14M5 12h14"],
  refresh: ["M20 7v5h-5M4 17v-5h5", "M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"],
  download: ["M12 4v11m-4.5-4.5L12 15l4.5-4.5", "M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"],
  upload: ["M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5", "M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"],
  trash: ["M4 7h16M10 11v6m4-6v6", "m6 7 1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"],
  check: ["m5 12.5 4.5 4.5L19 7"],
  checks: ["m2.5 12.5 4.5 4.5 9.5-10M12 16l1 1 9.5-10"],
  wallet: ["M19 7V5H6a2 2 0 0 0 0 4h14v10H6a2 2 0 0 1-2-2V7", "M16.5 14h1"],
  savings: ["M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11ZM12 9v5m-2.5-2.5h5"],
  trend: ["m3 17 6-6 4 4 8-8M15 7h6v6"],
  chart: ["M4 19V5m0 14h16M8 15l3-4 3 2 5-7"],
  pie: ["M12 3v9h9a9 9 0 1 1-9-9Z", "M15 3.5A9 9 0 0 1 20.5 9H15Z"],
  list: ["M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"],
  target: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M12 12h.01"],
  bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"],
  mail: ["M3 6h18v12H3Z", "m3 7 9 6 9-6"],
  calendar: ["M4 6h16v14H4ZM4 10h16M8 3v4m8-4v4"],
  swap: ["M7 7h13l-3-3M17 17H4l3 3"],
  gauge: ["m12 14 4-4", "M4 18a9 9 0 1 1 16 0"],
  shield: ["M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z", "m9 12 2 2 4-4"],
  send: ["M21 3 3 10.5l7 2.5 2.5 7Z", "M21 3 10 13"],
  edit: ["M4 20h4L19 9l-4-4L4 16Z", "m13.5 6.5 4 4"],
  home: ["M3 11 12 4l9 7", "M5 10v10h14V10M10 20v-6h4v6"],
  receipt: ["M6 3h12v18l-3-2-3 2-3-2-3 2Z", "M9 8h6M9 12h6M9 16h3"],
  sparkles: ["M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z", "M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7Z"],
  flame: ["M12 21c-4 0-7-2.7-7-6.5C5 10 9 8 9 3c3 1.5 5 4 5 7 1-.5 2-2 2-3 2 2 3 4.5 3 7.5 0 3.8-3 6.5-7 6.5Z"],
  language: ["M4 5h9M8.5 3v2c0 4-2 7-5 8.5M6 9c1 2 3.5 4 6 4.5", "m12 21 4.5-10L21 21M13.5 18h6"],
  lock: ["M5 11h14v10H5Z", "M8 11V8a4 4 0 0 1 8 0v3M12 15v2"],
  qr: ["M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4Z", "M14 14h2v2h-2ZM18 14h2M14 18v2M18 18h2v2"],
  bolt: ["M13 3 5 14h6l-1 7 8-11h-6Z"],
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** A small tinted tile holding an icon, set before a card's title. */
export function IconTile({ name, className = "bg-orange-50 text-orange-600" }: { name: IconName; className?: string }) {
  return (
    <span className={`icon-tile flex size-8 shrink-0 items-center justify-center rounded-lg ${className}`}>
      <Icon name={name} />
    </span>
  );
}
