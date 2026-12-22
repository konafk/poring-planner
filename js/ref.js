// ---- EXP tables tab: base and job EXP per level, every base table the game has used and two of them side by side, party share.
// Formulas tab: the formulas the calculator uses (with your numbers), element and size tables ----
const yours=f=>{try{const v=f();return v==null||v===""||(typeof v==="number"&&!isFinite(v))?"–":v}catch(e){return "–"}};
// alts: the "Yours" values worked out with each other gear set (same rows, same order), each shown in a column of its own
function refFormulas(alts=[]){const vals=[],c=C(),m=calcMob(),ok=STATS.every(k=>statVal(c,k)!=null),d=ok?derived(c):null,lv=num(c.baseLv),ab=aspdBaseOf(c);
  const sv=k=>statVal(c,k),ranged=RANGED.includes(c.weapon),mn=m?` (${esc(m.name)})`:"",need=f=>m?f(m):null;
  const grp=t=>`<tr class="grp"><td colspan="${3+alts.length}">${t}</td></tr>`;
  // f is the formula, n an optional short note shown under it
  const R=(name,f,y,n)=>{const v=yours(y),k=vals.length;vals.push(v);
    return `<tr><td class="name">${name}</td><td class="f">${f}${n?`<div class="fn">${n}</div>`:""}</td><td>${v}</td>${alts.map(a=>{const x=a[k]??"–";return `<td${x!==v?' class="chg"':""}>${x}</td>`}).join("")}</tr>`};
  const html=grp("Status window")+
   R("Status ATK",ranged?"floor(BaseLv/4 + DEX + STR/5 + LUK/3)":"floor(BaseLv/4 + STR + DEX/5 + LUK/3)",()=>d&&d.atk,ranged?"bow, instrument, whip":"melee; ranged weapons swap STR and DEX")+
   R("Status MATK","floor(BaseLv/4) + INT + floor(INT/2) + floor(DEX/5) + floor(LUK/3)",()=>d&&d.matk)+
   R("HIT","175 + BaseLv + DEX + floor(LUK/3)",()=>d&&d.hit)+
   R("FLEE","100 + BaseLv + AGI + floor(LUK/5)",()=>d&&d.flee)+
   R("Soft DEF","floor(BaseLv/2) + floor(VIT/2 + AGI/5)",()=>d&&d.def)+
   R("Soft MDEF","floor(INT + BaseLv/4 + (DEX + VIT)/5)",()=>ok&&sv("int")!=null?Math.floor(sv("int")+lv/4+(sv("dex")+sv("vit"))/5):null)+
   R("CRIT","1 + LUK × 0.3 + BaseLv/100",()=>d&&d.crit.toFixed(1),"doubled with a katar")+
   R("ASPD1",`floor(job + weapon base − shield penalty − left weapon penalty + √(AGI²/2 + DEX²/${ranged?7:5}) / 4 + potion/skill value × AGI/200)`,()=>{if(!d||ab==null)return null;const sp=shieldPen(c);return `${ab}${sp?` − ${sp}`:""} + ${d.aspdTerm.toFixed(1)} → ${Math.floor(ab-sp+d.aspdTerm)} (${esc(c.weapon)})`},`shield penalty for ${esc(state.job)}: ${BUILD.SHIELD_ASPD[state.job]??"?"}; Assassin left weapon: dagger 10, one-handed sword or axe 12 (in the weapon base shown); potion/skill values: Concentration 4, Awakening 6, Berserk 9, Two-Hand / Spear Quicken and Adrenaline Rush 7 (6 from a party Blacksmith), Study 0.5 per level`)+
   // status-window mode: the typed ASPD already has gear in it; potions and buffs ticked here come on top (see applyConsumables)
   R("ASPD","floor(ASPD1 + (195 − ASPD1) × ASPD % + flat ASPD (gear, buffs, Agi Up Potion: its box, +1 until measured))",()=>{const agi=consItemsOf(c)["Agi Up Potion"]?` (Agi Up Potion: +${agiUpAspd()} assumed)`:"";
     return c.mode==="build"?`${aspdEff()}${agi}`:`${num(c.aspd,170)} (status window)${aspdEff()!==num(c.aspd,170)?` → ${aspdEff()} with potion / buffs`:""}${agi}`},"cap 190, 193 from base Lv 100; ASPD % includes attack delay reduction; the Agi Up Potion's amount isn't known, so it counts as the ASPD in its box (Consumables, ASPD potion)")+
   R("Max HP","floor((floor(job HP(BaseLv) × (1 + VIT/100)) + gear HP) × (1 + HP %))",()=>num(cf("maxHp"))>0?fmtN(num(cf("maxHp"))):null)+
   R("Max SP","floor((floor(job SP(BaseLv) × (1 + INT/100)) + gear SP) × (1 + SP %))",()=>num(cf("maxSp"))>0?fmtN(num(cf("maxSp"))):null)+
   grp("Speed")+
   R("Attacks per second","50 / (200 − ASPD)",()=>`${atkPerSec().toFixed(2)} at ASPD ${aspdEff()}`)+
   R("Variable cast time","cast × (1 − √((2 × DEX + INT) / 530)) × (1 − cast %)",()=>sv("dex")!=null?`× ${vctFactor().toFixed(3)}`:null,"none once 2 × DEX + INT ≥ 530")+
   R("Fixed cast time","(fixed cast − flat reduction) × (1 − fixed cast %)",()=>null)+
   R("Interrupted casts","cast takes (e^(λ × cast) − 1) / λ, λ = its hits landing on you per second",()=>noBreak()?"off: Phen / Bloody Butterfly":castEff()>castSec()+0.005?`${castSec().toFixed(2)} s → ${castEff().toFixed(2)} s`:null,"a hit restarts the cast; no SP is spent on it")+
   R("Time per skill use","max(cast time + max(after-cast delay × (1 − after-cast delay %), cooldown), 1 / attacks per second)",()=>`${useSec().toFixed(2)} s (${esc(c.a.name||"attack")})`)+
   R("Foresight (Sage)","the same with half the variable cast time, + max(Foresight's 1 s fixed cast, 1 / attacks per second) / 5",()=>fsUsed()?`${fsUseSec().toFixed(2)} s instead of ${plainUseSec().toFixed(2)} s`:null,"only when it saves time")+
   grp("Damage")+
   R("Weapon ATK",`weapon ATK × (1 + ${ranged?"DEX":"STR"}/200)`,()=>{const P=atkParts();return P.weapon?fmtN(P.weapon):null},"weapon ATK includes refine")+
   R("Physical damage","floor((((weapon ATK × size % + equipment ATK) × (post bonuses + ATK %) × element % + 2 × status ATK × Neutral %) × skill % + mastery ATK × Neutral %) × full bonuses × (1 + ranged/melee %) × (1 + skill damage %) × (4000 + DEF) / (4000 + 10 × DEF) − monster soft DEF)",()=>m&&c.a.type!=="magic"&&c.a.type!=="spellfist"?`${fmtN(dmgPerHit(m))} per hit${mn}`:null,"at least 1; skill damage % counts for skills only; ATK % isn't in the status window's ATK and isn't multiplied with the post bonuses; status ATK counts once for a skill while dual-wielding")+
   R("Dual wield (Assassin)","right hand × (50 + 10 × Righthand Mastery Lv)% + left hand × (30 + 10 × Lefthand Mastery Lv)%, each after DEF; the left hand uses its own weapon ATK, size and element with status ATK once",()=>m&&dualHit()?`${fmtN(dmgPerHit(m))} + ${fmtN(leftDmg(m))}${mn}`:null,"basic attacks only, skills use the right hand; Double Attack repeats the right hand; masteries count as Lv 5 without a skill tree")+
   R("Magic damage","floor((MATK × (1 + MATK %) × skill % × damage bonuses × (1 + skill damage %) × (1000 + MDEF) / (1000 + 10 × MDEF) − monster soft MDEF) × element %)",()=>m&&(c.a.type==="magic"||c.a.type==="spellfist")?`${fmtN(dmgPerHit(m))} per hit${mn}`:null,"at least 1")+
   R("Hit low – high (Duple Light, Spell Fist)","low: the hit alone; high: every proc on the same hit (Duple Light's physical and magic orbs; Spell Fist's bolt and Hindsight's); average: each proc × its chance",()=>{const r=m&&hitRange(m);return r?`${fmtN(r.avg)} average, ${fmtN(r.lo)}–${fmtN(r.hi)} (${r.parts.map(([n,v])=>`${n} ${fmtN(v)}`).join(" + ")})${mn}`:null},"a hit that lands, no crit; the Duple Light physical orb rolls to hit again (counted at its hit chance in the average), the magic orb comes 50% of the time, Spell Fist Lv × 5% of swings")+
   R("Damage bonuses","post: (1 + race %) × (1 + size %) × (1 + element %) × (1 + boss/normal %) × (1 + all %) × (1 + name bonus %) × (1 + vs normal monsters %) × (1 + my attack element %); full: (1 + extra damage %) × (1 + skill passives and buffs %)",()=>{if(!m)return null;const g=c.a.type==="magic"||c.a.type==="spellfist",b=bonusParts(m,g);return `post × ${b.post.toFixed(2)}, full × ${b.full.toFixed(2)}${mn}`},"bonuses in the same category add; name bonus only when the name matches; vs normal monsters not on bosses; magic also × (1 + gear magic % of the spell's element)")+
   R("Ignore DEF / MDEF","DEF × (1 − ignore %)",()=>{const d=ignOf("def",m),md=ignOf("mdef",m);return d||md?`${fmtP(d)}% / ${fmtP(md)}%${m?mn:""}`:null},"before the DEF factor; gear that ignores it for a race, size, element or boss / normal counts against that monster only")+
   R("Monster soft DEF","floor((monster Lv + VIT) / 2)",()=>need(x=>`${mobSoftDef(x)}${mn}`))+
   R("Monster soft MDEF","floor((monster Lv + INT) / 4)",()=>need(x=>`${mobSoftMdef(x)}${mn}`))+
   R("Hit chance","100 + HIT − monster's 100%-hit value",()=>need(x=>`${Math.round(hitChance(x))}%${mn}`),"5–100%; magic always hits")+
   R("Critical hit","chance = CRIT + gear CRIT vs its race − monster LUK × 0.2; damage × 1.4 × (1 + crit damage %)",()=>c.a.type==="auto"||c.a.critHalf?`${(critChance(m)*100).toFixed(1)}%${mn}`:null,"basic attacks, plus Cannon Spear (your CRIT), Focused Arrow Strike and Soul Destroyer (half your CRIT), which get half the crit damage %; always hits")+
   grp("Kill speed")+
   R("Uses per kill","whole hits until the damage reaches the monster's HP (each a hit, a crit × 1.4 or a miss) / share of uses that land",()=>need(x=>{const u=usesPerKill(x);return isFinite(u)?`${u.toFixed(1)}${mn}`:null}),"1,085 HP at 300 a hit: 4 hits, 3 if two crit; card auto-casts are averaged into each hit")+
   R("Damage per second","damage per use × hit chance × targets / seconds per use",()=>need(x=>{const v=dpsOf(x);return v==null?null:`${fmtN(Math.round(v))}${mn}`}))+
   R("Time per kill","uses per kill × seconds per use / targets",()=>need(x=>{const t=fightSec(x);return isFinite(t)?`${t.toFixed(1)} s${mn}`:null}),"longer when you stop to rest for SP")+
   grp("Defence and SP")+
   R("Dodge","95 + FLEE − monster's 95%-flee value",()=>need(x=>dodge(x)==null?null:`${Math.round(dodge(x))}%${mn}`),"0–95%")+
   R("Damage taken","(monster ATK × (4000 + hard DEF) / (4000 + 10 × hard DEF) − soft DEF) × (1 + race %) × (1 + size %) × (1 + element %) × (1 + boss/normal %)",()=>need(x=>mobHitDmg(x)==null?null:`${fmtN(mobHitDmg(x))} per hit${mn}`),"% is your damage taken from its race, size, element and boss/normal, each cut counting down to −70% at most; at least 1")+
   R("Hits to die","ceil(Max HP / damage taken per hit), at its average, highest and lowest ATK; a skill that hits with ATK: its average ATK × the skill's ATK % (× hits) through the same cuts",()=>need(x=>{const h=mobHit(x);return h&&h.die!=null?`${h.die} (${h.few}${h.many!==h.few?`–${h.many}`:""})${h.skill&&h.skill.die<h.die?`, ${h.skill.name} ${h.skill.die}`:""}${mn}`:null}),"from full HP; ? in the tables when its ATK isn't known")+
   R("Monsters on you","aggressive or assisting: the number you set (2), else 1; from 3, FLEE × (1 − 10% × (n − 2)) and DEF × (1 − 5% × (n − 2))",()=>need(x=>`${fmtP(crowdN(x))} at once${crowdN(x)>2?`, FLEE −${Math.round((1-crowdFlee(crowdN(x)))*100)}%, DEF −${Math.round((1-crowdDef(crowdN(x)))*100)}%`:""}${mn}`),"each one swings at you")+
   R("Poison","poisonings a second a = monsters × 1 / (delay + 1 / (swings × rate)) × hit × 120% × (20% × Lv × (1 − VIT %) − (LUK + Lv gap) / 10 points); poisoned aD / (1 + aD) of the time, D = 60 s × (1 − 0.75% × VIT) − LUK / 10 s",()=>need(x=>x.poison?`${Math.round(poisonUp(x)*100)}% of the time, ${fmtN(poisonHpPerSec())} HP/s${mn}`:null),"2 + 1.5% of Max HP a second (not below 25%), no natural HP / SP regen, VIT DEF −25%; rAthena pre-renewal")+
   R("Perfect Dodge","1 + floor(LUK/10) + gear Perfect Dodge",()=>sv("luk")!=null?`${1+Math.floor(sv("luk")/10)} + gear`:null,"physical attacks only; counts up to 70 at most")+
   R("HP regen","floor(VIT/5) + max(1, floor(Max HP/200)) every 6 s, × (1 + HP Recovery %)",()=>`${fmtN(hpRegen6())} / 6 s`,"standing still; none at 70% weight or more")+
   R("Increase HP Recovery","floor(Lv × (5 + 0.2% of Max HP)) every 10 s, on top of natural regen",()=>ihrPer10()?`${fmtN(ihrPer10())} / 10 s`:null,"Swordsman, Knight, Crusader; none at 70% weight or more")+
   R("SP regen","1 + floor(Max SP/100) + floor(INT/6) every 8 s; from INT 120 also + floor((INT − 120)/2) + 4",()=>`${fmtN(spRegen8())} / 8 s`,"none at 70% weight or more")+
   R("Increase SP Recovery","floor(Lv × (3 + 0.2% of Max SP)) every 10 s, on top of natural regen",()=>isrPer10()?`${fmtN(isrPer10())} / 10 s`:null,"Mage, Wizard, Sage; none at 70% weight or more")+
   R("Overcharge / Discount","sell = floor(NPC price × (1 + Overcharge %)); buy = NPC price × (1 − Discount %)",()=>{const o=skRate("overcharge"),d=discPct();return o||d?`+${o}% / −${d}%`:null},"Lv 1–10: 7, 9, 11, 13, 15, 17, 19, 21, 23, 24%")+
   R("Max Weight","2000 + job bonus + 30 × STR + 200 × (Enlarge Weight Limit Lv + Increase Capacity Lv)",()=>{const w=maxWCalc(c),t=num(c.maxW);return w?`${fmtN(w.total)} (job +${w.jb})${t>0&&t!==w.total?` · using your ${fmtN(t)}`:""}`:t>0?`using your ${fmtN(t)}`:null},"only STR points you put in count, not job, gear or buff STR; Increase Capacity comes from the KP shop's Gym Membership")+
   R("Weight","kills to 70% = (Max Weight × 70% − weight now) / weight per kill",()=>{if(!wOn())return "type your Max Weight";const t=m&&tripInfo(m,walkSec());return t&&t.wk>0?(isFinite(t.kills)&&t.kills>=1?`${fmtN(Math.floor(t.kills))} kills to 70%${mn}`:"already at 70%"):`${fmtN(num(c.curW))} / ${fmtN(maxWt(c))}`},"at 70% weight HP and SP don't regenerate; at 90% you can't attack or use skills")+
   grp("EXP")+
   R("Even Share party","share = floor(monster EXP × (100% + 10% × (members − 1), at most 130%) / members)",()=>`${100+partyBonus()}% ÷ ${partyN()} = ${partyPct()}% each`,"same map, within 15 base levels; the game splits by damage dealt, so a kill can be 1 EXP off")+
   R("Base EXP per kill","floor(share of base EXP × (1 + gear EXP % + gear EXP % vs its race + (Server EXP − 100%) + account buff and consumable EXP %))",()=>need(x=>`${fmtN(killExp(x))}${mn}`),"bonuses add up, they don't multiply; Server EXP is the server's rate (basic 100% plus events), and the Account EXP Buff, Essential Package, Growth Elixir and Inn Buff are ticked in Consumables")+
   R("Job EXP per kill","floor(share of job EXP × (1 + gear EXP % + gear EXP % vs its race + (Server EXP − 100%) + account buff and consumable Job EXP %))",()=>need(x=>`${fmtN(killJobExp(x))}${mn}`),"the same Server EXP and buffs as base EXP: every EXP buff counts for both")+
   R("EXP / hour","EXP per kill × 3600 / (fight seconds + walking seconds)",()=>null)+
   grp("Loot")+
   R("Drop level penalty","gap = monster Lv − base Lv",()=>need(x=>dropGap(x)==null?null:`gap ${String(dropGap(x)).replace("-","−")}: ${penNote(x)||"no penalty"}${mn}`),"−19 or more: none; −40 or less: drops −50%; −20 to −39 isn't in the official guide, so none is counted")+
   R("Zeny per kill","loot value × (1 + drop bonus %) × (1 − level penalty %) + Σ (player price − NPC price) × min(100%, chance × (1 + drop bonus %) × (1 − level penalty %))",()=>need(x=>`${fmtN(zenyKill(x))} z${mn}`),"Σ over drops you price; with an auto-loot group unticked, only drops you loot count")+
   R("Skill items per hour","(items per use × price + zeny per use) × uses per kill ÷ monsters hit × kills/hr + support casts per kill × items × price × kills/hr + ground buffs: 3600 ÷ (60 s × Lv) casts/hr × price",()=>need(x=>{const h=useHour(x,walkSec());return h?`${fmtN(h.z)} z/hr${mn}`:"–"}),"taken off every zeny/hr with SP items and the ASPD potion; price = yours, else the NPC price, less Discount")+
   R("Walking past skipped monsters (by zeny)","walking per kill × √(spawns you can hurt / spawns you hunt)",()=>`${walkSec().toFixed(1)}s with every monster hunted`,"the nearest target is about 1 / √density away")+
   R("Teleporting past skipped monsters (by zeny)","extra teleports per kill = spawns you can hurt / spawns you hunt − 1",()=>canTele()?`${teleSec()}s per teleport (${creamyOn()?"Creamy Card":"Teleport skill"})`:"off: no Creamy Card or Teleport skill, so you walk","only with a free teleport, never Fly Wings; \"no teleport\" maps only walk");
  return {html,vals}}
