// App UI. Plain ES module, no build step.
import { D0, PH, PHASES, PH_INFO, DEF_PROG, OLD_PROG, EQ, CAT, LD, LIFTS, BASE_EX, WODS, PROTO, CUES } from './data.js';
import { COACH_PLAN } from './coachplan.js';
import { mountAnim, hasAnim } from './anim.js';
let stopAnim=()=>{};
import { store, fresh, onStoreChange, saveSettings, putLog, delLog, putTest, delTest, eraseAll, importBackup, exportBackup, initCloud, signInWithGoogle, signOut, sync } from './store.js';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=()=>Math.random().toString(36).slice(2,9);
const addD=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const today=()=>{const t=new Date();return new Date(t.getFullYear(),t.getMonth(),t.getDate())};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const pd=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const fd=d=>d.toLocaleDateString('en-AU',{day:'numeric',month:'short'});
const r25=k=>Math.round(k/2.5)*2.5;
const kgs=k=>(Math.round(k*10)/10).toLocaleString('en-AU')+' kg';
const realWeek=()=>Math.floor(Math.round((today()-D0)/864e5)/7);

let S=store.S,demo=false,pendingImport=null;
const save=()=>{if(!demo)saveSettings()};
const L=()=>S.logs.filter(x=>!x.deleted),T=()=>S.tests.filter(x=>!x.deleted);
let tab='today',vw=null,planPh=null,planWk=null,ws=null,pick=null,trendEx=null;
const nowWeek=()=>demo?10:realWeek();
const clampW=w=>Math.max(0,Math.min(18,w));
if(vw===null)vw=clampW(nowWeek());

const EXS=()=>BASE_EX.concat(S.custom);
const ex=id=>EXS().find(e=>e.id===id);
const P=w=>S.prog[w];
const ratio=e=>S.ratios[e.id]??e.r??1;
const rm=b=>{const t=T().filter(t=>t.lift===b).sort((a,b)=>a.date<b.date?-1:1);return t.length?t[t.length-1].kg:null};
// A week uses its own sessions if it has been changed, otherwise its phase plan.
const ownWk=w=>(S.weeks||{})[w]||null;
const planOf=w=>ownWk(w)||S.tpl[P(w).ph];
const nSess=w=>w===0?1:planOf(w).n;
const sessOf=w=>w===0?[]:planOf(w).s.slice(0,nSess(w));
// The plan being edited in My plan: one week's own sessions, or the phase plan.
const ED=()=>planWk&&ownWk(planWk)?ownWk(planWk):S.tpl[planPh];
const copyPlan=src=>({n:src.n,s:clone(src.s)});
// Coach's program: only weeks still ahead take the coach's sessions. Weeks that are over, or that
// already have a logged session, keep exactly what they had (frozen as their own week).
const weekDone=w=>w<nowWeek()||L().some(l=>l.wk===w);
const firstOpenWk=()=>{for(let w=1;w<=18;w++)if(!weekDone(w))return w;return null};
// Weeks that keep their sessions: over or underway, and with something planned or logged in them.
const keptWks=()=>{const k=[];for(let w=1;w<=18;w++)if(weekDone(w)&&(hasPlan(planOf(w))||L().some(l=>l.wk===w)))k.push(w);return k};
const keepTxt=k=>k.length>1&&k[k.length-1]-k[0]===k.length-1?`${k[0]}–${k[k.length-1]}`:k.join(', ');
const hasPlan=p=>p.s.slice(0,p.n).some(s=>s.items.length||wodsOf(s).length);
const coachVer=()=>S.coachVer||(S.coachFrom?'2026-12-23':null);
const fmtD=d=>pd(d).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});
const doneSids=w=>w===0?(T().some(t=>t.wk===0)?['test']:[]):[...new Set(L().filter(l=>l.wk===w).map(l=>l.sid))];
const isReps=e=>e.role==='reps';
// Coach-workout sessions hold any number of workouts (older plans stored just one in s.wod).
const wodsOf=s=>s.wods||(s.wod?[s.wod]:[]);const wodName=id=>(WODS.find(w=>w.id===id)||{}).n;
const lastReps=(id,before)=>{let best=null;for(const l of L()){if(before&&l.date>=before)continue;for(const it of l.items){if(it.ex===id&&it.reps>0&&(!best||l.date>best.d))best={d:l.date,r:it.reps}}}return best?best.r:null};
// What a logged item measured: weight in kg, or reps for bodyweight exercises.
const val=(it,e)=>isReps(e)?it.reps:it.kg;const unit=e=>isReps(e)?'reps':'kg';
const lastKg=(id,before)=>{let best=null;for(const l of L()){if(before&&l.date>=before)continue;for(const it of l.items){if(it.ex===id&&it.kg>0&&(!best||l.date>best.d))best={d:l.date,kg:it.kg}}}return best?best.kg:null};
const myMax=id=>(S.maxes||{})[id]||null;
// Every weighted exercise: % of the week × your max. Main lifts use the tested 1RM (× ratio); others use the max you entered.
const target=(e,w)=>{if(!weighted(e))return null;const pc=P(w).p/100;if(e.role==='main'&&e.base){const m=rm(e.base);return m?r25(m*ratio(e)*pc):null}const m=myMax(e.id);return m?r25(m*pc):null};
const weighted=e=>e.ld!=='none';
const rxText=(e,w)=>{const p=P(w),side=e.uni?' per side':'';if(e.role==='main')return `${p.s} × ${p.r}${side} @ ${p.p}%`;if(e.role==='acc')return `${p.s} × ${p.r}${side}${weighted(e)?' @ '+p.p+'%':''}`;if(isReps(e))return `${p.s} sets × max good reps${side}`;return (e.rx||'')+(weighted(e)&&myMax(e.id)?' @ '+p.p+'%':'')};
const toast=m=>{const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2200)};

