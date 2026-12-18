// Core Web Vitals (LCP, INP, CLS) plus FCP and TTFB, each reported once when final.
// The attribution build names the element responsible, so a slow LCP or a shift can be traced.
import { onCLS, onFCP, onINP, onLCP, onTTFB, type MetricWithAttribution } from 'web-vitals/attribution';
import { track } from './index';

function targetOf(m: MetricWithAttribution): string | undefined {
  const a = m.attribution as { target?: string; interactionTarget?: string; largestShiftTarget?: string };
  return a.target || a.interactionTarget || a.largestShiftTarget || undefined;
}

function send(m: MetricWithAttribution) {
  // CLS is a unitless score; scale it so GA4's integer `value` keeps three decimals.
  const scale = m.name === 'CLS' ? 1000 : 1;
  track('web_vitals', {
    metric_name: m.name,
    metric_value: Math.round(m.value * scale) / scale,
    metric_delta: Math.round(m.delta * scale) / scale,
    metric_rating: m.rating,
    metric_id: m.id,
    debug_target: targetOf(m),
    value: Math.round(m.delta * scale),
  });
}

export function startVitals() {
  onLCP(send);
  onINP(send);
  onCLS(send);
  onFCP(send);
  onTTFB(send);
}
