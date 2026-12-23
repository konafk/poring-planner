// the skill check corrected four presets' damage % (Grimtooth 300%, the Monk combo's knuckle and STR, Acid Bomb's monster VIT, Axe Boomerang's
// weight) and moved cast times and delays to the in-game table: saved characters still on a preset take the new numbers at their learned level
// V5: cooldown and after-cast delay are kept apart (after-cast delay % only cuts the after-cast delay) and follow the learned level;
// V6: Throw Spirit Sphere 2400% at Lv5; V8: Excruciating Palm's 200 HP,
// Throw Spirit Sphere back to Global's 1600%, and the four V7 timings back to Global's; V7: Brandish Spear, Rapid Smiting, Axe Boomerang and Power Swing take the client's cast and delays, and Magnum Break, Cannon Spear
// and Napalm Vulcan their cooldown and after-cast delay apart, as the table has them
(function presetsV8(){if(state.presetsV8)return;state.presetsV8=true;const job=state.job;
  for(const j in state.chars){const c=state.chars[j],p=JOBS[j]&&c&&c.preset>=0&&JOBS[j].p[c.preset];if(p){state.job=j;c.a=levelPreset(p,c).a}}state.job=job;save()})();
// Double Attack is worked out from the skill (a.da: dagger only, the learned level) instead of 1.5 hits averaged into the Thief basic attack
// and Rogue's Shadow Spell presets: characters on one, and session snapshots taken on one, take the new preset
(function daV1(){if(state.daV1)return;state.daV1=true;const job=state.job,fix=(j,c)=>{const p=JOBS[j]&&c&&c.a&&c.preset>=0&&JOBS[j].p[c.preset];if(p&&p.da){state.job=j;c.a=levelPreset(p,c).a}};
  for(const j in state.chars)fix(j,state.chars[j]);state.sessions.forEach(s=>[s.snap,...(s.snapHist||[])].forEach(x=>{if(x)fix(s.job||job,x.c)}));state.job=job;save()})();
// Sage: Hindsight moved from the on / auto boxes in Sage options to its own attacks. A Spell Fist character with Hindsight on takes
// "Spell Fist + Hindsight"; every Sage preset takes its new name with its levels
(function sageHsV1(){if(state.sageHsV1)return;state.sageHsV1=true;const c=state.chars&&state.chars.Sage;if(!c)return;const s=c.sage||{};
  if(c.preset===0&&s.hsOn)c.preset=JOBS.Sage.p.findIndex(p=>p.type==="spellfist"&&p.sf!==false&&p.hs);delete s.hsOn;delete s.hsAuto;delete s.hsWorth;
  const p=c.preset>=0&&JOBS.Sage.p[c.preset];if(p)c.a=levelPreset(p,c).a;save()})();
// the trees of a job with learned levels L (Skills card and Skill tree tab); jobLv lifts the 2nd-job tree's points past the data's Job Lv 60,
// up to the 2nd-job cap of Job Lv 70 (69 points; 1st jobs stop at Job Lv 50, the data's 49 points)
const JOB_MAX2=70;
const treePts=(job,t,ti,jobLv)=>t.points!=null&&ti===treesOf(job).length-1&&SECOND(job)?Math.max(t.points,Math.min(JOB_MAX2,num(jobLv))-1):t.points;
// quest skills ("free" in the data) and the Novice skills in a 1st-job tree cost none of its points; the ones the job change gives can't be lowered
const treeUsed=(t,L)=>t.skills.reduce((a,s)=>a+(s.free||s.nov?0:L[s.slug]||0),0);
// each tree's points used and had: as in game, a 2nd job's points can also go on its 1st-job skills, so what the 1st-job tree uses past
// its own points (from) comes out of the 2nd-job tree's (spill). n: what counts against the tree's own points; over: past them in all
function treeTally(job,L,jobLv){const trees=treesOf(job),T=trees.map((t,ti)=>({used:treeUsed(t,L),pts:treePts(job,t,ti,jobLv),from:0,spill:0}));
  const a=T[T.length-2],b=T[T.length-1];if(SECOND(job)&&a&&a.pts!=null&&b.pts!=null&&a.used>a.pts){a.from=a.used-a.pts;b.spill=a.from}
  T.forEach(x=>{x.n=x.used-x.from+x.spill;x.over=x.pts!=null&&x.n>x.pts?x.n-x.pts:0});if(a&&b&&b.over)a.over=b.over;return T}
