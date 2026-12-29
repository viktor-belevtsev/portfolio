// A static study in overlapping ellipses, rendered entirely on the server.
export function PreviewArt() {
  return (
    <svg className="preview-art" viewBox="-210 -210 420 420" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.15" transform="rotate(-28) scale(1 .88)">
        {Array.from({ length: 88 }, (_, index) => {
          const angle = (index * 360) / 88;
          const wave = Math.sin((angle * Math.PI) / 90);
          return (
            <ellipse
              key={index}
              cx="108"
              rx={64 + 14 * wave}
              ry="98"
              transform={`rotate(${angle}) rotate(${32 * wave} 108 0)`}
            />
          );
        })}
      </g>
    </svg>
  );
}
