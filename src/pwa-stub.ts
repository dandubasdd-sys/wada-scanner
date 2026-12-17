// Used in the artifact build, which has no service worker.
export function registerSW(_opts?: unknown) {
  return (_reload?: boolean) => Promise.resolve();
}
