import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { BrowseScreen } from './screens/browse';
import { CameraScreen } from './screens/camera';
import { ColourScreen, ComboScreen } from './screens/detail';
import { OutfitsScreen } from './screens/outfits';
import { ResultScreen } from './screens/result';
import { SampleScreen } from './screens/sample';
import { CalibrateScreen, SettingsScreen } from './screens/settings';
import { PieceScreen, WardrobeScreen } from './screens/wardrobe';
import { registerServiceWorker } from './platform';
import { Ctx, type AppCtx, type Nav, type Route } from './state';
import { openStore, requestPersistence, type Store } from './store/db';
import type { Piece, Settings } from './store/types';

export function App() {
  const [store, setStore] = useState<Store | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [stack, setStack] = useState<Route[]>([{ name: 'camera' }]);
  const [toastMsg, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [reload, setReload] = useState<(() => void) | null>(null);

  useEffect(() => {
    registerServiceWorker((fn) => setReload(() => fn));
  }, []);

  useEffect(() => {
    openStore().then(async (s) => {
      const [st, ps] = await Promise.all([s.getSettings(), s.listPieces()]);
      setSettings(st);
      setPieces(ps);
      setStore(s);
    });
  }, []);

  // The phone's back gesture pops one screen. pushState keeps the URL unchanged.
  const depth = useRef(1);
  useEffect(() => {
    const onPop = () => {
      if (depth.current > 1) {
        depth.current--;
        setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
      }
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const nav: Nav = useMemo(
    () => ({
      push: (r) => {
        try {
          history.pushState({ wada: true }, '');
          depth.current++;
        } catch {
          /* history unavailable in some frames */
        }
        setStack((s) => [...s, r]);
        scrollTo(0, 0);
      },
      replace: (r) => setStack((s) => [...s.slice(0, -1), r]),
      pop: () => {
        if (depth.current > 1) {
          try {
            history.back();
            return;
          } catch {
            depth.current--;
          }
        }
        setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
      },
      reset: (r = { name: 'camera' }) => {
        const extra = depth.current - 1;
        depth.current = 1;
        if (extra > 0) {
          try {
            history.go(-extra);
          } catch {
            /* ignore */
          }
        }
        setStack([r]);
      },
    }),
    [],
  );

  const toast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  if (!store || !settings) return <p style={{ padding: '24px', fontFamily: 'var(--display)', fontSize: '20px' }}>Opening the book…</p>;

  const ctx: AppCtx = {
    store,
    settings,
    updateSettings: (patch) => {
      setSettings((prev) => {
        const next = { ...prev!, ...patch };
        store.saveSettings(next).catch(() => undefined);
        return next;
      });
    },
    pieces,
    savePieces: async (p) => {
      await store.putPieces(p);
      setPieces(await store.listPieces());
      requestPersistence();
    },
    deletePiece: async (id) => {
      await store.deletePiece(id);
      setPieces(await store.listPieces());
    },
    replaceAllPieces: async (p) => {
      await store.clearPieces();
      await store.putPieces(p);
      setPieces(await store.listPieces());
      requestPersistence();
    },
    nav,
    toast,
  };

  const r = stack[stack.length - 1];
  return (
    <Ctx.Provider value={ctx}>
      <Screen route={r} key={stack.length + r.name} />
      {toastMsg && (
        <div class="toast" role="status">
          {toastMsg}
        </div>
      )}
      {reload && (
        <div class="update" role="status">
          New version ready
          <button onClick={() => reload()}>Reload</button>
        </div>
      )}
    </Ctx.Provider>
  );
}

function Screen({ route: r }: { route: Route }) {
  switch (r.name) {
    case 'camera':
      return <CameraScreen />;
    case 'sample':
      return <SampleScreen scan={r.scan} purpose={r.purpose} />;
    case 'result':
      return <ResultScreen scan={r.scan} />;
    case 'colour':
      return <ColourScreen colourId={r.colourId} measured={r.measured} image={r.image} />;
    case 'combo':
      return <ComboScreen comboId={r.comboId} />;
    case 'browse':
      return <BrowseScreen />;
    case 'wardrobe':
      return <WardrobeScreen />;
    case 'outfits':
      return <OutfitsScreen tab={r.tab} preset={r.preset} />;
    case 'piece':
      return <PieceScreen pieceId={r.pieceId} image={r.image} preset={r.preset} />;
    case 'settings':
      return <SettingsScreen />;
    case 'calibrate':
      return <CalibrateScreen />;
  }
}
