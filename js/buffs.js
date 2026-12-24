// ---- the Buffs card (Character tab): your skills', other players' and items' buffs as tiles (renderCons, renderAspdBuffs), the Element
// tiles, the clan, account buffs, and your own Consumables and Manual rows. What they add up to is in derive.js ----
// the tile's text, an element named in it ("Weapon element Fire", "Fire damage +20%") in its colour as elsewhere
const pbEffHtml=(b,lv)=>esc(pbEff(b,lv)).replace(new RegExp(`\\b(${AE.join("|")})\\b(?= damage| spells| and | monsters(?!')|$|,)`,"g"),'<span class="el $1">$1</span>');
// the Lv box sets the level. With a skill tree it raises the skill (and what it needs) or lowers it, which the tree refuses while a
// learned skill still needs it (returns why); without one it is the box's own level. Picking a level casts the skill again
function setConvLv(el,lv){const s=convSk(el),c=C();if(!s)return null;lv=Math.max(1,Math.min(s.max,Math.round(num(lv))));setConvItem(el,false);
  if(!hasTree(c)){c.convLv={...(c.convLv||{}),[el]:lv};return null}
  if(lv>skLv(c,s.slug)){raiseSkill(c,s.slug,lv);return null}return lowerSkill(c,s.slug,lv)}
// the Element tiles (Buffs): each element's skill (learned) and converter, one ticked at a time
function renderConvTiles(c=C()){const now=c.converters&&convFixed()?convFixed()+(convSkLv(convFixed())>0&&convItemOn(convFixed())?":item":""):"";
  const item=el=>{const id=(CONV_ITEMS[el]||{ids:[]}).ids[0];return [el+(convSkLv(el)>0?":item":""),el,/converter/.test(convName(el))||convSkLv(el)>0?`${el} converter`:convName(el),id?itemIcon(id):""]};
  const rows=[...convEls().flatMap(el=>convSkLv(el)>0?[[el,el,convSk(el).name.trim(),iconHtml("skill",convSk(el).slug)],...(CONV_ITEMS[el]?[item(el)]:[])]:[item(el)])];
  $("convTiles").innerHTML=rows.map(([v,el,name,ico])=>`<div class="eqrow" data-conv="${v}"><label class="bar pbName"><input type="checkbox" data-f="on" ${v===now?"checked":""}>${ico}${esc(name)}</label>
    <span class="note">Weapon element <span class="el ${el}">${el}</span></span></div>`).join("")}
