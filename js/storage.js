// ---- Storage (Character tab, Build from gear): gear kept for every character of the account (state.storage, state.js), as the game's
// storage holds it. A piece keeps its refine, cards and affixes and a note ("for MVPs"); a set keeps a whole gear set (gear, costume
// stones, special equipment). Put on puts it in the gear the table is editing (My gear or another set), and what comes off is
// remembered (memKeep), as when you pick an item ----
const storage=()=>state.storage;
// the storage tab a piece goes under, from the item's slots
const STORE_CATS=[["all","All"],["weapon","Weapons"],["shield","Shields"],["head","Headgear"],["armor","Armor"],["garment","Garments"],["shoes","Shoes"],["acc","Accessories"],["sets","Sets"]];
function storeCat(it){const s=(it&&it.slot)||[];
  return s.includes("weapon")?"weapon":s.includes("shield")?"shield":s.some(x=>x.startsWith("head"))?"head":s.includes("armor")?"armor"
    :s.includes("garment")?"garment":s.includes("footgear")?"shoes":s.some(x=>x.startsWith("accessory"))?"acc":"other"}
// a piece as storage keeps it: an empty card box at the end doesn't count
function storePiece(g){const cards=[...(g.cards||[])].map(v=>v||null);while(cards.length&&!cards[cards.length-1])cards.pop();
  const opts=BUILD.optRows(g.opts).map(x=>({k:x.k,v:x.v})),text=[g.optsText,...BUILD.optBad(g.opts)].filter(Boolean).join(", ");
  return {id:g.id,refine:num(g.refine),cards,opts,...(text?{optsText:text}:{})}}
const pieceKey=x=>canonJ({id:x.id,refine:num(x.refine),cards:storePiece(x).cards,opts:x.opts||[],t:x.optsText||""});
// keep row g's piece in storage, newest first: "added", "same" (it's there already: it moves to the top) or "full"
function storeAdd(g){const it=g&&g.id&&BUILD.item(g.id);if(!it)return null;const st=storage(),p=storePiece(g),k=pieceKey(p),at=st.items.findIndex(x=>pieceKey(x)===k);
  if(at>=0){const [x]=st.items.splice(at,1);x.t=Date.now();st.items.unshift(x);return "same"}
  if(st.items.length>=STORE_MAX.items)return "full";st.items.unshift({...JSON.parse(JSON.stringify(p)),t:Date.now()});return "added"}
// every piece of a gear set (a multi-slot headgear once; not the arrows): {added, same, full}
function storeAll(gear){const n={added:0,same:0,full:0},seen=new Set();
  BUILD.SLOTS.forEach(s=>{const g=(gear||{})[s.k];if(s.k==="ammo"||!g||!g.id||!BUILD.item(g.id))return;const k=pieceKey(storePiece(g));if(seen.has(k))return;seen.add(k);
    const r=storeAdd(g);if(r)n[r]++});return n}
// keep a whole gear set (b: build or other set) under a name; false when storage has STORE_MAX.sets
function storeSetAdd(b,name){const st=storage();if(st.sets.length>=STORE_MAX.sets)return false;const nm=String(name||"").trim().slice(0,SET_NAME_MAX);
  st.sets.unshift({...(nm?{name:nm}:{}),job:state.job,...setCopy(b),t:Date.now()});return true}
// whether your job can put stored piece x on, and where: [] when it can't
const storePlaces=x=>{const it=BUILD.item(x.id);return it&&canWear(it)?eqPlaces(it,state.job):[]};
// put stored piece x in rows of set i (−1: your gear) as it was stored. The piece there now comes off remembered; the same item
// worn there is replaced by the stored one
function storePut(c,i,rows,x){const s=setAt(c,i);if(!s.gear||typeof s.gear!=="object")s.gear={};
  BUILD.SLOTS.forEach(r=>{const g=s.gear[r.k];if(g&&g.id===x.id&&(rows.includes(r.k)||r.k.startsWith("head")&&rows[0].startsWith("head")))delete s.gear[r.k]});
  memOf(c)[x.id]=JSON.parse(JSON.stringify({refine:num(x.refine),cards:x.cards||[],opts:x.opts||[],...(x.optsText?{optsText:x.optsText}:{}),t:Date.now()}));
  eqPut(c,i,rows,x.id)}
// put stored set x on as set i's gear (−1: your gear); the pieces taken off are remembered. Pieces your job can't wear stay off: their names
function storePutSet(c,i,x){const s=setAt(c,i),off=[];memAll(c,s.gear);Object.assign(s,JSON.parse(JSON.stringify({gear:x.gear||{},stones:x.stones||{},special:x.special||{}})));
  // the Shield row takes a left-hand weapon only for an Assassin
  Object.entries(s.gear).forEach(([k,g])=>{const it=g&&g.id&&BUILD.item(g.id);if(it&&canWear(it)&&(k!=="shield"||(it.slot||[]).includes("shield")||leftHandOk(it)))return;
    if(it&&!off.includes(it.name))off.push(it.name);delete s.gear[k]});
  handsFree(c,s.gear,"weapon");return off}