// Even Share by party size, with your base and job EXP per kill of the picked monster for each size
function renderPartyTable(m){const s=cur(),n0=partyN(s),known=m&&!m.expUnknown,sz=n=>({...s,partyN:n});
  $("refPartyNote").textContent=known?`per ${m.name} with your EXP bonuses`:"pick a monster to see your EXP per kill";
  $("refPartyTable").tHead.innerHTML=`<tr><th>Members</th><th>Party total</th><th>Each</th>${known?"<th>Base EXP</th><th>Job EXP</th>":""}</tr>`;
  $("refPartyTable").tBodies[0].innerHTML=Array.from({length:12},(_,i)=>i+1).map(n=>`<tr${n===n0?' class="sel"':""}><td>${n===1?"Solo":n}</td><td>${100+partyBonus(sz(n))}%</td><td>${partyPct(sz(n))}%</td>${known?`<td>${fmtN(killExp(m,sz(n)))}</td><td>${fmtN(killJobExp(m,sz(n)))}</td>`:""}</tr>`).join("")}
// ---- your gear vs the other gear set: the numbers that decide a farming spot, against the monster you picked and on the map ----
const refShown=()=>!$("refFormulas").closest("[data-tab]").hidden;
// the map compared: the session's (Where to farm), else the monster's best open map (as the HP and SP items use)
const cmpMap=()=>{let mp=currentMap();if(!MAPMOBS[mp])mp=mobMap(calcMob());return MAPMOBS[mp]?mp:null};
function gearStats(){const m=calcMob(),w=walkSec(),mp=cmpMap(),o={atk:sumStat(cf("atkTxt")),matk:matkOf(),hit:sumStat(cf("hitTxt")),flee:sumStat(cf("fleeTxt")),
    crit:num(cf("crit")),aspd:aspdEff(),hp:num(cf("maxHp")),sp:num(cf("maxSp"))};
  // Duple Light and Spell Fist: the average hit, with its low and high (hitRange)
  if(m){const r=mobRow(m,w),hr=withEl(r.el2,()=>hitRange(m));if(hr)Object.assign(o,{dmgLo:hr.lo,dmgHi:hr.hi});
    Object.assign(o,{dmg:hr?hr.avg:withEl(r.el2,()=>dmgPerHit(m)+(dualHit()?leftDmg(m):0)),dps:withEl(r.el2,()=>dpsOf(m)),hitc:r.hitc,uses:r.uses,
    sec:r.sec,epm:m.expUnknown?null:r.epm,zph:r.zph,hpm:r.hpm})}
  const s=mp&&mapStats(mp,w);if(s)Object.assign(o,{mapEpm:s.epm,mapNet:s.net});return o}
