// ---- Memorial dungeons tab: the Jellostone tracker (fragments and stones you have, the stone being crafted and when it's ready), the
// Expedition, Expeditionary Force and Conqueror pieces you want and what they still need, the memorial dungeons and their rewards, and the
// memorial gear's enchants (data/memorial.js). Saved per account in state.jello: frag / stone {item id: count}, craft {id: Jellostone,
// due: ms} or none, want [MEM_LADDER keys], crystals (Faintly Glowing Crystals you have) ----
const DAY_MS=864e5,WEEKDAY=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const jello=()=>state.jello;
// future content: the Conqueror gear, not out on Global yet. Hidden by default, per device like full width (Settings
// menu): while hidden, the card is too (the root's "future" class) and its ticked pieces stay saved but don't count
const KEY_FUTURE="rozero-farm-planner-future";
let SHOW_FUTURE=(()=>{try{return localStorage.getItem(KEY_FUTURE)==="1"}catch(e){return false}})();
// the upgrades you want (MEM_LADDER rows), the later rungs only while future content shows
const memWanted=()=>MEM_LADDER.filter(x=>jello().want.includes(x.key)&&(SHOW_FUTURE||typeof x.key==="number"));
// Jellostones the wanted pieces take, by stone id
function jelloNeed(){const n={};JELLO.forEach(j=>n[j.stone[0]]=0);
  memWanted().forEach(x=>Object.entries(x.stones).forEach(([id,k])=>n[id]+=k));return n}
// crystals the wanted pieces take: [[crystal [id, name], how many]], Faintly Glowing Crystal first
const memCrystals=()=>{const m=new Map();memWanted().forEach(x=>m.set(x.crystals[1],[x.crystals,(m.has(x.crystals[1])?m.get(x.crystals[1])[1]:0)+x.crystals[2]]));return [...m.values()]};
// the Uses cell of an upgrade: its crystals and Jellostones
const memUses=x=>`<div>${x.crystals[2]} × ${memName(x.crystals)}</div>${Object.entries(x.stones).map(([id,k])=>`<div>${k} × ${memName(JELLO.find(j=>j.stone[0]===+id).stone)}</div>`).join("")}`;
// what's still missing per type: stones (after the ones you have and the one crafting) and the fragments for them
function jelloShort(){const J=jello(),need=jelloNeed();
  return JELLO.map(j=>{const s=j.stone[0],f=j.frag[0],stones=Math.max(0,need[s]-(J.stone[s]||0)-(J.craft&&J.craft.id===s?1:0));
    return {j,need:need[s],stones,frags:Math.max(0,stones*JELLO_PER_STONE-(J.frag[f]||0))}})}
// the day the last stone you're missing is ready, going on one Poring Village run a day from tomorrow (a weekday gives its own
// fragment, a weekend day's box one of the five at random, counted as a fifth of each) and one stone crafting at a time.
// null when nothing is missing, Infinity when it takes over two years
function jelloReady(now=Date.now()){const J=jello(),short=jelloShort(),left={},f={};
  short.forEach(x=>{left[x.j.stone[0]]=x.stones;f[x.j.stone[0]]=J.frag[x.j.frag[0]]||0});
  if(!short.some(x=>x.stones))return null;
  let free=J.craft?Math.max(now,J.craft.due):now,last=free;const day0=new Date(now);day0.setHours(12,0,0,0);
  // queue a craft for every 5 fragments in hand that a missing stone needs (the type missing most first), each after the one before
  const craft=t=>{for(;;){const s=JELLO.map(j=>j.stone[0]).filter(s=>left[s]>0&&f[s]>=JELLO_PER_STONE-1e-9).sort((a,b)=>left[b]-left[a])[0];
    if(s==null)return;f[s]-=JELLO_PER_STONE;left[s]--;free=Math.max(free,t)+JELLO_CRAFT_DAYS*DAY_MS;last=free}};
  craft(now);
  for(let i=1;i<=730;i++){if(!Object.values(left).some(v=>v>0))return last;
    const t=day0.getTime()+i*DAY_MS,j=JELLO.find(x=>x.day===new Date(t).getDay());
    if(j)f[j.stone[0]]+=1;else JELLO.forEach(x=>f[x.stone[0]]+=1/JELLO.length);
    craft(t)}
  return Object.values(left).some(v=>v>0)?Infinity:last}
