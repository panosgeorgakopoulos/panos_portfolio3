import React from 'react';

const COLORS = ['#ff5c5c', '#ffc857', '#c6f432', '#8fd8ff'];

// A string of bulbs swagged along the bottom edge of the navbar.
const FairyLights: React.FC<{ w: number; h: number }> = ({ w, h }) => {
  const x0 = h / 2, span = w - h, n = Math.max(3, Math.round(span / 62)), step = span / n, sag = 13;
  let wire = `M${x0} 0`;
  const bulbs: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * step;
    wire += ` Q${x + step / 2} ${sag * 2} ${x + step} 0`;
    for (const u of [0.22, 0.5, 0.78]) bulbs.push({ x: x + u * step, y: 4 * sag * u * (1 - u) });
  }
  return (
    <svg className="xmas-lights" width={w} height={34} viewBox={`0 0 ${w} 34`} aria-hidden>
      <path d={wire} fill="none" stroke="#3d5a45" strokeWidth="1.5" />
      {bulbs.map((b, i) => (
        <g key={i} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`}>
          <rect x="-1.5" y="-1" width="3" height="3.5" rx="0.8" fill="#56705d" />
          <path className="xmas-bulb" d="M0 2 C3.6 3.5 3.2 8 0 10.5 C-3.2 8 -3.6 3.5 0 2 Z" fill={COLORS[i % 4]} style={{ color: COLORS[i % 4], animationDelay: `${-(i * 0.7) % 2.8}s` }} />
        </g>
      ))}
    </svg>
  );
};
export default FairyLights;
