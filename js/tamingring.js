// ---- Taming Ring tab: every Cute Pet egg you can seal in the Taming Ring (Special Equipment, Accessory Right, item 24966), its
// bonus and the item that tames the pet (data/special.js). A pet's Lv.1 egg gives the bonus the pet has at Cordial intimacy, its
// Lv.2 egg the one at Loyal ----
const RING_ID=24966;
const ringEggs=()=>typeof TAMING_EGGS!=="undefined"?TAMING_EGGS:[];
// the eggs paired by pet: [{pet, lv:[Lv.1 egg, Lv.2 egg]}], in the data's order (the pets' order in the game)
function ringPets(){const by=new Map();
  ringEggs().forEach(x=>{const m=/^(.*) Egg Lv\.(\d)$/.exec(x.name);if(!m)return;const p=by.get(m[1])||{pet:m[1],lv:[]};p.lv[+m[2]-1]=x;by.set(m[1],p)});
  return [...by.values()]}
// how to catch a pet: {item: its Taming Item, mob: the monster}, or null
const ringTame=pet=>{const t=typeof TAMING_PETS!=="undefined"&&TAMING_PETS[pet];return t?{item:t[0],mob:t[1]}:null};
const ringItemLink=i=>`${itemIcon(i,1,"il")}${infoLink("item",i,itemName(i)||`#${i}`)}`;
// the monster (its spawns and drops in its details), else the pet's name alone
const ringMobLink=(pet,t)=>t&&MOB_BY_ID.has(t.mob)?`${mobIcon(t.mob,1,"il")}${infoLink("mob",t.mob,pet)}`:esc(pet);
// what a bonus line is for, to filter by: the six stats, attack, defense, or HP and SP
const RING_KIND={str:"stat",agi:"stat",vit:"stat",int:"stat",dex:"stat",luk:"stat",atk:"atk",matk:"atk",hit:"atk",crit:"atk",damage_percent:"atk",
  matk_percent:"atk",atk_percent:"atk",attack_delay_percent:"atk",aspd:"atk",crit_damage_percent:"atk",def:"def",mdef:"def",flee:"def",
  damage_taken_percent:"def",hp:"hpsp",sp:"hpsp",hp_percent:"hpsp",sp_percent:"hpsp",hp_recovery_percent:"hpsp"};
const RING_KINDS=[["","All"],["stat","Stats"],["atk","Attack"],["def","Defense"],["hpsp","HP & SP"]];
// a pet's kinds, from both its eggs: Perfect Dodge and Stun Resistance are defense too
const ringKinds=p=>new Set(p.lv.filter(Boolean).flatMap(x=>[...x.b.map(l=>RING_KIND[l[0]]),...(x.off?["def"]:[])]).filter(Boolean));
// an egg's bonus as the game says it: the lines the Character tab counts, then the ones it doesn't, faded
const ringFx=x=>!x?'<span class="muted">–</span>':[x.b.length?esc(stoneFx({b:x.b})):"",
  x.off?`<span class="muted" title="The Character tab doesn't count this one">${esc(x.off)}</span>`:""].filter(Boolean).join(", ");
// state.ring: kind (the filter) and q (the search)
const ringOpts=()=>{const o=state.ring=state.ring&&typeof state.ring==="object"?state.ring:{};
  if(!RING_KINDS.some(k=>k[0]===o.kind))o.kind="";if(typeof o.q!=="string")o.q="";return o};
