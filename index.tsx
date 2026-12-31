import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { startAnalytics } from './lib/analytics';
import { forwardCard } from './xmas/season';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Sections reveal on scroll only when the browser can observe them and the visitor allows motion.
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('can-reveal');
}

// An old card link goes on to the card, with nothing of the site on the screen and its name out of reach of analytics.
if (!forwardCard()) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  // Consent banner, analytics and Web Vitals load after the first render. No analytics cookie is set before consent.
  startAnalytics('home');
}
window.addEventListener('hashchange', forwardCard);
