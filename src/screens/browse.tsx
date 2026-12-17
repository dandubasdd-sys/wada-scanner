import { useMemo, useState } from 'preact/hooks';
import { COLOURS, COMBOS, COMBOS_BY_COLOUR } from '../data';
import { useApp } from '../state';
import { Plate, Topbar } from '../ui/kit';

export function BrowseScreen() {
  const { nav } = useApp();
  const [tab, setTab] = useState<'combos' | 'colours'>('combos');
  const [size, setSize] = useState<0 | 2 | 3 | 4>(0);
  const [q, setQ] = useState('');

  const query = q.trim().toLowerCase();
  const combos = useMemo(() => {
    const num = Number(query);
    return COMBOS.filter((c) => {
      if (size && c.colourIds.length !== size) return false;
      if (!query) return true;
      if (Number.isInteger(num) && num > 0) return String(c.id).startsWith(query);
      return c.colourIds.some((id) => COLOURS[id].name.toLowerCase().includes(query));
    });
  }, [size, query]);
  const colours = useMemo(() => COLOURS.filter((c) => !query || c.name.toLowerCase().includes(query)), [query]);

  return (
    <main class="screen">
      <Topbar title="The book" />
      <div class="seg" role="group" aria-label="Browse">
        <button aria-pressed={tab === 'combos'} onClick={() => setTab('combos')}>
          348 combinations
        </button>
        <button aria-pressed={tab === 'colours'} onClick={() => setTab('colours')}>
          159 colours
        </button>
      </div>
      <label class="field">
        <span class="sr">Search</span>
        <input
          id="browse-search"
          type="search"
          placeholder={tab === 'combos' ? 'Colour name or number' : 'Colour name'}
          value={q}
          onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
        />
      </label>
      {tab === 'combos' ? (
        <>
          <div class="chips" style={{ marginBottom: '16px' }}>
            {([0, 2, 3, 4] as const).map((n) => (
              <button key={n} class="chip" aria-pressed={size === n} onClick={() => setSize(n)}>
                {n ? `${n} colours` : 'All'}
              </button>
            ))}
            <span class="muted" style={{ alignSelf: 'center' }}>
              {combos.length} shown
            </span>
          </div>
          <div class="grid2">
            {combos.map((c) => (
              <Plate key={c.id} comboId={c.id} size="small" onClick={() => nav.push({ name: 'combo', comboId: c.id })} />
            ))}
          </div>
        </>
      ) : (
        <div class="grid3">
          {colours.map((c) => (
            <button key={c.id} class="plate" onClick={() => nav.push({ name: 'colour', colourId: c.id })}>
              <div class="swatch" style={{ background: c.hex, height: '72px' }} aria-hidden="true" />
              <div style={{ fontSize: '12px', marginTop: '4px', lineHeight: 1.25 }}>{c.name}</div>
              <div class="muted" style={{ fontSize: '11px' }}>
                {COMBOS_BY_COLOUR[c.id].length} combinations
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
