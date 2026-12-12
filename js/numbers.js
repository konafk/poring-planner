// ---- Your numbers: the window beside the Character tab's cards (or floating over the page) ----
// Total abilities first: every bonus from gear, cards, affixes, sets, skills and buffs added up (Build from gear's sums, BUILD_LAST.acc),
// then the bonuses that only count for some skills or monsters, then the lines the model can't add up. The farming numbers (kill time,
// EXP and zeny, filled in by renderChar in js/render.js) come last, since they need a monster or a map picked.
// Each section opens and closes (state.numWin.secs); Float puts the window over the page, dragged by its title (state.numWin)

// the added-up bonuses, in the status window's order: [label, value, "%", good when >0 (false: good when <0)], and for the lines that
// make a number of the status window, that number before and after them (k: BUILD_LAST.orig / .fin; on the first line of a number only,
// so STR and STR % share one "1 → 19", as do ASPD, ASPD % and the potion)
function abilTotals(A,R){if(!A)return [];const S=["str","agi","vit","int","dex","luk"],out=[],seen=new Set(),add=(l,v,pct,up=true,k)=>{if(!v)return;
    const o={l,v,pct:!!pct,good:up?v>0:v<0};if(k&&R&&R.orig&&R.orig[k]!=null&&R.fin[k]!=null&&!seen.has(k)){seen.add(k);o.from=R.orig[k];o.to=R.fin[k]}out.push(o)};
  S.forEach(k=>add(k.toUpperCase(),A.st[k],0,true,k));S.forEach(k=>add(`${k.toUpperCase()} %`,A.stPct[k],1,true,k));
  add("ATK",A.atk,0,true,"atk");add("ATK %",A.atkPct,1);add("MATK",A.matk,0,true,"matk");add("MATK %",A.matkPct,1);add("HIT",A.hit,0,true,"hit");add("FLEE",A.flee,0,true,"flee");add("Perfect Dodge",A.pd,0,true,"pd");
  add("CRIT",A.crit,0,true,"crit");add("Crit damage",A.critDmg,1);add("ASPD",A.aspd,0,true,"aspd");add("ASPD %",A.aspdPct,1,true,"aspd");add("ASPD (potion)",A.aspdMod,0,true,"aspd");
  add("MaxHP",A.hp,0,true,"hp");add("MaxHP %",A.hpPct,1,true,"hp");add("MaxSP",A.sp,0,true,"sp");add("MaxSP %",A.spPct,1,true,"sp");add("DEF",A.def,0,true,"def");add("VIT DEF",A.vitDef,1);add("MDEF",A.mdef,0,true,"mdef");
  add("Damage",A.phys.all,1);add("Magic damage",A.magic.all,1);add("Melee damage",A.melee,1);add("Ranged damage",A.ranged,1);add("Skill damage",A.skill,1);
  // the cast and delay cuts are kept as positive cuts: shown as the −x% the item says
  add("Variable cast",-A.vct,1,false);add("Fixed cast",-A.fct,1,false);add("After-cast delay",-A.acd,1,false);
  add("Ignore DEF",A.ignDef,1);add("Ignore MDEF",A.ignMdef,1);add("SP cost",A.spCost,1,false);add("HP recovery",A.hpRec,1);add("SP recovery",A.spRec,1);
  add("EXP",A.exp.all,1);add("Drop rate",A.drop,1);
  if(A.wEle)out.push({l:"Weapon element",txt:A.wEle});return out}
// the bonuses that count only against some monsters or for some skills, as sentences
function abilCond(A){if(!A)return [];const out=[],sg=v=>`${v>0?"+":"−"}${Math.abs(v)}`,vs=(ch,t)=>ch==="kind"?(String(t).toLowerCase()==="boss"?"Boss":"normal monsters"):`${t}${ch==="size"?" size":ch==="ele"?" element":""}`;
  const each=(o,f)=>Object.entries(o||{}).forEach(([k,v])=>{if(v)f(k,v)});
  ["race","size","ele","kind","group"].forEach(ch=>{each(A.phys[ch],(t,v)=>out.push({t:`Physical damage vs ${vs(ch,t)} ${sg(v)}%`,good:v>0}));
    each(A.magic[ch],(t,v)=>out.push({t:`Magic damage vs ${vs(ch,t)} ${sg(v)}%`,good:v>0}))});
  each(A.myEle,(t,v)=>out.push({t:`${t} magic damage ${sg(v)}%`,good:v>0}));
  each(A.critRace,(t,v)=>out.push({t:`CRIT vs ${t} ${sg(v)}`,good:v>0}));
  ["def","mdef"].forEach(d=>["race","size","ele","kind"].forEach(ch=>each(A.ign[d][ch],(t,v)=>out.push({t:`Ignore ${d.toUpperCase()} of ${vs(ch,t)} ${sg(v)}%`,good:v>0}))));
  ["race","size","ele","kind"].forEach(ch=>each(A.taken[ch],(t,v)=>out.push({t:`Damage taken from ${vs(ch,t)} ${sg(v)}%`,good:v<0})));
  each(A.exp.race,(t,v)=>out.push({t:`EXP from ${t} ${sg(v)}%`,good:v>0}));
  each(A.skillOf,(s,v)=>out.push({t:`${s} damage ${sg(v)}%`,good:v>0}));
  each(A.vctOf,(s,v)=>out.push({t:`${s}: variable cast ${sg(-v)}%`,good:v>0}));
  each(A.fctOf,(s,v)=>out.push({t:`${s}: fixed cast ${sg(-v)}%`,good:v>0}));
  return out}
