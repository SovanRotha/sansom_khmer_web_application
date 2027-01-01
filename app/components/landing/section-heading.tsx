"use client";

import { useT } from "@/lib/i18n";
import { Reveal } from "./reveal";

/** The small label, title and line of text at the top of every section. */
export function SectionHeading({
  id,
  eyebrow,
  title,
  text,
  align = "center",
}: {
  id: string;
  eyebrow: string;
  title: string;
  text?: string;
  align?: "center" | "left";
}) {
  const t = useT();
  const centred = align === "center";

  return (
    <Reveal className={centred ? "mx-auto max-w-2xl text-center" : "max-w-xl"}>
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-orange-600">{t(eyebrow)}</p>
      <h2 id={id} className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
        {t(title)}
      </h2>
      {text && <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">{t(text)}</p>}
    </Reveal>
  );
}
