// ---- Show the working (js/working.js shows it): while WK is set, the maths writes down each step it takes, so the working always ends on
// the number the page shows. A step: t, the number it belongs to (dmg, hit, uses, time, exp, zeny, hp, sp, aspd, and map for a map's mix);
// l, the step in plain words ("× size: …", "= …" for a result); v, its value; u, how to show it ("%", "×", "s", "" plain); n, a note.
// wkRun(t, fn) keeps only t's steps; wkM runs a nested call whose steps would come twice with the steps off. WK is null otherwise, and
// every step is written as WK&&wk(…), so the maths pays nothing for it
let WK=null;
const wk=(t,l,v,u,n)=>{if(WK&&!WK.mute&&WK.t===t)WK.steps.push({l,v,u:u||"",n:n||""});return v};
const wkM=(f,...a)=>{if(!WK)return f(...a);WK.mute++;try{return f(...a)}finally{WK.mute--}};
const wkRun=(t,fn)=>{const k=WK;WK={t,steps:[],mute:0};try{const v=fn();return {v,steps:WK.steps}}finally{WK=k}};
// numbers in a step's words
const wkN=(v,d=2)=>v==null||Number.isNaN(v)?"–":!isFinite(v)?"∞":(+v).toLocaleString("en-GB",{maximumFractionDigits:Math.abs(v)>=100?Math.min(d,1):d});
// ---- attack model ----
let EL_OVR=null;
// a party Sage's Endow from Buffs from others ({el, lv, name}, the first ticked), and your weapon's element with it: the one you typed, else
// the Endow's. Spell Fist and Hindsight hit with the bolt's element, so neither changes them
// a party Sage's Volcano / Deluge / Whirlwind that counts (ticked, not your own switched on under Your skills): {el, pct}
const pGround=(c=C())=>{const b=typeof PBUFF!=="undefined"&&PBUFF.find(x=>x.gel&&pbOn(x,c));return b?{el:b.gel,pct:PB_GROUND_PCT[pbLv(b,pbuffOf(c)[b.k])]}:null};
const pEndow=(c=C())=>{const b=typeof PBUFF!=="undefined"&&PBUFF.find(x=>x.el&&pbTicked(x.k,c));return b?{el:b.el,lv:pbLv(b,pbuffOf(c)[b.k]),name:b.name}:null};
const wElNow=()=>(pEndow()||{}).el||C().wElem;
const atkEl=()=>{const a=C().a;if(a.type==="spellfist")return EL_OVR||sfBolts()[0]||"Fire";return a.el==="W"?(EL_OVR||wElNow()):a.el};
// weapon endows: elemental converters (Fire/Water/Earth/Wind), Cursed Water (Shadow), the Lv.5 Aspersio Scroll (Holy), an Assassin's
// Enchant Poison and a Sage's Endows change the weapon element for basic attacks and weapon-element skills. One is on at a time:
// c.convEl picks it. With "" the maths tries each (and your weapon's own element) and takes the best per monster / map: the page no
// longer offers that (the Best per monster / map tile is gone, and a save with it loads with Element off, state.js), the tests still use it
// items (bought from players, at what players pay for them: state.prices, as on the Market tab): what one use takes and how many minutes
// it lasts (the client's text). Converters and Cursed Water last 20 minutes, so 3 an hour; the Aspersio Scroll casts Aspersio Lv 5 (180 s)
// and uses up a Holy Water too, so 20 of each an hour. None on your weapon's own element
const CONV_ITEMS={Fire:{ids:[12114],min:20},Water:{ids:[12115],min:20},Earth:{ids:[12116],min:20},Wind:{ids:[12117],min:20},
  Shadow:{ids:[12020],min:20},Holy:{ids:[12217,523],min:3}};
// skills: Enchant Poison (Assassin), 20 SP for 15 + 15 × Lv s; the Sage's Endows (Endow Blaze Fire, Tsunami Water, Tornado Wind, Quake
// Earth), 40 SP and a Point (Scarlet, Indigo, Yellow Wish, Lime Green, bought from the Point Merchant NPC) for 5 + 5 × Lv minutes. SP and how long it lasts come from the
// skill's own level (its "Duration: 30 min" text). A job that has the skill casts it instead of buying that element's converter;
// the level is the skill tree's once you set one (the Element section's Lv box raises or lowers it there, so both stay in step);
// until then the card's own Lv box (c.convLv {el: Lv}), the top level by default. Lv 0 (not learned in the tree): that element's converter
const CONV_SKILL={Poison:{sl:"enchant-poison"},Fire:{sl:"endow-blaze",ids:[6360]},Water:{sl:"endow-tsunami",ids:[6361]},
  Wind:{sl:"endow-tornado",ids:[6362]},Earth:{sl:"endow-quake",ids:[6363]}};
const convSk=el=>CONV_SKILL[el]&&skOf(state.job)[CONV_SKILL[el].sl];
const convSkLv=el=>{const s=convSk(el),c=C();if(!s)return 0;if(hasTree(c))return Math.min(s.max,skLv(c,s.slug));
  const v=(c.convLv||{})[el];return v==null||v===""?s.max:Math.max(0,Math.min(s.max,Math.round(num(v))))};
// the Lv box sets the level. With a skill tree it raises the skill (and what it needs) or lowers it, which the tree refuses while a
// learned skill still needs it (returns why); without one it is the box's own level. Picking a level casts the skill again
function setConvLv(el,lv){const s=convSk(el),c=C();if(!s)return null;lv=Math.max(1,Math.min(s.max,Math.round(num(lv))));setConvItem(el,false);
  if(!hasTree(c)){c.convLv={...(c.convLv||{}),[el]:lv};return null}
  if(lv>skLv(c,s.slug)){raiseSkill(c,s.slug,lv);return null}return lowerSkill(c,s.slug,lv)}
// having the skill doesn't take the converter away: c.convItem {el: true} uses that element's converter instead (its box's "converter",
// or the converter's Element tile), leaving the skill's level as it is
const convItemOn=el=>!!CONV_ITEMS[el]&&!!(C().convItem||{})[el];
function setConvItem(el,on){const c=C(),o={...(c.convItem||{})};if(on&&CONV_ITEMS[el]&&convSk(el))o[el]=true;else delete o[el];c.convItem=o}
// the skill's SP and seconds per cast at a level
const convSkRow=(el,lv)=>{const r=convSk(el).lv[lv-1]||[],m=String(r[7]||"").match(/Duration:\s*(\d+)\s*(sec|min)/i);
  return {sp:num(r[0]),sec:m?+m[1]*(/min/i.test(m[2])?60:1):0}};
const CONV_ALL=[...new Set([...Object.keys(CONV_ITEMS),...Object.keys(CONV_SKILL)])];
// the skill casts it: learned, and not switched to the converter
const convIsSk=el=>convSkLv(el)>0&&!convItemOn(el);
const convEls=()=>CONV_ALL.filter(el=>convSkLv(el)>0||CONV_ITEMS[el]);
// what one use takes (the skill's catalyst, or the item) and how many minutes it lasts
const convIds=el=>convIsSk(el)?CONV_SKILL[el].ids||[]:(CONV_ITEMS[el]||{ids:[]}).ids;
const convMin=el=>convIsSk(el)?convSkRow(el,convSkLv(el)).sec/60:(CONV_ITEMS[el]||{}).min||0;
// the items you buy from players (the skills' Points come from an NPC)
const CONV_IDS=[...new Set(Object.values(CONV_ITEMS).flatMap(x=>x.ids))];
const convOn=()=>!!C().converters&&C().a.el==="W";
const convFixed=()=>convEls().includes(C().convEl)?C().convEl:"";
const convAll=()=>[...new Set([wElNow(),...convEls()])];
const convName=el=>convIsSk(el)?convSk(el).name.trim():el==="Shadow"?"Cursed Water":el==="Holy"?"Aspersio Scroll":`${el} converter`;
const convWith=el=>el===wElNow()?`${el} (${pEndow()?pEndow().name:"your weapon"})`:/converter/.test(convName(el))?convName(el):`${el} (${convName(el)})`;
const convLabel=by=>convFixed()?convName(convFixed()):`best weapon element ${by}`;
const convUsesHr=el=>convIds(el).length&&convMin(el)>0?60/convMin(el):0;
// an item from players at what you typed; a skill's Point at the NPC's price (data/shops.js), less Discount when the account buys with it
const convNpc=el=>convIsSk(el);
const convItemPrice=(el,id)=>convNpc(el)?(shopPrice(id)||0)*discMul():state.prices[id]>0?state.prices[id]:0;
const convPrice=el=>convIds(el).reduce((t,id)=>t+convItemPrice(el,id),0);
// the Element tiles (Buffs): each element's skill (learned) and converter, one ticked at a time
function renderConvTiles(c=C()){const now=c.converters&&convFixed()?convFixed()+(convSkLv(convFixed())>0&&convItemOn(convFixed())?":item":""):"";
  const item=el=>{const id=(CONV_ITEMS[el]||{ids:[]}).ids[0];return [el+(convSkLv(el)>0?":item":""),el,/converter/.test(convName(el))||convSkLv(el)>0?`${el} converter`:convName(el),id?itemIcon(id):""]};
  const rows=[...convEls().flatMap(el=>convSkLv(el)>0?[[el,el,convSk(el).name.trim(),iconHtml("skill",convSk(el).slug)],...(CONV_ITEMS[el]?[item(el)]:[])]:[item(el)])];
  $("convTiles").innerHTML=rows.map(([v,el,name,ico])=>`<div class="eqrow" data-conv="${v}"><label class="bar pbName"><input type="checkbox" data-f="on" ${v===now?"checked":""}>${ico}${esc(name)}</label>
    <span class="note">Weapon element <span class="el ${el}">${el}</span></span></div>`).join("")}
const convElNow=()=>convOn()?EL_OVR||convFixed():"";
const convCostHr=()=>{const el=convElNow();return el&&el!==wElNow()?convUsesHr(el)*convPrice(el):0};
// a skill's SP: recast as it runs out (none when your weapon has that element already)
const convSpPerSec=()=>{const el=convElNow(),lv=el&&el!==wElNow()&&convIsSk(el)?convSkLv(el):0;if(!lv)return 0;const r=convSkRow(el,lv);return r.sec?r.sp*spCostMul()/r.sec:0};
const elOptions=()=>C().a.type==="spellfist"?(sfBolts().length?sfBolts():[null]):convOn()?(convFixed()?[convFixed()]:convAll()):[null];
const withEl=(el,fn)=>{const k=EL_OVR;EL_OVR=el;try{return fn()}finally{EL_OVR=k}};
const elTag=el=>el&&(convOn()||C().a.type==="spellfist")?` <span class="el ${el}">${el}</span>`:"";
// element-table rate of an attack element against a monster (Reference tab): green above 100%, amber below, red when it can't hurt
const elRateCls=v=>v<=0?"bad":v>100?"good":v<100?"warnc":"";
const elRateTxt=v=>v<=0?"0% ✕":v+"%";
const elRateHtml=(el,v)=>`<span class="el ${el}">${el}</span> <span class="${elRateCls(v)}">${elRateTxt(v)}</span>`;
// ASPD potion adds a flat bonus to your status window ASPD (Zero cap 190, 193 from base Lv 100: BUILD.aspdCap); its cost counts against zeny/hr
// damage maths read cf(k): the typed (or built) stat plus consumables, see applyConsumables
let EFF=null;const cf=k=>EFF&&EFF[k]!==undefined?EFF[k]:C()[k];
// the potion and buffs reach ASPD through their bonus lines (build-ui.js aspdBuffLines), so cf("aspd") already has them
const aspdEff=()=>{const v=Math.min(BUILD.aspdCap(C().baseLv),Math.max(100,num(cf("aspd"),170)));if(WK)aspdWk(v);return v};
// the working of ASPD: Build from gear writes its steps (BUILD_LAST.aspdWk, build.js), buffs on a typed status window theirs (EFF.aspdWk)
function aspdWk(v){const c=C(),s=t=>wk("aspd",...t),B=c.mode==="build"&&BUILD_LAST&&BUILD_LAST.aspdWk,E=EFF&&EFF.aspdWk;
  if(B){s([`Base ASPD: ${state.job} with ${c.weapon==="Bare hands"?"bare hands":"a "+String(c.weapon).toLowerCase()}`,B.ab]);
    if(B.shield)s(["− shield",B.shield]);if(B.dual)s([`− left-hand ${String(c.lw).toLowerCase()}`,B.dual]);
    s(["+ AGI and DEX: √(AGI² / 2 + DEX² / "+(RANGED.includes(c.weapon)?7:5)+") / 4",B.term,"",`AGI ${B.agi}, DEX ${B.dex}`]);
    if(B.mod)s([`+ potion and skill ASPD ${wkN(B.mod)} × AGI ${B.agi} / 200`,B.mod*B.agi/200]);
    s(["= round down",B.a1]);
    if(B.pct)s([`+ (195 − ${B.a1}) × ASPD ${wkN(B.pct)}%`,(195-B.a1)*B.pct/100]);
    if(B.flat)s(["+ flat ASPD from gear and buffs",B.flat]);
    s([`= round down, at most ${BUILD.aspdCap(c.baseLv)}`,B.aspd])}
  else if(E){s(["ASPD you typed (status window)",E.typed]);if(E.term)s(["+ AGI and DEX from buffs",E.term]);
    if(E.mod)s([`+ potion and skill ASPD ${wkN(E.mod)} × AGI ${E.agi} / 200`,E.mod*E.agi/200]);
    if(E.pct)s([`+ (195 − ${wkN(E.a1)}) × ASPD ${wkN(E.pct)}%`,(195-E.a1)*E.pct/100]);if(E.flat)s(["+ flat ASPD from buffs",E.flat]);
    s([`= round down, at most ${BUILD.aspdCap(c.baseLv)}`,E.aspd])}
  else s([cf("aspd")==null||cf("aspd")===""?"No ASPD typed: 170 is used":"ASPD you typed (status window)",num(cf("aspd"),170)]);
  s([`= ASPD (kept within 100–${BUILD.aspdCap(c.baseLv)})`,v,"",`${wkN(1000/((200-v)*20))} attacks a second: 1000 / ((200 − ASPD) × 20)`])}
// Merchant line: Overcharge raises what NPCs pay you, Discount cuts what NPCs charge you; Lv 1–10 give 7, 9, … 23, 24% in Zero,
// read from the learned level's description in data/skills.js ("Markup rate: 24%", "Discount rate: 24%")
const skRate=slug=>{const lv=skLv(C(),slug);if(!lv)return 0;for(const t of SKILLS[state.job]||[])for(const s of t.skills)if(s.slug===slug){const r=String((s.lv[lv-1]||[])[7]||"").match(/(\d+)%/);return r?+r[1]:0}return 0};
const ocMul=()=>1+skRate("overcharge")/100;
// Discount only helps with what you buy from an NPC: untick "from NPCs" when you buy SP items and potions from players
// Discount on what you buy from NPCs (ASPD potion, skill items, Custom HP / SP items): the account's Buy with Discount box, taken as
// a Merchant on the account with Discount Lv 10 (−24%) buying for every character. Recovery items use their measured Discount prices
const DISC_LV10=24;
// without the account's, the Pirate Skeleton Card's Discount Lv 5 (15%, Zero's skill data) when it's in your gear (build mode). A character's
// own learned Discount isn't counted: the account box stands for it
const PIRATE_SKELETON=4073;
const ownDisc=()=>cardsInGear(C(),[PIRATE_SKELETON])>0?15:0;
const discPct=()=>Math.max(recDisc()?DISC_LV10:0,ownDisc());
const discMul=()=>1-discPct()/100;
// the ASPD potion: the Tool Dealer's price for the one in use (data/shops.js), 30 minutes each (the user, 14 November 2026)
const POT_MIN=30;
const potPrice=(c=C())=>{const k=potKey(c);return k&&typeof shopPrice==="function"?shopPrice(ASPD_POT[k].id)||0:0};
const potOnlyHr=()=>C().potOn?60/POT_MIN*potPrice()*discMul():0;
// zeny per hour spent on the ASPD potion (consumables carry no price; Blessing of Yggdrasil takes Stappy's daily Yggdrasil Dew or a Zelstar)
const potCostHr=()=>potOnlyHr();
// zeny per hour that doesn't depend on kills: the ASPD potion, Sage ground buffs and the converter (SP items come on top, see huntCostHr)
const hourCostHr=()=>potCostHr()+fieldCostHr()+convCostHr();
const atkPerSec=()=>{const a=aspdEff();return 1000/((200-a)*20)};
// seconds per use: basic attacks follow ASPD; skills take cast + delay but can't beat your attack speed
// variable cast time factor: 1 − sqrt((2·DEX + INT) / 530), 0 at 530 (uses your DEX if typed)
// a party buff's variable cast cut (Suffragium, Magic Strings) on top of the DEX / INT one
const pbVct=()=>typeof pbSum==="function"?Math.max(0,1-pbSum("pb_vct")/100):1;
const vctFactor=()=>{const c=C();const dex=statVal(c,"dex");if(dex==null)return pbVct();return Math.max(0,1-Math.sqrt((2*dex+statVal(c,"int"))/530))*pbVct()};
// a card ticked in the Cards rows that build mode already has in your gear (its own lines count from there)
const cardInGear=(c,ids)=>c.mode==="build"&&gearCards(c).some(id=>ids.includes(id));
// the card ids build mode's gear holds, counted as build.js counts them: only in an item that's worn (a row with no item, or a
// shield beside a two-handed weapon, holds none; a multi-slot headgear's cards once) and only in that item's own card slots
const gearCards=c=>{const gear=(c.build&&c.build.gear)||{},w=gear.weapon&&BUILD.item(gear.weapon.id),two=!!w&&BUILD.twoHanded(BUILD.WTYPE[w.type]),heads=[],out=[];
  BUILD.SLOTS.forEach(s=>{const g=gear[s.k],it=g&&BUILD.item(g.id);if(!it||(s.k==="shield"&&two))return;
    if(s.k.startsWith("head")){if(heads.includes(it))return;heads.push(it)}
    (g.cards||[]).slice(0,it.slots||0).forEach(id=>{if(id)out.push(+id)})});return out};
// how many copies of these cards build mode's gear holds (every worn item, both hands); 0 outside build mode
const cardsInGear=(c,ids)=>c.mode!=="build"?0:gearCards(c).filter(id=>ids.includes(id)).length;
// the Cards rows under the attack: in build mode a card counts when it's slotted anywhere in your gear (its tick box follows),
// in status window mode when it's ticked
const CD_IDS={vitata:[4053],daSF:[4117],creamy:[4040],phen:[4077],bbfly:[4327],hfOn:[27266],dracOn:[27268],dpOn:[4171]};
const cdOn=k=>C().mode==="build"?cardsInGear(C(),CD_IDS[k])>0:!!CRD()[k];
// the +5 SP per kill cards, by the race they're for (names in KILL_SP)
const KILL_SP_ID={Fish:4307,Plant:4289,Dragon:4180,Brute:4167,"Demi-Human":4329,Formless:4308,Undead:4274};
const killSpOn=()=>C().mode==="build"?Object.keys(KILL_SP_ID).filter(r=>cardsInGear(C(),[KILL_SP_ID[r]])>0):CRD().killSp;
// Phen (4077) and Bloody Butterfly (4327) Cards: casts can't be interrupted, variable cast +25% / +30%
const noBreak=()=>cdOn("phen")||cdOn("bbfly")||consSum("no_break")>0;
// fixed cast % cut: only the highest one counts (the box, or a consumable such as Challenge Drink)
const fctPctEff=()=>Math.max(num(C().fctPct),-consSum("fct_percent"));
// their variable cast +%: build mode counts it from the gear's own lines
const vctCards=()=>{const cd=CRD();return C().mode==="build"?0:(cd.phen?25:0)+(cd.bbfly?30:0)};
// vk: share of the variable cast left (Foresight halves it)
const castSec=(vk=1)=>{const c=C(),a=c.a,vp=num(c.vctPct)-vctCards();
  if(a.fct!=null||a.vct!=null)return Math.max(0,num(a.vct)*vctFactor()*(1-vp/100))*vk+Math.max(0,(num(a.fct)-num(c.fctSec))*(1-fctPctEff()/100));
  const base=num(a.cast),f=Math.min(100,Math.max(0,num(c.fixedShare)))/100;
  return Math.max(0,base*(1-f)*vctFactor()*(1-vp/100))*vk+Math.max(0,(base*f-num(c.fctSec))*(1-fctPctEff()/100))};
// a hit that lands while you cast interrupts it and you start again (SP is only spent on a cast that finishes). With λ hits landing per
// second from the monster in play, a T-second cast takes (e^(λT) − 1)/λ on average. Not with Phen or Bloody Butterfly
const castEff=(T=castSec())=>{if(T<=0||noBreak())return T;const l=hitsOnYou(SG_MOB||calcMob());return l>0?Math.expm1(l*T)/l:T};
// delay after a skill: the longer of the after-cast delay (cut by after-cast delay %) and the skill's own cooldown (the % doesn't touch it).
// Presets carry both (a.gcd, a.cd); a typed "Delay after" is an after-cast delay
const delaySec=()=>{const a=C().a,k=1-(num(C().acdPct)+(typeof pbSum==="function"?pbSum("pb_acd"):0))/100;
  return a.cd!=null||a.gcd!=null?Math.max(0,num(a.gcd)*k,num(a.cd)):Math.max(0,num(a.delay)*k)};
// your attack interval runs from the start of the cast: a skill takes cast + delay or the attack interval, whichever is longer
const useSec=()=>{const a=C().a;if(a.type==="auto"||a.type==="spellfist")return 1/atkPerSec();const u=plainUseSec();return fsUsed()?fsUseSec():u};
const plainUseSec=()=>Math.max(castEff()+delaySec(),1/atkPerSec(),0.1);
// Foresight (Sage, Sage options): the next 5 casts take half their variable cast time, for a cast of its own every 5 (Zero's skill data:
// 1 s fixed, 1 SP), cut like any fixed cast and interrupted like any cast. Only used when it saves time
const FS_USES=5;
const fsRow=()=>skRowOf("foresight",1)||[1,null,null,0,1000];
const fsCastSec=()=>{const r=fsRow(),c=C();return Math.max(castEff(Math.max(0,num(r[3])/1000*vctFactor()*(1-(num(c.vctPct)-vctCards())/100))+Math.max(0,(num(r[4])/1000-num(c.fctSec))*(1-fctPctEff()/100))),1/atkPerSec())};
const fsUseSec=()=>Math.max(castEff(castSec(0.5))+delaySec(),1/atkPerSec(),0.1)+fsCastSec()/FS_USES;
const fsAble=()=>{const c=C(),t=c.a.type;return state.job==="Sage"&&!!G().fsOn&&(t==="magic"||t==="phys")&&castSec(0)<castSec()&&(!hasTree(c)||skLv(c,"foresight")>0)};
const fsUsed=()=>fsAble()&&fsUseSec()<plainUseSec();
// base-level skills: × BaseLv/100 only above Lv100, except the three Zero skills missing that check (blvBug, see game.js)
// cart skills (Cart Revolution): +a.cart % per 8,000 cart weight, capped at a full 8,000 cart
// shield skills (a.shw: Shield Boomerang, Rapid Smiting): + shield weight + 4 × shield refine %. Build mode reads the Shield row
// (a left-hand weapon doesn't count, nor a shield under a two-handed weapon); otherwise the Shield weight / refine boxes
const shieldWR=(c=C())=>{if(c.mode==="build"){const gear=(c.build&&c.build.gear)||{},g=gear.shield,it=g&&g.id&&BUILD.item(g.id),w=gear.weapon&&BUILD.item(gear.weapon.id);
    return it&&(it.slot||[]).includes("shield")&&!(w&&BUILD.twoHanded(BUILD.WTYPE[w.type]))?{w:num(it.w),r:num(g.refine),name:it.name}:{w:0,r:0,name:""}}
  return {w:Math.max(0,num(c.shieldW)),r:Math.max(0,num(c.shieldRef))}};
