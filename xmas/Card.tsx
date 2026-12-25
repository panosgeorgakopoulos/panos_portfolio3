import React, { useCallback, useEffect, useRef, useState } from 'react';
import { greeting, still } from './season';
import { runStage } from './stage';
import './card.css';

// A sealed envelope with the visitor's name. It opens by itself or on a tap: seal, flap, card out, unfold, pop-up scene.
// Every moving part animates transform or opacity only; card.css holds the timeline.
const TREE: [number, number, string][] = [[100, 62, '#ffc857'], [72, 104, '#8fd8ff'], [128, 104, '#ff5c5c'], [50, 150, '#c6f432'], [100, 150, '#f4f6f8'], [150, 150, '#ffc857'], [32, 200, '#ff5c5c'], [78, 200, '#ffc857'], [122, 200, '#8fd8ff'], [168, 200, '#c6f432']];

const Letters: React.FC<{ text: string; from?: number }> = ({ text, from = 0 }) => {
  let n = from;
  return <>{text.split(' ').map((word, w) => (
    <React.Fragment key={w}>{w > 0 && ' '}<span className="xc-word">{Array.from(word).map((c, i) => <span key={i} style={{ ['--i' as string]: n++ }}>{c}</span>)}</span></React.Fragment>
  ))}</>;
};

