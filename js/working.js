// ---- Show the working: an info button (ⓘ) next to a number opens the steps the maths took to reach it, with your own values in them ----
// The steps aren't a second copy of the maths: the model writes them down as it works (wk / wkRun in js/model.js), run again here the
// way the page ran it (the same monster, element and walking), so the working ends on the number the page shows. tests/model.test.mjs
// checks that for several jobs and attacks.

// each number: its name, what it's worked out against (mob: a monster, map: a map's mix, none: your attack alone), how to run it and how
// the page writes it (shown), and what the model leaves out of it (off)
const WK_NUM={
  dmg:{name:"Damage per hit",on:"mob",shown:v=>fmtN(v),run:x=>withEl(x.el,()=>wkRun("dmg",()=>dmgPerHit(x.m))),
    off:x=>["Every hit does the same: there's no random spread between hits.","Crits and misses aren't in it: they're in Uses per kill.",
      ...(C().a.type==="auto"&&dlLv()?["Duple Light's orbs come on top, at their chances: they're in Uses per kill."]:[]),
      ...(isSF()?["Each attack's physical hit comes on top of the bolt: it's in Uses per kill."]:[]),...attackOff()]},
  hit:{name:"Hit chance",on:"mob",shown:v=>`${Math.round(v)}%`,run:x=>withEl(x.el,()=>withSgMob(x.m,()=>wkRun("hit",()=>hitChance(x.m)))),
    off:()=>["Crits always land whatever the hit chance: Uses per kill counts them."]},
  uses:{name:"Uses per kill",on:"mob",shown:v=>isFinite(v)?v.toFixed(1):"–",run:x=>withEl(x.el,()=>withSgMob(x.m,()=>wkRun("uses",()=>usesPerKill(x.m)))),
    off:()=>["Only your own hits: other players' and your party's damage aren't counted.",...attackOff()]},
  time:{name:"Time a kill",on:"mob",shown:v=>isFinite(v)?`${v.toFixed(1)}s`:"–",row:"tot",
    off:()=>["Trips to town to sell or buy aren't counted."]},
  exp:{name:"EXP a minute",on:"mob",shown:(v,x)=>x.m.expUnknown?"?":fmtN(v),row:"epm",
    off:x=>[...(x.m.expUnknown?["There's no EXP data for this monster yet, so the page shows ?."]:[]),"Only kills: quest EXP isn't in it."]},
  zeny:{name:"Zeny an hour",on:"mob",shown:v=>fmtN(v),row:"zph",
    off:()=>["Drops with no known rate count as nothing.","HP items for the HP you lose aren't taken off here."]},
  hp:{name:"HP lost a minute",on:"mob",shown:v=>v==null?"–":fmtN(v),row:"hpm",
    off:()=>["Only its normal attacks: its skills aren't counted."]},
  mtime:{name:"Time a kill on the map",on:"map",shown:v=>isFinite(v)?`${v.toFixed(1)}s`:"–",map:"secT",off:()=>["Trips to town to sell or buy aren't counted."]},
  mexp:{name:"EXP a minute on the map",on:"map",shown:v=>fmtN(v),map:"epm",off:()=>["Monsters with no EXP data are left out.","Only kills: quest EXP isn't in it."]},
  mzeny:{name:"Zeny an hour on the map",on:"map",shown:v=>fmtN(v),map:"net",off:()=>["Drops with no known rate count as nothing."]},
  aspd:{name:"ASPD",on:"none",shown:v=>String(v),run:()=>wkRun("aspd",()=>aspdEff()),off:()=>[]},
  sp:{name:"SP use vs regen",on:"none",shown:v=>`${fmtN(v[0]*60)} / ${fmtN(v[1]*60)}`,run:()=>spWorking(),
    off:()=>["SP for buffs you keep up on yourself isn't counted, other than Duple Light and weapon endows."]}};
