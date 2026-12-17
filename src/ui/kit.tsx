import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { COLOURS, comboById } from '../data';
import { useApp } from '../state';

export function Topbar({ title, back = true, right }: { title: string; back?: boolean; right?: ComponentChildren }) {
  const { nav } = useApp();
  return (
    <header class="topbar">
      {back && (
        <button class="iconbtn" aria-label="Back" onClick={() => nav.pop()}>
          ‹
        </button>
      )}
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export function Dot({ hex, label }: { hex: string; label?: string }) {
  return <span class="dot" style={{ background: hex }} role={label ? 'img' : undefined} aria-label={label} />;
}

export interface PlateMeta {
  text: string;
  missing?: boolean;
}

/** A combination plate laid out like the book: number, equal colour blocks, names in small caps. */
export function Plate({
  comboId,
  size = 'normal',
  meta,
  onClick,
  title,
}: {
  comboId: number;
  size?: 'small' | 'normal' | 'large';
  meta?: (PlateMeta | undefined)[];
  onClick?: () => void;
  title?: string;
}) {
  const combo = comboById(comboId);
  const names = combo.colourIds.map((id) => COLOURS[id].name);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      class={`plate ${size === 'normal' ? '' : size}`}
      onClick={onClick}
      aria-label={`${title ?? `Combination ${comboId}`}: ${names.join(', ')}`}
    >
      <div class="no">{title ?? `No. ${comboId}`}</div>
      <div class="blocks" aria-hidden="true">
        {combo.colourIds.map((id) => (
          <div key={id} style={{ background: COLOURS[id].hex }} />
        ))}
      </div>
      {size !== 'small' && (
        <div class="names">
          {combo.colourIds.map((id, i) => (
            <div key={id}>
              {COLOURS[id].name}
              {meta?.[i] && <span class={`meta ${meta[i]!.missing ? 'missing' : ''}`}>{meta[i]!.text}</span>}
            </div>
          ))}
        </div>
      )}
    </Tag>
  );
}

export function useObjectUrl(blob?: Blob): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function Thumb({ blob, alt, onClick }: { blob: Blob; alt: string; onClick?: () => void }) {
  const url = useObjectUrl(blob);
  const img = url ? <img class="thumb" src={url} alt={alt} /> : <div class="thumb" />;
  return onClick ? (
    <button class="piece-tile" onClick={onClick} aria-label={alt}>
      {img}
    </button>
  ) : (
    img
  );
}

/** A hidden file input you trigger from a button. capture opens the rear camera on phones. */
export function useFilePicker(onFile: (f: File) => void, opts: { capture?: boolean; accept?: string } = {}) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept={opts.accept ?? 'image/*'}
      capture={opts.capture ? 'environment' : undefined}
      class="sr"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const f = (e.currentTarget as HTMLInputElement).files?.[0];
        (e.currentTarget as HTMLInputElement).value = '';
        if (f) onFile(f);
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}

/** Destructive actions ask for a second tap (confirm() is blocked in some frames). */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  class: cls = 'btn danger',
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  class?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      class={cls}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ComponentChildren; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="backdrop" onClick={onClose}>
      <div class="dialog" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export const fmtDE = (d?: number) => (d === undefined || !isFinite(d) ? '' : `ΔE ${d.toFixed(1)}`);