/* ---------- Today ---------- */
function lane(){
const cw=nowWeek();
let cells='';for(let w=0;w<=18;w++){const ph=P(w).ph,d=Math.min(doneSids(w).length,nSess(w)),n=nSess(w);cells+=`<button class="cell${w===cw?' now':''}${w===vw?' view':''}" style="--c:${PH[ph][1]}" data-a="wk" data-v="${w}" aria-label="Week ${w}, ${PH[ph][0]}, ${d} of ${n} done"><i style="height:${n?d/n*100:0}%"></i></button>`}
const lab=[[1,'Test','0'],[4,'Accumulation','Accum.'],[8,'Transformation','Transformation'],[4,'Realisation','Realis.'],[2,'Taper','Taper']].map(l=>`<span style="grid-column:span ${l[0]}"><span class="l">${l[1]}</span><span class="s">${l[2]}</span></span>`).join('');
return `<div class="lane">${cells}</div><div class="lanelab">${lab}</div>`;
}
function renderToday(){
const cw=nowWeek(),p=P(vw),st=addD(D0,vw*7),en=addD(st,6),ph=PH[p.ph];
let cloud=store.user&&!demo?`<span>${store.status==='synced'?'☁ Saved':store.status==='offline'?'Offline, saved on phone':store.status==='syncing'?'Syncing…':store.status==='error'?'Sync issue':''}</span>`:'';
let kick=cw<0?`Plan starts Mon 28 Dec · ${Math.round((D0-today())/864e5)} days to go`:cw>18?'Plan complete. Enjoy Malaga!':`Today: week ${cw} of 18 · ${Math.max(0,Math.round((addD(D0,132)-today())/864e5))} days of prep left`;
let rx=vw===0?`<div><b>1RM</b><span>5 test lifts</span></div><div><b>15 min</b><span>per lift, progressive</span></div>`:`<div><b>${p.s} × ${p.r}</b><span>sets × reps</span></div><div><b>${p.p}%</b><span>of your max</span></div>`;
let flag=[4,12].includes(vw)?'Deload week: lighter on purpose, let your body absorb the work.':vw===9?'Retest week: the coach suggests testing your 1RMs to track your gains.':vw>=13&&vw<=16?'Add 3 vs 3 small-sided games in the pool this block.':'';
let h=`<section class="band"><div class="wrap"><div class="kick"><span>Road to Malaga · WC 2027</span><span>${kick}</span>${cloud}</div>
<div class="wkrow"><h1>Week ${vw}</h1><button class="nav" data-a="wk" data-v="${vw-1}" ${vw<=0?'disabled':''} aria-label="Previous week">‹</button><button class="nav" data-a="wk" data-v="${vw+1}" ${vw>=18?'disabled':''} aria-label="Next week">›</button></div>
<span class="phase" style="background:${ph[2]}">${ph[0]}</span> <span class="small" style="color:var(--bandmute);margin-left:6px">${fd(st)} – ${fd(en)}</span>
<p class="obj">${esc(p.obj)}</p><div class="rx">${rx}</div>${flag?`<div class="flag">${flag}</div>`:''}${lane()}
${vw!==clampW(cw)?`<div style="margin-top:12px"><button class="btn" style="background:transparent;color:var(--bandink);border-color:var(--bandline)" data-a="wk" data-v="${clampW(cw)}">Back to this week</button></div>`:''}</div></section><div class="wrap">`;
if(vw===0||vw===9){const has=T().filter(t=>t.wk===vw).length;h+=`<section class="sec"><h2>${vw===0?'1RM test':'1RM retest'}</h2><button class="sess${has?' done':''}" data-a="test"><span class="let">1RM</span><span><b>${LIFTS.map(l=>l[1]).join(', ')}</b><span class="ex">${has?`${has} of 5 lifts logged`:'Progressive protocol, about 15 min per lift'}</span></span><span class="pill${has?' ok':''}">${has?'Logged':'Start'}</span></button></section>`}
if(vw>0){const ses=sessOf(vw),done=doneSids(vw);
h+=`<section class="sec"><div class="row" style="justify-content:space-between"><h2>This week's sessions</h2><span class="pill${done.length>=ses.length&&ses.length?' ok':''}">${Math.min(done.length,nSess(vw))} of ${nSess(vw)} done</span></div><div class="list" style="margin-top:12px">`;
if(S.coachFrom&&coachVer()!==COACH_PLAN.updated&&firstOpenWk())h+=`<div class="card" style="margin:0 0 12px;background:var(--goldsoft)"><p style="margin:0"><b>The coach updated his program.</b> Your weeks already done or underway stay as they are.</p><button class="btn pri" data-a="coachload" style="margin-top:8px">Update from week ${firstOpenWk()}</button></div>`;
if(!S.tpl[p.ph].s.some(s=>wodsOf(s).length||s.items.length))h+=`<div class="card"><h3>Build your ${ph[0]} sessions</h3><p class="mute">Pick 3–4 exercises per session from what your gym has. The app fills in sets, reps and target weights for every week of this phase.</p><button class="btn pri" data-a="goplan" data-v="${p.ph}">Set up ${ph[0]}</button> <button class="btn ghost" data-a="coachload">Use the coach's program</button></div>`;
else ses.forEach((s,i)=>{const d=done.includes(s.id),items=[...wodsOf(s).map(wodName),...s.items.map(id=>ex(id)?.n)].filter(Boolean).join(' · ')||'Nothing planned yet';h+=`<button class="sess${d?' done':''}" data-a="open" data-v="${s.id}"><span class="let">${'ABCD'[i]}</span><span><b>Session ${'ABCD'[i]}</b><span class="ex">${esc(items)}</span></span><span class="pill${d?' ok':''}">${d?'Done':'Start'}</span></button>`});
h+=`</div><button class="btn ghost" data-a="goweek" data-v="${vw}" style="margin-top:10px;width:100%">${ownWk(vw)?'Edit this week\'s sessions':'Change sessions for this week only'}</button></section>`}
if(nowWeek()<0&&!demo){const tplOk=S.tpl.acc.s.some(s=>s.items.length||wodsOf(s).length);h+=`<section class="sec"><h2>Before 28 December</h2><ol class="steps"><li>Tick what your gym has in <a href="#" data-a="tab" data-v="more">Settings</a>, so you only see exercises you can do.</li><li>${tplOk?'✓ ':''}Build your Accumulation sessions in <a href="#" data-a="goplan" data-v="acc">My plan</a>.</li><li>Test your 1RMs in week 0. Week 1 targets come from them.</li></ol><p class="mute small">Want to see how it looks mid-season first? <a href="#" data-a="demo-on">Try demo data</a>.</p></section>`}
h+=`</div>`;$('#view').innerHTML=h;
}

