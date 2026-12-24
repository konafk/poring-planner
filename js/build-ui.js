// ---- Build from gear: the gear editor, the status window and the checks against the game. The other gear sets are in gearsets.js, the
// equipment window and looks in look.js, the bonus maths in build.js. In "build" mode the stat fields are computed from base stats + gear (build.js) and shown read-only ----
// "Check against the game": [key, label, computed total]
// compared with what the build computes (MX.build), not with c, since typed Max HP / SP replace the computed ones
const CHECKS=[["atk","ATK",F=>sumStat(F.atkTxt)],["matk","MATK",F=>sumStat(F.matkTxt)],["hit","HIT",F=>sumStat(F.hitTxt)],["flee","FLEE",F=>parseFloat(String(F.fleeTxt).split("+")[0])||0],
  ["aspd","ASPD",F=>F.aspd],["def","DEF",F=>sumStat(F.defTxt)],["hp","Max HP",F=>F.maxHp],["sp","Max SP",F=>F.maxSp]];
const BUILT_IDS=["atkPct","matkPct","atkTxt","matkTxt","hitTxt","fleeTxt","aspd","defTxt","maxHp","maxSp","intTxt","wAtk","lw","lwAtk","lwElem","crit","critDmg","rangePct","skillPct","vctPct","fctPct","acdPct","ignDef","ignMdef","st_str","st_agi","st_vit","st_dex","st_luk","weapon","wElem"];
const jobSlug=()=>state.job.toLowerCase();
// gear lists the job family ("swordsman" covers Knight and Crusader), so a 2nd job also matches its 1st job
const FIRST_OF=BUILD.FIRST_OF;
const canWear=it=>!it.jobs||!it.jobs.length||it.jobs.includes(jobSlug())||(FIRST_OF[state.job]&&it.jobs.includes(FIRST_OF[state.job].toLowerCase()));
// item picker labels: the name; when two items share a name, the slot count as the game writes it ("Arc Wand [1]", "Arc Wand [2]").
// Copies alike in everything but the id (Damascus 1222 and 510137) share the label and the list keeps the first; the id is added only
// when same-named, same-slot items differ
const itemKey=it=>JSON.stringify({...it,id:0,slug:0,jobs:[...new Set(it.jobs||[])].sort()});
const labelOf=(it,list)=>{const same=list.filter(x=>x.name===it.name);if(same.length<2)return it.name;
  const n=it.slots||0,l=n?`${it.name} [${n}]`:it.name,k=itemKey(it);return same.some(x=>(x.slots||0)===n&&itemKey(x)!==k)?`${l} #${it.id}`:l};
const pickList=(list)=>{const m=new Map();list.forEach(it=>{const l=labelOf(it,list);if(!m.has(l))m.set(l,it.id)});return m};
let GEAR_LISTS={};
// an Assassin's Shield row also takes a left-hand dagger, one-handed sword or one-handed axe
const leftHandOk=it=>state.job==="Assassin"&&(it.slot||[]).includes("weapon")&&BUILD.DUAL_W.includes(BUILD.WTYPE[it.type]);
function gearChoices(slot){const s=BUILD.SLOTS.find(x=>x.k===slot);return (typeof EQUIP!=="undefined"?EQUIP:[]).filter(it=>((it.slot||[]).some(x=>s.takes.includes(x))||slot==="shield"&&leftHandOk(it))&&canWear(it))}
// cards follow the item: a weapon in the Shield row takes weapon cards
function cardChoices(slot,it){const cs=it&&(it.slot||[]).includes("weapon")?"weapon":BUILD.CARD_FOR[slot];return (typeof CARDS!=="undefined"?CARDS:[]).filter(c=>(c.slot||[]).some(x=>x===cs||x.startsWith(cs)))}
// the name a card gives its gear in the equipment window ("Healing" for Vitata Card; affix in data/cards.js), so the boxes also take
// what a screenshot shows
const cardName=c=>(c.affix??(BUILD.item(c.id)||{}).affix)||"";
const readGear=(slot,text,items)=>BUILD.readGearName(text,items||gearChoices(slot),it=>cardChoices(slot,it),cardName);
// random options: a list per option the item rolled, plus an empty one to add the next (any item takes up to OPT_MAX). Each list holds
// the affixes the row's gear rolls (BUILD.optChoices: a weapon by its type, also in the Shield row; every option for parts the database has
// no pool for), with its min–max on the value box. An option saved before that this gear can't roll stays, listed under "Saved"
const OPT_HTML={};
// rows replacing typed option text keep the typed lines that match no option (g.optsText), so none are lost
const optSet=(g,rows)=>{const bad=BUILD.optBad(g.opts);g.opts=rows;if(bad.length)g.optsText=[g.optsText,...bad].filter(Boolean).join(", ")};
// under the lists: the typed lines kept (not counted, with a remove link), and the limit once it's reached
const optKept=g=>[g.optsText,...BUILD.optBad(g.opts)].filter(Boolean).join(", ");
const optDrop=g=>{g.opts=BUILD.optRows(g.opts);delete g.optsText};
const optFoot=(g,n)=>(optKept(g)?`<div class="note">Kept as typed, not counted: ${esc(optKept(g))} · <a href="#" data-optsdrop>remove</a></div>`:"")+(n>=BUILD.OPT_MAX?`<div class="note">max ${BUILD.OPT_MAX} options (the most an item rolls)</div>`:"");
const optList=ch=>{const gs=[...new Set(ch.map(o=>o.g))];
  return gs.map(g=>`<optgroup label="${esc(g)}">${ch.filter(o=>o.g===g).map(o=>`<option value="${o.k}">${esc(o.name||o.label)}${o.range?` (${o.range[0]}${o.range[1]!==o.range[0]?"–"+o.range[1]:""})`:""}</option>`).join("")}</optgroup>`).join("")};
function optBoxes(slot,g,it){const ch=BUILD.optChoices(slot,it),gk=BUILD.optGear(slot,it)||"all",list=OPT_HTML[gk]||(OPT_HTML[gk]=optList(ch)),rows=BUILD.optRows(g.opts);
  const one=(x,i)=>{const o=x&&ch.find(c=>c.k===x.k),saved=x&&!o?BUILD.OPTIONS.find(c=>c.k===x.k):null,r=o&&o.range,ess=(o||saved||{}).ess;
    return `<div class="opt"><select data-opt="${i}"${x?"":` class="optAdd"`}><option value="">${x?"remove":slot==="special"?"+ enchant":"+ affix/enchant"}</option>${saved?`<optgroup label="Saved"><option value="${saved.k}">${esc(saved.name||saved.label)}</option></optgroup>`:""}${list}</select>${x&&!ess&&!(o||saved||{}).flag?`<input data-optv="${i}" type="number" step="any"${r?` min="${r[0]}" max="${r[1]}" placeholder="${r[0]}–${r[1]}" title="${esc(o.name||o.label)}: ${r[0]}–${r[1]}"`:""} value="${esc(x.v??"")}">`:""}</div>${ess?`<div class="note essFx">${esc(ess.t)}</div>`:""}`};
  return `<div class="opts">${rows.map(one).join("")}${rows.length<BUILD.OPT_MAX?one(null,rows.length):""}${optFoot(g,rows.length)}</div>`}
// costume enchant stones: a list per costume slot, each stone with what it gives
const STONE_FX={str:"STR",agi:"AGI",vit:"VIT",int:"INT",dex:"DEX",luk:"LUK",crit:"CRIT",hit:"HIT",flee:"FLEE",def:"DEF",mdef:"MDEF",hp:"MaxHP",sp:"MaxSP",aspd:"ASPD",
  atk:"ATK",matk:"MATK",exp_percent:"EXP %",damage_percent:"Physical damage %",hp_recovery_percent:"HP recovery %",heal_amount_percent:"Heal effect %",heal_received_percent:"Heal received %",item_heal_percent:"HP from items %",attack_delay_percent:"After-attack delay %",atk_percent:"ATK %",matk_percent:"MATK %",hp_percent:"MaxHP %",sp_percent:"MaxSP %",crit_damage_percent:"Critical damage %",cast_time_variable_percent:"Variable cast %"};
