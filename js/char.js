// ---- the Character card: what it shows (renderChar: a function per panel, listed in CHAR_PANELS), its boxes filled from the character
// (syncChar) and what typing in them does. Buffs are in buffs.js, the skills in skills.js, Build from gear in build-ui.js. A number typed
// in a box saves and calls renderAll; syncChar runs too when a change can move other boxes (a job, an attack, a level from the log) ----
// card tick boxes: a card's numbers only show while it's ticked
const syncCardOpts=()=>ROOTQ(".cdItem").forEach(r=>{const b=r.querySelector('input[type="checkbox"][data-cd]'),o=r.querySelector(".cdOpts");if(b&&o)o.hidden=!b.checked});
// in build mode the Cards rows follow your gear: a box is ticked when the card is slotted, and locked; Hunter Fly's and Dracula's
// copies are the ones in your gear. Status window mode shows your own ticks
const syncCardRows=()=>{const c=C(),b=c.mode==="build",cd=CRD(),ks=killSpOn(),why="Build mode: on when this card is slotted in your gear";
  ROOTQ('input[type="checkbox"][data-cd]').forEach(i=>{i.checked=b?cdOn(i.dataset.cd):!!cd[i.dataset.cd];i.disabled=b;i.title=b?why:""});
  [["hfN",HUNTER_FLY],["dracN",DRACULA]].forEach(([k,id])=>ROOTQ(`[data-cd="${k}"]`).forEach(i=>{i.disabled=b;
    if(b)i.value=cardsInGear(c,[id]);else if(document.activeElement!==i)i.value=cd[k]??""}));
  ROOTQ("[data-cdkill]").forEach(i=>{i.checked=ks.includes(i.dataset.cdkill);i.disabled=b;i.title=b?why:""});
  syncCardOpts()};
// status-window mode: a two-handed weapon closes the shield tick box and the left hand
function handsUi(c){const both=BUILD.twoHanded(c.weapon);$("shield").checked=!!c.shield&&!both;$("shield").disabled=both;$("lw").disabled=both;
  $("shieldNote").textContent=both?`${c.weapon}: it takes both hands, so no shield${state.job==="Assassin"?" or left-hand weapon":""}`:`${state.job} shield penalty: ASPD −${BUILD.SHIELD_ASPD[state.job]??"?"}${state.job==="Assassin"?"; it replaces a left-hand weapon":""}. Ticking or unticking moves the ASPD above`}
// the attack list. A card's attack (Card: Magnum Break…) only while the card's in your gear in build mode, or when it's the one picked;
// rebuilt when that changes (force: always, from syncChar)
let PRESET_KEY="";
const fillPresets=(c,force)=>{const P=JOBS[state.job].p,show=(p,i)=>!p.card||c.mode!=="build"||i===c.preset||cardsInGear(c,[p.card])>0;
  const key=state.job+"|"+P.map((p,i)=>show(p,i)?1:0).join("");if(!force&&key===PRESET_KEY)return;PRESET_KEY=key;
  $("preset").innerHTML=P.map((p,i)=>show(p,i)?`<option value="${i}">${esc(p.name)}</option>`:"").join("")+'<option value="-1">Custom</option>';
  $("preset").value=String(c.preset??0)};
// the text and number boxes that hold a field of the character under the same name (c.baseLv in #baseLv)
const CHAR_TEXT=["atkTxt","matkTxt","hitTxt","fleeTxt","defTxt","intTxt","nameSel"];
const CHAR_NUMS=["baseLv","jobLv","aspd","maxHp","maxSp","fctSec","normalPct","myElPct","ignDef","ignMdef","mastery","rangePct","skillPct","crit","critDmg","fixedShare","vctPct","fctPct","acdPct",
  "dmgBonus","atkPct","matkPct","namePct","itemSp","itemPrice","itemHp","itemHpPrice","mobInterval","hitScale"];
// numbers whose box is empty at 0 (not typed: worked out, or none)
const CHAR_NUMS0=["wAtk","lwAtk","hpRegen6","curW","maxW","gymLv"];
// the tick boxes and boxes of a group kept as an object: data-<attr> names the field
const syncGroup=(attr,o)=>ROOTQ(`[data-${attr}]`).forEach(i=>{const k=i.dataset[attr];if(i.type==="checkbox")i.checked=!!o[k];else i.value=o[k]??""});
function syncFields(c){
  [...CHAR_TEXT,...CHAR_NUMS].forEach(k=>$(k).value=c[k]??"");CHAR_NUMS0.forEach(k=>$(k).value=num(c[k])>0?c[k]:"");
  STATS.forEach(k=>$("st_"+k).value=(c.st&&c.st[k])||"");
  $("weapon").value=c.weapon;$("wElem").value=c.wElem;$("dualRow").hidden=state.job!=="Assassin";$("lw").value=c.lw||"";$("lwElem").value=c.lwElem||"Neutral";handsUi(c);
  $("nameType").value=c.nameType||"phys";$("yggOn").checked=!!c.yggOn}
// Attack details: each box and the attack's field it holds
const ATK_FIELDS={aType:"type",aPct:"pct",aHits:"hits",aElem:"el",aCast:"cast",aDelay:"delay",aSp:"sp",aTargets:"targets",aZeny:"zeny"};
function syncAttack(c){const a=c.a;for(const id in ATK_FIELDS)$(id).value=id==="aZeny"?a.zeny||"":a[ATK_FIELDS[id]];
  $("cartW").value=c.cartW||"";$("cartWrap").hidden=!num(a.cart);
  $("convNote").textContent=c.converters&&a.el!=="W"?"(this attack has its own element, so these don't change it)":"";
  const ac=AC();$("acSpell").innerHTML=Object.keys(AC_SPELLS).map(n=>`<option>${esc(n)}</option>`).join("");$("acOn").checked=!!ac.on;$("acSpell").value=ac.spell;$("acLv").value=ac.lv;$("acPct").value=ac.pct}
function syncCards(){const cd=CRD();ROOTQ("[data-cd]").forEach(i=>{if(i.type!=="checkbox")i.value=cd[i.dataset.cd]??""});
  $("dpWrap").hidden=state.job!=="Sage";
  $("killSpBoxes").innerHTML=Object.entries(KILL_SP).map(([r,n])=>`<label class="bar"><input type="checkbox" data-cdkill="${esc(r)}"> <b>${esc(n)}</b> (${esc(r)})</label>`).join("");
  syncCardRows()}
// Energy Coat (Mage, Wizard, Sage) and the Sage options
function syncJobRows(){$("ecRow").hidden=!EC_JOBS.includes(state.job);syncGroup("ec",ECO());
  $("sagePanel").hidden=state.job!=="Sage";if(state.job!=="Sage")return;
  const g=G();syncGroup("sg",g);ROOTQ("[data-sgbolt]").forEach(i=>i.checked=!!g.bolts[i.dataset.sgbolt])}
