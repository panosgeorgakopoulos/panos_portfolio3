import React, { useEffect } from 'react';
import { Snowflake } from 'lucide-react';
import Card from './Card';
import Snow from './Snow';
import { captureCard, dismissCard, setXmas, useCard, useXmas } from './season';
import './xmas.css';

const Xmas: React.FC = () => {
  const on = useXmas();
  const card = useCard();
  useEffect(() => {
    window.addEventListener('hashchange', captureCard);
    return () => window.removeEventListener('hashchange', captureCard);
  }, []);
  return (
    <>
      {on && card === null && <Snow />}
      <button type="button" className="xmas-switch" role="switch" aria-checked={on} aria-label="Holiday decorations" title={on ? 'Turn the decorations off' : 'Turn the decorations on'} onClick={() => setXmas(!on)}>
        <Snowflake size={16} aria-hidden /><span>Let it snow</span><i aria-hidden />
      </button>
      {card !== null && <Card key={`${card.name}~${card.from}`} name={card.name} from={card.from} onClose={dismissCard} />}
    </>
  );
};
export default Xmas;
