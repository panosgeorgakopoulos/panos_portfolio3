import React, { useEffect, useRef, useState } from 'react';
import { useXmas } from '../xmas/season';
import { snowTrail } from '../xmas/fx';

// A glass bot. Its outline fills as you scroll down and drains on the way back up; press it to return to the top.
const HEAD = 'M32 16 H44 A14 14 0 0 1 58 30 V46 A14 14 0 0 1 44 60 H20 A14 14 0 0 1 6 46 V30 A14 14 0 0 1 20 16 Z';

const BackToTop: React.FC = () => {
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(false);
  const progress = useRef<SVGPathElement>(null);
  const body = useRef<SVGSVGElement>(null);
  const xmas = useXmas();
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progress.current?.style.setProperty('stroke-dashoffset', String(1 - p));
      setShown(window.scrollY > window.innerHeight * 0.6);
      setDone(p > 0.985);
    };
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);

  const toTop = () => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    if (xmas && !still && !flying && body.current) {
      setFlying(true);
      snowTrail(body.current, 1100);
      window.setTimeout(() => setFlying(false), 1500);
    }
  };

  return (
    <button type="button" className={`bot${shown ? ' is-shown' : ''}${done ? ' is-done' : ''}${flying ? ' is-flying' : ''}`} onClick={toTop} aria-label="Back to top">
      <span className="bot-glass" aria-hidden />
      <svg ref={body} viewBox="0 0 64 64" width="64" height="64" aria-hidden>
        <line x1="32" y1="5" x2="32" y2="16" className="bot-antenna" />
        <circle cx="32" cy="5" r="3" className="bot-bulb" />
        <path d="M6 32 H2 V44 H6 M58 32 H62 V44 H58" className="bot-ears" />
        <path d={HEAD} className="bot-track" />
        <path d={HEAD} pathLength={1} ref={progress} className="bot-progress" />
        <rect x="15" y="27" width="34" height="20" rx="10" className="bot-visor" />
        <path d="M21 39 L25 34.5 L29 39 M35 39 L39 34.5 L43 39" className="bot-eyes" />
        {xmas && (
          <g className="bot-hat">
            <path d="M14 17 Q18 -4 38 -7 Q50 -8 55 4 Q47 1 44 5 Q48 10 49 17 Z" fill="#d6343c" />
            <path d="M44 5 Q40 8 41 16" stroke="#a5232b" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <rect x="10" y="13" width="44" height="8" rx="4" fill="#f4f6f8" />
            <circle cx="56" cy="6" r="5" fill="#f4f6f8" />
          </g>
        )}
      </svg>
    </button>
  );
};

export default BackToTop;