// the server's rates, on the Session tab
function syncRates(){["bonus","dropBonus"].forEach(k=>{if(document.activeElement!==$(k))$(k).value=100+num(state[k])});$("deathRate").value=String(deathRate())}
// every box from the character: after a change of job, attack, mode or level, or a change made outside them
function syncChar(){const c=C();$("job").value=noChar()?"":state.job;renderEq();renderCons();fillPresets(c,true);renderSkills();
  syncFields(c);renderConvTiles(c);potInfo();syncAttack(c);syncRates();syncCards();syncJobRows();renderStatNote();
  if(typeof secNavSync==="function")secNavSync()}
// EXP gear lines at the max base level: base EXP no longer counts (gear EXP still raises job EXP until the max job level)
const eqMaxNote=()=>{const t=!atMaxLv()?"":num(C().jobLv)>=jobMax()?"Max level: no effect":"Max level: no effect on base EXP (still raises job EXP)";ROOTQ("[data-eqmax]").forEach(el=>el.textContent=t)};
// the picked monster: how many are on you, what that does to FLEE and DEF, and how much of the time it keeps you poisoned
function crowdInfo(){const c=C(),m=calcMob();if(document.activeElement!==$("crowd"))$("crowd").value=c.crowd??"";
  if(!m){$("crowdInfo").textContent="";return}const n=crowdN(m),pz=poisonUp(m);
  $("crowdInfo").textContent=`vs ${m.name}: ${m.agg||m.assist?`${m.agg?"aggressive":"assists its kind"}, possible rampage of ${fmtP(n)}`:"fights you alone"}${n>2?` (FLEE −${Math.round((1-crowdFlee(n))*100)}%, DEF −${Math.round((1-crowdDef(n))*100)}%)`:""}${m.poison?` · poisons you ${Math.round(pz*100)}% of the time: −${fmtN(poisonHpPerSec())} HP/s, no HP or SP regen then`:""}`}
// Your numbers starts with what you farm for: the time a kill takes, damage per second, EXP and zeny on the session's map or monster
// (the bottom dock on narrower screens shows only these). The attack's own numbers (time per attack or cast, SP) follow them; walking
// is in the kill time's line, and where it comes from in its tooltip
// how: a Show the working button (wkHow, js/working.js) beside the tile's name
function charOutTiles(){const m=calcMob(),tile=(k,v,sub,tip,how)=>`<div class="tile out"${tip?` title="${esc(tip)}"`:""}><div class="k">${k}${how||""}</div><div class="v mono">${v}</div><div class="s">${sub}</div></div>`;
  const dpsTile=(d,sub)=>d!=null&&isFinite(d)?tile("Damage / s",fmtN(Math.round(d)),sub):"";
  if(!charSet())return `<div class="tile out wide"><div class="k">No stats yet</div><div class="s">Fill in your stats below to see your kill time, EXP and zeny</div></div>`;
  if(!m)return "";// no monster picked: only the attack's own numbers
  // a whole map farmed (Farm here) and no one monster picked: the map's mix, the numbers Where to farm ranked it by
  {const ss=cur(),mp=sessMap(ss),r=!state.calcMobId&&sessMobs(ss).length>1&&mp?mapStats(mp,walkSec()):null;
    if(r&&isFinite(r.secT))return tile(`On ${esc(mapName(mp)||mapCode(mp))}`,`${r.secT.toFixed(1)}s`,`a kill: ${r.sec.toFixed(1)}s fighting + ${(r.secT-r.sec).toFixed(1)}s walking`,walkSrcTxt(),wkHow("mtime",mp,"the time a kill on the map"))+
      dpsTile(mapDps(mp,walkSec(),r.el2),"while fighting, averaged over the map's monsters, misses included")+
      tile("EXP / min",fmtN(r.epm),`${fmtN(r.epk)} EXP a kill`,"",wkHow("mexp",mp,"EXP a minute on the map"))+tile("Zeny / hr",fmtN(r.net),"net: loot after HP and SP items","",wkHow("mzeny",mp,"zeny an hour on the map"))}
  const r=mobRow(m,walkSec());if(!r||!isFinite(r.tot))return `<div class="tile out wide"><div class="k">vs ${esc(m.name)}</div><div class="v mono">can't hurt it</div><div class="s">Check your attack and its element</div></div>`;
  // damage per second while fighting it, with the element the EXP/min picks (none for Spell Fist, which has no single damage per use)
  const dps=withEl(r.el2,()=>dpsOf(m));
  return tile(`vs ${esc(m.name)}`,`${r.tot.toFixed(1)}s`,`a kill: ${r.sec.toFixed(1)}s fighting + ${(r.tot-r.sec).toFixed(1)}s walking`,walkSrcTxt(),wkHow("time",m.id,"the time a kill"))+
    dpsTile(dps,`vs its ${fmtN(m.hp)} HP, misses included`)+
    tile("EXP / min",m.expUnknown?"?":fmtN(r.epm)+(m.expUnsure?"*":""),m.expUnknown?"no EXP data for it yet":`${m.expUnsure?"* EXP unconfirmed · ":""}job ${fmtN(r.jpm)} / min`,"",m.expUnknown?"":wkHow("exp",m.id,"EXP a minute"))+
    tile("Zeny / hr",fmtN(r.zph),"loot after skill and SP items","",wkHow("zeny",m.id,"zeny an hour"))}
// weapon endows vs the monster you picked: the element-table rate of each one, and the one the EXP/min picks. Spell Fist's element is its
// bolts: no Weapon element panel
function renderConv(){$("convPanel").hidden=C().a.type==="spellfist";
  // the items in use, each with its icon and what players pay for it (bought from players), and how many an hour; skills (Enchant Poison,
  // the Sage's Endows) with their SP, and the Point an Endow uses up (from an NPC, so no price box). Not while you type in a price
  // a job with the skill gets a Lv box in that element's row, kept in step with the skill tree; its "converter" uses the item instead
  renderConvTiles();if(!$("convItems").contains(document.activeElement)){const els=C().converters?convFixed()?[convFixed()]:convEls():[];$("convItems").innerHTML=els.map(el=>{
    const ids=convIds(el),hr=convUsesHr(el),lv=convIsSk(el)&&convSkLv(el),r=lv&&convSkRow(el,lv),min=convMin(el),s=convSk(el);
    const box=s?`<label class="bar" title="${hasTree(C())?"the level in your skill tree":"until you set a skill tree"}">${esc(s.name.trim())} <select class="w-xl" data-convlv="${el}" aria-label="${esc(s.name.trim())} level">${
      (CONV_ITEMS[el]?`<option value="item"${lv?"":" selected"}>converter</option>`:"")+Array.from({length:s.max},(_,i)=>i+1).map(v=>`<option value="${v}"${v===lv?" selected":""}>Lv ${v}</option>`).join("")}</select></label>`:"";
    const sk=box+(lv?`<span class="muted">${r.sp} SP every ${r.sec%60?r.sec+" s":r.sec/60+" min"}</span>`:"");
    return `<span class="bar"><span class="el ${el}">${el}</span>${sk}${ids.map(id=>convNpc(el)?`<span class="bar"><a href="#" data-info="item:${id}" title="${esc(itemName(id))}">${itemIcon(id)}</a><span class="muted">${fmtN(convItemPrice(el,id))} z from NPCs</span></span>`:`<label class="bar priceIn"><a href="#" data-info="item:${id}" title="${esc(itemName(id))}">${itemIcon(id)}</a><input class="w-md" type="number" min="0" step="100" data-convprice="${id}" value="${state.prices[id]>0?state.prices[id]:""}" placeholder="price" aria-label="${esc(itemName(id))}: what players pay"> z</label>`).join("")}${ids.length?`<span class="muted">${lv?"":`${fmtN(min)} min, `}${fmtN(hr)} / hr${convPrice(el)>0?`: ${fmtN(hr*convPrice(el))} z/hr`:""}</span>`:""}</span>`}).join("")
    +(els.some(el=>!convNpc(el)&&convIds(el).length)?`<span class="muted">items from players</span>`:"")}
  const m=convOn()&&calcMob();$("convInfo").innerHTML=m?`vs ${esc(m.name)} (${m.el||"Neutral"} ${m.elv||1}): ${convAll().map(el=>elRateHtml(el,elemMult(m,el))).join(" · ")} → ${convFixed()?`using ${convFixed()}`:`best ${esc(mobRow(m,walkSec()).el2)}`}`:""}