const shieldPct=(c=C())=>{const s=shieldWR(c);return s.w+4*s.r};
// weapon-weight skills (a.wgt: Axe Boomerang): + weapon weight %, from the Weapon row in build mode, otherwise the Weapon weight box
const weaponW=(c=C())=>{if(c.mode==="build"){const g=((c.build&&c.build.gear)||{}).weapon,it=g&&g.id&&BUILD.item(g.id);return it?{w:num(it.w),name:it.name}:{w:0,name:""}}
  return {w:Math.max(0,num(c.weaponW))}};
// a.wpct: extra % with a weapon type (Raging Quadruple Blow doubles with a knuckle); a.mvit: + N × the monster's VIT % (Acid Bomb), only when m is given
// while the working is written down, its parts go into a step of their own when there's more to it than the skill's own %
const pctEff=m=>{const c=C(),a=c.a,N=WK?[]:null;let p=a.asura?(8+Math.floor(num(cf("maxSp"))/10))*100:num(a.pct);N&&N.push(a.asura?`(8 + Max SP ${wkN(num(cf("maxSp")))} / 10) × 100%`:`${wkN(p)}%`);
  (a.sadd||[]).forEach(([k,f])=>{const v=statVal(c,k);if(v!=null){p+=v*f;N&&N.push(`${k.toUpperCase()} ${wkN(v)} × ${wkN(f)}%`)}});
  if(num(a.cart)){const x=num(a.cart)*Math.min(8000,Math.max(0,num(c.cartW)))/8000;p+=x;N&&N.push(`cart weight ${wkN(x)}%`)}if(a.shw){p+=shieldPct(c);N&&N.push(`shield ${wkN(shieldPct(c))}%`)}
  if(a.wgt){p+=weaponW(c).w;N&&N.push(`weapon weight ${wkN(weaponW(c).w)}%`)}if(a.wpct){p+=num(a.wpct[c.weapon]);N&&num(a.wpct[c.weapon])&&N.push(`${c.weapon} ${wkN(num(a.wpct[c.weapon]))}%`)}
  if(m&&a.mvit){p+=num(a.mvit)*num(m.vit);N&&N.push(`${a.mvit} × its VIT ${wkN(num(m.vit))}%`)}
  const lv=num(c.baseLv,99),r=!a.blv?p:p*(a.blvBug?lv:Math.max(100,lv))/100;if(a.blv&&N&&(a.blvBug||lv>100))N.push(`then × base level ${lv} / 100`);
  if(N&&N.length>1)wk("dmg","Skill % with your stats and gear",r,"%",N.join(" + ").replace(/ \+ then/," then"));
  return r};
const targets=()=>Math.max(1,num(C().a.targets,1));
// magic: true for magic damage (spells, Spell Fist, Shadow Spell auto-casts). Each race / size / element / name bonus is
// physical-only, magic-only or both (race / size / element default to both, as before the setting existed)
// In build mode gear adds per-race / size / element / boss-normal maps (build.js); the manual boxes add into the same category
// monster groups ("against Boulder Dwarves +30%", Crab Card's "Aster +30%"): each group counts once against monsters whose name has
// it as whole words (Aster, not Mastering)
const nameWords=s=>` ${String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ")} `;
// A group named "… (not MVP)" (Orc Lady Card's Orcs) skips MVPs
const groupMul=(B,m)=>Object.entries(B.group||{}).reduce((k,[g,v])=>{const n=g.replace(/ \(not MVP\)$/,"");
  return (n===g||!m.mvp)&&nameWords(m.name).includes(nameWords(n))?k*(1+v/100):k},1);
// melee or ranged, for "Melee / Ranged Physical Damage" bonuses: a skill goes by its description in the client ("dealing Ranged Physical Damage";
// Spear Boomerang is melee at Lv1), a basic attack or a skill whose text doesn't say goes by the weapon. Every job's skills: Plagiarism copies too
let SK_DIST=null;
const skDistText=n=>{if(!SK_DIST){SK_DIST={};for(const j in SKILLS)for(const t of SKILLS[j])for(const s of t.skills)if(/(melee|ranged) physical damage/i.test(s.desc||""))SK_DIST[normSk(s.name)]=s.desc}
  return SK_DIST[n]||SK_DIST[Object.keys(SK_DIST).find(k=>n.startsWith(k))]};
const isRangedHit=(a=C().a,weapon=C().weapon)=>{const d=a.type==="auto"?null:skDistText(normSk(String(a.name).replace(/^copied:\s*/i,"")));if(!d)return a.rng??RANGED.includes(weapon);
  const at=d.match(/At Lv\.?\s*(\d+), deals (melee|ranged) physical damage instead/i),lv=String(a.name).match(/Lv\s*(\d+)/);
  return (at&&lv&&+lv[1]===+at[1]?at[2]:d.match(/(melee|ranged) physical damage/i)[1]).toLowerCase()==="ranged"};
// the melee / ranged % on this attack: in build mode gear's own for the attack's tag, else the box as typed
const distPct=(c=C())=>c.bx&&c.bx.dist?c.bx.dist[isRangedHit(c.a,c.weapon)?"ranged":"melee"]:num(c.rangePct);
// damage bonuses in two groups. post: race, size, monster element, boss / normal, monster name, "all" and your attack element %, which on a
// physical hit only scale weapon + equipment ATK (each its own multiplier); full: the extra damage %, consumables' ranged / magic %
// and skill passives' damage % (Power Thrust, Advanced Katar Mastery), on the whole hit. Spells take both on the whole hit
// parts (only while the working is written down, WK): [post or full, what it is, × it gives], for the working's notes
const bonusParts=(m,magic=false)=>{const c=C();let post=1,full=1+num(c.dmgBonus)/100;const P=WK?[]:null,pt=(g,l,x)=>{if(x!==1)P.push([g,l,x])};
  P&&pt("full","extra damage % (Advanced)",full);
  const on=t=>t==="both"||(t==="magic")===magic;
  const nm=String(c.nameSel||"").trim().toLowerCase();if(nm&&on(c.nameType||"phys")&&String(m.name).toLowerCase().includes(nm)){post*=1+num(c.namePct)/100;P&&pt("post",`monsters named "${c.nameSel}"`,1+num(c.namePct)/100)}
  const B=c.bx?(magic?c.bx.magic:c.bx.phys):null,el=m.el||"Neutral";
  if(B){post*=(1+(B.race[m.race]||0)/100)*(1+(B.size[m.size]||0)/100)*(1+(B.ele[el]||0)/100)*(1+(B.all||0)/100)*(1+(B.kind[m.boss?"boss":"normal"]||0)/100)*groupMul(B,m);
    if(P){pt("post",`vs ${m.race} (race)`,1+(B.race[m.race]||0)/100);pt("post",`vs ${({S:"small",M:"medium",L:"large"})[m.size]||m.size} size`,1+(B.size[m.size]||0)/100);
      pt("post",`vs ${el} element`,1+(B.ele[el]||0)/100);pt("post","vs every monster",1+(B.all||0)/100);pt("post",`vs ${m.boss?"bosses":"normal monsters"}`,1+(B.kind[m.boss?"boss":"normal"]||0)/100);
      pt("post","vs its kind of monster (by name)",groupMul(B,m))}}
  if(!m.boss){post*=1+num(c.normalPct)/100;P&&pt("post","vs normal monsters (box)",1+num(c.normalPct)/100)}
  post*=1+num(c.myElPct)/100;P&&pt("post","your attack element % (box)",1+num(c.myElPct)/100);
  if(magic&&c.bx){post*=1+((c.bx.myEle||{})[atkEl()]||0)/100;P&&pt("post",`${atkEl()} magic damage from gear`,1+((c.bx.myEle||{})[atkEl()]||0)/100)}
  // consumables: magic damage % (Unlimited Drink) on spells, ranged damage % on ranged physical attacks
  {const k=magic?"magic_dmg":isRangedHit(c.a,c.weapon)?"range_dmg":"";full*=1+consSum(k)/100;P&&pt("full",magic?"magic damage from consumables":"ranged damage from consumables",1+consSum(k)/100)}
  // learned passives and buffs: physical damage % (Advanced Katar Mastery, Power Thrust), element % for spells (Endow, Volcano...)
  // and, for an element's plain "Damage" bonus (Volcano, Deluge, Whirlwind), for physical attacks of that element too
  if(SKFX){if(!magic){full*=1+SKFX.pct/100;post*=1+(SKFX.physEle[atkEl()]||0)/100;P&&(pt("full","physical damage from your skills",1+SKFX.pct/100),pt("post",`${atkEl()} damage from your skills`,1+(SKFX.physEle[atkEl()]||0)/100))}
    else{post*=1+(SKFX.myEle[atkEl()]||0)/100;P&&pt("post",`${atkEl()} spells from your skills`,1+(SKFX.myEle[atkEl()]||0)/100)}}
  // Basilica: physical damage vs Undead (by race or element)
  if(SKFX&&!magic)for(const k in SKFX.physVs||{})if(m.race===k||m.el===k){post*=1+SKFX.physVs[k]/100;P&&pt("post",`vs ${k} from your skills`,1+SKFX.physVs[k]/100)}
  // a party Sage's Endow: +Lv% to your spells of its element (not on top of your own Endow buff of that element)
  if(magic){const pe=pEndow(c),own=pe&&CONV_SKILL[pe.el]&&CONV_SKILL[pe.el].sl;if(pe&&pe.el===atkEl()&&!((c.buffs||{})[own]&&skLv(c,own))){post*=1+pe.lv/100;P&&pt("post",`a party Sage's ${pe.name}`,1+pe.lv/100)}}
  // a party Sage's ground skill: its element's damage, physical and spells
  {const g=pGround(c);if(g&&g.el===atkEl()){post*=1+g.pct/100;P&&pt("post",`a party Sage's ${g.el} ground skill`,1+g.pct/100)}}
  // a party Blacksmith's Power Thrust: physical damage
  if(!magic){full*=1+pbSum("pb_phys")/100;P&&pt("full","a party Blacksmith's Power Thrust",1+pbSum("pb_phys")/100)}
  return {post,full,parts:P}};
// a list of bonus parts as words: "vs Brute (race) +20%, …"
const wkParts=(P,g)=>(P||[]).filter(x=>x[0]===g).map(([,l,x])=>`${l} ${x>=1?"+":"−"}${wkN(Math.abs(x-1)*100)}%`).join(", ");
const bonusMul=(m,magic=false)=>{const b=bonusParts(m,magic);return b.post*b.full};
// build mode: gear EXP bonus % (plus vs a monster's race), and damage taken from its race / size / element / boss-normal kind
const expGear=m=>{const c=C();return c.bx?(c.bx.exp.all||0)+((c.bx.exp.race||{})[m.race]||0):0};
// your EXP per kill: your Even Share cut (rounded down), then every EXP bonus added together, not multiplied (10% + 10% is ×1.20,
// matching the in-game kills noted at partyN). Gear EXP and the Base EXP % box (state.bonus: what's over 100%) count for base and
// job EXP; a consumable's "EXP +X%" is base EXP only and "Job EXP +X%" job EXP only
const partyCut=(v,s=cur())=>Math.floor(v*(100+partyBonus(s))/100/partyN(s));
const killExp=(m,s=cur())=>{const pc=partyCut(m.exp,s),b=expGear(m)+num(state.bonus)+consSum("exp_base"),v=Math.floor(pc*(1+b/100));
  if(WK){const w=(...q)=>wk("exp",...q);w(`${m.name}'s base EXP`,m.exp);if(pc!==m.exp)w(`your party share: × (100 + ${partyBonus(s)})% ÷ ${partyN(s)}, round down`,pc);
    if(b)w(`× EXP +${wkN(b)}%, round down`,v,"",[expGear(m)?`gear ${wkN(expGear(m))}%`:"",num(state.bonus)?`the Base EXP box ${wkN(num(state.bonus))}%`:"",consSum("exp_base")?`consumables ${wkN(consSum("exp_base"))}%`:""].filter(Boolean).join(" + ")+" (added together)");
    w("= EXP a kill",v)}
  return v};
const killJobExp=(m,s=cur())=>Math.floor(partyCut(m.job,s)*(1+(expGear(m)+num(state.bonus)+consSum("exp_job"))/100));
// each kind of cut counts only down to −70% (official guide, Option Maximum Limit System); more of it does nothing
const TAKEN_CAP=-70,takenPct=v=>Math.max(TAKEN_CAP,v||0);
// a party's Acoustic Rhythm adds Earth, Water, Fire and Wind resistance to gear's
// a monster's normal attack: ranged from 4 cells (rAthena: a range under 4 is short), melee under that; neither when its range isn't known
const RANGED_FROM=4;
const mobRanged=m=>!!m&&m.range!=null&&m.range>=RANGED_FROM;
const mobMelee=m=>!!m&&m.range!=null&&m.range<RANGED_FROM;
const takenMul=m=>{const c=C(),pv=(1+provPct(m,"pb_prov_dmg")/100)*(1-(typeof pbSum==="function"?pbSum("pb_atk_cut"):0)/100);if(!c.bx)return pv;const t=c.bx.taken,el=m.el||"Neutral",res=["Earth","Water","Fire","Wind"].includes(el)&&typeof pbSum==="function"?pbSum("pb_res4"):0;
  return (1+takenPct(t.race[m.race])/100)*(1+takenPct((t.size||{})[m.size])/100)*(1+takenPct((t.ele[el]||0)-res)/100)*(1+takenPct(t.kind[m.boss?"boss":"normal"])/100)*(mobRanged(m)?1+takenPct(c.bx.rangedTaken)/100:1)*pv};
// ignore DEF / MDEF %: lowers the monster's hard defence before the (4000+DEF)/(4000+10·DEF) or (1000+MDEF)/(1000+10·MDEF) factor
// ignOf: the plain ignore % plus gear that ignores it only against the monster's race, size, element or boss / normal (bx.ign)
const ignOf=(k,m)=>{const c=C(),I=c.bx&&c.bx.ign&&c.bx.ign[k];let v=num(c[k==="def"?"ignDef":"ignMdef"]);
  if(I&&m)v+=(I.race[m.race]||0)+(I.size[m.size]||0)+(I.ele[m.el||"Neutral"]||0)+(I.kind[m.boss?"boss":"normal"]||0);return Math.min(100,Math.max(0,v))};
// Provoke (Buffs): a monster it works on (not a boss, not Undead) and how much it takes off its DEF / adds to its damage, in %
const provMob=m=>!!m&&!m.boss&&m.race!=="Undead"&&m.el!=="Undead";
const provPct=(m,t)=>provMob(m)&&typeof pbSum==="function"?pbSum(t):0;
// the other effects on the monster from Buffs: Signum Crucis (Demon and Undead), Mind Breaker, the Divests
const pbMob=t=>typeof pbSum==="function"?pbSum(t):0;
const sigPct=m=>!!m&&(m.race==="Demon"||m.race==="Undead"||m.el==="Undead")?pbMob("pb_sig_def"):0;
const mobDefMul=m=>(1-provPct(m,"pb_prov_def")/100)*(1-sigPct(m)/100);
const effDef=m=>(m.def||0)*(1-ignOf("def",m)/100)*mobDefMul(m)*(1-pbMob("pb_def_cut")/100);
const effMdef=m=>(m.mdef||0)*(1-ignOf("mdef",m)/100)*(1-pbMob("pb_mdef_cut")/100);
// MATK for damage: the status window's (status + gear, flat) × (1 + MATK %), which the window leaves out
const matkOf=()=>Math.floor(sumStat(cf("matkTxt"))*(1+num(cf("matkPct"))/100));
// Formulas from roz.prontera.info/mechanics (Ragnarok Zero, renewal core)
// ATK is "status + gear" as in the status window. The gear side is the weapon (×(1 + STR or DEX / 200)) and equipment ATK (eq); with
// dual wield the left weapon too. ATK % isn't in the window: it comes from atkPct (gear in build mode, the ATK % box, consumables)
const atkParts=()=>{const p=String(cf("atkTxt")||"0").split("+").map(x=>parseFloat(x)||0);const st=p[0]||0,gear=p.slice(1).reduce((x,y)=>x+y,0);
  const w=num(C().wAtk)>0?Math.min(num(C().wAtk),gear):gear,lw=dualOn()?Math.min(num(C().lwAtk),Math.max(0,gear-w)):0;
  // weapon ATK +0.5% per STR (melee) or DEX (bow, instrument, whip)
  const c=C(),main=statVal(c,RANGED.includes(c.weapon)?"dex":"str");const wb=main!=null?1+main/200:1;
  return {st,gear,weapon:w*wb,left:lw*wb,eq:Math.max(0,gear-w-lw),wRaw:w,lwRaw:lw,wb,wStat:RANGED.includes(c.weapon)?"DEX":"STR",main}};
const SIZE_NAME={S:"small",M:"medium",L:"large"};
// one hand's ATK before the skill %: post ATK (weapon ATK × size penalty + equipment ATK) × the post bonuses, plus post ATK × ATK %
// (added, not multiplied with the cards), all × the weapon's element; then status ATK × Neutral, outside the cards and ATK %
// left: the left hand's (dual wield), for the working's words
const handAtk=(m,w,wType,el,front,left)=>{const P=atkParts(),sz=sizeMod(m,wType),im=impoAtk(),post=w*sz/100+P.eq+im,bp=bonusParts(m),ap=num(cf("atkPct")),e=elemMult(m,el),en=elemMult(m,"Neutral");
  const v=post*(bp.post+ap/100)*e/100+front*en/100;
  if(WK){const s=(...a)=>wk("dmg",...a),raw=left?P.lwRaw:P.wRaw;
    s(left?"Left-hand weapon ATK":"Weapon ATK",w,"",P.wb!==1&&raw?`${wkN(raw)} × (1 + ${P.wStat} ${wkN(P.main)} / 200)`:"");
    s(`× size: ${String(wType).toLowerCase()} vs ${SIZE_NAME[m.size]||"medium"}`,sz,"%",sz===100&&(WEAPONS[wType]||WEAPONS[WREN[wType]]||[])[{S:0,M:1,L:2}[m.size]??1]!==100?"no size penalty (Weapon Perfection or the Drake Card)":"");
    if(P.eq)s("+ equipment ATK",P.eq,"","the status window's gear ATK less the weapon's");
    if(im)s("+ Impositio Manus from the Owl Duke Card",im,"","ATK +15, for the share of the time it's up");
    s("= weapon and equipment ATK",post);
    if(bp.post!==1||ap)s("× damage bonuses"+(ap?" + ATK %":""),bp.post+ap/100,"×",[wkParts(bp.parts,"post")||"none",ap?`then ATK ${wkN(ap)}% added`:""].filter(Boolean).join("; ")+(bp.post!==1&&ap?" (the bonuses multiply, ATK % adds)":""));
    s(`× element: ${el} vs ${m.el||"Neutral"} ${m.elv||1}`,e,"%");
    s(`+ status ATK ${wkN(front)} × Neutral ${en}%`,front*en/100,"",left?"once for the left hand":dualOn()&&C().a.type!=="auto"?"once: a skill while dual wielding":"status ATK counts twice; damage bonuses and element don't touch it");
    s("= ATK before the skill",v)}
  return v};
// status ATK counts twice; a skill while dual-wielding counts it once (basic attacks: right hand twice, left hand once)
const frontAtk=()=>atkParts().st*(dualOn()&&C().a.type!=="auto"?1:2);
// ---- Assassin dual wield (rAthena renewal battle.cpp; its ASPD table is the Zero one, see BUILD.LEFT_ASPD) ----
// a basic attack hits with both hands: the right × Righthand Mastery (50 + 10 × Lv)%, the left × Lefthand Mastery (30 + 10 × Lv)%,
// after DEF. The left hand's status ATK isn't doubled, Double Attack repeats only the right hand, and skills use the right hand only.
// Without a skill tree both masteries count as Lv 5 (100% / 80%)
const dualOn=(c=C())=>BUILD.dualOk(state.job,c.weapon,c.lw);
const handPct=()=>{const c=C(),t=hasTree(c),lv=k=>t?skLv(c,k):5;return {right:50+10*lv("righthand-mastery"),left:30+10*lv("lefthand-mastery")}};
const dualHit=()=>dualOn()&&C().a.type==="auto";
const leftEl=()=>EL_OVR||(pEndow()||{}).el||C().lwElem||"Neutral";
const mobSoftDef=m=>Math.max(0,Math.floor(((m.lv||0)+(m.vit||0)*(1-pbMob("pb_vit_cut")/100))/2*mobDefMul(m)));
const mobSoftMdef=m=>Math.max(0,Math.floor(((m.lv||0)+(m.int||0)*(1-pbMob("pb_int_cut")/100))/4));
// "Your hit %": skill % after element, size and your bonuses, as a share of your full ATK (before monster DEF/MDEF)
const hitPctOf=m=>{const a=C().a;if(a.falcon)return elemMult(m,"Neutral");if(a.type==="spellfist")return sgPct()*elemMult(m,atkEl())/100*bonusMul(m,true);if(a.type==="magic")return pctEff(m)*elemMult(m,atkEl())/100*bonusMul(m,true);
  const P=atkParts(),tot=P.weapon+P.eq+frontAtk();if(tot<=0)return 0;
  return pctEff(m)*handAtk(m,P.weapon,C().weapon,atkEl(),frontAtk())/tot*bonusParts(m).full};
// hit chance = 100 + your HIT − the monster's "100% hit" value, 5–100%; magic always lands
// (Double Attack's HIT bonus adds its % to the hit chance of basic attacks with a dagger)
const hitChance=m=>{const a=C().a;if(a.type==="magic"||a.type==="spellfist"||a.falcon||a.mr){WK&&wk("hit",a.type==="magic"?"Spells always land":a.type==="spellfist"?"Spell Fist's bolts always land (its physical hit rolls on its own)":a.falcon?"The falcon always hits":"Martyr's Reckoning always hits",100,"%"),wk("hit","= hit chance",100,"%");return 100}
  const da=daSkill().hit;if(m.hit100==null){const v=Math.min(100,95+da);WK&&(wk("hit","No HIT data for this monster: 95% is used",95,"%"),da&&wk("hit",`+ Double Attack Lv ${daSkill().lv}`,da,"%"),wk("hit","= hit chance (at most 100%)",v,"%"));return v}
  const h=sumStat(cf("hitTxt")),x=100+h-m.hit100+da,v=Math.max(5,Math.min(100,x));
  if(WK){const s=(...q)=>wk("hit",...q);s("Start at 100%",100,"%");s("+ your HIT",h,"",EFF&&EFF.hitTxt!==undefined&&sumStat(C().hitTxt)!==h?`status window ${wkN(sumStat(C().hitTxt))}, with your buffs`:"the status window's");
    s("− the HIT the monster needs to always be hit",m.hit100,"","with that much HIT you never miss it");if(da)s(`+ Double Attack Lv ${daSkill().lv} (basic attacks with a dagger)`,da,"%");
    s("= hit chance (5% to 100%)",v,"%",x!==v?`${wkN(x)}% before the limit`:"")}
  return v};
function dmgPerHit(m){
  const a=C().a;if(a.type==="spellfist")return sfOn()?sfHit(m,atkEl()):hsHit(m,atkEl());if(a.mr)return mrHit(m);if(a.falcon==="assault")return faHit(m);if(a.falcon)return blitzHit(m,Math.round(num(a.hits,5)));
  if(a.type==="magic"){const el=elemMult(m,atkEl());if(tuOff(m)){WK&&wk("dmg","Turn Undead only hurts Undead-element monsters",0);return 0}
    if(el<=0){WK&&wk("dmg",`Can't hurt it: ${atkEl()} vs ${m.el||"Neutral"} ${m.elv||1} is 0%`,0);return 0}return magicHit(m,pctEff(m),atkEl())}
  const P=atkParts(),d=physDmg(m,handAtk(m,P.weapon,C().weapon,atkEl(),frontAtk()));
  if(dualHit()&&d>0){const h=handPct().right,v=Math.max(1,Math.floor(d*h/100));WK&&wk("dmg",`= × right hand ${h}% (Righthand Mastery), round down`,v,"","the left hand's hit is its own, added to each use");return v}
  return d}
