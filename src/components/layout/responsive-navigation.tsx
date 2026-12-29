'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = { label: string; openLabel: string; closeLabel: string; children: ReactNode };

export function ResponsiveNavigation({ label, openLabel, closeLabel, children }: Props) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const group = root.current!;
    const trigger = group.querySelector('button')!;
    const nav = group.querySelector('nav')!;
    const desktop = window.matchMedia('(min-width: 48rem)');
    function resize() {
      if (desktop.matches && document.activeElement === trigger) {
        (nav.querySelector<HTMLElement>('[aria-current]') ?? nav.querySelector('a'))?.focus();
      } else if (!desktop.matches && nav.contains(document.activeElement)) {
        trigger.focus();
      }
      setOpen(false);
    }
    function outside(event: Event) {
      // The icon is replaced during the click. Use the original event path.
      if (!event.composedPath().includes(group)) setOpen(false);
    }
    function keyboardFocus(event: FocusEvent) {
      // Collapsing on pointer blur moves the tapped link before its click lands.
      if (event.target instanceof Element && event.target.matches(':focus-visible')) outside(event);
    }
    desktop.addEventListener('change', resize);
    document.addEventListener('click', outside);
    document.addEventListener('focusin', keyboardFocus);
    return () => {
      desktop.removeEventListener('change', resize);
      document.removeEventListener('click', outside);
      document.removeEventListener('focusin', keyboardFocus);
    };
  }, []);

  function close() {
    setOpen(false);
    root.current?.querySelector('button')?.focus();
  }
  return (
    <div
      className="site-navigation"
      ref={root}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      }}
    >
      <Button
        className="site-toggle"
        aria-label={open ? closeLabel : openLabel}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </Button>
      <nav
        aria-label={label}
        id={menuId}
        className="site-nav"
        onClick={(event) => {
          if (open && event.target instanceof Element && event.target.closest('a')) close();
        }}
      >
        {children}
      </nav>
    </div>
  );
}