// [key, label, higher is better, decimals, "m": against the monster / "map": on the map]
const GEAR_CMP=[["atk","ATK",1],["matk","MATK",1],["hit","HIT",1],["flee","FLEE",1],["crit","CRIT",1],["aspd","ASPD",1],["hp","Max HP",1],["sp","Max SP",1],
  ["dmg","Damage per hit",1,0,"m"],["dps","Damage per second",1,0,"m"],["hitc","Hits that land %",1,0,"m"],["uses","Uses per kill",0,1,"m"],["sec","Kill time (s)",0,1,"m"],
  ["epm","EXP / min",1,0,"m"],["zph","Net zeny / hr",1,0,"m"],["hpm","HP lost / min",0,0,"m"],["mapEpm","EXP / min",1,0,"map"],["mapNet","Net zeny / hr (after healing)",1,0,"map"]];
const cmpFmt=(v,d)=>v==null||!isFinite(v)?"–":d?(+v).toFixed(d):fmtN(v);
// the other gear sets (Build from gear) next to your gear, on the Character tab: worked out only while that tab shows, since each set runs
// the model again. Each set's column shows its value and the change from your gear; the best of a row is bold
const gearCmpShown=()=>!$("gearCmpCard").closest("[data-tab]").hidden;
// With no other set yet it shows your gear's numbers alone
// Float compare gear (in the Equipment header): Compare gear leaves its place and stays over the page, dragged by its title row (state.cmpWin; a phone shows it along the
// bottom, CSS). A drag doesn't also fold the card (its heading folds it on a click)
function cmpWinApply(){const el=$("gearCmpCard"),f=state.cmpWin,b=$("cmpFloat");if(!el||!el.classList||!b)return;
  el.classList.toggle("floating",!!f.on);b.hidden=!f.on; // the card's own button only pins it back
  const o=$("cmpOpen");if(o){o.textContent=f.on?"Pin compare gear":"Float compare gear";o.setAttribute("aria-pressed",String(!!f.on))}
  if(!f.on){el.style.left=el.style.top="";return}
  const de=document.documentElement,w=de&&de.clientWidth||1200,h=de&&de.clientHeight||800,r=el.getBoundingClientRect(),ew=Math.min(r.width||560,w),eh=Math.min(r.height||300,h);
  const x=f.x==null?w-ew-24:f.x,y=f.y==null?h-eh-96:f.y; // at first above the bottom dock of Your numbers
  el.style.left=Math.round(Math.max(8,Math.min(x,w-ew-8)))+"px";el.style.top=Math.round(Math.max(8,Math.min(y,h-eh-8)))+"px"}
{const el=$("gearCmpCard"),hd=el&&el.querySelector(":scope>.bar");
  if(el&&hd){$("cmpFloat").addEventListener("click",e=>{e.stopPropagation();state.cmpWin.on=false;save();cmpWinApply()});
    // in the Equipment fold's title: doesn't fold it
    const o=$("cmpOpen");if(o)o.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();state.cmpWin.on=!state.cmpWin.on;
      if(state.cmpWin.on&&el.classList.contains("collapsed")&&typeof el.querySelector==="function"){const h=el.querySelector(":scope>.bar h2");if(h)h.click()}save();cmpWinApply()});
    let drag=null,dragged=false;
    hd.addEventListener("pointerdown",e=>{if(!state.cmpWin.on||e.button!==0||e.target.closest("button"))return;const r=el.getBoundingClientRect();
      drag={x:e.clientX-r.left,y:e.clientY-r.top,sx:e.clientX,sy:e.clientY,moved:false};dragged=false;hd.setPointerCapture(e.pointerId)});
    hd.addEventListener("pointermove",e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<4)return;drag.moved=true;
      state.cmpWin.x=e.clientX-drag.x;state.cmpWin.y=e.clientY-drag.y;cmpWinApply()});
    hd.addEventListener("pointerup",()=>{if(!drag)return;dragged=drag.moved;drag=null;if(dragged)save()});
    hd.addEventListener("click",e=>{if(dragged){dragged=false;e.stopPropagation()}},true);
    if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("resize",()=>cmpWinApply());cmpWinApply()}}