// one physical hit from a hand's ATK (handAtk: the post bonuses and element are in it), × skill %, then the full bonuses and DEF
function physDmg(m,pool){if(pool<=0){WK&&wk("dmg","Can't hurt it: no ATK gets through its element",0);return 0}
  const c=C(),a=c.a,skill=a.type!=="auto",dp=distPct(c),sk=skill?1+num(c.skillPct)/100:1;const rng=(1+dp/100)*sk;
  // mastery ATK (flat, from passive skills) is added after the skill ratio, before the full bonuses and DEF; race / size cards don't scale it
  const df=effDef(m),pe=pctEff(m),ms=masteryFor(m),en=elemMult(m,"Neutral"),bp=bonusParts(m),sd=mobSoftDef(m);
  const x=(pool*pe/100+ms*en/100)*bp.full*rng*(4000+df)/(4000+10*df)-sd,v=Math.max(1,Math.floor(x));
  if(WK){const s=(...q)=>wk("dmg",...q);s(`× skill ${skill?`(${a.name})`:"(basic attack)"}`,pe,"%");
    if(ms)s(`+ mastery ATK ${wkN(ms)} × Neutral ${en}%`,ms*en/100,"","from passive skills; damage bonuses don't scale it");
    if(bp.full!==1)s("× damage bonuses on the whole hit",bp.full,"×",wkParts(bp.parts,"full"));
    if(dp)s(`× ${isRangedHit(a,c.weapon)?"ranged":"melee"} damage ${dp>0?"+":"−"}${wkN(Math.abs(dp))}%`,1+dp/100,"×");
    if(sk!==1)s(`× skill damage ${wkN(num(c.skillPct))}%`,sk,"×");
    s(`× the monster's DEF ${wkN(df)}: (4000 + DEF) / (4000 + 10 × DEF)`,(4000+df)/(4000+10*df),"×",df!==(m.def||0)?`its DEF ${m.def||0}, less what you ignore or lower`:"");
    s(`− the monster's VIT DEF`,sd,"",`(level ${m.lv||0} + VIT ${wkN(m.vit||0)}) / 2, round down`);
    s("= round down (at least 1)",v,"",`${wkN(x,3)} before rounding`)}
  return v}
// one magic hit at pct % MATK: MATK × skill % × bonuses × skill damage % × the MDEF factor, less soft MDEF, × element, round down (at least 1)
function magicHit(m,pct,el,addMatk=0,addSkill=0){const e=elemMult(m,el)/100,md=effMdef(m),mt=matkOf(),bm=bonusMul(m,true),sk=1+(num(C().skillPct)+addSkill)/100,sm=mobSoftMdef(m);
  const x=((mt+addMatk)*pct/100*bm*sk*(1000+md)/(1000+10*md)-sm)*e,v=Math.max(1,Math.floor(x));
  if(WK){const s=(...q)=>wk("dmg",...q),mp=num(cf("matkPct"));s("MATK",mt,"",mp?`status window ${wkN(sumStat(cf("matkTxt")))} × (1 + MATK ${wkN(mp)}%), round down`:"the status window's");
    if(addMatk)s("+ MATK from the skill",addMatk);s("× skill",pct,"%");
    if(bm!==1)s("× damage bonuses",bm,"×",wkParts(bonusParts(m,true).parts,"post")+(wkParts(bonusParts(m,true).parts,"full")?", "+wkParts(bonusParts(m,true).parts,"full"):""));
    if(sk!==1)s(`× skill damage ${wkN(sk*100-100)}%`,sk,"×");
    s(`× the monster's MDEF ${wkN(md)}: (1000 + MDEF) / (1000 + 10 × MDEF)`,(1000+md)/(1000+10*md),"×");
    s("− the monster's INT MDEF",sm,"",`(level ${m.lv||0} + INT ${wkN(m.int||0)}) / 4, round down`);
    s(`× element: ${el} vs ${m.el||"Neutral"} ${m.elv||1}`,e*100,"%");
    s("= round down (at least 1)",v,"",`${wkN(x,3)} before rounding`)}
  return v}
// the left hand's hit on a dual-wield basic attack (0 otherwise): its own weapon, size and element, status ATK once
function leftDmg(m){if(!dualHit())return 0;const P=atkParts(),d=physDmg(m,handAtk(m,P.left,C().lw,leftEl(),P.st,true));
  return d>0?Math.max(1,Math.floor(d*handPct().left/100)):0}
// damage of one use before hit and crit: every hit of the attack, plus the left hand once
// Double Attack (Thief, so Assassin and Rogue too): with a dagger in the right hand, basic attacks hit twice and get HIT, both from the
// level's description ("Activation Chance: 7%, HIT Bonus: 1%" a level). With a skill tree it's the learned level; without one, attacks that
// name it (a.da) take Lv10. No effect with any other weapon, unless an item gives Double Attack (daItem): then it works with every weapon,
// at the item's level or the learned one if higher
// the item's level: the Double Attack Stone's Lv 3 (c.bx.daAny, build mode); the Side Winder Card gives it too (its own chance, daPct)
const daItemLv=(c=C())=>num(c.bx&&c.bx.daAny);
const daItem=(c=C())=>daItemLv(c)>0||cdOn("daSF");
const daLearned=(c=C())=>hasTree(c)?skLv(c,"double-attack"):c.a.da?10:0;
const daLv=(c=C())=>{if(c.a.type!=="auto")return 0;const item=daItem(c);return c.weapon==="Dagger"||item?Math.max(daLearned(c),daItemLv(c)):0};
const daSkill=()=>{const lv=daLv();if(!lv)return {lv:0,ch:0,hit:0};const d=String((skRowOf("double-attack",lv)||[])[7]||""),h=d.match(/HIT Bonus:\s*(\d+)%/i);
  return {lv,ch:daChAt(lv),hit:h?+h[1]:lv}};
// a Double Attack level's chance, from its description
const daChAt=lv=>{const m=String((skRowOf("double-attack",lv)||[])[7]||"").match(/Chance:\s*(\d+)%/i);return (m?+m[1]:7*lv)/100};
// with a Double Attack item, the chance at its level or the learned one if higher (any weapon): Spell Fist's swings use it as they do
// Side Winder's own chance
const daStoneCh=()=>{const c=C();if(!daItem(c))return 0;const lv=Math.max(daLearned(c),daItemLv(c));return lv?daChAt(lv):0};
// basic attacks hit twice (right hand only) at the higher of Double Attack's chance and Side Winder's (any weapon)
const swMul=()=>C().a.type!=="auto"?1:1+Math.max(daSkill().ch,cdOn("daSF")?num(CRD().daPct)/100:0);
const perUse=m=>{const a=C().a,h=a.sizeHits?a.sizeHits[{S:0,M:1,L:2}[m.size]??1]:num(a.hits,1),d=dmgPerHit(m),sw=swMul(),L=leftDmg(m),v=d*Math.max(0.01,h)*sw+L;
  if(WK){const s=(...q)=>wk("uses",...q);s("Damage per hit",d,"","its own working is under Damage per hit");if(h!==1)s("× hits per use",Math.max(0.01,h),"×",a.sizeHits?`${a.sizeHits.join(" / ")} on small / medium / large`:"");
    if(sw!==1)s("× Double Attack (the share of hits that strike twice)",sw,"×");if(L)s("+ the left hand's hit",L);s("= damage of a use",v)}
  return v};
// crits (basic attacks only): chance = CRIT (doubled with a katar) − monster LUK × 0.2, always hit, × 1.4 × (1 + crit damage %)
// m: the monster, for gear CRIT that only counts against its race (Cruiser Card: CRIT +7 vs Brute)
const critRace=m=>{const c=C();return m&&c.bx&&c.bx.critRace?num(c.bx.critRace[m.race]):0};
// a.critHalf: a skill that can crit and gets half of your crit damage bonus (Zero skill text: Cannon Spear, Focused Arrow Strike, Soul Destroyer);
// a.critShare: the share of your CRIT it crits with (Focused Arrow Strike and Soul Destroyer: half), before the monster's LUK
const critChance=m=>{const c=C();if((c.a.type!=="auto"&&!c.a.critHalf)||c.a.mr)return 0;return Math.min(100,Math.max(0,(num(cf("crit"))+critRace(m))*(c.weapon==="Katar"?2:1)*num(c.a.critShare,1)-(m&&m.luk||0)*0.2))/100};
// uses needed per kill: whole hits that land, spread over misses
// average damage of one use: hits that land (crits always do, × 1.4 × (1 + crit damage %)) plus auto-casts: card and scroll auto-casts
// only proc on swings that connect, Auto Shadow Spell (free) procs on a miss too, like Spell Fist and Hindsight
// auto-cast cards (build mode: the cards in your gear, each copy rolling on its own) on each basic attack that connects, at the reported
// chance (the game's text says only "chance"): a spell (as the auto-cast box's), a physical skill (rolls to hit itself), Lex Aeterna on
// the target (the next hit does double: the swing's damage again) and Impositio Manus on you (ATK +5 a level for 120 s, impoAtk)
const CARD_AC=[{id:4203,name:"Mutant Dragonoid",spell:"Fire Ball",lv:3,pct:5,learned:"fire-ball"},  // the learned level if higher
  {id:4323,name:"Hatii Bebe",spell:"Frost Driver",lv:3,pct:5},{id:4264,name:"Wind Ghost",spell:"Jupitel Thunder",lv:3,pct:2,mastered:"jupitel-thunder"},
  {id:27275,name:"Bloody Knight",spell:"Meteor Storm",lv:1,pct:2},{ids:[4237,4238],name:"Owl Duke & Owl Baron",spell:"Lightning Bolt",lv:5,pct:2},
  {id:4268,name:"Injustice",phys:"Sonic Blow",lv:1,skill:200,pct:2},{id:4212,name:"Bongun",phys:"Bash",lv:1,skill:130,pct:2},
  {id:4238,name:"Owl Baron",lex:true,lv:1,pct:3},{id:4237,name:"Owl Duke",impo:true,lv:3,pct:0.3}];
// the ones in your gear: n copies (a pair: both cards), ch the chance a swing casts it, lv the level cast
const cardAcs=(c=C())=>c.mode!=="build"?[]:CARD_AC.map(x=>{const n=x.ids?Math.min(...x.ids.map(i=>cardsInGear(c,[i]))):cardsInGear(c,[x.id]);
  const tree=hasTree(c),lv=x.learned&&tree?Math.max(x.lv,skLv(c,x.learned)):x.mastered&&tree&&skLv(c,x.mastered)>=10?10:x.lv;
  return {...x,n,lv,ch:1-Math.pow(1-x.pct/100,n)}}).filter(x=>x.n>0);
// a physical auto-cast skill's damage: its ATK %, rolling to hit
const physAcDmg=(m,x)=>withAtk({...BASIC,name:x.phys,type:"phys",pct:x.skill,hits:1},()=>dmgPerHit(m)*hitChance(m)/100);
const cardAcDmg=m=>C().a.type!=="auto"?0:cardAcs().reduce((t,x)=>t+(x.spell?spellDmg(m,spellAt(x.spell,x.lv)):x.phys?physAcDmg(m,x):0)*x.ch,0);
const lexCh=()=>C().a.type!=="auto"?0:cardAcs().filter(x=>x.lex).reduce((t,x)=>t+x.ch,0);
// Impositio Manus from Owl Duke: ATK +15 (Lv3) while up, the share of the time it's up over 120 s of swings; nothing when a Priest's is on
const impoAtk=()=>{const x=cardAcs().find(y=>y.impo);if(!x||C().a.type!=="auto"||typeof pbuffOf==="function"&&(pbuffOf(C()).impositio||{}).on)return 0;
  return 5*x.lv*(1-Math.pow(1-x.ch,atkPerSec()*120))};
const procPerUse=m=>{const p=acDmg(m)*acChance()+dlDmg(m)+autoBlitzDmg(m)+cardAcDmg(m),lx=lexCh();return lx?p+lx*(wkM(perUse,m)+p):p};
// cards that cast when a physical hit on you lands (build mode, each copy rolling on its own), at the reported chances: Dark Lord's Meteor
// Storm Lv 5 (10%) on the monsters, added to every use like reflect; Amon Ra's Kyrie Eleison Lv 10 (3%, 10% with base INT 99 or more) and
// Clock's Guard Lv 3 (3%; Lv 10 with Guard Lv 10 learned; Guard needs a shield), which stop hits (hurtShare)
const HIT_AC=[{id:4168,name:"Dark Lord",spell:"Meteor Storm",lv:5,pct:10},{id:4236,name:"Amon Ra",kyrie:true,lv:10,pct:3,int99:10},
  {id:4299,name:"Clock",guard:true,lv:3,mastered:"guard",pct:3}];
const hitAcs=(c=C())=>c.mode!=="build"?[]:HIT_AC.map(x=>{const n=cardsInGear(c,[x.id]),p=x.int99&&num(((c.build||{}).base||{}).int)>=99?x.int99:x.pct;
  const lv=x.mastered&&hasTree(c)&&skLv(c,x.mastered)>=10?10:x.lv;return {...x,n,lv,p,ch:1-Math.pow(1-p/100,n)}}).filter(x=>x.n>0);
const hitAc=k=>hitAcs().find(x=>x[k]);
// a level's numbers from Zero's skill data (data/skills.js), by a regex on its text
const skNum=(name,lv,re)=>{const s=skByName(name),t=String(((s&&s.lv[lv-1])||[])[7]||""),r=t.match(re);return r?+r[1]:0};
// Guard: blocks its % of physical hits while it lasts (GUARD_S, rAthena's 300 s), up a(1+a) of the time, a: casts a second × duration
const GUARD_S=300,KYRIE_S=120;
const guardBlock=m=>{const x=hitAc("guard"),c=C();if(!x||!(c.bx&&c.bx.shield))return 0;const a=hitsOnYou(m)*x.ch*GUARD_S;
  return a>0?a/(1+a)*skNum("Guard",x.lv,/Block Chance: (\d+)%/)/100:0};
// Kyrie Eleison: a barrier of MHP % that takes up to Max Blocks hits (or what comes in 120 s); between barriers 1 / chance hits get through.
// kyrieShare: the share of hits it takes
const kyrieShare=m=>{const x=hitAc("kyrie");if(!x)return 0;const h=hitsOnYou(m)*(1-guardBlock(m)),d=mobHitDmg(m);if(!(h>0&&d>0))return 0;
  const k=Math.min(skNum("Kyrie Eleison",x.lv,/Max Blocks: (\d+)/),num(cf("maxHp"))*skNum("Kyrie Eleison",x.lv,/MHP (\d+)%/)/100/d,h*KYRIE_S);
  return k>0?k/(k+1/x.ch):0};
// the share of the hits that land on you that hurt you
const hurtShare=m=>(1-guardBlock(m))*(1-kyrieShare(m));
// Dark Lord's Meteor Storm on each hit that gets past Guard: on every monster around, per use like reflect
const hitAcDmg=m=>{const x=hitAc("spell");if(!x)return 0;const h=hitsOnYou(m)*(1-guardBlock(m));return h>0?h*x.ch*spellDmg(m,spellAt(x.spell,x.lv))*useSec():0};
// reflect (High Orc, Orc Lord Card: bx.reflect % of the melee physical damage you take): what one melee monster's hits on you send back to
// it a second (its hits that land, after your DEF and cuts), × the time of a use: on every use, like Shadow Spell
const reflectPct=()=>{const c=C();return c.mode==="build"&&c.bx?num(c.bx.reflect):0};
const reflectDmg=m=>{const r=reflectPct();if(!(r>0)||!mobMelee(m))return 0;const h=hitsOnYou(m)/Math.max(1,crowdN(m)),d=mobHitDmg(m);
  return d>0&&h>0?d*h*hurtShare(m)*r/100*useSec():0};
const procFree=m=>ssDmg(m)*SS_CHANCE+reflectDmg(m)+hitAcDmg(m);
// Duple Light (Priest, Zero): each melee basic attack that hits adds a physical orb ((500 + 50 × Lv)% ATK, the weapon's element and size
// penalty, rolling to hit again) and, DL_MAGIC of the time, a magic orb ((800 + 80 × Lv)% MATK, Neutral, always hits). No base-level scaling.
// Recast every 60 + 30 × Lv s for 50 + 5 × Lv SP. The orb chances (100% / 50%, measured at Lv10) are the same at every level: Zero's skill
// text, like the in-game tooltip, changes only the damage % and the duration with the level, and gives no chance
const DL_PHYS=1,DL_MAGIC=0.5;
const dlLv=(c=C())=>!c.a.dl?0:hasTree(c)?skLv(c,"duple-light"):10;
// one orb of each: phys (its damage when it lands), hc (its chance to land), mag
const dlParts=m=>{const lv=dlLv();if(!lv)return null;const o={...C().a,dl:false,hits:1,sadd:[]};let hc=0;
  const phys=withAtk({...o,name:"Duple Light",type:"phys",pct:500+50*lv,el:"W"},()=>{hc=hitChance(m)/100;return dmgPerHit(m)});
  const mag=withAtk({...o,name:"Duple Light",type:"magic",pct:800+80*lv,el:"Neutral"},()=>dmgPerHit(m));
  return {phys,hc,mag}};
const dlDmg=m=>{const d=dlParts(m);return d?d.phys*d.hc*DL_PHYS+d.mag*DL_MAGIC:0};
// Blitz Beat (Hunter falcon), per hit: (AGI/2 + DEX/10) × 2 + 6 × Steel Crow Lv + 20 × Blitz Beat Lv, as a Neutral hit that always lands
// and ignores DEF and your damage bonuses. Auto Blitz: LUK/3 % on each basic attack that hits, at Lv (Job Lv + 9)/10 up to the learned Lv
// (rAthena renewal). Steel Crow and Blitz Beat count as Lv 10 / 5 without a skill tree
const blitzBase=lv=>{const c=C(),st=k=>num(statVal(c,k)),sc=hasTree(c)?skLv(c,"steel-crow"):10;return (Math.floor(st("agi")/2)+Math.floor(st("dex")/10))*2+6*sc+20*lv};
const blitzHit=(m,lv)=>{const e=elemMult(m,"Neutral")/100,v=e<=0?0:Math.max(1,Math.floor(blitzBase(lv)*e));
  if(WK){const c=C(),st=k=>num(statVal(c,k));wk("dmg",`Falcon hit at Lv ${lv}`,blitzBase(lv),"",`(AGI ${st("agi")}/2 + DEX ${st("dex")}/10, each rounded down) × 2 + 6 × Steel Crow Lv ${hasTree(c)?skLv(c,"steel-crow"):10} + 20 × Lv ${lv}`);
    wk("dmg",`× Neutral vs ${m.el||"Neutral"} ${m.elv||1}`,e*100,"%");wk("dmg","= round down (at least 1)",v,"","always hits; DEF and your damage bonuses don't count")}
  return v};
// Falcon Assault (Zero skill data): one hit of the Blitz Beat hit (at Falcon Assault's Lv) / 10 × 5 × (5 + 50 + base Lv / 5), like Blitz Beat
// otherwise. TODO: the client text says "+100% per level"; how it scales below Lv5 isn't confirmed. Lv5 without a skill tree
const faLv=(c=C())=>hasTree(c)&&skLv(c,"falcon-assault")>0?skLv(c,"falcon-assault"):5;
const faHit=m=>{const e=elemMult(m,"Neutral")/100,v=e<=0?0:Math.max(1,Math.floor(blitzBase(faLv())/10*5*(55+num(C().baseLv,99)/5)*e));
  if(WK){wk("dmg",`Blitz Beat hit at Lv ${faLv()}`,blitzBase(faLv()));wk("dmg",`÷ 10 × 5 × (55 + base level ${num(C().baseLv,99)} / 5)`,5*(55+num(C().baseLv,99)/5)/10,"×");
    wk("dmg",`× Neutral vs ${m.el||"Neutral"} ${m.elv||1}`,e*100,"%");wk("dmg","= round down (at least 1)",v,"","always hits; DEF and your damage bonuses don't count")}
  return v};
const autoBlitzLv=(c=C())=>!c.a.autoBlitz?0:Math.min(hasTree(c)?skLv(c,"blitz-beat"):5,Math.floor((num(c.jobLv,50)+9)/10));
const autoBlitzDmg=m=>{const n=autoBlitzLv();return n?Math.min(1,num(statVal(C(),"luk"))/300)*blitzHit(m,n)*n:0};
// Martyr's Reckoning (Crusader): each basic attack hits for 9% of Max HP × (0.9 + 0.1 × Lv) and costs 9% of Max HP (selfHpPerSec);
// it always hits, ignores DEF and your damage bonuses, takes the Neutral element table. 100 SP per cast for 5 attacks. Lv5 without a skill tree
const mrHit=m=>{const c=C(),e=elemMult(m,"Neutral")/100,lv=hasTree(c)&&skLv(c,"martyrs-reckoning")>0?skLv(c,"martyrs-reckoning"):5;
  const v=e<=0?0:Math.max(1,Math.floor(0.09*num(cf("maxHp"))*(0.9+0.1*lv)*e));
  if(WK){wk("dmg","9% of your Max HP",0.09*num(cf("maxHp")),"",`Max HP ${wkN(num(cf("maxHp")))}`);wk("dmg",`× (0.9 + 0.1 × Martyr's Reckoning Lv ${lv})`,0.9+0.1*lv,"×");
    wk("dmg",`× Neutral vs ${m.el||"Neutral"} ${m.elv||1}`,e*100,"%");wk("dmg","= round down (at least 1)",v,"","always hits; DEF and your damage bonuses don't count")}
  return v};