const tallyTxt=(x,trees,ti)=>x.from?`${x.used} / ${x.pts} (${x.from} of ${trees[ti+1].job}'s)`:x.spill?`${x.used} + ${x.spill} in ${trees[ti-1].job} = ${x.n} / ${x.pts}`:`${x.used}${x.pts!=null?" / "+x.pts:""}`;
function treesHtml(job,L,jobLv){const trees=treesOf(job),T=treeTally(job,L,jobLv);
  return trees.length?trees.map((t,ti)=>{const rows=Math.ceil((Math.max(0,...t.skills.map(s=>s.slot))+1)/7);
    const cells=Array.from({length:rows*7},(_,i)=>{const s=t.skills.find(x=>x.slot===i);if(!s)return '<div class="sk empty"></div>';const lv=L[s.slug]||0;
      return `<div class="sk${lv?" on":""}${s.passive?" pas":""}${s.free?" quest":""}" data-sk="${s.slug}">${s.nov&&s.def?'<span class="qtag" title="Learned as a Novice (Lv 9 to change job): no points of this job">Novice</span>':s.def?'<span class="qtag" title="Given at the job change: no skill points">Job</span>':s.free?'<span class="qtag" title="Quest skill: no skill points">Quest</span>':""}<button type="button" class="skico" data-pin aria-label="${esc(s.name)}: details to copy or share">${iconHtml("skill",s.slug)}</button><button type="button" class="nm" data-act="max"${s.def?" disabled":""}>${esc(s.name)}</button>
        <div class="lv"><button type="button" data-act="dn" aria-label="Lower"${s.def?" disabled":""}>−</button><span class="mono">${num(lv)}/${s.max}</span><button type="button" data-act="up" aria-label="Raise"${s.def?" disabled":""}>+</button></div></div>`}).join("");
    return `<div class="tree"><div class="bar"><b>${esc(t.job)}</b><span class="note${T[ti].over?" bad":""}">${tallyTxt(T[ti],trees,ti)} points</span></div><div class="skgrid">${cells}</div></div>`}).join(""):'<div class="note">No skill tree data for this job.</div>'}
function renderSkills(){const c=C(),L=learned(c),S=skOf(state.job);
  $("skillTrees").innerHTML=treesHtml(state.job,L,c.jobLv);if(SK_TIP.pin&&!S[SK_TIP.pin]){SK_TIP.pin=null;$("skTip").hidden=true}
  // your self-buffs are switched on as tiles in Buffs (Your skills), not in the Skills card: every self-buff of the job, each with its
  // icon and what its learned level gives; one not learned yet can't be ticked until you raise it in the Skills card
  const mine=Object.keys(SK_BUFF).filter(k=>S[k]);$("selfBuffWrap").hidden=!mine.length;
  $("selfBuffs").innerHTML=mine.map(k=>{const lv=skLv(c,k);return `<div class="eqrow"><label class="bar pbName"><input type="checkbox" data-f="on" data-buff="${k}" ${lv&&(c.buffs||{})[k]?"checked":""}${lv?"":" disabled"}>${iconHtml("skill",k)}${esc(S[k].name.trim())}${lv?` <span class="muted">Lv ${lv}</span>`:""}</label>
    <span class="note">${lv?esc(k==="peco-peco-ride"?rideTxt(c):skBuffTxt(S[k],lv).replace(/(?:,\s*)?Duration:?\s*[^,]*,?\s*/i,"")):'<span class="muted">Not learned: raise it in the Skills card</span>'}${lv&&SK_BUFF[k].w&&!SK_BUFF[k].w.includes(c.weapon)?` · <span class="warnc">needs ${esc(SK_BUFF[k].w.join(" / "))}</span>`:""}</span></div>`}).join("");
  ROOTQ("#preset option").forEach(o=>{const p=JOBS[state.job].p[+o.value];if(!p)return;const r=levelPreset(p,c);o.textContent=r.s&&(hasTree(c)||r.named)?(r.lv?r.a.name:`${p.name} (not learned)`):p.name})}
