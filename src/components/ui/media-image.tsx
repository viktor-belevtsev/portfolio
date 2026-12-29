'use client';

import Image, { type ImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { BrandAssembly, Skeleton } from './skeleton';

import { introKey } from '@/lib/storage';
const pendingThreshold = 240;

function firstIntro() {
  try {
    if (sessionStorage.getItem(introKey)) return false;
    sessionStorage.setItem(introKey, '1');
    return true;
  } catch {
    // When storage is unavailable, skip the optional intro.
    return false;
  }
}

type Props = Pick<ImageProps, 'width' | 'height' | 'sizes' | 'loading' | 'alt' | 'className'> & {
  src: string;
  fit?: 'cover' | 'contain';
  branded?: boolean;
  sourceSet?: string;
  avifSourceSet?: string;
};

export function MediaImage({ branded = false, ...image }: Props) {
  // A new source owns a new load lifecycle, including cached images and errors.
  return <Frame key={image.src} branded={branded} {...image} />;
}

function Frame({ branded, fit, sourceSet, avifSourceSet, ...image }: Props) {
  const ref = useRef<HTMLImageElement>(null);
  const [useFallback, setUseFallback] = useState(false);
  const [phase, setPhase] = useState<
    'idle' | 'brand' | 'pending' | 'crossfade' | 'revealed' | 'error'
  >('idle');
  useEffect(() => {
    if (!avifSourceSet) return;
    const img = ref.current!;
    // next/image reassigns src during hydration when onError is supplied.
    // Handle a pre-hydration failure without requesting the failed AVIF twice.
    function recover() {
      if (img.currentSrc.endsWith('.avif')) setUseFallback(true);
      else setPhase('error');
    }
    img.addEventListener('error', recover);
    if (img.complete && !img.naturalWidth) recover();
    return () => img.removeEventListener('error', recover);
  }, [avifSourceSet]);
  useEffect(() => {
    const img = ref.current!;
    if (img.complete) return;
    // Delay the indicator only. Neither networking nor rendering waits for it.
    const timer = window.setTimeout(() => {
      if (img.complete) return;
      const intro =
        branded &&
        window.matchMedia('(prefers-reduced-motion: no-preference)').matches &&
        firstIntro();
      setPhase(intro ? 'brand' : 'pending');
    }, pendingThreshold);
    return () => window.clearTimeout(timer);
  }, [branded]);
  const pending = phase === 'brand' || phase === 'pending';
  const fading = phase === 'crossfade';
  const photo = (
    <Image
      unoptimized={!!sourceSet}
      {...image}
      alt={image.alt}
      ref={ref}
      aria-busy={pending || undefined}
      // next/image calls onLoad after decoding. Keep the existing assembly over the ready image.
      onLoad={() =>
        setPhase((current) => {
          if (current === 'brand') return 'crossfade';
          return current === 'pending' ? 'revealed' : current;
        })
      }
      onError={avifSourceSet ? undefined : () => setPhase('error')}
    />
  );
  return (
    <span
      className="media-frame"
      data-fit={fit}
      data-phase={phase}
      onAnimationEnd={(event) => {
        if (fading && event.animationName === 'fade-loader') setPhase('idle');
      }}
    >
      {sourceSet ? (
        <picture>
          {avifSourceSet && !useFallback && (
            <source type="image/avif" srcSet={avifSourceSet} sizes={image.sizes} />
          )}
          <source srcSet={sourceSet} sizes={image.sizes} />
          {photo}
        </picture>
      ) : (
        photo
      )}
      {(branded || avifSourceSet) && (
        <span className="portrait-intro" aria-hidden="true">
          <BrandAssembly />
        </span>
      )}
      {(pending || fading) && <Skeleton branded={phase === 'brand' || fading} />}
    </span>
  );
}
