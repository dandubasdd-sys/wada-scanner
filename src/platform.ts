// Differences between the GitHub Pages PWA and the claude.ai artifact.

type ClaudeRuntime = { use?: (name: string) => Promise<unknown> };
const claude = (): ClaudeRuntime | undefined => (window as unknown as { claude?: ClaudeRuntime }).claude;

export const inArtifact = (): boolean => !!claude()?.use;

/** Offers a file to the viewer. Returns false if the platform refused. */
export async function saveFile(filename: string, text: string, type = 'application/json'): Promise<boolean> {
  let c = claude();
  if (import.meta.env.MODE === 'artifact') {
    // The artifact frame ignores <a download>; wait briefly for the runtime, then use its downloads capability.
    for (let i = 0; i < 20 && !c?.use; i++) {
      await new Promise((r) => setTimeout(r, 100));
      c = claude();
    }
    if (!c?.use) return false;
  }
  if (c?.use) {
    try {
      const dl = (await c.use('downloads')) as { save(o: { filename: string; data: Blob | string }): Promise<unknown> } | null;
      if (dl) {
        await dl.save({ filename, data: new Blob([text], { type }) });
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Offline support. A new version waits until the user taps Reload, so a deploy never
 * reloads the page in the middle of a scan.
 */
export async function registerServiceWorker(onUpdateReady: (reload: () => void) => void) {
  if (inArtifact() || !('serviceWorker' in navigator) || import.meta.env.MODE === 'artifact') return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    const update = registerSW({
      immediate: true,
      onNeedRefresh: () => onUpdateReady(() => update(true)),
    });
  } catch {
    /* offline support unavailable; the app still works */
  }
}
