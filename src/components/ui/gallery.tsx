'use client';
import { useId, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { MediaImage } from './media-image';

type Slide = { width: number; height: number; src: string; alt: string; caption?: string };
type Labels = Record<
  'open' | 'close' | 'prev' | 'next' | 'zoom' | 'loading' | 'failed' | 'retry',
  string
>;
export function Gallery({ slides, labels }: { slides: Slide[]; labels: Labels }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading');
  const opener = useRef<HTMLAnchorElement>(null);
  const slide = index === null ? null : slides[index];
  function show(next: number) {
    // A slide change removes the current stage, including any focused retry control.
    if (ref.current?.querySelector('.viewer-stage:focus-within'))
      ref.current.querySelector('button')?.focus();
    setZoom(false);
    setPhase('loading');
    setIndex((next + slides.length) % slides.length);
  }
  return (
    <div className="gallery-grid">
      {slides.map(({ caption, ...image }, i) => (
        <figure key={i}>
          <a
            href={image.src}
            aria-label={labels.open + ' ' + (i + 1) + ' · ' + image.alt}
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              opener.current = event.currentTarget;
              show(i);
              ref.current?.showModal();
            }}
          >
            <MediaImage
              {...image}
              alt={image.alt}
              sizes="(max-width:760px) 100vw, (max-width:1200px) 50vw,560px"
            />
          </a>
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      ))}
      <dialog
        ref={ref}
        className="ui-dialog viewer"
        aria-label={labels.open}
        aria-describedby={title}
        onClose={() => {
          setIndex(null);
          opener.current?.focus({ preventScroll: true });
        }}
        onKeyDown={(e) => {
          if (slides.length > 1 && !zoom && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
            e.preventDefault();
            show((index ?? 0) + (e.key === 'ArrowRight' ? 1 : -1));
          }
        }}
      >
        <div className="viewer-bar">
          <button aria-label={labels.close} onClick={() => ref.current?.close()}>
            <X />
          </button>
          {slides.length > 1 && (
            <button aria-label={labels.prev} onClick={() => show((index ?? 0) - 1)}>
              <ArrowLeft />
            </button>
          )}
          <span aria-live="polite">
            {(index ?? 0) + 1} / {slides.length}
          </span>
          {slides.length > 1 && (
            <button aria-label={labels.next} onClick={() => show((index ?? 0) + 1)}>
              <ArrowRight />
            </button>
          )}
          <button aria-label={labels.zoom} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            {zoom ? <ZoomOut /> : <ZoomIn />}
          </button>
        </div>
        {slide && (
          <div
            className="viewer-stage"
            key={index}
            data-zoom={zoom}
            tabIndex={0}
            role="region"
            aria-label={slide.alt}
            onTouchStart={(e) => {
              const t = e.touches[0];
              touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              const start = touch.current;
              touch.current = null;
              if (!start || zoom || slides.length < 2) return;
              const t = e.changedTouches[0],
                dx = t.clientX - start.x;
              if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(t.clientY - start.y))
                show((index ?? 0) + (dx < 0 ? 1 : -1));
            }}
          >
            {phase === 'loading' && <span role="status">{labels.loading}</span>}
            {phase === 'failed' ? (
              <div role="alert">
                {labels.failed}{' '}
                <button
                  className="ui-link"
                  onClick={(event) => {
                    event.currentTarget.closest<HTMLElement>('.viewer-stage')?.focus();
                    setPhase('loading');
                  }}
                >
                  {labels.retry}
                </button>
              </div>
            ) : (
              <Image
                unoptimized
                loading="eager"
                src={slide.src}
                width={slide.width}
                height={slide.height}
                alt={slide.alt}
                onLoad={() => setPhase('ready')}
                onError={() => setPhase('failed')}
              />
            )}
          </div>
        )}
        <p id={title} aria-live="polite">
          {slide?.caption || slide?.alt}
        </p>
      </dialog>
    </div>
  );
}