/* ---------- Workout sheet ---------- */
function openSheet(html){$('#sheetIn').innerHTML=html;$('#sheet').classList.add('on');$('#sheetIn').scrollTop=0}
function closeSheet(){$('#sheet').classList.remove('on');ws=null;pick=null;render()}
function openWorkout(sid){
const s=sessOf(vw).find(x=>x.id===sid);if(!s)return;
const log=L().find(l=>l.wk===vw&&l.sid===sid);
if(log){ws={...clone(log),isNew:false,kind:s.kind};if(!ws.items.some(i=>i.wod)&&ws.wod)ws.items=[{wod:ws.wod,kg:ws.wkg??null,done:true},...ws.items]}
else ws={id:uid(),wk:vw,sid,ph:P(vw).ph,date:ymd(today()),kind:s.kind,wod:wodsOf(s)[0]||null,wkg:null,items:[...wodsOf(s).map(id=>({wod:id,kg:null,done:false})),...s.items.filter(ex).map(id=>{const e=ex(id);return{ex:id,kg:weighted(e)?(target(e,vw)??lastKg(id)??null):null,reps:null,done:false}})],isNew:true};
drawWorkout();
}
function wodLoads(d){const map=[['back squat','sq'],['front squat','fsq'],['deadlift','dl'],['power clean','pc'],['bench','bp'],['push press','pp'],['push jerk','pj']];const out=[];const re=/([A-Za-z][A-Za-z ]*?)\s*(?:\(|at )(\d+(?:\.\d+)?)(?:–(\d+(?:\.\d+)?))?%/g;let m;while((m=re.exec(d))){const nm=m[1].toLowerCase(),hit=map.find(x=>nm.includes(x[0]));if(!hit)continue;const e=ex(hit[1]),b=rm(e.base);if(!b)continue;const lo=r25(b*ratio(e)*m[2]/100),hi=m[3]?r25(b*ratio(e)*m[3]/100):null;out.push(`${e.n} @ ${m[2]}${m[3]?'–'+m[3]:''}% → <b>${lo}${hi?'–'+hi:''} kg</b>`)}return out}
function drawWorkout(){
const s=ws,p=P(s.wk),i=sessOf(s.wk).findIndex(x=>x.id===s.sid);
let h=`<div class="shead"><div><h2>Session ${'ABCD'[i]}</h2><div class="mute small">Week ${s.wk} · ${PH[p.ph][0]}${s.isNew?'':' · logged '+fd(pd(s.date))}</div></div><button class="ibtn" data-a="close" aria-label="Close">✕</button></div>`;
{const ws2=s.items.map((it,k)=>[it,k]).filter(([it])=>it.wod);if(!s.items.length)h+=`<p class="mute">Nothing planned for this session yet. Add exercises or coach workouts in My plan.</p>`;ws2.forEach(([it,k])=>{const w=WODS.find(x=>x.id===it.wod);if(!w)return;const L=wodLoads(w.d);h+=`<div class="card" style="margin:6px 0 14px"><h3>${esc(w.n)}</h3><p style="margin:6px 0 0;font-size:18px">${esc(w.d)}</p>${L.length?`<p class="small mute" style="margin:10px 0 0">From your 1RMs: ${L.join(' · ')}</p>`:''}<label class="small mute" for="wkg${k}" style="display:block;margin-top:10px">Main load used (optional)</label><div class="kg" style="margin:4px 0 0"><input id="wkg${k}" type="number" inputmode="decimal" step="0.5" min="0" value="${it.kg??''}" data-i="${k}"> kg</div></div>`})}
{
s.items.forEach((it,k)=>{const e=ex(it.ex);if(!e)return;const t=target(e,s.wk),last=lastKg(e.id,s.isNew?null:s.date);let info=esc(rxText(e,s.wk));if(t)info+=` · target <b>${t} kg</b>`;else if(e.role==='main')info+=` · <span>log your 1RM to get a target</span>`;else if(weighted(e))info+=` · <span>add your max in Settings for a target</span>`;if(weighted(e)&&last&&e.role!=='main')info+=` · last <b>${last} kg</b>`;if(isReps(e)){const lr=lastReps(e.id,s.isNew?null:s.date);if(lr)info+=` · last <b>${lr} reps</b>, try ${lr+1}`}
h+=`<div class="wrow"><div class="t"><b style="font-size:17px">${esc(e.n)}</b>${LD[e.ld]?`<span class="tag">${LD[e.ld]}</span>`:''}${CUES[e.id]?`<button class="ibtn info" data-a="guide" data-v="${e.id}" aria-label="How to do ${esc(e.n)}" style="margin-left:auto">?</button>`:''}</div><div class="p">${info}</div><div class="row">${weighted(e)?`<div class="kg"><button class="ibtn" data-a="inc" data-v="${k}" data-d="-2.5" aria-label="Minus 2.5 kg">−</button><input type="number" inputmode="decimal" step="0.5" min="0" value="${it.kg??''}" data-i="${k}" aria-label="${esc(e.n)} weight in kg"><button class="ibtn" data-a="inc" data-v="${k}" data-d="2.5" aria-label="Plus 2.5 kg">+</button><span class="small mute">kg</span></div>`:''}${isReps(e)?`<div class="kg"><button class="ibtn" data-a="inc" data-v="${k}" data-d="-1" data-f="reps" aria-label="One rep less">−</button><input type="number" inputmode="numeric" step="1" min="0" value="${it.reps??''}" data-i="${k}" data-f="reps" aria-label="${esc(e.n)} reps per set"><button class="ibtn" data-a="inc" data-v="${k}" data-d="1" data-f="reps" aria-label="One rep more">+</button><span class="small mute">reps</span></div>`:''}<button class="donebtn" data-a="done" data-v="${k}" aria-pressed="${it.done}">${it.done?'✓ Done':'Done'}</button></div></div>`})}
h+=`<div class="row" style="margin-top:16px"><button class="btn pri" data-a="wsave" style="flex:1">${s.isNew?'Finish session':'Save changes'}</button>${s.isNew?'':'<button class="btn danger" data-a="wdel">Delete log</button>'}</div>`;
openSheet(h);
}

/* ---------- Test sheet ---------- */
let ladder='sq',testW=0;
function openTest(){
const w=testW=tab==='today'?vw:clampW(nowWeek());let h=`<div class="shead"><div><h2>1RM test</h2><div class="mute small">Saved as week ${w}</div></div><button class="ibtn" data-a="close" aria-label="Close">✕</button></div>
<p class="mute small" style="margin-top:0">Coach's protocol: about 15 minutes, building up each step until you reach your best single with clean technique.</p><div class="row"><select id="lad" aria-label="Lift for ladder">${LIFTS.map(l=>`<option value="${l[0]}" ${l[0]===ladder?'selected':''}>${l[1]}</option>`).join('')}</select><input id="lguess" type="number" inputmode="decimal" placeholder="Expected 1RM" style="width:9em" value="${rm(ladder)??''}" aria-label="Expected 1RM in kg"></div><div id="ladout" style="margin:10px 0 16px"></div>
<label class="small mute" for="tdate">Test date</label><div style="margin:4px 0 12px"><input id="tdate" type="date" value="${ymd(today())}"></div>`;
LIFTS.forEach(l=>{const prev=T().find(t=>t.wk===w&&t.lift===l[0]);h+=`<div class="item"><span><b>${l[1]}</b>${rm(l[0])?`<span class="small mute"> · current ${rm(l[0])} kg</span>`:''}</span><span class="kg"><input type="number" inputmode="decimal" step="0.5" min="0" id="t_${l[0]}" value="${prev?prev.kg:''}" aria-label="${l[1]} 1RM in kg"> kg</span></div>`});
h+=`<button class="btn pri" data-a="tsave" style="width:100%;margin-top:14px">Save 1RMs</button>`;openSheet(h);drawLadder();
}
function drawLadder(){const g=parseFloat($('#lguess')?.value);const o=$('#ladout');if(!o)return;o.innerHTML=`<table class="tbl"><thead><tr><th>Step</th><th>Time</th><th>Reps</th><th>Load</th></tr></thead><tbody>${PROTO.map(s=>`<tr><td>${s[3]||s[0]+'%'}</td><td>${s[2]}</td><td>${s[1]}</td><td>${g>0?r25(g*s[0]/100)+' kg':'–'}</td></tr>`).join('')}</tbody></table>`}

/* ---------- Plan ---------- */
function renderPlan(){
if(!planPh)planPh=P(clampW(nowWeek())).ph==='test'?'acc':P(clampW(nowWeek())).ph;
const wks=S.prog.filter(p=>p.ph===planPh);if(planWk&&!wks.some(p=>p.w===planWk))planWk=null;const T=ED(),wk0=planWk||wks[0].w;
let h=`<div class="wrap"><section class="sec"><h2 style="font-size:36px">My plan</h2><p class="mute" style="margin:6px 0 14px">One plan per phase, used every week. Change any single week if you need to. Reps and weights change week to week on their own.</p>${S.coachFrom?(coachVer()!==COACH_PLAN.updated?`<div class="card" style="margin:0 0 12px;background:var(--goldsoft)"><p style="margin:0"><b>The coach updated his program</b> (${fmtD(COACH_PLAN.updated)}).${firstOpenWk()?` Update your plan from week ${firstOpenWk()} on. Weeks already done or underway stay as they are.`:''}</p>${firstOpenWk()?`<button class="btn pri" data-a="coachload" style="margin-top:8px">Update from week ${firstOpenWk()}</button>`:''}</div>`:`<div class="card" style="margin:0 0 12px;background:var(--goldsoft)"><p style="margin:0"><b>You're using the coach's program</b> (loaded ${esc(S.coachFrom)}). Change anything you like: the coach's original stays as it is.</p>${firstOpenWk()?`<button class="btn ghost" data-a="coachload" style="margin-top:8px">Reload the coach's program${firstOpenWk()>1?' from week '+firstOpenWk():''}</button>`:''}</div>`):`<div class="card" style="margin:0 0 12px;background:var(--goldsoft)"><p style="margin:0"><b>Coach's program</b>: ready-made sessions from the coach. Load a copy and change it to suit you. The coach's original stays as it is.</p><button class="btn pri" data-a="coachload" style="margin-top:8px">Use the coach's program</button></div>`}<div class="tabs">${PHASES.map(p=>`<button data-a="pph" data-v="${p}" aria-pressed="${p===planPh}">${PH[p][0]}</button>`).join('')}</div></section>
<section class="card" style="border-left:6px solid ${PH[planPh][1]}"><h3>${PH[planPh][0]} · weeks ${wks[0].w}–${wks[wks.length-1].w}</h3><p class="mute small" style="margin:6px 0 10px">${PH_INFO[planPh]}</p><div class="scroll"><table class="tbl"><thead><tr><th>Wk</th><th>Focus</th><th>Sets × reps</th><th>%</th></tr></thead><tbody>${wks.map(p=>`<tr><td>${p.w}</td><td style="white-space:normal">${esc(p.obj)}</td><td>${p.s} × ${p.r}</td><td>${p.p}</td></tr>`).join('')}</tbody></table></div><p class="small mute" style="margin:8px 0 0">Change these numbers in Settings.</p></section>
<section class="sec"><div class="tabs wkt" role="group" aria-label="Which weeks to edit"><button data-a="pwk" data-v="" aria-pressed="${!planWk}">All weeks</button>${wks.map(p=>`<button data-a="pwk" data-v="${p.w}" aria-pressed="${planWk===p.w}">Wk ${p.w}${ownWk(p.w)?' ✎':''}</button>`).join('')}</div>${(()=>{if(!planWk){const own=wks.filter(p=>ownWk(p.w)).map(p=>p.w);return `<p class="small mute" style="margin:8px 0 0">${own.length?`Used by every ${PH[planPh][0]} week except ${own.length>1?'weeks':'week'} ${own.join(', ')} (changed, marked ✎).`:`Used by every ${PH[planPh][0]} week.`}</p>`}const prev=planWk-1>=1?planWk-1:null,cp=prev?`<button class="btn ghost" data-a="wkprev">Copy week ${prev}</button>`:'';return ownWk(planWk)?`<div class="card" style="margin-top:10px"><p style="margin:0 0 8px"><b>Week ${planWk} has its own sessions.</b> Changes here only affect week ${planWk}.</p><div class="row" style="gap:8px;flex-wrap:wrap">${cp}<button class="btn ghost" data-a="wkreset">Use the ${PH[planPh][0]} plan again</button></div></div>`:`<div class="card" style="margin-top:10px"><p style="margin:0 0 8px">Week ${planWk} follows the ${PH[planPh][0]} plan.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" data-a="wkown">Change week ${planWk} only</button>${cp}</div></div>`})()}</section>`;if(!planWk||ownWk(planWk)){h+=`<section class="sec"><div class="row" style="justify-content:space-between"><h3>Sessions per week</h3><div class="seg">${[2,3,4].map(n=>`<button data-a="pn" data-v="${n}" aria-pressed="${T.n===n}">${n}</button>`).join('')}</div></div>
<p class="small mute">Coach: 3–4 exercises per session, mixing upper and lower body (2 + 2 or 2 + 1), plus some core.</p>`;
const others=PHASES.filter(p=>p!==planPh&&S.tpl[p].s.some(s=>s.items.length||wodsOf(s).length));
if(others.length&&!planWk)h+=`<div class="row small" style="margin-bottom:10px"><span class="mute">Copy sessions from</span>${others.map(p=>`<button class="btn ghost" data-a="copy" data-v="${p}">${PH[p][0]}</button>`).join('')}</div>`;
{let grew=false;while(T.s.length<T.n){T.s.push({id:uid(),kind:'ex',items:[],wod:null});grew=true}if(grew)save();}
h+=`<div class="list">`;
T.s.slice(0,T.n).forEach((s,i)=>{const cnt={lo:0,up:0,co:0,pw:0};s.items.forEach(id=>{const e=ex(id);if(e)cnt[e.c]++});
h+=`<div class="card"><div class="row" style="justify-content:space-between"><h3>Session ${'ABCD'[i]}</h3></div>`;
{h+=`<h4 style="margin:10px 0 2px">Coach workouts</h4>`;const groups=[...new Set(WODS.map(w=>w.g))],ids=wodsOf(s);h+=ids.map((id,j)=>{const w=WODS.find(x=>x.id===id);return w?`<div class="item" style="align-items:flex-start"><span><b>${j+1}. ${esc(w.n)}</b><br><span class="small mute">${esc(w.d)}</span></span><button class="ibtn" data-a="wodrm" data-v="${s.id}" data-j="${j}" aria-label="Remove ${esc(w.n)}">✕</button></div>`:''}).join('')+`<select data-wod="${s.id}" style="width:100%;margin:8px 0 6px" aria-label="Add a coach workout"><option value="">${ids.length?'+ Add another coach workout…':'+ Add a coach workout…'}</option>${groups.map(g=>`<optgroup label="${g}">${WODS.filter(w=>w.g===g).map(w=>`<option value="${w.id}">${esc(w.n)}${ids.includes(w.id)?' ✓':''}</option>`).join('')}</optgroup>`).join('')}</select>`}
{h+=`<h4 style="margin:14px 0 2px">Exercises</h4>`;}{h+=`<p class="small mute" style="margin:6px 0">${Object.entries(cnt).filter(c=>c[1]).map(c=>c[1]+' '+CAT[c[0]].toLowerCase()).join(' · ')||'No exercises yet'}</p><div>`;
s.items.forEach((id,k)=>{const e=ex(id);if(!e)return;h+=`<div class="item"><span><b>${esc(e.n)}</b>${CUES[e.id]?` <button class="ibtn info" data-a="guide" data-v="${e.id}" aria-label="How to do ${esc(e.n)}" style="width:28px;height:28px;font-size:13px">?</button>`:''}<br><span class="small mute">${esc(rxText(e,wk0))}${LD[e.ld]?' · '+LD[e.ld]:''}</span></span><span class="row" style="gap:4px"><button class="ibtn" data-a="mv" data-v="${s.id}" data-k="${k}" data-d="-1" aria-label="Move up">↑</button><button class="ibtn" data-a="mv" data-v="${s.id}" data-k="${k}" data-d="1" aria-label="Move down">↓</button><button class="ibtn" data-a="rm" data-v="${s.id}" data-k="${k}" aria-label="Remove">✕</button></span></div>`});
h+=`</div><button class="btn ghost" data-a="add" data-v="${s.id}" style="margin-top:8px;width:100%">+ Add exercise</button>`}
h+=`</div>`});
h+=`</div></section>`}h+=`</div>`;$('#view').innerHTML=h;
}
function openPicker(sid){pick=pick&&pick.sid===sid?pick:{sid,cat:'all',gym:true,q:''};drawPicker()}
function drawPicker(){
const s=ED().s.find(x=>x.id===pick.sid);const q=pick.q.toLowerCase();
const list=EXS().filter(e=>(pick.cat==='all'||e.c===pick.cat)&&(!pick.gym||e.eq.every(x=>S.equip.includes(x)))&&(!q||e.n.toLowerCase().includes(q)));
let h=`<div class="shead"><h2>Add exercise</h2><button class="ibtn" data-a="close-pick" aria-label="Close">✕</button></div><input id="pq" type="text" placeholder="Search" value="${esc(pick.q)}" style="width:100%" aria-label="Search exercises"><div class="tabs" style="margin:10px 0">${[['all','All'],...Object.entries(CAT)].map(c=>`<button data-a="pcat" data-v="${c[0]}" aria-pressed="${pick.cat===c[0]}">${c[1]}</button>`).join('')}</div><label class="chk small"><input type="checkbox" id="pgym" ${pick.gym?'checked':''}> Only what my gym has</label><div class="pickl">`;
h+=list.map(e=>`<div class="prow"><button data-a="pickx" data-v="${e.id}" ${s.items.includes(e.id)?'disabled':''}><span><b>${esc(e.n)}</b><br><span class="small mute">${CAT[e.c]}${e.role==='main'?' · % of 1RM':''}${e.eq.length?' · '+e.eq.map(x=>EQ.find(q=>q[0]===x)[1].split(' ')[0].toLowerCase()).join(', '):' · no equipment'}</span></span>${s.items.includes(e.id)?'<span class="tag" style="color:var(--ok);border-color:var(--ok)">Added ✓</span>':e.coach?'<span class="tag coach">Coach</span>':e.cust?'<span class="tag">Mine</span>':''}</button>${CUES[e.id]?`<button class="ibtn info" data-a="guide" data-v="${e.id}" aria-label="How to do ${esc(e.n)}">?</button>`:''}</div>`).join('')||'<p class="mute">Nothing matches. Untick "Only what my gym has" or add your own exercise in Settings.</p>';
const si=ED().s.findIndex(x=>x.id===pick.sid),n=s.items.length;
h+=`</div><div class="pfoot"><span><b>${n}</b> exercise${n===1?'':'s'} in Session ${'ABCD'[si]||''}<span class="small mute"> · ${n<3?'aim for 3–4':n>4?'that\'s a lot':'good'}</span></span><button class="btn pri" data-a="close-pick">Done</button></div>`;
openSheet(h);
}

/* ---------- Progress ---------- */
let ro=null;
function renderProgress(){
const cw=nowWeek(),last=Math.max(0,Math.min(cw,18));
let h=`<div class="wrap"><section class="sec"><h2 style="font-size:36px">Progress</h2></section>`;
if(cw<0&&!L().length&&!T().length){$('#view').innerHTML=h+`<div class="card"><h3>Your lane is still empty</h3><p class="mute">Starting 28 December, every session you log fills a square here, and your 1RM tests show how much stronger you got. Want a preview?</p><button class="btn gold" data-a="demo-on">Show demo data</button></div></div>`;return}
let tgt=0,got=0;for(let w=0;w<=last;w++){tgt+=nSess(w);got+=Math.min(doneSids(w).length,nSess(w))}
let streak=0;for(let w=(doneSids(last).length>=nSess(last)?last:last-1);w>=0;w--){if(doneSids(w).length>=nSess(w))streak++;else break}
let ton=0;const byW=Array(19).fill(0);L().forEach(l=>l.items.forEach(it=>{const e=ex(it.ex);if(!e||!(it.kg>0)||!it.done)return;const p=P(l.wk);let v=0;if(e.role==='main')v=p.s*p.r;else if(e.role==='acc')v=p.s*p.r;else return;const m=(e.uni?2:1)*((e.ld==='db'||e.ld==='kb')&&!e.uni?2:1);byW[l.wk]+=it.kg*v*m}));byW.forEach(v=>ton+=v);
const pct=tgt?Math.round(got/tgt*100):0;
h+=`<p style="font-size:20px;margin:0 0 14px"><b>${got} of ${tgt}</b> planned sessions done${last>=0?' up to week '+last:''}.</p><div class="stats"><div><b>${pct}%</b><span class="small mute">consistency</span></div><div><b>${streak} wk</b><span class="small mute">on-target streak</span></div><div><b>${(ton/1000).toFixed(1)} t</b><span class="small mute">lifted, about ${Math.round(ton/1500)} cars</span></div></div>
<section class="sec"><h3>The lane, week by week</h3><p class="small mute" style="margin:4px 0 10px">Each column is a week, each square a session.</p><div class="grid19">`;
const rows=Math.max(...Array.from({length:19},(_,w)=>nSess(w)));
for(let r=0;r<rows;r++)for(let w=0;w<=18;w++){const n=nSess(w),d=doneSids(w).length;h+=`<i class="dot${r>=n?' x':''}${r<d?' f':''}" style="--c:${PH[P(w).ph][1]}"></i>`}
h+=`</div><div class="grid19 small mute" style="margin-top:4px">${Array.from({length:19},(_,w)=>`<span style="text-align:center;font-size:12px">${w%3===0?w:''}</span>`).join('')}</div></section>`;
h+=`<section class="sec"><h3>1RM: first test vs latest</h3><div style="margin-top:8px">`;
const rows1=LIFTS.map(l=>{const t=T().filter(t=>t.lift===l[0]).sort((a,b)=>a.date<b.date?-1:1);return{l,a:t[0],b:t[t.length-1]}}).filter(r=>r.a);
if(!rows1.length)h+=`<p class="mute">Log your week 0 test to start this chart.</p>`;else{h+=`<p class="small mute" style="margin:0 0 4px">Each row runs from 90% to 125% of your first test, so equal gaps mean equal % gains.</p>`;
rows1.forEach(r=>{const x=v=>(Math.max(0,Math.min(1,(v/r.a.kg-.9)/.35))*100).toFixed(1)+'%';const d=r.b.kg-r.a.kg;h+=`<div class="dumb"><b>${r.l[1]}</b><div class="track"><span class="ln" style="left:${x(r.a.kg)};width:calc(${x(r.b.kg)} - ${x(r.a.kg)})"></span><span class="a" style="left:${x(r.a.kg)}" title="${r.a.kg} kg"></span><span class="b" style="left:${x(r.b.kg)}" title="${r.b.kg} kg"></span></div><span class="v">${r.b.kg} kg${r.a!==r.b?`<br><span class="small" style="color:var(--ok)">${d>=0?'+':''}${d} kg · ${d>=0?'+':''}${Math.round(d/r.a.kg*100)}%</span>`:''}</span></div>`})}
h+=`</div></section>`;
h+=`<section class="sec"><h3>Weekly volume</h3><p class="small mute" style="margin:4px 0 8px">Kilograms moved (sets × reps × weight) in strength and accessory work.</p><div class="bars">`;const mxw=Math.max(...byW,1);
byW.forEach((v,w)=>{if(w>Math.max(last,0))return;h+=`<div class="br"><span class="mute">Wk ${w}</span><span><i style="width:${(v/mxw*100).toFixed(1)}%;--c:${PH[P(w).ph][1]}"></i></span><span>${v?(v/1000).toFixed(1)+' t':'–'}</span></div>`});
h+=`</div></section>`;
const logged=[...new Set(L().flatMap(l=>l.items.filter(i=>i.kg>0||i.reps>0).map(i=>i.ex)))].map(ex).filter(e=>e&&val({kg:1,reps:1},e));
h+=`<section class="sec"><h3>Weight & reps over time</h3>`;
if(!logged.length)h+=`<p class="mute">Log a weight or reps to see the trend.</p>`;else{if(!logged.find(e=>e.id===trendEx))trendEx=logged[0].id;h+=`<select id="trend" style="margin:8px 0;width:100%" aria-label="Exercise">${logged.map(e=>`<option value="${e.id}" ${e.id===trendEx?'selected':''}>${esc(e.n)}</option>`).join('')}</select><div class="fig"><svg id="tsvg" role="img" aria-label="Trend"></svg></div>`}
h+=`</section>`;
const pbs=logged.map(e=>{let b=null;L().forEach(l=>l.items.forEach(i=>{const v=val(i,e);if(i.ex===e.id&&v>0&&(!b||v>b.kg))b={kg:v,d:l.date}}));return{e,b}}).filter(p=>p.b).sort((a,b)=>a.b.d<b.b.d?1:-1).slice(0,8);
if(pbs.length)h+=`<section class="sec"><h3>Personal bests</h3><div>${pbs.map(p=>`<div class="item"><span>${esc(p.e.n)} <span class="small mute">· ${isReps(p.e)?'reps per set':LD[p.e.ld]}</span></span><span><b>${p.b.kg} ${unit(p.e)}</b> <span class="small mute">${fd(pd(p.b.d))}</span></span></div>`).join('')}</div></section>`;
$('#view').innerHTML=h+`</div>`;
const svg=$('#tsvg');if(ro)ro.disconnect();if(svg){const draw=()=>{const Wd=svg.clientWidth,Hd=svg.clientHeight;const te=ex(trendEx);const pts=L().flatMap(l=>l.items.filter(i=>i.ex===trendEx&&val(i,te)>0).map(i=>({t:pd(l.date).getTime(),kg:val(i,te),w:l.wk}))).sort((a,b)=>a.t-b.t);if(!pts.length){svg.innerHTML='';return}
const m={l:44,r:16,t:16,b:30},t0=pts[0].t,t1=Math.max(pts[pts.length-1].t,t0+864e5),k0=Math.min(...pts.map(p=>p.kg))*.9,k1=Math.max(...pts.map(p=>p.kg))*1.05;const X=t=>m.l+(t-t0)/(t1-t0)*(Wd-m.l-m.r),Y=k=>Hd-m.b-(k-k0)/(k1-k0)*(Hd-m.t-m.b);
let g='';const tick=(k1-k0)/3;for(let i=0;i<=3;i++){const k=k0+tick*i;g+=`<line x1="${m.l}" x2="${Wd-m.r}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--line)"/><text x="${m.l-6}" y="${Y(k)+4}" text-anchor="end">${Math.round(k)}</text>`}
g+=`<text x="${m.l}" y="${Hd-8}">${fd(new Date(t0))}</text><text x="${Wd-m.r}" y="${Hd-8}" text-anchor="end">${fd(new Date(t1))}</text>`;
g+=`<polyline fill="none" stroke="var(--pool)" stroke-width="3" stroke-linejoin="round" points="${pts.map(p=>X(p.t)+','+Y(p.kg)).join(' ')}"/>`;const best=pts.reduce((a,b)=>b.kg>=a.kg?b:a);
g+=pts.map(p=>`<circle cx="${X(p.t)}" cy="${Y(p.kg)}" r="${p===best?6:4}" fill="${p===best?'var(--gold)':'var(--pool)'}" stroke="var(--bg)" stroke-width="2"/>`).join('');g+=`<text x="${Math.min(X(best.t),Wd-60)}" y="${Math.max(Y(best.kg)-12,14)}" text-anchor="middle" style="fill:var(--ink);font-weight:700">${best.kg} ${unit(te)}</text>`;svg.innerHTML=g};
ro=new ResizeObserver(draw);ro.observe(svg)}
}

/* ---------- Settings ---------- */
let auth={busy:false,msg:''};
const ago=iso=>{if(!iso)return'';const m=Math.round((Date.now()-new Date(iso))/6e4);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'};
function syncLine(){const n=S.outbox?S.outbox.length:0;switch(store.status){case'synced':return`Saved to the cloud · ${ago(S.lastSync)}`;case'syncing':return'Syncing…';case'offline':return n?`Offline · ${n} change${n>1?'s':''} will sync when you're back online`:'Offline · everything is saved on this phone';case'error':return`Couldn't sync: ${esc(store.error)}. Your data is safe on this phone.`;default:return''}}
function accountHtml(){
if(demo)return'<p class="mute">Not available in demo mode.</p>';
if(store.status==='unconfigured')return'<p class="mute">Cloud backup isn\'t set up for this app yet. Your data is saved on this phone only.</p>';
if(store.user)return`<p style="margin:4px 0">Signed in as <b>${esc(store.user.email||'')}</b></p><p class="small mute" style="margin:0 0 8px">${syncLine()}</p><div class="row"><button class="btn ghost" data-a="syncnow">Sync now</button><button class="btn" data-a="signout">Sign out</button></div>`;
return`<p class="small mute" style="margin:4px 0 8px">Sign in to back up your sessions and use the app on more than one device. Only you can see your data.</p><button class="btn gbtn" data-a="google" ${auth.busy?'disabled':''}><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Sign in with Google</button>${auth.msg?`<p class="small" style="color:var(--warn)">${esc(auth.msg)}</p>`:''}`}
function renderMore(){
let h=`<div class="wrap"><section class="sec"><h2 style="font-size:36px">Settings</h2></section>
<section class="sec" id="acct"><h3>Account and cloud backup</h3>${accountHtml()}</section>
<section class="sec"><h3>My gym has</h3><p class="small mute" style="margin:4px 0">The exercise picker only shows what you can do.</p>${EQ.map(e=>`<label class="chk"><input type="checkbox" data-eq="${e[0]}" ${S.equip.includes(e[0])?'checked':''}> ${e[1]}</label>`).join('')}</section>
<section class="sec"><h3>1RM tests</h3><div style="margin-top:6px">${T().length?T().sort((a,b)=>a.date<b.date?1:-1).map(t=>`<div class="item"><span><b>${LIFTS.find(l=>l[0]===t.lift)[1]}</b> ${t.kg} kg<br><span class="small mute">Week ${t.wk} · ${fd(pd(t.date))}</span></span><button class="ibtn" data-a="tdel" data-v="${t.id}" aria-label="Delete test">✕</button></div>`).join(''):'<p class="mute">No tests yet.</p>'}</div><button class="btn ghost" data-a="test" style="margin-top:8px">Log a test now</button></section>
<section class="sec"><h3>Week-by-week numbers</h3><p class="small mute" style="margin:4px 0 8px">Every exercise uses the week's Sets × Reps at the % of your max.</p><div class="scroll"><table class="tbl"><thead><tr><th>Wk</th><th>Phase</th><th>Sets</th><th>Reps</th><th>%</th></tr></thead><tbody>${S.prog.filter(p=>p.w>0).map(p=>`<tr><td>${p.w}</td><td>${PH[p.ph][0].slice(0,6)}.</td>${['s','r','p'].map(f=>`<td><input type="number" inputmode="decimal" data-pw="${p.w}" data-pf="${f}" value="${esc(p[f])}" aria-label="Week ${p.w} ${f}"></td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="btn ghost" data-a="preset" style="margin-top:8px">Reset to suggested numbers</button></section>
<section class="sec"><h3>My max for other exercises</h3><p class="small mute" style="margin:4px 0 8px">For exercises without a 1RM test. Enter the most you have lifted for it, and the app works out each week's weight from the %. Leave empty to just enter weights yourself.</p>${(()=>{const ids=[...new Set([...Object.values(S.tpl),...Object.values(S.weeks||{})].flatMap(t=>t.s.flatMap(s=>s.items)))].map(ex).filter(e=>e&&weighted(e)&&!(e.role==='main'&&e.base));return ids.length?ids.map(e=>`<div class="item"><span>${esc(e.n)}${e.uni?' <span class="small mute">per side</span>':''}</span><span class="kg"><input type="number" inputmode="decimal" step="0.5" min="0" style="width:80px" data-max="${e.id}" value="${myMax(e.id)??''}" aria-label="${esc(e.n)} max in kg"> <span class="small mute">kg</span></span></div>`).join(''):'<p class="small mute">Add exercises to your plan first.</p>'})()}</section>
<section class="sec"><h3>Variation ratios</h3><p class="small mute" style="margin:4px 0 8px">Rough rules to get a target from a tested lift. Adjust them to you.</p>${EXS().filter(e=>e.role==='main'&&e.id!==e.base).map(e=>`<div class="item"><span>${esc(e.n)} <span class="small mute">× ${LIFTS.find(l=>l[0]===e.base)[1]} 1RM</span></span><input type="number" inputmode="decimal" step="0.05" data-ratio="${e.id}" value="${ratio(e)}" style="width:5.5em" aria-label="${esc(e.n)} ratio"></div>`).join('')}</section>
<section class="sec"><h3>My own exercises</h3>${S.custom.map(e=>`<div class="item"><span><b>${esc(e.n)}</b><br><span class="small mute">${CAT[e.c]} · ${e.role==='main'?'% of 1RM':e.role==='acc'?'% of my max':'tick only'}</span></span><button class="ibtn" data-a="cdel" data-v="${e.id}" aria-label="Delete exercise">✕</button></div>`).join('')}<button class="btn ghost" data-a="cnew" style="margin-top:8px">+ Add an exercise</button></section>
<section class="sec"><h3>Backup</h3><p class="small mute" style="margin:4px 0 8px">${store.user?'Your data is backed up to your account. A file backup is optional.':'Without signing in, your data lives only in this browser. Export a backup now and then.'} To move data from the old version of the app, export it there and import it here.</p><div class="row"><button class="btn pri" data-a="export">Export backup</button><label class="btn" style="display:inline-flex;align-items:center">Import backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div></section>
<section class="sec"><h3>Start over</h3><div class="row"><button class="btn ghost" data-a="demo-on">Try demo data</button><button class="btn danger" data-a="reset">Erase everything</button></div><p class="small mute">Weekly numbers are a suggestion built from the coach's ranges. Listen to your body, and drop the weight on a bad day.</p></section></div>`;
$('#view').innerHTML=h;
}
function openCustom(){openSheet(`<div class="shead"><h2>New exercise</h2><button class="ibtn" data-a="close" aria-label="Close">✕</button></div>
<label class="small mute" for="cn">Name</label><input id="cn" type="text" style="width:100%;margin-bottom:10px">
<div class="row"><div><label class="small mute" for="cc">Category</label><br><select id="cc">${Object.entries(CAT).map(c=>`<option value="${c[0]}">${c[1]}</option>`).join('')}</select></div><div><label class="small mute" for="cr">How it's prescribed</label><br><select id="cr"><option value="acc">% of my own max (accessory)</option><option value="main">% of a tested 1RM</option><option value="reps">Count reps (bodyweight)</option><option value="pow">Fixed sets × reps, tick only</option></select></div></div>
<div class="row" style="margin-top:10px"><div><label class="small mute" for="cl">Weight is</label><br><select id="cl">${Object.entries(LD).map(l=>`<option value="${l[0]}">${l[1]||'no weight'}</option>`).join('')}</select></div><div><label class="small mute" for="cb">Based on</label><br><select id="cb">${LIFTS.map(l=>`<option value="${l[0]}">${l[1]}</option>`).join('')}</select></div><div><label class="small mute" for="crt">Ratio</label><br><input id="crt" type="number" step="0.05" value="1" style="width:5em"></div></div>
<label class="small mute" for="crx" style="display:block;margin-top:10px">Sets × reps (tick-only exercises)</label><input id="crx" type="text" placeholder="e.g. 4 × 6" style="width:100%">
<label class="chk"><input type="checkbox" id="cu"> One side at a time (per arm / per leg)</label>
<p class="small mute">Needs:</p>${EQ.map(e=>`<label class="chk"><input type="checkbox" data-ceq="${e[0]}"> ${e[1]}</label>`).join('')}
<button class="btn pri" data-a="csave" style="width:100%;margin-top:12px">Add exercise</button>`)}
function confirmSheet(msg,act,yes='Yes, erase',cls='danger'){openSheet(`<h2>${msg}</h2><div class="row" style="margin-top:16px"><button class="btn ${cls}" data-a="${act}">${yes}</button><button class="btn" data-a="close">Cancel</button></div>`)}