function renderGearCmp(){const c=C(),T=$("gearCmpTable"),shown=gearCmpShown(),sets=shown?altList(c).map(i=>({i,x:altChar(c,i)})):[];T.hidden=!shown;
  if(!shown){$("gearCmpNote").textContent="";T.tHead.innerHTML=T.tBodies[0].innerHTML="";return}
  const mine=gearStats(),oth=sets.map(s=>withSnap(s.x,gearStats)),m=calcMob(),mp=cmpMap(),n=sets.length+2;
  $("gearCmpNote").innerHTML=sets.length?"":c.mode==="build"?"+ Add set above the gear table to compare another set with yours.":"";
  T.tHead.innerHTML=`<tr><th></th><th>Your gear</th>${sets.map(s=>`<th>${esc(altName(c,s.i))}</th>`).join("")}</tr>`;
  // what each set changes, as the table's first rows: the set's piece in bold, "same" where it keeps yours
  const gr=sets.length?altGearRows(c,sets.map(s=>s.i)):[];
  const gearRows=gr.length?`<tr class="grp"><td colspan="${n}">Gear</td></tr>`+gr.map(r=>`<tr class="gearRow"><td class="name">${esc(r.label)}</td><td>${esc(r.mine)}</td>${r.sets.map(v=>`<td>${v?`<b>${esc(v)}</b>`:'<span class="muted">same</span>'}</td>`).join("")}</tr>`).join("")
    +`<tr class="grp"><td colspan="${n}">Stats</td></tr>`:sets.length?`<tr class="grp"><td colspan="${n}">Gear: every set is the same as yours</td></tr>`:"";
  let grp="";
  T.tBodies[0].innerHTML=gearRows+GEAR_CMP.filter(([k])=>mine[k]!=null||oth.some(o=>o[k]!=null)).map(([k,label,up,dp,g])=>{
    const a=mine[k],all=[a,...oth.map(o=>o[k])].filter(v=>v!=null&&isFinite(v)),tol=dp?0.5*10**-dp:0.5;
    const best=all.length>1&&Math.max(...all)-Math.min(...all)>=tol?(up?Math.max(...all):Math.min(...all)):null,b=v=>best!=null&&v!=null&&Math.abs(v-best)<tol?' class="best"':"";
    // Damage per hit with a low and a high (Duple Light, Spell Fist): the average, then "low–high" under it
    const rng=x=>k==="dmg"&&x.dmgLo!=null?`<div class="d muted" title="Low: no proc · high: every proc on the same hit">${fmtN(x.dmgLo)}–${fmtN(x.dmgHi)}</div>`:"";
    const cell=(v,o)=>{const ok=a!=null&&v!=null&&isFinite(a)&&isFinite(v),diff=ok?v-a:null,same=ok&&Math.abs(diff)<tol;
      const pc=ok&&!same&&a?` (${diff>0?"+":""}${(diff/Math.abs(a)*100).toFixed(1)}%)`:"",cls=same||diff==null?"muted":(diff>0)===!!up?"good":"bad";
      return `<td${b(v)}>${cmpFmt(v,dp)}${rng(o)}<div class="d ${cls}">${same?"same":diff==null?"–":`${diff>0?"+":""}${cmpFmt(diff,dp)}${pc}`}</div></td>`};
    const h=g&&g!==grp?`<tr class="grp"><td colspan="${n}">${g==="m"?`vs ${esc(m.name)}`:`On ${esc(mapLabel(mp))}`}</td></tr>`:"";if(g)grp=g;
    return `${h}<tr><td class="name">${label}</td><td${b(a)}>${cmpFmt(a,dp)}${rng(mine)}</td>${oth.map(o=>cell(o[k],o)).join("")}</tr>`}).join("")}
// every base EXP table, oldest first: the ones in EXP_TABLE_LOG, then the current one. key: what state.expVer / expCmp hold; name: for
// the column heads; label: for the pickers, with the dates it was in use (each change came at a maintenance, dated in UTC)
function expVersions(){const d=t=>new Date(t).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}),L=EXP_TABLE_LOG;
  const old=L.map((x,i)=>{const name=i?`${d(L[i-1].until)} – ${d(x.until)}`:`Before ${d(x.until)}`;return {key:String(i),table:x.table,name,label:name,note:x.note}});
  return [...old,{key:"cur",table:EXP_TABLE,name:"Current",label:L.length?`Current (since ${d(L[L.length-1].until)})`:"Current"}]}
// how a table grows: runs of levels where each level takes about the same multiple of the one before, and the single-level jumps
// between them ([{from,to,x}], from Lv 2). The tables are rounded to 100 EXP, so the low levels wobble round their multiple: a level
// stays in the run while its multiple is within 0.03 of the level before's, and a run's x is its average (geometric) multiple
function expGrowth(t){const ls=Object.keys(t).map(Number).filter(l=>t[l]>0&&t[l-1]>0).sort((a,b)=>a-b),out=[];
  for(const l of ls){const r=t[l]/t[l-1],g=out[out.length-1];
    if(g&&g.to===l-1&&Math.abs(r-g.last)<=0.03){g.to=l;g.last=r}else out.push({from:l,to:l,last:r})}
  return out.map(g=>({from:g.from,to:g.to,x:(t[g.to]/t[g.from-1])**(1/(g.to-g.from+1))}))}
// "Lv 2–50 ×1.15 each · Lv 51 ×5 · …"
const expGrowthTxt=t=>expGrowth(t).map(g=>`Lv ${g.from}${g.to>g.from?`–${g.to}`:""} ×${+g.x.toFixed(2)}${g.to>g.from?" each":""}`).join(" · ");
// past the older table's last level (top): the newer table's next level against it, then how the rest grow, e.g. "Past Lv 70 of
// Before 12 Nov 2026 (568,722,300): Current Lv 71 takes 577,729,800, ×1.02 that (+1.6%), then Lv 72–80 ×1.05 each. Lv 80: ×1.58 (+57.6%)"
function expPastTxt(O,N,top,on,nn){const p=O[top],ls=Object.keys(N).map(Number).filter(l=>l>top&&N[l]>0).sort((a,b)=>a-b),f=ls[0],e=ls[ls.length-1];
  const sub={};for(const l of ls)sub[l]=N[l];const rest=expGrowthTxt(sub);
  return `Past Lv ${top} of ${on} (${fmtN(p)} EXP): ${nn} Lv ${f} takes ${fmtN(N[f])}, ×${+(N[f]/p).toFixed(2)} that (${expPct(N[f],p)})`+
    (rest?`, then ${rest}`:"")+(e>f?`. Lv ${e}: ×${+(N[e]/p).toFixed(2)} (${expPct(N[e],p)})`:"")}
