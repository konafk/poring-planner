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
// "Weapon: +7 Pike · Armor: Formal Suit …" for a stored set
// under a stored set: each piece's refine bonuses at its refine, then each item set its pieces complete with that set's bonuses
function storeSetFx(x){const g=x.gear||{},seen=new Set(),out=[];
  BUILD.SLOTS.forEach(s=>{const p=g[s.k],it=p&&BUILD.item(p.id);if(!it||seen.has(p.id)&&s.k.startsWith("head"))return;seen.add(p.id);
    const rb=refBonusHtml(it,p.refine);if(rb)out.push(`<div class="storeRef"><span class="storeRefOf">${esc(gameName(p))}:</span> ${rb}</div>`)});
  setsDone(g).forEach(d=>{const fx=setFxHtml(d);out.push(`<div class="storeRef storeSetFx"><b>${esc(d.st.name)}</b>${fx?`: ${fx}`:""}</div>`)});
  return out.length?`<div class="storeDet">${out.join("")}</div>`:""}
const storeSetTxt=x=>BUILD.SLOTS.filter((s,j,a)=>{const g=(x.gear||{})[s.k];return g&&g.id&&BUILD.item(g.id)&&!(s.k.startsWith("head")&&a.slice(0,j).some(t=>((x.gear||{})[t.k]||{}).id===g.id))}).map(s=>gameName(x.gear[s.k]));
let STORE_CAT="all",STORE_MINE=true;
// under a stored piece: its refine bonuses marked at its refine (refBonusHtml), each card with its picture and effect (gearFx; the same card twice once, "×2"), then each affix with its value
// ("MaxHP +100", the Market's wording, optTxt)
// under a stored piece: each item set it (or a card in it) belongs to, its pieces on hover, with the set's bonuses
const storeItemSets=x=>setsWith(x.id,x.cards).map(st=>{const fx=(st.g||[]).map(g=>typeof fxGroup==="function"?fxGroup(g):"").filter(Boolean).join(" · ");
  return `<div class="storeRef storeSetFx"><b title="${esc(setPieceNames(st).join("\n"))}">${esc(st.name)}</b> (${st.pieces.length} pieces)${fx?`: ${esc(fx)}`:""}</div>`}).join("");
function storeDet(x){const n=new Map(),rb=refBonusHtml(BUILD.item(x.id),x.refine),sets=storeItemSets(x);(x.cards||[]).filter(id=>id&&BUILD.item(id)).forEach(id=>n.set(id,(n.get(id)||0)+1));
  const cards=[...n].map(([id,k])=>{const c=BUILD.item(id),fx=gearFx(c);return `<div class="storeCard"><span class="storeCardName" data-info="item:${id}">${iconHtml("card",id,.5)}${esc(c.name)}${k>1?` ×${k}`:""}</span>${fx?`<span class="storeFx">${esc(fx)}</span>`:""}</div>`});
  const opts=BUILD.optRows(x.opts).map(o=>`<span class="pill">${esc(optTxt(o))}</span>`).concat(x.optsText?[`<span class="pill" title="Typed before the affix lists">${esc(x.optsText)}</span>`]:[]);
  return rb||sets||cards.length||opts.length?`<div class="storeDet">${rb?`<div class="storeRef">${rb}</div>`:""}${cards.join("")}${opts.length?`<div class="storeOpts">${opts.join("")}</div>`:""}${sets}</div>`:""}
