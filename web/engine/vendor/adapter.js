
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TT = Object.assign(root.TT || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
const module = { exports: {} };

const RLM='‏';
const SUBJECT_COLS=['التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','اللغة الفرنسية','الرياضيات','الكيمياء','الفيزياء','الأحياء','الجيولوجيا','التاريخ','الجغرافيا','الاجتماعيات','الفلسفة','علم النفس','الدستور','الحاسوب','التربية البدنية','التربية الموسيقية','التربية الفنية','التجاري','المكتبات','الدراسات العملية','التربية البيئية','الإحصاء','اللغة الفرنسية (اختيار حرّ)'];
function sheetClassName(k){
  k=String(k).replace(/‏/g,'').trim();
  let m=k.match(/^(\d+)\s*\/\s*(\d+)\s*([عد])?$/); if(m) return m[3]?`${m[1]}${m[3]}${m[2]}`:`${m[1]}/${m[2]}`;
  m=k.match(/^(\d+)([عد])(\d+)$/); if(m) return k;
  if(/^\d+\/\d+$/.test(k)) return k;
  throw new Error('صيغة صف غير معروفة: '+k);
}
function internalId(n){let m;
  if((m=n.match(/^10\/(\d+)$/)))return `10-${m[1]}`;
  if((m=n.match(/^(1[12])ع(\d+)$/)))return `${m[1]}s-${m[2]}`;
  if((m=n.match(/^(1[12])د(\d+)$/)))return `${m[1]}l-${m[2]}`;
  return 'ERR';}
function stageOf(n){if(/^10\//.test(n))return ['العاشر','مشترك'];const m=n.match(/^(1[12])([عد])/);if(!m)return ['',''];return m[2]==='ع'?[`${m[1]} علمي`,'علمي']:[`${m[1]} أدبي`,'أدبي'];}
const rowsOf=arr=>arr.map((values,i)=>({row:i+1,values}));
function platformToSheets(pf,{shortNameOf}){
  const classes=pf.classes.map(c=>({name:sheetClassName(c.key),students:c.students??25,electives:c.electives||[]}));
  const byUid=new Map(pf.teachers.map(t=>[t.uid,t]));

  const load=new Map(),dist=new Map();
  for(const [dept,b] of Object.entries(pf.budgets||{})) for(const bt of (b.teachers||[])){
    const t=byUid.get(bt.uid); if(!t) throw new Error('معلم في ميزانية '+dept+' غير موجود: '+bt.uid);
    for(const [ck,n] of Object.entries(bt.cells||{})){ if(!n)continue; const cls=sheetClassName(ck);
      const split=bt.split&&bt.split[ck];
      const parts=split?Object.entries(split):[[ (bt.subj&&bt.subj[ck])||t.subject, n]];
      for(const [subj,k] of parts){ if(!k)continue; const key=cls+'|'+subj;
        if(dist.has(key)&&dist.get(key)!==bt.uid) throw new Error('خانة لمعلمين اثنين: '+key);
        dist.set(key,bt.uid); load.set(bt.uid,(load.get(bt.uid)||0)+Number(k)); } } }
  const teachersRows=[['الرقم المدني','الاسم الثلاثي','المادة','مادة ثانية','القسم','النصاب الأسبوعي','الفئة','الجناح','مشرف جناح؟','البريد الإلكتروني','ملاحظات','اسم الشهرة','User ID']];
  for(const t of pf.teachers) teachersRows.push([t.engineKey,t.name,t.subject||'',t.subject2||'',t.department||'',load.has(t.uid)?String(load.get(t.uid)):(t.weeklyLoad!=null?String(t.weeklyLoad):''),t.category||'',(t.wing===undefined||t.wing===null?'—':t.wing),t.wingSupervisor?'نعم':'لا','','',t.nickname||'',t.uid]);
  const short=shortNameOf(teachersRows);
  const head=['اسم الصف',...SUBJECT_COLS];
  const classRows=[['المعرّف الداخلي','اسم الصفّ','المرحلة','المسار','عدد الطلّاب','اختيار حرّ 1','اختيار حرّ 2','ملاحظات']];
  const subjRows=[[...head,'المجموع']],distRows=[head];
  for(const c of classes){const [stage,track]=stageOf(c.name);
    classRows.push([internalId(c.name),c.name,stage,track,String(c.students),c.electives[0]||'',c.electives[1]||'']);
    const per=SUBJECT_COLS.map(s=>{const v=(pf.periods[s]||{})[c.name];return v?String(v):'';});
    subjRows.push([RLM+c.name,...per,String(per.reduce((a,v)=>a+(Number(v)||0),0))]);
    distRows.push([RLM+c.name,...SUBJECT_COLS.map(s=>{const u=dist.get(c.name+'|'+s);return u?short.get(u):'';})]);}
  return {sheets:{
    'المعلمون':{rows:rowsOf(teachersRows)},'الصفوف':{rows:rowsOf(classRows)},'المواد':{rows:rowsOf(subjRows)},'التوزيع':{rows:rowsOf(distRows)},
    'القيود':{rows:pf.resolveConstraints?resolveTeacherTokens(pf.constraintsRows,u=>short.get(u),pf.orphans):pf.constraintsRows},'الإعدادات':{rows:pf.settingsRows},
    '_ClassMap':{rows:rowsOf([['اسم المرحلة','اسم المسار'],['العاشر','مشترك'],['11 علمي','علمي'],['11 أدبي','أدبي'],['12 علمي','علمي'],['12 أدبي','أدبي']])}}};
}
module.exports={platformToSheets,sheetClassName,SUBJECT_COLS};

const TOKEN=/^uid:(.+)$/;
function teacherRefColumns(values){const cols=[];const type=String(values[0]||'').trim(),rule=String(values[2]||'').trim();
  if(type==='معلّم'||type==='معلم')cols.push(1);if(rule==='عدم تزامن الحصص')cols.push(3);if(rule==='ربط السابعات')cols.push(4);return cols;}

function resolveTeacherTokens(rows,nameOfUid,orphans){const out=[];for(const r of rows){const v=[...(r.values||[])];let orphan=false;
  for(const c of teacherRefColumns(v)){const m=String(v[c]||'').trim().match(TOKEN);if(m){const n=nameOfUid(m[1]);if(!n){orphan=true;if(orphans)orphans.push({row:r.row,uid:m[1]});}else v[c]=n;}}
  if(!orphan)out.push({row:r.row,values:v});}
  return out;}
function tokenizeTeacherRefs(rows,uidOfName){const missing=[];const out=rows.map(r=>{const v=[...(r.values||[])];
  for(const c of teacherRefColumns(v)){const n=String(v[c]||'').trim();if(!n||TOKEN.test(n))continue;const u=uidOfName(n);if(u)v[c]='uid:'+u;else missing.push({row:r.row,col:c});}
  return {row:r.row,values:v};});return {rows:out,missing};}
module.exports.resolveTeacherTokens=resolveTeacherTokens;module.exports.tokenizeTeacherRefs=tokenizeTeacherRefs;module.exports.teacherRefColumns=teacherRefColumns;
return module.exports;
});