function renderCons(){const c=C(),it=consItemsOf(c),ac=acctBuffsOf();
  // Blessing of Yggdrasil: the item's icon (23481, from the MVP Subjugation Reward Boxes), opening its details
  $("yggIcon").innerHTML=`<a href="#" data-info="item:23481" title="Blessing of Yggdrasil">${itemIcon(23481)}</a>`;
  $("acctBuffs").innerHTML=ACCT_BUFFS.map(p=>`<div class="eqrow" data-ab="${esc(p.name)}"><label class="bar pbName"><input type="checkbox" data-f="on" ${ac[p.name]?"checked":""}><a href="#" data-info="item:${p.id}" title="${esc(p.name)}">${itemIcon(p.id)}</a>${esc(p.name)}</label>
    <span class="note">${esc(p.eff||p.info)} · 30 or 7 days</span></div>`).join("");
  // the listed items: a tick, the item's icon (opens its details), the name, what it does
  {const p=CONS_PRESETS.find(x=>x.sec==="aspd");$("agiUpRow").innerHTML=`<div class="eqrow" data-ci="${esc(p.name)}"><label class="bar pbName"><input type="checkbox" data-f="on" ${it[p.name]?"checked":""}><a href="#" data-info="item:${p.id}" title="${esc(p.name)}">${itemIcon(p.id)}</a>${esc(p.name)}</label>
    <label class="bar agiUpAmt" title="The ASPD it adds, measured in game: your ASPD with the potion minus without it (at your AGI: the client says it scales like the ASPD potions). One value for every character">ASPD +<input class="w-2xs" type="number" min="0" max="20" step="1" id="agiUpAspd" value="${agiUpAspd()}"></label>
    <span class="note" id="agiUpNote">${esc(p.show)}</span></div>`}
  const ciTile=p=>`<div class="eqrow" data-ci="${esc(p.name)}"><label class="bar pbName"><input type="checkbox" data-f="on" ${it[p.name]?"checked":""}>${p.id?`<a href="#" data-info="item:${p.id}" title="${esc(p.name)}">${itemIcon(p.id)}</a>`:""}${esc(p.name)}</label>
    <span class="note">${esc(p.show||p.eff||p.info||"")}${p.note?` · ${esc(p.note)}`:""}</span></div>`;
  $("consItems").innerHTML=CONS_PRESETS.filter(p=>!p.sec).map(ciTile).join("");
  // cooking: a dish per stat, its icon opening its details
  // every tile has an icon: the dish picked, else the stat's +10 dish (Mixed Dish Lv.10)
  const foodIco=id=>id?`<a href="#" data-info="item:${id}" title="${esc(itemName(id))}">${itemIcon(id)}</a>`:"";
  const fd=foodOf(c);$("consFood").innerHTML=STAT6_UI.map(k=>{const id=+fd[k]||0,v=dishVal(k,id),K=k.toUpperCase(),top=(dishes()[k]||[]).slice(-1)[0];
    return `<div class="eqrow" data-food="${k}"><label class="bar pbName">${foodIco(v?id:top&&top[0])}${K} food
      <select data-f="dish" aria-label="${K} dish"><option value="">none</option>${(dishes()[k]||[]).map(([d,n])=>`<option value="${d}"${d===id&&v?" selected":""}>${K} +${n} · ${esc(itemName(d))}</option>`).join("")}</select></label>
      ${v?`<span class="note">${K} +${v} · the highest of this, Mixed Dish and Blessing of Yggdrasil counts</span>`:""}</div>`}).join("")+(()=>{const id=+fd.mix||0,v=mixVal(id);
    return `<div class="eqrow" data-food="mix"><label class="bar pbName">${foodIco(v?id:MIXED_DISH[MIXED_DISH.length-1][0])}Mixed Dish
      <select data-f="dish" aria-label="Mixed Dish"><option value="">none</option>${MIXED_DISH.map(([d,n])=>`<option value="${d}"${d===id?" selected":""}>All stats +${n} · Lv.${n}</option>`).join("")}</select></label>
      ${v?`<span class="note">All stats +${v} · per stat the highest of a stat dish, this and Blessing of Yggdrasil counts; its HP/SP recovery isn't counted</span>`:""}</div>`})();
  OWN_LISTS.forEach(L=>$(L.list).innerHTML=rowsOf(c,L.key).map((r,i)=>`<div class="eqrow" data-i="${i}">
    <input type="checkbox" data-f="on" ${r.on?"checked":""} aria-label="Use it">
    <input data-f="name" value="${esc(r.name||"")}" placeholder="name" class="w-2xl">
    <input data-f="eff" value="${esc(r.eff||"")}" placeholder="e.g. ATK +20, HIT +10, ASPD +10%" class="grow200">
    <button type="button" class="small danger" data-del aria-label="Remove">✕</button></div>`).join(""));consNote()}
// redrawn on every render (job and weapon change what's allowed), except while you're typing in it
function renderAspdBuffs(){const c=C(),k=potKey(c),act=document.activeElement;$("consOff").hidden=c.mode==="build"||addOnTop(c);
  $("clanSel").value=CLANS[c.clan]?c.clan:"";// in Job & level: what it gives goes in the field's tooltip, so the row keeps one height
  $("clanWrap").title=`The clan you joined at its Clan Master: a buff that stays on. ${CLANS[c.clan]?clanEff(CLANS[c.clan]):"Two stats +1, Max HP +30, Max SP +10"}.`+(c.mode==="build"?" Counted in Build from gear":" Counted only in Build from gear: your status window already shows it");
  // a tile per potion this job can drink, one ticked at a time (c.potOn, c.potType); below its Base Lv it can't be ticked.
  // The ticked one shows your ASPD with it and what it costs (potInfo, char.js)
  $("potTiles").innerHTML=Object.entries(ASPD_POT).filter(([key])=>potJobOk(key)).map(([key,p])=>{const lvOk=potLvOk(key),on=!!c.potOn&&key===k;
    return `<div class="eqrow" data-pot="${key}"><label class="bar pbName"><input type="checkbox" data-f="on" ${on?"checked":""}${lvOk?"":" disabled"}><a href="#" data-info="item:${p.id}" title="${esc(p.name)}">${itemIcon(p.id)}</a>${esc(p.name)}</label>
      <span class="note">ASPD potion value ${p.mod}${lvOk?"":` · <span class="warnc">Base Lv ${p.lv}+</span>`}${on?' · <span id="potInfo"></span>':""}</span></div>`}).join("");
  // grouped by the job that casts them (Acolyte and Priest together), in the order the jobs first come up in PBUFF; each heading
  // opens and closes its job (closed ones kept in this browser, PB_SHUT), and a closed one says how many of its buffs are on
  if(!$("pbuffList").contains(act))$("pbuffList").innerHTML=[...new Set(PBUFF.map(b=>pbGroup(b.job)))].sort((a,b)=>PB_ORDER.indexOf(a)-PB_ORDER.indexOf(b)).map(j=>{const shut=PB_SHUT.has(j);
    return `<h4 class="pbJob"><button type="button" class="pbTog" data-pbjob="${esc(j)}" aria-expanded="${!shut}">${esc(j)} <span class="pbOnN"></span></button></h4>`+PBUFF.filter(b=>pbGroup(b.job)===j).map(b=>{const o=pbuffOf(c)[b.k]||{},off=b.w&&!b.w.includes(c.weapon),own=PB_SELF[b.k]&&(c.buffs||{})[PB_SELF[b.k]]&&skLv(c,PB_SELF[b.k]),
      base=Object.keys(PB_OVER).find(x=>PB_OVER[x]===b.k),repl=o.on&&base&&PB_SELF[base]&&(c.buffs||{})[PB_SELF[base]]&&skLv(c,PB_SELF[base]);
    return `<div class="eqrow" data-pb="${b.k}"${shut?" hidden":""}><label class="bar pbName"><input type="checkbox" data-f="on" ${o.on?"checked":""}>${PB_ICON[b.k]?iconHtml("skill",PB_ICON[b.k]):""}${esc(b.name)}</label>
    ${b.lv?b.lv[3]?`<label class="bar">${b.lv[3]} <input data-f="lv" type="number" min="${b.lv[0]}" max="${b.lv[1]}" value="${pbLv(b,o)}" class="w-xs"></label>`
      // a skill level: picked from its levels (a Job Lv, as Clementia's, stays a box)
      :`<label class="bar">Lv <select data-f="lv" aria-label="${esc(b.name)} level">${Array.from({length:b.lv[1]-b.lv[0]+1},(_,i)=>b.lv[0]+i).map(n=>`<option value="${n}"${n===pbLv(b,o)?" selected":""}>${n}</option>`).join("")}</select></label>`:""}
    <span class="note"><span data-pbeff>${pbEffHtml(b,pbLv(b,o))}</span>${off?' · <span class="warnc">not with this weapon</span>':own&&!(PB_OVER[b.k]&&pbTicked(PB_OVER[b.k],c))?" · on under Your skills, counted there":repl?` · replaces your ${esc(PBUFF.find(x=>x.k===base).name)} from the Skills card`:""}</span></div>`}).join("")}).join("");
  // how many of each job's buffs are on (kept up to date even while the list isn't redrawn)
  $("pbuffList").querySelectorAll(".pbTog").forEach(b=>{const n=PBUFF.filter(x=>pbGroup(x.job)===b.dataset.pbjob&&(pbuffOf(c)[x.k]||{}).on).length;b.querySelector(".pbOnN").textContent=n?`· ${n} on`:""})}
// each section of Buffs (Your skills, Skill buffs, Element… Manual) opens and closes from its heading, kept in this browser
const KEY_CONSSHUT="rozero-farm-planner-consshut";
let CONS_SHUT=new Set();try{CONS_SHUT=new Set(JSON.parse(localStorage.getItem(KEY_CONSSHUT)||"[]"))}catch(e){}
const consSecSet=(blk,v)=>{blk.classList.toggle("shut",v);blk.querySelector(".secTog").setAttribute("aria-expanded",String(!v));v?CONS_SHUT.add(blk.dataset.blk):CONS_SHUT.delete(blk.dataset.blk)};
document.querySelectorAll("#consPanel .consBlk>h3.consSec").forEach(h=>{const blk=h.parentNode,b=document.createElement("button");
  b.type="button";b.className="pbTog secTog";b.append(...h.childNodes);h.append(b);consSecSet(blk,CONS_SHUT.has(blk.dataset.blk));
  b.addEventListener("click",()=>{consSecSet(blk,!blk.classList.contains("shut"));consShutSave()})});
// a job heading opens or closes that job's tiles
const KEY_PBSHUT="rozero-farm-planner-pbshut";
let PB_SHUT=new Set();try{PB_SHUT=new Set(JSON.parse(localStorage.getItem(KEY_PBSHUT)||"[]"))}catch(e){}
const pbJobSet=(j,shut)=>{shut?PB_SHUT.add(j):PB_SHUT.delete(j);$("pbuffList").querySelector(`.pbTog[data-pbjob="${CSS.escape(j)}"]`)?.setAttribute("aria-expanded",String(!shut));
  PBUFF.filter(x=>pbGroup(x.job)===j).forEach(x=>{const r=$("pbuffList").querySelector(`[data-pb="${x.k}"]`);if(r)r.hidden=shut})};
$("pbuffList").addEventListener("click",e=>{const b=e.target.closest(".pbTog");if(!b)return;pbJobSet(b.dataset.pbjob,!PB_SHUT.has(b.dataset.pbjob));consShutSave()});
// Open all / Close all beside the Buffs title: every section and every job; it says Close all while any of them is open
const consShutSave=()=>{try{localStorage.setItem(KEY_CONSSHUT,JSON.stringify([...CONS_SHUT]));localStorage.setItem(KEY_PBSHUT,JSON.stringify([...PB_SHUT]))}catch(e){}
  const anyOpen=[...document.querySelectorAll("#consPanel .consBlk")].some(b=>!b.classList.contains("shut"))||[...new Set(PBUFF.map(b=>pbGroup(b.job)))].some(j=>!PB_SHUT.has(j));
  $("consAll").textContent=anyOpen?"Close all":"Open all"};
$("consAll").addEventListener("click",e=>{e.preventDefault();const shut=$("consAll").textContent==="Close all";
  document.querySelectorAll("#consPanel .consBlk").forEach(b=>consSecSet(b,shut));[...new Set(PBUFF.map(b=>pbGroup(b.job)))].forEach(j=>pbJobSet(j,shut));consShutSave()});
consShutSave();
$("pbuffList").addEventListener("input",e=>{const f=e.target.dataset.f,row=e.target.closest("[data-pb]");if(!f||!row)return;const o=pbuffOf(C())[row.dataset.pb]||(pbuffOf(C())[row.dataset.pb]={});
  o[f]=f==="on"?e.target.checked:num(e.target.value);
  // one weapon element (Endow, Aspersio, Enchant Poison), one Sage ground skill, one Bard song, one dance and one ensemble at a time,
  // and one of Blessing / Clementia and of Increase AGI / Canto Candidus: ticking one unticks the others
  if(f==="on"&&o.on){const k=row.dataset.pb,pair=PB_PAIRS.find(p=>p.includes(k)),grp=x=>x.el?"el":x.gel?"gel":x.one||"",g=grp(PBUFF.find(y=>y.k===k));
    PBUFF.filter(x=>x.k!==k&&(g&&grp(x)===g||pair&&pair.includes(x.k))).forEach(x=>{const q=pbuffOf(C())[x.k];if(q)q.on=false;
      const box=$("pbuffList").querySelector(`[data-pb="${x.k}"] [data-f="on"]`);if(box)box.checked=false});
    // a weapon element from someone else replaces the one picked in Element (converter, your own skill)
    if(g==="el"){const c=C();c.converters=false;c.convEl=""}}
  // the list isn't redrawn while you type in it, so the effect text follows the level here
  {const b=PBUFF.find(x=>x.k===row.dataset.pb),el=row.querySelector("[data-pbeff]");if(b&&el)el.innerHTML=pbEffHtml(b,pbLv(b,o))}save();renderAll()});
// short names ("Sword"), to fit the Clan box in Job & level; its tooltip says what the clan picked gives
$("clanSel").innerHTML=`<option value="">none</option>`+Object.entries(CLANS).map(([k,x])=>`<option value="${k}">${esc(x.name.replace(/ Clan$/,""))}</option>`).join("");
$("clanSel").addEventListener("change",e=>{const c=C();if(e.target.value)c.clan=e.target.value;else delete c.clan;save();renderAll()});
$("addOnTop").addEventListener("change",e=>{C().addOnTop=e.target.checked;save();renderAll()});
$("potTiles").addEventListener("change",e=>{const row=e.target.closest("[data-pot]");if(!row||e.target.dataset.f!=="on")return;const c=C();
  if(e.target.checked){c.potOn=true;c.potType=row.dataset.pot}else c.potOn=false;save();renderAll()});
const consNote=()=>OWN_LISTS.forEach(L=>{const bad=rowsOf(C(),L.key).filter(r=>r.on).flatMap(r=>parseCons(r.eff).bad.map(x=>`${r.name||L.what}: ${x}`));
  $(L.note).innerHTML=bad.length?`<span class="bad">Not understood: ${bad.map(esc).join(", ")}</span>`:""});
$("consFood").addEventListener("change",e=>{const row=e.target.closest("[data-food]");if(!row||e.target.dataset.f!=="dish")return;const fd=foodOf(C());
  if(e.target.value)fd[row.dataset.food]=+e.target.value;else delete fd[row.dataset.food];save();renderCons();renderAll()});
$("agiUpRow").addEventListener("change",e=>{if(e.target.dataset.f!=="on")return;const it=consItemsOf(C()),n="Agi Up Potion";
  if(e.target.checked)it[n]=true;else delete it[n];save();renderAll()});
// the box: saved as you type, the note follows; empty counts as +1 until it's filled in
$("agiUpRow").addEventListener("input",e=>{if(e.target.id!=="agiUpAspd")return;const v=e.target.value.trim();if(v==="")delete state.agiUpAspd;else state.agiUpAspd=+v;
  $("agiUpNote").textContent=`ASPD +${agiUpAspd()}`;save();renderAll()});
$("agiUpRow").addEventListener("focusout",e=>{if(e.target.id==="agiUpAspd")e.target.value=agiUpAspd()});
$("acctBuffs").addEventListener("change",e=>{const row=e.target.closest("[data-ab]");if(!row||e.target.dataset.f!=="on")return;const ac=acctBuffsOf();
  if(e.target.checked)ac[row.dataset.ab]=true;else delete ac[row.dataset.ab];save();renderAll()});
["consItems","consFood"].forEach(id=>$(id).addEventListener("change",e=>{const row=e.target.closest("[data-ci]");if(!row||e.target.dataset.f!=="on")return;const it=consItemsOf(C());
  // ticking one of a group (excl: Growth Elixir and the Inn Buff) unticks the others
  if(e.target.checked){const x=(CONS_PRESETS.find(p=>p.name===row.dataset.ci)||{}).excl;if(x)CONS_PRESETS.forEach(p=>{if(p.excl===x)delete it[p.name]});it[row.dataset.ci]=true}
  else delete it[row.dataset.ci];save();renderCons();renderAll()}));
OWN_LISTS.forEach(L=>{
  if(L.add)$(L.add).addEventListener("click",()=>{rowsOf(C(),L.key).push({on:true,name:"",eff:""});save();renderCons();renderAll()});
  $(L.list).addEventListener("click",e=>{if(!e.target.closest("[data-del]"))return;rowsOf(C(),L.key).splice(+e.target.closest(".eqrow").dataset.i,1);save();renderCons();renderAll()});
  $(L.list).addEventListener("input",e=>{const f=e.target.dataset.f;if(!f)return;const r=rowsOf(C(),L.key)[+e.target.closest(".eqrow").dataset.i];
    r[f]=f==="on"?e.target.checked:e.target.value;save();renderAll();consNote()})});
// "Fire:item": the Fire converter for a Sage who has Endow Blaze; plain "Fire" is the Endow (or the converter without it)
// the Element tiles in Buffs: one at a time, unticking it leaves none; "Fire:item" is the converter for a Sage who has Endow Blaze
$("convTiles").addEventListener("change",e=>{const t=e.target.closest("[data-conv]");if(!t||e.target.dataset.f!=="on")return;
  const v=e.target.checked?t.dataset.conv:"",c=C(),[el,src]=v.split(":");c.converters=!!v;c.convEl=el;
  // one weapon element: an Element tile unticks Enchant Poison, Aspersio or a Sage's Endow in Skill buffs
  if(v)PBUFF.filter(x=>x.el).forEach(x=>{const q=pbuffOf(c)[x.k];if(q)q.on=false});
  if(v&&convSkLv(el)>0)setConvItem(el,src==="item");save();renderAll()});
// a converter's price: what players pay for it, the same price as the Market tab and its details popup
// an element skill's Lv box (Enchant Poison, the Sage's Endows): the skill tree's level once you set one, so the Skills card follows
$("convItems").addEventListener("change",e=>{const el=e.target.dataset.convlv;if(!el)return;const c=C(),why=e.target.value==="item"?(setConvItem(el,true),null):setConvLv(el,e.target.value);e.target.blur();
  refreshPreset(c);save();renderSkills();syncChar();renderAll();if(why)$("convNote").textContent=why.join(" · ")});
$("convItems").addEventListener("input",e=>{const id=e.target.dataset.convprice;if(!id)return;const v=num(e.target.value);if(v>0)state.prices[id]=v;else delete state.prices[id];save();renderAll()});