const durTxt=ms=>{if(ms<=0)return "ready";const h=Math.ceil(ms/36e5),d=Math.floor(h/24);return d?`${d}d ${h%24}h`:`${h}h`};
function renderJello(){const J=jello(),now=Date.now(),wd=new Date(now).getDay(),today=JELLO.find(j=>j.day===wd),short=jelloShort();
  $("jelloToday").innerHTML=`Today is ${WEEKDAY[wd]} (this device's clock): Poring Village gives ${today?`a ${itemIcon(today.frag[0],1,"il")}<b>${esc(today.frag[1])}</b>`:`a ${itemIcon(JELLO_BOX[0],1,"il")}<b>${esc(JELLO_BOX[1])}</b> (one of the five fragments)`}.`;
  $("jelloRows").innerHTML=short.map(({j,need,stones,frags})=>{const s=j.stone[0],f=j.frag[0],have=J.frag[f]||0;
    return `<tr${today===j?' class="sel"':""}><td class="name">${WEEKDAY[j.day]}</td><td class="name">${memName(j.frag)}</td>
      <td><input class="w-xs" type="number" min="0" step="1" data-jfrag="${f}" value="${have||""}" placeholder="0" aria-label="${esc(j.frag[1])} you have"> <button type="button" class="small" data-jadd="${f}" title="Add one">+1</button></td>
      <td class="name">${memName(j.stone)}</td><td><input class="w-xs" type="number" min="0" step="1" data-jstone="${s}" value="${J.stone[s]||""}" placeholder="0" aria-label="${esc(j.stone[1])} you have"></td>
      <td>${need||"–"}</td><td>${stones?`<span class="pill down">${stones} stone${stones>1?"s":""}</span> ${frags} fragments`:need?'<span class="pill up">done</span>':"–"}</td>
      <td><button type="button" class="small" data-jcraft="${s}"${J.craft||have<JELLO_PER_STONE?" disabled":""} title="Use ${JELLO_PER_STONE} fragments and start the ${JELLO_CRAFT_DAYS}-day craft">Craft</button></td></tr>`}).join("");
  const c=J.craft,cs=c&&JELLO.find(j=>j.stone[0]===c.id);
  $("jelloCraft").innerHTML=cs?`Crafting <b>${esc(cs.stone[1])}</b>: ${c.due<=now?'<span class="pill up">ready</span>':`ready in ${durTxt(c.due-now)}`}
      <label class="bar">ready at <input type="datetime-local" data-jdue value="${dtLocal(c.due)}" title="Set it to the time the game shows, if you started earlier"></label>
      <button type="button" class="small primary" data-jcollect>Collect</button> <button type="button" class="small danger" data-jcancel title="Give the ${JELLO_PER_STONE} fragments back">Cancel</button>`
    :`No stone crafting. One at a time, ${JELLO_CRAFT_DAYS} days each, at the Memory Craftsman's Workshop, or at once for ${JELLO_RUSH[2]} ${JELLO_RUSH[1]}.`;
  const need=Object.values(jelloNeed()).reduce((a,b)=>a+b,0),miss=short.reduce((a,x)=>a+x.stones,0),fr=short.reduce((a,x)=>a+x.frags,0),rd=jelloReady(now);
  const nPieces=memWanted().length,crys=memCrystals(),fg=crys.find(([c])=>c===EXPEDITION_CRYSTALS),cry=fg?fg[1]:0;
  $("jelloTiles").innerHTML=`<div class="tile"><div class="k">Jellostones short</div><div class="v mono">${nPieces?miss:"–"}</div><div class="s">${nPieces?`of ${need} for ${nPieces} piece${nPieces>1?"s":""}`:"tick the pieces you want above"}</div></div>
    <div class="tile"><div class="k">Fragments short</div><div class="v mono">${nPieces?fr:"–"}</div><div class="s">${JELLO_PER_STONE} make a stone</div></div>
    <div class="tile now"><div class="k">All stones by</div><div class="v mono">${rd==null?(nPieces?"now":"–"):rd===Infinity?"> 2 years":fmtD(rd)}</div><div class="s">${rd==null||rd===Infinity?"":`~${Math.ceil((rd-now)/DAY_MS)} days, a run a day from tomorrow`}</div></div>`;
  $("expRows").innerHTML=EXPEDITION.map(x=>`<tr${J.want.includes(x.id)?' class="sel"':""}><td><input type="checkbox" data-jwant="${x.id}"${J.want.includes(x.id)?" checked":""} aria-label="Want ${esc(x.name)}"></td>
    <td class="name">${memName([x.id,x.name])}</td><td class="name">${memName(x.from)}</td>
    <td class="name">${memUses({...x,crystals:EXPEDITION_CRYSTALS})}</td></tr>`).join("");
  $("expCrystals").value=J.crystals||"";
  $("expCryNote").textContent=cry?`${fmtN(cry)} ${EXPEDITION_CRYSTALS[1]} for the Expedition pieces you want (${EXPEDITION_CRYSTALS[2]} each)${cry>(J.crystals||0)?`: ${fmtN(cry-(J.crystals||0))} to go`:": you have them"}.`:"";
  renderForce();renderLater();renderEnchants()}