// what the attack's own note says it leaves out
const attackOff=()=>{const n=String(C().a.note||"");return /not (included|counted)|isn't counted|aren't counted/i.test(n)?[`${C().a.name}: ${n}`]:[]};
const withSgMob=(m,fn)=>{const k=SG_MOB;SG_MOB=m;try{return fn()}finally{SG_MOB=k}};
// SP use and SP back a second, each × 60 for the minute the tile shows (as renderChar works them out: against the monster picked)
function spWorking(){const a=wkRun("sp",()=>spNeedPerSec()),b=wkRun("sp",()=>regenPerSec());
  return {v:[a.v,b.v],steps:[{l:"SP use",v:null,u:"",n:"",head:true},...a.steps,{l:"× 60 = SP use a minute",v:a.v*60,u:"",n:""},
    {l:"SP back",v:null,u:"",n:"",head:true},...b.steps,{l:"× 60 = SP back a minute",v:b.v*60,u:"",n:""}]}}
// the number's working: {name, about (what it's against), v, shown, steps, off}. what: a monster ({…} or its id), or a map code
function working(key,what){const N=WK_NUM[key];if(!N)return null;const w=walkSec();let x={},about="";
  if(N.on==="mob"){const m=typeof what==="object"?what:MOB_BY_ID.get(+what);if(!m)return null;const r=mobRow(m,w);x={m,el:r.el2};about=`vs ${m.name}`}
  else if(N.on==="map"){const r=mapStats(what,w);if(!r)return null;x={mp:what,el:r.el2};about=`On ${mapName(what)||mapCode(what)}`}
  const res=N.run?N.run(x):N.row?withEl(x.el,()=>{const o=wkRun(key,()=>mobRow0x(x.m,w));return {v:o.v[N.row],steps:o.steps}})
    :withEl(x.el,()=>{const o=wkRun(key,()=>mapStats0(x.mp,w));return {v:o.v?o.v[N.map]:null,steps:o.steps}});
  if(x.el&&(convOn()||isSF()))about+=` · with ${isSF()?`${x.el} bolts`:convWith(x.el)}`;
  return {name:N.name,about,v:res.v,shown:N.shown(res.v,x),steps:res.steps,off:N.off(x)}}

// a step's value as words: 75%, ×1.2, 2.40 s, 1,234
const wkVal=s=>s.v==null?"":!isFinite(s.v)?"∞":s.u==="%"?`${wkN(s.v)}%`:s.u==="×"?`×${wkN(s.v,3)}`:s.u==="s"?`${wkN(s.v)} s`:s.u==="/s"?`${wkN(s.v,3)}/s`:wkN(s.v);
// the button: key one of WK_NUM's, arg the monster's id or the map's code. label names the number for screen readers
const wkHow=(key,arg,label)=>`<button type="button" class="wkHow" data-wk="${key}"${arg!=null?` data-wkarg="${esc(String(arg))}"`:""} title="Show the working" aria-label="How ${esc(label||WK_NUM[key].name)} is worked out"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.6v.1"/></svg></button>`;
function openWorking(key,arg){const d=$("wkDlg"),o=working(key,arg);if(!o)return;
  $("wkDlgTitle").textContent=o.name;$("wkDlgSub").textContent=[o.about,`${o.shown} on the page`].filter(Boolean).join(" · ");
  $("wkDlgBody").innerHTML=`<ol class="wkSteps">${o.steps.map(s=>`<li class="${s.head?"wkHead":/^=/.test(s.l)?"wkEq":""}"><div><span>${esc(s.l)}</span>${s.n?`<div class="note">${esc(s.n)}</div>`:""}</div><b class="mono">${esc(wkVal(s))}</b></li>`).join("")}</ol>`
    +(o.off.length?`<div class="wkOff"><b>Not counted</b><ul>${o.off.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>`:"")
    +`<p class="note">Worked out by the same maths as the number on the page, with your character as it is now. Steps show values rounded to 2 places; the maths keeps every digit until it says it rounds.</p>`;
  if(!d.open)d.showModal();$("wkDlgBody").scrollTop=0;$("wkDlgBody").focus({preventScroll:true})}
(function setupWorking(){const d=$("wkDlg");
  // anywhere on the page (capture: a button in a summary doesn't open or close its details, one in a tile doesn't click the tile)
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-wk]");if(!b)return;e.preventDefault();e.stopPropagation();openWorking(b.dataset.wk,b.dataset.wkarg)},true);
  d.addEventListener("click",e=>{if(e.target===d)d.close()});
  $("wkDlgClose").addEventListener("click",()=>d.close())})();