// the line beside the attack: its kind, % and element, then what else sets its damage
function atkLine(c){const a=c.a,p=JOBS[state.job].p[c.preset],build=c.mode==="build",perHit=()=>`${Math.round(pctEff())}% per hit`;
  let t=a.type==="spellfist"?`· ${[sfOn()?`Spell Fist Lv ${G().sfLv}: ${Math.round(sfChance()*100)}% per attack, ${sfPct()}% MATK`:"",hsOnNow()?`Hindsight Lv ${hsLvN()}: ${Math.round(hsChance()*100)}% per attack, a Lv ${hsBoltLv()} bolt`:""].filter(Boolean).join(" · ")||"Spell Fist and Hindsight off"} with ${sfBolts().map(b=>({Fire:"Fire",Water:"Cold",Wind:"Lightning"})[b]).join(" / ")||"no"} bolts`:`· ${a.type==="magic"?"Magic":a.type==="auto"?"Basic attacks":"Physical"} ${a.pct}% × ${a.hits} ${atkEl()}${a.targets>1?` · ${a.targets} targets`:""}${p&&p.note?` · ${p.note}`:""}`;
  if(a.type==="spellfist")t+=" · each attack also lands its physical hit (ATK, weapon element)";
  // base-level skills: what the BaseLv/100 factor does at your level (Soul Destroyer, Axe Tornado and Triangle Shot miss the Lv100 check)
  if(a.blv){const lv=num(c.baseLv,99);t+=a.blvBug?` · Zero bug: this skill takes × base level / 100 below Lv100 too (× ${lv}/100 at Lv ${lv}): ${perHit()}`
    :` · base level only raises it above Lv100${lv>100?` (× ${lv}/100)`:", so no change at Lv "+lv}: ${perHit()}`}
  if(a.wgt){const w=weaponW(c);t+=build&&!w.name?" · no weapon in the Weapon row, so no weight bonus":` · ${w.name?w.name+": ":""}weapon weight +${w.w}%: ${perHit()}`}
  if(a.mvit)t+=` · + ${a.mvit} × the monster's VIT %`;
  if(a.wpct&&a.wpct[c.weapon])t+=` · ${c.weapon}: +${a.wpct[c.weapon]}%`;
  if(a.shw){const s=shieldWR(c);t+=build&&!s.name?" · no shield in the Shield row, so no shield bonus"
    :` · ${s.name?s.name+": ":""}shield weight ${s.w} + 4 × refine ${s.r} = +${shieldPct(c)}%: ${perHit()}`}
  if(dualOn()){const h=handPct();t+=a.type==="auto"?` · dual wield: right hand ${h.right}% + left ${c.lw} ${h.left}% (${leftEl()})`:" · dual wield: skills use the right hand only"}
  return t}
function renderAttack(){const c=C(),a=c.a;fillPresets(c);$("atkSummary").textContent=atkLine(c);
  // what the shield (shield skills) and the weapon's weight (Axe Boomerang) add: build mode shows the row's own in the boxes, read-only
  const b=c.mode==="build",s=shieldWR(c),w=weaponW(c),box=(id,name,v)=>{const el=$(id);el.disabled=b;if(document.activeElement!==el)el.value=b&&!name||!b&&!v?"":v};
  $("shieldWrap").hidden=!a.shw;box("shieldW",s.name,s.w);box("shieldRef",s.name,s.r);$("weaponWWrap").hidden=!a.wgt;box("weaponW",w.name,w.w);
  // against the monster picked: damage per hit and hit chance, each with its working
  const m=calcMob(),r=m&&charSet()&&mobRow(m,walkSec());$("atkHow").innerHTML=r?` · vs ${esc(m.name)}: ${fmtN(withEl(r.el2,()=>dmgPerHit(m)))} a hit ${wkHow("dmg",m.id,"damage per hit")} · ${Math.round(r.hitc)}% land ${wkHow("hit",m.id,"hit chance")}`:""}
function renderAutocast(){const c=C(),a=c.a;
  {const ac=AC(),s=acSpell(),basic=a.type==="auto"||a.type==="spellfist";$("acInfo").innerHTML=ac.on?(basic?`${s.pct}% × ${s.hits} ${s.el} MATK (Lv ${s.lv}), no SP`:'<span class="bad">only procs on basic attacks: pick a basic attack or Spell Fist</span>'):""}
  // the auto-cast cards in your gear (build mode), each with what it casts and its chance per swing that connects
  {const L=cardAcs(),H=hitAcs(),hm=calcMob();$("cardAcInfo").hidden=!L.length&&!H.length;$("cardAcInfo").innerHTML=(L.length?`<b>Auto-cast cards in your gear</b> (reported chances, on basic attacks that connect${a.type==="auto"||a.type==="spellfist"?"":'; <span class="bad">pick a basic attack or Spell Fist</span>'}): `+L.map(x=>{
    const what=x.spell?(s=>`${x.spell} Lv ${s.lv}, ${s.pct}% × ${s.hits} ${s.el} MATK`)(spellAt(x.spell,x.lv)):x.phys?`${x.phys} Lv ${x.lv}, ${x.skill}% ATK`:x.lex?"Lex Aeterna on the target: the next hit does double":
      `Impositio Manus Lv ${x.lv} on you: ATK +${5*x.lv}${(pbuffOf(c).impositio||{}).on?", nothing added (a Priest's is on)":
        a.type==="auto"||a.type==="spellfist"?`, up ${Math.round(withAtk(BASIC,impoAtk)/(5*x.lv)*100)}% of the time`:""}`;
    return `${esc(x.name)}${x.n>1?` ×${x.n}`:""}: ${what} · ${+(x.ch*100).toFixed(2)}%`}).join("; "):"")+
    // the ones that cast when you're hit, and what they do against the monster being worked out
    (H.length?`${L.length?"<br>":""}<b>When you're hit</b> (reported chances, on physical hits that land): `+H.map(x=>{
      const what=x.spell?(s=>`${x.spell} Lv ${s.lv} on the monsters, ${s.pct}% × ${s.hits} ${s.el} MATK`)(spellAt(x.spell,x.lv)):
        x.kyrie?`Kyrie Eleison Lv ${x.lv}${hm&&hitsOnYou(hm)>0?`, takes ${+(kyrieShare(hm)*100).toFixed(1)}% of ${esc(hm.name)}'s hits`:""}`:
        `Guard Lv ${x.lv}${!(c.bx&&c.bx.shield)?', <span class="bad">needs a shield</span>':hm&&hitsOnYou(hm)>0?`, blocks ${+(guardBlock(hm)*100).toFixed(1)}% of ${esc(hm.name)}'s hits`:""}`;
      return `${esc(x.name)}${x.n>1?` ×${x.n}`:""}: ${what} · ${+(x.ch*100).toFixed(2)}%`}).join("; "):"")}}