const stoneFx=x=>x.off&&!x.b.length?x.off:x.b.map(([t,k,g,v])=>{if(t==="hp_per_10s")return `Recovers ${v} HP every 10 seconds`;if(t==="double_attack")return `Double Attack Lv ${v} with any weapon`;if(t==="sp_per_kill")return `Recovers ${v} SP per kill`;const l=k==="size"?`Damage vs ${g} %`:t==="damage_taken_percent"?`${g[0].toUpperCase()+g.slice(1)} resist %`:STONE_FX[t]||t,pc=/ %$/.test(l);
  if(t==="damage_taken_percent")v=-v;return `${l.replace(/ %$/,"")} ${v>0?"+":""}${v}${pc?"%":""}`}).join(", ");
// a stone goes on the costume in its slot: b.special.costume = {slot: costume id}, picked from the costumes that take the slot
// (data/costumes.js; names from data/clientitems.js). A costume that takes more than one slot (Upper / Middle) is in each of them
const costumeName=id=>(typeof CLIENT_ITEMS!=="undefined"&&CLIENT_ITEMS[id]||[])[0]||"";
const COSTUME_LISTS={};
const costumesFor=k=>COSTUME_LISTS[k]||(COSTUME_LISTS[k]=(typeof COSTUMES!=="undefined"?Object.entries(COSTUMES):[]).filter(([id,s])=>s.includes(k)&&costumeName(id))
  .map(([id])=>[costumeName(id),+id]).sort((a,b)=>a[0].localeCompare(b[0])));
function costumeLists(){if($("costumeLists").childElementCount)return;
  $("costumeLists").innerHTML=BUILD.STONE_SLOTS.map(z=>`<datalist id="cos_${z.k}">${costumesFor(z.k).map(([n])=>`<option value="${esc(n)}">`).join("")}</datalist>`).join("")}
// the Special Equipment table, a row a slot like the gear table: a costume per costume slot with its enchant stone, the Taming Ring
// (Special Equipment, Accessory Right: b.special.ring = the pet egg sealed in it, or true for the ring with no egg), the shadow shield
// (b.special.shield, an item id), then other special equipment
const shadowShields=()=>(typeof SHADOW_SHIELDS!=="undefined"?SHADOW_SHIELDS:[]).map(id=>BUILD.item(id)).filter(Boolean);
// the lists name the stone, shield or egg; what the one picked gives shows under its box (like a Job Essence on the Armor row), and
// each option's tooltip has its own
// the slotted cards' effects, under the item (not under each card box, which made the row tall): one line per card, the same card
// twice as one line with ×2; then the affixes picked, on one line ("ASPD increase +1%", the Market's wording, optTxt)
function cardFxLine(cards,opts){const seen=new Map();(cards||[]).forEach(id=>{const x=id&&BUILD.item(id),t=x&&gearFx(x);if(!t)return;const k=x.id;
    if(seen.has(k))seen.get(k).n++;else seen.set(k,{x,t,n:1})});
  const af=BUILD.optRows(opts).map(o=>optTxt(o));
  return `<div class="note fxLine cardFx" data-cardfx>${[...seen.values()].map(({x,t,n})=>`<span><b>${esc(x.name)}${n>1?` ×${n}`:""}</b>: ${esc(t)}</span>`).join("")}${af.length?`<span><b>Affixes/enchants</b>: ${esc(af.join(", "))}</span>`:""}</div>`}
function spFxLine(t){return t?`<div class="note fxLine">${esc(t)}</div>`:""}
// an item's or card's effect as the Equipment and Cards tabs write it (gear-db.js fxOf), for the line under its box
function gearFx(it){return it&&typeof fxOf==="function"?fxOf(it).join(" · "):""}
// a gear row's effect line at its refine: each "at +7" bonus marked reached (green) or the next one to reach (orange), others muted
function refFx(it,refine){const gs=(it&&it.g||[]).map(g=>[g,typeof fxGroup==="function"?fxGroup(g):""]).filter(([,t])=>t);if(!gs.length)return [];
  const r=num(refine),next=Math.min(...gs.map(([g])=>g.r).filter(x=>x!=null&&x>r));
  return gs.map(([g,t])=>({t,st:g.r==null?"":r>=g.r?"on":g.r===next?"next":"off",r:g.r}))}
// one marked effect: green reached, orange next, faded further off; hovering says what it needs
const refFxSpan=(x,refine)=>x.st?`<span class="ref-${x.st}" title="${x.st==="on"?`Counted: the item is +${num(refine)}`:`Needs +${x.r}: ${x.r-num(refine)} more refine${x.r-num(refine)>1?"s":""}`}">${esc(x.t)}</span>`:esc(x.t);
// what the refine adds on its own, from the refine table (build.js refineAt): DEF on armor pieces, ATK and MATK on weapons
function refAddTxt(it,refine){const r=num(refine);if(!it||!r)return "";const [a,m,d]=BUILD.refineAt(it,r);
  const parts=[a?`ATK +${a}`:"",m?`MATK +${m}`:"",d?`DEF +${d}`:""].filter(Boolean);return parts.length?`Refine +${r}: ${parts.join(", ")}`:""}
function refFxLine(it,refine){const fx=refFx(it,refine),add=refAddTxt(it,refine);if(!fx.length&&!add)return "";
  return `<div class="note fxLine" data-reffx>${[add?`<span class="refAdd">${esc(add)}</span>`:"",...fx.map(x=>refFxSpan(x,refine))].filter(Boolean).join(" · ")}</div>`}
// the item sets a gear row set completes, as the build counts them (build.js): a piece is a worn item or a card in one, a multi-slot
// headgear counts once, a shield beside a two-handed weapon doesn't count; sum = the item pieces' refines ("combined refine +21")
function setsDone(gear){gear=gear||{};const two=twoHandOn(gear),worn=[];
  BUILD.SLOTS.forEach(s=>{const g=gear[s.k],it=g&&BUILD.item(g.id);if(!it||(s.k==="shield"&&two))return;
    if(s.k.startsWith("head")&&worn.some(w=>w.it===it&&w.slot.startsWith("head")))return;
    worn.push({it,r:num(g.refine),slot:s.k,cards:(g.cards||[]).slice(0,it.slots||0).map(id=>BUILD.item(id)).filter(Boolean)})});
  const at=p=>worn.find(w=>w.it.slug===p||w.cards.some(c=>c.slug===p));
  return (typeof SETS!=="undefined"?SETS:[]).map(st=>{const ps=st.pieces.map(at);if(ps.some(p=>!p))return null;
    return {st,sum:ps.reduce((a,w,i)=>a+(w.it.slug===st.pieces[i]?w.r:0),0)}}).filter(Boolean)}
// under the slot being edited: each item set its item or a card in it belongs to. A complete one gives its bonuses (a combined refine
// marked); one still missing pieces shows only how many it has and, on hover and after it, the ones missing
function rowSetLine(gear,k){gear=gear||{};const g=gear[k],it=g&&BUILD.item(g.id);if(!it)return "";const sets=setsWith(g.id,g.cards);if(!sets.length)return "";
  const done=setsDone(gear);
  return `<div class="note fxLine rowSets" data-setfx>${sets.map(st=>{const d=done.find(x=>x.st===st);if(d){const fx=setFxHtml(d);return `<span class="setOn"><b title="${esc(setPieceNames(st).join("\n"))}">${esc(st.name)}</b>${fx?`: ${fx}`:""}</span>`}
    const have=st.pieces.filter(p=>setWorn(gear,p)).length,miss=setPieceNames(st).filter((n,i)=>!setWorn(gear,st.pieces[i]));
    return `<span class="ref-off" title="${esc(`Missing: ${miss.join(", ")}`)}"><b>${esc(st.name)}</b> ${have}/${st.pieces.length}, missing: ${esc(miss.join(", "))}</span>`}).join("<br>")}</div>`}
// is a set's piece (an item's or card's slug) worn in these gear rows, as setsDone counts it
function setWorn(gear,p){const two=twoHandOn(gear);return BUILD.SLOTS.some(s=>{const g=gear[s.k],it=g&&BUILD.item(g.id);if(!it||(s.k==="shield"&&two))return false;
  return it.slug===p||(g.cards||[]).some(c=>(BUILD.item(c)||{}).slug===p)})}
