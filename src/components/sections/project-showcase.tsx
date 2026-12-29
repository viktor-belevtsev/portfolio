'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  Mail,
  Pause,
  Play,
} from 'lucide-react';
import type { Project } from '@/lib/content/schema';
import Link from 'next/link';
import { MediaImage } from '../ui/media-image';
import { ProjectIndexArt } from './mosaic-art';

const interval = 8000;
const number = (value: number) => String(value).padStart(2, '0');

type Item = { href: string; art?: 'work' | 'about' | 'contact' } & Pick<Project, 'cover'> &
  Pick<Project['translations']['en'], 'title' | 'summary' | 'coverAlt'>;
type Props = {
  items: Item[];
  labels: Record<'title' | 'carousel' | 'previous' | 'next' | 'pause' | 'resume', string>;
  children: ReactNode;
};

function Slide({ item, leaving }: { item: Item; leaving: boolean }) {
  return (
    <div
      className="reel-slide"
      data-leaving={leaving || undefined}
      aria-hidden={leaving || undefined}
    >
      <div className="reel-art">
        {item.art === 'about' ? (
          <Fingerprint strokeWidth={0.75} aria-hidden="true" />
        ) : item.art === 'contact' ? (
          <Mail strokeWidth={0.75} aria-hidden="true" />
        ) : (
          <ProjectIndexArt />
        )}
        {item.cover && (
          <MediaImage {...item.cover} alt={item.coverAlt!} sizes="(min-width: 64rem) 300px, 50vw" />
        )}
      </div>
      <div className="reel-copy">
        <h2>
          <span>{item.title}</span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </h2>
        <p>{item.summary}</p>
      </div>
    </div>
  );
}

// Only the first card is rendered on the server. An outgoing slide survives
// briefly for the transition, but never owns a second navigation target.
export function ProjectShowcase({ items, labels, children }: Props) {
  const root = useRef<HTMLElement>(null);
  const [{ index, previous }, setSlide] = useState<{ index: number; previous: number | null }>({
    index: 0,
    previous: null,
  });
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [touching, setTouching] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const running = visible && !reduced && !paused && !hover && !focused && !touching;
  const timer = useRef({ index: 0, remaining: interval });
  const touch = useRef<{ x: number; y: number; id: number } | null>(null);
  const suppressClick = useRef(false);
  const current = items[index];
  const count = number(index + 1) + ' / ' + number(items.length);

  useEffect(() => {
    const node = root.current!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let inside = false;
    const update = () => {
      setReduced(motion.matches);
      setVisible(inside && !document.hidden);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inside = entry.isIntersecting && entry.intersectionRatio > 0;
        update();
      },
      { threshold: [0, 0.001] },
    );
    observer.observe(node);
    document.addEventListener('visibilitychange', update);
    motion.addEventListener('change', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      motion.removeEventListener('change', update);
    };
  }, []);

  const total = items.length;
  useEffect(() => {
    // Freeze the remaining dwell time across overlapping automatic pauses.
    if (timer.current.index !== index) timer.current = { index, remaining: interval };
    if (!running) return;
    const started = performance.now();
    const id = window.setTimeout(() => {
      if (!document.hidden) setSlide({ index: (index + 1) % total, previous: index });
    }, timer.current.remaining);
    return () => {
      window.clearTimeout(id);
      timer.current.remaining = Math.max(
        0,
        timer.current.remaining - (performance.now() - started),
      );
    };
  }, [index, running, total]);

  useEffect(() => {
    if (previous === null) return;
    const id = window.setTimeout(
      () => setSlide((s) => ({ ...s, previous: null })),
      reduced ? 0 : 340,
    );
    return () => window.clearTimeout(id);
  }, [index, previous, reduced]);

  function move(delta: number) {
    setSlide((s) => ({
      index: (s.index + delta + total) % total,
      previous: reduced ? null : s.index,
    }));
  }

  return (
    <section
      ref={root}
      className="tile first showcase ui-link ui-link--nav reel"
      aria-label={labels.title}
      aria-roledescription={labels.carousel}
      data-running={running}
      data-reduced={reduced}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setHover(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHover(false);
      }}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setFocused(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        setFocused(true);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          move(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <div className="reel-size" aria-hidden="true">
        {children}
      </div>
      <div className="reel-window">
        <Link
          className="ui-link ui-link--nav reel-link"
          href={current.href}
          prefetch={false}
          title={current.title}
          onPointerDown={(e) => {
            suppressClick.current = false;
            if (e.pointerType === 'mouse' || !e.isPrimary) return;
            setTouching(true);
            touch.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => {
            setTouching(false);
            touch.current = null;
          }}
          onPointerUp={(e) => {
            const start = touch.current;
            if (!start || start.id !== e.pointerId) return;
            touch.current = null;
            setTouching(false);
            const dx = e.clientX - start.x,
              dy = e.clientY - start.y;
            suppressClick.current = Math.hypot(dx, dy) > 10;
            if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
          }}
          onClickCapture={(e) => {
            if (suppressClick.current && e.detail !== 0) {
              e.preventDefault();
              e.stopPropagation();
              suppressClick.current = false;
            }
          }}
        >
          {previous !== null && !reduced && (
            <Slide key={items[previous].href} item={items[previous]} leaving />
          )}
          <Slide key={current.href} item={current} leaving={false} />
        </Link>
        <div className="reel-controls">
          <span className="reel-count" aria-hidden="true">
            {count}
          </span>
          <div className="reel-progress" aria-hidden="true">
            <span key={index} style={{ animationDuration: interval + 'ms' }} />
          </div>
          <div className="reel-buttons">
            <button type="button" aria-label={labels.previous} onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            {!reduced && (
              <button
                type="button"
                className="reel-playback"
                aria-label={paused ? labels.resume : labels.pause}
                onClick={() => setPaused((v) => !v)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
            )}
            <button type="button" aria-label={labels.next} onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <span className="sr-only" aria-live={running ? 'off' : 'polite'} aria-atomic="true">
          {count}. {current.title}
        </span>
      </div>
    </section>
  );
}