// cards that give items on kills (build mode), with each item's value: NPC price, else your market price, else "no price"
function renderCardDrops(){const L=cardDropCards();$("cardDropInfo").hidden=!L.length;$("cardDropInfo").innerHTML=L.length?`<b>Cards that give items on kills</b> (reported chances, added to zeny per kill; the drop bonus doesn't raise them): `+L.map(x=>
    `${esc(x.name)}${x.n>1?` ×${x.n}`:""}${x.race?` (${esc(x.race)})`:""}: `+x.items.map(([id,ch])=>{const v=num(NPCSELL[id])*ocMul()+marketGain(id),p=+Math.min(100,ch*x.n).toFixed(2);
      return `${esc(itemName(id))} ${p}%${!looted(id)?' <span class="muted">(not looted)</span>':v>0?` · ${fmtN(Math.round(v))}z`:' <span class="muted">(no price: set one in Market)</span>'}`}).join(", ")).join("; "):""}
// under the Cards rows: what your HP, SP and other cards do, and what each comes to a minute
function renderCardInfo(){const c=C(),a=c.a;syncCardRows();
  const cd=CRD(),m=calcMob();withMob(m,()=>{const hf=hfHpPerSec(),hs=m?healsPerSec(m):0,sh=m?healShare(m):0,parts=[];
    {const k=hfCards(),lbl=`Hunter Fly${k>1?` ×${k}`:""}${cardsInGear(c,[HUNTER_FLY])>0?" (from your gear)":""}`;
      const hp=[];if(k)hp.push(hf>0?`${lbl} heals ~${fmtN(hf*60)} HP/min`:`${lbl}: only physical attacks trigger it`);if(hpRecPct())hp.push(`HP recovery +${hpRecPct()}% from gear`);
      $("hpCardInfo").innerHTML=hp.join(" · ");
      $("hpInfo").textContent=`${fmtN(hpRegen6())} per 6s${ihrPer10()?` + ${ihrPer10()} per 10s (Increase HP Recovery)`:""}${gearPer10()?` + ${gearPer10()} per 10s (gear)`:""}${consHPPerSec()>0?` + ${fmtSig(consHPPerSec()*60)}/min from consumables`:""} = ${fmtN(hpRegenPerSec(null)*60)} HP/min${hf>0?`, + ${fmtN(hf*60)} from Hunter Fly`:""}`}
    if(cdOn("vitata"))parts.push((vitInGear(c)?"Vitata SP cost from your gear":`SP cost +${num(cd.spBonus)}%`)+(hs>0?` · vs ${esc(m.name)}: Heal ${(hs*60).toFixed(1)} casts/min${sh>=1?` <span class="bad">(can't keep up: more than all of your time)</span>`:` (${Math.round(sh*100)}% of your time not attacking)`}`:""));
    if(cdOn("creamy"))parts.push("Creamy: Where to farm (by zeny) teleports past monsters you skip");
    if(cdOn("phen")||cdOn("bbfly"))parts.push(c.mode==="build"?"Phen / Bloody Butterfly in your gear: casts aren't interrupted":`casts aren't interrupted · cast +${vctCards()}%`);
    // the Double Attack Stone (build mode): Lv 3 with any weapon, or your own Lv with a dagger if higher
    if(num(c.bx&&c.bx.daAny))parts.push(a.type==="spellfist"?`Double Attack Stone: ${Math.round(daStoneCh()*100)}% of Spell Fist hits hit twice${cdOn("daSF")&&num(cd.daPct)/100>daStoneCh()?" (Side Winder's chance is higher)":""}`:a.type!=="auto"?"Double Attack Stone: only basic attacks":`Double Attack Lv ${daSkill().lv}${daSkill().lv>num(c.bx.daAny)?" (your learned level, with any weapon)":" (Double Attack Stone)"}: ${Math.round(daSkill().ch*100)}% of basic attacks hit twice`);
    if(cdOn("daSF"))parts.push(a.type!=="auto"&&a.type!=="spellfist"?"Side Winder: only basic attacks":(a.type==="spellfist"?daStoneCh():daSkill().ch)>=num(cd.daPct)/100?"Side Winder: Double Attack's chance is higher, nothing added":`Side Winder: +${num(cd.daPct)}% hits`);
    $("cardInfo").innerHTML=parts.join(" · ");
    const sp=[],dr=dracSPPerSec(),dp=dpSPPerSec(),ks=killSPPerSec("card"),kst=num(c.bx&&c.bx.spKill);
    {const k=dracCards();if(k)sp.push(`Dracula${k>1?` ×${k}`:""}${cardsInGear(c,[DRACULA])>0?" (from your gear)":""} ~${fmtN(dr*60)} SP/min`)}
    if(cdOn("dpOn")&&state.job==="Sage")sp.push(dp>0?`Dark Priest ~${fmtN(dp*60)} SP/min`:"Dark Priest: only physical attacks");
    const kl=killSpOn();if(kl.length)sp.push(!m?"pick a monster to see the SP per kill":ks>0?`vs ${esc(m.name)}: +5 SP a kill ≈ ${fmtN(ks*60)} SP/min`:`no +5 SP per kill vs ${esc(m.name)}${isSF()?" (not with Spell Fist)":isRangedHit()?" (melee only)":kl.includes(m.race)?"":` (${esc(m.race||"?")})`}`);
    if(kst)sp.push(!m?"Recovery Stone: pick a monster to see its SP per kill":`Recovery Stone: +${kst} SP a kill ≈ ${fmtN(killSPPerSec("stone")*60)} SP/min`);
    if(spRecPct())sp.push(`SP recovery +${spRecPct()}% from gear`);
    $("spCardInfo").innerHTML=sp.join(" · ")})}
function renderEcInfo(){if(ecOn()){const m=calcMob(),d=m?withMob(m,()=>defense(m)):null;
    $("ecInfo").textContent=d?`vs ${m.name}: −${d.red}% damage at SP ${d.label}, ${fmtN(d.ecSP*60)} SP/min on hits taken`:"pick a monster to see the damage cut"}else $("ecInfo").textContent=""}
function renderSageInfo(){if(state.job!=="Sage")return;const c=C(),a=c.a;
  const g=G(),m=calcMob(),d=m?withMob(m,()=>defense(m)):null;
  $("sageInfo").innerHTML=`${g._note?esc(g._note)+" · ":""}Upkeep ${fmtN(sgUpkeep()*60)} SP/min · Hindsight ${fmtN(hsFullSP()*60)} SP/min${hsChance()>0?` (${Math.round(hsChance()*100)}% chance, Lv ${hsBoltLv()} bolt${dbChance()>0?`, +${Math.round(dbChance()*100)}% Double Bolt`:""})`:" (off)"}`+
      (d?` · vs ${esc(m.name)}: defence ${fmtN(d.extra*60)} SP/min, HP lost ${fmtN(d.hp*60)}/min`:" · pick a monster to see damage taken")+
      ` · SP items ${sgItemsOn()?`${(sgItemsPerSec()*60).toFixed(1)}/min ≈ ${fmtN(sgItemsPerSec()*3600*spItemPrice())} z/hr`:"off (Hindsight off)"}`
  const t=a.type;$("fsInfo").textContent=!G().fsOn?"":hasTree(c)&&!skLv(c,"foresight")?"not learned":t!=="magic"&&t!=="phys"||!(castSec(0)<castSec())?"only for attacks with a variable cast time"
    :fsUsed()?`saves ${(plainUseSec()-fsUseSec()).toFixed(2)} s per cast (${plainUseSec().toFixed(2)} → ${fsUseSec().toFixed(2)} s, its own cast included)`:`not worth it: ${fsUseSec().toFixed(2)} s per cast with it vs ${plainUseSec().toFixed(2)} s without`}
// Your numbers' farming tiles: charOutTiles, then the attack's own (time, ASPD, SP)
function renderCharTiles(){const c=C(),a=c.a,us=useSec(),need=spNeedPerSec()*60,reg=regenPerSec()*60,ips=itemsPerSec(),rf=restFactor();
  const atk=a.type==="magic"||a.type==="spellfist"?`MATK ${fmtN(matkOf())}`:`ATK ${fmtN(sumStat(c.atkTxt))}`;
  $("charTiles").innerHTML=charOutTiles()+`<div class="tile det"><div class="k">${a.type==="auto"||a.type==="spellfist"?"Time per attack":"Time per cast"}</div><div class="v mono">${us.toFixed(2)}s</div><div class="s">${a.type==="auto"||a.type==="spellfist"?`${atkPerSec().toFixed(2)} hits/s${critChance()>0?` · ${Math.round(critChance()*100)}% crits`:""}`:`cast ${castSec().toFixed(2)}s${castSec()<num(a.cast)?` (base ${num(a.cast)}s)`:""}${fsUsed()?`, ${castSec(0.5).toFixed(2)}s with Foresight (+ ${(fsCastSec()/FS_USES).toFixed(2)}s a cast for Foresight's own)`:""}${castEff()>castSec()+0.005?` <span class="warnc">≈ ${castEff().toFixed(2)}s with hits interrupting it</span>`:""} + delay ${delaySec().toFixed(2)}s${castEff()+delaySec()<1/atkPerSec()?" · held by your attack interval (ASPD), not cast + delay":""}${critChance()>0?` · ${Math.round(critChance()*100)}% crits`:""}`} · ${atk}</div></div>
   <div class="tile det aspdT"><div class="k">ASPD${wkHow("aspd")}</div><div class="v mono">${aspdEff()}</div><div class="s">${(w=>w.length?`with ${w.map(esc).join(", ")}`:"no ASPD potion or buffs")(aspdFrom(c))}</div></div>
   <div class="tile det ${need>reg&&!(spItemAmt()>0)?"":"now"}"><div class="k">SP use vs regen${wkHow("sp")}</div><div class="v mono">${fmtN(need)} / ${fmtN(reg)}</div><div class="s">per minute · regen ${spRegen8()} per 8s${isrPer10()?` + ${isrPer10()} per 10s (Increase SP Recovery)`:""}${consSPPerSec()>0?` + ${fmtSig(consSPPerSec()*60)}/min from consumables`:""}${a.type==="spellfist"?(ips>0?` · ${(ips*60).toFixed(1)} SP items/min`:hsChance()>0&&hsSustain()<1?` · <span class="bad">Hindsight fires ${Math.round(hsSustain()*100)}% as often</span>`:""):need>reg?(c.autoSp?` · items cover ${fmtN(need-reg)}/min`:` · <span class="bad">you rest ${Math.round((1-1/rf)*100)}% of the time</span>`):""}</div></div>`;
  if(typeof renderNumWin==="function")renderNumWin()}
// Max Weight worked out from STR, job and skills, in its empty box
function renderMaxW(){const w=maxWCalc(C());$("maxW").placeholder=w?String(w.total):"off"}
// the Character card's panels, in the order they're drawn. Each reads the character and fills its own elements only
const CHAR_PANELS=[renderMaxW,()=>{renderAspdBuffs();potInfo()},eqMaxNote,crowdInfo,renderConv,()=>renderStatNote(),renderAttack,renderAutocast,renderCardDrops,renderUseInfo,renderCardInfo,renderEcInfo,renderSageInfo,renderCharTiles];
function renderChar(){CHAR_PANELS.forEach(f=>f())}

// items skills use up (Session tab): casts per kill for this job's support skills and a price box for every item in play (c.supCasts,
// c.itemPrices, saved per job); the boxes are only rebuilt when the set of items changes, so typing in one keeps its focus
const qtyTxt=n=>n%1?n.toFixed(1):String(n);
function renderUseItems(){const c=C(),ui=useItems(),sup=supShown(),fb=Object.keys(FIELD_ITEM).filter(k=>skLv(c,k)>0);
  const ids=[...new Set([...ui.map(x=>x.id),...sup.flatMap(s=>s.items.map(([n])=>CONS_ID[n])),...fb.map(k=>CONS_ID[FIELD_ITEM[k]])])].filter(Boolean);
  const box=$("useItems"),key=ids.join()+"|"+sup.map(s=>s.key).join(),lab='class="bar"';
  if(box.dataset.key!==key){box.dataset.key=key;
    const row=(h,x,cls="")=>`<div class="bar full${cls}"><span>${h}</span>${x}</div>`;
    box.innerHTML=(sup.length?row("Support skills, casts per kill:",sup.map(s=>`<label ${lab} title="How many times you cast it per kill (e.g. 0.5 = every other kill); each cast uses ${esc(s.items.map(([n,q])=>`${n} ×${q}`).join(" + "))}. Its cast time isn't counted">${esc(s.name)} <input type="number" min="0" step="0.5" data-supk="${s.key}" class="w-xs" placeholder="0"></label>`).join("")):"")
      +(ids.length?row("Skill item prices:",ids.map(id=>`<label ${lab} title="Blank: the NPC price, ${fmtN(consNpc(id))} z (rAthena; check it in game). Type what you pay, e.g. a market price">${esc(consName(id))} <input type="number" min="0" step="1" data-iprice="${id}" class="w-md" placeholder="${consNpc(id)}"> z</label>`).join("")," priceIn"):"")}
  box.querySelectorAll("[data-supk]").forEach(i=>{if(document.activeElement!==i)i.value=supCasts(i.dataset.supk)||""});
  box.querySelectorAll("[data-iprice]").forEach(i=>{if(document.activeElement!==i){const v=(c.itemPrices||{})[i.dataset.iprice];i.value=v!=null&&v!==""?v:""}});
  box.hidden=!ids.length&&!sup.length}
// Session tab: Overcharge, those boxes, and with an SP item picked how many you drink and what they cost (its name and price are in the
// picker; no line for None)
function renderItemLines(){const oc=skRate("overcharge"),ips=itemsPerSec();$("mercNote").textContent=oc?`Overcharge: NPCs pay you +${oc}%`:"";renderUseItems();
  $("spItemRow").hidden=!(spItemAmt()>0);
  $("itemInfo").textContent=spItemAmt()>0?(ips>0?`≈ ${(ips*60).toFixed(1)} items/min · ${fmtN(ips*3600*spItemPrice())} z/hr`:"not needed: regen covers it"):""}
// the attack's line on the Character card: what one use takes, support casts and ground buffs, then per hour against the monster you picked
function renderUseInfo(){const a=C().a,ui=useItems(),parts=[],m=calcMob();
  if(ui.length||num(a.zeny))parts.push(`${[...ui.map(x=>`${esc(consName(x.id))} ×${qtyTxt(x.qty)}`),...(num(a.zeny)?[`${fmtN(num(a.zeny))} z`]:[])].join(" + ")} per ${a.type==="auto"?"attack":"cast"}${ui.length?` (${fmtN(useZeny())} z)`:""}${usesArrows()&&!ARROW_OF[atkEl()]?" (no arrow of that element: counted as plain Arrows)":""}`);
  supOf().filter(s=>supCasts(s.key)>0).forEach(s=>parts.push(`${esc(s.name)} ${qtyTxt(supCasts(s.key))}× per kill: ${s.items.map(([n,q])=>`${esc(n)} ×${qtyTxt(q*supCasts(s.key))}`).join(" + ")}`));
  fieldBuffs().forEach(f=>parts.push(`${esc(skOf(state.job)[f.k].name)}: a ${esc(consName(f.id))} every ${fmtN(60/f.perHr)} min`));
  if(parts.length){const h=m?useHour(m,walkSec()):null,mw=maxWt();
    parts.push(!m?"pick a monster to see the cost per hour":!h?`can't hurt ${esc(m.name)}`:`vs ${esc(m.name)}: ~${fmtN(h.z)} z/hr${h.items.length?` (${h.items.map(x=>`${fmtN(x.n)} ${esc(consName(x.id))}`).join(", ")})`:""}, taken off zeny/hr`
      +(h.w>0?` · uses ~${h.w<10?h.w.toFixed(1):fmtN(h.w)} weight/hr${mw>0?`; restock every ${fmtDur(mw/h.w).split("\n").pop()} (Max Weight ${fmtN(mw)})`:""}`:""))}
  $("useInfo").innerHTML=parts.join(" · ")}
// ---- equipment stats (status-window mode): the % lines from the game's Equipment Stats window, as rows {by, t, ch, v} ----
// [kind, label, has a Phys / Magic choice, flat (no %)]
const EQ_KINDS=[["race","Damage to race",true],["size","Damage to size",true],["ele","Damage to element",true],["kind","Damage to boss / normal",true],["group","Damage to monster group",true],
  ["all","Damage to all monsters",true],["myEle","Magic damage of an element (your spells)"],["critRace","CRIT when attacking race",false,true],["takenRace","Damage taken from race"],["takenSize","Damage taken from size"],["takenEle","Damage taken from element"],["takenKind","Damage taken from boss / normal"],
  ["ignRace","Ignore DEF / MDEF of race",true],["ignSize","Ignore DEF / MDEF of size",true],["ignEle","Ignore DEF / MDEF of element",true],["ignKind","Ignore DEF / MDEF of boss / normal",true],
  ["exp","EXP gained from monsters"],["expRace","EXP gained from race"],["spCost","Skill SP consumption"],["spRec","SP recovery (natural regen)"],["hpRec","HP recovery (natural regen)"]];
const EQ_TARGETS={race:()=>RACES,size:()=>[["S","Small"],["M","Medium"],["L","Large"]],ele:()=>AE,kind:()=>[["boss","Boss"],["normal","Normal"]],group:()=>[["Boulder Dwarf","Boulder Dwarves"]],
  ignRace:()=>RACES,ignSize:()=>EQ_TARGETS.size(),ignEle:()=>AE,ignKind:()=>EQ_TARGETS.kind(),myEle:()=>AE,critRace:()=>RACES,takenRace:()=>RACES,takenSize:()=>EQ_TARGETS.size(),takenEle:()=>AE,takenKind:()=>[["boss","Boss"],["normal","Normal"]],expRace:()=>RACES};
// "Fill from gear": the lines the gear saved in Build from gear gives (gear, cards, affixes, stones, Taming Ring, other special
// equipment; not consumables or buffs), one row per bonus. A bonus with different physical and magic values gets a row for each
const setSaved=b=>{const sp=b.special||{};return Object.keys(b.gear||{}).length>0||Object.values(b.stones||{}).some(Boolean)||!!sp.ring||!!sp.shield||(sp.own||[]).length>0||Object.values(sp.costume||{}).some(Boolean)};
const gearSaved=c=>setSaved(c.build||{});
function gearEqRows(c){const A=BUILD.compute({...buildOf(c),baseLv:c.baseLv,jobLv:c.jobLv,skills:learned(c),today:todayUtc(),extra:[]},state.job,aspdBase).acc,rows=[];
  const add=(by,t,v,ch="both")=>{v=Math.round(v*100)/100;if(v)rows.push({by,t,ch,v})};
  const both=(by,t,p,m)=>{if(p===m)add(by,t,p);else{add(by,t,p,"phys");add(by,t,m,"magic")}};
  ["race","size","ele","kind","group"].forEach(by=>new Set([...Object.keys(A.phys[by]),...Object.keys(A.magic[by])]).forEach(t=>both(by,t,A.phys[by][t]||0,A.magic[by][t]||0)));
  both("all","",A.phys.all,A.magic.all);
  Object.entries(IGN_BY).forEach(([by,k])=>new Set([...Object.keys(A.ign.def[k]),...Object.keys(A.ign.mdef[k])]).forEach(t=>both(by,t,A.ign.def[k][t]||0,A.ign.mdef[k][t]||0)));
  Object.entries(A.myEle).forEach(([t,v])=>add("myEle",t,v));Object.entries(A.critRace).forEach(([t,v])=>add("critRace",t,v));
  [["race","takenRace"],["size","takenSize"],["ele","takenEle"],["kind","takenKind"]].forEach(([k,by])=>Object.entries(A.taken[k]||{}).forEach(([t,v])=>add(by,t,v)));
  add("exp","",A.exp.all);Object.entries(A.exp.race).forEach(([t,v])=>add("expRace",t,v));
  add("spCost","",A.spCost);add("spRec","",A.spRec);add("hpRec","",A.hpRec);return rows}
function renderEq(){const c=C();$("eqPanel").hidden=c.mode==="build";const fill=$("eqFill");fill.disabled=!gearSaved(c);
  fill.title=fill.disabled?"Set up your gear in Build from gear first":"Replace these lines with the ones your gear in Build from gear gives";
  $("eqList").innerHTML=eqOf(c).map((r,i)=>{const k=EQ_KINDS.find(x=>x[0]===r.by)||EQ_KINDS[0],T=EQ_TARGETS[r.by];
    const opt=(v,l)=>`<option value="${esc(v)}" ${String(v)===String(r.t)?"selected":""}>${esc(l)}</option>`;
    return `<div class="eqrow" data-i="${i}"><select data-f="by">${EQ_KINDS.map(([v,l])=>`<option value="${v}" ${v===r.by?"selected":""}>${l}</option>`).join("")}</select>
      ${T?`<select data-f="t">${T().map(x=>Array.isArray(x)?opt(x[0],x[1]):opt(x,x)).join("")}</select>`:""}
      ${k[2]?`<select data-f="ch">${[["both","Phys + Magic"],["phys","Physical"],["magic","Magic"]].map(([v,l])=>`<option value="${v}" ${v===(r.ch||"both")?"selected":""}>${l}</option>`).join("")}</select>`:""}
      <input data-f="v" type="number" step="1" value="${esc(r.v??"")}" placeholder="${k[3]?"+":"%"}" aria-label="${k[3]?"Value":"Percent"}">${k[3]?"":" %"}
      <button type="button" class="small danger" data-del aria-label="Remove line">✕</button>${r.by==="exp"||r.by==="expRace"?'<span class="note warnc" data-eqmax></span>':""}</div>`}).join("")||'<div class="note">No lines yet.</div>'}
$("eqAdd").addEventListener("click",()=>{eqOf(C()).push({by:"race",t:RACES[0],ch:"both",v:""});save();renderEq();renderAll()});
$("eqFill").addEventListener("click",()=>{const c=C();if(!gearSaved(c))return;const rows=gearEqRows(c),had=eqOf(c).length;
  if(had&&!confirm(`Replace your ${had} Equipment stats line${had>1?"s":""} with the ${rows.length} your gear in Build from gear gives?`))return;
  c.eq=rows;save();renderEq();renderAll();
  $("eqFillNote").textContent=rows.length?`Filled ${rows.length} line${rows.length>1?"s":""} from your gear (procs and "Not counted" lines left out).`:"Your gear in Build from gear has no lines for this list."});
$("eqList").addEventListener("click",e=>{if(e.target.closest("[data-del]")==null)return;const i=+e.target.closest(".eqrow").dataset.i;eqOf(C()).splice(i,1);save();renderEq();renderAll()});
$("eqList").addEventListener("change",e=>{const f=e.target.dataset.f;if(!f||f==="v")return;const r=eqOf(C())[+e.target.closest(".eqrow").dataset.i];r[f]=e.target.value;
  if(f==="by"){const T=EQ_TARGETS[r.by];const first=T&&T()[0];r.t=first==null?"":Array.isArray(first)?first[0]:first}save();renderEq();renderAll()});
$("eqList").addEventListener("input",e=>{if(e.target.dataset.f!=="v")return;eqOf(C())[+e.target.closest(".eqrow").dataset.i].v=e.target.value===""?"":num(e.target.value);save();renderAll()});
$("job").innerHTML='<option value="" disabled hidden>Pick your job</option>'+Object.keys(JOBS).map(j=>`<option>${j}</option>`).join("");
$("weapon").innerHTML=Object.keys(WEAPONS).map(w=>`<option>${w}</option>`).join("");
$("wElem").innerHTML=AE.map(e=>`<option>${e}</option>`).join("");$("lwElem").innerHTML=$("wElem").innerHTML;
$("lw").innerHTML='<option value="">None</option>'+BUILD.DUAL_W.map(w=>`<option>${w}</option>`).join("");
$("aElem").innerHTML='<option value="W">Weapon / arrow</option>'+AE.map(e=>`<option>${e}</option>`).join("");
$("job").addEventListener("change",e=>{state.job=e.target.value;delete state.noJob;C();save();syncChar();renderAll()});
$("preset").addEventListener("change",e=>{const c=C();const i=+e.target.value;c.preset=i;if(i>=0){c.a=levelPreset(JOBS[state.job].p[i],c).a}save();syncChar();renderAll()});
// status-window mode: a change of weapon, left hand or shield moves the typed ASPD by what the base moves
const aspdMove=(c,next)=>{const a0=aspdStart(c),a1=aspdStart(next);if(a0!=null&&a1!=null){c.aspd=Math.min(BUILD.aspdCap(c.baseLv),Math.round((num(c.aspd,150)+a1-a0)*10)/10);$("aspd").value=c.aspd}};
const bumpFirst=(txt,d)=>{if(!d)return txt;const p=String(txt??"0").split("+");p[0]=String(Math.round((parseFloat(p[0])||0)+d));return p.join("+")};
// a stat change moves the status part of ATK/MATK/HIT/FLEE/DEF by the same amount the formula moves, so gear bonuses you typed stay
function shiftByStats(c,before){const a=derived(c);const ok=k=>STATS.every(x=>statVal(c,x)!=null);if(!ok())return;
  c.atkTxt=bumpFirst(c.atkTxt,a.atk-before.atk);c.matkTxt=bumpFirst(c.matkTxt,a.matk-before.matk);c.hitTxt=bumpFirst(c.hitTxt,a.hit-before.hit);c.fleeTxt=bumpFirst(c.fleeTxt,a.flee-before.flee);c.defTxt=bumpFirst(c.defTxt,a.def-before.def);
  const r1=x=>Math.round(x*10)/10;if(num(c.crit)||a.crit!==before.crit)c.crit=r1(Math.max(0,num(c.crit)+a.crit-before.crit));c.aspd=r1(Math.min(BUILD.aspdCap(c.baseLv),num(c.aspd,150)+a.aspdTerm-before.aspdTerm));
  if(a.vit!==before.vit&&num(c.maxHp)>0)c.maxHp=Math.round(num(c.maxHp)*(100+a.vit)/(100+before.vit));if(a.int!==before.int&&num(c.maxSp)>0)c.maxSp=Math.round(num(c.maxSp)*(100+a.int)/(100+before.int))}
const renderStatNote=()=>{const c=C();const miss=STATS.filter(k=>statVal(c,k)==null);
  if(miss.length){$("statNote").textContent=`Type all six stats (base+bonus, e.g. 60+8) so changing a stat updates the rest. Missing: ${miss.map(x=>x.toUpperCase()).join(", ")}.`;return}
  const d=derived(c);const ab=aspdStart(c);$("statNote").textContent=`From your stats: status ATK ${d.atk} · status MATK ${d.matk} · HIT ${d.hit} · FLEE ${d.flee} · soft DEF ${d.def} · CRIT ${d.crit.toFixed(1)}${ab!=null?` · ASPD ${(ab+d.aspdTerm).toFixed(1)} before potions/skills`:""}.`};
STATS.forEach(k=>$("st_"+k).addEventListener("change",e=>{const c=C();if(!c.st)c.st={};const wasSet=STATS.every(x=>statVal(c,x)!=null);const before=derived(c);c.st[k]=e.target.value;if(wasSet)shiftByStats(c,before);save();syncChar();renderAll()}));
// the text and number boxes (CHAR_TEXT, CHAR_NUMS, CHAR_NUMS0)
[...CHAR_TEXT,...CHAR_NUMS,...CHAR_NUMS0].forEach(k=>
  $(k).addEventListener("input",e=>{const v=e.target.value;const c0=C();const before=(k==="baseLv"||k==="intTxt")?derived(c0):null;C()[k]=!CHAR_TEXT.includes(k)?(v===""?(k==="hitScale"?0.3:0):num(v)):v;if(k==="mobInterval"&&!(C()[k]>0))C()[k]=1.5;if(before){shiftByStats(c0,before);["atkTxt","matkTxt","hitTxt","fleeTxt","defTxt"].forEach(x=>{if(document.activeElement!==$(x))$(x).value=c0[x]})}save();renderAll()}));
["weapon","wElem","nameType","lw","lwElem"].forEach(k=>$(k).addEventListener("change",e=>{const c=C();
  if(k==="weapon"||k==="lw"){const next={...c,[k]:e.target.value};if(k==="lw"&&BUILD.dualOk(state.job,next.weapon,next.lw))next.shield=false;
    // a two-handed weapon takes both hands: the shield and the left-hand weapon come off
    if(k==="weapon"&&BUILD.twoHanded(next.weapon)){next.shield=false;next.lw=""}
    aspdMove(c,next);c.shield=next.shield;c.lw=next.lw;$("lw").value=c.lw||""}
  c[k]=e.target.value;if(k==="weapon"||k==="lw")handsUi(c);save();renderAll();if(k==="weapon")renderSkills()}));
$("shield").addEventListener("change",e=>{const c=C(),next={...c,shield:e.target.checked};if(next.shield)next.lw="";aspdMove(c,next);
  c.shield=next.shield;c.lw=next.lw;$("lw").value=c.lw||"";save();renderAll()});
// the potion's Tool Dealer price and 30 minutes each give its zeny per hour
const potInfo=()=>{const c=C(),z=potPrice(c),el=$("potInfo");if(!el)return;el.textContent=!z||!c.potOn?"":(c.mode!=="build"&&statVal(c,"agi")==null?"type your AGI above to count it (value × AGI/200)":`ASPD ${aspdEff()} · ~${fmtN(potOnlyHr())} z/hr`)};
$("yggOn").addEventListener("change",e=>{C().yggOn=e.target.checked;save();renderAll()});
ROOTQ("#sagePanel").forEach(p=>p.addEventListener("input",e=>{const i=e.target;const g=G();
  if(i.dataset.sgbolt){g.bolts[i.dataset.sgbolt]=i.checked}else if(i.dataset.sg){const k=i.dataset.sg;g[k]=i.type==="checkbox"?i.checked:num(i.value)}else return;
  refreshPreset(C());save();syncChar();renderAll()}));
// cards any job can slot (Vitata, Side Winder…) and the cards that give HP or SP back
["cardRow","hpCardRow","spCardRow"].forEach(id=>$(id).addEventListener("input",e=>{const i=e.target,cd=CRD();
  if(i.dataset.cdkill){const r=i.dataset.cdkill;cd.killSp=cd.killSp.filter(x=>x!==r);if(i.checked)cd.killSp.push(r)}
  else if(i.dataset.cd){const k=i.dataset.cd;cd[k]=i.type==="checkbox"?i.checked:num(i.value);if(i.type==="checkbox")syncCardOpts()}else return;save();renderAll()}));
// Energy Coat: Mage, Wizard, Sage
$("ecRow").addEventListener("input",e=>{const i=e.target,k=i.dataset.ec;if(!k)return;ECO()[k]=i.type==="checkbox"?i.checked:num(i.value);save();renderAll()});
// auto-cast spell (card / weapon / scroll), any job
$("acOn").addEventListener("change",e=>{AC().on=e.target.checked;save();renderAll()});
$("acSpell").addEventListener("change",e=>{AC().spell=e.target.value;save();renderAll()});
["acLv","acPct"].forEach(id=>$(id).addEventListener("input",e=>{AC()[id==="acLv"?"lv":"pct"]=num(e.target.value);save();renderAll()}));
// attack detail fields: editing makes the attack "Custom"
$("cartW").addEventListener("input",e=>{C().cartW=Math.min(8000,Math.max(0,num(e.target.value)));save();renderAll()});
$("weaponW").addEventListener("input",e=>{C().weaponW=Math.max(0,num(e.target.value));save();renderAll()});
$("shieldW").addEventListener("input",e=>{C().shieldW=Math.max(0,num(e.target.value));save();renderAll()});
$("shieldRef").addEventListener("input",e=>{C().shieldRef=Math.min(20,Math.max(0,num(e.target.value)));save();renderAll()});
Object.entries(ATK_FIELDS).forEach(([id,k])=>{const h=e=>{const c=C();const v=e.target.value;if(k==="cast"){delete c.a.fct;delete c.a.vct}if(k==="delay"){delete c.a.cd;delete c.a.gcd}c.a[k]=(k==="type"||k==="el")?v:Math.max(k==="hits"||k==="targets"?(k==="targets"?1:0.01):0,num(v));
  if(c.preset>=0){c.a.name=(JOBS[state.job].p[c.preset]||{}).name+" (edited)";c.preset=-1;$("preset").value="-1"}save();renderAll()};
  $(id).addEventListener(id==="aType"||id==="aElem"?"change":"input",h)});