// the item sets a piece (an item, with the cards in it) belongs to
function setsWith(id,cards){const it=BUILD.item(id);if(!it)return [];const mine=new Set([it.slug,...(cards||[]).map(c=>(BUILD.item(c)||{}).slug).filter(Boolean)]);
  return (typeof SETS!=="undefined"?SETS:[]).filter(st=>st.pieces.some(p=>mine.has(p)))}
// a done set's bonuses: a "combined refine +21" one marked like a refine bonus, against the pieces' summed refine
function setFxHtml(d){const gs=(d.st.g||[]).map(g=>[g,typeof fxGroup==="function"?fxGroup(g):""]).filter(([,t])=>t);
  const next=Math.min(...gs.map(([g])=>g.rs).filter(x=>x!=null&&x>d.sum));
  return gs.map(([g,t])=>g.rs==null?esc(t):`<span class="ref-${d.sum>=g.rs?"on":g.rs===next?"next":"off"}" title="${d.sum>=g.rs?`Counted: the pieces' refines add up to +${d.sum}`:`Needs a combined refine of +${g.rs}: ${g.rs-d.sum} more`}">${esc(t)}</span>`).join(" · ")}
// a set's pieces by name (a piece's slug ends in its item or card id)
const setPieceNames=st=>st.pieces.map(p=>{const it=BUILD.item(+String(p).split("-").pop());return it?it.name:p});
// under the Equipment table: every item set the gear being edited completes, with its bonuses (hidden when none)
function renderGearSets(b){const el=$("gearSets");if(!el)return;const ds=setsDone((b||{}).gear);el.hidden=!ds.length;
  el.innerHTML=ds.length?`<b>Set bonuses</b>${ds.map(d=>{const fx=setFxHtml(d);return `<div class="gearSet"><b title="${esc(setPieceNames(d.st).join("\n"))}">${esc(d.st.name)}</b>${fx?`: ${fx}`:""}</div>`}).join("")}`:""}
// only the refine bonuses, marked (Storage lists them under a stored piece); "" for an item with none
const refBonusHtml=(it,refine)=>refFx(it,refine).filter(x=>x.st).map(x=>refFxSpan(x,refine)).join(" · ");
const shFx=x=>stoneFx({b:(x.g||[]).flatMap(g=>g.b||[])});
const eggFx=x=>[x.b.length?stoneFx({b:x.b}):"",x.off||""].filter(Boolean).join(", ");
// under a costume: each stone set its stone belongs to (data/stones.js STONE_SETS: an Exchange pair, the Critical and Variable Casting
// stones). Complete, its bonuses as the gear sets show them; else how many it has and the stones missing
function stoneSetLine(sel,k,all){const id=+(sel||{})[k];if(!id)return "";const sets=(typeof STONE_SETS!=="undefined"?STONE_SETS:[]).filter(z=>z.need.includes(id));if(!sets.length)return "";
  const worn=BUILD.stonesWorn(sel).map(x=>x.id),nm=i=>{const x=all.find(s=>s.id===i);return x?x.name:String(i)};
  return `<div class="note fxLine rowSets">${sets.map(z=>{const miss=z.need.filter(i=>!worn.includes(i));
    return miss.length?`<span class="ref-off" title="${esc(`Missing: ${miss.map(nm).join(", ")}`)}"><b>${esc(z.name)}</b> ${z.need.length-miss.length}/${z.need.length}, missing: ${esc(miss.map(nm).join(", "))}</span>`
      :`<span class="setOn"><b>${esc(z.name)}</b>: ${esc(stoneFx({b:z.b}))}</span>`}).join("<br>")}</div>`}
function renderStones(){const b=gearSet(),sel=b.stones||{},ring=(b.special||{}).ring,sh=(b.special||{}).shield,cos=(b.special||{}).costume||{},all=typeof STONES!=="undefined"?STONES:[],eggs=typeof TAMING_EGGS!=="undefined"?TAMING_EGGS:[];costumeLists();
  const evAll=typeof EVENT_EQUIP!=="undefined"?EVENT_EQUIP:[],ev=evAll.find(x=>x.id===+(b.special||{}).event),stoneOf=k=>sel[k]&&all.find(x=>x.slot===k&&x.id===+sel[k]),shOn=sh&&shadowShields().find(x=>x.id===+sh),egg=ring&&eggs.find(x=>x.id===+ring);
  $("stoneRow").innerHTML=BUILD.STONE_SLOTS.map(z=>{const lo=z.label.toLowerCase();
    return `<tr data-sk="${z.k}"><td>Costume ${lo}</td><td><div class="itemBox">${itemIcon(cos[z.k])}<input class="item" data-costume="${z.k}" list="cos_${z.k}" placeholder="none" title="The costume the ${lo} stone goes on" aria-label="Costume ${lo}" value="${esc(costumeName(cos[z.k]))}"></div>${spFxLine(stoneOf(z.k)&&stoneFx(stoneOf(z.k)))}${stoneSetLine(sel,z.k,all)}</td>
    <td><div class="itemBox">${itemIcon(sel[z.k])}<select data-stone="${z.k}" aria-label="Costume ${lo} stone"><option value="">no stone</option>${all.filter(x=>x.slot===z.k)
    .map(x=>`<option value="${x.id}"${+sel[z.k]===x.id?" selected":""} title="${esc(stoneFx(x))}">${esc(x.name.replace(/ \((Upper|Middle|Lower|Garment)\)$/,""))}</option>`).join("")}</select></div></td><td></td></tr>`}).join("")+
    `<tr data-sk="event"><td>Event equipment</td><td><div class="itemBox">${iconHtml("gear",ev&&ev.id)}<select data-event="1" aria-label="Event equipment"><option value="">none</option>${evAll.map(x=>`<option value="${x.id}"${ev&&ev.id===x.id?" selected":""} title="${esc(x.txt)}">${esc(x.name)}</option>`).join("")}</select></div>${spFxLine(ev&&ev.txt)}</td><td></td><td></td></tr>
    <tr data-sk="shield"><td>Shadow shield</td><td><div class="itemBox">${iconHtml("gear",sh)}<select data-shadow="shield" aria-label="Shadow shield"><option value="">none</option>${shadowShields().map(x=>`<option value="${x.id}"${+sh===x.id?" selected":""} title="${esc(shFx(x))}">${esc(x.name)}</option>`).join("")}</select></div>${spFxLine(shOn&&shFx(shOn))}</td><td></td><td></td></tr>
    <tr data-sk="ring"><td>Accessory right</td><td><div class="itemBox">${itemIcon(ring&&24966)}<select data-ringon="1" aria-label="Accessory right"><option value="">none</option><option value="1"${ring?" selected":""}>Taming Ring</option></select></div>${spFxLine(egg&&eggFx(egg))}</td><td><div class="itemBox">${itemIcon(ring)}<select data-ring="1" aria-label="Taming Ring pet egg" title="${ring?"The pet egg sealed in the ring":"Picking an egg puts the Taming Ring on"}"><option value="">no egg</option>${eggs.map(x=>`<option value="${x.id}"${+ring===x.id?" selected":""} title="${esc(eggFx(x))}">${esc(x.name)}</option>`).join("")}</select></div></td><td></td></tr>`;renderSpecialOwn();gearSelMark()}
// other special equipment: rows {on, name, opts} in b.special.own, each with up to OPT_MAX effects from the full affix list
const specialOwn=()=>{const b=gearSet();b.special=b.special||{};if(!Array.isArray(b.special.own))b.special.own=[];return b.special.own};
function renderSpecialOwn(){$("specialOwn").innerHTML=specialOwn().map((x,i)=>`<tr data-i="${i}" data-sk="own${i}">
    <td><div class="ownOn"><label><input type="checkbox" data-f="on" ${x.on!==false?"checked":""} title="Wearing it"> Other</label><button type="button" class="small danger" data-del aria-label="Remove" title="Remove">✕</button></div></td>
    <td><div class="itemBox">${iconHtml("gear",null)}<input class="item" data-f="name" value="${esc(x.name||"")}" placeholder="name" aria-label="Name"></div></td><td></td><td>${optBoxes("special",x,null)}</td></tr>`).join("");
  specialOwn().forEach((x,i)=>BUILD.optRows(x.opts).forEach((o,j)=>{const el=$("specialOwn").querySelector(`[data-i="${i}"] [data-opt="${j}"]`);if(el)el.value=o.k}))}
$("specialAdd").addEventListener("click",()=>{specialOwn().push({on:true,name:"",opts:[]});state.gearSel.special="own"+(specialOwn().length-1);save();renderSpecialOwn();renderAll();
  $("specialOwn").querySelector("tr:last-child [data-f=name]")?.focus()});
$("specialOwn").addEventListener("click",e=>{if(e.target.closest("[data-optsdrop]")){e.preventDefault();optDrop(specialOwn()[+e.target.closest("tr[data-i]").dataset.i]);save();renderSpecialOwn();renderAll();return}
  if(!e.target.closest("[data-del]"))return;specialOwn().splice(+e.target.closest("tr[data-i]").dataset.i,1);save();renderSpecialOwn();renderAll()});
$("specialOwn").addEventListener("change",e=>{if(e.target.dataset.opt==null)return;const row=e.target.closest("tr[data-i]"),x=specialOwn()[+row.dataset.i],rows=BUILD.optRows(x.opts),i=+e.target.dataset.opt,v=e.target.value;
  if(!v)rows.splice(i,1);else rows[i]={k:v,v:rows[i]?rows[i].v:""};optSet(x,rows);save();renderSpecialOwn();renderAll();
  if(v)$("specialOwn").querySelector(`[data-i="${row.dataset.i}"] [data-optv="${i}"]`)?.focus()});
$("specialOwn").addEventListener("input",e=>{const row=e.target.closest("tr[data-i]");if(!row)return;const x=specialOwn()[+row.dataset.i],f=e.target.dataset.f;
  if(f)x[f]=f==="on"?e.target.checked:e.target.value;
  else if(e.target.dataset.optv!=null){const rows=BUILD.optRows(x.opts),o=rows[+e.target.dataset.optv];if(!o)return;o.v=e.target.value===""?"":num(e.target.value);optSet(x,rows)}else return;
  save();renderAll()});
// redraw the rows (their icons), the box you changed keeping focus
const stonesRedraw=el=>{const f=["ringon","ring","shadow","costume","stone","event"].map(k=>el.dataset[k]!=null?`[data-${k}="${el.dataset[k]}"]`:null).find(Boolean);renderStones();if(f)$("stoneRow").querySelector(f)?.focus()};
$("stoneRow").addEventListener("change",e=>{const b=gearSet();
  if(e.target.dataset.event){b.special=b.special||{};if(e.target.value)b.special.event=+e.target.value;else delete b.special.event;save();stonesRedraw(e.target);renderAll();return}
  // the ring on or off (off takes its egg with it); an egg puts the ring on, no egg leaves it on empty
  if(e.target.dataset.shadow){b.special=b.special||{};if(e.target.value)b.special.shield=+e.target.value;else delete b.special.shield;save();stonesRedraw(e.target);renderAll();return}
  if(e.target.dataset.ringon){b.special=b.special||{};if(!e.target.value)delete b.special.ring;else if(!b.special.ring)b.special.ring=true;save();stonesRedraw(e.target);renderAll();return}
  if(e.target.dataset.ring){b.special=b.special||{};const on=b.special.ring;if(e.target.value)b.special.ring=+e.target.value;else if(on)b.special.ring=true;save();stonesRedraw(e.target);renderAll();return}
  // a costume by its name; one that takes other slots too comes off what was in them, and goes in all of its slots
  if(e.target.dataset.costume){const k=e.target.dataset.costume,v=e.target.value.trim().toLowerCase(),hit=v&&costumesFor(k).find(([n])=>n.toLowerCase()===v);
    if(v&&!hit){renderStones();return}b.special=b.special||{};const cos=b.special.costume=b.special.costume||{},off=id=>Object.keys(cos).forEach(s=>{if(cos[s]===id)delete cos[s]});
    if(cos[k])off(cos[k]);if(hit){const sl=COSTUMES[hit[1]];sl.forEach(s=>{if(cos[s])off(cos[s])});sl.forEach(s=>cos[s]=hit[1])}
    if(!Object.keys(cos).length)delete b.special.costume;save();stonesRedraw(e.target);renderAll();return}
  const k=e.target.dataset.stone;if(!k)return;b.stones=b.stones||{};
  if(e.target.value)b.stones[k]=+e.target.value;else delete b.stones[k];save();stonesRedraw(e.target);renderAll()});
// ---- remembered gear: each item keeps the refine, cards and affixes it had when it last came off (build.mem by item id, the
// MEM_N newest), in any of your gear sets, so swapping a part out and back brings it back as it was. The item lists mark them ----
const MEM_N=100;
const memOf=c=>{const b=buildOf(c);if(!b.mem||typeof b.mem!=="object"||Array.isArray(b.mem))b.mem={};return b.mem};
// keep row g's refine, cards and affixes under its item; a +0 item with no cards or affixes has nothing to keep
function memKeep(c,g){if(!g||!g.id)return;const m=memOf(c),opts=BUILD.optRows(g.opts);delete m[g.id];
  if(num(g.refine)||(g.cards||[]).some(Boolean)||opts.length||g.optsText)m[g.id]=JSON.parse(JSON.stringify({refine:num(g.refine),cards:g.cards||[],opts,...(g.optsText||BUILD.optBad(g.opts).length?{optsText:[g.optsText,...BUILD.optBad(g.opts)].filter(Boolean).join(", ")}:{}),t:Date.now()}));
  Object.entries(m).sort((x,y)=>num(y[1].t)-num(x[1].t)).slice(MEM_N).forEach(([id])=>delete m[id])}
const memAll=(c,gear)=>Object.values(gear||{}).forEach(g=>memKeep(c,g));
// put item id in row g, the one there now remembered first: as it last was if remembered, else +0 with no cards or affixes
function gearPut(c,g,id){if(g.id===id)return;memKeep(c,g);const m=memOf(c)[id]||{};g.id=id;
  g.refine=num(m.refine);g.cards=[...(m.cards||[])];g.opts=JSON.parse(JSON.stringify(m.opts||[]));if(m.optsText)g.optsText=m.optsText;else delete g.optsText}
// take row k's piece off gear set s, remembered; a multi-slot headgear comes off every row it fills, as in game
function gearOff(c,s,k){const g=s.gear&&s.gear[k];if(!g)return;memKeep(c,g);const id=g.id;delete s.gear[k];
  if(id&&k.startsWith("head"))BUILD.SLOTS.forEach(x=>{const h=s.gear[x.k];if(x.k.startsWith("head")&&h&&h.id===id)delete s.gear[x.k]})}
// Take off all: every row of the Normal Equip tab (special equipment stays); the number of pieces taken off
// (a multi-slot headgear once: its other rows are gone by the time they come up)
function gearOffAll(c,s){let n=0;BUILD.SLOTS.forEach(x=>{const g=s.gear&&s.gear[x.k];if(!g)return;if(g.id&&BUILD.item(g.id))n++;gearOff(c,s,x.k)});return n}
// a two-handed weapon takes both hands, so it and the Shield row (shield or left-hand weapon) can't both be worn: putting one on
// takes the other off, remembered, as the game does. k is the row just filled
const twoHandOn=gear=>{const w=gear&&gear.weapon&&BUILD.item(gear.weapon.id);return !!w&&BUILD.twoHanded(BUILD.WTYPE[w.type])};
function handsFree(c,gear,k){if(k!=="weapon"&&k!=="shield"||!twoHandOn(gear)||!(gear.shield&&gear.shield.id))return;
  const off=k==="weapon"?"shield":"weapon";memKeep(c,gear[off]);delete gear[off]}
// "+7 · Vitata Card · 2 affixes"
const memTxt=m=>[num(m.refine)?`+${num(m.refine)}`:"",...(m.cards||[]).filter(Boolean).map(id=>(BUILD.item(id)||{}).name).filter(Boolean),
  ...(m.opts&&m.opts.length?[`${m.opts.length} affix${m.opts.length>1?"es":""}`]:[])].filter(Boolean).join(" · ");
// icons: gear and every other item from the game client, cards a thumbnail of their picture, monsters their sprite (data/icons.js, tools/export_icons.py); a
// cell of a sprite sheet each, the sheet set once as a CSS variable. scale draws it smaller (the gear table's card boxes); cls adds a
// class ("il": inline in a line of text). An item with no image gets an empty cell, so the names still line up
const ICON_AT={};
// job icons from the game client (data/sprites.js icons, tools/export_sprites.py), by job name
if(typeof ICON_SHEETS!=="undefined"&&typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES.icons)ICON_SHEETS.job=JOB_SPRITES.icons;
(typeof ICON_SHEETS!=="undefined"?Object.entries(ICON_SHEETS):[]).forEach(([k,s])=>{ICON_AT[k]={};s.ids.forEach((id,i)=>ICON_AT[k][id]=i);
  document.documentElement.style.setProperty(`--ico-${k}`,`url("${s.file}?v=${s.v}")`)});
function iconHtml(kind,id,scale=1,cls=""){
  // what the client has no picture for (data/client.js) has the database's
  if(ICON_AT[kind+"Db"]&&(ICON_AT[kind]||{})[id]==null&&ICON_AT[kind+"Db"][id]!=null)kind+="Db";
  const s=typeof ICON_SHEETS!=="undefined"&&ICON_SHEETS[kind],i=ICON_AT[kind]&&ICON_AT[kind][id];
  const size=s&&scale!==1?`width:${s.w*scale}px;height:${s.h*scale}px;`:"",c=`ico ico-${kind}${cls?" "+cls:""}`;
  if(!s||i==null)return `<span class="${c} none" aria-hidden="true"${size?` style="${size}"`:""}></span>`;
  // an hd sheet (data/client.js) holds each picture at hd times its size: always drawn at the cell size, so it's sharp on high-DPI screens
  const rows=Math.ceil(s.ids.length/s.cols),fit=scale!==1||s.hd?`background-size:${s.cols*s.w*scale}px ${rows*s.h*scale}px;`:"";
  return `<span class="${c}" aria-hidden="true" style="${size}${fit}background-position:-${i%s.cols*s.w*scale}px -${Math.floor(i/s.cols)*s.h*scale}px"></span>`}
// any item by id: a card's picture at half size (as tall as an icon), else its gear or item icon
const hasIcon=(k,id)=>[k,k+"Db"].some(x=>ICON_AT[x]&&ICON_AT[x][id]!=null);
const itemIcon=(id,scale=1,cls="")=>hasIcon("card",id)?iconHtml("card",id,scale/2,cls)
  :iconHtml(hasIcon("gear",id)?"gear":"item",id,scale,cls);
// a monster by id: its sprite at half size (as tall as an icon); scale 2 draws it full size (48 x 48). One with no picture of its own
// has the one whose sprite it shares (CLIENT.mobPic: Furious Zombie, which the client draws as a Zombie, has the Zombie's)
const mobPicId=id=>{const p=!hasIcon("mob",id)&&typeof CLIENT!=="undefined"&&CLIENT.mobPic&&CLIENT.mobPic[id];return p||id};
const mobIcon=(id,scale=1,cls="")=>iconHtml("mob",mobPicId(id),scale/2,cls);
// ---- the gear editor: the Equipped Items window picks a slot (state.gearSel) and the table below shows only that slot's row: its item,
// refine (the box and a slider), cards, affixes and what they give, then the stored pieces that fit it (From storage, shut at first)
// marks the slot each tab picked: its row in the table (the others hide, style.css) and its slot in the window
function gearSelMark(){const sk=state.gearSel.special,sp=EW_TAB==="special";
  // one Equipment card: the tab picked in the window decides whether it edits a gear slot or a special one
  $("normalPart").hidden=sp;$("specialPart").hidden=!sp;$("gearOffAll").hidden=sp;
  document.querySelectorAll("#gearTable tbody tr[data-slot]").forEach(tr=>tr.classList.toggle("sel",tr.dataset.slot===gearSelKey()));
  const rows=[...document.querySelectorAll("#specialTable tbody tr[data-sk]")],hit=rows.some(tr=>tr.dataset.sk===sk);
  rows.forEach(tr=>tr.classList.toggle("sel",hit?tr.dataset.sk===sk:tr.dataset.sk==="upper"));
  const cur=EW_TAB==="special"?sk:gearSelKey();document.querySelectorAll("#equipWin [data-ewslot]").forEach(b=>{const on=b.dataset.ewslot===cur;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)})}
const gearSelKey=()=>{const k=state.gearSel.normal;return BUILD.SLOTS.some(s=>s.k===k)?k:"weapon"};
function renderSlotStore(c,b){const el=$("slotStore");if(!el)return;const k=gearSelKey(),i=altIdx(c),st=typeof storage==="function"?storage():{items:[]};
  const fits=st.items.map((x,n)=>({x,n,rows:storePlaces(x).find(r=>r.includes(k))})).filter(o=>o.rows);
  el.open=state.gearSel.storeOpen;
  el.querySelector("summary").innerHTML=`From storage <span class="note">${fits.length?`${fits.length} for the ${esc(slotLabel(k).toLowerCase())}`:`none for the ${esc(slotLabel(k).toLowerCase())}`}</span>`;
  el.querySelector(".slotStoreList").innerHTML=fits.map(({x,n,rows})=>`<div class="slotStoreRow"><div class="itemBox">${iconHtml("gear",x.id)}<div><div>${esc(gameName(x))}${x.note?` <span class="note">· ${esc(x.note)}</span>`:""}</div>${storeDet(x)}</div></div>
    <button type="button" class="small" data-slotput="${n}" data-rows="${rows.join(",")}" title="${esc(`Put it on in ${setLabel(i)} (${rows.map(slotLabel).join(" + ")})`)}">Put on</button></div>`).join("")||`<div class="note">Store a piece (Store, on the left) to put it back on from here.</div>`}
function renderGearTable(){const c=C(),b=gearSet(c),mem=memOf(c);GEAR_LISTS={};let lists="";
  const rows=BUILD.SLOTS.map(s=>{const g0=b.gear[s.k]||{},items=gearChoices(s.k),cards=cardChoices(s.k,g0.id&&BUILD.item(g0.id));GEAR_LISTS["g_"+s.k]=pickList(items);GEAR_LISTS["c_"+s.k]=pickList(cards);
    lists+=`<datalist id="gl_${s.k}">${[...GEAR_LISTS["g_"+s.k]].map(([n,id])=>`<option value="${esc(n)}"${mem[id]?` label="remembered: ${esc(memTxt(mem[id]))}"`:""}>`).join("")}</datalist><datalist id="cl_${s.k}">${[...GEAR_LISTS["c_"+s.k]].map(([n,id])=>{const p=cardName({id});return `<option value="${esc(n)}"${p?` label="${esc((BUILD.item(id)||{}).affixPos==="suffix"?"… "+p:p+" …")}"`:""}>`}).join("")}</datalist>`;
    const g=b.gear[s.k]||{},it=g.id&&BUILD.item(g.id),label=n=>{const x=BUILD.item(n);return x?labelOf(x,cards):""};
    const cardBoxes=it&&it.slots?Array.from({length:it.slots},(_,i)=>`<span class="cardBox">${iconHtml("card",g.cards&&g.cards[i],.5)}<input data-card="${i}" list="cl_${s.k}" placeholder="card" title="The card (Vitata), or the name it gives the item in game (Healing)" value="${esc(g.cards&&g.cards[i]?label(g.cards[i]):"")}"></span>`).join(""):"";
    // the refine box ("+ 7") sits before the item box, as the game writes "+7 Pike", so the table's Refine column stays empty (hidden, style.css)
    const refinable=it&&s.k!=="ammo"; // every part: some accessories and headgear refine though the data has no schedule for them
    // under a two-handed weapon the Shield row is closed; a shield saved there before stays editable so it can be taken off
    const both=s.k==="shield"&&twoHandOn(b.gear),w2=both&&BUILD.item(b.gear.weapon.id),off=both&&!it;
    // Store keeps the piece in Storage (storage.js) with its refine, cards and affixes; Take off empties the row (gearOff). Both sit under the slot's name
    const store=g.id?`<span class="rowActs">${it&&s.k!=="ammo"?`<button type="button" class="small" data-store="${s.k}" title="Keep it in Storage with its refine, cards and affixes, for any character">Store</button>`:""}<button type="button" class="small" data-off="${s.k}" title="Take it off: it keeps its refine, cards and affixes for when you put it on again">Take off</button></span>`:"";
    return `<tr data-slot="${s.k}" class="${[both?"bothHands":"",s.k===gearSelKey()?"sel":""].filter(Boolean).join(" ")}"><td>${s.k==="shield"&&state.job==="Assassin"?"Shield / left hand":s.label}${both?`<div class="note">${it?"not counted: ":""}${esc(w2.name)} takes both hands</div>`:""}${store}</td><td><div class="itemBox">${iconHtml("gear",it&&it.id)}${refinable?`<span class="refBox" title="Refine (+0 to +20)"><span aria-hidden="true">+</span><input class="ref" type="number" min="0" max="20" value="${num(g.refine)}" aria-label="Refine"></span>`:""}<input class="item" list="gl_${s.k}" placeholder="${off?"two-handed weapon":items.length?"none":"no items for this job"}" title="${off?esc(`${w2.name} is two-handed: take it off to use a shield${state.job==="Assassin"?" or a left-hand weapon":""}`):"The item, or its name from the equipment window (+7 Healing Shining Clip) or with its cards (+7 Shining Clip Vitata): sets the refine and cards too"}" value="${esc(it?labelOf(it,items):"")}"${off?" disabled":""}></div>${refinable?`<div class="refSlideRow"><span aria-hidden="true">Refine</span><input type="range" class="refSlide" min="0" max="20" step="1" value="${num(g.refine)}" aria-label="Refine"></div>`:""}${refFxLine(it,g.refine)}${it?cardFxLine(it.slots?g.cards:[],g.opts):""}${rowSetLine(b.gear,s.k)}</td>
      <td></td><td><div class="cards">${cardBoxes}</div></td>
      <td>${it?optBoxes(s.k,g,it):""}</td></tr>`}).join("");
  $("gearTable").tBodies[0].innerHTML=rows;$("gearLists").innerHTML=lists;renderGearSets(b);renderSlotStore(c,b);renderStones();gearSelMark();
  BUILD.SLOTS.forEach(s=>{const g=b.gear[s.k];if(g)BUILD.optRows(g.opts).forEach((x,i)=>{const el=$("gearTable").querySelector(`tr[data-slot="${s.k}"] [data-opt="${i}"]`);if(el)el.value=x.k})})}
// Build from gear's Status, Gear, Equipment and Special equipment panels fold away, remembered like a card (state.collapsed)
// "Show effects": the line under each item, card, stone, shadow shield and egg in the Equipment and Special equipment tables, on
// unless turned off (state.showFx === false), remembered like the folds. A Job Essence's line stays: it has no value box to say it
{const x=$("fxShow"),set=()=>$("buildPanel").classList.toggle("fxOff",!x.checked);x.checked=state.showFx!==false;set();
  x.addEventListener("change",()=>{if(x.checked)delete state.showFx;else state.showFx=false;save();set()})}
[["buildStatFold","Build from gear: status"],["gsetFold","Build from gear: gear sets"]].forEach(([id,key])=>{const d=$(id);d.open=!(state.collapsed||{})[key];
  d.addEventListener("toggle",()=>{const c=state.collapsed=state.collapsed||{};if(d.open===!c[key])return;if(d.open)delete c[key];else c[key]=true;save()})});
// Attack details (damage %, cast time, delay, mastery…) and the HP & SP recovery items list start folded: the Attack picker fills
// the details in, and the HP item and SP item picks cover what the list holds. Opened once, it stays open (state.collapsed[key] === false)
[["advPanel","Advanced"],["atkPanel","Attack details"],["recListFold","Consumables: recovery items list"]].forEach(([id,key])=>{const d=$(id);d.open=(state.collapsed||{})[key]===false;
  d.addEventListener("toggle",()=>{const c=state.collapsed=state.collapsed||{};if(d.open===(c[key]===false))return;if(d.open)c[key]=false;else delete c[key];save()})});
function renderBuild(){const c=C(),on=c.mode==="build";
  if(on&&renderBuild.job!==state.job){renderBuild.job=state.job;renderGearTable()}if(!on)renderBuild.job=null;
  ROOTQ("[data-cmode]").forEach(x=>x.setAttribute("aria-checked",String(x.dataset.cmode===(on?"build":"status"))));
  $("buildPanel").hidden=!on;$("statNote").hidden=on;$("shieldRow").hidden=on;$("onTopWrap").hidden=on;$("addOnTop").checked=c.addOnTop!==false;BUILT_IDS.forEach(id=>{const el=$(id);el.disabled=on;if(on&&document.activeElement!==el)el.value=id.startsWith("st_")?(c.st||{})[id.slice(3)]??"":c[id]??""});
  // Build from gear has its own status window, so the typed Status card is hidden (SP regen is worked out, never typed)
  $("statPanel").hidden=on;
  $("checkPanel").hidden=!on; // in Advanced: only Build from gear has totals to check
  if(!on)return;renderAltBar(c);renderEquipWin();renderStorage(c);const b=buildOf(c);renderStatWin(c);
  const r=MX.build;if(!r)return;const jb=r.jobBonus;
  $("jobBonusNote").textContent=`Job Lv ${r.fields.jobLv} bonus: `+BUILD.STAT6.map(k=>`${k.toUpperCase()} +${jb[k]}`).join(" · ")+(BUILD.curve(state.job,"hp",num(c.baseLv))==null?" · no HP/SP table for this job, type Max HP/SP after switching back":"");
  // check against the game: type the in-game totals, see the difference per stat
  const ck=b.check||{},rows=CHECKS.map(([k,label,get])=>{const mine=get(r.fields),g=ck[k];const d=g!=null&&g!==""&&mine!=null?num(g)-mine:null;
    return `<label>${label}<span class="bar"><input data-ck="${k}" type="number" value="${esc(g??"")}" placeholder="${mine??"–"}" class="fill">${d==null?"":`<span class="${Math.abs(d)<0.5?"good":"bad"}">${d===0?"✓":(d>0?"+":"")+fmtP(+d.toFixed(1))}</span>`}</span></label>`}).join("");
  if(!$("checkGrid").contains(document.activeElement))$("checkGrid").innerHTML=rows;
  // cards the Character tab's Cards rows model from your gear: listed as counted there, not as missing
  // the other gear set's own notes while the table shows it
  const un=editAlt(c)?(x=>x?withSnap(x,()=>MX.build.unmodelled):[])(altChar(c,altIdx(c))):r.unmodelled;
  // auto-cast cards: their auto-cast line (the Auto-cast row), not their other lines
  const inRow=x=>CARD_ROW.some(n=>x.startsWith(n+":"))&&(state.job==="Sage"||!x.startsWith("Dark Priest Card:"))||CARD_AC.some(y=>x.startsWith(y.name+" Card:"))&&/autocast|auto spell/i.test(x)||HIT_AC.some(y=>x.startsWith(y.name+" Card:"))&&/auto-?cast/i.test(x)||CARD_DROPS.some(y=>x.startsWith(y.name+" Card:"))||["Marine Sphere Card:","Poison Spore Card:","Pirate Skeleton Card:"].some(n=>x.startsWith(n)),
    inRows=[...new Set(un.filter(inRow).map(x=>x.split(":")[0]))],rest=un.filter(x=>!inRow(x));
  $("buildNote").innerHTML=(rest.length?`<b>Not counted</b> (procs, conditional or unsupported lines):<br>${rest.map(esc).join("<br>")}`:"")+
    (inRows.length?`${rest.length?"<br>":""}<b>Counted on the Character tab</b> (Cards &amp; effects under the attack, the attack list, or Discount): ${inRows.map(esc).join(", ")}`:"")}
const CARD_ROW=["Vitata Card","Phen Card","Bloody Butterfly Card","Hunter Fly Card","Sidewinder Card","Creamy Card","Dracula Card","Dark Priest Card",...Object.values(KILL_SP).map(n=>n+" Card")];
// switching to build keeps a copy of the typed status-window values, and switching back restores them
const SNAP_KEYS=["shield","atkPct","matkPct","atkTxt","matkTxt","hitTxt","fleeTxt","aspd","defTxt","maxHp","maxSp","intTxt","wAtk","lw","lwAtk","lwElem","crit","critDmg","rangePct","skillPct","vctPct","fctPct","acdPct","ignDef","ignMdef","weapon","wElem","st"];
ROOTQ("[data-cmode]").forEach(x=>x.addEventListener("click",()=>{const c=C(),to=x.dataset.cmode,from=c.mode==="build"?"build":"status";if(to===from)return;
  if(to==="build")c.statusSnap=JSON.parse(JSON.stringify(Object.fromEntries(SNAP_KEYS.map(k=>[k,c[k]??null]))));
  else if(c.statusSnap){SNAP_KEYS.forEach(k=>{const v=c.statusSnap[k];if(v==null)delete c[k];else c[k]=v});delete c.statusSnap}
  c.mode=to;save();if(to==="build")renderGearTable();renderAll();syncChar()}));
// the status window, drawn like the game's: each base stat with − / +, what job and gear add to it, and what the next point costs;
// the status points left at this Base Lv under it, and the numbers the window shows beside the stats
const STAT_NAME=k=>k[0].toUpperCase()+k.slice(1);
function renderStatWin(c){const el=$("statWin"),b=buildOf(c),r=MX.build,lv=num(c.baseLv)||1,f=r&&r.fields;
  if(!el.firstChild)el.innerHTML=`<div class="ewHead">Status</div><div class="swBody"><div class="swStats">${BUILD.STAT6.map(k=>`<span class="swK" data-swk="${k}">${STAT_NAME(k)}</span>
    <span class="swIn" data-swk="${k}"><button type="button" data-bsd="${k}" data-d="-1" aria-label="Lower base ${k.toUpperCase()}" title="Shift: 10">−</button><input data-bs="${k}" type="number" min="1" max="99" aria-label="Base ${k.toUpperCase()}"><button type="button" data-bsd="${k}" data-d="1" aria-label="Raise base ${k.toUpperCase()}" title="Shift: 10">+</button></span>
    <span class="swAdd" data-swk="${k}" data-bsadd="${k}"></span><span class="swCost" data-swk="${k}" data-bscost="${k}"></span>`).join("")}</div><dl class="swDer"></dl></div><div class="swNext" aria-live="polite"></div><div class="swFoot"></div>`;
  let spent=0;BUILD.STAT6.forEach(k=>{const v=Math.max(1,num(b.base[k])||1),x=el.querySelector(`[data-bs="${k}"]`);spent+=BUILD.statSpent(v);
    if(document.activeElement!==x)x.value=b.base[k]??"";
    const jb=r?r.jobBonus[k]:0,add=r?r.total[k]-Math.max(1,num(b.base[k])||1):0,a=el.querySelector(`[data-bsadd="${k}"]`);
    a.textContent=r?`+ ${add}`:"";a.title=r?`Job Lv ${f.jobLv} +${jb} · gear and the rest +${add-jb}`:"";
    const cost=el.querySelector(`[data-bscost="${k}"]`);cost.textContent=v<99?BUILD.raiseCost(v):"–";cost.title=v<99?`${BUILD.raiseCost(v)} status points to raise ${k.toUpperCase()} to ${v+1}`:"";
    el.querySelectorAll(`[data-bsd="${k}"]`).forEach(x=>x.disabled=+x.dataset.d<0?v<=1:v>=99)});
  // the window's pairs: soft + hard, FLEE + Perfect Dodge, as the Character tab reads them
  const two=t=>t==null?"–":String(t).replace("+"," + "),S=r&&r.status;
  const der=[["Atk",f&&two(f.atkTxt)],["Def",f&&two(f.defTxt)],["Matk",f&&two(f.matkTxt)],["Mdef",S&&`${S.softMdef} + ${r.hardMdef}`],
    ["Hit",f&&String(f.hitTxt).split("+").reduce((a,x)=>a+num(x),0)],["Flee",f&&two(f.fleeTxt)],["Critical",f&&f.crit],["Aspd",f&&(f.aspd??"–")]];
  el.querySelector(".swDer").innerHTML=der.map(([k,v])=>`<dt>${k}</dt><dd>${v??"–"}</dd>`).join("");
  const tot=BUILD.statPoints(lv),left=tot-spent;
  el.querySelector(".swFoot").innerHTML=`<span>Status Point</span><b class="${left<0?"bad":""}">${left}</b><span class="note">${left<0?`${-left} over`:"left"} of ${tot} at Base Lv ${lv}</span>`;
  STAT_NEXT.left=left;statNextShow()}
// what one more point of a stat gives: hover a stat's row (or focus its box or buttons) and the line under the window lists every number
// that changes, from ATK to EXP / min against the monster you picked (the gear-set comparison's numbers, gearStats in ref.js), worked
// out on a copy of the character (withSnap). Worked out a moment after the window redraws, so typing a stat doesn't wait on it
const STAT_NEXT={k:null,left:0,t:0};
// Both copies leave out the values typed under Check against the game: a typed Max HP would hide what VIT adds
function statNextDiff(c,k){const cp=()=>{const y=JSON.parse(JSON.stringify(c));delete buildOf(y).check;return y},w=cp(),x=cp(),b=buildOf(x),v=Math.max(1,num(b.base[k])||1);
  if(v>=99)return null;b.base[k]=v+1;
  const one=y=>withSnap(y,()=>{const o=gearStats(),r=MX.build;if(r){o.def=sumStat(cf("defTxt"));o.mdef=r.status.softMdef+r.hardMdef}return o});
  const a=one(w),z=one(x);
  return [...GEAR_CMP.slice(0,8),["def","DEF",1],["mdef","MDEF",1],...GEAR_CMP.slice(8)].map(([key,label,up,d,where])=>{const p=a[key],q=z[key];
    if(p==null||q==null||!isFinite(p)||!isFinite(q))return null;const dv=q-p;if(Math.abs(dv)<(d?Math.pow(10,-d)/2:0.5))return null;
    return {key,label:where==="map"?`${label} on the map`:label,dv,d:d||0,good:up?dv>0:dv<0}}).filter(Boolean)}
function statNextShow(){const el=$("statWin"),box=el&&el.querySelector(".swNext");if(!box)return;const c=C(),k=STAT_NEXT.k;
  if(!k||c.mode!=="build"){box.innerHTML=`<span class="note">Hover a stat to see what one more point gives.</span>`;return}
  const v=Math.max(1,num(buildOf(c).base[k])||1),K=k.toUpperCase();
  if(v>=99){box.innerHTML=`<span class="note">${K} is at 99.</span>`;return}
  box.innerHTML=`<b>${K} ${v} → ${v+1}</b> <span class="note">working it out…</span>`;clearTimeout(STAT_NEXT.t);
  STAT_NEXT.t=setTimeout(()=>{if(STAT_NEXT.k!==k)return;const cost=BUILD.raiseCost(v),ds=statNextDiff(C(),k)||[];
    box.innerHTML=`<b>${K} ${v} → ${v+1}</b> <span class="note">${cost} point${cost>1?"s":""}${STAT_NEXT.left<cost?`, ${STAT_NEXT.left<0?"none":STAT_NEXT.left} left`:""}</span>: `+
      (ds.length?ds.map(x=>`<span class="${x.good?"good":"bad"}">${esc(x.label)} ${x.dv>0?"+":"−"}${cmpFmt(Math.abs(x.dv),x.d)}</span>`).join(" · "):`<span class="note">nothing it shows changes</span>`)},120)}
const statNextAt=e=>{const x=e.target.closest("[data-swk]");if(x&&x.dataset.swk!==STAT_NEXT.k){STAT_NEXT.k=x.dataset.swk;statNextShow()}};
$("statWin").addEventListener("mouseover",statNextAt);$("statWin").addEventListener("focusin",statNextAt);
$("statWin").addEventListener("mouseleave",()=>{if(!$("statWin").contains(document.activeElement)){STAT_NEXT.k=null;statNextShow()}});
const setBase=(k,v)=>{buildOf(C()).base[k]=Math.min(99,Math.max(1,v));save();renderAll()};
$("statWin").addEventListener("input",e=>{const x=e.target.closest("[data-bs]");if(x)setBase(x.dataset.bs,num(x.value)||1)});
$("statWin").addEventListener("click",e=>{const x=e.target.closest("[data-bsd]");if(!x)return;const k=x.dataset.bsd;
  setBase(k,(num(buildOf(C()).base[k])||1)+ +x.dataset.d*(e.shiftKey?10:1))});
const gearRead=(c,g,r)=>{gearPut(c,g,r.id);if(r.refine!=null)g.refine=r.refine;if(r.cards.length)g.cards=[...r.cards]};
// a name that fits more than one reading (two copies of an item, two cards with one name) fills the first; the others are buttons
// under the table until the next name is typed
let GEAR_ALTS=null;
const readTxt=r=>{const it=BUILD.item(r.id),n=new Map();r.cards.forEach(id=>n.set(id,(n.get(id)||0)+1));
  return `${it.name}${it.slots?` [${it.slots}]`:""} #${it.id}${n.size?": "+[...n].map(([id,x])=>`${(BUILD.item(id)||{}).name}${x>1?` ×${x}`:""}`).join(", "):""}`};
function gearAlts(k,txt,r){GEAR_ALTS=r&&r.alts?{k,list:[r,...r.alts]}:null;const el=$("gearAlts");el.hidden=!GEAR_ALTS;
  el.innerHTML=GEAR_ALTS?`“${esc(txt)}” fits more than one reading. Filled in: ${esc(readTxt(r))}. Or use: ${r.alts.map((a,i)=>`<button type="button" class="small" data-gearalt="${i+1}">${esc(readTxt(a))}</button>`).join(" ")}`:""}
$("gearAlts").addEventListener("click",e=>{const x=e.target.closest("[data-gearalt]");if(!x||!GEAR_ALTS)return;const c=C(),b=gearSet(c),k=GEAR_ALTS.k;
  gearRead(c,b.gear[k]||(b.gear[k]={}),GEAR_ALTS.list[+x.dataset.gearalt]);handsFree(c,b.gear,k);gearAlts(k,"",null);save();renderGearTable();renderAll()});
$("gearTable").addEventListener("change",e=>{const tr=e.target.closest("tr[data-slot]");if(!tr)return;const k=tr.dataset.slot,c=C(),b=gearSet(c),g=b.gear[k]||(b.gear[k]={});
  if(e.target.classList.contains("item")){const v=e.target.value.trim();const id=GEAR_LISTS["g_"+k].get(v);
    // not on the list: read it as the equipment window names it, refine and cards included (they win over what the item last had)
    const r=id==null&&v?readGear(k,v):null;
    if(!v)gearOff(c,b,k);else if(id!=null)gearPut(c,g,id);
    else if(r)gearRead(c,g,r);else{e.target.value=g.id?e.target.defaultValue:"";return}
    if(v)handsFree(c,b.gear,k);gearAlts(k,v,r);save();renderGearTable();renderAll();return}
  // picking an option keeps its value; "remove" drops it. The rows replace any text typed before the lists
  if(e.target.dataset.opt!=null){const rows=BUILD.optRows(g.opts),i=+e.target.dataset.opt,v=e.target.value;
    if(!v)rows.splice(i,1);else rows[i]={k:v,v:rows[i]?rows[i].v:""};optSet(g,rows);save();renderGearTable();renderAll();
    if(v)$("gearTable").querySelector(`tr[data-slot="${k}"] [data-optv="${i}"]`)?.focus();return}
  if(e.target.dataset.card!=null){const v=e.target.value.trim(),id=GEAR_LISTS["c_"+k].get(v),i=+e.target.dataset.card;g.cards=g.cards||[];
    if(!v)g.cards[i]=null;else if(id!=null)g.cards[i]=id;
    if(!v||id!=null){const fl=e.target.closest("tr").querySelector("[data-cardfx]");if(fl)fl.outerHTML=cardFxLine(g.cards,g.opts)}
    // the box's picture follows the card without redrawing the table, so the box you tab to keeps focus
    const ico=e.target.parentElement.querySelector(".ico");if(ico&&(!v||id!=null))ico.outerHTML=iconHtml("card",g.cards[i],.5);
    else{// card names as the game shows them ("Double Healing", or the whole item name): fill this box and the ones after it
      const it=BUILD.item(g.id),ids=BUILD.readCardNames(v,cardChoices(k,it),cardName)||(readGear(k,v,[it])||{}).cards;
      if(!ids||!ids.length){e.target.value="";return}ids.slice(0,Math.max(0,(it.slots||0)-i)).forEach((c,j)=>g.cards[i+j]=c);save();renderGearTable();renderAll();return}
    save();renderAll()}});
$("checkGrid").addEventListener("input",e=>{const k=e.target.dataset.ck;if(!k)return;const b=buildOf(C());b.check=b.check||{};
  if(e.target.value==="")delete b.check[k];else b.check[k]=num(e.target.value);save();renderAll();
  // refresh just the difference marks while typing, so the box keeps focus
  CHECKS.forEach(([kk,,get])=>{const inp=$("checkGrid").querySelector(`[data-ck="${kk}"]`),mark=inp.nextElementSibling,g=b.check[kk],mine=MX.build?get(MX.build.fields):null;
    const d=g!=null&&mine!=null?g-mine:null;if(mark)mark.remove();if(d!=null)inp.insertAdjacentHTML("afterend",`<span class="${Math.abs(d)<0.5?"good":"bad"}">${d===0?"✓":(d>0?"+":"")+fmtP(+d.toFixed(1))}</span>`)})});
// Take off on a gear row, and Take off all under the table
$("gearTable").addEventListener("click",e=>{const x=e.target.closest("[data-off]");if(!x)return;const c=C();gearOff(c,gearSet(c),x.dataset.off);save();renderGearTable();renderAll()});
$("gearOffAll").addEventListener("click",e=>{e.preventDefault();const c=C(),s=gearSet(c),n=Object.values(s.gear||{}).filter(g=>g&&g.id).length;if(!n)return showToast("Nothing to take off");
  if(!confirm(`Take off every piece in ${setLabel(altIdx(c))}? Each keeps its refine, cards and affixes for when you put it on again. Special equipment stays on.`))return;
  const k=gearOffAll(c,s);save();renderGearTable();renderAll();showToast(`Took off ${k} piece${k===1?"":"s"}`)});
// "remove" on the typed option lines kept from before the lists
$("gearTable").addEventListener("click",e=>{if(!e.target.closest("[data-optsdrop]"))return;e.preventDefault();const g=gearSet().gear[e.target.closest("tr").dataset.slot];if(!g)return;
  optDrop(g);save();renderGearTable();renderAll()});
$("gearTable").addEventListener("input",e=>{if(e.target.dataset.optv!=null){const g=gearSet().gear[e.target.closest("tr").dataset.slot];if(!g)return;
    const rows=BUILD.optRows(g.opts),x=rows[+e.target.dataset.optv];if(x){x.v=e.target.value===""?"":num(e.target.value);optSet(g,rows);save();renderAll();
      const fl=e.target.closest("tr").querySelector("[data-cardfx]"),it=BUILD.item(g.id);if(fl)fl.outerHTML=cardFxLine(it&&it.slots?g.cards:[],g.opts)}return}
  if(!e.target.classList.contains("ref")&&!e.target.classList.contains("refSlide"))return;const k=e.target.closest("tr").dataset.slot;const g=gearSet().gear[k];if(!g)return;
  g.refine=Math.max(0,Math.min(20,num(e.target.value)));save();renderAll();
  // the row's refine bonuses follow the refine typed, without redrawing the table (the box keeps focus)
  const fl=e.target.closest("tr").querySelector("[data-reffx]"),it=BUILD.item(g.id);if(fl)fl.outerHTML=refFxLine(it,g.refine);const gs=gearSet(C());renderGearSets(gs);
  // the box and the slider move together; the set line follows a combined refine
  const tr=e.target.closest("tr"),sl=tr.querySelector(".refSlide"),bx=tr.querySelector("input.ref");if(sl&&e.target!==sl)sl.value=g.refine;if(bx&&e.target!==bx)bx.value=g.refine;
  const so=tr.querySelector("[data-setfx]");if(so)so.outerHTML=rowSetLine(gs.gear,tr.dataset.slot)});
// From storage under the slot: open or shut (kept), Put on wears the piece in the gear the table edits
$("slotStore").addEventListener("toggle",e=>{if(state.gearSel.storeOpen!==e.target.open){state.gearSel.storeOpen=e.target.open;save()}});
$("slotStore").addEventListener("click",e=>{const p=e.target.closest("[data-slotput]");if(!p)return;const c=C(),x=storage().items[+p.dataset.slotput];if(!x)return;
  storePut(c,altIdx(c),p.dataset.rows.split(","),x);storeRedraw();showToast(`Put on ${gameName(x)} in ${setLabel(altIdx(c))}`)});
