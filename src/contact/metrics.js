export const demoMetricPreference = 'kopru-demo-metrics';

export function demoMetricsPermitted() {
  return navigator.doNotTrack !== '1' && navigator.globalPrivacyControl !== true;
}

export function sendDemoOpen(path) {
  if (!demoMetricsPermitted()) return;
  void fetch('/.netlify/functions/demo-metrics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'open', path }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).catch(() => {});
}