// hover or focus a skill: what it does, its damage formula (when the data has one), what it needs, and what its learned and next levels give
// (one tooltip per tree: tip and card are its elements, job and L the tree it shows)
function showSkTipIn(tip,card,job,L,cell){const t=$(tip.id),s=cell&&skOf(job)[cell.dataset.sk];tip.slug=s?s.slug:null;if(!s){t.hidden=true;return}
  const S=skOf(job),lv=L[s.slug]||0,fx=l=>skRow(s,l)[7],line=l=>fx(l)?`<div><span class="note">Lv ${l}${l>lv?" (next)":""}:</span> ${esc(fx(l))}</div>`:"",
    pre=(s.pre||[]).filter(([p])=>S[p]).map(([p,n])=>`<span class="${(L[p]||0)>=n?"":"warnc"}">${esc(S[p].name)} Lv ${n}</span>`);
  t.innerHTML=`<div class="bar">${iconHtml("skill",s.slug)}<b>${esc(s.name)}</b><span class="note">${s.passive?"Passive":"Active"}${s.nov&&s.def?" · Learned as a Novice, no points":s.def?" · Given at the job change":s.free?" · Quest skill, no points":""} · Lv ${lv}/${s.max}</span>${tip.pin===s.slug?'<button type="button" class="small skUnpin" data-skunpin aria-label="Close">✕</button>':""}</div>`+
    (s.desc?`<p>${esc(s.desc)}</p>`:"")+(s.f?`<div><span class="note">Damage:</span> ${esc(skfTxt(s.f))}%</div>`:"")+(pre.length?`<div><span class="note">Needs:</span> ${pre.join(", ")}</div>`:"")+(lv?line(lv):"")+(lv<s.max?line(lv+1):"")+
    (tip.pin===s.slug?`<div class="skActs"><button type="button" class="small" data-skcopy="name">Copy name</button>${s.desc?'<button type="button" class="small" data-skcopy="desc">Copy description</button>':""}<a class="infoShare" href="${esc(skillUrl(job,s.slug))}" data-skshare title="Copy a link that opens this skill on the Skill tree tab">${SHARE_IC}<span>Share</span></a></div>`
      :'<div class="note">Click its icon to copy or share</div>');
  t.classList.toggle("pin",tip.pin===s.slug);t.hidden=false;const box=$(card).getBoundingClientRect(),r=cell.getBoundingClientRect(),h=t.offsetHeight,
    up=r.bottom+h+8>innerHeight&&r.top-h-8>0;
  t.style.left=Math.max(8,Math.min(r.left-box.left,box.width-t.offsetWidth-8))+"px";t.style.top=(up?r.top-box.top-h-6:r.bottom-box.top+6)+"px"}
