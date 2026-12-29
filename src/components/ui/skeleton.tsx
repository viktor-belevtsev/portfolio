import { BrandMark } from './brand';

export function BrandAssembly({ pending = false }: { pending?: boolean }) {
  return (
    <span className={pending ? 'vb-assembly' : 'intro-mark'}>
      <BrandMark />
      <BrandMark />
      <BrandMark />
    </span>
  );
}

// The underlying image supplies the accessible name and reserves the final space.
export function Skeleton({ branded = false }: { branded?: boolean }) {
  return (
    <span className="media-skeleton" aria-hidden="true">
      {branded && <BrandAssembly pending />}
    </span>
  );
}
