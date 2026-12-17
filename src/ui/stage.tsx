import { useEffect, useRef } from 'preact/hooks';
import type { LoadedImage } from '../image';

export interface StagePin {
  id: number;
  x: number;
  y: number;
  hex: string;
  label: string;
}

/**
 * The frozen photo with numbered pins. Tap the photo to add a pin, drag a pin to move it,
 * tap a pin to select it, hold a pin to delete it.
 */
export function Stage({
  image,
  pins,
  white,
  selected,
  onTap,
  onMove,
  onSelect,
  onHold,
  onMoveWhite,
}: {
  image: LoadedImage;
  pins: StagePin[];
  white?: { x: number; y: number };
  selected?: number;
  onTap(x: number, y: number): void;
  onMove(id: number, x: number, y: number): void;
  onSelect(id: number): void;
  onHold(id: number): void;
  onMoveWhite?(x: number, y: number): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const tap = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = ref.current!;
    image.canvas.setAttribute('aria-hidden', 'true');
    el.prepend(image.canvas);
    return () => image.canvas.remove();
  }, [image]);

  const toImage = (cx: number, cy: number) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(image.width - 1, ((cx - r.left) / r.width) * image.width)),
      y: Math.max(0, Math.min(image.height - 1, ((cy - r.top) / r.height) * image.height)),
    };
  };

  const pinHandlers = (id: number, isWhite: boolean) => {
    let start: { x: number; y: number } | null = null;
    let moved = false;
    let held = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    return {
      onPointerDown: (e: PointerEvent) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        start = { x: e.clientX, y: e.clientY };
        moved = held = false;
        if (!isWhite)
          timer = setTimeout(() => {
            held = true;
            onHold(id);
          }, 550);
      },
      onPointerMove: (e: PointerEvent) => {
        if (!start) return;
        if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
          moved = true;
          clearTimeout(timer);
        }
        if (moved) {
          const p = toImage(e.clientX, e.clientY);
          if (isWhite) onMoveWhite?.(p.x, p.y);
          else onMove(id, p.x, p.y);
        }
      },
      onPointerUp: (e: PointerEvent) => {
        e.stopPropagation();
        clearTimeout(timer);
        if (start && !moved && !held && !isWhite) onSelect(id);
        start = null;
      },
      onPointerCancel: () => {
        clearTimeout(timer);
        start = null;
      },
    };
  };

  return (
    <div
      class="stage"
      ref={ref}
      onPointerDown={(e) => (tap.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const t = tap.current;
        tap.current = null;
        if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 10) {
          const p = toImage(e.clientX, e.clientY);
          onTap(p.x, p.y);
        }
      }}
    >
      {pins.map((p) => (
        <div
          key={p.id}
          class={`pin ${selected === p.id ? 'selected' : ''}`}
          style={{ left: `${(p.x / image.width) * 100}%`, top: `${(p.y / image.height) * 100}%`, background: p.hex }}
          role="button"
          aria-label={p.label}
          {...pinHandlers(p.id, false)}
        >
          {p.id}
        </div>
      ))}
      {white && (
        <div
          class="pin white"
          style={{ left: `${(white.x / image.width) * 100}%`, top: `${(white.y / image.height) * 100}%` }}
          role="button"
          aria-label="White reference"
          {...pinHandlers(0, true)}
        >
          W
        </div>
      )}
    </div>
  );
}