function renderRing(){const o=ringOpts(),q=o.q.trim().toLowerCase(),all=ringPets();
  $("ringIcon").innerHTML=itemIcon(RING_ID,1,"il");
  // where to buy the ring: the NPC shops that sell it (data/shops.js), each town's NPC with its Navigation
  const buy=(typeof SHOPS_OF!=="undefined"&&SHOPS_OF[RING_ID])||[];
  $("ringBuy").innerHTML=buy.length?buy.map(([n,at,z])=>`Buy the ring from the <b>${esc(n)}</b> for ${fmtN(z)} z (before Discount): ${at.map(a=>`${esc(naviName(a[0]))} ${naviTag(a.filter(v=>v!=null).join(" "))}`).join(" · ")}`).join("<br>"):"";
  $("ringKind").innerHTML=RING_KINDS.map(([k,l])=>`<button type="button" role="radio" data-ringkind="${k}" aria-checked="${o.kind===k}">${l}</button>`).join("");
  if(document.activeElement!==$("ringQ"))$("ringQ").value=o.q;
  const tameName=p=>{const t=ringTame(p.pet);return t?itemName(t.item)||"":""};
  const pets=all.filter(p=>(!o.kind||ringKinds(p).has(o.kind))&&(!q||p.pet.toLowerCase().includes(q)||tameName(p).toLowerCase().includes(q)||p.lv.some(x=>x&&(stoneFx({b:x.b})+" "+(x.off||"")).toLowerCase().includes(q))));
  // the pet opens the monster's details, the taming item its own (who drops it), each bonus its egg's
  $("ringRows").innerHTML=pets.map(p=>{const t=ringTame(p.pet);
    return `<tr><td class="name"><div class="dbName"><b>${ringMobLink(p.pet,t)}</b></div></td><td class="name"><div class="dbName">${t?ringItemLink(t.item):'<span class="muted">–</span>'}</div></td>
      ${p.lv.map(e=>`<td class="name fx">${e?`<div class="dbName">${itemIcon(e.id,1,"il")}${infoLink("item",e.id,e.name)}</div><div class="ringFx">${ringFx(e)}</div>`:ringFx(e)}</td>`).join("")}</tr>`}).join("")
    ||'<tr><td colspan="4" class="muted">No pet matches.</td></tr>';
  $("ringCount").textContent=`${pets.length} of ${all.length} pets`}
const ringRedraw=()=>{save();renderRing()};
$("ringKind").addEventListener("click",e=>{const t=e.target.closest("[data-ringkind]");if(!t)return;ringOpts().kind=t.dataset.ringkind;ringRedraw()});
$("ringQ").addEventListener("input",e=>{ringOpts().q=e.target.value;ringRedraw()});
// ---- a pet's items' details (popItem): its two egg enchants (the client has no text for them), its own egg and its taming item each
// get the pet's whole story: how to tame it, its egg, and what each level gives in the Taming Ring ----
let RING_BASE=null;
// the pet's own egg ("Poring Egg", a Pet Egg in the client) by pet name
const ringBaseEgg=pet=>{if(!RING_BASE){RING_BASE={};
  Object.entries(typeof CLIENT_ITEMS!=="undefined"?CLIENT_ITEMS:{}).forEach(([i,v])=>{const m=v&&v[1]==="Pet Egg"&&/^(.*) Egg$/.exec(v[0]);if(m&&!RING_BASE[m[1]])RING_BASE[m[1]]=+i})}
  return RING_BASE[pet]};
// the pet an item belongs to: [pet, what the item is: 1 / 2 (its egg enchant), "egg", "tame"], or null
function ringPetOf(id){id=+id;for(const p of ringPets()){const lv=p.lv.findIndex(x=>x&&x.id===id);if(lv>=0)return [p,lv+1];
  if(ringBaseEgg(p.pet)===id)return [p,"egg"];const t=ringTame(p.pet);if(t&&t.item===id)return [p,"tame"]}return null}
function infoEgg(id){const f=ringPetOf(id);if(!f)return "";const [p,what]=f,t=ringTame(p.pet),base=ringBaseEgg(p.pet);
  const lvRow=(x,i)=>x?`<tr${x.id===+id?' class="on"':""}><td class="name"><div class="dbName">${ringItemLink(x.id)}</div></td><td class="name l">${i?"Loyal":"Cordial"}</td><td class="name l">${ringFx(x)}</td></tr>`:"";
  const head=typeof what==="number"?`<div><b>${ringFx(p.lv[what-1])}</b></div><div class="note">Sealed in the ${ringItemLink(RING_ID)} (Special Equipment, Accessory Right), it gives the ${esc(p.pet)}'s bonus at <b>${what===1?"Cordial":"Loyal"}</b> intimacy${what===2?", the highest":""}. One egg at a time.</div>`
    :what==="tame"?`<div>Use it on a ${ringMobLink(p.pet,t)} for a chance to tame it${base?`: you get a ${ringItemLink(base)}`:""}.</div>`
    :`<div>Holds a ${ringMobLink(p.pet,t)}.</div>`;
  return `<div class="infoList">${head}
    ${t&&what!=="tame"?`<div>Tamed with ${ringItemLink(t.item)} on a ${ringMobLink(p.pet,t)}.</div>`:""}
    ${base&&typeof what==="number"?`<div>The pet's egg: ${ringItemLink(base)}</div>`:""}
    <table class="matTable usedTable"><thead><tr><th>Taming Ring egg</th><th>Intimacy</th><th>Gives</th></tr></thead><tbody>${p.lv.map(lvRow).join("")}</tbody></table>
    <div class="note"><a href="#" data-gotab="ring">Every pet</a> is on the Taming Ring tab; wear an egg from the Character tab's Special equipment.</div></div>`}