function renderStorage(c=C()){const el=$("storeFold");if(!el)return;const st=storage(),i=altIdx(c),into=setLabel(i);
  const items=st.items.map((x,k)=>({x,k,it:BUILD.item(x.id)})).filter(r=>r.it),cnt={all:items.length,sets:st.sets.length};items.forEach(r=>{const q=storeCat(r.it);cnt[q]=(cnt[q]||0)+1});
  $("storeSeg").innerHTML=STORE_CATS.map(([k,l])=>`<button type="button" role="radio" data-scat="${k}" aria-checked="${k===STORE_CAT}">${l}${cnt[k]?` <span class="muted">${cnt[k]}</span>`:""}</button>`).join("");
  $("storeMineTxt").textContent=`Only what ${state.job==="Novice"&&state.noJob?"your job":state.job} can wear`;$("storeMine").checked=STORE_MINE;$("storeMineWrap").hidden=STORE_CAT==="sets";
  const putBtn=(k,rows,it,n)=>`<button type="button" class="small" data-sput="${k}" data-rows="${rows.join(",")}" title="${esc(`Put it on in ${into} (${rows.map(slotLabel).join(" + ")})`)}">${n>1?esc(placeLabel(rows,it)):"Put on"}</button>`;
  const del=(kind,k)=>`<button type="button" class="small danger" data-sdel="${kind}:${k}" title="Take it out of storage">Remove</button>`;
  const note=(kind,k,v)=>`<input data-snote="${kind}:${k}" maxlength="${STORE_NOTE_MAX}" placeholder="note" value="${esc(v||"")}" aria-label="Note">`;
  let rows="",shown=0;
  if(STORE_CAT==="sets")rows=st.sets.map((x,k)=>{const names=storeSetTxt(x);shown++;
    return `<tr><td><b>${esc(x.name||"Gear set")}</b>${x.job?` <span class="pill">${esc(x.job)}</span>`:""}<div class="note storeSet" title="${esc(names.join("\n"))}">${esc(names.join(" · ")||"no gear")}</div>${storeSetFx(x)}</td>
      <td>${note("set",k,x.note)}</td><td class="storeActs"><button type="button" class="small" data-sputset="${k}" title="${esc(`Wear it as ${into}: the pieces there now come off, remembered`)}">Put on</button>${del("set",k)}</td></tr>`}).join("");
  else rows=items.filter(r=>(STORE_CAT==="all"||storeCat(r.it)===STORE_CAT)).map(({x,k,it})=>{const pl=storePlaces(x);if(STORE_MINE&&!pl.length)return "";shown++;
    return `<tr${pl.length?"":' class="muted"'}><td><div class="itemBox">${iconHtml("gear",it.id)}<div><span data-info="item:${it.id}">${esc(gameName(x))}</span>${storeDet(x)}</div></div>${pl.length?"":`<div class="note">${esc(state.job)} can't wear it</div>`}</td>
      <td>${note("item",k,x.note)}</td><td class="storeActs">${pl.map(rws=>putBtn(k,rws,it,pl.length)).join("")}${del("item",k)}</td></tr>`}).join("");
  const tb=$("storeTable").tBodies[0];if(!tb.contains(document.activeElement))tb.innerHTML=rows;$("storeTable").hidden=!shown;
  $("storeEmpty").textContent=shown?"":STORE_CAT==="sets"?"No sets stored yet. Store this set keeps the gear the table shows, for any character."
    :items.length?""
    :"Nothing stored yet. Press Store on a gear row, or Store every piece, to keep a piece with its refine, cards and affixes.";storeFloatApply()}
// floating: placed where it was dragged, kept inside the window (a phone shows it along the bottom, CSS)
// Closed (f.shut), the floating window is gone until Open storage (under the Equipment table) brings it back; pinned, Open storage
// unfolds it and scrolls to it
function storeFloatApply(){const el=$("storeFold"),f=state.storeFloat,b=$("storeFloat");if(!el||!el.classList)return;el.classList.toggle("floating",!!f.on);
  b.textContent=f.on?"Pin to page":"Float";b.setAttribute("aria-pressed",String(!!f.on));$("storeClose").hidden=!f.on;
  const shut=!!(f.on&&f.shut);el.hidden=shut;$("storeOpen").textContent=f.on&&!shut?"Close storage":"Open storage";$("storeOpen").setAttribute("aria-expanded",String(f.on?!shut:!!el.open));
  if(!f.on){el.style.left=el.style.top="";return}if(shut)return;el.open=true;
  const de=document.documentElement,w=de&&de.clientWidth||1200,h=de&&de.clientHeight||800,r=el.getBoundingClientRect();// the window less its scrollbar
  const x=f.x==null?w-(r.width||600)-24:f.x,y=f.y==null?h-(r.height||400)-24:f.y;
  el.style.left=Math.round(Math.max(8,Math.min(x,w-Math.min(r.width||600,w)-8)))+"px";el.style.top=Math.round(Math.max(8,Math.min(y,h-Math.min(r.height||400,h)-8)))+"px"}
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
  // Float: Storage floats over the page (state.storeFloat), so pieces go on while you scroll the gear table; dragged by its title, and
  // Pin to page puts it back. A click on the title still folds it, unless it was a drag
  $("storeFloat").addEventListener("click",()=>{const f=state.storeFloat;f.on=!f.on;f.shut=false;save();storeFloatApply()});
  $("storeClose").addEventListener("click",e=>{e.preventDefault();e.stopPropagation();state.storeFloat.shut=true;save();storeFloatApply()});
  $("storeOpen").addEventListener("click",e=>{e.preventDefault();const f=state.storeFloat,el=$("storeFold");
    if(f.on){f.shut=!f.shut;save();storeFloatApply();return}
    el.open=true;storeFloatApply();el.scrollIntoView({behavior:"smooth",block:"start"})});
  $("storeFold").addEventListener("toggle",()=>storeFloatApply());
  {const sm=$("storeFold").querySelector("summary");let drag=null;
    sm.addEventListener("pointerdown",e=>{if(!state.storeFloat.on||e.button!==0||e.target.closest("button,input,label"))return;const r=$("storeFold").getBoundingClientRect();
      drag={x:e.clientX-r.left,y:e.clientY-r.top,sx:e.clientX,sy:e.clientY,moved:false};sm.setPointerCapture(e.pointerId)});
    sm.addEventListener("pointermove",e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<4)return;drag.moved=true;
      const f=state.storeFloat;f.x=e.clientX-drag.x;f.y=e.clientY-drag.y;storeFloatApply()});
    sm.addEventListener("pointerup",e=>{if(!drag)return;const moved=drag.moved;drag=null;if(moved){save();sm.addEventListener("click",x=>x.preventDefault(),{once:true,capture:true})}})}
  if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("resize",()=>storeFloatApply());
  // Store on a gear row
  $("gearTable").addEventListener("click",e=>{const b=e.target.closest("[data-store]");if(!b)return;const g=gearSet().gear[b.dataset.store];if(!g||!g.id)return;
    const r=storeAdd(g);save();renderStorage();showToast(r==="full"?`Storage holds ${STORE_MAX.items} pieces: remove some first`:r==="same"?`${gameName(g)} is in storage already`:`Stored ${gameName(g)}`)})}
