// ---- other gear sets ----
// as many as you add (up to ALT_MAX, state.js; build.alts[i]: gear, stones, special like the build's own, and a name), worked
// out for the gear comparison (Character tab) and the Formulas tab only. c.gearEdit "alt0"…: the gear table edits that set instead of your gear
const altN=c=>{const b=c.build;return b&&Array.isArray(b.alts)?Math.min(ALT_MAX,b.alts.length):0};
const altOf=(c,i)=>{const b=buildOf(c);if(!Array.isArray(b.alts))b.alts=[];let a=b.alts[i];if(!a||typeof a!=="object")a=b.alts[i]={};if(!a.gear||typeof a.gear!=="object")a.gear={};return a};
// the set the table edits: 0…altN−1, or −1 for your gear
// set i's name: the one you gave it, else "Set 3"
const altName=(c,i)=>{const b=c.build,a=b&&Array.isArray(b.alts)&&b.alts[i];return String(a&&a.name||"").trim()||`Set ${i+1}`};
const altIdx=(c=C())=>{const m=c.mode==="build"&&/^alt(\d+)$/.exec(c.gearEdit||"");return m&&+m[1]<altN(c)?+m[1]:-1};
const editAlt=(c=C())=>altIdx(c)>=0;
const gearSet=(c=C())=>editAlt(c)?altOf(c,altIdx(c)):buildOf(c);
// ---- their buttons: + Add set adds one and Remove set takes it away; the gear table edits set i after "Set i" is picked. Your gear
// stays what the page works with, and Compare gear (Character tab, ref.js) works them all out side by side. "Swap" makes a set your gear (and yours
// that set), so you can switch back ----
const altSaved=(c,i)=>c.mode==="build"&&!!(c.build&&Array.isArray(c.build.alts)&&c.build.alts[i])&&setSaved(c.build.alts[i]);
// the sets with gear in them, by number
const altList=(c=C())=>Array.from({length:altN(c)},(_,i)=>i).filter(i=>altSaved(c,i));
// your character with set i on instead of your gear (base stats, skills and buffs stay); the in-game Max HP / SP typed
// under "Check against the game" are for your gear, so they don't count for it
const altChar=(c,i)=>{if(!altSaved(c,i))return null;const x=JSON.parse(JSON.stringify(c)),a=x.build.alts[i];
  x.build={...x.build,gear:a.gear||{},stones:a.stones||{},special:a.special||{},check:{}};delete x.build.alts;delete x.build.loadouts;delete x.build.setName;delete x.build.mem;delete x.gearEdit;return x};
const SET_KEYS=["gear","stones","special"];
const setCopy=b=>JSON.parse(JSON.stringify(Object.fromEntries(SET_KEYS.map(k=>[k,b[k]||{}]))));
const gearTxt=g=>{const it=g&&g.id&&BUILD.item(g.id);if(!it)return "none";const n=(g.cards||[]).filter(Boolean).map(id=>(BUILD.item(id)||{}).name).filter(Boolean);
  return `${num(g.refine)?`+${num(g.refine)} `:""}${it.name}${n.length?` [${n.join(", ")}]`:""}`};
// what set i changes: "Weapon: Pike → +7 Zweihander" per gear row (affixes count as a change too), then the special equipment.
// short: only what the set has, "Weapon → +7 Zweihander"
function altDiff(c,i,short){const b=buildOf(c),a=altOf(c,i),g0=b.gear||{},g1=a.gear||{},same=(x,y)=>JSON.stringify(x||null)===JSON.stringify(y||null);
  const rows=BUILD.SLOTS.filter(s=>!same(g0[s.k],g1[s.k])).map(s=>short?`${esc(s.label)} → ${esc(gearTxt(g1[s.k]))}`:`${esc(s.label)}: ${esc(gearTxt(g0[s.k]))} → <b>${esc(gearTxt(g1[s.k]))}</b>${gearTxt(g0[s.k])===gearTxt(g1[s.k])?" (affixes)":""}`);
  // an empty list of other special equipment is the same as none (a set the table never showed has none)
  const sp=x=>{const o={...(x||{})};if(Array.isArray(o.own)&&!o.own.length)delete o.own;return o};
  if(!same(b.stones||{},a.stones||{})||!same(sp(b.special),sp(a.special)))rows.push("Special equipment");return rows}
