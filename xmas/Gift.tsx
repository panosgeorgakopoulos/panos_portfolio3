import React, { useRef, useState } from 'react';
import Me from './Me';
import { confetti } from './fx';
import { greeting } from './season';

const Gift: React.FC = () => {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const toggle = () => {
    if (!open && btn.current) { const r = btn.current.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height * 0.35); }
    setOpen(!open);
  };
  return (
    <div className="xmas-corner">
      <p className={`xmas-wish${open ? ' is-open' : ''}`} role="status">
        {open && <><b>{greeting()}!</b> Thanks for scrolling all the way down. Have a brilliant 2027.</>}
      </p>
      <Me />
      <button type="button" ref={btn} className={`xmas-gift${open ? ' is-open' : ''}`} onClick={toggle} aria-expanded={open} aria-label={open ? 'Close the gift' : 'Unwrap a gift from Panos'}>
        <svg viewBox="0 0 100 104" aria-hidden>
          <rect x="12" y="44" width="76" height="56" rx="5" fill="#2f7d4f" />
          <rect x="43" y="44" width="14" height="56" fill="#c6f432" />
          <g className="xmas-lid">
            <rect x="6" y="30" width="88" height="18" rx="4" fill="#38935e" />
            <rect x="42" y="30" width="16" height="18" fill="#d8ff58" />
            <path d="M50 30 C30 30 22 10 34 8 C44 6 49 20 50 30 C51 20 56 6 66 8 C78 10 70 30 50 30 Z" fill="none" stroke="#c6f432" strokeWidth="6" strokeLinejoin="round" />
          </g>
        </svg>
        <span>{open ? 'Wrap it up' : 'Open me'}</span>
      </button>
    </div>
  );
};
export default Gift;