const dlUpkeep=()=>{const lv=dlLv();return lv?(50+5*lv)*spCostMul()/(60+30*lv):0};
// a crit is × 1.4 × (1 + crit damage %), the 1.4 its own multiplier; a skill crit (critHalf) halves only the crit damage % (150% counts as 75%),
// not the 1.4 (Landgris, RO Juno Research Institute EP9, youtu.be/OaJQvIN22g0; not checked in game)
const critMul=()=>{const cd=(num(C().critDmg)+consSum("crit_dmg"))/100;return 1.4*(1+(C().a.critHalf?cd/2:cd))};
const useAvg=(m,per,proc,free=0)=>{const cr=critChance(m),hc=hitChance(m)/100;return per*(cr*critMul()+(1-cr)*hc)+proc*(cr+(1-cr)*hc)+free};
const dpsOf=m=>{if(isSF())return null;return useAvg(m,perUse(m),procPerUse(m),procFree(m))*targets()/useSec()};
// by hit and miss: each use misses, hits or crits (and Double Attack doubles the right hand), and the monster dies on the use whose damage
// reaches its HP, so 1,085 HP at 300 a hit takes 4 hits, not 3.6 averaged
// (3 when one of them crits for 420). Card auto-casts are averaged into each use that connects,
// Shadow Spell into every use. Past KILL_EXACT hits the overkill is averaged instead (renewal: HP / μ + E[X²] / 2μ²)
const KILL_EXACT=40;
// Turn Undead (Priest, Zero skill text): only on Undead-element monsters; each cast kills it outright at the level's "Success Chance"
// (2% a level), otherwise hits for 30% MATK Holy. Bosses are never killed outright (rAthena: status-immune; not checked in game).
// Lv10 without a skill tree. A kill chance k on each use, N uses by damage alone: (1 − (1 − k)^N) / k uses on average
const tuOff=m=>!!C().a.tu&&(m.el||"Neutral")!=="Undead";
const tuLv=(c=C())=>!c.a.tu?0:hasTree(c)&&skLv(c,"turn-undead")>0?skLv(c,"turn-undead"):10;
const tuKill=m=>{const lv=tuLv();if(!lv||m.boss||tuOff(m))return 0;const d=String((skRowOf("turn-undead",lv)||[])[7]||""),x=d.match(/Chance:\s*(\d+)%/i);return (x?+x[1]:2*lv)/100};
const geoUses=(N,k)=>k>0?(1-Math.pow(1-k,N))/k:N;
// W: the working's steps (only while it's written down)
function usesPerKill(m){const W=WK?(...q)=>wk("uses",...q):null;
  if(isSF()){const d=wkM(sfPerAttack,m),v=d>0?Math.ceil(m.hp/d):Infinity;
    if(W){W("Average damage of an attack",d,"","the physical hit with its misses and crits, plus the Spell Fist and Hindsight bolts at their chances");W("Monster HP",m.hp);W("= HP ÷ that, round up",v)}return v}
  const per=perUse(m),proc=wkM(procPerUse,m),free=wkM(procFree,m);if(per<=0&&proc<=0&&free<=0){W&&W("Can't hurt it: no damage gets through",Infinity);return Infinity}
  const cr=critChance(m),hc=wkM(hitChance,m)/100,L=wkM(leftDmg,m),sw=swMul(),da=sw-1,base=(per-L)/sw,O=[];
  if(W){if(proc)W("+ auto-casts and procs on a use that connects (average)",proc);if(free)W(reflectDmg(m)||hitAcDmg(m)?"+ Auto Shadow Spell, reflected damage and Dark Lord's Meteor Storm on every use (average)":"+ Auto Shadow Spell on every use (average)",free);
    if(cr)W("Crit chance",cr*100,"%",`a crit always lands and does × ${wkN(critMul(),3)}`);W("Hit chance",hc*100,"%","its own working is under Hit chance")}
  [[cr,critMul()],[(1-cr)*hc,1]].forEach(([p,k])=>[[1-da,1],[da,2]].forEach(([q,n])=>O.push([p*q,(base*n+L)*k+proc+free])));O.push([(1-cr)*(1-hc),free]);
  const hit=O.filter(([p,d])=>p>0&&d>0),land=hit.reduce((t,[p])=>t+p,0);if(!(land>0)){W&&W("Nothing lands",Infinity);return Infinity}hit.forEach(o=>o[0]/=land);
  const hp=m.hp,lo=Math.min(...hit.map(o=>o[1])),hi=Math.max(...hit.map(o=>o[1])),k=tuKill(m);
  // the end of the working: uses that land, Turn Undead's chance, then the uses that miss
  const end=(n,v)=>{if(!W)return v;if(k)W(`with Turn Undead's ${wkN(k*100)}% to kill it outright each use`,geoUses(n,k));
    if(land<1)W("÷ the share of uses that land",land*100,"%");W("= uses per kill",v);return v};
  W&&W("Monster HP",hp);
  if(hi-lo<1e-9){W&&W(`÷ ${wkN(hi)} a use that lands, round up`,Math.ceil(hp/hi));return end(Math.ceil(hp/hi),geoUses(Math.ceil(hp/hi),k)/land)}
  // hits that land: the chance each number of them leaves it alive, summed
  if(hp/lo>KILL_EXACT){const mu=hit.reduce((t,[p,d])=>t+p*d,0),m2=hit.reduce((t,[p,d])=>t+p*d*d,0),n=Math.max(Math.ceil(hp/hi),hp/mu+m2/(2*mu*mu));
    W&&W("÷ the average use that lands, plus the overkill on the last one",n,"",`${wkN(mu)} on average; the last use goes past its HP by more when uses differ`);return end(n,geoUses(n,k)/land)}
  let dist=new Map([[0,1]]),n=0;while(dist.size){dist.forEach(p=>n+=p);const nx=new Map();
    dist.forEach((p,s)=>hit.forEach(([q,d])=>{const t=Math.round(s+d);if(t<hp)nx.set(t,(nx.get(t)||0)+p*q*(1-k))}));dist=nx}
  if(W)W("Uses that land, worked out use by use",n,"",`each use that lands does ${hit.map(([p,d])=>`${wkN(d)} (${wkN(p*100,1)}%)`).join(", ")}; the chance it's still alive after each one, added up`);
  if(W&&k)W(`Turn Undead's ${wkN(k*100)}% to kill it outright each use is in that`,n);
  if(!W)return n/land;if(land<1)W("÷ the share of uses that land",land*100,"%");W("= uses per kill",n/land);return n/land}
// SP: a use costs SP; natural regen is 1 + MaxSP/100 + INT/6 per 8s, + (INT − 120)/2 + 4 from INT 120 (roz.prontera.info), unless typed
// "SP Recovery +x%" from gear (Eggyra, Sohee, Merman Cards…) raises it by x%; a typed regen already has it
const spRecPct=()=>{const c=C();return c.bx?num(c.bx.spRec):0};
// worked out from Max SP, INT and SP Recovery gear; C().spRegen only pins a tick in tests (saves drop it, state.js)
const spRegen8=()=>{if(num(C().spRegen)>0)return num(C().spRegen);const i=statVal(C(),"int"),ms=Math.floor(num(cf("maxSp"))/100),ii=Math.floor(i/6),hi=i>=120?Math.floor((i-120)/2)+4:0;const r=1+ms+ii+hi;
  // Magnificat (a party Priest's): natural SP regen ×2
  const mg=typeof pbSum==="function"&&pbSum("pb_sp_regen2")>0?2:1,v=(spRecPct()?Math.floor(r*(1+spRecPct()/100)):r)*mg;
  WK&&wk("sp","Natural SP regen every 8 s",v,"",`1 + Max SP ${wkN(num(cf("maxSp")))} / 100 (${ms}) + INT ${i} / 6 (${ii})${hi?` + ${hi} for INT over 120`:""}${spRecPct()?`, × SP recovery +${spRecPct()}% from gear, round down`:""}${mg>1?", × 2 Magnificat":""}`);
  return v};
// HP: natural regen is floor(VIT/5) + max(1, floor(MaxHP/200)) per 6s (rAthena, not checked in game), unless typed;
// "HP Recovery +x%" from gear (Muka, Zombie, Wooden Golem, Merman Cards…) raises it by x%; a typed regen already has it
const hpRecPct=()=>{const c=C();return c.bx?num(c.bx.hpRec):0};
const hpRegen6=()=>{if(num(C().hpRegen6)>0)return num(C().hpRegen6);const r=Math.floor((statVal(C(),"vit")||0)/5)+Math.max(1,Math.floor(num(cf("maxHp"))/200));
  return hpRecPct()?Math.floor(r*(1+hpRecPct()/100)):r};
// gear "SP consumption +x%" (build mode) scales the SP each use costs
// Vitata Card's +25% counts when ticked; build mode counts it from the card's own line in your gear
const vitInGear=c=>cardInGear(c,[4053]);
const vitPct=()=>C().mode!=="build"&&CRD().vitata?num(CRD().spBonus):0;
// consumables' and buffs from others' lines the status window doesn't show (parseCons and PBUFF in build-ui.js): "SP consumption −x%" and HP / SP restored over time
// (only your own rows make them; summed once per change of those rows, as regen is asked for on every monster)
let CONS_SUM={k:null,v:{}};
const consSum=t=>{const c=C(),rows=ownRows(c),k=rows.map(r=>r.eff).join("\n");
  if(CONS_SUM.k!==k){const v={};rows.forEach(r=>parseCons(r.eff).lines.forEach(([x,,,n])=>v[x]=(v[x]||0)+num(n)));CONS_SUM={k,v}}return (CONS_SUM.v[t]||0)+pbSum(t)};
const spCostMul=()=>{const c=C();return Math.max(0,1+(c.bx?num(c.bx.spCost):0)/100+(SKFX?SKFX.spCost:0)/100+vitPct()/100+consSum("sp_cost_percent")/100+pbSum("pb_sp_cost")/100)};
// SP / HP per second from consumables such as Small Mana Potion (5% of Max SP every 5 s); like cards it keeps going when you're overweight
const consSPPerSec=()=>consSum("sp_regen")+consSum("sp_regen_pct")*num(cf("maxSp"))/100;
const consHPPerSec=()=>consSum("hp_regen")+consSum("hp_regen_pct")*num(cf("maxHp"))/100;
// Increase SP Recovery (Mage, Wizard, Sage; Skills card): every 10 s, Lv × (3 + 0.2% of Max SP) on top of natural regen (Zero's skill data)
const isrPer10=()=>{const l=skLv(C(),"increase-sp-recovery");return l>0?Math.floor(l*(3+num(cf("maxSp"))*0.002)):0};
// Increase HP Recovery (Swordsman, Knight, Crusader; Skills card): every 10 s, Lv × (5 + 0.2% of Max HP) on top of natural regen (Zero's skill data)
const ihrPer10=()=>{const l=skLv(C(),"increase-hp-recovery");return l>0?Math.floor(l*(5+num(cf("maxHp"))*0.002)):0};
// HP back per second: natural regen and Increase HP Recovery (stop when you're overweight) plus HP-over-time consumables, which keep going
// m: the monster in play, whose poison stops natural regen and Increase HP Recovery part of the time (poisonUp)
// gearPer10: gear's HP every 10 s (c.bx.hpPer10, build mode: the Recovery Stone (Middle)), alongside Increase HP Recovery's
const gearPer10=()=>num((C().bx||{}).hpPer10);
const hpRegenPerSec=(m=SG_MOB||calcMob())=>(hpRegen6()/6+(ihrPer10()+gearPer10())/10)*(1-poisonUp(m))+consHPPerSec();
// SP the attack itself costs per second (Spell Fist: its upkeep); defSP adds Energy Coat and Vitata's heals against the monster in play
// Guillotine Fist spends all your SP (Max SP each use), whatever SP cost cuts you have
// gear's SP cost for one skill (build mode, c.bx.spOf / spPctOf: Job Essences), when the name has it: flat SP, and % added to the others
const skSp=(name,o)=>Object.entries(o||{}).reduce((t,[k,v])=>String(name||"").toLowerCase().includes(k.toLowerCase())?t+num(v):t,0);
const skSpFlat=(name=C().a.name)=>skSp(name,(C().bx||{}).spOf),skSpPct=(name=C().a.name)=>skSp(name,(C().bx||{}).spPctOf);
const skillSPPerSec=()=>{const a=C().a,own=num(a.sp)>0?Math.max(0,num(a.sp)+skSpFlat()):0,fs=fsUsed()?num(fsRow()[0])/FS_USES:0,mul=Math.max(0,spCostMul()+skSpPct()/100),u=useSec(),dl=dlUpkeep(),cv=convSpPerSec();
  const v=(a.asura?num(cf("maxSp")):(own+fs)*mul)/u+dl+cv;
  if(WK){const s=(...q)=>wk("sp",...q);if(a.asura)s("Guillotine Fist spends all your SP: Max SP each use",num(cf("maxSp")));
    else{s(`SP a use (${a.name})`,own,"",skSpFlat()?`${num(a.sp)} ${skSpFlat()>0?"+":"−"} ${Math.abs(skSpFlat())} from gear`:"");if(fs)s("+ Foresight's own SP, spread over its 5 casts",fs);
      if(mul!==1)s("× SP cost from gear, cards and buffs",mul*100,"%")}
    s("÷ seconds per use",u,"s");if(dl)s("+ recasting Duple Light",dl,"/s");if(cv)s("+ recasting your weapon endow",cv,"/s");s("= SP your attack uses a second",v,"/s")}
  return v};
// HP you spend yourself per second: Martyr's Reckoning 9% of Max HP per attack, a.hpCost per use (Excruciating Palm)
const selfHpPerSec=()=>{const a=C().a;return a.mr?0.09*num(cf("maxHp"))/useSec():num(a.hpCost)/useSec()};
const spNeedPerSec=()=>{if(!WK)return isSF()?sgUpkeep()+defSP()+hsFullSP()*hsSustain():skillSPPerSec()+defSP();
  const s=(...q)=>wk("sp",...q),m=SG_MOB||calcMob();let v;
  if(isSF()){const up=sgUpkeep(),d=defSP(),hs=hsFullSP(),k=wkM(hsSustain);v=up+d+hs*k;s("Spell Fist upkeep and Double Bolt",up,"/s");if(d)s(`+ Energy Coat and Vitata Heals vs ${m.name}`,d,"/s");
    if(hs)s("+ Hindsight's bolts",hs*k,"/s",k<1?`it only fires ${wkN(k*100)}% as often: spare regen pays for it`:"")}
  else{const sk=skillSPPerSec(),d=defSP();v=sk+d;if(!d)return v;s(`+ Energy Coat and Vitata Heals vs ${m.name}`,d,"/s")}
  s("= SP use a second",v,"/s");return v};
// SP back per second: natural regen and Increase SP Recovery (stop when you're overweight) plus SP from cards and consumables, which keep going
const regenPerSec=(m=SG_MOB||calcMob())=>{const r8=spRegen8(),i10=isrPer10(),pz=poisonUp(m),cd=cardSPPerSec(),cs=consSPPerSec(),v=(r8/8+i10/10)*(1-pz)+cd+cs;
  if(WK){const s=(...q)=>wk("sp",...q);s("÷ 8 s",r8/8,"/s");if(i10)s("+ Increase SP Recovery every 10 s",i10/10,"/s",`${i10} every 10 s`);
    if(pz)s(`× the time you're not poisoned by ${m.name}`,(1-pz)*100,"%");if(cd)s("+ SP from cards (Dracula, Dark Priest, SP a kill)",cd,"/s");if(cs)s("+ SP from consumables",cs,"/s");s("= SP back a second",v,"/s")}
  return v};
// items per second when auto SP items are on (covers the gap); otherwise you rest, which stretches fight time
// the SP item is the one picked in HP & SP recovery items (Session tab) (spItemAmt: SP it restores, spItemPrice: what it costs)
// an SP item picked (not None) is drunk whenever the attack uses SP faster than regen brings it back; None means you rest
const itemsPerSec=()=>isSF()?sgItemsPerSec():spItemAmt()>0?Math.max(0,spNeedPerSec()-regenPerSec())/spItemAmt():0;
const restFactor=()=>{if(isSF())return 1;if(spItemAmt()>0)return 1;const need=spNeedPerSec(),r=regenPerSec();return need>r&&r>0?need/r:need>0&&r<=0?Infinity:1};
const rawFight=m=>{const u=usesPerKill(m),v=isFinite(u)?u*useSec()/targets():Infinity;
  if(WK){const s=(...q)=>wk("time",...q),a=C().a,basic=a.type==="auto"||a.type==="spellfist";s("Uses per kill",u,"","its own working is under Uses per kill");
    s(`× seconds ${basic?"per attack":"per cast"}`,useSec(),"s",basic?`your attack speed: 1 ÷ ${wkN(atkPerSec())} attacks a second (ASPD ${aspdEff()})`:`cast ${wkN(castEff())} s + delay ${wkN(delaySec())} s, or your attack interval ${wkN(1/atkPerSec())} s if that's longer`);
    if(targets()>1)s(`÷ ${targets()} monsters hit by each use`,targets());s("= time spent attacking",v,"s")}
  return v};
// raw: rawFight(m) when the caller already has it
const fightSec=(m,raw)=>{const f=healShare(m);if(f>=1){WK&&wk("time","Your Heals take all of your time: you can't keep up",Infinity);return Infinity}
  const r=raw??rawFight(m),rf=wkM(restFactor),v=r*rf/(1-f);
  if(WK){if(rf!==1)wk("time","× resting for SP",rf,"×",`your attack uses ${wkN(spNeedPerSec()*60)} SP a minute, regen brings back ${wkN(regenPerSec()*60)}: sitting makes up the rest`);
    if(f)wk("time","÷ the time left after your Vitata Heals",(1-f)*100,"%");if(rf!==1||f)wk("time","= fighting time, rests included",v,"s")}
  return v};
// damage taken: monster ATK through your DEF, its hit chance on you, a swing every interval times "swings reach you"
const defParts=()=>{const p=String(cf("defTxt")||"0").split("+").map(x=>parseFloat(x)||0);return {soft:p[0]||0,hard:p.slice(1).reduce((a,b)=>a+b,0)}};
// ---- crowds and poison (rAthena pre-renewal: conf/battle/battle.conf, status.cpp, skills/npc/poisonattack.cpp) ----
// possible rampage (monsters attacking you together): aggressive monsters, and ones that join a fight their kind is in (assist, data/mobskills.js), gang up:
// c.crowd of them (2 unless you change it; others 1). Each one swings at you, and from 3 at once FLEE drops 10% and DEF (gear and
// VIT) 5% per monster past 2
// A map can set its own count for every monster on it (Map planner: state.mobbed). RO Zero's maps are towns, fields and dungeons, and
// dungeons come in two kinds: normal ones, and room dungeons, one big map cut into small rooms (Labyrinth Forest 1F and 3F, 5×5 rooms;
// Sunken Ship's cabins), where the monsters crowd into the room you're in and several hit you together whatever they are. Room
// dungeons (ROOM_MAPS) start at ROOM_CROWD; other maps have no count of their own. MOBBED is the count for the map being worked out
// (withMobbed), null when it has none. ROOM_MAPS are the spawn maps with 8 or more warps back into the same map (room to room) in
// rAthena's warp scripts (npc/warps): Labyrinth Forest 1F 59 and 3F 57, Sunken Ship 1F 20 and 2F 10, Kunlun's Immortal's Chess
// Terrace 20, Sphinx B5F 8. Clock Tower 4F (5), Glast Heim Castle 1F, Sewer Tunnel 2F and Sphinx B3F (4) have only a few, and
// Labyrinth Forest 2F none. rAthena has no warps for Izlude Shipwreck, so it isn't known
const CROWD_D=2;
const ROOM_MAPS=["maz_d01","maz_d03","tre_d01","tre_d02","gon_d02","sp_d05"],ROOM_CROWD=3;
const isRoomMap=mp=>ROOM_MAPS.includes(mp);
const mobbedDef=mp=>isRoomMap(mp)?ROOM_CROWD:null;
const mobbedOf=mp=>{const v=(state.mobbed||{})[mp];return v!=null?Math.min(12,Math.max(1,Math.round(num(v)))):mobbedDef(mp)};
let MOBBED=null;
const withMobbed=(mp,fn)=>{const k=MOBBED;MOBBED=mp?mobbedOf(mp):null;try{return fn()}finally{MOBBED=k}};
const crowdN=m=>{if(MOBBED!=null&&m)return MOBBED;if(!m||!(m.agg||m.assist))return 1;const v=C().crowd;return v==null||v===""?CROWD_D:Math.max(1,num(v,1))};
const crowdFlee=n=>Math.max(0,1-0.1*Math.max(0,n-2));
const crowdDef=n=>Math.max(0,1-0.05*Math.max(0,n-2));
// dodge = 95 + your FLEE (less the crowd penalty) − the monster's "95% flee" value, 0–95%
const dodge=m=>m.flee95==null?null:Math.max(0,Math.min(95,95+sumStat(cf("fleeTxt"))*crowdFlee(crowdN(m))-m.flee95));
// Poison Attack (NPC_POISON, data/mobskills.js): a monster tries it on rate/10000 of its swings, then waits its delay; it hits at 120%
// of the monster's hit chance and poisons on 20% × skill level, less VIT % and (LUK + your Lv − its Lv) / 10 points. Poison lasts
// 60 s × (1 − 0.75% per VIT) − LUK / 10 s and a new one doesn't refresh it, so you're poisoned aD / (1 + aD) of the time (a: poisonings
// a second, D: seconds each). Poisoned: 2 + 1.5% of Max HP lost a second (it stops at 25% HP), no natural HP or SP regen, VIT DEF −25%
const POISON_S=60;
function poisonUp(m){const p=m&&m.poison;if(!p||m.atkMin==null)return 0;const c=C(),vit=Math.min(100,statVal(c,"vit")||0),luk=statVal(c,"luk")||0;
  const A=swingsOnYou(m),dg=dodge(m);if(!(A>0))return 0;
  const uses=crowdN(m)/(p[2]/1000+1/(A*p[1]/10000)),hit=Math.min(1,(dg==null?1:(100-dg)/100)*1.2);
  const ch=Math.max(0,0.2*p[0]*(1-vit/100)-(luk+num(c.baseLv)-num(m.lv))/1000),D=Math.max(0,POISON_S*(1-0.0075*vit)-luk/10),a=uses*hit*ch;
  return a*D/(1+a*D)}
const poisonHpPerSec=()=>2+Math.floor(num(cf("maxHp"))*3/200);
// one of its hits on you: its ATK (its average unless atk is given) through your hard and soft DEF (less the crowd's cut and poison), × takenMul
const mobHitDmg=(m,atk)=>{if(m.atkMin==null)return null;const {soft,hard}=defParts(),k=crowdDef(crowdN(m)),pz=poisonUp(m),s=soft*k*(1-0.25*pz),h=hard*k,tk=takenMul(m);
  const v=Math.max(1,((atk??(m.atkMin+m.atkMax)/2)*(4000+h)/(4000+10*h)-s)*tk);
  if(WK&&atk==null){const w=(...q)=>wk("hp",...q);w(m.atkMin===m.atkMax?`${m.name}'s ATK`:`${m.name}'s ATK (the middle of ${wkN(m.atkMin)}–${wkN(m.atkMax)})`,(m.atkMin+m.atkMax)/2);
    w(`× your DEF ${wkN(h)}: (4000 + DEF) / (4000 + 10 × DEF)`,(4000+h)/(4000+10*h),"×",k<1?`your gear DEF ${wkN(hard)}, −${wkN((1-k)*100)}% for the crowd`:"your gear DEF");
    w("− your VIT DEF",s,"",[k<1?`−${wkN((1-k)*100)}% for the crowd`:"",pz?`−25% while poisoned (${wkN(pz*100)}% of the time)`:""].filter(Boolean).join(", ")||"the status window's");
    if(tk!==1)w("× damage taken (cards, resistances, buffs)",tk,"×");w("= a hit on you (at least 1)",v)}
  return v};
// ---- damage per hit and hits to die (Monsters table, map list, Monster info): the same numbers the farming maths uses ----
// yourHit: one of your hits on m that lands: low, average and high where a hit can add damage by chance (hitRange: Duple Light, Spell
// Fist), else the one hit (with the left hand). crit: a crit's damage (× critMul, as useAvg counts it), null when the attack can't crit;
// critCh its chance; uses: uses per kill (the caller's, when it has it)
function yourHit(m,uses){const r=hitRange(m),one=dmgPerHit(m)+leftDmg(m),cr=critChance(m);
  return {lo:r?r.lo:one,avg:r?r.avg:one,hi:r?r.hi:one,crit:cr>0?Math.floor(one*critMul()):null,critCh:cr,uses:uses??usesPerKill(m)}}
// hits of d damage that take your Max HP to 0 (null with no Max HP or no damage)
const hitsToDie=(d,hp=num(cf("maxHp")))=>d>0&&hp>0?Math.ceil(hp/d-1e-9):null;
// a monster's skill that hits with ATK: "ATK x%" (and "× n hits") in the skill's text at the level it uses it (data/skills.js, the skill a
// player learns), else null: magic (monster MATK isn't in the data), and the monster-only skills, have no numbers
let SK_BY_NAME=null;
const skByName=n=>{if(!SK_BY_NAME){SK_BY_NAME={};for(const j in SKILLS)for(const t of SKILLS[j])for(const s of t.skills)SK_BY_NAME[String(s.name).trim().toLowerCase()]=s}
  return SK_BY_NAME[String(n||"").trim().toLowerCase()]||null};
const mskAtk=(sid,lv)=>{const s=skByName(typeof MOBSKILLNAME!=="undefined"&&MOBSKILLNAME[sid]),d=String(((s&&s.lv[lv-1])||[])[7]||"");
  const p=d.match(/(?:^|[^A-Za-z])ATK (\d+)%/),h=d.match(/×\s*(\d+)\s*hits/i);return p?{pct:+p[1],hits:h?+h[1]:1}:null};