// Compare gear's Gear rows: each gear row any of the sets changes, with your piece and each set's (null where the set has yours), then
// Special equipment when a set changes it ("changed")
function altGearRows(c,idx){const b=buildOf(c),g0=b.gear||{},as=idx.map(i=>altOf(c,i)),same=(x,y)=>JSON.stringify(x||null)===JSON.stringify(y||null);
  const rows=BUILD.SLOTS.filter(s=>as.some(a=>!same(g0[s.k],(a.gear||{})[s.k]))).map(s=>({label:s.label,mine:gearTxt(g0[s.k]),
    sets:as.map(a=>{const g=(a.gear||{})[s.k];return same(g0[s.k],g)?null:gearTxt(g)+(gearTxt(g)===gearTxt(g0[s.k])?" (affixes)":"")})}));
  const sp=x=>{const o={...(x||{})};if(Array.isArray(o.own)&&!o.own.length)delete o.own;return o};
  const spc=as.map(a=>!same(b.stones||{},a.stones||{})||!same(sp(b.special),sp(a.special))?"changed":null);
  if(spc.some(Boolean))rows.push({label:"Special equipment",mine:"",sets:spc});return rows}
function renderAltBar(c=C()){const i=altIdx(c),has=i>=0&&altSaved(c,i),list=altList(c),n=altN(c),b=buildOf(c),mine=String(b.setName||"").trim(),memN=Object.keys(memOf(c)).length;
  const wait=(Array.isArray(b.loadouts)?b.loadouts:[]).map(x=>String(x&&x.name||"").trim()||"(no name)");
  $("gsetSeg").innerHTML=`<button type="button" role="radio" data-gset="mine" aria-checked="${i<0}"${mine?` title="You swapped on ${esc(mine)}"`:""}>My gear${mine?` (${esc(mine)})`:""}</button>`+Array.from({length:n},(_,k)=>
    `<button type="button" role="radio" data-gset="${k}" aria-checked="${k===i}" title="Set ${k+1}: another set of gear, worked out next to yours in Compare gear (bottom of this tab)">${esc(altName(c,k))}${altSaved(c,k)?" ●":""}</button>`).join("");
  $("altAdd").disabled=n>=ALT_MAX;$("altAdd").title=n>=ALT_MAX?`Up to ${ALT_MAX} other sets`:"Add another set of gear to compare with yours";
  $("buildPanel").classList.toggle("altedit",i>=0);// the set's buttons stay put on your gear (greyed out), so the rows below don't move as you pick sets
  ["altRename","altCopy","altSwap","altDel"].forEach(id=>$(id).disabled=i<0);$("altSwap").disabled=!has;
  $("memClear").hidden=!memN;$("memClear").textContent=`Forget remembered items (${memN})`;
  // one line, so the gear window below doesn't move as you pick a set: what the set changes, or on your gear a pointer to Compare gear,
  // which lists every set's changes. Text that doesn't fit gets "more" (altNoteFit)
  const note=$("altNote").querySelector(".altTxt"),cmp="side by side in Compare gear, at the bottom of this tab";
  note.innerHTML=i>=0?`<b>Editing ${esc(altName(c,i))}:</b> `+(has?altDiff(c,i,true).join(" · ")||"same as your gear":"empty. Pick its gear below, or copy yours in")
    // saved loadouts from before they became sets, that didn't fit in ALT_MAX sets (state.js loadoutsIn)
    :wait.length?`<span class="bad">${wait.length} saved loadout${wait.length>1?"s":""} didn't fit in the ${ALT_MAX} sets: ${wait.map(esc).join(", ")}. Remove a set and ${wait.length>1?"they come":"it comes"} in as one.</span>`
    :list.length?`Your gear and ${list.length} other set${list.length>1?"s":""}, ${cmp}`:"";
  note.title=i>=0?`${note.textContent}\nThe page still works with your gear. This set is ${cmp}.`:note.textContent;altNoteFit()}
