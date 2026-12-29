'use client';
import { useState, useRef, useEffect } from 'react';
import { Copy } from 'lucide-react';

export function CopyCode({ labels }: { labels: Record<'copy' | 'copied' | 'error', string> }) {
  const [state, setState] = useState<keyof typeof labels>('copy');
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      className="ui-link copy-code"
      onClick={async (event) => {
        const code = event.currentTarget.closest('.snippet')?.querySelector('code');
        if (!code) return;
        try {
          await navigator.clipboard.writeText(code.textContent);
          setState('copied');
        } catch {
          setState('error');
        }
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setState('copy'), 3500);
      }}
    >
      <Copy size={16} aria-hidden="true" />
      <span aria-live="polite">{labels[state]}</span>
    </button>
  );
}