const Card: React.FC<{ name: string; onClose: () => void }> = ({ name, onClose }) => {
  const dlg = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof runStage> | null>(null);
  const [run, setRun] = useState(0); // bumping it remounts the pieces, which replays the sequence
  const [open, setOpen] = useState(still);
  const [leaving, setLeaving] = useState(false);
  const greek = /\p{Script=Greek}/u.test(name);
  const t = (en: string, el: string) => (greek ? el : en);
  const hello = greeting(greek);

  useEffect(() => {
    const d = dlg.current!;
    if (!d.open) { d.showModal(); d.focus(); }
    if (!still()) stage.current = runStage(canvas.current!, tilt.current!);
    return () => { stage.current?.stop(); stage.current = null; d.close(); };
  }, []);
  useEffect(() => {
    if (open) {
      if (still()) return;
      const burst = window.setTimeout(() => stage.current?.burst(), 2750);
      // Fetch the site's 3D hero once the card has settled, so it is ready when the card closes.
      const warm = window.setTimeout(() => { import('../components/Neural3D').catch(() => {}); }, 6500);
      return () => { window.clearTimeout(burst); window.clearTimeout(warm); };
    }
    const auto = window.setTimeout(() => setOpen(true), 3800);
    return () => window.clearTimeout(auto);
  }, [open, run]);

  const leave = useCallback(() => {
    if (still()) { onClose(); return; }
    setLeaving(true);
    window.setTimeout(onClose, 520);
  }, [onClose]);

  return (
    <dialog ref={dlg} tabIndex={-1} className={`xc${open ? ' is-open' : ''}${leaving ? ' is-leaving' : ''}`} aria-label={`${hello}${name ? `, ${name}` : ''}!`} lang={greek ? 'el' : 'en'}
      onCancel={e => { e.preventDefault(); leave(); }}>
      <canvas ref={canvas} className="xc-air" aria-hidden />
      <div className="xc-cam">
        <div className="xc-tilt" ref={tilt}>
          <div className="xc-stage" key={run}>
            <div className="xc-env xc-back" aria-hidden />
            <div className="xc-card">
              <div className="xc-text">
                <h2 aria-label={`${hello}${name ? `, ${name}` : ''}!`}><span aria-hidden><Letters text={name ? `${hello},` : `${hello}!`} />{name && <><br /><b><Letters text={`${name}!`} from={hello.length + 3} /></b></>}</span></h2>
                <p>{t('I hope these days bring you rest, good food and the people you love. Have a brilliant 2027!', 'Σου εύχομαι ξεκούραση, καλό φαγητό και αγαπημένους ανθρώπους γύρω σου. Να έχεις ένα υπέροχο 2027!')}</p>
                <p className="xc-sign">{t('Panos', 'Πάνος')}</p>
                <div className="xc-actions">
                  <button type="button" className="btn btn-signal" onClick={leave}>{t('Visit my site', 'Δες το site μου')}</button>
                  {!still() && <button type="button" className="xc-again" onClick={() => { setOpen(false); setRun(run + 1); }}>{t('Play again', 'Ξανά')}</button>}
                </div>
              </div>
              <div className="xc-top" aria-hidden>
                <div className="xc-sky">
                  <svg viewBox="0 0 400 300" preserveAspectRatio="none">
                    <circle cx="322" cy="62" r="27" fill="#f4eccb" />
                    {[[40, 40], [88, 84], [150, 34], [210, 70], [262, 30], [372, 118], [30, 130], [186, 120], [280, 128], [120, 150]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.6 : 2.4} fill="#e9f2f4" />)}
                    <path d="M0 236 Q70 176 150 214 T310 196 T400 214 V300 H0 Z" fill="#23555a" />
                    <path d="M0 262 Q100 214 210 246 T400 238 V300 H0 Z" fill="#3b7478" />
                  </svg>
                </div>
                <div className="xc-cover"><i /><b /><i /></div>
              </div>
              <div className="xc-pop xc-pop-tree" aria-hidden>
                <svg viewBox="0 0 200 236">
                  <path d="M92 196 H108 V236 H92 Z" fill="#6b4632" />
                  <path d="M100 24 L144 92 H124 L166 146 H142 L190 208 H10 L58 146 H34 L76 92 H56 Z" fill="#1c7a50" />
                  <path d="M100 24 L144 92 H124 L166 146 H142 L190 208 H100 Z" fill="#166542" />
                  <path d="M100 62 L72 104 L50 150 L32 200 M100 62 L128 104 L150 150 L168 200 M72 104 L100 150 L78 200 M128 104 L100 150 L122 200 M50 150 L78 200 M150 150 L122 200 M72 104 H128 M50 150 H150 M32 200 H168" fill="none" stroke="#f4f6f8" strokeOpacity="0.6" strokeWidth="2" />
                </svg>
                {TREE.map(([x, y, c], i) => <i key={i} className="xc-light" style={{ left: `${x / 2}%`, top: `${y / 2.36}%`, background: c, ['--i' as string]: i }} />)}
                <svg className="xc-star" viewBox="0 0 48 46"><path d="M24 0 L30.5 15 L47 16.5 L34.5 27.5 L38.5 44 L24 35 L9.5 44 L13.5 27.5 L1 16.5 L17.5 15 Z" fill="#c6f432" /></svg>
              </div>
              <div className="xc-pop xc-pop-me"><img src="/xmas/panos.webp" width={811} height={1290} alt="" decoding="async" /></div>
              <div className="xc-pop xc-pop-snow" aria-hidden><svg viewBox="0 0 400 54" preserveAspectRatio="none"><path d="M0 44 C0 24 16 14 44 14 C76 14 84 24 116 22 C156 20 170 6 212 8 C250 10 262 24 296 22 C326 20 334 8 362 10 C388 12 400 24 400 44 C400 51 394 54 386 54 H14 C6 54 0 51 0 44 Z" fill="#f4f6f8" /></svg></div>
            </div>
            <button type="button" className="xc-env xc-front" onClick={() => setOpen(true)} disabled={open} aria-label={t('Open your card', 'Άνοιξε την κάρτα σου')}>
              <span className="xc-pocket"><i /></span>
              <span className="xc-to"><small>{t('For', 'Για')}</small><strong style={{ fontSize: name.length > 20 ? '2em' : name.length > 11 ? '2.7em' : undefined }}>{name || t('you', 'εσένα')}</strong></span>
            </button>
            <div className="xc-env xc-flap" aria-hidden><i /><b /></div>
            <div className="xc-env xc-seal" aria-hidden><svg viewBox="0 0 64 64"><path d="M32 3 Q40 1 45 7 Q54 8 56 17 Q63 23 60 32 Q63 41 56 47 Q54 56 45 57 Q40 63 32 61 Q23 63 18 57 Q9 56 8 47 Q1 41 4 32 Q1 23 8 17 Q9 8 18 7 Q23 1 32 3 Z" fill="#c6f432" /><circle cx="32" cy="32" r="20" fill="none" stroke="#8fb51c" strokeWidth="2" /><path d="M23 24 L33 32 L23 40 M33 32 H42" fill="none" stroke="#2c3a05" strokeWidth="2.5" /><g fill="#2c3a05"><circle cx="23" cy="24" r="3.5" /><circle cx="23" cy="40" r="3.5" /><circle cx="33" cy="32" r="4" /><circle cx="43" cy="32" r="4.5" /></g></svg></div>
          </div>
        </div>
      </div>
      <p className="xc-hint" aria-hidden>{t('Tap to open', 'Πάτα για να ανοίξει')}</p>
    </dialog>
  );
};
export default Card;