// "more" under the sets, when its line doesn't fit: opens it to every line (and it stays open as you pick sets, until "less")
let ALT_NOTE_OPEN=false;
function altNoteFit(){const n=$("altNote"),t=n.querySelector(".altTxt"),m=$("altMore");n.classList.remove("open");const over=t.scrollWidth>t.clientWidth+1;
  n.classList.toggle("open",ALT_NOTE_OPEN&&over);m.hidden=!over;m.textContent=ALT_NOTE_OPEN?"less":"more";m.setAttribute("aria-expanded",String(ALT_NOTE_OPEN))}
$("altMore").addEventListener("click",()=>{ALT_NOTE_OPEN=!ALT_NOTE_OPEN;altNoteFit()});
// a narrower page can cut the line where it fit before
if(typeof ResizeObserver!=="undefined"){let w=0;new ResizeObserver(([e])=>{const x=Math.round(e.contentRect.width);if(x!==w){w=x;altNoteFit()}}).observe($("altNote"))}
$("gsetSeg").addEventListener("click",e=>{const x=e.target.closest("[data-gset]");if(!x)return;const c=C();if(x.dataset.gset==="mine")delete c.gearEdit;else c.gearEdit="alt"+x.dataset.gset;save();renderGearTable();renderAll()});
// add an empty set (its index, or −1 at ALT_MAX); remove set i, the ones after it moving up, its items remembered
function altAdd(c){const b=buildOf(c);if(!Array.isArray(b.alts))b.alts=[];if(b.alts.length>=ALT_MAX)return -1;b.alts.push({gear:{}});return b.alts.length-1}
function altDel(c,i){const b=buildOf(c);if(!Array.isArray(b.alts)||!b.alts[i])return;memAll(c,altOf(c,i).gear);b.alts.splice(i,1);delete c.gearEdit;loadoutsIn(b)}
// name set i (blank: back to "Set i+1")
function altRename(c,i,name){const a=altOf(c,i),nm=String(name||"").trim().slice(0,SET_NAME_MAX);if(nm)a.name=nm;else delete a.name}
$("altAdd").addEventListener("click",()=>{const c=C(),i=altAdd(c);if(i<0)return;c.gearEdit="alt"+i;save();renderGearTable();renderAll()});
$("altRename").addEventListener("click",()=>{const c=C(),i=altIdx(c);if(i<0)return;const a=altOf(c,i);
  const nm=prompt(`Name set ${i+1} (“Farm”, “Boss”). Leave it blank for “Set ${i+1}”.`,String(a.name||"").trim());if(nm==null)return;altRename(c,i,nm);save();renderAll()});
$("altCopy").addEventListener("click",()=>{const c=C(),i=altIdx(c);if(i<0)return;if(altSaved(c,i)&&altDiff(c,i).length&&!confirm(`Replace ${altName(c,i)} with a copy of your gear?`))return;
  // the set keeps its name
  const nm=altOf(c,i).name;memAll(c,altOf(c,i).gear);buildOf(c).alts[i]={...(nm?{name:nm}:{}),...setCopy(buildOf(c))};save();renderGearTable();renderAll()});
// the name goes with the gear: the set's name is your gear's (build.setName) while you wear it, and your gear's goes to the set
const altSwap=(c,i)=>{const b=buildOf(c),mine=setCopy(b),a=altOf(c,i),other=setCopy(a),nm=[b.setName,a.name].map(x=>String(x||"").trim());
  Object.assign(b,other);b.alts[i]={...(nm[0]?{name:nm[0]}:{}),...mine};if(nm[1])b.setName=nm[1];else delete b.setName};
$("altSwap").addEventListener("click",()=>{const c=C(),i=altIdx(c);if(i<0)return;altSwap(c,i);save();renderGearTable();renderAll()});
$("altDel").addEventListener("click",()=>{const c=C(),i=altIdx(c);if(i<0||altSaved(c,i)&&!confirm(`Remove ${altName(c,i)}?${i+1<altN(c)?" The sets after it move up one.":""}`))return;altDel(c,i);save();renderGearTable();renderAll()});
$("memClear").addEventListener("click",()=>{const c=C();if(!confirm("Forget the refine, cards and affixes remembered for the gear you took off?"))return;buildOf(c).mem={};save();renderGearTable();renderAll()});

