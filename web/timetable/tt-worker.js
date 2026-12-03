// عامل المحرك: يحمّل نسخة المحرك (web/engine/vendor) ونموذج المنصة، ويجيب الصفحة.
// الرسائل: {id, type:'check'|'gen'|'eval', model, cells?, opt?} ← {id, type:'stage'|'round'|'done'|'error', ...}
/* global importScripts */
const V = self.location.search;
importScripts('../engine/vendor/fakesheet.js' + V, '../engine/vendor/adapter.js' + V, '../engine/vendor/reports.js' + V, '../engine/vendor/core.js' + V,
  'tt-vocab.js' + V, 'tt-model.js' + V, 'tt-run.js' + V);
Error.stackTraceLimit = 0;
let ready = null;
function boot() {
  if (!ready) ready = Promise.all(self.TTR.GAS_FILES.map((f) => fetch('../engine/vendor/gas/' + f + V).then((r) => { if (!r.ok) throw new Error('تعذّر تحميل المحرك: ' + f); return r.text(); })))
    .then((texts) => self.TTR.init(texts));
  return ready;
}
self.onmessage = async (e) => {
  const { id, type, model, cells, opt } = e.data;
  const post = (m) => self.postMessage(Object.assign({ id }, m));
  try {
    await boot();
    if (type === 'check') return post({ type: 'done', result: self.TTR.check(model) });
    if (type === 'eval') return post({ type: 'done', result: self.TTR.evaluate(model, cells) });
    if (type === 'gen') {
      const o = opt || {};
      const result = self.TTR.generate(model, { seed: o.seed || 1, force: !!o.force, deepUntil: o.deepMs ? Date.now() + o.deepMs : 0, itersPerRound: o.iters || 200000 },
        { onStage: (stage) => post({ type: 'stage', stage }), onRound: (r) => post({ type: 'round', round: r }) });
      return post({ type: 'done', result });
    }
    throw new Error('رسالة غير معروفة: ' + type);
  } catch (err) { post({ type: 'error', message: String((err && err.message) || err) }); }
};
