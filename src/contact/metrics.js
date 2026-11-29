export const demoMetricPreference = 'kopru-demo-metrics';

export function sendDemoMetric(type, path) {
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  void fetch('/.netlify/functions/demo-metrics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, path }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).catch(() => {});
}
