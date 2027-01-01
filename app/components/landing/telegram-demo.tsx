"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { Icon } from "../line-icons";
import { BrandMark } from "../brand-mark";
import { CHAT, TELEGRAM } from "./content";
import { Reveal, useInView } from "./reveal";
import { SectionHeading } from "./section-heading";

const MESSAGE_GAP = 1500;
const TYPING_TIME = 900;
const REPLAY_AFTER = 4500;

/** A Telegram chat with the Sansom bot that plays itself once it is on screen, then starts again. */
export function TelegramDemo() {
  const t = useT();
  const chatRef = useRef<HTMLDivElement>(null);
  const inView = useInView(chatRef);
  const [shown, setShown] = useState(0);
  const [typing, setTyping] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (!inView) return;
    const motionOff = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    const later = (run: () => void, wait: number) => timers.push(window.setTimeout(run, wait));

    if (motionOff) {
      // Everything at once, no typing dots.
      later(() => {
        setReduced(true);
        setShown(CHAT.length);
      }, 0);
    } else if (shown >= CHAT.length) {
      later(() => setShown(0), REPLAY_AFTER);
    } else if (CHAT[shown].from === "bot") {
      later(() => setTyping(true), shown === 0 ? 200 : MESSAGE_GAP - TYPING_TIME);
      later(() => {
        setTyping(false);
        setShown(shown + 1);
      }, MESSAGE_GAP);
    } else {
      later(() => setShown(shown + 1), shown === 0 ? 400 : MESSAGE_GAP);
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [inView, shown]);

  return (
    <section id="telegram" aria-labelledby="telegram-title" className="landing-anchor mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading id="telegram-title" eyebrow="Telegram" title={TELEGRAM.title} text={TELEGRAM.text} align="left" />
          <ul className="mt-8 space-y-4">
            {TELEGRAM.points.map((point, index) => (
              <Reveal as="li" key={point.title} delay={index * 110} from="left" className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-sky-100 bg-sky-50 text-sky-800">
                  <Icon name={point.icon} className="size-5" />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-950">{t(point.title)}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{t(point.text)}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>

        <Reveal from="zoom">
          <div
            ref={chatRef}
            role="img"
            aria-label={t("A Telegram chat: the Sansom bot records coffee, a rent payment, and sends a late rent alert")}
            className="mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-surface shadow-2xl shadow-sky-900/10"
          >
            <div aria-hidden="true" className="flex items-center gap-3 border-b border-slate-100 bg-sky-50 px-4 py-3">
              <BrandMark className="size-9 rounded-full" />
              <div>
                <p className="text-sm font-semibold text-slate-950">{t("Sansom bot")}</p>
                <p className="text-xs text-sky-800">{typing ? t("typing…") : t("bot")}</p>
              </div>
            </div>
            <div aria-hidden="true" className="landing-chat flex h-[25rem] flex-col justify-end gap-2.5 overflow-hidden p-4">
              {CHAT.slice(0, shown).map((message, index) => (
                <div
                  key={`${index}-${message.text}`}
                  className={`${reduced ? "" : "landing-bubble"} max-w-[85%] ${message.from === "me" ? "self-end" : "self-start"}`}
                >
                  <div
                    className={`rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                      message.from === "me" ? "rounded-br-md bg-orange-500 text-white" : "rounded-bl-md border border-slate-200 bg-surface text-slate-900"
                    }`}
                  >
                    <p className="font-medium">{t(message.text)}</p>
                    {message.detail && <p className="mt-0.5 text-xs text-slate-500">{t(message.detail)}</p>}
                  </div>
                  {message.button && (
                    <p className="mt-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-center text-xs font-semibold text-sky-800">
                      {t(message.button)}
                    </p>
                  )}
                </div>
              ))}
              {typing && (
                <div className="landing-bubble flex w-fit gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-surface px-3.5 py-3">
                  {[0, 1, 2].map((dot) => (
                    <span key={dot} className="landing-typing size-1.5 rounded-full bg-slate-400" style={{ animationDelay: `${dot * 150}ms` }} />
                  ))}
                </div>
              )}
            </div>
            <div aria-hidden="true" className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
              <span className="flex-1 rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-400">{t("Message")}</span>
              <span className="flex size-9 items-center justify-center rounded-full bg-orange-500 text-white">
                <Icon name="send" className="size-4" />
              </span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
