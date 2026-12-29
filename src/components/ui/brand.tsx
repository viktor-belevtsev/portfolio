// Official Intertwined VB contour. The adaptive favicon uses the same path.
export const monogram =
  'M1 11h10l8.4 27L30 11h18q13 0 13 10.1 0 7.6-7.9 10.1 6.3 2.2 6.3 8.4Q59.4 53 42 53H14Zm35.8 8.5L33.4 28h10.5q7 0 7-5 0-3.5-5-3.5Zm-6.7 17L27 44.5h15q7 0 7-4.8 0-3.2-5.3-3.2Z';

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="currentColor"
    >
      <path fillRule="evenodd" d={monogram} />
    </svg>
  );
}