// hover, focus and the − / + / name buttons of a tree; act(slug, "up" | "dn" | "max") changes the level and redraws, and returns why it couldn't
// A click on a skill's icon (or its box) pins its details: they stay put, with Copy name, Copy description and Share, until ✕, Esc,
// a click elsewhere or another skill's icon
function wireTree(gridId,tip,card,job,L,act){const g=$(gridId),t=$(tip.id),cellOf=slug=>g.querySelector(`[data-sk="${slug}"]`),
    show=cell=>{if(tip.pin&&(!cell||cell.dataset.sk!==tip.pin))return;showSkTipIn(tip,card,job(),L(),cell)},
    unpin=()=>{if(!tip.pin)return;const c=cellOf(tip.pin);tip.pin=null;showSkTipIn(tip,card,job(),L(),null);if(c&&t.contains(document.activeElement))c.querySelector("[data-pin]").focus()};
  tip.pinAt=slug=>{tip.pin=slug;const c=cellOf(slug);showSkTipIn(tip,card,job(),L(),c);return c};
  g.addEventListener("mouseover",e=>{const cell=e.target.closest("[data-sk]");if(cell&&cell.dataset.sk!==tip.slug)show(cell)});
  g.addEventListener("mouseleave",()=>show(null));
  g.addEventListener("focusin",e=>show(e.target.closest("[data-sk]")));
  g.addEventListener("focusout",e=>{if(!g.contains(e.relatedTarget)&&!t.contains(e.relatedTarget))show(null)});
  g.addEventListener("click",e=>{const cell=e.target.closest("[data-sk]");if(!cell)return;const slug=cell.dataset.sk,b=e.target.closest("[data-act]");
    // from the keyboard, on to its buttons
    if(!b){if(tip.pin===slug)unpin();else{tip.pinAt(slug);if(!e.detail)t.querySelector("button").focus()}return}
    if(tip.pin&&tip.pin!==slug)tip.pin=null;act(slug,b.dataset.act);show(cellOf(slug))});
  t.addEventListener("click",async e=>{const s=skOf(job())[tip.pin];if(!s)return;
    if(e.target.closest("[data-skunpin]")){unpin();return}
    const cp=e.target.closest("[data-skcopy]");if(cp){const what=cp.dataset.skcopy==="name"?"Name":"Description";copyText(what==="Name"?s.name:s.desc,`${what} copied`);return}
    const sh=e.target.closest("[data-skshare]");if(!sh||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();
    if(navigator.share&&matchMedia("(pointer:coarse)").matches){try{await navigator.share({title:`${s.name} · Poring Planner`,url:sh.href});return}catch(err){if(err&&err.name==="AbortError")return}}
    copyText(sh.href,"Link copied")});
  // (a button the click redrew away was in the tree)
  document.addEventListener("click",e=>{if(tip.pin&&e.target.isConnected&&!t.contains(e.target)&&!g.contains(e.target))unpin()});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&tip.pin)unpin()})}
const SHARE_IC='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';
// to the clipboard, saying so; where the clipboard is refused, the older copy command, else a box to copy it from
async function copyText(txt,said){try{await navigator.clipboard.writeText(txt);showToast(said,2500);return}catch(err){}
  const a=document.createElement("textarea"),f=document.activeElement;a.value=txt;a.setAttribute("readonly","");a.style.cssText="position:fixed;top:0;left:0;opacity:0";
  document.body.append(a);a.select();let ok=false;try{ok=document.execCommand("copy")}catch(e){}a.remove();if(f&&f.focus)f.focus();
  if(ok)showToast(said,2500);else try{prompt("Copy this:",txt)}catch(e){showToast("This browser won't copy. Select the text to copy it.")}}
// a link to a skill: #skill/knight/bowling-bash opens the Skill tree tab on that job with the skill's details pinned
const skillUrl=(job,slug)=>location.origin+location.pathname+location.search+`#skill/${job.toLowerCase()}/${slug}`;
function hashSkill(h){const m=/^#skill\/([a-z]+)\/([a-z0-9-]+)$/i.exec(h||"");if(!m)return null;
  const job=Object.keys(SKILLS).find(j=>j.toLowerCase()===m[1].toLowerCase());return job&&skOf(job)[m[2]]?[job,m[2]]:null}
// read before start.js puts the open tab's link in the address bar
const SKILL_AT=hashSkill(location.hash);
// after the tab link's own handler (which scrolls to the top) and once the page has its layout: scroll to it, then pin (placed where it now is)
function openSkill(job,slug){skPlan().job=job;SKP_TIP.pin=null;$("skpNote").textContent="";save();showTab("skilltree");
  const go=()=>setTimeout(()=>{const c=$("skpTrees").querySelector(`[data-sk="${slug}"]`);if(!c||skPlan().job!==job)return;c.scrollIntoView({block:"center"});SKP_TIP.pinAt(slug)});
  if(document.readyState==="complete")go();else addEventListener("load",go,{once:true})}
