// التوليد: فحص البيانات، ثم «توليد سريع» (البناء والإصلاح) أو «توليد عميق» (عدة عمّال ببذور مختلفة، تحسين حتى المهلة، والأقل ثمنًا يفوز).
// TU.engine: واجهة العمّال لبقية الشاشات (check، evaluate).
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const VER = '?v=' + (document.currentScript && document.currentScript.src.split('v=')[1] || '1');
  const plain = (x) => JSON.parse(JSON.stringify(x));
  const modelForEngine = () => { const m = plain(M()); delete m.result; delete m.log; return m; };

  function run(type, payload, onMsg) {
    return new Promise((resolve, reject) => {
      const w = new Worker('tt-worker.js' + VER);
      const id = Math.random().toString(36).slice(2);
      w.onmessage = (e) => { const d = e.data; if (d.type === 'done') { w.terminate(); resolve(d.result); } else if (d.type === 'error') { w.terminate(); reject(new Error(d.message)); } else if (onMsg) onMsg(d); };
      w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'تعطّل العامل')); };
      w.postMessage(Object.assign({ id, type }, payload));
      if (onMsg) onMsg({ type: 'worker', w });
    });
  }
  TU.engine = {
    check: (m) => run('check', { model: modelForEngine(m) }),
    evaluate: (cells) => run('eval', { model: modelForEngine(), cells }),
  };

  const STAGE = { load: 'قراءة البيانات', feasibility: 'فحص الجدوى', build: 'البناء', repair: 'الإصلاح', deep: 'التحسين العميق' };
  let job = null; // { workers:[], start, kind, minutes, status:[], best }

  async function generate(kind, minutes, force) {
    const m = modelForEngine();
    const v = TTM.validate(m); if (!v.ok) { U.toast('البيانات ناقصة: راجع رسائل «التوليد»'); return; }
    const cores = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
    const n = kind === 'deep' ? cores : 1;
    const deepMs = kind === 'deep' ? minutes * 60000 : 0;
    U.S.lastBlocked = null; U.S.genError = null;
    job = { kind, minutes, start: Date.now(), workers: [], status: Array.from({ length: n }, () => ({ stage: 'تحميل المحرك', rounds: 0, best: null })), results: [] };
    U.render();
    const tasks = [];
    for (let i = 0; i < n; i++) {
      tasks.push(run('gen', { model: m, opt: { seed: i + 1, deepMs, force } }, (d) => {
        if (d.type === 'worker') { job.workers.push(d.w); return; }
        const s = job.status[i];
        if (d.type === 'stage') s.stage = STAGE[d.stage] || d.stage;
        if (d.type === 'round') { s.rounds++; s.best = d.round.best; }
        paintProgress();
      }).then((r) => { job.results[i] = r; job.status[i].stage = r.ok ? 'انتهى: ' + r.total : 'أوقفه فحص الجدوى'; paintProgress(); return r; }));
    }
    let res;
    try { res = await Promise.all(tasks); } catch (e) { if (job) { for (const w of job.workers) w.terminate(); job = null; U.S.genError = String(e.message || e); U.render(); } return; }
    if (!job) return; // أُلغي
    const ok = res.filter((r) => r && r.ok);
    if (!ok.length) { job = null; U.S.lastBlocked = (res[0] && res[0].feas) || {}; U.render(); return; }
    const best = ok.sort((a, b) => a.total - b.total)[0];
    const mm = M();
    if (mm.result && mm.result.cells) mm.history = [{ at: mm.result.at, total: mm.result.total, label: mm.result.label }].concat(mm.history || []).slice(0, 10);
    mm.result = { cells: best.cells, total: best.total, breaks: best.breaks, soft: best.soft, placed: best.placed, summary: best.summary, records: best.records, fairness: best.fairness, load: best.load,
      at: new Date().toISOString(), seed: best.seed, label: kind === 'deep' ? 'عميق ' + minutes + ' د' : 'سريع', candidates: ok.map((r) => r.total), meetingLabels: best.meetingLabels, base: best.total };
    mm.log = [];
    const archived = U.arch.add(mm, mm.result.label);
    job = null; U.change(); U.save(); U.toast(archived ? 'وُلّد الجدول وحُفظ ✓ وفي أرشيف المدرسة' : 'وُلّد الجدول وحُفظ، لكن تعذّر حفظه في الأرشيف (المساحة ممتلئة؟)');
    U.go('tables');
  }
  function cancel() { if (!job) return; for (const w of job.workers) w.terminate(); job = null; U.render(); U.toast('أُلغي التوليد'); }

  let progressBox = null;
  function paintProgress() {
    if (!progressBox || !job) return;
    const el = (Date.now() - job.start) / 1000;
    const total = job.kind === 'deep' ? job.minutes * 60 : 0;
    progressBox.replaceChildren(
      total ? h('div', { class: 'progress' }, h('i', { style: 'width:' + Math.min(100, el / (total + 30) * 100) + '%' })) : null,
      h('p', { class: 'desc' }, 'مضى ' + Math.round(el) + ' ث' + (total ? ' من نحو ' + Math.round(total + 30) + ' ث' : '')),
      h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'العامل'), h('th', {}, 'المرحلة'), h('th', {}, 'جولات التحسين'), h('th', {}, 'أفضل ثمن'))),
        h('tbody', {}, job.status.map((s, i) => h('tr', {}, h('td', {}, i + 1), h('td', {}, s.stage), h('td', {}, s.rounds), h('td', {}, s.best == null ? '—' : s.best))))));
  }
  setInterval(() => { if (job && progressBox && document.body.contains(progressBox)) paintProgress(); }, 1000);

  U.addTab('gen', 'التوليد', (v) => {
    const m = M(); const val = TTM.validate(m);
    if (job) {
      progressBox = h('div');
      v.append(U.card('يولّد الآن…', h('p', { class: 'lead' }, 'التوليد يجري في هذا المتصفح. لا تغلق الصفحة.'), progressBox, h('div', { class: 'row' }, h('button', { type: 'button', class: 'danger', onclick: cancel }, 'إلغاء'))));
      paintProgress();
      return;
    }
    const opt = U.S.genOpt = U.S.genOpt || { minutes: 3 };
    if (val.ok && !m.result) v.append(h('div', { class: 'wzready' }, h('b', {}, 'كل شيء جاهز.'), ' اضغط «توليد سريع»: دقيقة أو أقل، ويبقى الجدول قابلًا للتعديل بعده.'));
    v.append(U.card('توليد الجدول',
      h('p', { class: 'lead' }, 'المحرك نفسه الذي في شيت «نظام الجدول المدرسي»: يبني الجدول، ثم يصلح كسوره، ثم يحسّنه. يجري في المتصفح، ولا تخرج البيانات من الجهاز.'),
      U.msgs(val.err, val.warn.slice(0, 8)),
      h('div', { class: 'row' },
        h('button', { type: 'button', disabled: !val.ok, onclick: () => generate('fast', 0) }, 'توليد سريع'),
        h('span', { class: 'desc' }, 'البناء والإصلاح فقط (دقيقة أو أقل).')),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'warn', disabled: !val.ok, onclick: () => generate('deep', TTM.num(opt.minutes, 3)) }, 'توليد عميق'),
        h('span', {}, 'مدة التحسين:'), U.select(opt, 'minutes', [[1, 'دقيقة'], [3, '3 دقائق'], [10, '10 دقائق'], [30, '30 دقيقة']], { blank: false }),
        h('span', { class: 'desc' }, 'عدة محاولات متوازية ببذور مختلفة، والأقل ثمنًا يُعتمد.')),
      U.S.genError ? U.msgs(['تعذّر التوليد: ' + U.S.genError]) : null,
      U.S.lastBlocked ? blockedCard(U.S.lastBlocked) : null));
    if (m.result) {
      const r = m.result;
      v.append(U.card('الجدول الحالي',
        h('div', {}, stat(r.total, 'الثمن (أقل = أفضل)'), stat(r.placed, 'حصة موضوعة'), stat(r.breaks, 'ثمن الكسور'), stat(r.soft, 'ثمن الجودة'), stat((m.log || []).length, 'تبديل يدوي')),
        h('p', { class: 'desc' }, 'وُلّد ' + new Date(r.at).toLocaleString('ar-KW-u-nu-latn') + ' · ' + r.label + (r.candidates && r.candidates.length > 1 ? ' · المحاولات: ' + r.candidates.join('، ') : '')),
        (m.history || []).length ? h('details', { class: 'fold' }, h('summary', {}, 'توليدات سابقة'), h('ul', {}, m.history.map((x) => h('li', {}, new Date(x.at).toLocaleString('ar-KW-u-nu-latn') + ' · ' + x.label + ' · ' + x.total)))) : null,
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => U.go('tables') }, 'عرض الجداول'),
          U.twoTap(h('button', { type: 'button', class: 'danger' }, 'حذف الجدول المولَّد'), 'تأكيد الحذف', () => { m.result = null; m.log = []; U.change(); U.render(); }))));
    }
  });
  function stat(n, label) { return h('span', { class: 'stat' }, h('b', {}, n == null ? '—' : n), h('span', {}, label)); }
  function blockedCard(feas) {
    const items = (feas.blocking || []).map((b) => [TU.label(b.type) || b.type, b.target, b.message || ''].filter(Boolean).join(' — '));
    return U.card('أوقف فحص الجدوى التوليد', U.msgs(items.length ? items : ['البيانات لا تسمح بجدول كامل: راجع «القيود ← افحص».']),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'warn', onclick: () => generate('fast', 0, true) }, 'ولّد رغم ذلك')));
  }
})();