// "+20.0%" / "−87.6%": e against p, "–" without both
const expPct=(e,p)=>{if(!(e>0&&p>0))return "–";const v=(e/p-1)*100;return `${v<0?"−":"+"}${Math.abs(v).toFixed(1)}%`};
function renderExp(){const c=C(),m=calcMob(),blv=num(c.baseLv),jl=num(c.jobLv),per=m?killExp(m):0,jper=m?killJobExp(m):0;
  const kills=(e,p=per)=>e>0&&p>0?fmtN(Math.ceil(e/p)):"–",kh=m?`<th>Kills of ${esc(m.name)}</th>`:"";
  // EXP to next compared with the level before, e.g. the Lv 68 row says how much more Lv 68 → 69 takes than Lv 67 → 68
  const ih='<th title="EXP to next compared with the level before">vs prev Lv</th>';
  $("refExpNote").textContent=m?(m.expUnknown?`no EXP data for ${m.name} yet`:`${fmtN(per)} base / ${fmtN(jper)} job EXP per ${m.name}`):"Pick a monster to see kills per level";
  // the table picked (the current one unless you pick another) and the one it's compared with (none unless picked)
  const vs=expVersions(),v=vs.find(x=>x.key===state.expVer)||vs[vs.length-1],w=vs.find(x=>x.key===state.expCmp&&x!==v)||null;
  const opt=x=>`<option value="${esc(x.key)}">${esc(x.label)}</option>`;
  $("expVer").innerHTML=vs.map(opt).join("");$("expVer").value=v.key;
  $("expCmp").innerHTML=`<option value="">Nothing</option>`+vs.filter(x=>x!==v).map(opt).join("");$("expCmp").value=w?w.key:"";
  $("expVer").disabled=$("expCmp").disabled=vs.length<2;
  const lvs=t=>Object.keys(t).map(Number),sel=l=>l===blv?' class="sel"':"";
  if(!w){let tot=0;const A=v.table;
    $("refBaseTable").tHead.innerHTML=`<tr><th>Lv</th><th>EXP to next</th>${ih}<th>Total</th>${kh}</tr>`;
    $("refBaseTable").tBodies[0].innerHTML=lvs(A).sort((a,b)=>a-b).map(l=>{const e=A[l],row=`<tr${sel(l)}><td>${l}</td><td>${fmtN(e)}</td><td>${expPct(e,A[l-1])}</td><td>${fmtN(tot)}</td>${m?`<td>${kills(e)}</td>`:""}</tr>`;tot+=e;return row}).join("");
    $("expCmpNote").hidden=true;
    $("expGrowth").innerHTML=`<b>How it grows</b> (each level's EXP against the level before's): ${esc(expGrowthTxt(A))}`;
  }else{
    // side by side, the older table first; Change is the newer one against the older. Kills are for the table you picked
    const [o,n]=vs.indexOf(v)<vs.indexOf(w)?[v,w]:[w,v],O=o.table,N=n.table,all=[...new Set([...lvs(O),...lvs(N)])].sort((a,b)=>a-b);
    let to=0,tn=0;const cell=x=>x>0?fmtN(x):"–";
    $("refBaseTable").tHead.innerHTML=`<tr><th>Lv</th><th>${esc(o.name)}</th><th>${esc(n.name)}</th><th title="${esc(n.name)} against ${esc(o.name)}">Change</th><th>Total, ${esc(o.name)}</th><th>Total, ${esc(n.name)}</th>${m?`<th>Kills of ${esc(m.name)} (${esc(v.name)})</th>`:""}</tr>`;
    // the levels the newer table adds past the older one's last: their Change is against that last level (Current Lv 71–80 against
    // the Lv 70 before 12 November 2026), so you see how far past the old cap each one takes
    const oTop=Math.max(0,...lvs(O).filter(l=>O[l]>0)),past=l=>!(O[l]>0)&&N[l]>0&&l>oTop&&O[oTop]>0;
    const chg=(a,b,l)=>a>0&&b>0?(a===b?"same":expPct(b,a)):past(l)?`${expPct(b,O[oTop])} <span class="muted">vs Lv ${oTop}</span>`:a>0?"gone":"new";
    $("refBaseTable").tBodies[0].innerHTML=all.map(l=>{const a=O[l],b=N[l],r=past(l)?O[oTop]:a,ch=r>0&&b>0?b<r?"good":b>r?"bad":"muted":"muted";
      const tip=past(l)?` title="${esc(n.name)} Lv ${l} against Lv ${oTop}, the last level of ${esc(o.name)}"`:"";
      const row=`<tr${sel(l)}><td>${l}</td><td>${cell(a)}</td><td>${cell(b)}</td><td class="${ch}"${tip}>${chg(a,b,l)}</td><td>${a>0?fmtN(to):"–"}</td><td>${b>0?fmtN(tn):"–"}</td>${m?`<td>${kills(v.table[l])}</td>`:""}</tr>`;
      if(a>0)to+=a;if(b>0)tn+=b;return row}).join("");
    // the levels both tables have, from Lv 1 without a gap: what reaching the level past them took in each
    let top=0,so=0,sn=0;while(O[top+1]>0&&N[top+1]>0){top++;so+=O[top];sn+=N[top]}
    const nt=lvs(N).length-lvs(O).length;
    $("expCmpNote").innerHTML=top?`Lv 1 → ${top+1}: <b>${fmtN(so)}</b> EXP (${esc(o.name)}) → <b>${fmtN(sn)}</b> (${esc(n.name)}), ${expPct(sn,so)}`+
      (nt>0?`. ${esc(n.name)} goes ${nt} level${nt>1?"s":""} further`:nt<0?`. ${esc(o.name)} went ${-nt} level${nt<-1?"s":""} further`:"")+
      (past(oTop+1)?`<br>${esc(expPastTxt(O,N,oTop,o.name,n.name))}`:""):"";
    $("expCmpNote").hidden=!top;
    $("expGrowth").innerHTML=`<b>How each grows</b> (each level's EXP against the level before's):<br>${esc(o.name)}: ${esc(expGrowthTxt(O))}<br>${esc(n.name)}: ${esc(expGrowthTxt(N))}`;
  }
  const tier=Object.hasOwn(JOB_EXP,state.refTier)?state.refTier:jobTier(),t=JOB_EXP[tier],mine=tier===jobTier();let tot=0;
  ROOTQ("[data-reftier]").forEach(b=>b.setAttribute("aria-checked",String(b.dataset.reftier===tier)));
  $("refJobTable").tHead.innerHTML=`<tr><th>Job Lv</th><th>Job EXP to next</th>${ih}<th>Total</th>${kh}</tr>`;
  $("refJobTable").tBodies[0].innerHTML=t.map((e,i)=>{const row=`<tr${mine&&i+1===jl?' class="sel"':""}><td>${i+1}</td><td>${i+1<t.length?fmtN(e):"max"}</td><td>${i+1<t.length?expPct(e,t[i-1]):"–"}</td><td>${fmtN(tot)}</td>${m?`<td>${i+1<t.length?kills(e,jper):"–"}</td>`:""}</tr>`;tot+=e;return row}).join("");
  renderPartyTable(m);
}
// ---- Skill damage: the skills with a damage % in the skill data, the formula where the data has one, the damage % at each level, and
// yours: the formula at your learned level with your stats (BaseLv, cart weight), else that level's damage %. The picker (state.refSkillJob):
// "" your job (its 1st-job tree included), a job (the same), or "all": every job, each with its own tree's skills under its name
const SKF_VARS={slv:"Lv",str:"STR",agi:"AGI",vit:"VIT",int:"INT",dex:"DEX",luk:"LUK",base_level:"BaseLv",cart_weight:"cart weight",max_sp:"Max SP"};
const skfTxt=f=>String(f).replace(/[a-z_]+/g,w=>SKF_VARS[w]||w).replace(/\*/g,"×");
// the formula worked out with v {slv, str, …} (numbers, + − × /, brackets and floor(…), read here, never run as code);
// null when it names a value v doesn't have or doesn't read
function skfVal(f,v){const t=String(f).match(/\d+(?:\.\d+)?|[a-z_]+|[-+*/()]|\S/g)||[];let i=0;const no=()=>{throw 0},
    atom=()=>{const x=t[i++];if(x==="-")return -atom();if(x==="("){const r=sum();if(t[i++]!==")")no();return r}
      if(/^\d/.test(x||""))return +x;if(x==="floor"&&t[i]==="("){i++;const r=sum();if(t[i++]!==")")no();return Math.floor(r)}
      if(/^[a-z_]+$/.test(x||"")&&v[x]!=null&&isFinite(v[x]))return +v[x];no()},
    prod=()=>{let r=atom();while(t[i]==="*"||t[i]==="/")r=t[i++]==="*"?r*atom():r/atom();return r},
    sum=()=>{let r=prod();while(t[i]==="+"||t[i]==="-")r=t[i++]==="+"?r+prod():r-prod();return r};
  try{const x=sum();return i===t.length&&isFinite(x)?Math.round(x*10)/10:null}catch(err){return null}}
