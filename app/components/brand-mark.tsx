/** The Sansom logo: a stack of coins with a sprout, on an orange tile. */
export function BrandMark({ className = "size-10" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={`shrink-0 ${className}`}>
      <rect width="120" height="120" rx="30" fill="#F97316" />
      <g fill="#FFFFFF">
        <rect x="29" y="86" width="60" height="16" rx="8" />
        <rect x="33" y="68" width="60" height="16" rx="8" />
        <rect x="28" y="50" width="60" height="16" rx="8" />
        <path d="M58 39C47 40 40 34 39 23c11-1 18 5 19 16Z" />
        <path d="M58 35c1-10 8-17 20-17 0 11-8 18-20 17Z" />
      </g>
      <path d="M58 50V36" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