// mobSkillHit: one use of that skill on you, from its average ATK through the same cuts as its normal attack: per hit, hits, and uses to die
function mobSkillHit(m,sid,lv){if(!m||m.atkMin==null)return null;const k=mskAtk(sid,lv);if(!k)return null;
  const per=mobHitDmg(m,(m.atkMin+m.atkMax)/2*k.pct/100);return {...k,per,die:hitsToDie(per*k.hits)}}
// mobHit: its normal attack on you at its lowest, average and highest ATK, and the hits that kill you from full HP (die: at its average,
// few: every hit its highest, many: its lowest). skill: its known ATK skill that kills you in the fewest uses ({name, lv, die}), if any.
// Null when its ATK isn't known
function mobHit(m){if(!m||m.atkMin==null)return null;const lo=mobHitDmg(m,m.atkMin),hi=mobHitDmg(m,m.atkMax??m.atkMin),avg=mobHitDmg(m);let skill=null;
  (m.skills||[]).forEach(([sid,,lv])=>{const x=mobSkillHit(m,sid,lv);if(x&&x.die!=null&&(!skill||x.die<skill.die))skill={name:MOBSKILLNAME[sid],lv,die:x.die,per:x.per,hits:x.hits}});
  return {lo,avg,hi,die:hitsToDie(avg),few:hitsToDie(hi),many:hitsToDie(lo),skill}}
// the warning colour for hits to die: 3 or fewer bad, 6 or fewer amber
const dieCls=n=>n==null?"":n<=3?"bad":n<=6?"warnc":"good";
// HP lost per minute: what the monster's hits take (after Energy Coat) less Hunter Fly and HP regen (hpRegenPerSec), already in defense().
// Ranged and magic attackers count the same hits: aggressive monsters and ones that walk up to you while you cast still reach you
// (× "swings reach you"). hpItemsPerMin is what HP items must cover: with Vitata your Heal casts cover it (paid in SP and time, see
// healsPerSec), so none; hpTakenPerMin is the damage before regen
// d: defense(m) when the caller already has it
const hpLossPerMin=(m,d=defense(m))=>{const v=d?d.hp*60:null;WK&&d&&wk("hp","= HP lost a minute (a second × 60)",v);return v};
const vitHeals=()=>cdOn("vitata")&&healHpEff()>0;
const hpItemsPerMin=(m,d=defense(m))=>d?vitHeals()?0:d.hp*60:null;
const hpTakenPerMin=(m,d=defense(m))=>d?(d.taken+d.psn+d.self)*60:null;
// pz: share of the time poisoned, psn: HP a minute it drains
const poisonOf=(m,d=defense(m))=>d?{pz:d.pz,psn:d.psn*60}:{pz:0,psn:0};
// ---- Sage: Spell Fist and Hindsight on basic attacks (bolt choice, Double Bolt, SP items; Energy Coat from ECO(), Vitata, Hunter Fly and Side Winder from CRD()) ----
// the attack picks which of the two are on: a.sf (Spell Fist, on unless false) and a.hs (Hindsight)
const SAGE_D={sfLv:10,boltLv:10,bolts:{Fire:true,Water:true,Wind:true},hsLv:10,dbOn:false,dbLv:5,fsOn:false};
const G=()=>{const c=C();if(!c.sage)c.sage={};for(const k in SAGE_D)if(c.sage[k]==null)c.sage[k]=JSON.parse(JSON.stringify(SAGE_D[k]));return c.sage};
const isSF=()=>C().a.type==="spellfist";
let HS_OVR=null; // Hindsight forced on/off while comparing
const withHs=(v,fn)=>{const k=HS_OVR;HS_OVR=v;try{return fn()}finally{HS_OVR=k}};
const hsOnNow=()=>HS_OVR!=null?HS_OVR:!!C().a.hs;
const sfOn=()=>C().a.sf!==false;
const sfBolts=()=>["Fire","Water","Wind"].filter(b=>G().bolts[b]&&(state.job!=="Sage"||!hasTree(C())||skLv(C(),SG_BOLT[b])>0));
// Spell Fist: Lv × 5% proc chance on each basic attack, hit or miss; damage in the bolt's element (checked in game)
const sfChance=()=>sfOn()?Math.min(10,Math.max(0,num(G().sfLv)))*5/100:0;
// Spell Fist %: 100 × bolt Lv + 100 × Spell Fist Lv. The bolt is worked out first at 100% (its MDEF steps included), then × that %
const sfPct=()=>100*Math.min(10,Math.max(1,num(G().boltLv,10)))+100*Math.min(10,Math.max(1,num(G().sfLv,10)));
// gear's bolt damage % of the element's bolt (Fire Bolt, Cold Bolt, Lightning Bolt: Sage's Essence), added to the skill damage %
// on Spell Fist and Hindsight procs; build mode only (bx.bolt), the typed Skill damage % box covers it otherwise
const boltPct=el=>num(((C().bx||{}).bolt||{})[el]);
const sfHit=(m,el)=>{const v=Math.floor(magicDmg(m,100,el,0,boltPct(el))*sfPct()/100);WK&&wk("dmg",`= Spell Fist: that × ${sfPct()}% (100 × bolt Lv + 100 × Spell Fist Lv), round down`,v,"","the Spell Fist bolt; each attack also lands its physical hit");return v};
const magicDmg=(m,pct,el,addMatk=0,addSkill=0)=>{const e=elemMult(m,el)/100;if(e<=0||pct<=0){WK&&wk("dmg",`Can't hurt it: ${el} vs ${m.el||"Neutral"} ${m.elv||1} is 0%`,0);return 0}return magicHit(m,pct,el,addMatk,addSkill)};
// Hindsight: Lv × 2% chance per attack to auto-cast a bolt at half its level (100% MATK per hit); costs 2/3 of the bolt's SP
const hsLvN=()=>Math.min(10,Math.max(0,num(G().hsLv)));
const hsChance=()=>hsOnNow()?hsLvN()*2/100:0;
const hsBoltLv=()=>Math.floor(hsLvN()/2);
const hsHit=(m,el)=>{const v=hsBoltLv()*magicDmg(m,100,el,0,boltPct(el));WK&&wk("dmg",`= Hindsight: that × ${hsBoltLv()} hits (a Lv ${hsBoltLv()} bolt)`,v);return v};
// the % one proc deals: Spell Fist's, or the Hindsight bolt's when Spell Fist is off
const sgPct=()=>sfOn()?sfPct():100*hsBoltLv();
const sgSpMult=()=>1+(cdOn("vitata")?num(CRD().spBonus):0)/100; // Vitata Card: +25% SP cost
const hsProcSP=()=>(10+2*hsBoltLv())*2/3*sgSpMult();
// Double Bolt (needs Hindsight): (30 + 10 × Lv)% chance the auto-cast bolt fires again; recast every 90 s for 35 + 5 × Lv SP
const dbLvN=()=>Math.min(5,Math.max(1,num(G().dbLv,5)));
const dbChance=()=>hsOnNow()&&G().dbOn?(30+10*dbLvN())/100:0;
// Spell Fist upkeep: 76 SP plus a bolt every 300 s
const sgUpkeep=()=>(sfOn()?(76+30)*sgSpMult()/300:0)+(hsOnNow()&&G().dbOn?(35+5*dbLvN())*sgSpMult()/90:0);
// Side Winder Card or the Double Attack Stone (the higher chance): a Spell Fist swing can hit twice, the bolt with it; Hindsight and
// card auto-casts still roll once (a double attack counts as one attack, as for Duple Light's orbs)
const daFactor=()=>1+Math.max(cdOn("daSF")?num(CRD().daPct)/100:0,daStoneCh());
// Hunter Fly Card: each physical attack has a 5% chance to restore 100 HP/s for 5 s (refreshes, doesn't stack). Basic attacks
// and Spell Fist swing at your ASPD, physical skills once per use; spells don't trigger it
const physAtkPerSec=()=>{const t=C().a.type;return t==="auto"||t==="spellfist"?atkPerSec():t==="phys"&&!C().a.falcon?1/useSec():0};
// copies worn: build mode counts them in the gear, status window mode the box (1–4) when ticked
const HUNTER_FLY=27266,DRACULA=27268;
const cardCopies=(id,on,n)=>C().mode==="build"?cardsInGear(C(),[id]):on?Math.min(4,Math.max(1,Math.round(num(n,1)))):0;
const hfCards=()=>cardCopies(HUNTER_FLY,CRD().hfOn,CRD().hfN),dracCards=()=>cardCopies(DRACULA,CRD().dracOn,CRD().dracN);
// k copies: each rolls on every attack until one procs, and the restore doesn't add up (not checked in game),
// so the effect runs 1 − (1 − p)^(k × attacks in its window) of the time
const procUptime=(p,k,n)=>1-Math.pow(1-p,k*n);
const hfHpPerSec=()=>{const k=hfCards();if(!k)return 0;return procUptime(num(CRD().hfPct)/100,k,physAtkPerSec()*5)*num(CRD().hfHp)};
// SP from cards, against the monster in play:
// Dracula Card: each physical or magic attack has a 10% chance to restore 20 SP/s for 7 s (refreshes, doesn't stack); copies as Hunter Fly
const dracSPPerSec=()=>{const cd=CRD(),k=dracCards();if(!k)return 0;const n=(isSF()||C().a.type==="auto"?atkPerSec():1/useSec())*7;return procUptime(num(cd.dracPct)/100,k,n)*num(cd.dracSp)};
// Dark Priest Card (Sage only): 1 SP each time a physical attack hits, so crits and hits that land
const dpSPPerSec=()=>{if(!cdOn("dpOn")||state.job!=="Sage")return 0;const r=physAtkPerSec();if(!r)return 0;const m=SG_MOB||calcMob();if(!m)return r;
  return r*withAtk(isSF()?BASIC:C().a,()=>{const cr=critChance(m),hc=hitChance(m)/100;return cr+(1-cr)*hc})};
// +5 SP per kill (Nereid, Tri-Joint… Cards) when a melee physical attack kills that race: counted over the time spent fighting it.
// Not with Spell Fist, where the killing blow is as likely to be the bolt
// The Recovery Stone (Lower): SP per kill of anything, any attack (c.bx.spKill, build mode). part: "card" or "stone" for one of them
const killSPPerSec=part=>{const c=C(),m=SG_MOB||calcMob(),t=c.a.type;if(!m)return 0;
  const card=part!=="stone"&&killSpOn().includes(m.race)&&!isSF()&&(t==="auto"||t==="phys")&&!isRangedHit()?5:0,sp=card+(part==="card"?0:num(c.bx&&c.bx.spKill));if(!sp)return 0;
  const f=wkM(rawFight,m);return isFinite(f)&&f>0?sp/f:0};
const cardSPPerSec=()=>dracSPPerSec()+dpSPPerSec()+killSPPerSec();
// Energy Coat: damage cut and SP per hit taken (% of Max SP) depend on how full your SP is
const EC_BANDS=[[30,3,"100–81%"],[24,2.5,"80–61%"],[18,2,"60–41%"],[12,1.5,"40–21%"],[6,1,"20–1%"]];
const hsFullSP=()=>atkPerSec()*hsChance()*hsProcSP();
const sgItemsOn=()=>!NO_ITEMS&&hsOnNow()&&spItemAmt()>0; // SP items go with Hindsight
// damage taken, any attack: Energy Coat (Mage, Wizard, Sage), HP back (Hunter Fly, HP regen, consumables) and Vitata's heals. Energy Coat's cut and SP per hit depend on
// how full your SP is: the fullest band your regen can hold after the attack's own SP, else where SP items keep it, else nearly empty
// NO_ITEMS: worked out as if you carry no SP items (Farm without items, see susKill)
let NO_ITEMS=false;
const itemsOnNow=()=>isSF()?sgItemsOn():!NO_ITEMS&&spItemAmt()>0;
// its hits that land on you per second: a swing every interval, times "swings reach you", less what you dodge
// swingsOnYou: one monster's swings that reach you a second; hitsOnYou: every monster on you, less what you dodge
const swingsOnYou=m=>!m||m.atkMin==null?0:Math.max(0,num(C().hitScale,1))/Math.max(.3,num(C().mobInterval,1.5));
const hitsOnYou=m=>{if(!m||m.atkMin==null)return 0;const dg=dodge(m);return crowdN(m)*swingsOnYou(m)*(dg==null?1:(100-dg)/100)};
function defense(m){
  const raw=mobHitDmg(m);if(raw==null)return null;const hits=hitsOnYou(m);
  const sf=isSF(),max=num(cf("maxSp")),ec=ecOn(),hpBack=hfHpPerSec()+hpRegenPerSec(m),regen=regenPerSec(m),up=sf?sgUpkeep():skillSPPerSec(),hs=sf?hsFullSP():0,spMul=sf?sgSpMult():spCostMul();
  // pz: share of the time you're poisoned, psn: HP a second it drains (Energy Coat doesn't cut it)
  const pz=poisonUp(m),psn=pz*poisonHpPerSec(),self=selfHpPerSec(); // self: HP your own attack spends
  const sh=hurtShare(m); // the share of hits that hurt: Guard and Kyrie Eleison from cards
  const band=i=>{const red=ec?EC_BANDS[i][0]:0,ecSP=ec?hits*EC_BANDS[i][1]/100*max:0,taken=raw*(1-red/100)*hits*sh,hp=Math.max(0,taken+psn+self-hpBack),cd=CRD(),healSP=cdOn("vitata")&&healHpEff()>0?hp/healHpEff()*num(cd.healSp)*(sf?spMul:Math.max(0,spMul+skSpPct("Heal")/100)):0;return {i,red,ecSP,healSP,hp,taken,pz,psn,self,label:ec?EC_BANDS[i][2]:""}};
  const cost=b=>up+b.ecSP+b.healSP;
  let b=null;for(let i=0;i<5;i++){const x=band(i);if(cost(x)+hs<=regen){b=x;break}}
  // fb: no band fits your regen, so SP items (or none) set it
  if(!b){const p=num(ECO().spPct,50);b={...(itemsOnNow()?band(p>80?0:p>60?1:p>40?2:p>20?3:4):band(4)),fb:true}}
  if(WK){const w=(...q)=>wk("hp",...q),dg=dodge(m);w("× its hits that land on you a second",hits,"",`${crowdN(m)>1?`${fmtP(crowdN(m))} monsters × `:""}${wkN(swingsOnYou(m))} swings a second${dg!=null?`, less the ${wkN(dg)}% you dodge`:""}`);
    if(sh<1)w("× hits that hurt you",sh*100,"%",[guardBlock(m)?`Clock Card's Guard blocks ${wkN(guardBlock(m)*100)}%`:"",kyrieShare(m)?`Amon Ra Card's Kyrie Eleison takes ${wkN(kyrieShare(m)*100)}%`:""].filter(Boolean).join(", "));
    if(b.red)w(`× Energy Coat at SP ${b.label}`,100-b.red,"%");w("= HP taken a second",b.taken);
    if(psn)w("+ poison",psn,"",`${wkN(poisonHpPerSec())} HP a second while poisoned, ${wkN(pz*100)}% of the time`);if(self)w("+ HP your own attack spends",self);
    w("− HP back a second",hpBack,"",`natural regen, Increase HP Recovery, gear and consumables${hfHpPerSec()?", Hunter Fly":""}`);w("= HP lost a second (not below 0)",b.hp)}
  return {...b,extra:b.ecSP+b.healSP};
}
// Vitata Card gives Heal Lv1, which you cast yourself rather than an automatic heal: each cast (no cast time, 0.3 s after-cast delay,
// or an attack's worth of time if that's longer) is time you aren't attacking. healShare is that share of your time; at 100% you can't keep up
const HEAL_DELAY=0.3;
const healSec=()=>Math.max(HEAL_DELAY,1/atkPerSec());
// HP one Vitata Heal gives you: the box, + "Heal received +x%" from consumables (Ale's Blessing)
// × heal received (consumables, Assumptio…) and × your Heal power from gear (c.bx.healPow: Recovery Skill Stone, the Heal Amount affix)
const healHpEff=()=>{const c=C(),bx=c.bx||{};return num(CRD().healHp)*(1+(consSum("heal_pct")+num(bx.healRecv))/100)*(1+num(bx.healPow)/100)};
const healsPerSec=m=>{if(!cdOn("vitata")||!(healHpEff()>0))return 0;const hp=(wkM(defense,m)||{}).hp;return hp>0?hp/healHpEff():0};
const healShare=m=>healsPerSec(m)*healSec();
let SG_MOB=null; // monster the SP balance is worked out against
const defSP=()=>{const m=SG_MOB||calcMob();const d=m?wkM(defense,m):null;return d?d.extra:0};
const sgItemsPerSec=()=>sgItemsOn()?Math.max(0,sgUpkeep()+defSP()+hsFullSP()-regenPerSec())/spItemAmt():0;
// without SP items, Hindsight only fires as often as spare regen pays for
const hsSustain=()=>{const f=hsFullSP();if(f<=0||sgItemsOn())return 1;return Math.max(0,Math.min(1,(regenPerSec()-sgUpkeep()-defSP())/f))};
// the basic attack under Spell Fist still deals its own physical hit: weapon element, size, DEF, HIT and crits, plus card auto-casts
const withAtk=(a,fn)=>{const c=C(),k=c.a;c.a=a;try{return fn()}finally{c.a=k}};
// da: the Double Attack factor, on the hit only: a double attack still counts as one attack, so procs (card auto-casts) roll once
const sfPhys=(m,da=1)=>withAtk(BASIC,()=>withEl(null,()=>useAvg(m,dmgPerHit(m)*da,procPerUse(m))));
const sfMagic=m=>{const el=atkEl();return sfChance()*sfHit(m,el)*daFactor()+hsChance()*hsSustain()*hsHit(m,el)*(1+dbChance())};
const sfPerAttack=m=>sfMagic(m)+sfPhys(m,daFactor());
// a hit that lands, low to high, where a basic attack can add damage by chance: Duple Light's orbs (low: the hit alone; high: the
// physical orb and the magic orb (DL_MAGIC of the time) both on top; the physical one rolls to hit again) and Spell Fist (low: the
// swing's physical hit; high: it plus the Spell Fist bolt, Lv × 5% of swings, and the Hindsight bolt, twice with Double Bolt).
// avg: each part by its chance (no crits, no misses). Null for any other attack: its hits are all the same
function hitRange(m){const c=C();
  if(isSF()){const el=atkEl(),ph=withAtk(BASIC,()=>withEl(null,()=>dmgPerHit(m))),sf=sfOn()?sfHit(m,el):0,hs=hsOnNow()&&hsLvN()?hsHit(m,el):0;
    if(!sf&&!hs)return null;const db=dbChance()>0?2:1;
    return {lo:ph,hi:ph+sf+hs*db,avg:ph+sfChance()*sf+hsChance()*hs*(1+dbChance()),parts:[["physical",ph],sf&&["Spell Fist",sf],hs&&["Hindsight",hs]].filter(Boolean)}}
  if(c.a.type!=="auto")return null;const d=dlParts(m);if(!d)return null;const base=dmgPerHit(m)+leftDmg(m);
  return {lo:base,hi:base+d.phys+d.mag,avg:base+d.phys*d.hc*DL_PHYS+d.mag*DL_MAGIC,parts:[["hit",base],["physical orb",d.phys],["magic orb",d.mag]]}}
// "1,234 (800–2,100)" for a hitRange, else the hit alone
const hitTxt=(m,plain)=>{const r=hitRange(m);return r?`${fmtN(r.avg)} (${fmtN(r.lo)}–${fmtN(r.hi)})`:plain};
// Hindsight vs none on the session's map, as a note in Sage options: the extra EXP and what the extra SP items cost per 1% (after the extra loot)
function hsCompare(){
  const g=G();if(!isSF()||!hsLvN()){g._note="";return}
  const mp=currentMap()||mobMap(calcMob());if(!mp||!MAPMOBS[mp]){g._note="";return}
  const L=lvExp(num(C().baseLv))||lvExp(62);const w=walkSec();
  const top=MAPMOBS[mp].filter(x=>!x.m.boss&&!isSkipped(x.m)&&!x.m.expUnknown&&x.m.atkMin!=null).sort((a,b)=>b.n-a.n)[0];const mm=top?top.m:null;
  const run=v=>withHs(v,()=>{const k=SG_MOB;SG_MOB=mm;try{return {r:mapStats(mp,w),items:sgItemsPerSec()}}finally{SG_MOB=k}});
  const on=run(true),off=run(false);if(!on.r||!off.r){g._note="";return}
  const costHr=(on.items-off.items)*3600*spItemPrice(),gain=(on.r.epm-off.r.epm)*60/L*100,net=costHr-(on.r.zg-off.r.zg),per=gain>0?net/gain:Infinity;
  g._note=`Hindsight on ${mapCode(mp)}: ${gain<=0?"no EXP gain":`+${gain.toFixed(2)}%/hr EXP, ${net<=0?"the extra loot pays for its SP items":`~${fmtN(per)} z per 1% EXP in SP items`}`}`;
}
// ---- Farm without items: can your own recovery keep up with what a monster or map costs you, with no HP or SP items? ----
// Per kill: the HP it takes off you while you fight it (its ATK through your DEF, its hits that get past your FLEE, Energy Coat's cut)
// against HP back over fight + walk (natural regen and Increase HP Recovery, HP-over-time consumables, Hunter Fly while you attack),
// and the SP your attack and Energy Coat use against SP back (natural regen and Increase SP Recovery, consumables, SP cards while you attack).
// Spare SP pays for Heal when HP falls short, spare HP for Indulge when SP falls short. The % is the share of what you use that comes back
// (the lower of HP and SP): green 100% and no kill takes half your Max HP, yellow 50% or more (you sit now and then), red below that or
// when one kill can take all your HP before regen catches up and you have no Heal
const skRowOf=(slug,lv)=>{for(const t of SKILLS[state.job]||[])for(const s of t.skills)if(s.slug===slug)return s.lv[Math.min(lv,s.lv.length)-1]||null;return null};
// Heal at level lv: (BaseLv + INT) / 5 × 3 × Lv + MATK, × Heal received % (consumables, buffs, gear c.bx.healRecv) × Heal power % (gear
// c.bx.healPow) (rAthena's renewal formula, not checked in game), SP from Zero's skill data (any job's tree that has Heal) × your SP cost.
// Your numbers, or o's (baseLv, int, matk: the Heal & potions tab's try boxes, which change nothing saved). base: before the bonuses
const healRow=lv=>skRowOf("heal",lv)||(()=>{for(const j in SKILLS)for(const t of SKILLS[j])for(const s of t.skills)if(s.slug==="heal")return s.lv[Math.min(lv,s.lv.length)-1]||null;return null})();
const healRecvPct=()=>consSum("heal_pct")+num((C().bx||{}).healRecv),healPowPct=()=>num((C().bx||{}).healPow);
const healSpMul=()=>Math.max(0,spCostMul()+skSpPct("Heal")/100);
function healAt(lv,o={}){const c=C(),bl=o.baseLv!=null?o.baseLv:num(c.baseLv),int=o.int!=null?o.int:(statVal(c,"int")||0),matk=o.matk!=null?o.matk:matkOf();
  const base=Math.floor((bl+int)/5)*3*lv+matk,r=healRow(lv),spBase=num(r?r[0]:10+3*lv),spMul=healSpMul(),sp=spBase*spMul;
  const hp=base*(1+healRecvPct()/100)*(1+healPowPct()/100);return {lv,base,hp,spBase,spMul,sp,per:sp>0?hp/sp:null}}