// skills whose damage isn't a plain % of ATK or MATK, worked out as the attack presets do (js/model.js): f the formula, by what changes with
// the level, you(c,s,lv) = [Yours, Expected]
const skfLvTxt=(s,lv,re)=>{const m=skRow(s,lv)[7].match(re);return m?m.slice(1).map(Number):[0,0]};
const skfAtk=()=>Math.max(0,sumStat(cf("atkTxt"))||0),skfMut=t=>` <span class="muted">(${t})</span>`;
const SKF_SP={
  envenom:{f:"100% + 15 × Lv",by:(s,l)=>"+"+skfLvTxt(s,l,/\+(\d+)/)[0],you:(c,s,lv)=>{const v=skfLvTxt(s,lv,/\+(\d+)/)[0],a=skfAtk();return [`100% + ${v}`,fmtN(a+v)+skfMut(`ATK ${fmtN(a)} + ${v}`)]}},
  "blitz-beat":{f:"(AGI / 2 + DEX / 10) × 2 + 6 × Steel Crow Lv + 20 × Lv",by:(s,l)=>l+(l>1?" hits":" hit"),you:(c,s,lv)=>{const v=blitzBase(lv);return [`${fmtN(v)} a hit`,fmtN(v*lv)+skfMut(`${fmtN(v)} × ${lv} hits`)]}},
  "falcon-assault":{f:"Blitz Beat hit / 10 × 5 × (55 + BaseLv / 5)",you:(c,s,lv)=>{const b=blitzBase(lv);return [`Blitz Beat hit ${fmtN(b)}`,fmtN(Math.floor(b/10*5*(55+num(c.baseLv)/5)))]}},
  "martyrs-reckoning":{f:"9% of Max HP × (0.9 + 0.1 × Lv)",by:(s,l)=>"×"+(0.9+0.1*l).toFixed(1),you:(c,s,lv)=>{const hp=num(cf("maxHp")),k=(0.9+0.1*lv).toFixed(1);return [`×${k}`,fmtN(Math.floor(0.09*hp*k))+skfMut(`Max HP ${fmtN(hp)}`)]}},
  "duple-light":{f:"ATK orb + MATK orb (half the time)",by:(s,l)=>skfLvTxt(s,l,/Physical Damage (\d+)% \/ Magical Damage (\d+)%/).join(" / "),you:(c,s,lv)=>{const [p,g]=skfLvTxt(s,lv,/Physical Damage (\d+)% \/ Magical Damage (\d+)%/),a=skfAtk(),mk=Math.max(0,matkOf()||0);
    return [`${p}% ATK, ${g}% MATK`,`${fmtN(Math.floor(a*p/100))} and ${fmtN(Math.floor(mk*g/100))}`+skfMut(`ATK ${fmtN(a)}, MATK ${fmtN(mk)}`)]}}};
const skfHit=s=>s.f||SKF_SP[s.slug]||s.slug==="shadow-spell"||s.slug==="hindsight"||(s.lv||[]).some(r=>r[1]!=null);
// Rogue Shadow Spell: the copied magic skills its basic attacks can cast (as the Rogue's attack presets; Meteor Storm as one meteor), at its Spell Lv
const SKF_SPELLS=["fire-bolt","cold-bolt","lightning-bolt","jupitel-thunder","fire-ball","frost-diver","soul-strike","napalm-beat","earth-spike","meteor-storm","thunder-storm","heavens-drive","storm-gust","lord-of-vermilion","holy-light"];
const skfAny=slug=>{for(const j in SKILLS){const s=skOf(j)[slug];if(s)return s}return null};
// a Shadow Spell level's line, "Spell Lv. 7 / MATK +50 / Chance 30% / 300 sec": {sl, matk, ch}
function skfSS(s,lv){const l=String(((s.lv||[])[lv-1]||[])[7]||""),n=re=>{const m=l.match(re);return m?+m[1]:0};
  return {sl:n(/Spell Lv\.?\s*(\d+)/i),matk:n(/MATK\s*\+(\d+)/i),ch:n(/Chance\s*(\d+)%/i)}}
const skfRows=job=>Object.values(skOf(job)).filter(skfHit);
const skfOwn=job=>(SKILLS[job]||[]).filter(t=>t.job===job).flatMap(t=>t.skills).filter(skfHit);
const skfPick=()=>{const p=state.refSkillJob;return p==="all"||(p&&SKILLS[p])?p:""};
// Yours shows for your job and all jobs (there for the skills your job has)
const skfYou=pick=>pick===""||pick==="all"||pick===state.job;
function skfYours(c,s,job=state.job){const lv=skLv(c,s.slug,job);return lv?skfAt(c,s,lv):null}
// the damage % at a given level with your stats and BaseLv
function skfAt(c,s,lv){const v={slv:lv,base_level:num(c.baseLv),cart_weight:Math.min(8000,Math.max(0,num(c.cartW))),max_sp:num(cf("maxSp"))};
  ["str","agi","vit","int","dex","luk"].forEach(k=>v[k]=statVal(c,k));return s.f?skfVal(s.f,v):skRow(s,lv)[1]}
// physical (ATK) or magic (MATK), from the skill's own text: its level line first ("MATK 150%", "ATK 130%"), then its description;
// "both" when it uses ATK and MATK (Grand Cross)
function skfKind(s){const l=String(((s.lv||[])[0]||[])[7]||""),d=String(s.desc||"");if(/ATK,\s*MATK|ATK\/MATK|both ATK and MATK/i.test(l+" "+d))return "both";
  return /\bMATK\b/.test(l)?"matk":/\bATK\b/.test(l)?"atk":/MATK|Magical Damage/i.test(d)?"matk":"atk"}
// expected damage of one use: your ATK (status window, both parts) or MATK (with MATK %) × your damage % × the data's hits; before the
// monster's DEF / MDEF, element and size, and your damage bonuses. A skill on both (Grand Cross) takes ATK + MATK
function skfExp(s,y,lv){const k=skfKind(s);if(y==null)return null;const pos=v=>v>0?v:0,atk=pos(sumStat(cf("atkTxt"))),matk=pos(matkOf());
  const base=k==="both"?atk+matk:k==="matk"?matk:atk;if(!(base>0))return null;
  const per=Math.floor(base*y/100),h=skRow(s,lv)[2]||1;return k==="both"?{k,base,atk,matk,per,h,all:per*h}:{k,base,per,h,all:per*h}}
