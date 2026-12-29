'use client';
import { useId, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { X } from 'lucide-react';
import { introKey, themeKey } from '@/lib/storage';

type Props = { labels: Record<'title' | 'info' | 'reset' | 'done' | 'error' | 'close', string> };

export function Preferences({ labels }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { setTheme } = useTheme();
  const [status, setStatus] = useState<'' | 'saving' | 'done' | 'error'>('');
  const [open, setOpen] = useState(false);
  async function reset() {
    setStatus('saving');
    try {
      const response = await fetch('/api/preferences', {
        method: 'POST',
        headers: { 'x-reset-preferences': '1' },
      });
      if (response.status !== 204) throw Error();
      setTheme('system');
      localStorage.removeItem(themeKey);
      sessionStorage.removeItem(introKey);
      setStatus('done');
    } catch {
      setStatus('error');
    }
  }
  return (
    <>
      <button
        className="ui-button preferences-button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        {labels.reset}
      </button>
      <dialog
        ref={ref}
        className="ui-dialog preferences"
        aria-labelledby={id}
        onClose={() => {
          setOpen(false);
          setStatus('');
        }}
      >
        <div className="pref-line">
          <h2 className="ui-heading" id={id}>
            {labels.title}
          </h2>
          <button
            className="ui-button"
            aria-label={labels.close}
            onClick={() => ref.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {open && (
          <>
            <p>{labels.info}</p>
            <button className="ui-button" onClick={reset} disabled={status === 'saving'}>
              {labels.reset}
            </button>
            <p role="status">{status === 'done' || status === 'error' ? labels[status] : ''}</p>
          </>
        )}
      </dialog>
    </>
  );
}