/* ---------- Demo ---------- */
function makeDemo(){const d=fresh();const T=(ids)=>({id:uid(),kind:'ex',items:ids,wod:null});
d.tpl.acc={n:4,s:[T(['sq','bp','bor','pal']),T(['dl','pp','dbss','plk']),T(['fsq','inc','wpu','rt']),T(['pc','lun','dbsp','vup'])]};
d.tpl.trf={n:4,s:[T(['sq','bp','bxj','pal']),T(['pc','pp','brj','plk']),{id:uid(),kind:'wod',items:[],wod:'w35'},T(['dl','wpu','mbs','rt'])]};
d.tpl.rea=clone(d.tpl.trf);d.tpl.tap={n:2,s:[T(['sq','bp','pal']),T(['pc','pp','plk'])]};
const base={sq:100,bp:80,pp:70,pc:75,dl:130},gain={sq:10,bp:5,pp:5,pc:7.5,dl:12.5};
LIFTS.forEach(l=>{d.tests.push({id:uid(),lift:l[0],kg:base[l[0]],wk:0,date:'2026-12-30'});d.tests.push({id:uid(),lift:l[0],kg:base[l[0]]+gain[l[0]],wk:9,date:'2027-03-03'})});
const skip=new Set(['3-3','6-2','8-4']);let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
for(let w=1;w<=10;w++){const ph=d.prog[w].ph;d.tpl[ph].s.forEach((s,i)=>{if(skip.has(w+'-'+(i+1)))return;const p=d.prog[w];const date=ymd(addD(D0,w*7+i*2));d.logs.push({id:uid(),wk:w,sid:s.id,ph,date,wod:s.wod,wkg:null,items:s.kind==='wod'?wodsOf(s).map(id=>({wod:id,kg:82.5,done:true})):s.items.map(id=>{const e=BASE_EX.find(x=>x.id===id);let kg=null;if(e.role==='main'){const b=base[e.base]+(w>=9?gain[e.base]:gain[e.base]*w/9*.6);kg=r25(b*(e.r||1)*p.p/100)}else if(weighted(e))kg=r25({bor:50,dbss:16,wpu:5,inc:22,lun:16,dbsp:18,rt:10}[id]*(1+w*.03+rnd()*.04))||null;return{ex:id,kg,reps:isReps(e)?Math.round(({pu:6,bdip:10,pup:18,nor:4,ttb:8,hlr:10,vup:12,abw:8,dbug:10}[id]||8)*(1+w*.03+rnd()*.06)):null,done:true}})})})}
return d}