function skfRow(c,s,you){if(s.slug==="shadow-spell")return skfSSRows(c,s,you);if(s.slug==="spell-fist")return skfSFRows(c,s,you);if(s.slug==="hindsight")return skfHSRows(c,s,you);const mine=you&&skOf(state.job)[s.slug],lv=mine?skLv(c,s.slug):0,y=lv?skfYours(c,s):null,el=s.el?s.el[0].toUpperCase()+s.el.slice(1):"";
  const sp=SKF_SP[s.slug],by=sp?sp.by?(s.lv||[]).map((r,i)=>{const t=sp.by(s,i+1);return i+1===lv?`<b>${t}</b>`:t}).join(" · "):"–":
    (s.lv||[]).every(r=>r[1]==null)?"–":(s.lv||[]).map((r,i)=>r[1]==null?"–":i+1===lv?`<b>${r[1]}</b>`:r[1]).join(" · ");
  const spY=sp&&lv?sp.you(c,s,lv):null;
  return `<tr><td class="name">${iconHtml("skill",s.slug)}${esc(s.name)}</td><td>${el?`<span class="el ${el}">${el}</span>`:'<span class="muted">–</span>'}</td>`+
    `<td class="f">${sp?esc(sp.f):s.f?esc(skfTxt(s.f))+"%":'<span class="muted">per level</span>'}</td><td class="by">${by}</td>`+
    (you?`<td>${!mine?"":lv?`${spY?spY[0]:y==null?"–":y+"%"} <span class="muted">(Lv ${lv})</span>`:'<span class="muted">not learned</span>'}</td>`+`<td class="exp">${spY?spY[1]:skfExpTxt(s,y,lv)}</td>`:"")+"</tr>"}
// Shadow Spell's row (its Spell Lv, MATK + and chance by level), then one row for each skill it can cast, at your Spell Lv: Expected
// uses your MATK plus Shadow Spell's MATK + (already in your MATK while it's switched on under Buffs)
function skfSSRows(c,s,you){const mine=you&&skOf(state.job)[s.slug],lv=mine?skLv(c,s.slug):0,ss=lv?skfSS(s,lv):null;
  const by="Spell Lv "+(s.lv||[]).map((r,i)=>{const v=skfSS(s,i+1).sl;return i+1===lv?`<b>${v}</b>`:v}).join(" · ");
  let h=`<tr><td class="name">${iconHtml("skill",s.slug)}${esc(s.name)}</td><td><span class="muted">–</span></td>`+
    `<td class="f"><span class="muted">casts a copied magic skill</span></td><td class="by">${by}</td>`+
    (you?`<td>${!mine?"":lv?`Spell Lv ${ss.sl}, MATK +${ss.matk}, ${ss.ch}% <span class="muted">(Lv ${lv})</span>`:'<span class="muted">not learned</span>'}</td><td class="exp"></td>`:"")+"</tr>";
  const on=!!(c.buffs||{})[s.slug],add=ss&&!on?ss.matk:0;
  SKF_SPELLS.map(skfAny).filter(Boolean).forEach(x=>{h+=skfCastRow(c,x,ss?Math.min(ss.sl,x.max):0,"Spell Lv","",add,you,mine)});
  return h}
// one skill another skill casts for you (Shadow Spell, Hindsight), at cast level sl (0: none, with note in Yours instead): its damage %
// there with your stats, and Expected = (your MATK + add) × that × its hits
function skfCastRow(c,x,sl,tag,note,add,you,mine){const el=x.el?x.el[0].toUpperCase()+x.el.slice(1):"",y=sl?skfAt(c,x,sl):null,mk=matkOf(),base=(mk>0?mk:0)+add;
  const bx=(x.lv||[]).map((r,i)=>r[1]==null?"–":i+1===sl?`<b>${r[1]}</b>`:r[1]).join(" · ");let ex="";
  if(sl&&y!=null&&base>0){const per=Math.floor(base*y/100),hh=skRow(x,sl)[2]||1;
    ex=`${fmtN(per*hh)} <span class="muted">(MATK ${fmtN(base-add)}${add?` + ${fmtN(add)}`:""}${hh>1?`; ${fmtN(per)} × ${hh} hits`:""})</span>`}
  else if(sl)ex="–";
  return `<tr class="sub"><td class="name">↳ ${iconHtml("skill",x.slug)}${esc(x.name)}</td><td>${el?`<span class="el ${el}">${el}</span>`:'<span class="muted">–</span>'}</td>`+
    `<td class="f">${x.f?esc(skfTxt(x.f))+"%":'<span class="muted">per level</span>'}</td><td class="by">${bx}</td>`+
    (you?`<td>${!mine?"":sl?`${y==null?"–":y+"%"} <span class="muted">(${tag} ${sl})</span>`:note?`<span class="muted">${esc(note)}</span>`:""}</td><td class="exp">${ex}</td>`:"")+"</tr>"}
// Sage Hindsight: basic attacks have Lv × 2% to cast a skill you learned, at half its level (rounded down, as the Sage's Hindsight attack
// works it out); its level lines say which skills each level adds ("Adds Fire/Cold/Lightning Bolt", "Adds Soul Strike/Fire Ball")
const skfName=n=>{const k=String(n).replace(/[’']/g,"").toLowerCase();for(const j in SKILLS)for(const s of Object.values(skOf(j)))if(s.name.replace(/[’']/g,"").toLowerCase()===k)return s;return null};
function skfHSList(s){const out=[];(s.lv||[]).forEach((r,i)=>{const m=String(r[7]||"").match(/Adds\s+([^,]+)/i);if(!m)return;
  const p=m[1].trim().split("/").map(x=>x.trim()),last=p[p.length-1].split(" ").slice(1).join(" ");
  p.forEach(n=>{const x=skfName(/\s/.test(n)||!last?n:n+" "+last);if(x)out.push({x,at:i+1})})});return out}
function skfHSRows(c,s,you){const mine=you&&skOf(state.job)[s.slug],lv=mine?skLv(c,s.slug):0,cl=n=>Math.floor(n/2),ch=n=>2*n;
  const by="Cast Lv "+(s.lv||[]).map((r,i)=>i+1===lv?`<b>${cl(i+1)}</b>`:cl(i+1)).join(" · ");
  let h=`<tr><td class="name">${iconHtml("skill",s.slug)}${esc(s.name)}</td><td><span class="muted">–</span></td>`+
    `<td class="f"><span class="muted">casts a learned skill at half its Lv</span></td><td class="by">${by}</td>`+
    (you?`<td>${!mine?"":lv?`Cast Lv ${cl(lv)}, ${ch(lv)}% a basic attack <span class="muted">(Lv ${lv})</span>`:'<span class="muted">not learned</span>'}</td><td class="exp"></td>`:"")+"</tr>";
  skfHSList(s).forEach(({x,at})=>{const own=mine?skLv(c,x.slug):0,sl=lv>=at&&own?Math.min(cl(lv),x.max):0;
    h+=skfCastRow(c,x,sl,"Cast Lv",!lv?"":lv<at?`needs Hindsight Lv ${at}`:!own?"not learned":cl(lv)<1?"Cast Lv 0 at Hindsight Lv 1":"",0,you,mine)});
  return h}
// Sage Spell Fist: its row, then one row for each bolt it can hold. A proc is one hit of 100 × bolt Lv + 100 × Spell Fist Lv % MATK in the
// bolt's element (as the Sage's Spell Fist attack works it out); at your learned bolt Lv, or Lv 10 for another job
const SKF_BOLTS=["fire-bolt","cold-bolt","lightning-bolt"];
function skfSFRows(c,s,you){const mine=you&&skOf(state.job)[s.slug],lv=mine?skLv(c,s.slug):0,ch=n=>{const m=String(((s.lv||[])[n-1]||[])[7]||"").match(/Chance\s*(\d+)%/i);return m?+m[1]:0};
  const by=(s.lv||[]).map((r,i)=>i+1===lv?`<b>${100*(i+1)}</b>`:100*(i+1)).join(" · ");
  let h=`<tr><td class="name">${iconHtml("skill",s.slug)}${esc(s.name)}</td><td><span class="muted">bolt's</span></td>`+
    `<td class="f">100 × bolt Lv + 100 × Lv%</td><td class="by"><span class="muted">+ 100 × bolt Lv:</span> ${by}</td>`+
    (you?`<td>${!mine?"":lv?`${ch(lv)}% a basic attack <span class="muted">(Lv ${lv})</span>`:'<span class="muted">not learned</span>'}</td><td class="exp"></td>`:"")+"</tr>";
  const mk=matkOf(),base=mk>0?mk:0;
  SKF_BOLTS.map(skfAny).filter(Boolean).forEach(x=>{const el=x.el?x.el[0].toUpperCase()+x.el.slice(1):"",bl=mine?skLv(c,x.slug):10;
    const bx=bl?(s.lv||[]).map((r,i)=>{const v=100*bl+100*(i+1);return i+1===lv?`<b>${v}</b>`:v}).join(" · "):"–",y=lv&&bl?100*bl+100*lv:null;
    const ex=!lv?"":y==null?"–":base>0?`${fmtN(Math.floor(base*y/100))} <span class="muted">(MATK ${fmtN(base)})</span>`:"–";
    h+=`<tr class="sub"><td class="name">↳ ${iconHtml("skill",x.slug)}${esc(x.name)}</td><td>${el?`<span class="el ${el}">${el}</span>`:'<span class="muted">–</span>'}</td>`+
      `<td class="f">${bl?`<span class="muted">bolt Lv ${bl}</span>`:'<span class="muted">bolt not learned</span>'}</td><td class="by">${bx}</td>`+
      (you?`<td>${!mine||!lv?"":y==null?'<span class="muted">bolt not learned</span>':`${y}% <span class="muted">(bolt Lv ${bl}, Lv ${lv})</span>`}</td><td class="exp">${ex}</td>`:"")+"</tr>"});
  return h}
