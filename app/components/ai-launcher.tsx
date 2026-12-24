"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { PandaFace } from "./panda";
import { useT } from "@/lib/i18n";

type Position = { x: number; y: number };
type DragState = Position & {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
};

const STORAGE_KEY = "sansom_ai_launcher_position";
const BUTTON_SIZE = 80;
const EDGE_GAP = 12;
/** Below the large-screen width the page bar takes the bottom of the screen. */
const PAGE_BAR_HEIGHT = 72;

function bottomReserve(): number {
  return window.innerWidth < 1024 ? PAGE_BAR_HEIGHT : 0;
}

function clampPosition(position: Position): Position {
  return {
    x: Math.max(EDGE_GAP, Math.min(position.x, window.innerWidth - BUTTON_SIZE - EDGE_GAP)),
    y: Math.max(EDGE_GAP, Math.min(position.y, window.innerHeight - BUTTON_SIZE - EDGE_GAP - bottomReserve())),
  };
}

function savePosition(position: Position): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // The launcher still moves for this session if browser storage is unavailable.
  }
}

export function AiLauncher({ onClick }: { onClick: () => void }) {
  const t = useT();
  const [position, setPosition] = useState<Position | null>(null);
  const [dragging, setDragging] = useState(false);
  const positionRef = useRef<Position | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const draggedRef = useRef(false);

  const moveTo = useCallback((nextPosition: Position) => {
    const bounded = clampPosition(nextPosition);
    positionRef.current = bounded;
    setPosition(bounded);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      let initial = {
        x: window.innerWidth - BUTTON_SIZE - 24,
        y: window.innerHeight - BUTTON_SIZE - 24 - bottomReserve(),
      };
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) as Partial<Position> : null;
        if (typeof parsed?.x === "number" && typeof parsed.y === "number") {
          initial = { x: parsed.x, y: parsed.y };
        }
      } catch {
        // Ignore invalid or unavailable local storage and use the default position.
      }
      moveTo(initial);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [moveTo]);

  useEffect(() => {
    const keepOnScreen = () => {
      if (positionRef.current) moveTo(positionRef.current);
    };
    window.addEventListener("resize", keepOnScreen);
    return () => window.removeEventListener("resize", keepOnScreen);
  }, [moveTo]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      x: rect.left,
      y: rect.top,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    draggedRef.current = false;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    drag.moved = true;
    draggedRef.current = true;
    moveTo({
      x: drag.x + event.clientX - drag.startX,
      y: drag.y + event.clientY - drag.startY,
    });
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (drag.moved && positionRef.current) {
      savePosition(positionRef.current);
      window.setTimeout(() => { draggedRef.current = false; }, 300);
    }
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = event.shiftKey ? 32 : 12;
    const current = positionRef.current;
    if (!current) return;
    const offsets: Record<string, Position> = {
      ArrowUp: { x: 0, y: -delta },
      ArrowDown: { x: 0, y: delta },
      ArrowLeft: { x: -delta, y: 0 },
      ArrowRight: { x: delta, y: 0 },
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    moveTo({ x: current.x + offset.x, y: current.y + offset.y });
    if (positionRef.current) savePosition(positionRef.current);
  }

  return (
    <button
      type="button"
      onClick={() => {
        if (draggedRef.current) {
          draggedRef.current = false;
          return;
        }
        onClick();
      }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={nudge}
      aria-label={t("Open Sansom AI finance assistant. Drag to move; use arrow keys to reposition.")}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
      title={t("Ask Sansom AI · drag to move")}
      style={position ? { left: position.x, top: position.y } : undefined}
      className={`fixed z-30 flex size-20 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-[0_12px_35px_-10px_rgba(194,65,12,0.65)] transition-[transform,box-shadow] duration-200 hover:scale-105 hover:shadow-[0_16px_40px_-10px_rgba(194,65,12,0.75)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-300 focus-visible:ring-offset-2 ${position ? "" : "bottom-24 right-5 sm:right-8 lg:bottom-8"} ${dragging ? "cursor-grabbing" : "cursor-grab"} touch-none`}
    >
      <PandaFace className="size-16 drop-shadow-sm" />
    </button>
  );
}