/* ---------- Router & events ---------- */
function render(){document.querySelectorAll('.tabbar button').forEach(b=>b.setAttribute('aria-current',b.dataset.v===tab?'page':'false'));$('#demo').hidden=!demo;
({today:renderToday,plan:renderPlan,prog:renderProgress,more:renderMore})[tab]()}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;if(b.tagName==='A')ev.preventDefault();
function loadCoach(){const keep=keptWks();if(keep.length>=18){toast('All weeks are done or underway: nothing to update');return}S.weeks=S.weeks||{};
for(const w of keep)if(!ownWk(w))S.weeks[w]=copyPlan(planOf(w));
S.tpl=clone(COACH_PLAN.tpl);for(let w=1;w<=18;w++){if(keep.includes(w))continue;if(COACH_PLAN.weeks[w])S.weeks[w]=clone(COACH_PLAN.weeks[w]);else delete S.weeks[w]}
S.coachFrom=new Date().toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});S.coachVer=COACH_PLAN.updated;save();planWk=null;tab='plan';render();toast(keep.length?`Coach's program loaded. Weeks ${keepTxt(keep)} kept as they were`:'Coach\'s program loaded')}
const sesById=id=>ED().s.find(s=>s.id===id);
switch(a){
case'tab':tab=v;scrollTo(0,0);render();break;
case'wk':vw=clampW(+v);render();break;
case'goplan':planPh=v;planWk=null;tab='plan';scrollTo(0,0);render();break;
case'open':openWorkout(v);break;
case'test':openTest();break;
case'close':closeSheet();break;
case'inc':{const it=ws.items[+v],f=b.dataset.f||'kg';if(f==='reps'&&it.reps==null){const e=ex(it.ex);it.reps=(lastReps(it.ex)||0)+(+b.dataset.d>0?1:0)}else it[f]=Math.max(0,(it[f]||0)+parseFloat(b.dataset.d));const inp=document.querySelector(`[data-i="${v}"]`);if(inp)inp.value=it[f];break}
case'done':{const it=ws.items[+v];it.done=!it.done;b.setAttribute('aria-pressed',it.done);b.textContent=it.done?'✓ Done':'Done';break}
case'wsave':{const{isNew,kind,...log}=ws;if(demo){const i=S.logs.findIndex(l=>l.id===log.id);if(i>=0)S.logs[i]=log;else S.logs.push(log)}else putLog(log);toast(isNew?'Session logged. Nice work!':'Saved');closeSheet();break}
case'wdel':if(demo)S.logs=S.logs.filter(l=>l.id!==ws.id);else delLog(ws.id);toast('Log deleted');closeSheet();break;
case'tsave':{const date=$('#tdate').value||ymd(today());let n=0;LIFTS.forEach(l=>{const kg=parseFloat($('#t_'+l[0]).value);if(kg>0){const old=T().find(t=>t.wk===testW&&t.lift===l[0]);const row={id:old?old.id:undefined,lift:l[0],kg,wk:testW,date};if(demo){S.tests=S.tests.filter(t=>t!==old);S.tests.push({...row,id:uid()})}else putTest(row);n++}});toast(n+' lifts saved');closeSheet();break}
case'tdel':if(demo)S.tests=S.tests.filter(t=>t.id!==v);else delTest(v);render();break;
case'pph':planPh=v;planWk=null;render();break;
case'pwk':planWk=v?+v:null;render();break;
case'goweek':planWk=+v;planPh=P(+v).ph;tab='plan';scrollTo(0,0);render();break;
case'wkown':S.weeks=S.weeks||{};S.weeks[planWk]=copyPlan(S.tpl[planPh]);save();render();toast(`Week ${planWk} now has its own sessions`);break;
case'wkprev':S.weeks=S.weeks||{};S.weeks[planWk]=copyPlan(planOf(planWk-1));save();render();toast(`Copied week ${planWk-1} into week ${planWk}`);break;
case'wkreset':delete S.weeks[planWk];save();render();toast(`Week ${planWk} uses the ${PH[planPh][0]} plan again`);break;
case'pn':ED().n=+v;save();render();break;
case'wodrm':{const s=sesById(v);const ids=wodsOf(s);ids.splice(+b.dataset.j,1);s.wods=ids;delete s.wod;save();render();break}
case'kind':sesById(v).kind=b.dataset.k;save();render();break;
case'mv':{const s=sesById(v),k=+b.dataset.k,j=k+(+b.dataset.d);if(j<0||j>=s.items.length)break;[s.items[k],s.items[j]]=[s.items[j],s.items[k]];save();render();break}
case'rm':sesById(v).items.splice(+b.dataset.k,1);save();render();break;
case'add':pick=null;openPicker(v);break;
case'pcat':pick.cat=v;drawPicker();break;
case'pickx':{const s=sesById(pick.sid);s.items.push(v);save();toast(ex(v).n+' added');drawPicker();break}
case'close-pick':closeSheet();break;
case'guide':openGuide(v);break;
case'close-guide':$('#guide').classList.remove('on');stopAnim();break;
case'copy':{S.tpl[planPh].s=clone(S.tpl[v].s).map(s=>({...s,id:uid()}));S.tpl[planPh].n=Math.max(planPh==='tap'?2:S.tpl[v].n,2);save();render();toast('Copied from '+PH[v][0]);break}
case'preset':S.prog=clone(DEF_PROG);save();render();toast('Suggested numbers restored');break;
case'cnew':openCustom();break;
case'csave':{const n=$('#cn').value.trim();if(!n){toast('Give it a name');break}const role=$('#cr').value,e={id:'c'+uid(),n,c:$('#cc').value,eq:[...document.querySelectorAll('[data-ceq]:checked')].map(x=>x.dataset.ceq),ld:role==='main'?'bb':role==='reps'?'none':$('#cl').value,role,uni:$('#cu').checked?1:0,cust:1};if(role==='main'){e.base=$('#cb').value;e.r=parseFloat($('#crt').value)||1}if(role==='pow')e.rx=$('#crx').value.trim()||'3 × 5';S.custom.push(e);save();toast('Exercise added');closeSheet();break}
case'cdel':S.custom=S.custom.filter(e=>e.id!==v);save();render();break;
case'export':doExport();break;
case'syncnow':sync();toast('Syncing…');break;
case'signout':signOut().then(()=>toast('Signed out'));break;
case'google':auth.busy=true;auth.msg='';render();signInWithGoogle().catch(e=>{auth.busy=false;auth.msg=(e&&e.message)||'Could not start Google sign-in.';render()});break;
case'coachload':{if(demo){toast('Exit demo mode first');break}const fw=firstOpenWk();if(!fw){toast('All weeks are done or underway: nothing to update');break}const has=Object.values(S.tpl).some(t=>t.s.some(s=>s.items.length||wodsOf(s).length))||Object.keys(S.weeks||{}).length;if(has){const kp=keptWks();confirmSheet(kp.length?`Use the coach's program? Weeks ${keepTxt(kp)} (done or underway) keep their sessions. Your logs and tests are kept.`:'Replace your plan with the coach\'s program? Your logs and tests are kept.','coachload2','Yes, use it','pri')}else loadCoach();break}
case'coachload2':closeSheet();loadCoach();break;
case'reset':confirmSheet('Erase all your sessions, tests and settings on this phone?','reset2');break;
case'reset2':if(demo){toast('Exit demo mode first');closeSheet();break}eraseAll();closeSheet();toast('Everything erased');break;
case'imp2':if(demo){toast('Exit demo mode first');closeSheet();break}importBackup(pendingImport);closeSheet();toast('Backup restored');break;
case'demo-on':if(!demo){S=makeDemo();demo=true;store.demo=true;vw=10;tab='prog';scrollTo(0,0)}render();break;
case'demo-off':demo=false;store.demo=false;S=store.S;vw=clampW(nowWeek());render();break;
case'copytxt':{const t=$('#exp');t.select();navigator.clipboard?.writeText(t.value).then(()=>toast('Copied'),()=>toast('Select the text and copy it'));break}
}});
document.addEventListener('input',ev=>{const t=ev.target;
if(t.dataset.i!==undefined&&ws){const v=parseFloat(t.value);if(t.dataset.i==='w')ws.wkg=v>0?v:null;else if(t.dataset.f==='reps'){const r=parseInt(t.value,10);ws.items[+t.dataset.i].reps=r>0?r:null}else ws.items[+t.dataset.i].kg=v>0?v:null}
if(t.id==='pq'){pick.q=t.value;const pos=t.selectionStart;drawPicker();const n=$('#pq');n.focus();n.setSelectionRange(pos,pos)}
if(t.id==='lguess')drawLadder();});
document.addEventListener('change',ev=>{const t=ev.target;
if(t.dataset.eq){const id=t.dataset.eq;S.equip=t.checked?[...new Set([...S.equip,id])]:S.equip.filter(x=>x!==id);save()}
if(t.dataset.wod){const s=ED().s.find(s=>s.id===t.dataset.wod);if(t.value){s.wods=[...wodsOf(s),t.value];delete s.wod;save()}render()}
if(t.dataset.pw){const p=S.prog[+t.dataset.pw],f=t.dataset.pf;p[f]=parseFloat(t.value)||0;save()}
if(t.dataset.max){const v=parseFloat(t.value);S.maxes=S.maxes||{};if(v>0)S.maxes[t.dataset.max]=v;else delete S.maxes[t.dataset.max];save()}
if(t.dataset.ratio){const v=parseFloat(t.value);if(v>0){S.ratios[t.dataset.ratio]=v;save()}}
if(t.id==='pgym'){pick.gym=t.checked;drawPicker()}
if(t.id==='trend'){trendEx=t.value;render()}
if(t.id==='lad'){ladder=t.value;const g=$('#lguess');g.value=rm(ladder)??'';drawLadder()}
if(t.id==='imp'&&t.files[0]){const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(![1,2].includes(d.v)||!Array.isArray(d.logs))throw 0;pendingImport=d;openSheet(`<h2>Restore this backup?</h2><p>${d.logs.filter(l=>!l.deleted).length} sessions and ${d.tests.filter(t=>!t.deleted).length} tests. They are added to what you have now, and your plan settings are replaced.</p><div class="row"><button class="btn pri" data-a="imp2">Restore</button><button class="btn" data-a="close">Cancel</button></div>`)}catch(e){toast('That file is not a backup from this app')}};r.readAsText(t.files[0]);t.value=''}
});
$('#sheet').addEventListener('click',e=>{if(e.target.id==='sheet')closeSheet()});

