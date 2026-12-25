import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { startAnalytics } from './lib/analytics';
import { captureCard } from './xmas/season';

// Before anything can read the address: a card link's name must not reach analytics.
captureCard();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Sections reveal on scroll only when the browser can observe them and the visitor allows motion.
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('can-reveal');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Consent banner, analytics and Web Vitals load after the first render. No analytics cookie is set before consent.
startAnalytics('home');