// Vitata Card's Heal Lv1: the Heal HP box on the Cards card (healHpEff: × Heal received and Heal power), its SP (the Heal SP box) × your SP cost
// with the card's +25% (spBonus), counted even while the card is off (on: it's in your gear, or ticked), so the Heal & potions tab can show it for any job
function vitataHeal(){const on=cdOn("vitata"),add=on?0:num(CRD().spBonus)/100,spMul=(isSF()?sgSpMult():healSpMul())+add,hp=healHpEff(),sp=num(CRD().healSp)*spMul;
  return {on,hp,sp,spMul,per:sp>0?hp/sp:null}}
// Heal (Acolyte, Priest, Monk, Crusader) at its learned level (healAt). Without it, Vitata's Heal Lv1 while the card is on. null: no Heal
function healOpt(){const lv=skLv(C(),"heal");
  if(lv>0){const h=healAt(lv);return {name:`Heal Lv${lv}`,hp:h.hp,sp:h.sp}}
  const v=vitataHeal();return v.on&&v.hp>0?{name:"Vitata's Heal Lv1",hp:v.hp,sp:v.sp}:null}
// Indulge (Sage) at its learned level: 10% of Max HP for (10 × Lv)% of that as SP, less the Lv SP it costs (the 10% is classic RO's,
// not checked in game). null: not learned, or it can't give SP back
function indulgeOpt(){const lv=skLv(C(),"indulge");if(!(lv>0))return null;const hp=num(cf("maxHp"))*0.1,r=skRowOf("indulge",lv),sp=hp*lv/10-num(r?r[0]:lv)*spCostMul();
  return sp>0?{name:`Indulge Lv${lv}`,hp,sp}:null}
// one kill of m with w seconds walking: HP and SP out and back, fight time F being the attacking alone (no resting or heals).
// burst: HP lost over the fight alone (regen and Hunter Fly during it taken off). raw: rawFight(m) worked out with SP items as they are, which
// is the same without them unless Spell Fist's Hindsight runs on SP items; d0: defense(m) likewise, the same unless SP items set Energy Coat's band
function susKill(m,w,raw,d0){const k=SG_MOB,ki=NO_ITEMS;SG_MOB=m;const same=raw!=null&&!(isSF()&&sgItemsOn());NO_ITEMS=true;try{
  // poison (poisonUp) drains HP over the whole kill, walking too, and stops natural regen part of the time
  const F=same?raw:rawFight(m);if(!isFinite(F))return null;const d=same&&d0!==undefined&&!(d0&&d0.fb&&ecOn())?d0:defense(m),T=F+w,hpBack=hpRegenPerSec(m),spBack=(spRegen8()/8+isrPer10()/10)*(1-poisonUp(m))+consSPPerSec();
  const hpOut=d?d.taken*F+d.psn*T:0,hf=hfHpPerSec()*F,spOut=(isSF()?sgUpkeep()*T+hsFullSP()*hsSustain()*F:skillSPPerSec()*F)+(d?d.ecSP*F:0);
  return {F,T,hpOut,hpIn:hf+hpBack*T,hf,spOut,spIn:cardSPPerSec()*F+spBack*T,card:cardSPPerSec()*F,hpBack,spBack,burst:Math.max(0,hpOut-hf-hpBack*F),known:!!d,dodge:dodge(m)}}
  finally{SG_MOB=k;NO_ITEMS=ki}}
// kills: [{k: susKill, n: spawns}] (a map's monsters, or one with n 1). Adds them up per kill, lets Heal and Indulge trade what's spare, and grades it
function susCalc(kills){const L=kills.filter(x=>x.k);if(!L.length)return null;const W=L.reduce((a,x)=>a+x.n,0),sum=f=>L.reduce((a,x)=>a+x.n*f(x.k),0)/W;
  const T=sum(k=>k.T),hpOut=sum(k=>k.hpOut),hpIn=sum(k=>k.hpIn),spOut=sum(k=>k.spOut),spIn=sum(k=>k.spIn),maxHp=num(cf("maxHp"));
  const h=healOpt(),ind=indulgeOpt();let hpS=hpIn-hpOut,spS=spIn-spOut,heals=0,inds=0;
  if(hpS<0&&h&&spS>0){heals=Math.min(-hpS/h.hp,spS/h.sp);hpS+=heals*h.hp;spS-=heals*h.sp}
  if(spS<0&&ind&&hpS>0){inds=Math.min(-spS/ind.sp,hpS/ind.hp);spS+=inds*ind.sp;hpS-=inds*ind.hp}
  const hpCov=hpOut>0?Math.max(0,1+Math.min(0,hpS)/hpOut):1,spCov=spOut>0?Math.max(0,1+Math.min(0,spS)/spOut):1,score=Math.min(hpCov,spCov)*100;
  // what's still short you sit out: seconds a kill, at your regen
  const hpBack=sum(k=>k.hpBack),spBack=sum(k=>k.spBack),rest=Math.max(hpS<0?(hpBack>0?-hpS/hpBack:Infinity):0,spS<0?(spBack>0?-spS/spBack:Infinity):0);
  const burst=h||!(maxHp>0)?0:Math.max(...L.map(x=>x.k.burst))/maxHp,known=L.every(x=>x.k.known);
  const cls=score>=99.95&&burst<0.5?"good":score>=50&&burst<1?"warnc":"bad";
  const pm=v=>v/T*60;
  return {mob:MOBBED,score,hpCov:hpCov*100,spCov:spCov*100,cls,label:cls==="good"?"keeps up":cls==="warnc"?"with rests":"needs items",burst,rest,known,T,
    hpOutM:pm(hpOut),hpInM:pm(hpIn),hfM:pm(sum(k=>k.hf)),spOutM:pm(spOut),spInM:pm(spIn),cardM:pm(sum(k=>k.card)),
    heal:h,healsM:pm(heals),healM:pm(heals*(h?h.hp:0)),ind,indsM:pm(inds),indM:pm(inds*(ind?ind.sp:0))}}
const susMob=(m,w)=>susCalc([{k:susKill(m,w),n:1}]);

// drop rate bonus % scales every drop chance
// ---- items skills use up (catalysts, arrows; data/consumables.js) and the zeny they cost ----
// price: the one you typed for the item (c.itemPrices, saved per job like the SP item price), else its NPC buy price, less Discount from NPCs
const CONS_ID={};Object.entries(CONSUM).forEach(([id,[n]])=>CONS_ID[n]=id);
const consName=id=>(CONSUM[id]||[])[0]||"#"+id;
const consNpc=id=>num((CONSUM[id]||[])[1]);
const consPrice=id=>{const v=(C().itemPrices||{})[id];return (v!=null&&v!==""?num(v):consNpc(id))*discMul()};
const consW=id=>num((CONSUM[id]||[])[2]);
// bows, instruments and whips fire arrows: one per basic attack, a.arrows per use of a skill. The arrow is the attack's element
const ARROW_WEAPONS=["Bow","Musical instrument","Whip"];
const ARROW_OF={Neutral:"Arrow",Fire:"Fire Arrow",Water:"Crystal Arrow",Earth:"Stone Arrow",Wind:"Arrow of Wind",Holy:"Silver Arrow",Shadow:"Arrow of Shadow",Ghost:"Immaterial Arrow",Poison:"Poison Arrow"};
const usesArrows=(a=C().a)=>ARROW_WEAPONS.includes(C().weapon)&&(a.type==="auto"||num(a.arrows)>0);
// [{id, qty}] one use of the attack takes
function useItems(a=C().a){const out=[],add=(name,qty)=>{const id=CONS_ID[name];if(id&&qty>0)out.push({id,qty})};
  (a.consumes||[]).forEach(x=>add(x.item,num(x.qty,1)));if(usesArrows(a))add(ARROW_OF[atkEl()]||"Arrow",a.type==="auto"?1:num(a.arrows));return out}
// zeny one use costs: its zeny (Mammonite) plus the items it uses up
const useZeny=()=>num(C().a.zeny)+useItems().reduce((t,x)=>t+x.qty*consPrice(x.id),0);
// support casts (traps, Stone Curse, Bomb: SUPPORT in game.js) for this job, and the items they take per kill at the casts per kill you typed.
// supShown: the ones to offer; with a skill tree only learned skills (or ones you already typed casts for)
const supOf=()=>SUPPORT.filter(s=>s.jobs.includes(state.job));
const supShown=()=>{const c=C();return supOf().filter(s=>!hasTree(c)||skLv(c,s.sk||s.key)>0||supCasts(s.key)>0)};
const supCasts=k=>Math.max(0,num((C().supCasts||{})[k]));
const supItemsKill=()=>supOf().flatMap(s=>s.items.map(([n,q])=>({id:CONS_ID[n],qty:q*supCasts(s.key)}))).filter(x=>x.id&&x.qty>0);
// zeny skills cost per kill: zeny per use × uses per kill, shared across monsters hit, plus support casts
const skillZeny=m=>{const sup=supItemsKill().reduce((t,x)=>t+x.qty*consPrice(x.id),0),z=useZeny();if(!z)return sup;const u=wkM(usesPerKill,m);return (isFinite(u)?z*u/targets():0)+sup};
// what the attack, support casts and ground buffs use up in an hour on one monster farmed on its own (fight + walk + selling trips):
// items [{id, n per hour, z zeny, w weight}], zeny per hour (items + skill zeny such as Mammonite) and weight per hour
function useHour(m,w){const r=mobRow(m,w);if(!r||!isFinite(r.tot)||!(r.tot>0))return null;const kph=3600/r.tot,per={};let skz=0;
  const add=(id,n)=>{if(n>0)per[id]=(per[id]||0)+n};
  withEl(r.el2,()=>{const u=usesPerKill(m);if(!isFinite(u))return;const uph=u/targets()*kph;useItems().forEach(x=>add(x.id,x.qty*uph));skz=num(C().a.zeny)*uph});
  supItemsKill().forEach(x=>add(x.id,x.qty*kph));fieldBuffs().forEach(f=>add(f.id,f.perHr));
  const items=Object.entries(per).map(([id,n])=>({id,n,z:n*consPrice(id),w:n*consW(id)}));
  return {kph,items,el:r.el2,skz,z:skz+items.reduce((t,x)=>t+x.z,0),w:items.reduce((t,x)=>t+x.w,0)}}
// Sage ground buffs you switched on (FIELD_ITEM in game.js): an item every 60 s × level, as zeny per hour like the ASPD potion
const fieldBuffs=()=>{const c=C();return Object.keys(FIELD_ITEM).filter(k=>(c.buffs||{})[k]&&skLv(c,k)>0).map(k=>({k,id:CONS_ID[FIELD_ITEM[k]],perHr:60/skLv(c,k)}))};
const fieldCostHr=()=>fieldBuffs().reduce((t,f)=>t+f.perHr*consPrice(f.id),0);
// ---- recovery items (data/recovery.js): HP and SP items priced per HP / SP ----
// per character (chars.<Job>.recovery): the HP and SP item you use (an item id; "none" = no item, the default, and an older save's "auto" becomes it;
// "custom" = the restores / costs boxes next to it) and your own min / max / weight / prices per item (overrides).
// Per account (state.recovery.discount, on by default): buy at the Discount price, since a Merchant on the account can buy for the others
const REC_D={hpItem:"none",spItem:"none",overrides:{}};
const REC=()=>{const c=C();if(!c.recovery||typeof c.recovery!=="object")c.recovery={};const r=c.recovery;for(const k in REC_D)if(r[k]==null||typeof r[k]!==typeof REC_D[k]||r[k]==="auto")r[k]=JSON.parse(JSON.stringify(REC_D[k]));return r};
const recDisc=()=>!state.recovery||state.recovery.discount!==false;
const REC_IDS=Object.keys(RECOVERY);
// HP / SP items restore more with a consumable such as Ale's Blessing (+20%), and with gear (c.bx.itemHp / itemSp: Recovery Stone,
// Subjugation Team and Expedition boots), HP items by its HP bonus and SP items by its SP one. id: the item, for Potion Research (Alchemist):
// "Potion effectiveness +5%" a level on HP recovery potions, as Zero's skill text says (the potions and slim potions, not herbs or food).
// Increase HP / SP Recovery only add regen in Zero (their text says nothing about items). recBonus: the parts, as [what, %]
const potResPct=id=>{const b=id&&RECOVERY[id];return b&&b.kind==="hp"&&/Potion$/.test(b.name)?5*skLv(C(),"potion-research"):0};
const recBonus=(k,id)=>{const bx=C().bx||{};return [["consumables",consSum("rec_item_pct")],["gear",num(k==="sp"?bx.itemSp:bx.itemHp)],["Potion Research",k==="hp"?potResPct(id):0]]};
const recMul=(k,id)=>1+recBonus(k,id).reduce((t,[,v])=>t+v,0)/100;
// an item that can be the HP (kind "hp") or SP item; a "both" item is either
const recFor=(id,kind)=>!!RECOVERY[id]&&(RECOVERY[id].kind===kind||RECOVERY[id].kind==="both");
// one item with your changes, as an HP or SP item (kind, for a "both" item): avg restored (min and max averaged, × recMul; a pct item: that % of
// your Max HP / SP, not raised by recMul, 0 while Max HP / SP isn't known), the price used (Discount or NPC price, else the player price; null = n/a),
// zeny per HP / SP and HP / SP per weight. The player price is what players pay (state.prices, the same as the Market tab and the details popup),
// else one typed here before they were shared, else the item's default. sp: the SP side of a "both" item, whose amounts are spMin / spMax
function recItem(id,kind){const b=RECOVERY[id];if(!b)return null;const o=REC().overrides[id]||{},v=k=>o[k]!=null?o[k]:b[k];
  const k=b.kind==="both"?(kind==="sp"?"sp":"hp"):b.kind,sp=b.kind==="both"&&k==="sp",pct=b.pct!=null?num(v("pct")):null;
  const min=pct!=null?Math.floor(num(cf(k==="hp"?"maxHp":"maxSp"))*pct/100):num(v(sp?"spMin":"min")),max=pct!=null?min:Math.max(min,num(v(sp?"spMax":"max")));
  const avg=pct!=null?min:(min+max)/2*recMul(k,id),w=num(v("w")),npc=v("npc"),disc=v("disc"),player=state.prices[id]>0?state.prices[id]:v("player");
  // the account's Discount: its measured price; else your own or the card's: the NPC price × (1 − Discount %)
  const src=npc!=null?(recDisc()&&disc!=null?"disc":"npc"):player!=null?"player":null,price=src==="npc"&&!recDisc()&&ownDisc()>0?Math.floor(npc*(1-ownDisc()/100)):src?{disc,npc,player}[src]:null;
  return {id,name:b.name,kind:k,sp,pct,min,max,avg,w,wOk:b.wOk!==false,aOk:b.aOk!==false,npc,disc,player,src,price,per:price!=null&&avg>0?price/avg:null,perW:w>0?avg/w:null,edited:Object.keys(o).length>0}}
// a "both" item is listed twice without a kind: as the HP item and as the SP item
const recItems=kind=>REC_IDS.flatMap(id=>(RECOVERY[id].kind==="both"?["hp","sp"]:[RECOVERY[id].kind]).filter(k=>!kind||k===kind).map(k=>recItem(id,k)));
// the Heal & potions tab's potion calculator: every HP (kind "hp") or SP item as recItem has it, so it matches the farming numbers, best first
// (sort "per": zeny per HP / SP, no price last; "perW": HP / SP per weight; "avg": the most restored). o.stat: also classic RO's +2% a point
// of VIT (HP items) / INT (SP items), added to the other bonuses (not checked in Zero, and the measured amounts may already hold the measuring
// Merchant's); o.vit / o.int: the stat to try, else your own. pct items (Yggdrasil) take no bonus, as in recItem
function potCalc(kind,o={}){const st=kind==="hp"?"vit":"int",sv=o[st]!=null?o[st]:(statVal(C(),st)||0),add=o.stat?2*sv:0;
  const rows=recItems(kind).map(x=>{if(!add||x.pct!=null)return {...x,statPct:0};const avg=(x.min+x.max)/2*(recMul(x.kind,x.id)+add/100);
    return {...x,statPct:add,avg,per:x.price!=null&&avg>0?x.price/avg:null,perW:x.w>0?avg/x.w:null}});
  const by=o.sort==="perW"?(a,b)=>(b.perW??-1)-(a.perW??-1):o.sort==="avg"?(a,b)=>b.avg-a.avg:(a,b)=>(a.per??Infinity)-(b.per??Infinity)||(b.perW??-1)-(a.perW??-1);
  return rows.sort((a,b)=>by(a,b)||a.name.localeCompare(b.name))}
// listed in the table and the HP / SP pickers: the popular items, else every item with "show all items" (per account), one you changed or the one picked
const recAll=()=>!!(state.recovery&&state.recovery.all);
const recShown=(x,picked)=>recAll()||!RECOVERY[x.id].more||x.edited||x.id===picked;
// the item in use: the one you picked (one with no price costs nothing here); null with "none"
function recPick(kind){const k=REC()[kind==="hp"?"hpItem":"spItem"];if(k==="none")return null;
  if(k==="custom"){const c=C(),hp=kind==="hp",avg=num(hp?c.itemHp:c.itemSp)*recMul(kind),price=num(hp?c.itemHpPrice:c.itemPrice)*discMul();
    return {id:"custom",name:`Custom ${kind.toUpperCase()} item`,kind,avg,price,per:avg>0?price/avg:null,custom:true}}
  return recFor(k,kind)?recItem(k,kind):null}
const spItemAmt=()=>{const p=recPick("sp");return p?num(p.avg):0};
const spItemPrice=()=>{const p=recPick("sp");return p?num(p.price):0};
// HP items to make up an HP loss per minute: items per hour (n), zeny per hour (z) and the item (p)
const hpHeal=hpm=>{const p=recPick("hp");if(!p||!(hpm>0)||!(p.avg>0))return {n:0,z:0,p};const n=hpm*60/p.avg;return {n,z:n*num(p.price),p}};
// SP your attack is short of per hour on a map (SP use less regen and cards), weighted by spawns and time like HP lost / min. It's what SP items
// would cover; they're only bought with "auto-use when needed" on (Sage: with Hindsight), else you rest
function mapSpShort(mp,w,el){let s=0,t=0;withMobbed(mp,()=>withEl(el,()=>(MAPMOBS[mp]||[]).forEach(({m,n})=>{if(m.boss||isSkipped(m)||m.expUnknown)return;const r=mobRow0(m,w);if(!isFinite(r.tot))return;
  const k=SG_MOB;SG_MOB=m;try{s+=n*r.tot*Math.max(0,spNeedPerSec()-regenPerSec())}finally{SG_MOB=k}t+=n*r.tot})));return t?s/t*3600:0}
// zeny per kill: the exported loot value (the database, NPC prices) scaled by your drop rate bonus. A drop you sell to players
// counts at the market price you typed instead: the loot value already holds its NPC price, so the market price adds only what
// it beats the NPC price by. Its chance is scaled by the drop bonus and the level penalty, capped at 100%
// the Server drop % box over 100%, "Item drop rate +x%" from gear in build mode (an event card's option) and drop rate from account
// buffs and consumables (Bubble Gum, Essential Package): they add up
const dropPct=()=>num(state.dropBonus)+num((C().bx||{}).drop)+consSum("drop");
const dropMul=()=>1+dropPct()/100;
// NPC sell price: the one you typed, else the database's (data/prices.js), else 0
const npcSell=id=>{const v=state.npcPrices[id];return v!=null&&v!==""?num(v):num(NPCSELL[id])};
// drop rate cut by level gap = monster Lv − your base Lv (official guide, roz.mygnjoy.com/en/intro/guide/11): "~ -19" no penalty,
// "-40 ~" 50% reduction. The guide gives nothing for −20 to −39 (pct null), so that band counts as no cut and is flagged as unknown
const DROP_PEN=[{min:-19,pct:0},{min:-39,pct:null},{min:-Infinity,pct:50}];
const dropGap=m=>m.lv>0&&num(C().baseLv)>0?m.lv-num(C().baseLv):null;
const dropBand=m=>{const g=dropGap(m);return g==null?DROP_PEN[0]:DROP_PEN.find(b=>g>=b.min)};
const dropPenalty=m=>dropBand(m).pct||0;
const penMul=m=>1-dropPenalty(m)/100;
// "drops −50% (Lv gap −45)" for the UI, or "" with no penalty
const penNote=m=>{const b=dropBand(m),g=String(dropGap(m)).replace("-","−");return b.pct?`drops −${b.pct}% (Lv gap ${g})`:b.pct===null?`drop penalty unknown (Lv gap ${g}), counted as none`:""};
// what an NPC actually pays you, with Overcharge (the game rounds down per item)
const npcPays=id=>Math.floor(npcSell(id)*ocMul());
const marketGain=id=>{const p=state.prices[id];return p>0?Math.max(0,p-npcPays(id)):0};
// auto-loot (in-game Looting tab): the item groups you pick up (data/itemtypes.js); a drop left on the ground earns nothing.
// The game can limit weapons and armor to ones with N+ random options; how often a drop rolls that many isn't known, so here they're all or nothing
const LOOT_GROUPS=[["w","Weapons"],["a","Armor"],["u","Consumable"],["c","Cards"],["e","Miscellaneous"],["o","Costume"]];
const looted0=g=>(state.autoLoot||{})[g]!==false;
const looted=id=>looted0(ITEMTYPE[id]||"e");
// the exported loot value holds every drop at the database's NPC price; when you leave some behind, the ones you loot are added up instead
const lootVal=m=>m.loot==null?0:(m.drops||[]).every(([id])=>looted(id))?m.loot:(m.drops||[]).reduce((a,[id,ch])=>looted(id)?a+num(NPCSELL[id])*ch/100:a,0);
// the guide doesn't give an order: chance × drop bonus × level penalty, then the 100% cap
const marketVal=m=>(m.drops||[]).reduce((a,[id,ch])=>{const g=looted(id)?marketGain(id):0;return g>0?a+g*Math.min(100,ch*dropMul()*penMul(m))/100:a},0);
// cards that give items on kills (build mode: the cards in your gear), at the reported chances, each copy adding its chance; the
// race ones only on that race. The drop bonus and level penalty aren't known to apply, so they don't. An item worth nothing known (no
// NPC price, no market price typed) adds nothing
const CARD_DROPS=[{id:4149,name:"Gargoyle",race:"Insect",items:[[12028,1]]},{id:4377,name:"Grove",race:"Formless",items:[[12063,0.5]]},
  {id:4196,name:"Marin",items:[[909,20],[7126,0.1]]},{id:4205,name:"Mimic",items:[[603,0.1]]},{id:4206,name:"Myst Case",items:[[644,0.3]]},
  {id:4256,name:"Orc Archer",race:"Demi-Human",items:[[12034,1]]},{id:4187,name:"Raydric Archer",race:"Demon",items:[[12030,1]]},
  {id:4219,name:"Sage Worm",items:[[717,0.3],[716,0.3],[715,0.3]]},{id:4190,name:"Wraith",race:"Undead",items:[[12027,1]]}];
const cardDropCards=(c=C())=>c.mode!=="build"?[]:CARD_DROPS.map(x=>({...x,n:cardsInGear(c,[x.id])})).filter(x=>x.n>0);
// [item id, chance %] a kill of m gives from them
const cardDrops=m=>cardDropCards().filter(x=>!x.race||m.race===x.race).flatMap(x=>x.items.map(([id,ch])=>[id,Math.min(100,ch*x.n)]));
const cardDropZ=m=>cardDrops(m).reduce((t,[id,ch])=>looted(id)?t+(num(NPCSELL[id])*ocMul()+marketGain(id))*ch/100:t,0);
const hasLoot=m=>m.loot!=null||marketVal(m)>0||cardDropZ(m)>0;
const zenyKill=m=>{const lv=lootVal(m),oc=ocMul(),dm=dropMul(),pm=penMul(m),mk=marketVal(m),cd=cardDropZ(m),v=lv*oc*dm*pm+mk+cd;
  if(WK){const s=(...q)=>wk("zeny",...q);s("NPC value of its drops",lv,"","each drop you loot: its chance × what an NPC pays; drops with no known rate count as nothing");
    if(oc!==1)s("× Overcharge",oc,"×");if(dm!==1)s("× your drop rate",dm,"×");if(pm!==1)s("× the level-gap drop penalty",pm,"×");if(mk)s("+ what players pay for the drops you sell to them",mk,"","at your Market prices, over the NPC price");
    if(cd)s("+ items cards give on kills",cd)}
  return v};