$('#guide').addEventListener('click',e=>{if(e.target.id==='guide'){$('#guide').classList.remove('on');stopAnim()}});
function openGuide(id){const e=ex(id),c=CUES[id];if(!e||!c)return;$('#guideIn').innerHTML=`<div class="shead"><div><h2>${esc(e.n)}</h2><div class="mute small">${CAT[e.c]}${LD[e.ld]?' · weight is '+LD[e.ld]:''}</div></div><button class="ibtn" data-a="close-guide" aria-label="Close">✕</button></div>${hasAnim(id)?'<svg class="anim" id="animsvg" role="img" aria-label="'+esc(e.n)+' demonstration"></svg>':''}<h3 style="margin:4px 0 0">Key points</h3><ol class="cues">${c.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`;$('#guide').classList.add('on');$('#guideIn').scrollTop=0;stopAnim();const sv=$('#animsvg');if(sv)stopAnim=mountAnim(sv,id)}
function doExport(){const txt=demo?JSON.stringify(S):exportBackup(),name='wc27-gym-backup-'+ymd(today())+'.json';
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast('Backup downloaded')}
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('#guide').classList.contains('on')){$('#guide').classList.remove('on');stopAnim()}else if($('#sheet').classList.contains('on'))closeSheet()});

// Move anyone still on the earlier default numbers to the coach's program; customised numbers are left alone.
function upgradeProg(){if(demo||!S.prog||S.prog.length!==OLD_PROG.length)return;if(S.prog.every((p,i)=>p.s===OLD_PROG[i][0]&&p.r===OLD_PROG[i][1]&&p.p===OLD_PROG[i][2])){S.prog=clone(DEF_PROG);save()}}
upgradeProg();
onStoreChange(()=>{if(!demo)S=store.S;upgradeProg();const a=document.activeElement;if(a&&a.closest&&a.closest('#view')&&/INPUT|SELECT|TEXTAREA/.test(a.tagName))return;render()});
render();
initCloud().then(render);