// whether set i's gear has stored piece x on (in any row)
const storeWorn=(c,x)=>{const k=pieceKey(x);return Object.values(gearSet(c).gear||{}).some(g=>g&&g.id===x.id&&pieceKey(storePiece(g))===k)};
// "Weapon: +7 Pike · Armor: Formal Suit …" for a stored set
const storeSetTxt=x=>BUILD.SLOTS.filter((s,j,a)=>{const g=(x.gear||{})[s.k];return g&&g.id&&BUILD.item(g.id)&&!(s.k.startsWith("head")&&a.slice(0,j).some(t=>((x.gear||{})[t.k]||{}).id===g.id))}).map(s=>gameName(x.gear[s.k]));
let STORE_CAT="all",STORE_MINE=true;
const storeAff=x=>{const o=x.opts||[];return o.length?`${o.length} affix${o.length>1?"es":""}`:x.optsText?"typed affixes":""};
const storeAffTitle=x=>(x.opts||[]).map(o=>{const d=BUILD.OPTIONS.find(y=>y.k===o.k);return d?`${d.label} ${o.v}`:""}).filter(Boolean).concat(x.optsText?[x.optsText]:[]).join("\n");
function renderStorage(c=C()){const el=$("storeFold");if(!el)return;const st=storage(),i=altIdx(c),into=setLabel(i);
  const items=st.items.map((x,k)=>({x,k,it:BUILD.item(x.id)})).filter(r=>r.it),cnt={all:items.length,sets:st.sets.length};items.forEach(r=>{const q=storeCat(r.it);cnt[q]=(cnt[q]||0)+1});
  $("storeSeg").innerHTML=STORE_CATS.map(([k,l])=>`<button type="button" role="radio" data-scat="${k}" aria-checked="${k===STORE_CAT}">${l}${cnt[k]?` <span class="muted">${cnt[k]}</span>`:""}</button>`).join("");
  $("storeMineTxt").textContent=`Only what ${state.job==="Novice"&&state.noJob?"your job":state.job} can wear`;$("storeMine").checked=STORE_MINE;$("storeMineWrap").hidden=STORE_CAT==="sets";
  $("storeCount").textContent=`${st.items.length} piece${st.items.length===1?"":"s"} · ${st.sets.length} set${st.sets.length===1?"":"s"} · for every character`;
  const putBtn=(k,rows,it,n)=>`<button type="button" class="small" data-sput="${k}" data-rows="${rows.join(",")}" title="${esc(`Put it on in ${into} (${rows.map(slotLabel).join(" + ")})`)}">${n>1?esc(placeLabel(rows,it)):"Put on"}</button>`;
  const del=(kind,k)=>`<button type="button" class="small danger" data-sdel="${kind}:${k}" title="Take it out of storage">Remove</button>`;
  const note=(kind,k,v)=>`<input data-snote="${kind}:${k}" maxlength="${STORE_NOTE_MAX}" placeholder="note" value="${esc(v||"")}" aria-label="Note">`;
  const when=t=>t?esc(fmtD(t)):"";let rows="",shown=0;
  if(STORE_CAT==="sets")rows=st.sets.map((x,k)=>{const names=storeSetTxt(x);shown++;
    return `<tr><td><b>${esc(x.name||"Gear set")}</b>${x.job?` <span class="pill">${esc(x.job)}</span>`:""}<div class="note storeSet" title="${esc(names.join("\n"))}">${esc(names.join(" · ")||"no gear")}</div></td>
      <td>${note("set",k,x.note)}</td><td class="muted">${when(x.t)}</td><td class="storeActs"><button type="button" class="small" data-sputset="${k}" title="${esc(`Wear it as ${into}: the pieces there now come off, remembered`)}">Put on</button>${del("set",k)}</td></tr>`}).join("");
  else rows=items.filter(r=>(STORE_CAT==="all"||storeCat(r.it)===STORE_CAT)).map(({x,k,it})=>{const pl=storePlaces(x);if(STORE_MINE&&!pl.length)return "";shown++;const aff=storeAff(x),on=storeWorn(c,x);
    return `<tr${pl.length?"":' class="muted"'}><td><div class="itemBox">${iconHtml("gear",it.id)}<span><span data-info="item:${it.id}">${esc(gameName(x))}</span>${on?` <span class="pill up" title="${esc(into)} has it on">on</span>`:""}${aff?` <span class="note" title="${esc(storeAffTitle(x))}">${aff}</span>`:""}</span></div>${pl.length?"":`<div class="note">${esc(state.job)} can't wear it</div>`}</td>
      <td>${note("item",k,x.note)}</td><td class="muted">${when(x.t)}</td><td class="storeActs">${pl.map(rws=>putBtn(k,rws,it,pl.length)).join("")}${del("item",k)}</td></tr>`}).join("");
  const tb=$("storeTable").tBodies[0];if(!tb.contains(document.activeElement))tb.innerHTML=rows;$("storeTable").hidden=!shown;
  $("storeEmpty").textContent=shown?"":STORE_CAT==="sets"?"No sets stored yet. Store this set keeps the gear the table shows, for any character."
    :items.length&&STORE_MINE?`Nothing here ${state.job} can wear. Turn off “Only what ${state.job} can wear” to see the rest.`
    :"Nothing stored yet. Press Store on a gear row, or Store every piece, to keep a piece with its refine, cards and affixes."}
const storeRedraw=()=>{save();renderGearTable();renderAll()};
const storeMsg=n=>[n.added?`Stored ${n.added} piece${n.added>1?"s":""}`:"",n.same?`${n.same} ${n.same>1?"were":"was"} in storage already`:"",n.full?`${n.full} didn't fit: storage holds ${STORE_MAX.items}`:""].filter(Boolean).join(" · ")||"No gear to store";
{
  $("storeSeg").addEventListener("click",e=>{const x=e.target.closest("[data-scat]");if(!x)return;STORE_CAT=x.dataset.scat;renderStorage()});
  $("storeMine").addEventListener("change",e=>{STORE_MINE=e.target.checked;renderStorage()});
  $("storeAllBtn").addEventListener("click",()=>{const n=storeAll(gearSet().gear);save();renderStorage();showToast(storeMsg(n))});
  $("storeSetBtn").addEventListener("click",()=>{const c=C(),i=altIdx(c),b=gearSet(c);if(!Object.values(b.gear||{}).some(g=>g&&g.id))return showToast("This set has no gear to store");
    const nm=prompt("Name the stored set (“Farm”, “MVP”)",i>=0?altName(c,i):String(buildOf(c).setName||"").trim());if(nm==null)return;
    if(!storeSetAdd(b,nm))return showToast(`Storage holds ${STORE_MAX.sets} sets: remove one first`);STORE_CAT="sets";save();renderStorage();showToast("Stored the set")});
  $("storeTable").addEventListener("click",e=>{const c=C(),i=altIdx(c),st=storage(),p=e.target.closest("[data-sput]"),ps=e.target.closest("[data-sputset]"),d=e.target.closest("[data-sdel]");
    if(p){const x=st.items[+p.dataset.sput];if(!x)return;storePut(c,i,p.dataset.rows.split(","),x);storeRedraw();showToast(`Put on ${gameName(x)} in ${setLabel(i)}`);return}
    if(ps){const x=st.sets[+ps.dataset.sputset];if(!x)return;if(Object.values(gearSet(c).gear||{}).some(g=>g&&g.id)&&!confirm(`Wear ${x.name||"this set"} as ${setLabel(i)}? The pieces there now come off (they keep their refine, cards and affixes for when you put them back).`))return;
      const off=storePutSet(c,i,x);storeRedraw();showToast(off.length?`${state.job} can't wear ${off.join(", ")}: left off`:`Put on ${x.name||"the set"} as ${setLabel(i)}`);return}
    if(d){const [kind,k]=d.dataset.sdel.split(":"),list=kind==="set"?st.sets:st.items,x=list[+k];if(!x)return;
      if(!confirm(`Take ${kind==="set"?x.name||"this set":gameName(x)} out of storage?`))return;list.splice(+k,1);save();renderStorage()}});
  // a note is saved as you type, without redrawing the table
  $("storeTable").addEventListener("input",e=>{const n=e.target.dataset.snote;if(!n)return;const [kind,k]=n.split(":"),x=(kind==="set"?storage().sets:storage().items)[+k];if(!x)return;
    const v=e.target.value.trim().slice(0,STORE_NOTE_MAX);if(v)x.note=v;else delete x.note;save()});
  // Store on a gear row
  $("gearTable").addEventListener("click",e=>{const b=e.target.closest("[data-store]");if(!b)return;const g=gearSet().gear[b.dataset.store];if(!g||!g.id)return;
    const r=storeAdd(g);save();renderStorage();showToast(r==="full"?`Storage holds ${STORE_MAX.items} pieces: remove some first`:r==="same"?`${gameName(g)} is in storage already`:`Stored ${gameName(g)}`)})}
