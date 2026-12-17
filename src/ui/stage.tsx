import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LoadedImage } from '../image';

export interface StagePin {
  id: number;
  x: number;
  y: number;
  hex: string;
  label: string;
  warn?: boolean;
}

interface Gesture {
  kind: 'pin' | 'white' | 'place';
  id: number;
  sx: number;
  sy: number;
  moved: boolean;
  held: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

const LOUPE = 128; // CSS px
const ZOOM = 3; // relative to the photo as shown

/**
 * The photo with numbered pins. Each pin's ring is drawn at the exact size of the area it samples.
 * Tap to add a pin; touch and slide to aim with the magnifier; drag a pin to move it; hold a pin to delete it.
 */
export function Stage({
  image,
  pins,
  white,
  selected,
  sampleRadius,
  whiteRadius,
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
  sampleRadius: number; // in image pixels
  whiteRadius?: number;
  onTap(x: number, y: number): void;
  onMove(id: number, x: number, y: number): void;
  onSelect(id: number): void;
  onHold(id: number): void;
  onMoveWhite?(x: number, y: number): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const g = useRef<Gesture | null>(null);
  const [scale, setScale] = useState(0); // CSS px per image px
  const [loupe, setLoupe] = useState<{ x: number; y: number; cx: number; cy: number; r: number } | null>(null);

  // Without an original file (a camera frame), show the sampling canvas itself.
  useEffect(() => {
    if (image.displayUrl) return;
    const el = ref.current!;
    image.canvas.setAttribute('aria-hidden', 'true');
    el.prepend(image.canvas);
    return () => image.canvas.remove();
  }, [image]);

  useLayoutEffect(() => {
    const el = ref.current!;
    const update = () => setScale(el.clientWidth / image.width);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [image]);

  const toImage = (cx: number, cy: number) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(image.width - 1, ((cx - r.left) / r.width) * image.width)),
      y: Math.max(0, Math.min(image.height - 1, ((cy - r.top) / r.height) * image.height)),
      cx: cx - r.left,
      cy: cy - r.top,
    };
  };

  const showLoupe = (e: PointerEvent, radius: number) => {
    const p = toImage(e.clientX, e.clientY);
    setLoupe({ ...p, r: radius });
    return p;
  };

  const end = () => {
    if (g.current?.timer) clearTimeout(g.current.timer);
    g.current = null;
    setLoupe(null);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    const el = (e.target as HTMLElement).closest('[data-pin]') as HTMLElement | null;
    ref.current!.setPointerCapture(e.pointerId);
    const kind: Gesture['kind'] = el ? (el.dataset.pin === 'W' ? 'white' : 'pin') : 'place';
    const gesture: Gesture = { kind, id: el && kind === 'pin' ? Number(el.dataset.pin) : 0, sx: e.clientX, sy: e.clientY, moved: false, held: false };
    if (kind === 'pin')
      gesture.timer = setTimeout(() => {
        if (g.current === gesture && !gesture.moved) {
          gesture.held = true;
          onHold(gesture.id);
          end();
        }
      }, 550);
    if (kind === 'place')
      gesture.timer = setTimeout(() => {
        if (g.current === gesture) showLoupe(e, sampleRadius);
      }, 180);
    g.current = gesture;
  };

  const onPointerMove = (e: PointerEvent) => {
    const gesture = g.current;
    if (!gesture) return;
    if (!gesture.moved && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) > 6) {
      gesture.moved = true;
      if (gesture.kind === 'pin' && gesture.timer) clearTimeout(gesture.timer);
    }
    if (!gesture.moved && !loupe) return;
    const p = showLoupe(e, gesture.kind === 'white' ? (whiteRadius ?? sampleRadius) : sampleRadius);
    if (gesture.kind === 'pin') onMove(gesture.id, p.x, p.y);
    if (gesture.kind === 'white') onMoveWhite?.(p.x, p.y);
  };

  const onPointerUp = (e: PointerEvent) => {
    const gesture = g.current;
    if (!gesture) return;
    if (gesture.kind === 'pin' && !gesture.moved && !gesture.held) onSelect(gesture.id);
    if (gesture.kind === 'place') {
      const p = toImage(e.clientX, e.clientY);
      onTap(p.x, p.y);
    }
    end();
  };

  const ringPx = (r: number) => Math.max(12, 2 * r * scale);

  const pinEl = (key: string | number, x: number, y: number, r: number, tag: string, hex: string, cls: string, label: string) => {
    const d = ringPx(r);
    return (
      <div
        key={key}
        class={`pin ${cls}`}
        data-pin={key}
        style={{ left: `${(x / image.width) * 100}%`, top: `${(y / image.height) * 100}%` }}
        role="button"
        aria-label={label}
      >
        <span class="ring" style={{ width: `${d}px`, height: `${d}px` }} />
        <span class="tag" style={{ background: hex, transform: `translate(-50%, ${-(d / 2) - 30}px)` }}>
          {tag}
        </span>
      </div>
    );
  };

  return (
    <div class="stage" ref={ref} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={end}>
      {image.displayUrl && <img src={image.displayUrl} alt="" draggable={false} />}
      {scale > 0 &&
        pins.map((p) =>
          pinEl(p.id, p.x, p.y, sampleRadius, String(p.id), p.hex, `${selected === p.id ? 'selected' : ''} ${p.warn ? 'warn' : ''}`, p.label),
        )}
      {scale > 0 && white && pinEl('W', white.x, white.y, whiteRadius ?? sampleRadius, 'W', '#ffffff', 'white', 'White reference')}
      {loupe && <Loupe image={image} scale={scale} stageWidth={ref.current?.clientWidth ?? 0} {...loupe} />}
    </div>
  );
}

function Loupe({ image, scale, stageWidth, x, y, cx, cy, r }: { image: LoadedImage; scale: number; stageWidth: number; x: number; y: number; cx: number; cy: number; r: number }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = c.current;
    if (!canvas || !scale) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(LOUPE * dpr);
    const ctx = canvas.getContext('2d')!;
    const span = LOUPE / (scale * ZOOM); // image px shown across the loupe
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ddd';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image.canvas, x - span / 2, y - span / 2, span, span, 0, 0, canvas.width, canvas.height);
    const m = canvas.width / 2, rr = r * scale * ZOOM * dpr;
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.beginPath();
    ctx.arc(m, m, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5 * dpr;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(m - 6 * dpr, m);
    ctx.lineTo(m + 6 * dpr, m);
    ctx.moveTo(m, m - 6 * dpr);
    ctx.lineTo(m, m + 6 * dpr);
    ctx.stroke();
  }, [image, scale, x, y, r]);
  const left = Math.max(0, Math.min(stageWidth - LOUPE, cx - LOUPE / 2));
  const top = cy - LOUPE - 56 >= 0 ? cy - LOUPE - 56 : cy + 56;
  return <canvas ref={c} class="loupe" style={{ left: `${left}px`, top: `${top}px`, width: `${LOUPE}px`, height: `${LOUPE}px` }} aria-hidden="true" />;
}
