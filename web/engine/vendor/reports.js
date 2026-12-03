
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TT = Object.assign(root.TT || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
const module = { exports: {} };

function labelsFrom(R){const G=R('GLOSSARY');const map={};
  (function walk(x){if(Array.isArray(x))return x.forEach(walk);if(x&&typeof x==='object'){if(Array.isArray(x.brk)&&x.t)x.brk.forEach(b=>{if(!map[b])map[b]=x.t;});Object.values(x).forEach(walk);}})(G);return map;}
function breaksReport(E,st,bc){const recs=E.R('_enumerateBreakRecords')(st,bc);const L=labelsFrom(E.R);const by={};
  for(const r of recs){const k=r.type;by[k]=by[k]||{type:k,label:L[k]||k,count:0,weight:0};by[k].count++;by[k].weight+=Number(r.weight)||0;}
  return {records:recs,summary:Object.values(by).sort((a,b)=>b.weight-a.weight)};}
function teacherStats(st,model){const d=st.getDimensions();const last=d.periods-1;const out=new Map();
  const tByCivil=new Map(model.teachers.map(t=>[t.civilId,t]));
  for(const cid of d.civilIds){const t=tByCivil.get(cid)||{};const days=[];let sevenths=0,firsts=0,gaps=0,lessons=0;
    for(let day=0;day<d.days;day++){const occ=[];for(let p=0;p<d.periods;p++){const c=st.getTeacherCell(cid,day,p);occ.push(c==null?'.':(typeof c==='object'&&c.kind==='MEETING'?'M':'L'));}
      const L=occ.filter(x=>x==='L').length;lessons+=L;days.push(L);if(occ[last]==='L')sevenths++;if(occ[0]==='L')firsts++;
      const busy=occ.map((x,i)=>x!=='.'?i:-1).filter(i=>i>=0);if(busy.length>1)for(let i=busy[0];i<busy[busy.length-1];i++)if(occ[i]==='.')gaps++;}
    out.set(cid,{civilId:cid,name:t.shortName||cid,department:t.department||'',required:t.requiredLoad||0,lessons,sevenths,firsts,gaps,heaviest:Math.max(...days),lightest:Math.min(...days),spread:Math.max(...days)-Math.min(...days)});}
  return [...out.values()];}
function fairnessReport(st,model){const rows=teacherStats(st,model).filter(r=>r.lessons>0);const byDept={};
  for(const r of rows)(byDept[r.department]=byDept[r.department]||[]).push(r);
  const avg=(a,k)=>a.reduce((s,x)=>s+x[k],0)/a.length;
  for(const [dep,list] of Object.entries(byDept)){const m={sevenths:avg(list,'sevenths'),firsts:avg(list,'firsts'),gaps:avg(list,'gaps'),spread:avg(list,'spread')};
    for(const r of list){r.deptAvg=m;r.flags=[];if(r.sevenths>m.sevenths+1)r.flags.push('سابعات فوق متوسط القسم');if(r.firsts>m.firsts+1.5)r.flags.push('أوليات فوق متوسط القسم');if(r.gaps>m.gaps+2)r.flags.push('فجوات فوق متوسط القسم');if(r.spread>=3)r.flags.push('فارق أيام كبير');}}
  return rows.sort((a,b)=>a.department.localeCompare(b.department,'ar')||a.name.localeCompare(b.name,'ar'));}
function loadReport(st,model){return teacherStats(st,model).map(r=>({civilId:r.civilId,name:r.name,department:r.department,required:r.required,placed:r.lessons,ok:r.required===r.lessons}));}
module.exports={breaksReport,fairnessReport,loadReport};
return module.exports;
});
