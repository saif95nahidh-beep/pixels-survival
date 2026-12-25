// The game as an app on the home screen: it opens full screen and plays without a connection.
// Nothing here is needed to play in a browser, and nothing of it runs inside another page or in the Android build.

const ua = globalThis.navigator?.userAgent ?? '';
/** iPhone, iPod or iPad. An iPad says it is a Mac, but a Mac has no touch screen. */
export const isApple = (agent = ua, touches = globalThis.navigator?.maxTouchPoints ?? 0) => /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1);

/** Was it opened from the home screen? */
export const isApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const framed = () => { try { return self.top !== self; } catch { return true; } };

/** Is there something to tell about the home screen? Only on an iPhone or iPad, in a page of its own. */
export const canInstall = () => isApple() && !isApp() && !framed() && !globalThis.Capacitor;

export function begin() {
  // Safari zooms the page with two fingers whatever the page asks for. In the game two fingers zoom the land.
  for (const kind of ['gesturestart', 'gesturechange']) document.addEventListener(kind, (e) => e.preventDefault(), { passive: false });
  if (framed() || globalThis.Capacitor) return;
  if (isApp()) navigator.storage?.persist?.().catch(() => {}); // the saved games are not to be cleared away
  // sw.js is written by tools/build.js. Where there is none, such as while developing, the game just needs a connection.
  if (navigator.serviceWorker && document.querySelector('meta[name="offline"]')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

/** Hands a file over: with the share sheet on an iPhone, where "Save to Files" is, else as a download. False if it was not taken. */
export async function handOver(text, name) {
  const file = new File([text], name, { type: 'application/json' });
  if (isApple() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false; // the player closed the sheet
    }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}
