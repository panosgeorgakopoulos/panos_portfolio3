/// <reference types="vite/client" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cardLink, greeting, still } from './season';
import { mount, type Words } from './globe/card';
import './card.css';

/** What a card says: in the language of the name it is for, signed by whoever sends it. */
const wordsFor = (name: string, from: string): Words => {
  const greek = /\p{Script=Greek}/u.test(name);
  return {
    name, greek, hello: greeting(greek), forwarded: !!from,
    message: greek ? 'Σου εύχομαι υγεία, αγαπημένους ανθρώπους γύρω σου και πολλές αφορμές για γιορτή. Να έχεις ένα υπέροχο 2027!' : 'I hope 2027 brings you good health, good people and plenty of reasons to celebrate. Have a brilliant year!',
    sign: from || (greek ? 'Πάνος' : 'Panos'),
  };
};

// A snow globe with the recipient's name in it. globe/ builds and draws it; this opens it over the site and closes it.
const Card: React.FC<{ name: string; from: string; onClose: () => void }> = ({ name, from, onClose }) => {
  const dlg = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState(false);
  const greek = /\p{Script=Greek}/u.test(name);

  const leave = useCallback(() => {
    if (still()) { onClose(); return; }
    setLeaving(true);
    window.setTimeout(onClose, 520);
  }, [onClose]);

  useEffect(() => {
    const d = dlg.current!;
    if (!d.open) { d.showModal(); d.focus(); }
    const unmount = mount(d, wordsFor(name, from), {
      base: '/xmas/globe/',
      onLeave: leave,
      link: cardLink,
      words: wordsFor,
      // Fetch the site's 3D hero while the scene rests, so it is ready when the card closes.
      onRest: () => { import('../components/Neural3D').catch(() => {}); },
    });
    return () => { unmount(); d.close(); };
    // The words are fixed for the life of a card: Xmas.tsx mounts a new one per name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <dialog ref={dlg} tabIndex={-1} className={`xc${leaving ? ' is-leaving' : ''}`} aria-labelledby="xc-title" data-clarity-mask="true" lang={greek ? 'el' : 'en'}
      onCancel={e => { e.preventDefault(); leave(); }} />
  );
};
export default Card;