// a piece's row on the Expeditionary Force and Conqueror cards: its tick, branch and what it's made from (key: its item id, else its name)
const rungRow=(x,crystals)=>{const key=x.id||x.name,on=jello().want.includes(key);
  return `<tr${on?' class="sel"':""}><td><input type="checkbox" data-jwant="${esc(key)}"${on?" checked":""} aria-label="Want ${esc(x.name)}"></td>
    <td class="name">${memName([x.id,x.name])}</td><td>${x.branch}</td><td class="name">${memName(x.from)}</td><td class="name">${memUses({...x,crystals})}</td></tr>`};
// "100 Crystal of Blue Light for the Expeditionary Force pieces you want.", or nothing when you want none
const rungCrystals=(crystals,rung)=>{const c=memCrystals().find(([x])=>x===crystals);return c?`${fmtN(c[1])} ${crystals[1]} for the ${rung} pieces you want.`:""};
function renderForce(){$("forceRows").innerHTML=EXPEDITIONARY.map(x=>rungRow(x,EXPEDITIONARY_CRYSTALS)).join("");
  $("forceCryNote").textContent=rungCrystals(EXPEDITIONARY_CRYSTALS,"Expeditionary Force")}
function renderLater(){const r=LATER_RUNGS.conqueror;
  $("laterRows").innerHTML=r.pieces.map(x=>rungRow(x,r.crystals)).join("");$("laterCryNote").textContent=rungCrystals(r.crystals,r.name)}
// an item with its icon, opening its details (a reward line with no item id, just its text)
const memName=([id,name])=>id?`${itemIcon(id,1,"il")}${infoLink(infoKind(id),id,name)}`:esc(name);
// an item in a reward list, with how many
const memItem=([id,name,n])=>`${memName([id,name])}${n?` <span class="note">${esc(n)}</span>`:""}`;
function renderMemorials(){const box=l=>l.map(x=>`<div>${memItem(x)}</div>`).join("");
  $("memRows").innerHTML=MEMORIALS.map(m=>`<tr><td class="name"><b>${esc(m.name)}</b>${m.mobs?m.mobs.map(([id,n],i)=>`<div class="note">${mobIcon(id,.7,"il")}${esc(n)}${i?"":' <span class="pill">boss</span>'}</div>`).join(""):""}</td><td>${m.lv}</td><td class="name">${esc(m.npc)}<div>${naviTag(m.at)}</div></td>
    <td class="name">${box(m.normal)}</td><td class="name">${m.hard?box(m.hard):"–"}</td></tr>`).join("");
  $("memNpcs").innerHTML=MEM_NPCS.map(([n,at,what])=>`<tr><td class="name"><b>${esc(n)}</b></td>
    <td>${[].concat(at).map(a=>`<div>${naviTag(a)}</div>`).join("")}</td><td class="name">${esc(what)}</td></tr>`).join("")}
