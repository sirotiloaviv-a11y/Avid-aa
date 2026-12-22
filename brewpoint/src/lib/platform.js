// How the UI reaches the outside world. platform.browser.js is the stand-in
// used by the hosted preview.
export const platform = {
  preview: false,
  printLabel: 'Print receipt',

  async request({ method, path, query, body }) {
    const qs = new URLSearchParams(query).toString();
    const res = await fetch(path + (qs ? `?${qs}` : ''), {
      method,
      ...(method !== 'GET' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
    const text = await res.text();
    if (!/json/.test(res.headers.get('content-type') ?? '')) return { status: res.status, text };
    return { status: res.status, json: JSON.parse(text) };
  },

  /** Calls fn(topics) whenever any register changes orders or stock. */
  subscribe(fn) {
    const source = new EventSource('/api/events');
    let dropped = false;
    source.onmessage = (e) => fn(JSON.parse(e.data));
    source.onerror = () => { dropped = true; };
    source.onopen = () => { if (dropped) { dropped = false; fn(['orders', 'inventory']); } };
    return () => source.close();
  },

  async saveFile({ filename, text, type }) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  async printReceipt() {
    window.print();
  },
};