addEventListener("hashchange",()=>{const x=hashSkill(location.hash);if(x)openSkill(...x)});
// − / + / name: one level down or up; the name maxes it, or clears it when it's maxed
function stepSkill(c,slug,act,job){const s=skOf(job)[slug],lv=skLv(c,slug,job);
  if(act==="up")raiseSkill(c,slug,lv+1,job);else if(act==="dn")return lowerSkill(c,slug,lv-1,job);else if(lv<s.max)raiseSkill(c,slug,s.max,job);else return lowerSkill(c,slug,0,job);return null}
const SK_TIP={id:"skTip",slug:null,pin:null};
wireTree("skillTrees",SK_TIP,"skillCard",()=>state.job,()=>learned(C()),(slug,act)=>{const c=C(),why=stepSkill(c,slug,act,state.job);
  $("skillNote").textContent=why?why.join(" · "):"";refreshPreset(c);save();renderSkills();syncChar();renderAll()});
$("skReset").addEventListener("click",()=>{const c=C();c.skills={};c.buffs={};refreshPreset(c);$("skillNote").textContent="";save();renderSkills();syncChar();renderAll()});
$("selfBuffs").addEventListener("change",e=>{const k=e.target.dataset.buff;if(!k)return;const c=C();c.buffs=c.buffs||{};c.buffs[k]=e.target.checked;save();renderSkills();renderAll()});

// ---- Skill tree tab (Simulators): try any job's tree without a character. state.skPlan = {job, jobLv: {job: Lv, blank = 70}, skills: {job: {slug: level}}};
// it never touches your characters unless you press "Use on my character" ----
// cleaned once per save it comes from (an imported backup brings its own)
const SKP_OK=new WeakSet();
const skPlan=()=>{if(SKP_OK.has(state.skPlan))return state.skPlan;const p=state.skPlan=objOr(state.skPlan);SKP_OK.add(p);if(!SKILLS[p.job])p.job=SKILLS[state.job]?state.job:"Novice";p.jobLv=objOr(p.jobLv);p.skills=objOr(p.skills);
  p.skills=Object.fromEntries(Object.entries(p.skills).filter(([j])=>SKILLS[j]).map(([j,L])=>[j,Object.fromEntries(Object.entries(objOr(L)).filter(([k,v])=>skOf(j)[k]&&+v>0).map(([k,v])=>[k,Math.min(skOf(j)[k].max,Math.round(+v))]))]));return p};