function renderNumWin(){const r=typeof BUILD_LAST!=="undefined"?BUILD_LAST:null,A=r&&r.acc,c=C(),build=c.mode==="build";
  const msg=t=>`<div class="note">${t}</div>`,num=(k,n)=>{const e=document.querySelector(`#numWin [data-numsec="${k}"] .numN`);if(e)e.textContent=n?String(n):""};
  const tot=abilTotals(A,r),cond=abilCond(A),off=r?r.unmodelled||[]:[];
  $("numAbil").innerHTML=!build?msg("Added up in Build from gear: your gear, cards, sets and buffs."):tot.length?tot.map(x=>`<div class="numRow"><span>${esc(x.l)}</span>${x.from!=null?`<span class="numFt mono" title="Before → after these bonuses">${fmtN(x.from)} → <b>${fmtN(x.to)}</b></span>`:""}<b class="${x.txt?"":x.good?"good":"bad"}">${x.txt?esc(x.txt):`${x.v>0?"+":"−"}${fmtN(Math.abs(x.v))}${x.pct?"%":""}`}</b></div>`).join(""):msg("No bonuses yet: put on gear or tick a buff.");
  // Only some skills or monsters and Not added up show only when there's something in them
  $("numCond").innerHTML=cond.map(x=>`<div class="${x.good?"good":"bad"}">${esc(x.t)}</div>`).join("");$("numCond").closest("[data-numsec]").hidden=!(build&&cond.length);
  $("numOff").innerHTML=off.length?off.map(x=>`<div>${esc(x)}</div>`).join(""):"";$("numOff").closest("[data-numsec]").hidden=!(build&&off.length);
  num("abil",build&&tot.length);num("cond",build&&cond.length);num("off",build&&off.length);numWinApply()}
// open / closed sections, and the window floating or pinned
function numWinApply(){const el=$("numWin"),f=state.numWin;if(!el||!el.classList)return;
  el.querySelectorAll("[data-numsec]").forEach(s=>{const open=f.secs[s.dataset.numsec]!==false;s.classList.toggle("shut",!open);s.querySelector(".numSum").setAttribute("aria-expanded",String(open))});
  el.classList.toggle("floating",!!f.on);const b=$("numFloat");b.textContent=f.on?"Pin to page":"Float";b.setAttribute("aria-pressed",String(!!f.on));
  if(!f.on){el.style.left=el.style.top="";return}
  const de=document.documentElement,w=de&&de.clientWidth||1200,h=de&&de.clientHeight||800,r=el.getBoundingClientRect();
  const x=f.x==null?w-(r.width||440)-24:f.x,y=f.y==null?80:f.y;
  el.style.left=Math.round(Math.max(8,Math.min(x,w-Math.min(r.width||440,w)-8)))+"px";el.style.top=Math.round(Math.max(8,Math.min(y,h-Math.min(r.height||400,h)-8)))+"px"}
{const el=$("numWin");
  el.addEventListener("click",e=>{const s=e.target.closest(".numSum");if(!s)return;const k=s.closest("[data-numsec]").dataset.numsec;state.numWin.secs[k]=state.numWin.secs[k]===false;save();numWinApply()});
  $("numFloat").addEventListener("click",()=>{state.numWin.on=!state.numWin.on;save();numWinApply()});
  // the bottom dock on narrower screens shows only the farming numbers: All numbers opens the whole window
  $("numMore").addEventListener("click",()=>{state.numWin.on=true;save();numWinApply()});
  const hd=el.querySelector(".numHead");let drag=null;
  hd.addEventListener("pointerdown",e=>{if(!state.numWin.on||e.button!==0||e.target.closest("button"))return;const r=el.getBoundingClientRect();
    drag={x:e.clientX-r.left,y:e.clientY-r.top,sx:e.clientX,sy:e.clientY,moved:false};hd.setPointerCapture(e.pointerId)});
  hd.addEventListener("pointermove",e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<4)return;drag.moved=true;
    state.numWin.x=e.clientX-drag.x;state.numWin.y=e.clientY-drag.y;numWinApply()});
  hd.addEventListener("pointerup",()=>{if(!drag)return;const moved=drag.moved;drag=null;if(moved)save()});
  if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("resize",()=>numWinApply())}