// each Job Essence a gear's +9 armor rolls: {x: the essence, v: its %}
const memEssences=g=>{const m=MEM_ESSENCE[g];return ESSENCES.filter(x=>x.tier===m.tier).map(x=>({x,v:m.lv[/Lv\.(\d)$/.exec(x.name)[1]]})).filter(e=>e.v)};
// the 1st-job essences a gear that rolls 2nd-job ones was seen with, their chances unknown
const memFirst=g=>ESSENCES.filter(x=>x.tier===1&&(MEM_ESSENCE[g].first||[]).includes(+/Lv\.(\d)$/.exec(x.name)[1])).map(x=>({x,v:null}));
const ENCH_HINT="One random enchant in card slot 4 for 100,000 zeny. Reset: 100,000 zeny (about 30% to break the piece) or a Zelstar (safe).";
// Expeditionary Force gear takes two; what players report on Global (24 December 2026) that the staff's dialogue doesn't say is marked so
const ENCH_HINT2="Two random enchants, card slots 3 and 4, rolled one at a time for 100,000 zeny each. Reset: 100,000 zeny (about 30% to break the piece) or a Zelstar (safe). Players report you can reset only once both slots are filled, and it clears both.";
const ENCH_TWO="On Global a +9 armor can get a Job Essence in both slots, even the same one twice.";
const ENCH_FIRST="1st-job essences come from the First Job Officer (prt_in 135, 35), 2nd-job ones from the Second Job Officer (prt_in 135, 28). The 1st-job ones' chances aren't known.";
function renderEnchants(){const g=$("enchGear").value||"expedition",veg=g==="veggie",sel=$("enchPool");sel.disabled=veg;
  // Expeditionary Force armor at +9 has a pool of its own for slot 3
  {const o=sel.querySelector('[value="armor3"]');if(o){o.hidden=o.disabled=!(MEM_ENCHANT[g]||{}).armor3;if(o.disabled&&sel.value==="armor3")sel.value="armor"}}
  $("enchHint").textContent=veg?`One random line in card slot 4, on the one you're wearing, for ${fmtN(VEGGIE_ENCHANT.mats[0][2])} ${VEGGIE_ENCHANT.mats[0][1]} and ${fmtN(VEGGIE_ENCHANT.zeny)} zeny: ${VEGGIE_ENCHANT.ok}% success (other Zero servers report a failure breaks it). A reset costs the same ${VEGGIE_ENCHANT.mats[0][1]} and zeny, also ${VEGGIE_ENCHANT.ok}%. No chances per line yet.`:g==="expeditionary"?ENCH_HINT2:ENCH_HINT;
  if(veg){$("enchFxHead").hidden=true;$("enchEssences").innerHTML=`For ${VEGGIE_ENCHANT.gear.map(memName).join(" or ")}.`;
    $("enchRows").innerHTML=VEGGIE_ENCHANT.lines.map(l=>`<tr><td class="name">${esc(l)}</td><td>–</td></tr>`).join("");return}
  const p=sel.value||"armor",armor=p==="armor"||p==="armor3",slot3=p==="armor3",rows=[...MEM_ENCHANT[g][p],...(slot3?[["essence"]]:[])];
  const line=(name,v,fx)=>`<tr><td class="name">${name}</td><td>${v==null?"–":v+"%"}</td>${armor?`<td class="name enchFx">${esc(fx)}</td>`:""}</tr>`;
  $("enchFxHead").hidden=!armor;
  // the essence row lists each Job Essence the client has; the Ninja's (the rest of the row's %) stay hidden while Ninja isn't in the game
  const es=memEssences(g),esSum=Math.round(es.reduce((t,e)=>t+e.v,0)*1000)/1000;
  $("enchRows").innerHTML=rows.map(([l,v])=>l!=="essence"?line(esc(l),v,""):[...es,...memFirst(g)].map(e=>line(memName([e.x.id,e.x.name]),e.v,e.x.t)).join("")).join("");
  $("enchEssences").textContent=armor?`${MEM_ESSENCE[g].tier===2?"2nd-job":"Job"} Essences together: ${esSum}%. Pick the one you get from the Armor row's affix list on the Character tab.${g==="expeditionary"?` ${ENCH_TWO} Add a row for each.`:""}${MEM_ESSENCE[g].tier===2?` ${ENCH_FIRST}`:""}${slot3?" The other lines' chances are the Taiwan server's, where slot 3 has no essences, so on Global they're a little lower.":""}`:""}