const planOf=()=>{const p=skPlan();return {skills:grantSkills(p.skills[p.job]||(p.skills[p.job]={}),p.job)}};
const SKP_TIP={id:"skpTip",slug:null,pin:null};
// the Job picker: each job's look and icon (classPicker, js/build-ui.js), made the first time the tab draws
let skpPick=null;
// fresh: the Job button's looks get new random hair (each time the tab opens)
function renderSkPlan(fresh){const p=skPlan(),job=p.job,L=planOf().skills,trees=treesOf(job),mine=state.chars[job],second=SECOND(job),jl=p.jobLv[job]||JOB_MAX2;
  (skpPick=skpPick||classPicker($("skpJob"),[["Novice & 1st jobs",j=>!SECOND(j)],["2nd jobs",SECOND]].map(([g,f])=>[g,Object.keys(SKILLS).filter(f)]),
    j=>{skPlan().job=j;$("skpNote").textContent="";save();renderSkPlan()}))(job,fresh);$("skpJobLvWrap").hidden=!second;$("skpJobLv").value=p.jobLv[job]||"";$("skpJobLv").placeholder=String(JOB_MAX2);
  // a 2nd job: who changes you to it and where (data/jobmasters.js)
  const jm=JOB_MASTERS[job];$("skpMaster").hidden=!jm;$("skpMaster").innerHTML=jm?`Job change: <b>${esc(jm[0])}</b>, ${esc(jm[1])} ${naviTag(jm[2])}`:"";
  // every 2nd job's Job Master, by 1st job; the tree's job is highlighted
  const jms=FIRST_JOBS.map(f=>Object.keys(JOB_MASTERS).filter(j=>FIRST_OF[j]===f));
  $("jobMasters").innerHTML=jms.map(js=>js.map((j,i)=>{const [npc,place,at]=JOB_MASTERS[j];
    return `<tr data-job="${esc(j)}"${j===job?' class="sel"':""}>${i?"":`<td class="name muted" rowspan="${js.length}">${esc(FIRST_OF[j])}</td>`}<td class="name"><b>${esc(j)}</b></td><td class="name">${esc(npc)}<div class="note">${esc(place)}</div></td><td>${naviTag(at)}</td></tr>`}).join("")).join("");
  $("skpTrees").innerHTML=treesHtml(job,L,jl);$("skpTip").hidden=true;SKP_TIP.slug=null;
  // a pinned skill's details stay pinned (with its new level) while it's this job's
  if(skOf(job)[SKP_TIP.pin])SKP_TIP.pinAt(SKP_TIP.pin);else SKP_TIP.pin=null;
  // what the plan takes: points per tree and the job level each tree needs (one point a job level after the first)
  // a 1st-job tree that borrows the 2nd job's points is full, and the 2nd job's job level counts what it lent
  const T=treeTally(job,L,jl),parts=trees.map((t,ti)=>{const x=T[ti];if(x.pts==null)return "";const left=x.pts-x.n,own=x.used-x.from;
    return `<span class="${x.over?"bad":""}"><b>${esc(t.job)}</b> ${esc(tallyTxt(x,trees,ti))}${x.over?` (${x.over} over)`:left>0?` · ${left} left`:" · full"}${x.n?` · Job Lv ${Math.min(own,x.pts)+x.spill+1}`:""}</span>`}).filter(Boolean);
  $("skpSum").innerHTML=parts.join(" <span class=\"muted\">·</span> ");
  $("skpLoad").hidden=!(mine&&hasTree(mine,job));$("skpUse").hidden=!mine;$("skpUse").textContent=`Use on my ${job}`;$("skpLoad").textContent=`Load my ${job}'s`}
wireTree("skpTrees",SKP_TIP,"skpCard",()=>skPlan().job,()=>planOf().skills,(slug,act)=>{const why=stepSkill(planOf(),slug,act,skPlan().job);
  $("skpNote").textContent=why?why.join(" · "):"";save();renderSkPlan()});
$("skpJobLv").addEventListener("change",e=>{const p=skPlan(),v=Math.min(JOB_MAX2,Math.round(num(e.target.value)));if(v>0)p.jobLv[p.job]=v;else delete p.jobLv[p.job];save();renderSkPlan()});
$("jobMasters").addEventListener("click",e=>{const tr=e.target.closest("tr[data-job]");if(!tr||!SKILLS[tr.dataset.job])return;
  skPlan().job=tr.dataset.job;$("skpNote").textContent="";save();renderSkPlan();$("skpCard").scrollIntoView({behavior:"smooth",block:"start"})});
$("skpReset").addEventListener("click",()=>{const p=skPlan();p.skills[p.job]={};$("skpNote").textContent="";save();renderSkPlan()});
$("skpLoad").addEventListener("click",()=>{const p=skPlan(),c=state.chars[p.job];if(!c)return;p.skills[p.job]={...(c.skills||{})};if(c.jobLv)p.jobLv[p.job]=num(c.jobLv);$("skpNote").textContent="";save();renderSkPlan()});
// copy the plan to your character of this job (the one the Character tab keeps for it); its switched-on buffs that aren't learned any more go off
$("skpUse").addEventListener("click",()=>{const p=skPlan(),job=p.job,c=state.chars[job];if(!c)return;const L=planOf().skills;
  if(hasTree(c,job)&&JSON.stringify(c.skills)!==JSON.stringify(L)&&!confirm(`Replace your ${job}'s learned skills with this tree?`))return;
  c.skills={...L};c.buffs=Object.fromEntries(Object.entries(c.buffs||{}).filter(([k,v])=>v&&L[k]>0));
  const cur=state.job;state.job=job;refreshPreset(c);state.job=cur;save();if(job===state.job){renderSkills();syncChar();renderAll()}renderSkPlan();
  showToast(`Your ${job} now has this skill tree`)});
