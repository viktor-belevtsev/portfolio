export function ProjectIndexArt() {
  return (
    <svg viewBox="0 0 220 144" fill="none" aria-hidden="true">
      {[3, 2, 1, 0].map((i) => (
        <path
          key={i}
          transform={`translate(0 ${i * 16})`}
          d="M15 51Q8 48 15 45L103 6Q110 3 117 6L205 45Q212 48 205 51L117 90Q110 93 103 90Z"
          fill="var(--surface)"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      ))}
    </svg>
  );
}

function Mark({ tool }: { tool: string }) {
  switch (tool) {
    case 'Next.js':
      return (
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="15" fill="currentColor" />
          <path
            d="M10 23V9L24 28M22 9V20"
            stroke="var(--surface-muted)"
            strokeWidth="2"
            fill="none"
          />
        </svg>
      );
    case 'React':
      return (
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="3" fill="currentColor" />
          {[0, 60, 120].map((a) => (
            <ellipse
              key={a}
              transform={`rotate(${a} 16 16)`}
              cx="16"
              cy="16"
              rx="15"
              ry="5.7"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            />
          ))}
        </svg>
      );
    case 'TypeScript':
      return <b aria-hidden="true">TS</b>;
    case 'Tailwind CSS':
      return (
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <path
            fill="currentColor"
            d="M1 16q3-10 11-5c4 3 5 7 12 4q-3 10-11 5c-4-3-5-7-12-4M8 8Q11-2 19 3c4 3 5 7 12 4q-3 10-11 5C16 9 15 5 8 8"
            transform="translate(0 4)"
          />
        </svg>
      );
    case 'Git':
      return (
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <rect
            x="5"
            y="5"
            width="22"
            height="22"
            rx="2"
            transform="rotate(45 16 16)"
            fill="currentColor"
          />
          <path stroke="var(--surface-muted)" strokeWidth="2" d="M9 6L22 19 M15 12V23" />
          {[
            [15, 12],
            [22, 19],
            [15, 23],
          ].map(([x, y]) => (
            <circle key={y} cx={x} cy={y} r="2.7" fill="var(--surface-muted)" />
          ))}
        </svg>
      );
    default:
      return null;
  }
}

const primary = ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'MDX', 'Git'];
export function SiteStack({
  tools = primary,
  expanded = false,
}: {
  tools?: string[];
  expanded?: boolean;
}) {
  return (
    <ul className={expanded ? 'stack-list' : 'site-stack'}>
      {(expanded ? tools : tools.slice(0, 6)).map((tool) => (
        <li key={tool} title={tool}>
          <Mark tool={tool} />
          <span
            className={
              !expanded && primary.includes(tool) && tool !== 'MDX' ? 'sr-only' : undefined
            }
          >
            {tool}
          </span>
        </li>
      ))}
    </ul>
  );
}