function renderMem(){renderJello();renderMemorials()}
const jelloSave=()=>{save();renderJello()};
$("jelloCard").addEventListener("input",e=>{const J=jello(),d=e.target.dataset,v=Math.max(0,Math.round(num(e.target.value)));
  if(d.jfrag){J.frag[d.jfrag]=v;save();return}if(d.jstone){J.stone[d.jstone]=v;save();return}});
$("jelloCard").addEventListener("change",e=>{const J=jello(),d=e.target.dataset;
  if(d.jfrag!=null||d.jstone!=null){renderJello();return}
  if(d.jdue!=null&&J.craft){const t=new Date(e.target.value).getTime();if(Number.isFinite(t))J.craft.due=t;jelloSave()}});
$("jelloCard").addEventListener("click",e=>{const J=jello(),b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.jadd){J.frag[d.jadd]=(J.frag[d.jadd]||0)+1;jelloSave();return}
  if(d.jcraft){const j=JELLO.find(x=>x.stone[0]===+d.jcraft),f=j.frag[0];if(J.craft||(J.frag[f]||0)<JELLO_PER_STONE)return;
    J.frag[f]-=JELLO_PER_STONE;J.craft={id:j.stone[0],due:Date.now()+JELLO_CRAFT_DAYS*DAY_MS};jelloSave();return}
  if(d.jcollect!=null&&J.craft){J.stone[J.craft.id]=(J.stone[J.craft.id]||0)+1;delete J.craft;jelloSave();showToast("Jellostone collected");return}
  if(d.jcancel!=null&&J.craft){const j=JELLO.find(x=>x.stone[0]===J.craft.id);J.frag[j.frag[0]]=(J.frag[j.frag[0]]||0)+JELLO_PER_STONE;delete J.craft;jelloSave()}});
// ticking a piece you want, on any of the three upgrade cards
const wantTick=e=>{const k=e.target.dataset.jwant;if(!k)return false;const J=jello(),id=/^\d+$/.test(k)?+k:k;J.want=J.want.filter(x=>x!==id);if(e.target.checked)J.want.push(id);jelloSave();return true};
$("expCard").addEventListener("change",e=>{const J=jello();if(wantTick(e))return;
  if(e.target.id==="expCrystals"){J.crystals=Math.max(0,Math.round(num(e.target.value)));jelloSave()}});
$("forceCard").addEventListener("change",wantTick);$("laterCard").addEventListener("change",wantTick);
$("enchCard").addEventListener("change",e=>{if(e.target.id==="enchGear"||e.target.id==="enchPool")renderEnchants()});
(function setupFuture(){const btn=$("futureBtn");
  const set=v=>{SHOW_FUTURE=v;document.documentElement.classList.toggle("future",v);btn.setAttribute("aria-pressed",String(v));btn.querySelector("span").textContent=`Future content: ${v?"shown":"hidden"}`};
  set(SHOW_FUTURE);
  btn.addEventListener("click",()=>{const v=btn.getAttribute("aria-pressed")!=="true";set(v);try{v?localStorage.setItem(KEY_FUTURE,"1"):localStorage.removeItem(KEY_FUTURE)}catch(e){}renderJello();if(typeof renderRefCalc==="function")renderRefCalc();if(typeof pageNav==="function")pageNav(state.tab)})})();
// keep the craft countdown current while the tab is open
(function jelloLoop(){if(!$("jelloCard").hidden&&jello().craft)renderJello();setTimeout(jelloLoop,30000)})();
