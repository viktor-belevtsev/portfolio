'use client';

import type { ReactNode } from 'react';

export function BackToTop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <a
      href="#top"
      className="ui-link ui-link--nav"
      title={label}
      onClick={(event) => {
        // Firefox reports detail=1 even for Enter. Only pointer clicks should skip fragment focus.
        const pointer =
          'pointerType' in event.nativeEvent
            ? Boolean(event.nativeEvent.pointerType)
            : event.detail > 0;
        if (!pointer || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        });
      }}
    >
      <span>{label}</span>
      {children}
    </a>
  );
}
