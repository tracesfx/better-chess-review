// Our own piece set, drawn from scratch as flat SVG.

import type { CSSProperties, ReactNode } from 'react';

const COLORS = {
  w: { fill: '#f8f7f2', line: '#46433f', shade: '#00000017', detail: '#46433f' },
  b: { fill: '#57534f', line: '#242220', shade: '#00000038', detail: '#d9d6d0' },
};

const BASE = 'M24 91 V85 Q24 79 31 78 H69 Q76 79 76 85 V91 Z';

/** Outline of each piece above its base, and details drawn on top. */
const SHAPES: Record<string, { body: string; details?: (color: string) => ReactNode }> = {
  p: {
    body: 'M32 78 C33 68 43 62 43 50 H37 Q34 45 40 43 C34 38 33 29 39 23 C45 17 55 17 61 23 C67 29 66 38 60 43 Q66 45 63 50 H57 C57 62 67 68 68 78 Z',
  },
  r: {
    body: 'M31 78 L35 45 L28 39 V20 H38 V28 H45 V20 H55 V28 H62 V20 H72 V39 L65 45 L69 78 Z',
    details: (c) => <path d="M35 45 H65" stroke={c} strokeWidth="2.5" />,
  },
  n: {
    body: 'M33 78 C32 65 41 60 47 51 C40 53 36 56 31 60 C25 63 18 57 21 50 L34 34 C36 27 40 23 46 21 L47 10 L56 19 C70 23 77 36 76 51 C75 63 68 68 68 78 Z',
    details: (c) => (
      <>
        <circle cx="43" cy="34" r="3.4" fill={c} />
        <path d="M57 26 C66 33 69 43 66 55" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  },
  b: {
    body: 'M34 78 C35 70 42 67 43 61 H37 Q33 56 39 53 C30 43 36 30 46 22 C42 19 43 11 50 11 C57 11 58 19 54 22 C64 30 70 43 61 53 Q67 56 63 61 H57 C58 67 65 70 66 78 Z',
    details: (c) => <path d="M57 30 L47 43" stroke={c} strokeWidth="3.5" strokeLinecap="round" />,
  },
  q: {
    body: 'M32 78 L35 62 L19 29 L35 44 L36 21 L45 42 L50 16 L55 42 L64 21 L65 44 L81 29 L65 62 L68 78 Z',
    details: (c) => <path d="M35 62 Q50 57 65 62" fill="none" stroke={c} strokeWidth="2.5" />,
  },
  k: {
    body: 'M32 78 L35 63 C20 52 20 35 33 32 C40 30 46 34 46 36 V28 H45 V23 H38 V15 H45 V8 H55 V15 H62 V23 H55 V28 H54 V36 C54 34 60 30 67 32 C80 35 80 52 65 63 L68 78 Z',
    details: (c) => <path d="M35 63 Q50 57 65 63" fill="none" stroke={c} strokeWidth="2.5" />,
  },
};

const BALLS: [number, number][] = [[19, 27], [36, 19], [50, 14], [64, 19], [81, 27]];

export function Piece({
  type,
  color,
  className = 'piece',
  style,
}: {
  type: string;
  color: 'w' | 'b';
  className?: string;
  style?: CSSProperties;
}) {
  const c = COLORS[color];
  const shape = SHAPES[type];
  const clip = `shade-${type}`;
  const outline = { fill: c.fill, stroke: c.line, strokeWidth: 3, strokeLinejoin: 'round' as const };
  return (
    <svg className={className} style={style} viewBox="0 0 100 100" aria-label={`${color}${type}`}>
      <clipPath id={clip}>
        <path d={shape.body} />
        <path d={BASE} />
      </clipPath>
      <path d={shape.body} {...outline} />
      <path d={BASE} {...outline} />
      {type === 'q' && BALLS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" {...outline} />)}
      <rect x="55" y="0" width="45" height="100" fill={c.shade} clipPath={`url(#${clip})`} />
      {shape.details?.(c.detail)}
    </svg>
  );
}
