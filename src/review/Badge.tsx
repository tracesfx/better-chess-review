// Our own classification badges, drawn from scratch: a coloured disc with a white symbol.

import type { ReactNode } from 'react';
import { CLASSIFICATION_COLOR, CLASSIFICATION_LABEL, type Classification } from '../lib/analysis';

const line = (d: string, width = 13) => (
  <path d={d} fill="none" stroke="#fff" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);

const exclaim = (x: number) => (
  <g key={`e${x}`} fill="#fff">
    <path d={`M${x - 7} 23 Q${x - 7} 20 ${x - 4} 20 H${x + 4} Q${x + 7} 20 ${x + 7} 23 L${x + 5} 56 Q${x} 59 ${x - 5} 56 Z`} />
    <rect x={x - 6.5} y="65" width="13" height="13" rx="3" />
  </g>
);

/** A question mark centred on x; `s` narrows it so two marks fit side by side. */
const question = (x: number, s: number) => (
  <g key={`q${x}`}>
    {line(`M${x - 13 * s} 33 C${x - 7 * s} 20 ${x + 14 * s} 21 ${x + 13 * s} 35 C${x + 12 * s} 45 ${x} 44 ${x} 56`, 12)}
    <rect x={x - 6.5} y="65" width="13" height="13" rx="3" fill="#fff" />
  </g>
);

const solid = (d: string) => <path d={d} fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />;

const SYMBOL: Record<Classification, ReactNode> = {
  brilliant: [exclaim(37), exclaim(63)],
  great: exclaim(50),
  best: solid('M50 20 L58 40 L80 41 L63 55 L69 77 L50 65 L31 77 L37 55 L20 41 L42 40 Z'),
  excellent: (
    <g fill="#fff">
      <rect x="22" y="46" width="13" height="30" rx="3" />
      <path d="M39 47 C47 43 51 35 52 26 C53 19 64 21 64 30 Q64 36 61 43 H73 Q80 45 77 52 Q80 57 75 61 Q77 66 72 69 Q73 76 65 76 H51 L39 72 Z" />
    </g>
  ),
  good: line('M27 52 L43 67 L73 35'),
  book: (
    <g fill="#fff">
      <path d="M21 29 Q36 25 47 34 V75 Q36 68 21 70 Z" />
      <path d="M79 29 Q64 25 53 34 V75 Q64 68 79 70 Z" />
    </g>
  ),
  forced: solid('M23 42 H49 V25 L79 50 L49 75 V58 H23 Z'),
  inaccuracy: [question(36, 0.8), exclaim(67)],
  mistake: question(50, 1.25),
  miss: line('M33 33 L67 67 M67 33 L33 67'),
  blunder: [question(34, 0.8), question(66, 0.8)],
};

export function Badge({ type, className = 'badge' }: { type: Classification; className?: string }) {
  const color = CLASSIFICATION_COLOR[type];
  return (
    <svg className={className} viewBox="0 0 100 104" role="img" aria-label={CLASSIFICATION_LABEL[type]}>
      <circle cx="50" cy="54" r="47" fill={color} />
      <circle cx="50" cy="54" r="47" fill="#000" opacity="0.4" />
      <circle cx="50" cy="49" r="47" fill={color} />
      <path d="M12 31 A43 43 0 0 1 62 8" fill="none" stroke="#fff" strokeOpacity="0.3" strokeWidth="4" strokeLinecap="round" />
      <g transform="translate(0 4)" opacity="0.25" style={{ filter: 'brightness(0)' }}>{SYMBOL[type]}</g>
      {SYMBOL[type]}
    </svg>
  );
}