// one drop's share of zeny per kill (0 if you don't loot it); over all drops they add up to zenyKill, give or take the database's rounding
const dropZ=(m,id,ch)=>looted(id)?num(NPCSELL[id])*ocMul()*ch/100*dropMul()*penMul(m)+marketGain(id)*Math.min(100,ch*dropMul()*penMul(m))/100:0;

// ---- maps ----
// regions come from the roadmap (data/roadmap.js): one is out once its update's day has come, or after its update's month when the day
// isn't known. state.regions[id] holds your own call where it differs from that (true: closed, false: open)
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
// today as YYYY-MM-DD, local time; ROADMAP_TODAY (tests) stands in for it
const todayISO=()=>{if(typeof ROADMAP_TODAY==="string")return ROADMAP_TODAY;const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
// a half-year update (2027-H2) is out once its last month is over
const upHalf=u=>u.when[5]==="H";
const upOut=u=>upHalf(u)?todayISO().slice(0,7)>u.when.slice(0,5)+(u.when[6]==="1"?"06":"12"):u.when.length>7?todayISO()>=u.when:todayISO().slice(0,7)>u.when;
const upWhen=u=>upHalf(u)?`${u.when[6]==="1"?"1st":"2nd"} half ${u.when.slice(0,4)}`:`${u.when.length>7?+u.when.slice(8)+" ":""}${MONTHS[+u.when.slice(5,7)-1]} ${u.when.slice(0,4)}`;
// "out", "date not announced" (half a year) or "" (no countdown)
const upStatus=u=>upOut(u)?"out":upHalf(u)?"date not announced":"";
const REGIONS=ROADMAP.flatMap(u=>(u.regions||[]).map(r=>({...r,up:u,when:upWhen(u)})));
const regionOf=map=>REGIONS.find(r=>r.pre.some(p=>map.toLowerCase().startsWith(p)));
const regionClosed=r=>{const v=state.regions[r.id];return v==null?!upOut(r.up):!!v};
// clicking a region flips it; a call that matches the roadmap is dropped, so the region follows the roadmap again
const toggleRegion=id=>{const r=REGIONS.find(x=>x.id===id);if(!r)return;const c=!regionClosed(r);if(c===!upOut(r.up))delete state.regions[id];else state.regions[id]=c};
// the level cap now: the last update that's out with one
const capNow=()=>{let c=null;ROADMAP.forEach(u=>{if(u.cap&&upOut(u))c={...c,...u.cap}});return c};
const capTxt=c=>c?`Base ${c.base}${c.job?` / Job ${c.job}`:""}`:"";
// the update a closed map is waiting for ("Glast Heim update, Dec 2026"), or "" when it's closed by you or not on the roadmap
const mapArrives=mp=>{const r=regionOf(mp);return r&&!upOut(r.up)&&regionClosed(r)?`${r.up.name} update, ${r.when}`:""};
// a monster with no open map: the soonest update that opens one of its maps
const mobArrives=m=>{const rs=(SPAWN[m.id]||[]).map(([mp])=>regionOf(mp)).filter(r=>r&&!upOut(r.up)&&regionClosed(r));
  if(!rs.length)return "";const u=rs.reduce((a,r)=>r.up.when<a.when?r.up:a,rs[0].up);return `${u.name} update, ${upWhen(u)}`};
// map names: SPAWN and saves use source codes (sp_d05); data/maps.js has the in-game code and name (in_sphinx5 · Sphinx B5F) and other codes
const mapCode=mp=>(MAPNAMES[mp]||[])[0]||mp;
const mapName=mp=>(MAPNAMES[mp]||[])[1]||(isTown(mp)?TOWNS[mp]:"");
// towns (data/minimaps.js TOWNS, by code): no monsters, only in the Map card's picture, NPCs and ways out
const isTown=mp=>typeof TOWNS!=="undefined"&&Object.hasOwn(TOWNS,mp??"");
// a map in plain text, as players know it: its name, then its code in brackets (just the code when it has no name)
const mapLabel=mp=>mapName(mp)?`${mapName(mp)} (${mapCode(mp)})`:mapCode(mp);
// any code, or a name only one map has, back to the source code
const MAPALIAS={};{const byName={};Object.entries(MAPNAMES).forEach(([k,[g,n,...rest]])=>{[k,g,...rest].forEach(a=>MAPALIAS[a.toLowerCase()]=k);const l=n.toLowerCase();byName[l]=l in byName?null:k});
  Object.entries(byName).forEach(([n,k])=>{if(k&&!(n in MAPALIAS))MAPALIAS[n]=k})}
const mapKey=s=>{const t=String(s??"").trim().toLowerCase();return MAPALIAS[t]||t};
const isClosed=map=>{const r=regionOf(map);return (r&&regionClosed(r))||state.closed.some(c=>mapKey(c)===mapKey(map))};
// maps that need a base level to enter: below it they're left out of the EXP and Zeny Hunters and aren't a monster's open map
const MAP_MINLV={nrd_dun02:50};
const mapMinLv=mp=>MAP_MINLV[mapKey(mp)]||0;
const lvLocked=mp=>num(C().baseLv)<mapMinLv(mp);
const openMaps=m=>(SPAWN[m.id]||[]).filter(x=>!isClosed(x[0])&&!lvLocked(x[0])).sort((a,b)=>b[1]-a[1]);
// the EXP and Zeny Hunters' max sec / kill (state.maxSec, 60 by default, 0 for none): slower maps and monsters get a "too slow" badge and
// rank after all the others. rankRows ranks rows best first by score (sec / kill: r.secT, or 3600 / kills an hour)
const maxSecKill=()=>state.maxSec===""||state.maxSec==null?60:Math.max(0,num(state.maxSec));
const rankRows=(rows,score)=>{const lim=maxSecKill();rows.forEach(r=>{const t=r.secT!=null?r.secT:3600/r.kph;r.slow=lim>0&&!(t<=lim)});
  rows.sort((a,b)=>a.slow-b.slow||score(b)-score(a));rows.forEach((r,i)=>r.rank=i+1);return rows};
const slowPill=r=>r.slow?` <span class="pill down" title="Over your max ${maxSecKill()}s a kill (~${fmtN(r.secT!=null?r.secT:3600/r.kph)}s): ranked after the rest">too slow</span>`:"";
const lockPill=mp=>lvLocked(mp)?` <span class="pill down" title="Needs base Lv ${mapMinLv(mp)} to enter">Lv ${mapMinLv(mp)}+</span>`:"";
// monsters you skip (e.g. ones that stun you): left out of map averages, you walk past them
const isSkipped=m=>!!(state.skipMobs&&state.skipMobs.includes(m.id));
// the database has no EXP for some monsters yet (Mist, Isis, Anubis...): shown as "?" and left out of EXP averages
// a * marks EXP not confirmed in game (expUnsure)
const fmtExp=m=>m.expUnknown?"?":fmtN(m.exp)+(m.expUnsure?"*":"");
// a spawn count, or ? on a map the client doesn't list yet (SPAWN has [map, null] there: which monsters, from the data, but no count)
const spN=n=>n==null?"?":n;
const MAPMOBS={};
Object.entries(SPAWN).forEach(([id,arr])=>{const m=MOBS.find(x=>x.id===+id);if(!m)return;arr.forEach(([mp,n])=>{(MAPMOBS[mp]=MAPMOBS[mp]||[]).push({m,n})})});

// ---- tracker math ----
function cumulative(e,base){let total=0;for(let l=base;l<e.lv;l++)total+=lvExp(l,e.t)||100;return total+(e.pct/100)*(lvExp(e.lv,e.t)||100)}
// pausing: s.pauses=[{from,to}] (to missing while paused); paused time is left out of every rate, EXP gained is still counted
// EXP % lost on death: 10% at the server's death penalty (100%, 50% or 0%), halved by the Account Death Penalty Buff
const DEATH_RATES=[100,50,0];
const deathRate=()=>(DEATH_RATES.includes(+state.deathRate)?+state.deathRate:100)*((state.acctBuffs||{})["Account Death Penalty Buff"]?.5:1);
const diePct=()=>10*deathRate()/100;
const openPause=s=>(s.pauses||[]).find(p=>p.to==null);
const pausedMs=(s,a,b)=>(s.pauses||[]).reduce((x,p)=>x+Math.max(0,Math.min(b,p.to??Date.now())-Math.max(a,p.from)),0);
const activeH=(s,a,b)=>(b-a-pausedMs(s,a,b))/36e5;
// logging an entry after a pause started means you're back
const autoResume=(s,t)=>{const p=openPause(s);if(p&&t>=p.from)p.to=Math.max(p.from,t)};
// a death (entry.died: the EXP % it cost) isn't negative EXP/hr: the drop to that entry is given back, up to the penalty. With the
// Died button the entry before it is your EXP just before dying, so that pair adds nothing; a pasted death after EXP gained keeps the gain
const deathBack=(e,q,base)=>{if(!e.died)return 0;const pen=e.died/100*(lvExp(e.lv,e.t)||100),d=cumulative(e,base)-cumulative(q,base);return e.t-q.t<=6e4?Math.min(pen,Math.max(0,-d)):pen};
// EXP gained from es[i] to es[j] (sorted), with deaths given back; never below 0 across a death
function gained(es,i,j,base){let x=0;for(let k=i+1;k<=j;k++){const d=cumulative(es[k],base)-cumulative(es[k-1],base);x+=es[k].died?Math.max(0,d+deathBack(es[k],es[k-1],base)):d}return x}
function stats(s){
  const es=[...s.entries].sort((a,b)=>a.t-b.t);if(es.length<2)return null;
  // the recent rate runs from the newest entry at least a minute (unpaused) before the last, so a death logged a second after your EXP doesn't blow it up
  const base=es[0].lv,n=es.length-1,last=es[n],pi=es.slice(0,-1).map((e,i)=>i).reverse().find(i=>activeH(s,es[i].t,last.t)>=1/60)??n-1,prev=es[pi];const hrs=(a,b)=>activeH(s,a.t,b.t);
  if(hrs(es[0],last)<=0)return null;
  const avgRaw=gained(es,0,n,base)/hrs(es[0],last);const recRaw=hrs(prev,last)>0?gained(es,pi,n,base)/hrs(prev,last):0;const L=lvExp(last.lv,last.t)||100;
  return {es,last,prev,avgRaw,recRaw,avgPct:avgRaw/L*100,recPct:recRaw/L*100,L,recentMin:Math.round(hrs(prev,last)*60),spanMin:Math.round(hrs(es[0],last)*60),
    fullH:avgRaw>0?L/avgRaw:Infinity,nextH:avgRaw>0?L*(1-last.pct/100)/avgRaw:Infinity,deaths:es.filter(e=>e.died).length};
}
// pace and walking only make sense for sessions of the job you have selected (fight time uses its attack)
// a session's monsters are weighted by their spawn counts on the session's map: the one you picked (s.map), else the open map where most
// of them spawn (ties: more spawns)
const sessMobs=s=>s.mobIds.map(id=>MOBS.find(m=>m.id===id)).filter(Boolean);
// the open maps any of the session's monsters spawn on, best first: [map, how many of its monsters, their spawns]
const sessMaps=s=>{const k={},tot={};sessMobs(s).forEach(m=>openMaps(m).forEach(([mp,n])=>{k[mp]=(k[mp]||0)+1;tot[mp]=n==null||tot[mp]===null?null:(tot[mp]||0)+n}));
  return Object.keys(k).map(mp=>[mp,k[mp],tot[mp]]).sort((a,b)=>b[1]-a[1]||b[2]-a[2])};
const sessMapAuto=s=>(sessMaps(s)[0]||[])[0]||null;
// a map you picked counts while one of the session's monsters spawns there, even one marked as not open
const sessOn=(s,mp)=>sessMobs(s).some(m=>(SPAWN[m.id]||[]).some(x=>x[0]===mp));
// (or while it has no monsters: you picked the map, then took them all out to choose again)
const sessMap=s=>s.map&&(sessOn(s,s.map)||!s.mobIds.length&&MAPMOBS[s.map])?s.map:sessMapAuto(s);
// the monsters you hunt on a map, as the Map planner and EXP Hunter count them: not bosses or the ones you skip (all of them if that's none)
const mapHuntIds=mp=>{const all=MAPMOBS[mp]||[],h=all.filter(x=>!x.m.boss&&!isSkipped(x.m));return (h.length?h:all).map(x=>x.m.id)};
// the map a monster is farmed on: the session's map when it's one of the session's monsters and spawns there, else its best open map
const mobMap=m=>{if(!m)return "";const s=cur(),mp=s.mobIds.includes(m.id)?sessMap(s):null;if(mp&&(SPAWN[m.id]||[]).some(x=>x[0]===mp))return mp;
  const om=openMaps(m);return om.length?om[0][0]:""};
const spawnOn=(m,mp)=>((SPAWN[m.id]||[]).find(x=>x[0]===mp)||[])[1]||1;
// keep(m) drops monsters from the mix (and re-weights the rest); if it would drop all of them the full list is kept
function sessMix(s,keep){const mp=sessMap(s);let list=sessMobs(s).map(m=>({m,w:spawnOn(m,mp)}));const kn=list.filter(x=>!x.m.expUnknown);if(kn.length)list=kn;if(keep){const k=list.filter(x=>keep(x.m));if(k.length)list=k}
  const W=list.reduce((a,x)=>a+x.w,0);if(!W)return null;
  const avg=f=>list.reduce((a,x)=>a+x.w*f(x.m),0)/W;return {list,W,mp,avg}}
function pace0(s,same){
  // with this job's attack, monsters you can't hurt aren't being killed, so they're left out of the mix
  const st=stats(s);const mix=sessMix(s,same?m=>isFinite(bestFight(m)):null);if(!st||!mix||st.avgRaw<=0||!(mix.avg(m=>m.exp)>0))return null;
  const kph=st.avgRaw/withBonus(s,()=>mix.avg(m=>killExp(m,s)));const obs=3600/kph;const fight=same?mix.avg(bestFight):NaN;
  return {kph,obs,fight,walk:isFinite(fight)&&obs>=fight?obs-fight:null,mix,st};
}
// ---- a session's stats: the character as it was when you logged its entries (s.snap = {at, c}), so its fight time and the walking
// worked out from it don't move when you change gear or stats afterwards (that only changes fight time). A session saved before
// snapshots takes the stats you have when it's first worked out (est) ----
// (gear bonuses, bx, are worked out again from the gear lines or Build from gear when it's used; the other gear sets, their names and remembered gear aren't kept)
const charSnap=(c=C())=>{const o=JSON.parse(JSON.stringify(c));delete o.bx;delete o.gearEdit;if(o.build){delete o.build.alt;delete o.build.alts;delete o.build.loadouts;delete o.build.setName;delete o.build.mem}if(o.sage)delete o.sage._note;return o};
// A log with stats that change the session's fight time keeps the ones before in s.snapHist = [{t, c}] (oldest first; t: the newest entry
// they cover), so the part of the session logged with them keeps its fight time: lowering ATK or MATK and logging again doesn't make
// the walking of the hour before shrink. was: the entry times the session had before this log (the new entries take the new stats)
const SNAP_HIST_MAX=8;
const snapFight=(s,c)=>withSnap(c,()=>{const p=pace0(s,true);return p&&isFinite(p.fight)?p.fight:null});
const snapSession=(s,was)=>{if((s.job||state.job)!==state.job)return;was=Array.isArray(was)?was:[];const c=charSnap(),prev=s.snap,t=Math.max(-Infinity,...was);
  if(prev&&was.length>=2&&stats(s)&&JSON.stringify(prev.c)!==JSON.stringify(c)){const a=snapFight(s,prev.c),b=snapFight(s,c);
    if(a!=null&&(b==null||Math.abs(a-b)>1e-6)){const h=(s.snapHist||[]).filter(x=>x.t<t);h.push({t,c:prev.c});s.snapHist=h.slice(-SNAP_HIST_MAX)}}
  s.snap={at:Date.now(),c,bonus:num(state.bonus)}};
// sessions of this job with a pace and no snapshot yet take the stats you have now, after renderAll has worked everything out
const snapEst=()=>{let n=0;state.sessions.forEach(s=>{if(!s.snap&&(s.job||state.job)===state.job&&stats(s)){s.snap={at:Date.now(),c:charSnap(),est:true,bonus:num(state.bonus)};n++}});if(n)save()};
// the model with a copy of a session's snapshot swapped in: redoes what renderAll works out from it (not Hindsight auto: the snapshot
// keeps the choice it had), then puts yours back as it was. Unlike build-ui.js withChar it leaves the snapshot untouched
function withSnap(c,fn){const job=state.job,real=state.chars[job],k={SKFX,EFF,BUILD_LAST};state.chars[job]=JSON.parse(JSON.stringify(c));
  try{SKFX=skillEffects(C());sageFromTree(C());applyBuild();applyConsumables();return fn()}
  finally{state.chars[job]=real;SKFX=k.SKFX;EFF=k.EFF;BUILD_LAST=k.BUILD_LAST}}
// the Base EXP % (over 100) a session was logged with (s.snap.bonus, saved with its stats): the walking is the logged EXP ÷ EXP per kill, so
// raising Base EXP % afterwards (a Double EXP weekend: 100% to 200%) must not stretch the walking of what was logged before. Without a
// snapshot it's the one you have now. withBonus runs fn with it in state.bonus, then puts yours back
const snapBonus=s=>s&&s.snap&&Number.isFinite(s.snap.bonus)?s.snap.bonus:num(state.bonus);
function withBonus(s,fn){const k=state.bonus;state.bonus=snapBonus(s);try{return fn()}finally{state.bonus=k}}
// what the walking depends on besides the snapshot: the entries, pauses, monsters, party and the EXP bonus it was logged with
const calKey=s=>[s.snap?s.snap.at:0,...(s.snapHist||[]).map(x=>"h"+x.t),s.mobIds.join("."),sessMap(s),partyN(s),snapBonus(s),...s.entries.map(e=>`${e.t}:${e.lv}:${e.pct}:${e.died||0}`),...(s.pauses||[]).map(p=>`${p.from}-${p.to??""}`)].join("|");
// a session's pace with its own stats, worked out once and kept on it (s.walk = {key, sec, fight, kph}); null for another job's session
// Until a session has a snapshot (one saved before them) it follows your stats; renderAll then gives it one (snapEst)
function sessCal(s){if((s.job||state.job)!==state.job||!stats(s))return null;const key=calKey(s);if(s.walk&&s.walk.key===key)return s.walk;
  if(!s.snap){const p=pace0(s,true);return {key,sec:p&&p.walk!=null?p.walk:null,fight:p&&isFinite(p.fight)?p.fight:null,kph:p?p.kph:null}}
  const p=withSnap(s.snap.c,()=>pace0(s,true)),fight=p&&isFinite(p.fight)?histFight(s,p.fight):null;
  s.walk={key,sec:fight!=null&&p.obs>=fight?p.obs-fight:null,fight,kph:p?p.kph:null};return s.walk}
// the fight time across a session logged with more than one set of stats: each stretch between two entries takes the stats it was logged
// with, weighted by the EXP it gained (kills, as the monsters are the same)
function histFight(s,last){const H=s.snapHist||[];if(!H.length)return last;const es=[...s.entries].sort((a,b)=>a.t-b.t),base=es[0].lv,f=H.map(x=>snapFight(s,x.c));
  let g=0,x=0;for(let k=1;k<es.length;k++){const d=Math.max(0,gained(es,k-1,k,base)),i=H.findIndex(h=>es[k].t<=h.t),v=i>=0&&f[i]!=null?f[i]:last;g+=d;x+=d*v}
  return g>0?x/g:last}
function sessionPace(s){const same=(s.job||state.job)===state.job,p=pace0(s,false);if(!p)return null;
  const k=same?sessCal(s):null,mix=same?sessMix(s,m=>isFinite(bestFight(m))):p.mix;
  return k?{...p,kph:k.kph,obs:3600/k.kph,fight:k.fight??NaN,walk:k.sec,zk:mix.avg(zenyKill),mix,cal:true}:{...p,zk:mix.avg(zenyKill)}}
// the current session's walking time; without one, the first other session of this job that has one. s: the session it's calibrated from
const walkInfo=()=>{const c=cur();for(const s of [c,...state.sessions.filter(x=>x!==c)]){const k=sessCal(s);if(k&&k.sec!=null)return {sec:Math.max(1,k.sec),s}}return {sec:2,s:null}};
const walkSec=()=>walkInfo().sec;
// for tooltips: "walk calibrated from <session>" (with when its stats were taken), or why it's 2s
const walkSrcTxt=()=>{const {s}=walkInfo();return s?`walk calibrated from ${s.name}${s.snap&&s.snap.est?" (with the stats you had when it was first worked out)":s.snap?` (stats from ${fmtD(s.snap.at)} ${fmtT(s.snap.at)}${s.snapHist&&s.snapHist.length?`; the entries before keep the ${s.snapHist.length===1?"stats":s.snapHist.length+" sets of stats"} they were logged with`:""})`:""}`:"walk 2s until a session of this job has a pace"};
// job EXP needed for your current job level (Novice / 1st / 2nd job table)
const FIRST_JOBS=["Swordsman","Mage","Archer","Acolyte","Merchant","Thief"];
const jobTier=(job=state.job)=>job==="Novice"?"novice":FIRST_JOBS.includes(job)?"first":"second";
// each table has one entry per job level and the last level is the max (Novice Job Lv 10, per the official guide), so the max level needs nothing
const jobMax=(tier=jobTier())=>JOB_EXP[tier].length;
const jobNeed=()=>{const l=num(C().jobLv);const t=JOB_EXP[jobTier()];return l>=1&&l<t.length?t[l-1]:null};
// job EXP gained per active hour, in % of the newest entry's job level. With each entry's job level known (entryJobLvs) a level-up counts
// the job EXP it really took; without, a Job EXP % drop of 50+ is a level-up and a smaller one is EXP lost (a death) or a typo, so it counts
// as a loss and a mistyped entry cancels out with the next one instead of adding a whole level
function jobRate(s){
  const es=[...s.entries].filter(e=>e.jpct!=null).sort((a,b)=>a.t-b.t);if(es.length<2)return null;
  const t=JOB_EXP[jobTier(s.job||state.job)],jl=entryJobLvs(s),need=l=>l>=1&&l<t.length?t[l-1]:null;
  const cum=e=>{const l=jl.get(e);if(!need(l))return null;let x=0;for(let i=1;i<l;i++)x+=t[i-1];return x+need(l)*e.jpct/100};
  const L=need(jl.get(es[es.length-1]));
  let gain=0;for(let i=1;i<es.length;i++){const a=es[i-1],b=es[i],ca=cum(a),cb=cum(b);let d;
    if(L&&ca!=null&&cb!=null&&jl.get(b)>=jl.get(a))d=(cb-ca)/L*100;else{d=b.jpct-a.jpct;if(d<=-50)d+=100}gain+=d}
  const h=activeH(s,es[0].t,es[es.length-1].t);return h>0?{rate:gain/h,last:es[es.length-1].jpct,h}:null;
}
// each entry's job level (Map entry -> level), read across every session of the same job in time order, as they're one character:
// entries logged from the form keep the one you had; the rest follow from the nearest known one, a Job EXP % drop of 50+ being a level-up.
// With none saved at all, the newest entry of your current job is your current job level.
function entryJobLvs(s){
  const job=s.job||state.job,es=state.sessions.filter(x=>(x.job||state.job)===job).flatMap(x=>x.entries).sort((a,b)=>a.t-b.t);
  const jl=es.map(e=>e.jlv>0?e.jlv:null),up=(a,b)=>a&&b&&a.jpct-b.jpct>=50;
  if(es.length&&!jl.some(Boolean)&&job===state.job&&num(C().jobLv)>0)jl[es.length-1]=num(C().jobLv);
  let k=null,pj=null;es.forEach((e,i)=>{if(jl[i]==null&&k!=null)jl[i]=k+(e.jpct!=null&&up(pj,e)?1:0);if(jl[i]!=null)k=jl[i];if(e.jpct!=null)pj=e});
  k=null;let nj=null;for(let i=es.length-1;i>=0;i--){const e=es[i];if(jl[i]==null&&k!=null)jl[i]=Math.max(1,k-(e.jpct!=null&&up(e,nj)?1:0));if(jl[i]!=null)k=jl[i];if(e.jpct!=null)nj=e}
  return new Map(es.map((e,i)=>[e,jl[i]]))}
// ---- weight: at 70% of Max Weight HP and SP stop regenerating, at 90% you can't attack or use skills (official guide) ----
// selling isn't worked out: the weight numbers only say how soon your loot fills you to 70%, and kill times leave town trips out
const W_NOREGEN=0.7;
// weight picked up per kill: each drop you loot (auto loot) × its weight (data/weights.js) × its chance, with your drop bonus and the level-gap penalty
const dropW=(m,id,ch)=>looted(id)?(ITEMW[id]||0)*Math.min(100,ch*dropMul()*penMul(m))/100:0;
const weightKill=m=>(m.drops||[]).reduce((a,[id,ch])=>a+dropW(m,id,ch),0)+cardDrops(m).reduce((a,[id,ch])=>looted(id)?a+(ITEMW[id]||0)*ch/100:a,0);
// Max Weight (roz.prontera.info stat planner): 2000 + job bonus + 30 per STR point you put in (job, gear and buff STR don't count)
// + 200 per level of Enlarge Weight Limit (Merchant) and of Increase Capacity (taught by the KP shop's Gym Membership, kept forever)
const JOB_WEIGHT={Novice:0,Swordsman:800,Mage:200,Archer:600,Acolyte:400,Merchant:800,Thief:400,Knight:800,Crusader:800,Wizard:400,Sage:400,
  Hunter:700,Bard:600,Dancer:600,Priest:600,Monk:600,Blacksmith:1000,Alchemist:400,Assassin:400,Rogue:400};
const baseStr=c=>c.mode==="build"?num(buildOf(c).base.str):parseFloat(String((c.st||{}).str??"").split("+")[0]);
function maxWCalc(c=C()){const s=baseStr(c),jb=JOB_WEIGHT[state.job],lv=skLv(c,"enlarge-weight-limit")+Math.min(10,Math.max(0,num(c.gymLv)));
  return s>0&&jb!=null?{jb,total:2000+jb+30*s+200*lv}:null}
// the Max Weight in use: what you typed, else the one worked out above (0 = weight off)
const maxWt=(c=C())=>num(c.maxW)>0?num(c.maxW):(maxWCalc(c)||{total:0}).total;
const wOn=()=>maxWt()>0;
const wRoom=lim=>Math.max(0,maxWt()*lim-num(C().curW));
// one trip on this monster alone: the kills and minutes farming until your loot fills you to 70%
function tripInfo(m,w){const k=SG_MOB;SG_MOB=m;try{if(!wOn())return null;const wk=weightKill(m),tot=fightSec(m)+w;if(!(wk>0)||!isFinite(tot))return {wk,kills:Infinity};
  const kills=wRoom(W_NOREGEN)/wk;return {wk,kills,min:kills*tot/60}}finally{SG_MOB=k}}
// mobRow0 kept for one pass (rowPass: a renderAll or a tab opening): Where to farm, the Zeny Hunter and the Monsters table work out
// the same monsters many times over (a monster on several maps, each converter). Keyed by the monster and everything the model swaps
// for a while (withEl, withMobbed, Hindsight, NO_ITEMS, withSnap's character), and dropped when the pass ends
let ROW_MEMO=null;
const oid=(()=>{const ids=new WeakMap();let n=0;return o=>o==null?"-":ids.get(o)||(ids.set(o,++n),n)})();
function rowPass(fn){if(ROW_MEMO)return fn();ROW_MEMO=new WeakMap();try{return fn()}finally{ROW_MEMO=null}}
function mobRow0(m,w){if(!ROW_MEMO)return mobRow0x(m,w);
  const k=[w,EL_OVR,MOBBED,HS_OVR,NO_ITEMS,state.job,oid(C()),oid(SKFX),oid(EFF),oid(BUILD_LAST)].join("|");
  let mm=ROW_MEMO.get(m);if(!mm)ROW_MEMO.set(m,mm=new Map());let r=mm.get(k);if(!r)mm.set(k,r=mobRow0x(m,w));return r}
function mobRow0x(m,w){const kSG=SG_MOB;SG_MOB=m;try{return mobRow00(m,w)}finally{SG_MOB=kSG}}
function mobRow00(m,w){
  const raw=rawFight(m),sec=fightSec(m,raw),def=defense(m),tot=sec+w,epk=killExp(m),jpk=killJobExp(m),ok=isFinite(tot)&&tot>0;
  // zk: zeny per kill after what the skills use up; hc: SP items, ASPD potion and ground buffs per hour; zph: net zeny per hour
  // sph: SP items per hour (what huntCostHr counts)
  const zc=skillZeny(m),zk=zenyKill(m)-zc,sph=wkM(itemsPerSec)*3600,hc=sph*spItemPrice()+hourCostHr(),zph=ok?zk/tot*3600-hc:0,epm=ok?epk/tot*60:0,uses=wkM(usesPerKill,m);
  if(WK){wk("time","+ walking to the next one",w,"s",walkSrcTxt());wk("time","= time a kill",tot,"s");
    const tk=k=>wk(k,"Time a kill",tot,"s","fighting + walking: its own working is under Time a kill");
    tk("exp");wk("exp",ok?"= EXP a minute: EXP a kill ÷ time a kill × 60":"= no EXP: you can't kill it",epm);
    if(zc)wk("zeny","− what the attack uses up a kill",zc,"","catalysts, arrows, zeny skills, support casts");wk("zeny","= zeny a kill",zk);tk("zeny");
    if(ok){wk("zeny","Zeny an hour from loot",zk/tot*3600,"","zeny a kill ÷ time a kill × 3,600");if(sph)wk("zeny","− SP items an hour",sph*spItemPrice(),"",`${wkN(sph)} an hour × ${wkN(spItemPrice())} z`);
      if(hourCostHr())wk("zeny","− ASPD potion, ground buffs and weapon endows an hour",hourCostHr())}
    wk("zeny","= zeny an hour",zph)}
  // hit: your hit on it (yourHit), mob: its hits on you and the hits to die (mobHit)
  return {sec,tot,epm,epk,jpm:ok?jpk/tot*60:0,jpk,hitc:wkM(hitChance,m),mult:hitPctOf(m),uses,hit:wkM(yourHit,m,uses),mob:wkM(mobHit,m),dodge:dodge(m),hpm:hpLossPerMin(m,def),hpi:hpItemsPerMin(m,def),hpt:hpTakenPerMin(m,def),...poisonOf(m,def),zk,zc,hc,sph,zph,raw,def};
}
// map averages, weighted by spawn counts; monsters you can't hurt are skipped (you walk past them). With a possible rampage on the map
const mapStats0=(mp,w)=>withMobbed(mp,()=>mapStats00(mp,w));
function mapStats00(mp,w){
  const list=(MAPMOBS[mp]||[]).filter(x=>!x.m.boss&&!isSkipped(x.m));let N=0,n=0,exp=0,time=0,fight=0,z=0,zc=0,hc=0,spi=0,hp=0,hpi=0,hpt=0,pz=0,psn=0,hpN=0,wt=0;const skip=[],unk=[],sus=[];
  const R=WK?[]:null;// the monsters, for the working
  list.forEach(({m,n:c})=>{N+=c;if(m.expUnknown){unk.push(m.name);return}const r=wkM(mobRow0,m,w);if(!isFinite(r.sec)){skip.push(m.name);return}
    n+=c;R&&R.push({m,c,r});sus.push({k:wkM(susKill,m,w,r.raw,r.def),n:c});exp+=c*r.epk;time+=c*r.tot;fight+=c*r.sec;z+=c*r.zk;zc+=c*r.zc;hc+=c*r.hc*r.tot;spi+=c*r.sph*r.tot;wt+=c*weightKill(m);if(r.hpm!=null){hp+=c*r.hpm*r.tot;hpi+=c*r.hpi*r.tot;hpt+=c*r.hpt*r.tot;pz+=c*r.pz*r.tot;psn+=c*r.psn*r.tot;hpN+=c*r.tot}});
  if(!n)return null;
  // zg: zeny / hr after skill items and zeny; zph also takes off SP items, the ASPD potion and ground buffs (per monster, over the time spent on it)
  // healing (Recovery items): SP items (spHr a hour, spZ zeny) and HP items for the HP lost (hpHr, hpZ). zb: zeny / hr before healing, net: after it
  // weight: wk picked up a kill, wph an hour, trip the hours until it fills you to 70% (null with weight off or weightless drops)
  const zg=z/time*3600,hcHr=hc/time,hpm=hpN?hp/hpN:null,hpiM=hpN?hpi/hpN:null,spHr=spi/time,spZ=spHr*spItemPrice(),hh=hpHeal(hpiM),wk=wt/n,room=wOn()?wRoom(W_NOREGEN):0;
  if(R)mapWk(R,{n,exp,time,zg,hcHr,hpZ:hh.z,unk,skip,w});
  return {mp,N,epm:exp/time*60,secT:time/n,sec:fight/n,walk:w,epk:exp/n,zg,zph:zg-hcHr,zcost:zc/time*3600+hcHr,hpm,hpi:hpiM,hpt:hpN?hpt/hpN:null,pz:hpN?pz/hpN:0,psn:hpN?psn/hpN:0,skip:skip.length,skipNames:skip,unk:unk.length,unkNames:unk,
    spHr,spZ,hpHr:hh.n,hpZ:hh.z,heal:hh.z+spZ,zb:zg-hcHr+spZ,net:zg-hcHr-hh.z,wk,wph:wt/time*3600,trip:wk>0&&room>0?room/wk*(time/n)/3600:null,sus:susCalc(sus)};
}
// the working of a map's numbers (mapStats00): each monster you fight there, weighted by how many spawn
function mapWk(R,o){const t=(k,...q)=>wk(k,...q),each=(k,f)=>R.forEach(({m,c,r})=>t(k,`${m.name} × ${c} spawns`,...f(r))),out=k=>{
    if(o.unk.length)t(k,`Left out, no EXP data: ${o.unk.join(", ")}`,null);if(o.skip.length)t(k,`Left out, you can't hurt them: ${o.skip.join(", ")}`,null)};
  each("mtime",r=>[r.tot,"s",`${wkN(r.sec)} s fighting + ${wkN(o.w)} s walking`]);out("mtime");t("mtime","= the average kill: all their time ÷ "+fmtN(o.n)+" kills",o.time/o.n,"s");
  each("mexp",r=>[r.epk,"",`EXP a kill, ${wkN(r.tot)} s a kill`]);out("mexp");t("mexp","EXP of all those kills",o.exp);t("mexp","÷ their time",o.time,"s");t("mexp","= EXP a minute: their EXP ÷ their time × 60",o.exp/o.time*60);
  each("mzeny",r=>[r.zk,"",`zeny a kill after what the attack uses up, ${wkN(r.tot)} s a kill`]);out("mzeny");t("mzeny","Zeny an hour from their loot",o.zg,"","their zeny ÷ their time × 3,600");
  if(o.hcHr)t("mzeny","− SP items, ASPD potion, ground buffs and weapon endows an hour",o.hcHr);if(o.hpZ)t("mzeny","− HP items an hour for the HP you lose",o.hpZ);t("mzeny","= net zeny an hour",o.zg-o.hcHr-o.hpZ)}
// damage per second on a map's mix with one converter: each monster's DPS weighted by the time spent fighting it (the monsters
// mapStats counts). Null with Spell Fist (no single damage per use)
function mapDps(mp,w,el){return withEl(el,()=>withMobbed(mp,()=>{let d=0,t=0;
  (MAPMOBS[mp]||[]).filter(x=>!x.m.boss&&!isSkipped(x.m)&&!x.m.expUnknown).forEach(({m,n:c})=>{const r=mobRow0(m,w);if(!isFinite(r.sec))return;
    const v=dpsOf(m);if(v==null||!isFinite(v))return;d+=c*r.sec*v;t+=c*r.sec});return t?d/t:null}))}
// best converter per monster (by EXP/min) and one converter per map
function mobRow(m,w){let best=null;elOptions().forEach(el=>{const r=withEl(el,()=>mobRow0(m,w));r.el2=el;if(!best||r.epm>best.epm)best=r});return best}
function mapStats(mp,w){let best=null;elOptions().forEach(el=>{const r=withEl(el,()=>mapStats0(mp,w));if(r){r.el2=el;if(!best||r.epm>best.epm)best=r}});return best}
// fight time with the best converter or bolt, its SP balance against that monster (not the one you have picked)
const bestFight=m=>mobRow(m,0).sec;
const currentMap=()=>sessMap(cur());
// EXP/min for just the session's monsters (spawn-weighted, fight + walk), best converter like mapStats; the baseline for "Projected"
function sessEpm(s,w){const mix=sessMix(s);if(!mix)return null;let best=null;
  elOptions().forEach(el=>{const v=withEl(el,()=>{let e=0,t=0;mix.list.forEach(({m,w:c})=>{const r=mobRow0(m,w);if(!isFinite(r.sec))return;e+=c*r.epk;t+=c*r.tot});return t>0?e/t*60:0});if(best==null||v>best)best=v});
  return best||null}
// ---- real vs projected: each logged session of this job against what the EXP Hunter projects for it: kills / hr at the walking in
// use (w), with the session's own stats (s.snap), monsters and spawn weights, the converter or bolt that kills fastest ----
const PROJ={};
function sessProj(s,w){const c=sessCal(s);if(!c||!(c.kph>0))return null;const key=calKey(s)+"|"+w.toFixed(4),o=PROJ[s.id];if(o&&o.key===key)return o.v;
  const f=()=>{const mix=sessMix(s,m=>isFinite(bestFight(m)));if(!mix)return null;let best=null;
    elOptions().forEach(el=>{const t=withEl(el,()=>mix.list.reduce((a,{m,w:n})=>a+n*mobRow0(m,w).tot,0))/mix.W;if(isFinite(t)&&t>0&&(best==null||3600/t>best))best=3600/t});return best};
  const kph=s.snap?withSnap(s.snap.c,f):f(),v=kph?{real:c.kph,proj:kph,ratio:c.kph/kph}:null;PROJ[s.id]={key,v};return v}
const median=a=>{const b=[...a].sort((x,y)=>x-y),h=b.length>>1;return !b.length?null:b.length%2?b[h]:(b[h-1]+b[h])/2};
// k: the median of real ÷ projected over sessions longer than 60 min (n of them), which can calibrate the EXP Hunter (state.calOn);
// maps: per map, its sessions, their median ratio and a tooltip
function calInfo(w){const out={k:null,n:0,maps:{}},rs=[];
  state.sessions.forEach(s=>{const p=sessProj(s,w);if(!p)return;const st=stats(s),mp=sessMap(s);if(st.spanMin>60)rs.push(p.ratio);
    if(mp)(out.maps[mp]||(out.maps[mp]={list:[]})).list.push({s,st,...p})});
  out.k=median(rs);out.n=rs.length;
  for(const mp in out.maps){const m=out.maps[mp];m.ratio=median(m.list.map(x=>x.ratio));
    m.tip=m.list.map(x=>`${x.s.name} (${x.st.spanMin} min): ${fmtN(x.real)} kills/hr logged vs ${fmtN(x.proj)} projected = ${x.ratio.toFixed(2)}×`).join("\n")+"\nprojected with each session's own stats and the walking in use"}
  return out}
// the calibration on one EXP Hunter row: kills come k times as fast, so EXP / min, loot and weight per hour scale by k; HP and SP
// per hour and the hourly costs (SP items, the ASPD potion, ground buffs, HP items) don't
function calApply(r,k){const hc=r.zg-r.zph;r.epm*=k;r.secT/=k;r.zg*=k;r.zph=r.zg-hc;r.zb=r.zph+r.spZ;r.net=r.zph-r.hpZ;r.wph*=k;if(r.trip!=null)r.trip/=k;r.cal=k}


// ---- Zeny Hunter: maps and monsters ranked by net zeny per hour ----
// loot per hour (with your drop bonus, less skill costs such as Mammonite, catalysts and arrows) minus HP and SP items, the ASPD potion and ground buffs.
// Unlike the EXP rankings, monsters with no EXP in the data still count here: they drop loot all the same
// SP items per hour against a monster (spItemsHr), and the SP items, ASPD potion and ground buffs per hour (huntCostHr). The hunters add HP items
// for the HP lost (huntCosts: hpHr, hpZ, spHr, spZ, other, cost = all of them)
const spItemsHr=m=>{const k=SG_MOB;SG_MOB=m||null;try{return itemsPerSec()*3600}finally{SG_MOB=k}};
const huntCostHr=m=>spItemsHr(m)*spItemPrice()+hourCostHr();
// hpi: HP lost / min that HP items cover (hpItemsPerMin)
const huntCosts=(m,hpi)=>{const spHr=spItemsHr(m),spZ=spHr*spItemPrice(),other=hourCostHr(),hh=hpHeal(hpi);return {hpi,hpHr:hh.n,hpZ:hh.z,spHr,spZ,other,cost:hh.z+spZ+other}};
// the monsters you hunt on a map (in-game Monster tab): state.huntOff[map] lists the ones you pass by, set by hand in the Zeny Hunter.
// "Best-paying only" (state.huntAuto) picks for the maps you haven't set: monsters ranked by zeny per second (fight + walk), keeping as many
// as give the most net zeny/hr while still hunting at least minN spawns (the Zeny Hunter's "Min monsters on map"): a rare spawn is
// rarely waiting for you, and nothing here knows respawn times. Passing monsters by thins out your targets: the next one is about
// 1/√density away, so walking per kill grows by √(monsters you can hurt / ones you hunt)
// Or teleport past them, but only with a free teleport (a Creamy Card or the Teleport skill): Fly Wings cost too much to burn one
// on every landing, so without one you walk. Not on maps you've marked "no teleport" either (the database has no map flags).
// Each landing finds a hunted monster about hunted/all of the time, so a kill takes all/hunted − 1 extra jumps of state.teleSec
// seconds each. Each pick uses whichever of the two nets more.
const huntOffOf=mp=>(state.huntOff||{})[mp];
const noTele=mp=>(state.noTele||[]).includes(mp);
const creamyOn=()=>cdOn("creamy");
const canTele=()=>creamyOn()||skLv(C(),"teleport")>0;
const teleSec=()=>state.teleSec==null?1:num(state.teleSec);
// the Zeny Hunter's level filter: monsters outside its Lv range (state.huntMinLv / huntMaxLv, null = any), or with a drop level penalty
// when "Skip drop-penalty monsters" is on (state.huntNoPen), aren't ranked on their own and are passed by on a map, like ones you untick there
const huntLvOk=m=>(state.huntMinLv==null||m.lv>=state.huntMinLv)&&(state.huntMaxLv==null||m.lv<=state.huntMaxLv)&&!(state.huntNoPen&&dropPenalty(m)>0);
const huntMap0=(mp,w,minN=0)=>withMobbed(mp,()=>huntMap00(mp,w,minN));
function huntMap00(mp,w,minN){
  const list=(MAPMOBS[mp]||[]).filter(x=>!x.m.boss&&!isSkipped(x.m));const N=list.reduce((a,x)=>a+x.n,0);
  const rows=list.map(({m,n})=>({m,n,r:mobRow0(m,0)})),ok=rows.filter(x=>isFinite(x.r.sec)),skip=rows.filter(x=>!isFinite(x.r.sec)).map(x=>x.m.name);
  const all=ok.reduce((a,x)=>a+x.n,0);if(!all)return null;
  const at0=(h,n,walk,tele)=>{let time=0,z=0,exp=0,expT=0,hp=0,hpi=0,hpN=0,wt=0;
    h.forEach(({m,n:c,r})=>{const tot=r.sec+walk;time+=c*tot;z+=c*r.zk;wt+=c*weightKill(m);if(!m.expUnknown){exp+=c*r.epk;expT+=c*tot}if(r.hpm!=null){hp+=c*r.hpm*tot;hpi+=c*r.hpi*tot;hpN+=c*tot}});
    const top=h.reduce((a,x)=>!a||x.n>a.n?x:a,null),kph=n/time*3600,loot=z/time*3600,hc=huntCosts(top.m,hpN?hpi/hpN:null);
    return {mp,N,n,walk,tele,kph,secT:time/n,loot,...hc,hpm:hpN?hp/hpN:null,net:loot-hc.cost,zk:z/n,wk:wt/n,wph:wt/time*3600,epm:expT?exp/expT*60:null,skip:skip.length,skipNames:skip,
      earn:h.map(({m,n,r})=>({m,n,zk:r.zk})).sort((a,b)=>b.n*b.zk-a.n*a.zk)}};
  const at=h=>{const n=h.reduce((a,x)=>a+x.n,0);if(!n)return null;const walked=at0(h,n,w*Math.sqrt(all/n),0);
    if(n>=all||!canTele()||noTele(mp))return walked;const jumps=all/n-1,tp=at0(h,n,w+jumps*teleSec(),jumps);return tp.net>walked.net?tp:walked};
  // the ones the level filter lets you hunt; a map with none of them drops out. A pick of yours that hunts none of them falls back to the rest
  const lvOk=ok.filter(x=>huntLvOk(x.m)),off=huntOffOf(mp);let best;if(!lvOk.length)return null;
  if(off){best=at(lvOk.filter(x=>!off.includes(x.m.id)));if(best)best.manual=true}
  if(!best&&state.huntAuto){const rank=lvOk.slice().sort((a,b)=>b.r.zk/(b.r.sec+w)-a.r.zk/(a.r.sec+w));
    for(let k=1;k<=rank.length;k++){const r=at(rank.slice(0,k));if(r&&(r.n>=Math.min(minN,all)||k===rank.length)&&(!best||r.net>best.net))best=r}}
  if(!best)best=at(lvOk);
  if(!best)return null;
  // every monster you can hurt here, hunted or not, for the picker; lvOut: the level filter passes it by
  const on=new Set(best.earn.map(x=>x.m.id));best.mobs=ok.map(({m,n,r})=>({m,n,zk:r.zk,wk:weightKill(m),on:on.has(m.id),lvOut:!huntLvOk(m)})).sort((a,b)=>b.on-a.on||a.lvOut-b.lvOut||b.n*b.zk-a.n*a.zk);
  return best;
}
// one monster farmed on its own: its zeny per kill over fight + walk time. Both hunters also give the weight you pick up a kill (wk) and an hour (wph)
function huntMob0(m,w){const r=mobRow0(m,w);if(!isFinite(r.sec)||!(r.tot>0))return null;const loot=r.zk/r.tot*3600,hc=huntCosts(m,r.hpi),wk=weightKill(m);
  return {m,kph:3600/r.tot,secT:r.tot,loot,...hc,hpm:r.hpm,net:loot-hc.cost,zk:r.zk,wk,wph:wk*3600/r.tot,epm:m.expUnknown?null:r.epm}}
// best converter (or Spell Fist bolt) by net zeny rather than EXP
const bestBy=(fn,k)=>{let best=null;elOptions().forEach(el=>{const r=withEl(el,fn);if(r){r.el2=el;if(!best||r[k]>best[k])best=r}});return best};
const huntMap=(mp,w,minN)=>bestBy(()=>huntMap0(mp,w,minN),"net");
const huntMob=(m,w)=>bestBy(()=>huntMob0(m,w),"net");
