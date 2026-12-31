import React from 'react';
import { Snowflake } from 'lucide-react';
import Snow from './Snow';
import { setXmas, useXmas } from './season';
import './xmas.css';

const Xmas: React.FC = () => {
  const on = useXmas();
  return (
    <>
      {on && <Snow />}
      <button type="button" className="xmas-switch" role="switch" aria-checked={on} aria-label="Holiday decorations" title={on ? 'Turn the decorations off' : 'Turn the decorations on'} onClick={() => setXmas(!on)}>
        <Snowflake size={16} aria-hidden /><span>Let it snow</span><i aria-hidden />
      </button>
    </>
  );
};
export default Xmas;