function skfExpTxt(s,y,lv){if(!lv)return "";const e=skfExp(s,y,lv);if(!e)return "–";
  const b=e.k==="both"?`ATK ${fmtN(e.atk)} + MATK ${fmtN(e.matk)}`:`${e.k==="matk"?"MATK":"ATK"} ${fmtN(e.base)}`;
  return `${fmtN(e.all)} <span class="muted">(${b}${e.h>1?`; ${fmtN(e.per)} × ${e.h} hits`:""})</span>`}
function skfHtml(c,pick=skfPick()){const you=skfYou(pick);
  if(pick!=="all")return skfRows(pick||state.job).map(s=>skfRow(c,s,you)).join("");
  return Object.keys(SKILLS).map(j=>{const r=skfOwn(j);return r.length?`<tr class="grp"><td colspan="${you?6:4}">${esc(j)}</td></tr>`+r.map(s=>skfRow(c,s,you)).join(""):""}).join("")}
// p: the ids' start, refSkill (Formulas tab) or skfCard (the Skills card's Skill damage window); both share the Job picked
function renderSkillFormulas(p="refSkill"){const c=C(),pick=skfPick(),you=skfYou(pick),h=skfHtml(c,pick);
  $(p+"Pick").innerHTML=`<option value="">Your job (${esc(state.job)})</option><option value="all">All jobs</option>`+
    Object.keys(SKILLS).filter(j=>skfRows(j).length).map(j=>`<option value="${esc(j)}">${esc(j)}</option>`).join("");$(p+"Pick").value=pick;
  $(p+"Wrap").hidden=!h;$(p+"None").hidden=!!h;
  $(p+"Table").tHead.innerHTML=`<tr><th>Skill</th><th>Element</th><th>Formula</th><th>Damage % by level</th>${you?"<th>Yours</th><th>Expected</th>":""}</tr>`;
  $(p+"Table").tBodies[0].innerHTML=h}
function renderRef(){const c=C(),m=calcMob();renderSkillFormulas();renderSkillFormulas("skfCard");
  // other gear sets (Build from gear): worked out only while this tab shows, since each runs the model again
  const sets=refShown()?altList(c).map(i=>({i,x:altChar(c,i)})):[],av=sets.map(s=>withSnap(s.x,()=>refFormulas().vals));
  $("refFormulas").tHead.innerHTML=`<tr><th>Value</th><th>Formula</th><th>Yours</th>${sets.map(s=>`<th>${esc(altName(c,s.i))}</th>`).join("")}</tr>`;
  $("refFormulas").classList.toggle("withalt",sets.length>0);$("refFormulas").tBodies[0].innerHTML=refFormulas(av).html;renderGearCmp();
  const elv=Math.min(4,Math.max(1,num(state.refElv,1)));$("refElv").value=String(elv);const defs=Object.keys(ET),my=atkEl();
  $("refElemTable").tHead.innerHTML=`<tr><th>Attack ↓ / monster →</th>${defs.map(d=>`<th>${d} ${elv}</th>`).join("")}</tr>`;
  $("refElemTable").tBodies[0].innerHTML=AE.map((a,i)=>`<tr${a===my?' class="sel"':""}><td class="name"><span class="el ${a}">${a}</span></td>${defs.map(d=>{const v=ET[d][elv-1][i];return `<td class="${v>100?"good":v<100?"bad":"muted"}">${v}</td>`}).join("")}</tr>`).join("");
  $("refSizeTable").tBodies[0].innerHTML=Object.entries(WEAPONS).map(([w,v])=>`<tr${w===c.weapon?' class="sel"':""}><td class="name">${esc(w)}</td>${v.map(x=>`<td class="${x>100?"good":x<100?"bad":"muted"}">${x}</td>`).join("")}</tr>`).join("");
}
// scroll each EXP table so your level is in view (only works while the tab is showing)
const expScroll=()=>["refBaseTable","refJobTable"].forEach(id=>{const t=$(id),r=t.querySelector("tbody tr.sel"),w=t.parentElement;if(r&&w.clientHeight)w.scrollTop=Math.max(0,r.offsetTop-w.clientHeight/3)});
ROOTQ("[data-reftier]").forEach(b=>b.addEventListener("click",()=>{state.refTier=b.dataset.reftier;save();renderExp();expScroll()}));
$("expVer").addEventListener("change",e=>{state.expVer=e.target.value;save();renderExp();expScroll()});
$("expCmp").addEventListener("change",e=>{state.expCmp=e.target.value;save();renderExp();expScroll()});
$("refElv").addEventListener("change",e=>{state.refElv=+e.target.value;save();renderRef()});
["refSkill","skfCard"].forEach(p=>$(p+"Pick").addEventListener("change",e=>{state.refSkillJob=e.target.value;save();renderSkillFormulas();renderSkillFormulas("skfCard")}));
// the Skills card's Skill damage button: the table in a window over the page (state.skfWin), dragged by its title row, as Compare gear
// floats (a phone shows it along the bottom, CSS), kept open while you change stats and skills; ✕ or the button again closes it
function skfWinApply(){const el=$("skfCard"),f=state.skfWin,b=$("skfBtn");if(!el||!el.classList||!b)return;
  el.hidden=!f.on;b.setAttribute("aria-pressed",String(!!f.on));if(!f.on)return;
  const de=document.documentElement,w=de&&de.clientWidth||1200,h=de&&de.clientHeight||800,r=el.getBoundingClientRect(),ew=Math.min(r.width||640,w),eh=Math.min(r.height||300,h);
  const x=f.x==null?24:f.x,y=f.y==null?h-eh-96:f.y; // at first bottom left, clear of Compare gear's bottom right
  el.style.left=Math.round(Math.max(8,Math.min(x,w-ew-8)))+"px";el.style.top=Math.round(Math.max(8,Math.min(y,h-eh-8)))+"px"}
{const el=$("skfCard"),hd=el&&el.querySelector(":scope>.bar");
  if(el&&hd){const set=on=>{state.skfWin.on=on;save();if(on)renderSkillFormulas("skfCard");skfWinApply()};
    $("skfBtn").addEventListener("click",e=>{e.stopPropagation();set(!state.skfWin.on)});
    $("skfClose").addEventListener("click",e=>{e.stopPropagation();set(false)});
    let drag=null;
    hd.addEventListener("pointerdown",e=>{if(e.button!==0||e.target.closest("button,select,label"))return;const r=el.getBoundingClientRect();
      drag={x:e.clientX-r.left,y:e.clientY-r.top,sx:e.clientX,sy:e.clientY,moved:false};hd.setPointerCapture(e.pointerId)});
    hd.addEventListener("pointermove",e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<4)return;drag.moved=true;
      state.skfWin.x=e.clientX-drag.x;state.skfWin.y=e.clientY-drag.y;skfWinApply()});
    hd.addEventListener("pointerup",()=>{if(!drag)return;const m=drag.moved;drag=null;if(m)save()});
    if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("resize",()=>skfWinApply());skfWinApply()}}
