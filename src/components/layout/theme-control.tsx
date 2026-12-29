'use client';

import { useId, useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

const choices = [
  ['light', Sun],
  ['dark', Moon],
  ['system', Monitor],
] as const;

type Labels = Record<(typeof choices)[number][0] | 'label', string>;
const subscribe = () => () => {};

export function ThemeControl({ labels }: { labels: Labels }) {
  const name = useId();
  const { theme, setTheme } = useTheme();
  // The saved preference is unknown on the server. Reserve the full control width.
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const selected = theme === 'dark' || theme === 'light' ? theme : 'system';

  return (
    <fieldset className="theme-picker" disabled={!ready}>
      <legend className="sr-only">{labels.label}</legend>
      {choices.map(([value, Icon]) => (
        <label key={value} title={labels[value]}>
          <input
            type="radio"
            name={name}
            value={value}
            aria-label={labels[value]}
            checked={ready && selected === value}
            onChange={() => setTheme(value)}
          />
          <span>
            <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
          </span>
        </label>
      ))}
    </fieldset>
  );
}
