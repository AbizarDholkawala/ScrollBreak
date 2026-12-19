// Runs in the page MAIN world at document_start to bridge SPA History API transitions
// to ScrollBreak's isolated content script via CustomEvent on window.
(() => {
  const win = window as unknown as Record<string, unknown>;
  if (win.__scrollbreakHistoryHooked) return;
  win.__scrollbreakHistoryHooked = true;

  let lastHref = location.href;

  const notify = () => {
    const nextHref = location.href;
    const prevHref = lastHref;
    lastHref = nextHref;
    window.dispatchEvent(
      new CustomEvent('scrollbreak:urlchange', {
        detail: { href: nextHref, prevHref },
      }),
    );
  };

  const wrapHistoryMethod = (method: 'pushState' | 'replaceState') => {
    const original = history[method];
    history[method] = function (
      this: History,
      ...args: Parameters<History['pushState']>
    ) {
      const result = original.apply(this, args);
      notify();
      return result;
    };
  };

  wrapHistoryMethod('pushState');
  wrapHistoryMethod('replaceState');

  window.addEventListener('popstate', notify);
  window.addEventListener('hashchange', notify);
  document.addEventListener('yt-navigate-finish', notify);
})();
