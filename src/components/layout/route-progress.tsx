'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function RouteProgress() {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const line = bar.current!;
    let timeout: number;
    function reset() {
      window.clearTimeout(timeout);
      delete line.dataset.phase;
    }
    function start() {
      window.clearTimeout(timeout);
      line.dataset.phase = 'pending';
      // A cancelled navigation may never commit another pathname.
      timeout = window.setTimeout(reset, 15000);
    }
    function click(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self'))
        return;
      if (link.origin === location.origin && link.pathname !== location.pathname) start();
    }
    function historyChange() {
      if (location.pathname !== pathname) start();
    }

    // App Router keeps the layout mounted. A new pathname confirms the page has committed.
    if (line.dataset.phase === 'pending') {
      line.dataset.phase = 'complete';
      timeout = window.setTimeout(reset, 550);
    }
    // React's capture handler can cancel a swipe before it reaches the body.
    const body = document.body;
    body.addEventListener('click', click, true);
    window.addEventListener('popstate', historyChange);
    window.addEventListener('pageshow', reset);
    window.addEventListener('pagehide', reset);
    window.addEventListener('keydown', cancel);
    function cancel(event: KeyboardEvent) {
      if (event.key === 'Escape') reset();
    }
    return () => {
      window.clearTimeout(timeout);
      body.removeEventListener('click', click, true);
      window.removeEventListener('popstate', historyChange);
      window.removeEventListener('pageshow', reset);
      window.removeEventListener('pagehide', reset);
      window.removeEventListener('keydown', cancel);
    };
  }, [pathname]);

  return <div ref={bar} className="route-progress" aria-hidden="true" />;
}
