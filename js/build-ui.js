// ---- build simulator: in "build" mode the stat fields are computed from base stats + gear (build.js) and shown read-only ----
// "Check against the game": [key, label, computed total]
// compared with what the build computes (BUILD_LAST), not with c, since typed Max HP / SP replace the computed ones
const CHECKS=[["atk","ATK",F=>sumStat(F.atkTxt)],["matk","MATK",F=>sumStat(F.matkTxt)],["hit","HIT",F=>sumStat(F.hitTxt)],["flee","FLEE",F=>parseFloat(String(F.fleeTxt).split("+")[0])||0],
  ["aspd","ASPD",F=>F.aspd],["def","DEF",F=>sumStat(F.defTxt)],["hp","Max HP",F=>F.maxHp],["sp","Max SP",F=>F.maxSp]];
const BUILT_IDS=["atkPct","matkPct","atkTxt","matkTxt","hitTxt","fleeTxt","aspd","defTxt","maxHp","maxSp","intTxt","wAtk","lw","lwAtk","lwElem","crit","critDmg","rangePct","skillPct","vctPct","fctPct","acdPct","ignDef","ignMdef","st_str","st_agi","st_vit","st_dex","st_luk","weapon","wElem"];
let BUILD_LAST=null;
// today in UTC, "YYYY-MM-DD": event-limited gear options (a group's ev) count before the day their event ends
const todayUtc=()=>new Date().toISOString().slice(0,10);
const buildOf=c=>{if(!c.build)c.build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{}};const b=c.build;if(!b.base)b.base={str:1,agi:1,vit:1,int:1,dex:1,luk:1};if(!b.gear)b.gear={};return b};
// other gear sets, as many as you add (up to ALT_MAX, state.js; build.alts[i]: gear, stones, special like the build's own, and a name), worked
// out for the gear comparison (Character tab) and the Formulas tab only. c.gearEdit "alt0"…: the gear table edits that set instead of your gear
const altN=c=>{const b=c.build;return b&&Array.isArray(b.alts)?Math.min(ALT_MAX,b.alts.length):0};
const altOf=(c,i)=>{const b=buildOf(c);if(!Array.isArray(b.alts))b.alts=[];let a=b.alts[i];if(!a||typeof a!=="object")a=b.alts[i]={};if(!a.gear||typeof a.gear!=="object")a.gear={};return a};
// the set the table edits: 0…altN−1, or −1 for your gear
// set i's name: the one you gave it, else "Set 3"
const altName=(c,i)=>{const b=c.build,a=b&&Array.isArray(b.alts)&&b.alts[i];return String(a&&a.name||"").trim()||`Set ${i+1}`};
const altIdx=(c=C())=>{const m=c.mode==="build"&&/^alt(\d+)$/.exec(c.gearEdit||"");return m&&+m[1]<altN(c)?+m[1]:-1};
const editAlt=(c=C())=>altIdx(c)>=0;
const gearSet=(c=C())=>editAlt(c)?altOf(c,altIdx(c)):buildOf(c);
// status-window mode: the Equipment Stats window doesn't hold food, so your rows' monster-group damage (Nordfeld Beer) is added on top
const consGroupTo=(bx,c)=>{if(!addOnTop(c))return bx;consLines().lines.forEach(([t,k,g,v])=>{if(k!=="monster_group")return;const n=g==="boulder_dwarf"?"Boulder Dwarf":g;
  [["physical_damage_percent",bx.phys],["magic_damage_percent",bx.magic]].forEach(([x,o])=>{if(t===x)o.group[n]=(o.group[n]||0)+num(v)})});return bx};
function applyBuild(){const c=C();if(c.mode!=="build"){BUILD_LAST=null;c.bx=consGroupTo(eqToBx(c),c);return}
  const r=BUILD.compute({...buildOf(c),baseLv:c.baseLv,jobLv:c.jobLv,skills:learned(c),today:todayUtc(),extra:[...consLines().lines,...(SKFX?[...SKFX.stat,...SKFX.buffStat]:[]),...aspdBuffLines(c)]},state.job,aspdBase);BUILD_LAST=r;const F=r.fields,A=r.acc;
  // skill-specific gear lines count when the attack's name contains the skill
  const nm=String(c.a.name||"").toLowerCase(),match=o=>Object.entries(o).reduce((t,[k,v])=>t+(nm.includes(k.toLowerCase())?v:0),0);
  const top=o=>Object.entries(o).reduce((t,[k,v])=>nm.includes(k.toLowerCase())?Math.max(t,v):t,0); // fixed cast %: only the highest counts
  // gear's bolt damage % (Sage's / Mage's Essence) also counts on Spell Fist and Hindsight procs: by element, the bolt each one uses
  const ofSk=(o,n)=>Object.entries(o).reduce((t,[k,v])=>k.toLowerCase()===n?t+v:t,0),bolt={Fire:ofSk(A.skillOf,"fire bolt"),Water:ofSk(A.skillOf,"cold bolt"),Wind:ofSk(A.skillOf,"lightning bolt")};
  Object.assign(c,{atkTxt:F.atkTxt,matkTxt:F.matkTxt,hitTxt:F.hitTxt,fleeTxt:F.fleeTxt,defTxt:F.defTxt,intTxt:F.intTxt,wAtk:F.wAtk,crit:F.crit,critDmg:F.critDmg,
    atkPct:F.atkPct,matkPct:F.matkPct,rangePct:isRangedHit(c.a,F.weapon)?A.ranged:A.melee,skillPct:A.skill+match(A.skillOf),vctPct:F.vctPct+match(A.vctOf),fctPct:Math.max(F.fctPct,top(A.fctOf)),acdPct:F.acdPct,ignDef:F.ignDef,ignMdef:F.ignMdef,
    weapon:F.weapon,wElem:F.wElem,lw:F.lw,lwAtk:F.lwAtk,lwElem:F.lwElem,st:{...(c.st||{}),...F.st},bx:{phys:A.phys,magic:A.magic,dist:{melee:A.melee,ranged:A.ranged},myEle:A.myEle,taken:A.taken,exp:A.exp,drop:A.drop,critRace:A.critRace,daAny:A.daAny,spKill:A.spKill,healPow:A.healPow,healRecv:A.healRecv,itemHp:A.itemHp,itemSp:A.itemSp,hpPer10:A.hpPer10,noSize:A.noSize,rangedTaken:A.rangedTaken,reflect:A.reflect,spOf:A.spOf,spPctOf:A.spPctOf,spCost:A.spCost,spRec:A.spRec,hpRec:A.hpRec,ign:A.ign,bolt,shield:!!r.shield}});
  c.shield=r.shield;if(F.aspd!=null)c.aspd=F.aspd;if(F.maxHp!=null)c.maxHp=F.maxHp;if(F.maxSp!=null)c.maxSp=F.maxSp;
  // in-game Max HP / SP typed under "Check against the game" win: they include anything the build can't see (buffs, a stale job change)
  const ck=buildOf(c).check||{};if(num(ck.hp)>0)c.maxHp=num(ck.hp);if(num(ck.sp)>0)c.maxSp=num(ck.sp)}
// ---- consumables & buffs: the main stats as {str:{n, p}, ...} (+n and +n% of the total stat), then rows {on, name, eff} for
// anything else, typed like random options ("ATK +20, ASPD +10%") ----
const STAT6_UI=["str","agi","vit","int","dex","luk"];
// your own rows {on, name, eff}: other consumables (c.cons) and your own buffs from others (c.pbuffOwn), read like random options
const rowsOf=(c,key)=>{if(!Array.isArray(c[key]))c[key]=[];return c[key]};
const consOf=c=>rowsOf(c,"cons");
const OWN_LISTS=[{list:"consList",add:"consAdd",note:"consNote",key:"cons",what:"Consumable"},{list:"pbuffOwn",note:"pbuffNote",key:"pbuffOwn",what:"Buff"}];  // new lines all go in c.cons (one Add button)
// cooking (data/cookbooks.js; each dish's stat from its text, data/itemtext.js): ten dishes per stat, +1 to +10, one per stat at a time.
// c.food = {str: dish id}. A dish and Blessing of Yggdrasil don't add up: the higher one counts per stat
let DISHES_=null;
const dishes=()=>{if(DISHES_)return DISHES_;const o={};if(typeof COOKBOOKS==="undefined"||typeof ITEM_TEXT==="undefined")return o;
  Object.values(COOKBOOKS).forEach(ds=>ds.forEach(([id])=>{const m=String(ITEM_TEXT[id]||"").match(/\b(STR|AGI|VIT|INT|DEX|LUK) \+(\d+)/);if(m)(o[m[1].toLowerCase()]=o[m[1].toLowerCase()]||[]).push([id,+m[2]])}));
  Object.values(o).forEach(l=>l.sort((a,b)=>a[1]-b[1]));return DISHES_=o};
const foodOf=c=>{if(!c.food||typeof c.food!=="object")c.food={};return c.food};
const dishVal=(k,id)=>((dishes()[k]||[]).find(d=>d[0]===+id)||[])[1]||0;
// Mixed Dish Lv.5 to Lv.10 (client: "A Level N assorted dish. All State +N. Recovers N% HP and SP."): every stat +N, c.food.mix = its id.
// Like a stat dish it doesn't add to the others: per stat the highest of the stat dish, the Mixed Dish and Blessing of Yggdrasil counts
const MIXED_DISH=[[100075,5],[100076,6],[100077,7],[100078,8],[100079,9],[100080,10]];
const mixVal=id=>(MIXED_DISH.find(d=>d[0]===+id)||[])[1]||0;
// older saves had a stat table for food (c.consStat: {str: {n, p}}: STR + and +%), and before it AGI / DEX food among the buffs from
// others. Once: a stat's +1 to +10 (with no %) becomes that stat's dish; anything else one row in Consumables effects, "Stat food"
const foodToRow=c=>{const cs=c.consStat&&typeof c.consStat==="object"?c.consStat:{},pb=c.pbuffs||{},fd=foodOf(c);
  [["agiFood","agi"],["dexFood","dex"]].forEach(([k,st])=>{if(!pb[k])return;if(pb[k].on){const o=cs[st]||(cs[st]={});o.n=num(o.n)+Math.min(10,Math.max(1,num(pb[k].lv,10)))}delete pb[k]});
  const sg=v=>`${v>0?"+":""}${v}`,eff=STAT6_UI.flatMap(k=>{const o=cs[k]||{},n=num(o.n),p=num(o.p),K=k.toUpperCase(),d=!p&&(dishes()[k]||[]).find(x=>x[1]===n);
    if(d){fd[k]=d[0];return []}return [n?`${K} ${sg(n)}`:"",p?`${K} ${sg(p)}%`:""]}).filter(Boolean).join(", ");
  if(eff)rowsOf(c,"cons").push({on:true,name:"Stat food",eff});delete c.consStat};
// Blessing of Yggdrasil (Stappy, the Yggdrasil Staff's spirit, for 1 Yggdrasil Dew, up to 3 a day from Stappy, or 1 Zelstar; 1 hour, doesn't
// stack): all stats +7, ATK +30, MATK +30, HIT +5, FLEE +5 (in-game Yggdrasil Staff tooltip; Stappy's lines in the client say the same).
// The Blessing of Yggdrasil item (23481, from the MVP Subjugation Reward Boxes) gives the same for 1 hour: the same tick
const YGG_FX=[...["str","agi","vit","int","dex","luk"].map(k=>[k,7]),["atk",30],["matk",30],["hit",5],["flee",5]];
// effect lines the status window can't show, read before the usual options (they count whether or not "add on top" is ticked):
// "SP +5% every 5s" / "HP +20 every 5 sec" / "SP +2/s" -> restored per second (sp_regen, sp_regen_pct of Max SP, same for HP),
// "SP consumption -10%" -> sp_cost_percent, "Fixed cast -30%" -> fct_percent (only the highest % cut counts), "Crit damage +5%" -> crit_dmg,
// "Ranged damage +5%" -> range_dmg (bows and other ranged weapons), "Magic damage +5%" -> magic_dmg,
// "Base/Job EXP +50%" -> exp_base / exp_job, "Recovery items +20%" -> rec_item_pct (HP and SP items restore more), "Heal received +20%" -> heal_pct, "Casting cannot be interrupted" -> no_break. "All stats +5" is the six stats;
// "ATK/MATK +30" and "Max HP/Max SP +5%" are split into one line each
const TIMED_RE=/^(max\s*hp|mhp|hp|max\s*sp|msp|sp)\s*\+\s*(\d+(?:\.\d+)?)\s*(%?)\s*(?:every|per|\/)\s*(\d+(?:\.\d+)?)?\s*s(?:ec(?:onds?)?)?$/i;
function parseCons(txt){const lines=[],rest=[],N="([+-]\\s*\\d+(?:\\.\\d+)?)";
  const one=p=>{p=p.trim();if(!p)return;let m;
    // written as on the item: "+7 All Stats" -> "All Stats +7"; no sign ("HIT/FLEE 30") -> +
    if((m=p.match(/^([+-]\s*\d+(?:\.\d+)?%?)\s+(.+)$/)))p=`${m[2]} ${m[1]}`;
    if(!/[+-]\s*\d/.test(p))p=p.replace(/\s(\d+(?:\.\d+)?%?)(\s*(?:every|per|\/).*)?$/i," +$1$2");
    if((m=p.match(TIMED_RE))){const k=/hp/i.test(m[1])?"hp":"sp";lines.push([k+(m[3]?"_regen_pct":"_regen"),null,null,parseFloat(m[2])/(m[4]?parseFloat(m[4]):1)]);return}
    const pct=(re,...ts)=>{const x=p.match(new RegExp(re+"\\s*"+N+"\\s*%$","i"));if(x)ts.forEach(t=>lines.push([t,null,null,parseFloat(x[1].replace(/\s/g,""))]));return !!x};
    // "Damage to Boulder Dwarves +10%" (Nordfeld Beer): physical and magic damage against the monster group, as gear's lines are
    if((m=p.match(new RegExp("^(physical\\s*|magic(?:al)?\\s*)?damage\\s*(?:dealt\\s*)?(?:to|against|vs\\.?)\\s*boulder\\s*dwar(?:f|ves|fs)\\s*"+N+"\\s*%$","i")))){
      const v=parseFloat(m[2].replace(/\s/g,""));if(!/^mag/i.test(m[1]||""))lines.push(["physical_damage_percent","monster_group","boulder_dwarf",v]);
      if(!/^phys/i.test(m[1]||""))lines.push(["magic_damage_percent","monster_group","boulder_dwarf",v]);return}
    if(pct("^(?:skill\\s*)?sp\\s*consumption","sp_cost_percent"))return;
    if(pct("^fixed\\s*cast(?:ing)?(?:\\s*time)?","fct_percent"))return;
    if(pct("^cri(?:t(?:ical)?)?\\s*(?:damage|dmg)","crit_dmg"))return;
    if(pct("^ranged(?:\\s*physical)?\\s*(?:damage|dmg)","range_dmg"))return;
    if(pct("^(?:all\\s*element\\s*)?magic(?:al)?\\s*(?:damage|dmg)","magic_dmg"))return;
    if(pct("^(?:incoming\\s*)?heal\\s*(?:and|&|\\/)\\s*recovery\\s*items?(?:\\s*effect)?","heal_pct","rec_item_pct"))return;
    if(pct("^(?:recovery|healing)\\s*items?(?:\\s*effect)?","rec_item_pct"))return;
    if(pct("^(?:incoming\\s*)?heal(?:\\s*received)?(?:\\s*effect)?","heal_pct"))return;
    if(pct("^(?:item\\s*)?drop(?:\\s*rate)?(?:\\s*from\\s*monsters)?","drop"))return;
    if((m=p.match(/^(base|job|base\s*\/\s*job)?\s*exp\s*([+-]\s*\d+(?:\.\d+)?)\s*%$/i))){const v=parseFloat(m[2].replace(/\s/g,"")),w=m[1]||"base/job"; // "EXP +10%" alone: base and job EXP (every EXP buff counts for both)
      if(/base/i.test(w))lines.push(["exp_base",null,null,v]);if(/job/i.test(w))lines.push(["exp_job",null,null,v]);return}
    if(/^cast(?:ing)?\s*(?:can\s*not|cannot|can't)\s*be\s*interrupted$/i.test(p)){lines.push(["no_break",null,null,1]);return}
    if((m=p.match(/^all\s*stats?\s*([+-]\s*\d+)$/i))){STAT6_UI.forEach(k=>rest.push(k+" "+m[1]));return}
    // "ATK/MATK +30", "Cri damage / ranged damage / magic damage +5%": each name gets the value
    if((m=p.match(/^([a-z ]+(?:\/[a-z ]+)+?)\s*([+-].*)$/i))){m[1].split("/").forEach(n=>one(n.trim()+" "+m[2]));return}
    rest.push(p)};
  String(txt||"").split(/[,;\n]+/).forEach(one);
  const o=BUILD.parseOptions(rest.join(","));return {lines:[...lines,...o.lines],bad:o.bad}}
// Ragnarok Zero event consumables (30 minutes each), added as rows you can edit; values from the in-game tooltips (Ragnarok Zero Global).
// id: the item (its icon opens its details); note: what isn't counted
// the Agi Up Potion's ASPD (its box, 0 to 20; +1 when it's empty or not a number)
const agiUpAspd=()=>{const v=state.agiUpAspd;return v!=null&&v!==""&&Number.isFinite(+v)?Math.max(0,Math.min(20,Math.round(+v))):1};
const CONS_PRESETS=[
  // first in the list. Client: "EXP/item drop rate +10%" (30, 7 or 3 days) on the character that used it; like every EXP buff it
  // counts for base and job EXP. Its daily Yggdrasil Dew is the Blessing of Yggdrasil tick
  {name:"Essential Package",id:200878,eff:"Base/Job EXP +10%, Drop rate +10%"},
  {name:"Challenge Drink",id:23605,eff:"ATK/MATK +30, ATK/MATK +1%, HIT/FLEE +30, ASPD +1, SP consumption -5%, Fixed cast -30%"},
  {name:"Mimir's Well",id:23611,eff:"Max SP +10%, SP consumption -10%"},
  {name:"Small Mana Potion",id:23203,eff:"SP +5% every 5s"},
  {name:"Small Healing Potion",id:22817,eff:"HP +5% every 5s"},
  {name:"Unlimited Drink",id:23607,eff:"Max HP/Max SP +5%, Crit damage +5%, Ranged damage +5%, Magic damage +5%, Casting cannot be interrupted"},
  {name:"Premium Course Meal",id:23604,eff:"All stats +5, ATK/MATK +20"},
  {name:"Enriched Abrasive",id:102892,eff:"CRIT +30"},
  // excl: one of each group counts, the first ticked in this list. Client (Growth Elixir): "If a growth-type elixir is used while Inn
  // Buff is active, the Inn Buff effect will be removed. Inn Buff cannot be received while using a growth-type elixir"
  {name:"Growth Elixir",id:105743,eff:"Base/Job EXP +50%",excl:"growth",note:"doesn't stack with another growth elixir or the Inn Buff"},
  // not an item: resting at an inn during its service hours (each inn has its own; the hours aren't in the client), 30 minutes, 5,000z
  // (the innkeepers' dialogue). Its +10% is as players report it
  {name:"Inn Buff",eff:"Base/Job EXP +10%",excl:"growth",note:"rest at an inn in its service hours, 30 minutes; not with a Growth Elixir"},
  // client: "Increases item drop rate from monsters by 100% for 30 minutes"
  {name:"Bubble Gum",id:12210,eff:"Drop rate +100%"},
  {name:"Ale's Blessing",id:23608,eff:"Recovery items +20%, Heal received +20%"},
  // Gatchaman collaboration (until the 26 November 2026 maintenance): Condor Joe's feathers, 60 minutes each (data/news.js)
  {name:"Gorgeous Feather",id:105668,eff:"CRIT +5, ASPD +1"},
  {name:"Heavy Feather",id:105667,eff:"ATK +4%, MATK +3%"},
  {name:"Nimble Feather",id:105669,eff:"HIT/FLEE +15"},
  {name:"Sturdy Feather",id:105672,eff:"Max HP/Max SP +3%"},
  // not an event item: Brewer Burkel's daily quest gives one, Brewer Telsa sells more for 3,000z (data/shops.js)
  // the client: "ASPD increases slightly more for 30 minutes", on top of the ASPD potions and by AGI like them; how much isn't known
  // yet, so it counts as the ASPD in its box (state.agiUpAspd, one value for every character, +1 until someone measures it). It's
  // ticked per character like the others but shown in the ASPD potion section (sec)
  {name:"Agi Up Potion",id:102891,sec:"aspd",get eff(){return `ASPD +${agiUpAspd()}`},get show(){return `ASPD +${agiUpAspd()}`}},
  {name:"Nordfeld Beer",id:107452,eff:"Damage to Boulder Dwarves +10%"},
  // White Festa 2026 (deleted when the event ends, 7 January 2027): the snowman cookies, 10 minutes each, each also restoring 5% HP when
  // eaten (not counted). Festi's "After Attack Delay reduced by 10%" counts as ASPD +10%, as gear's does
  {name:"Snow Cookie",id:23549,eff:"HIT +30",note:"also restores 5% HP"},
  {name:"Winter Cookie",id:23550,eff:"ATK +4%",note:"also restores 5% HP"},
  {name:"Festi Cookie",id:23551,eff:"ASPD +10%",note:"After Attack Delay -10%; also restores 5% HP"},
  {name:"Flora Cookie",id:23552,eff:"MATK +3%",note:"also restores 5% HP"},
  // the guild tickets (event items, deleted when the event ends): one at random from the Guild Ticket Box. The client gives no duration
  {name:"Passion Guild Ticket",id:108172,eff:"ATK +3%"},
  {name:"Embrace Guild Ticket",id:108173,eff:"DEF +3, MDEF +1"},
  {name:"Calm Guild Ticket",id:108175,eff:"MATK +2%"},
  {name:"Wisdom Guild Ticket",id:108203,eff:"Max HP +50, Max SP +20"}];
// they're listed with a tick each, like the buffs from others: the ticked ones by name (c.consItems). Older saves added one as a row of
// its own in Consumables effects: a row that is exactly a listed item (same name and effect) becomes its tick, ticked if the row was
const consItemsOf=c=>{if(c.consStat||(c.pbuffs&&(c.pbuffs.agiFood||c.pbuffs.dexFood)))foodToRow(c);
  if(!c.consItems||typeof c.consItems!=="object")c.consItems={};const it=c.consItems;
  if(Array.isArray(c.cons)&&c.cons.length)c.cons=c.cons.filter(r=>{const p=CONS_PRESETS.find(x=>x.name===r.name&&x.eff===r.eff);if(!p)return true;if(r.on)it[p.name]=true;return false});
  return it};
// every row that counts: the listed items ticked, then your own rows in Consumables effects and Skill buffs ({on, name, eff, what})
// account buffs (client: "Effect applies to all characters on the server" for 30 or 7 days): ticked once for every character
// (state.acctBuffs, by name). The death one halves the server's death penalty (model.js deathRate), so it has no effect line
const ACCT_BUFFS=[{name:"Account EXP Buff",id:23463,eff:"Base/Job EXP +10%"},{name:"Account Drop Rate Buff",id:23464,eff:"Drop rate +10%"},
  {name:"Account Death Penalty Buff",id:23465,eff:"",info:"Death penalty -50%"}];
const acctBuffsOf=()=>{if(!state.acctBuffs||typeof state.acctBuffs!=="object")state.acctBuffs={};return state.acctBuffs};
const ownRows=c=>[...ACCT_BUFFS.filter(p=>p.eff&&acctBuffsOf()[p.name]).map(p=>({on:true,name:p.name,eff:p.eff,what:"Account"})),
  ...CONS_PRESETS.filter((p,i,L)=>consItemsOf(c)[p.name]&&!(p.excl&&L.slice(0,i).some(q=>q.excl===p.excl&&consItemsOf(c)[q.name])))
    .map(p=>({on:true,name:p.name,eff:p.eff,what:"Item"})),
  ...OWN_LISTS.flatMap(L=>rowsOf(c,L.key).filter(r=>r.on).map(r=>({...r,what:L.what})))];
// stacking: a cooked dish and Blessing of Yggdrasil don't add up, the higher one counts per stat; the listed items and your rows stack on top
// clans (Ragnarok Zero Global; as iRO Wiki's Clan System has it): a buff that stays on while you're
// a member, two stats +1, Max HP +30 and Max SP +10. It stacks with food and Blessing of Yggdrasil. It can't be switched off, so a
// typed status window always has it: only build mode adds it
const CLANS={sword:{name:"Sword Clan",st:["str","vit"]},archwand:{name:"Arch Wand Clan",st:["int","dex"]},goldenmace:{name:"Golden Mace Clan",st:["luk","int"]},crossbow:{name:"Crossbow Clan",st:["dex","agi"]}};
const clanLines=c=>{const x=c.mode==="build"&&CLANS[c.clan];return x?[...x.st.map(k=>[k,null,null,1]),["hp",null,null,30],["sp",null,null,10]]:[]};
const clanEff=x=>`${x.st.map(k=>k.toUpperCase()+" +1").join(", ")}, Max HP +30, Max SP +10`;
const consLines=()=>{const lines=[],bad=[],ygg=Object.fromEntries(C().yggOn?YGG_FX:[]),fd=foodOf(C());
  Object.entries(ygg).forEach(([t,v])=>{if(!STAT6_UI.includes(t))lines.push([t,null,null,v])});
  STAT6_UI.forEach(k=>{const n=Math.max(dishVal(k,fd[k]),mixVal(fd.mix),ygg[k]||0);if(n)lines.push([k,null,null,n])});
  lines.push(...clanLines(C()));
  ownRows(C()).forEach(r=>{const o=parseCons(r.eff);lines.push(...o.lines);bad.push(...o.bad.map(x=>`${r.name||r.what}: ${x}`))});return {lines,bad}};
// ---- ASPD potions and buffs from others, from the RO樂園攻速計算機 sheet (2026-09-07, "增益"). "aspd_mod" is the sheet's potion/skill
// value: it adds value × AGI/200 to ASPD1 (see build.js). Who can drink them and from which base level (lv): the potions' in-game text ----
const ASPD_POT={conc:{id:645,name:"Concentration Potion",mod:4},awak:{id:656,name:"Awakening Potion",mod:6,lv:40,no:["Acolyte","Priest","Bard","Dancer"]},
  bers:{id:657,name:"Berserk Potion",mod:9,lv:85,only:["Mage","Merchant","Swordsman","Wizard","Blacksmith","Alchemist","Knight","Crusader","Rogue"]}};
const potJobOk=(k,job=state.job)=>{const p=ASPD_POT[k];return !!p&&!(p.no||[]).includes(job)&&(!p.only||p.only.includes(job))};
// below the potion's base level it can't be drunk (a blank base level doesn't hold it back)
const potLvOk=(k,lv=num(C().baseLv))=>{const p=ASPD_POT[k];return !p||!p.lv||!(lv>0)||lv>=p.lv};
const potOk=(k,job=state.job,lv)=>potJobOk(k,job)&&potLvOk(k,lv);
// the potion in use: the one picked, else the strongest this job can drink (older saves had a flat "+ASPD" box instead)
const potKey=c=>potOk(c.potType)?c.potType:["bers","awak","conc"].find(k=>potOk(k));
const AXE_MACE=["One-handed axe","Two-handed axe","One-handed mace","Two-handed mace"];
// job: the class that casts it, the heading it's listed under; lv: [min, max, default, label]; fx(level) -> bonus lines; eff: what it does, when the lines don't say it plainly; how: where the numbers come from.
// Skill values are Zero's in-game skill text (data/skills.js), which differs from classic RO for several of them
const PBUFF=[
  {k:"blessing",job:"Acolyte",name:"Blessing",lv:[1,10,10],fx:l=>[["str",l],["int",l],["dex",l],["hit",2*l]]},
  // Clementia: Blessing Lv 10 (stats +10, HIT +20) and Job Lv / 10 on each: a Job Lv 70 Priest shows STR, INT, DEX +17 and HIT +27 (2026-11-14)
  {k:"clementia",job:"Priest",name:"Clementia",lv:[1,70,50,"Priest Job Lv"],fx:j=>{const v=10+Math.floor(j/10);return [["str",v],["int",v],["dex",v],["hit",v+10]]},
    how:"Blessing Lv 10 + Priest Job Lv/10"},
  {k:"incAgi",job:"Acolyte",name:"Increase AGI",lv:[1,10,10],fx:l=>[["agi",2+l],["aspd_percent",l]]},
  // Canto Candidus: Increase AGI Lv 10 (AGI +12, ASPD +10%) and Priest Job Lv / 10 on each, as Clementia: a Job Lv 70 Priest gives AGI +19,
  // ASPD +17%. Defaults to Job Lv 70, the value it had before it took a level
  {k:"canto",job:"Priest",name:"Canto Candidus",lv:[1,70,70,"Priest Job Lv"],fx:j=>{const v=Math.floor(j/10);return [["agi",12+v],["aspd_percent",10+v]]},
    how:"Increase AGI Lv 10 + Priest Job Lv/10"},
  // Angelus on Zero: Max HP +50 and VIT-based DEF +5% per level (the VIT / 2 part of soft DEF), 30 s × level, the caster's whole party
  {k:"angelus",job:"Acolyte",name:"Angelus",lv:[1,10,10],fx:l=>[["hp",50*l],["vit_def_percent",5*l]]},
  {k:"impositio",job:"Priest",name:"Impositio Manus",lv:[1,5,5],fx:l=>[["atk",5*l],["matk",5*l]]},
  {k:"assumptio",job:"Priest",name:"Assumptio",lv:[1,5,5],fx:l=>[["def",50*l],["heal_pct",2*l]]},
  // more from Zero's skill text (data/skills.js). Gloria's and Magnificat's levels only change how long they last.
  // pb_*: lines the page counts itself (pbSum in model.js): physical damage %, variable cast % and global delay % cuts, SP cost %, SP regen ×2
  {k:"gloria",job:"Priest",name:"Gloria",fx:()=>[["luk",30]]},
  {k:"magnificat",job:"Priest",name:"Magnificat",fx:()=>[["pb_sp_regen2",1]]},
  {k:"suffragium",job:"Priest",name:"Suffragium",lv:[1,3,3],fx:l=>[["pb_vct",[0,10,15,20][l]]]},
  // a weapon element, as an Endow (one at a time with them), with no spell bonus
  {k:"aspersio",job:"Priest",name:"Aspersio",el:"Holy",fx:()=>[],eff:"Weapon element Holy"},
  // Provoke, on the monster (Zero's skill text): its physical defense −(5 + 5 × Lv)%, its damage +(2 + 3 × Lv)%; not on bosses or Undead
  // (pb_prov_*, provMob in model.js). A Swordsman, Knight or Crusader casting it themselves ticks it here too
  {k:"provoke",job:"Swordsman",name:"Provoke (on the monster)",lv:[1,10,10],fx:l=>[["pb_prov_def",5+5*l],["pb_prov_dmg",2+3*l]],
    eff:l=>`Monster DEF −${5+5*l}%, its damage +${2+3*l}%; not on bosses or Undead`},
  // more on the monster (Zero's skill text). Signum Crucis: Demon and Undead monsters' physical defense −(10 + 4 × Lv)%; Mind Breaker:
  // MDEF −12% a level (its MATK +20% a level isn't counted: monsters' spells aren't in the maths); the Rogue's Divests (their levels only
  // change the strip chance): Helm INT −40% (soft MDEF), Shield DEF −15%, Armor VIT −40% (soft DEF), Weapon ATK −25% (damage taken).
  // The success chances aren't counted: a ticked one is taken to have landed
  {k:"signum",job:"Acolyte",name:"Signum Crucis (on the monster)",lv:[1,10,10],fx:l=>[["pb_sig_def",10+4*l]],eff:l=>`Demon and Undead monsters' DEF −${10+4*l}%`},
  {k:"mindBreaker",job:"Sage",name:"Mind Breaker (on the monster)",lv:[1,5,5],fx:l=>[["pb_mdef_cut",12*l]],eff:l=>`Monster MDEF −${12*l}% (its MATK +${20*l}%, not counted)`},
  {k:"divHelm",job:"Rogue",name:"Divest Helm (on the monster)",fx:()=>[["pb_int_cut",40]],eff:"Monster INT −40% (its soft MDEF)"},
  {k:"divShield",job:"Rogue",name:"Divest Shield (on the monster)",fx:()=>[["pb_def_cut",15]],eff:"Monster DEF −15%"},
  {k:"divArmor",job:"Rogue",name:"Divest Armor (on the monster)",fx:()=>[["pb_vit_cut",40]],eff:"Monster VIT −40% (its soft DEF)"},
  {k:"divWeapon",job:"Rogue",name:"Divest Weapon (on the monster)",fx:()=>[["pb_atk_cut",25]],eff:"Monster ATK −25%: less damage taken"},
  {k:"uproar",job:"Merchant",name:"Crazy Uproar",fx:()=>[["str",4],["atk",30]]},
  // Weapon Perfection: no weapon size penalty (its levels only change how long); a Blacksmith casting it themselves ticks it here too
  {k:"wperfect",job:"Blacksmith",name:"Weapon Perfection",fx:()=>[["pb_nosize",1]],eff:"No weapon size penalty"},
  {k:"pthrust",job:"Blacksmith",name:"Power Thrust",lv:[1,5,5],fx:l=>[["pb_phys",[0,5,5,10,10,15][l]]],how:"the party's share; the Blacksmith gets more"},
  // a Bard's songs don't stack with each other, nor a Dancer's dances, nor ensembles (one: the group, one of each at a time)
  // Impressive Riff: After Attack Delay −2% a level, so +20% at Lv 10 (the client's SkillDescript_enUS, 2026-11-12)
  {k:"riff",job:"Bard",one:"song",name:"Impressive Riff",lv:[1,10,10],fx:l=>[["aspd_percent",2*l]]},
  {k:"tablature",job:"Bard",one:"song",name:"Perfect Tablature",lv:[1,10,10],fx:l=>[["flee",l<10?18+2*l:40],["perfect_dodge",Math.ceil(l/2)]]},
  {k:"strings",job:"Bard",one:"song",name:"Magic Strings",lv:[1,10,10],fx:l=>[["pb_vct",2*l],["pb_acd",3*l]]},
  {k:"lutie",job:"Bard",one:"song",name:"Song of Lutie",lv:[1,10,10],fx:l=>[["hp_percent",l<10?9+l:20],["heal_pct",2*l]]},
  {k:"ballet",job:"Dancer",one:"dance",name:"Focus Ballet",lv:[1,10,10],fx:l=>[["hit",8*l]]},
  {k:"ladyLuck",job:"Dancer",one:"dance",name:"Lady Luck",lv:[1,10,10],fx:l=>[["crit",l],["crit_dmg",2*l]]},
  {k:"gypsy",job:"Dancer",one:"dance",name:"Gypsy's Kiss",lv:[1,10,10],fx:l=>[["sp_percent",l<10?9+l:20],["pb_sp_cost",-(5+l)]]},
  {k:"battleTheme",job:"Bard",one:"ens",name:"Battle Theme (ensemble)",lv:[1,5,5],fx:l=>[["atk",15+5*l],["def",15*l]]},
  // Acoustic Rhythm: Earth, Water, Fire and Wind resistance +3% a level (damage taken from monsters of those elements); its status
  // ailment resistance isn't part of the farming maths
  {k:"acoustic",job:"Bard",one:"ens",name:"Acoustic Rhythm (ensemble)",lv:[1,5,5],fx:l=>[["pb_res4",3*l]],
    eff:l=>`Damage from Earth, Water, Fire and Wind monsters −${3*l}%, status ailment resistance +${5*l}% (not counted)`},
  {k:"mental",job:"Bard",one:"ens",name:"Mental Sensing (ensemble)",lv:[1,5,5],fx:l=>[["exp_base",10+10*l],["exp_job",10+10*l]]},
  // Wind Walker: Zero's skill text and the client give no numbers; these are the values reported for it (2026-12-12): FLEE +1 per 2 levels,
  // movement speed +2% a level (movement isn't part of the farming maths)
  {k:"windWalker",job:"Hunter",name:"Wind Walker",lv:[1,10,10],fx:l=>[["flee",Math.ceil(l/2)]],eff:l=>`FLEE +${Math.ceil(l/2)}, movement speed +${2*l}% (not counted)`},
  {k:"epoison",job:"Assassin",name:"Enchant Poison",el:"Poison",fx:()=>[],eff:"Weapon element Poison"},
  {k:"adren",job:"Blacksmith",name:"Adrenaline Rush",w:AXE_MACE,lv:[1,5,5],fx:l=>[["aspd_mod",6],["aspd_percent",10],["hit",5+3*l]],how:"axes and maces; HIT +5 + 3 per level from Zero's skill text"},
  // a party Sage's Endow: your weapon's element (both hands) at no cost to you, and +1% a level to your spells of that element. One at
  // a time (a new Endow replaces the old one). It and an Element tile (converter, your own skill) are one weapon element: the last one
  // ticked stays (an older save with both still lets the Element tile win, see pEndow in model.js)
  ...[["endowFire","Endow Blaze","Fire"],["endowWater","Endow Tsunami","Water"],["endowWind","Endow Tornado","Wind"],["endowEarth","Endow Quake","Earth"]]
    .map(([k,name,el])=>({k,job:"Sage",name,el,lv:[1,5,5],fx:()=>[],eff:l=>`Weapon element ${el}, ${el} spells +${l}%`})),
  // a party Sage's ground skill you stand in (Zero's skill text, Lv 1 to 5): its element's damage +10/14/17/19/20%, on your physical
  // attacks and spells of that element (gel, read in bonusParts, model.js), and a stat line. Ground skills don't overlap: one at a time
  ...[["volcano","Volcano","Fire",l=>[["atk",5+5*l],["matk",5+5*l]]],["deluge","Deluge","Water",l=>[["hp_percent",[0,5,9,12,14,15][l]]]],
    ["whirlwind","Whirlwind","Wind",l=>[["flee",3*l]]]].map(([k,name,gel,fx])=>({k,job:"Sage",name,gel,lv:[1,5,5],fx,
    eff:l=>`${gel} damage +${PB_GROUND_PCT[l]}%, `+fx(l).map(([t,v])=>PB_LABEL[t]?PB_LABEL[t](v):`${t.toUpperCase()} +${v}`).join(", ")}))];
const PB_GROUND_PCT=[0,10,14,17,19,20];
// the heading a job's buffs go under: a Priest's with the Acolyte's
const PB_GROUPS={Acolyte:"Acolyte / Priest",Priest:"Acolyte / Priest",Merchant:"Merchant / Blacksmith",Blacksmith:"Merchant / Blacksmith",Bard:"Bard / Dancer",Dancer:"Bard / Dancer"};
const pbGroup=j=>PB_GROUPS[j]||j;
// the headings' order
const PB_ORDER=["Swordsman","Acolyte / Priest","Merchant / Blacksmith","Bard / Dancer","Hunter","Assassin","Rogue","Sage"];
// each buff's skill, for its icon
const PB_ICON={blessing:"blessing",clementia:"clementia",incAgi:"increase-agility",angelus:"angelus",impositio:"impositio-manus",assumptio:"assumptio",canto:"cantocandidus",riff:"impressive-riff",adren:"adrenaline-rush",endowFire:"endow-blaze",endowWater:"endow-tsunami",endowWind:"endow-tornado",endowEarth:"endow-quake",volcano:"volcano",deluge:"deluge",whirlwind:"whirlwind",
  gloria:"gloria",magnificat:"magnificat",suffragium:"suffragium",aspersio:"aspersio",uproar:"crazy-uproar",pthrust:"power-thrust",tablature:"perfect-tablature",
  strings:"magic-strings",lutie:"song-of-lutie",ballet:"focus-ballet",ladyLuck:"lady-luck",gypsy:"gypsys-kiss",battleTheme:"battle-theme",mental:"mental-sensing",epoison:"enchant-poison",windWalker:"wind-walker",acoustic:"acoustic-rhythm",provoke:"provoke",wperfect:"weapon-perfection",
  signum:"signum-crucis",mindBreaker:"mind-breaker",divHelm:"divest-helm",divShield:"divest-shield",divArmor:"divest-armor",divWeapon:"divest-weapon"};
const pbuffOf=c=>{if(!c.pbuffs||typeof c.pbuffs!=="object")c.pbuffs={};return c.pbuffs};
const pbLv=(b,o)=>b.lv?Math.min(b.lv[1],Math.max(b.lv[0],num(o.lv,b.lv[2]))):0;
// what it does at level lv (the level you typed, else the default)
const PB_LABEL={aspd_percent:v=>`ASPD +${v}%`,aspd_mod:v=>`potion/skill value ${v}`,hp:v=>`Max HP +${v}`,vit_def_percent:v=>`VIT DEF +${v}%`,heal_pct:v=>`Heal received +${v}%`,hp_percent:v=>`Max HP +${v}%`,
  sp_percent:v=>`Max SP +${v}%`,perfect_dodge:v=>`Perfect Dodge +${v}`,crit_dmg:v=>`Critical damage +${v}%`,exp_base:v=>`EXP +${v}%`,exp_job:()=>"",
  pb_phys:v=>`Physical damage +${v}%`,pb_vct:v=>`Variable cast time −${v}%`,pb_acd:v=>`Global delay −${v}%`,pb_sp_cost:v=>`SP consumption ${v}%`,pb_sp_regen2:()=>"Natural SP regen ×2"};
const pbEff=(b,lv=b.lv?b.lv[2]:0)=>(typeof b.eff==="function"?b.eff(lv):b.eff)||b.fx(lv).map(([t,v])=>PB_LABEL[t]?PB_LABEL[t](v):`${t.toUpperCase()} +${v}`).filter(Boolean).join(", ")+(b.how?` (${b.how})`:"");
// the tile's text, an element named in it ("Weapon element Fire", "Fire damage +20%") in its colour as elsewhere
const pbEffHtml=(b,lv)=>esc(pbEff(b,lv)).replace(new RegExp(`\\b(${AE.join("|")})\\b(?= damage| spells| and | monsters(?!')|$|,)`,"g"),'<span class="el $1">$1</span>');
// a buff counts when ticked and it fits your weapon. It doesn't stack with the same buff switched on under Your skills, and
// Clementia (the advanced Blessing) replaces Blessing, Canto Candidus (the advanced Increase AGI) replaces Increase AGI: a character
// has one of each pair, so ticking one unticks the other, and it replaces your own Blessing / Increase AGI from the Skills card too
const PB_SELF={blessing:"blessing",incAgi:"increase-agility",angelus:"angelus",impositio:"impositio-manus",adren:"adrenaline-rush",volcano:"volcano",deluge:"deluge",whirlwind:"whirlwind",
  pthrust:"power-thrust",tablature:"perfect-tablature",ladyLuck:"lady-luck",ballet:"focus-ballet",battleTheme:"battle-theme"},PB_OVER={blessing:"clementia",incAgi:"canto"};
const PB_PAIRS=[["blessing","clementia"],["incAgi","canto"]];
const pbTicked=(k,c)=>!!(pbuffOf(c)[k]||{}).on;
// your own Skills card buff (skills.js skillEffects) that a ticked advanced buff from others replaces
const pbOverOwn=(slug,c)=>{const k=Object.keys(PB_SELF).find(x=>PB_SELF[x]===slug);return !!(k&&PB_OVER[k]&&pbTicked(PB_OVER[k],c))};
const pbOn=(b,c)=>{if(!pbTicked(b.k,c)||(b.w&&!b.w.includes(c.weapon)))return false;const own=PB_SELF[b.k];
  if(own&&(c.buffs||{})[own]&&skLv(c,own))return false;return !(PB_OVER[b.k]&&pbTicked(PB_OVER[b.k],c))};
function aspdBuffLines(c=C()){const out=[];if(c.potOn){const k=potKey(c);if(k)out.push(["aspd_mod",null,null,ASPD_POT[k].mod])}
  PBUFF.forEach(b=>{if(pbOn(b,c))b.fx(pbLv(b,pbuffOf(c)[b.k])).forEach(([t,v])=>out.push([t,null,null,v]))});return out}
// what raises your ASPD, for its tile in Your numbers: the potion, the buffs from others and your own Skills card buffs that have ASPD lines
const ASPD_LINE_T=["aspd","aspd_percent","aspd_mod","agi"];
function aspdFrom(c=C()){const out=[];if(c.potOn){const k=potKey(c);if(k)out.push(ASPD_POT[k].name)}
  PBUFF.forEach(b=>{if(pbOn(b,c)&&b.fx(pbLv(b,pbuffOf(c)[b.k])).some(([t])=>ASPD_LINE_T.includes(t)))out.push(b.name.replace(/ \(.*\)$/,""))});
  if(hasTree(c)){const S=skOf(state.job);Object.keys(c.buffs||{}).forEach(k=>{if(c.buffs[k]&&SK_BUFF[k]&&S[k]&&skLv(c,k)&&!pbOverOwn(k,c)&&(!SK_BUFF[k].w||SK_BUFF[k].w.includes(c.weapon))
    &&skillEffects({...c,buffs:{[k]:true}}).buffStat.some(([t])=>ASPD_LINE_T.includes(t)))out.push(S[k].name.trim())})}
  return out}
// one line type summed over the buffs from others that count (Assumptio's Heal received % for consSum)
const pbSum=(t,c=C())=>aspdBuffLines(c).reduce((a,b)=>a+(b[0]===t?b[3]:0),0);
// status-window mode: the typed numbers are read with consumables off, so their effect is added here into EFF (see cf).
// Unticking "addOnTop" says the typed numbers already include them, so nothing is added
const addOnTop=c=>c.mode!=="build"&&c.addOnTop!==false;
function applyConsumables(){EFF=null;const c=C();if(!addOnTop(c))return;const lines=[...consLines().lines,...(SKFX?SKFX.buffStat:[]),...aspdBuffLines(c)];if(!lines.length)return;
  const A={};lines.forEach(([t,,,v])=>A[t]=(A[t]||0)+v);const g=k=>A[k]||0,f=Math.floor;
  // stat buffs move status ATK / MATK / HIT / FLEE / DEF / CRIT / ASPD through the same formulas (only for stats you typed);
  // "STR +10%" is a share of the typed stat plus the flat bonuses, rounded down as in build.js
  const stAdd=k=>{const t=statVal(c,k);return g(k)+(t!=null?Math.floor((t+g(k))*g(k+"_percent")/100):0)};
  const tmp={...c,st:{...(c.st||{})},intTxt:c.intTxt};STATS.forEach(k=>{const v=stAdd(k);if(v&&statVal(c,k)!=null)tmp.st[k]=`${c.st[k]}+${v}`});
  {const v=stAdd("int");if(v)tmp.intTxt=`${c.intTxt||0}+${v}`}
  const b0=derived(c),b1=derived(tmp),d=k=>(b1[k]||0)-(b0[k]||0);
  const parts=t=>{const p=String(t||"0").split("+").map(x=>parseFloat(x)||0);return [p[0]||0,p.slice(1).reduce((a,x)=>a+x,0)]};
  const [as,ag]=parts(c.atkTxt),[ms,mg]=parts(c.matkTxt),[ds,dh]=parts(c.defTxt);
  // ATK % isn't in the status window: it goes to atkPct, which the damage model adds next to the race / size cards
  const atkSt=as+d("atk"),atkGear=ag+g("atk");
  const matkSt=ms+d("matk"),matkTot=matkSt+mg+g("matk"); // MATK % isn't in the window either: matkPct
  // ASPD as in build.js: stat term and potion/skill value × AGI/200 go into ASPD1, then ASPD % and flat ASPD, rounded down
  let aspd=num(c.aspd,170)+d("aspdTerm")+g("aspd_mod")*(statVal(tmp,"agi")||0)/200;const a1=aspd;aspd=Math.min(BUILD.aspdCap(c.baseLv),Math.floor(aspd+(195-aspd)*g("aspd_percent")/100+g("aspd")+1e-9));
  // its parts, for Show the working (js/model.js aspdWk)
  const aspdWk={typed:num(c.aspd,170),term:d("aspdTerm"),mod:g("aspd_mod"),agi:statVal(tmp,"agi")||0,a1,pct:g("aspd_percent"),flat:g("aspd"),aspd};
  const vit0=statVal(c,"vit"),vit1=statVal(tmp,"vit"),int0=statVal(c,"int"),int1=statVal(tmp,"int");
  // Angelus's VIT-based DEF % goes on the soft DEF (needs the VIT you typed)
  const vitDef=vit1!=null?BUILD.vitDefAdd(vit1,g("vit_def_percent")):0;
  const hp=num(c.maxHp)>0?f((num(c.maxHp)*(vit0!=null?(100+vit1)/(100+vit0):1)+g("hp"))*(1+g("hp_percent")/100)):c.maxHp;
  const sp=num(c.maxSp)>0?f((num(c.maxSp)*(100+int1)/(100+int0)+g("sp"))*(1+g("sp_percent")/100)):c.maxSp;
  EFF={atkTxt:`${atkSt}+${atkGear}`,matkTxt:`${matkSt}+${matkTot-matkSt}`,hitTxt:String(sumStat(c.hitTxt)+d("hit")+g("hit")),fleeTxt:String(sumStat(c.fleeTxt)+d("flee")+g("flee")),
    atkPct:num(c.atkPct)+g("atk_percent"),matkPct:num(c.matkPct)+g("matk_percent"),defTxt:`${ds+d("def")+vitDef}+${dh+g("def")}`,crit:num(c.crit)+d("crit")+g("crit"),aspd,aspdWk,maxHp:hp,maxSp:sp,st:tmp.st,intTxt:tmp.intTxt}}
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
  // The ticked one shows your ASPD with it and what it costs (potInfo, events.js)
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
// ---- equipment stats (status-window mode): the % lines from the game's Equipment Stats window, as rows {by, t, ch, v} ----
// [kind, label, has a Phys / Magic choice, flat (no %)]
const EQ_KINDS=[["race","Damage to race",true],["size","Damage to size",true],["ele","Damage to element",true],["kind","Damage to boss / normal",true],["group","Damage to monster group",true],
  ["all","Damage to all monsters",true],["myEle","Magic damage of an element (your spells)"],["critRace","CRIT when attacking race",false,true],["takenRace","Damage taken from race"],["takenSize","Damage taken from size"],["takenEle","Damage taken from element"],["takenKind","Damage taken from boss / normal"],
  ["ignRace","Ignore DEF / MDEF of race",true],["ignSize","Ignore DEF / MDEF of size",true],["ignEle","Ignore DEF / MDEF of element",true],["ignKind","Ignore DEF / MDEF of boss / normal",true],
  ["exp","EXP gained from monsters"],["expRace","EXP gained from race"],["spCost","Skill SP consumption"],["spRec","SP recovery (natural regen)"],["hpRec","HP recovery (natural regen)"]];
const EQ_TARGETS={race:()=>RACES,size:()=>[["S","Small"],["M","Medium"],["L","Large"]],ele:()=>AE,kind:()=>[["boss","Boss"],["normal","Normal"]],group:()=>[["Boulder Dwarf","Boulder Dwarves"]],
  ignRace:()=>RACES,ignSize:()=>EQ_TARGETS.size(),ignEle:()=>AE,ignKind:()=>EQ_TARGETS.kind(),myEle:()=>AE,critRace:()=>RACES,takenRace:()=>RACES,takenSize:()=>EQ_TARGETS.size(),takenEle:()=>AE,takenKind:()=>[["boss","Boss"],["normal","Normal"]],expRace:()=>RACES};
// older saves had one race / size / element box each; turn them into rows once
const eqOf=c=>{if(!Array.isArray(c.eq))c.eq=[];
  [["raceSel","racePct","raceType","race"],["sizeSel","sizePct","sizeType","size"],["elSel","elPct","elType","ele"]].forEach(([s,p,t,by])=>{
    if(c[s]&&num(c[p]))c.eq.push({by,t:c[s],ch:c[t]||"both",v:num(c[p])});delete c[s];delete c[p];delete c[t]});return c.eq};
const IGN_BY={ignRace:"race",ignSize:"size",ignEle:"ele",ignKind:"kind"};
function eqToBx(c){const o={phys:{all:0,race:{},size:{},ele:{},kind:{},group:{}},magic:{all:0,race:{},size:{},ele:{},kind:{},group:{}},myEle:{},critRace:{},taken:{race:{},size:{},ele:{},kind:{}},exp:{all:0,race:{}},spCost:0,spRec:0,hpRec:0,
    ign:{def:{race:{},size:{},ele:{},kind:{}},mdef:{race:{},size:{},ele:{},kind:{}}}};
  const add=(m,k,v)=>{m[k]=(m[k]||0)+v};
  eqOf(c).forEach(r=>{const v=num(r.v);if(!v)return;
    if(["race","size","ele","kind","group"].includes(r.by)){if(r.ch!=="magic")add(o.phys[r.by],r.t,v);if(r.ch!=="phys")add(o.magic[r.by],r.t,v)}
    else if(r.by==="all"){if(r.ch!=="magic")o.phys.all+=v;if(r.ch!=="phys")o.magic.all+=v}
    // ignore rows: Physical is DEF, Magic is MDEF
    else if(IGN_BY[r.by]){if(r.ch!=="magic")add(o.ign.def[IGN_BY[r.by]],r.t,v);if(r.ch!=="phys")add(o.ign.mdef[IGN_BY[r.by]],r.t,v)}
    else if(r.by==="myEle")add(o.myEle,r.t,v);else if(r.by==="critRace")add(o.critRace,r.t,v);else if(r.by.startsWith("taken"))add(o.taken[{takenRace:"race",takenSize:"size",takenEle:"ele",takenKind:"kind"}[r.by]],r.t,v);
    else if(r.by==="exp")o.exp.all+=v;else if(r.by==="expRace")add(o.exp.race,r.t,v);else if(r.by==="spCost")o.spCost+=v;else if(r.by==="spRec")o.spRec+=v;else if(r.by==="hpRec")o.hpRec+=v});return o}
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
// ---- the equipment window, drawn like the game's Equipped Items: your job's look (data/sprites.js, tools/export_sprites.py; gender and
// hair style per account, state.look) between two columns of slots in the game's order, each with its icon and its name as the game
// shows it. A slot opens its row of the table below. Special Equip holds the costume enchant stones, the Taming Ring and other special
// equipment ----
const EW_L=["headTop","headLow","weapon","garment","acc1"],EW_R=["headMid","armor","shield","shoes","acc2"];
let EW_TAB="normal";
// the sheets of job looks and of hair styles (palette indices, coloured with the clothes or hair colour's palette), drawn into the
// window's canvas and the Skill tree's class picker once they load. Both are data: URLs (jobData, hairData), since reading their
// pixels is refused for an image from a file opened from disk
const ewImg=k=>typeof JOB_SPRITES!=="undefined"&&typeof Image!=="undefined"&&Object.assign(new Image(),{src:JOB_SPRITES[k+"Data"],onload:()=>drawLook(document)});
const EW_SHEET=ewImg("job"),EW_HAIR=ewImg("hair"),EW_PX=new Map();
// a loaded sheet's pixels, read once
const ewPx=im=>{if(!EW_PX.has(im)&&im&&im.complete&&im.naturalWidth){const c=document.createElement("canvas"),g=c.getContext("2d",{willReadFrequently:true});
  c.width=im.naturalWidth;c.height=im.naturalHeight;g.drawImage(im,0,0);EW_PX.set(im,g.getImageData(0,0,c.width,c.height))}return EW_PX.get(im)};
// a sprite's palette in one colour (data/sprites.js hairPal, bodyPal, transPal): index -> "rrggbb"
function ewPal(p,color){const hex=(s,k)=>s.slice(k*6,k*6+6),pal={};
  for(let k=0;k<p.i.length/2;k++)pal[parseInt(p.i.substr(k*2,2),16)]=hex(p.b,k);
  for(let k=0;k<p.d.length/2;k++)pal[parseInt(p.d.substr(k*2,2),16)]=hex(p.c[color],k);
  return pal}
const ewColors=(sex,n)=>((((typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES.hairPal)||{})[sex]||{})[n]||{c:[""]}).c.length;
// the clothes colours of the body drawn: the transcendent look's or the job's own (a Novice's for a job with no look)
const ewBodyPal=()=>{const S=JOB_SPRITES,tj=ewTrans(S),t=!!(state.look.trans&&tj),bj=t?tj:S.body[state.job]||S.body.Novice;
  return ((S[t?"transPal":"bodyPal"]||{})[t||S.body[state.job]?state.job:"Novice"]||{})[ewSex(bj)]};
// "+7 Double Healing Shining Clip": refine, then the cards' names before the item name (Double / Triple / Quadruple for repeats) or after it
function gameName(g){const it=g&&g.id&&BUILD.item(g.id);if(!it)return "";const pre=[],post=[],n={};
  (g.cards||[]).filter(Boolean).forEach(id=>{const c=BUILD.item(id)||{id},a=cardName(c);if(!a)return;n[a]=(n[a]||0)+1;
    if(n[a]===1)(c.affixPos==="suffix"||/^of /i.test(a)?post:pre).push(a)});
  const rep=a=>{const x=["","","Double ","Triple ","Quadruple "][n[a]]||"";return /^of /i.test(a)?"of "+x+a.slice(3):x+a};
  return [num(g.refine)?`+${num(g.refine)}`:"",...pre.map(rep),it.name,...post.map(rep)].filter(Boolean).join(" ")}
const ewSlot=(k,label,name,ico,right)=>`<button type="button" class="ewSlot${right?" r":""}${name?"":" empty"}" data-ewslot="${k}" title="${esc(`${label}: ${name||"empty"}`)}">${ico}<span class="ewName">${esc(name||label)}</span></button>`;// an empty slot shows its name, muted, as the game's tiles do
const ewNone=right=>`<div class="ewSlot empty none${right?" r":""}" aria-hidden="true"><span class="ico none"></span></div>`;
// the body at the feet, the head on the body's anchor; Bards are always male and Dancers female
const ewSex=bj=>bj[state.look.sex]?state.look.sex:Object.keys(bj)[0];
const ewHairs=sex=>Object.keys(((typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES.head)||{})[sex]||{}).length;
// Zero has no transcendent jobs, so a 2nd job can wear its transcendent job's look (data/sprites.js trans), switched in game with a
// Costume Change Ticket
const EW_TRANS={Knight:"Lord Knight",Crusader:"Paladin",Wizard:"High Wizard",Sage:"Professor",Hunter:"Sniper",Bard:"Clown",Dancer:"Gypsy",
  Priest:"High Priest",Monk:"Champion",Blacksmith:"Whitesmith",Alchemist:"Creator",Assassin:"Assassin Cross",Rogue:"Stalker"};
const ewTrans=S=>EW_TRANS[state.job]&&S.trans&&S.trans[state.job];
// what a look shows of what it wears (data/costumelooks.js): its headgear views in the order the client stacks them (lower, upper,
// middle), its garment's view, and its weapon's and shield's (in the moving preview only). Each headgear slot shows, as in game, the costume in it, else the normal headgear (L.gear); a piece in
// two or three slots shows from its highest (upper, middle, lower) and leaves the others empty, so a costume in that slot hides all of
// it. The garment is the costume one, else the normal one
function wornOf(L){const CL=typeof COSTUME_LOOKS!=="undefined"&&COSTUME_LOOKS,cos=L.cos||{},gear=L.gear||{},look=id=>CL&&id&&CL.items[id];
  const slotsOf=id=>(typeof COSTUMES!=="undefined"&&COSTUMES[id])||(CL&&(CL.cos[id]||CL.gear[id]))||[];
  const shown=k=>{for(const w of [cos,gear])if(w[k])return ["upper","middle","lower"].find(s=>slotsOf(w[k]).includes(s))===k?w[k]:null;return null};
  const r=look(cos.garment||gear.garment);
  // a two-handed weapon is in the shield's slot too: no shield then
  const wp=look(gear.weapon),sh=gear.shield!==gear.weapon&&look(gear.shield);
  return {head:["lower","upper","middle"].map(shown).map(look).filter(x=>x&&x[0]==="h").map(x=>x[1]),robe:r&&r[0]==="r"?r[1]:null,
    weapon:wp&&wp[0]==="w"?wp[1]:null,shield:sh&&sh[0]==="s"?sh[1]:null}}
// what a gear set (gearSet's) wears, as a look's {gear, cos}: its headgear, garment, weapon and shield (one that's a costume, "[Costume] ...", with the
// costumes) and the costumes in Special equipment, each in every slot it takes, a later one taking off what was in them. Pieces the
// client has no look for are left out
function wornFromSet(b){const CL=typeof COSTUME_LOOKS!=="undefined"&&COSTUME_LOOKS,w={gear:{},cos:{}};if(!CL||!b)return w;
  const cosSlots=id=>(typeof COSTUMES!=="undefined"&&COSTUMES[id])||CL.cos[id];
  const put=(kind,id)=>{const c=w[kind],sl=(kind==="cos"?cosSlots(id):CL.gear[id])||[];
    sl.forEach(k=>{const o=c[k];if(o)Object.keys(c).forEach(s=>{if(c[s]===o)delete c[s]})});
    sl.forEach(k=>{if(["upper","middle","lower","garment","weapon","shield"].includes(k))c[k]=id})};
  const ids=a=>[...new Set(a.map(x=>+x).filter(x=>x&&CL.items[x]))];
  ids(["headTop","headMid","headLow","garment"].map(k=>((b.gear||{})[k]||{}).id)).forEach(id=>put(cosSlots(id)?"cos":"gear",id));
  ids(["weapon","shield"].map(k=>((b.gear||{})[k]||{}).id)).forEach(id=>put("gear",id));
  ids(Object.values((b.special||{}).costume||{})).forEach(id=>put("cos",id));
  return w}
// the body a look is drawn with (data/sprites.js): the job's own (a Novice's for a job with no look), its transcendent look (trans, a 2nd
// job's), riding a mount (ride: true for the Halter Lead's, "peco" for a Knight's or Crusader's Peco Peco), or both, where the client
// has it. set: the body per gender; pal: its clothes colours' set; key: "<job>", "<job>+", "<job>~", "<job>+~", "<job>@" or "<job>+@",
// as the garment sheets and animated looks name it
const LOOK_SETS={"":"body","+":"trans","~":"ride","+~":"rideTrans","@":"peco","+@":"pecoTrans"};
function lookBody(job,trans,ride){const S=JOB_SPRITES,j=S.body[job]?job:"Novice",t=!!(trans&&EW_TRANS[j]&&(S.trans||{})[j]);
  const m=ride==="peco"?"@":ride?"~":"",r=!!(m&&(S[LOOK_SETS[(t?"+":"")+m]]||{})[j]),sfx=(t?"+":"")+(r?m:""),set=LOOK_SETS[sfx];
  return {job:j,trans:t,ride:r?(m==="@"?"peco":true):false,key:j+sfx,set:S[set][j],pal:set+"Pal"}}
// a job's look as a canvas placed from the feet (in an .ewFeet), painted by drawLook once the sheets load: L is a look like state.look
// ({sex, hair, color, dye}, cos: the costumes worn and gear: the normal headgear and garment, each {upper, middle, lower, garment: item
// id}, ride: on the Halter Lead's mount, or "peco" a Peco Peco), trans a 2nd job's transcendent look. A job with no look of its own (or no look for the gender)
// takes the Novice's, or its one gender's
function lookCanvas(job,L,trans){const S=typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES;if(!S)return "";
  const lb=lookBody(job,trans,L.ride),bj=lb.set,sex=bj[L.sex]?L.sex:Object.keys(bj)[0],b=bj[sex],
    hs=S.head[sex]||{},hair=hs[L.hair]?L.hair:1,h=hs[hair],pk=lb.pal,pj=lb.job;
  // what it wears (wornOf): headgear on the head anchor, the garment from the feet on this body's garment sheet, behind the body: the
  // look stands facing you, which the client always draws with the garment behind (its spreditinfo layer tables)
  const CL=typeof COSTUME_LOOKS!=="undefined"&&COSTUME_LOOKS,w=wornOf(L),rk=lb.key;
  // a headgear that draws nothing facing you (a ponytail behind the head: all 0) adds nothing; turning in the preview shows it
  const acc=w.head.map(v=>(CL.head.at[v]||{})[sex]).filter(a=>a&&a[2]),rs=w.robe&&CL.robe.bodies[rk],ra=rs&&(rs.at[w.robe]||{})[sex];
  // body and head go into one canvas at the sprites' own size, which the page then scales: as separate boxes each rounded to the
  // screen's pixels on its own, so at some zooms the head sat a pixel off the body
  const parts=[[...b.slice(0,4),b[4],b[5]],...h?[[...h.slice(0,4),b[6]+h[4],b[7]+h[5]]]:[],...acc.map(a=>[...a.slice(0,4),b[6]+a[4],b[7]+a[5]]),...ra?[ra]:[]];
  const l=Math.min(...parts.map(p=>p[4])),t=Math.min(...parts.map(p=>p[5])),r=Math.max(...parts.map(p=>p[4]+p[2])),bt=Math.max(...parts.map(p=>p[5]+p[3]));
  const at=(p,x,y)=>[...p.slice(0,4),x-l,y-t].join(","),bp=((S[pk]||{})[pj]||{})[sex],dye=bp&&L.dye<bp.c.length?L.dye:0,color=L.color<ewColors(sex,hair)?L.color:0;
  return `<canvas class="ewPic" width="${r-l}" height="${bt-t}" style="left:${l}px;top:${t}px" data-body="${at(b,b[4],b[5])}" data-pal="${pk},${pj},${sex}" data-dye="${dye}"${h?` data-head="${at(h,b[6]+h[4],b[7]+h[5])}" data-hair="${sex},${hair},${color}"`:""}`+
    `${acc.length?` data-acc="${acc.map(a=>at(a,b[6]+a[4],b[7]+a[5])).join(";")}"`:""}${ra?` data-robe="${rk},${at(ra,ra[4],ra[5])}"`:""}></canvas>`}
// the look as drawn now: the body (the transcendent look's with Trans on), its gender, and the hair style, hair colour and clothes
// colour that fit it (an out-of-range one shows as the first)
function ewLookNow(){const S=JOB_SPRITES,tj=ewTrans(S),bj=(state.look.trans&&tj)||S.body[state.job]||S.body.Novice,sex=ewSex(bj),hs=S.head[sex]||{};
  const hair=hs[state.look.hair]?state.look.hair:1,nc=ewColors(sex,hair),color=state.look.color<nc?state.look.color:0;
  // clothes colour 0 is undyed, 1 and up the client's dyes for this body
  const bp=ewBodyPal(),nd=bp?bp.c.length:0,dye=state.look.dye<nd?state.look.dye:0;
  return {S,tj,bj,sex,one:Object.keys(bj).length<2,hair,nh:ewHairs(sex),nc,color,bp,nd,dye}}
// Ragnarok Zero has no zeny stylist (iRO's): a new style or color after character creation takes a paid KP shop item (New Style
// Coupon, 7622), and clothes color a Clothing Dye Coupon or Clothing Dye Coupon II (6046, 6047), the transcendent look's too
const EW_HAIR_TIP="Changing it after character creation takes a paid KP shop item, such as a New Style Coupon.";
const EW_DYE_TIP="A Clothing Dye Coupon or Clothing Dye Coupon II (KP shop) changes it, on the transcendent look too. The dye stays through a job change, but can look different on the new job.";
// which grid of choices is open under the Look panel (EW_PICK: "hair", "color", "dye" or null): a button per choice beats stepping
// through 40-odd hair styles one at a time
let EW_PICK=null;
const ewChev='<svg class="ic ewChev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
// the character in the window, wearing what the tab shows
function lookHtml(worn){return typeof JOB_SPRITES==="undefined"?"":`<div class="ewStage"><div class="ewFeet">${lookCanvas(state.job,{...state.look,...worn},state.look.trans)}</div></div>`}
// the Look panel beside the window: gender (M / F; the one a job doesn't have greyed out, Bards are male only and Dancers female), a 2nd
// job's own look or its transcendent job's, then a button for hair style, hair colour and clothes dye that opens the grid of them all
function ewLookCtl(){const S=typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES;if(!S)return "";const v=ewLookNow();
  const pal=S.hairPal&&S.hairPal[v.sex]&&S.hairPal[v.sex][v.hair],swatch=pal?pal.c[v.color].substr(pal.k*6,6):"",dyeSwatch=v.bp?v.bp.c[v.dye].substr(v.bp.k*6,6):"";
  const radio=(k,x,on,label,extra="")=>`<button type="button" role="radio" data-ew${k}="${x}" aria-checked="${on}"${extra}>${esc(label)}</button>`;
  const sexBtn=s=>radio("sex",s,v.sex===s,s==="f"?"F":"M",v.one&&v.sex!==s?` disabled title="${esc(state.job)}s are ${v.sex==="f"?"female":"male"} only"`:` title="${s==="f"?"Female":"Male"}"`);
  const row=(label,ctl)=>`<span class="ewLbl">${label}</span>${ctl}`;
  const open=(k,label,val,sw)=>row(label,`<button type="button" class="small ewOpen" data-ewopen="${k}" aria-expanded="${EW_PICK===k}" aria-controls="ewPicker" aria-label="${label} ${val}: pick from all of them">${sw?`<span class="ewSwatch" style="background:#${sw}"></span>`:""}<span>${val}</span>${ewChev}</button>`);
  return `<div class="ewSide"><div class="ewSideHead">Look</div><div class="ewRows">
    ${row("Gender",`<span class="seg segSm" role="radiogroup" aria-label="Gender">${sexBtn("m")}${sexBtn("f")}</span>`)}
    ${v.tj?row("Job look",`<span class="seg segSm" role="radiogroup" aria-label="Job look" title="${esc(`Ragnarok Zero has no transcendent jobs, so a ${state.job} can look like a ${EW_TRANS[state.job]}. A Costume Change Ticket switches the look in game`)}">${radio("trans",0,!state.look.trans,state.job)}${radio("trans",1,!!state.look.trans,EW_TRANS[state.job])}</span>`):""}
    ${open("hair","Hair style",v.hair,"")}${v.nc>1?open("color","Hair color",v.color,swatch):""}${v.nd>1?open("dye","Clothes dye",v.dye,dyeSwatch):""}</div></div>`}
// the open grid, across under the window and the Look panel: every hair style (in your hair colour, or its first where it has fewer), every
// hair colour on your hair style, or every clothes colour on the whole look without its costumes. A pick shows on the character at
// once and leaves the grid open to try the next
function ewPicker(){const k=EW_PICK,S=typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES;if(!k||!S)return "";const v=ewLookNow();
  const n={hair:v.nh,color:v.nc,dye:v.nd}[k];if(!(n>1))return "";
  const opt=(x,on,pic,label)=>`<button type="button" class="styOpt" data-ewpick="${k},${x}" aria-pressed="${on}" title="${esc(label)}">${pic}<span class="mono">${x}</span></button>`;
  const grid=k==="hair"?Array.from({length:n},(_,i)=>i+1).map(h=>opt(h,h===v.hair,headCanvas(v.sex,h,v.color<ewColors(v.sex,h)?v.color:0,2),`Hair style ${h}`))
    :k==="color"?Array.from({length:n},(_,c)=>opt(c,c===v.color,headCanvas(v.sex,v.hair,c,2),`Hair color ${c}`))
    :Array.from({length:n},(_,d)=>opt(d,d===v.dye,`<span class="ewStage"><span class="ewFeet">${lookCanvas(state.job,{...state.look,dye:d,cos:{},gear:{}},state.look.trans)}</span></span>`,d?`Clothes color ${d}`:"Clothes color 0: undyed"));
  const [title,cur,lo]={hair:["Hair style",v.hair,1],color:["Hair color",v.color,0],dye:["Clothes dye",v.dye,0]}[k];
  return `<div class="ewPicker" id="ewPicker" role="group" aria-label="${title}"><div class="ewPickHead"><b>${title}</b><span class="note">${cur} of ${lo}–${lo+n-1}${k==="dye"?" (0 undyed)":""}</span>
      <button type="button" class="small ewPickX" data-ewclose="" aria-label="Close">✕</button></div>
    <p class="note ewPickTip">${k==="dye"?EW_DYE_TIP:EW_HAIR_TIP}</p>
    <div class="styGrid ${k==="dye"?"styLooks":"styHeads"} ewPickGrid">${grid.join("")}</div></div>`}
// what the character in the window wears, as in game: on Normal Equip its headgear and garment, on Special Equip the costumes over them
function ewWorn(b,sp){const w=wornFromSet(b);if(!sp)w.cos={};return w}
function renderEquipWin(){const el=$("equipWin"),c=C(),b=gearSet(c),i=altIdx(c),sp=EW_TAB==="special";
  const gearSlot=(k,right)=>{const g=b.gear[k],it=g&&g.id&&BUILD.item(g.id),s=BUILD.SLOTS.find(x=>x.k===k);
    // a two-handed weapon fills the shield slot too, as in game (a shield saved there before shows instead, not counted)
    if(k==="shield"&&!it&&twoHandOn(b.gear))return ewSlot("weapon",`${s.label} (two-handed weapon)`,gameName(b.gear.weapon),iconHtml("gear",b.gear.weapon.id),right).replace('class="ewSlot','class="ewSlot both');
    return ewSlot(k,k==="shield"&&state.job==="Assassin"?"Shield / left hand":s.label,it?gameName(g):"",iconHtml("gear",it&&it.id),right)};
  // a costume slot: the costume with its stone, "[Costume] Chicken beak [STR Stone]" (or the stone alone, when no costume is picked)
  const stone=(k,right)=>{const id=(b.stones||{})[k],x=id&&(typeof STONES!=="undefined"?STONES:[]).find(s=>s.id===+id&&s.slot===k),
      c=((b.special||{}).costume||{})[k],cn=costumeName(c),sn=x?x.name.replace(/ \((Upper|Middle|Lower|Garment)\)$/,""):"";
    return ewSlot(k,`Costume ${k}`,cn?(sn?`${cn} [${sn}]`:cn):sn,itemIcon(cn?c:x&&x.id),right)};
  // costumes, stones and the Taming Ring (item 24966) are in the item icon sheet, not the gear one
  const ring=()=>{const id=(b.special||{}).ring,x=id&&(typeof TAMING_EGGS!=="undefined"?TAMING_EGGS:[]).find(e=>e.id===+id);
    return ewSlot("ring","Taming Ring",x?`Taming Ring [${x.name}]`:id?"Taming Ring":"",itemIcon(id&&24966),false)};
  // the shadow shield in the shield's place, as in game; other special equipment you wear in the right column's free slots
  const shield=()=>{const id=(b.special||{}).shield,it=id&&BUILD.item(id);return ewSlot("shield","Shadow shield",it?it.name:"",iconHtml("gear",it&&it.id),true)};
  const own=((b.special||{}).own||[]).map((x,j)=>({x,j})).filter(o=>o.x.on!==false&&(o.x.name||"").trim()).slice(0,3),ownSlot=n=>own[n]?ewSlot("own"+own[n].j,"Special equipment",own[n].x.name.trim(),iconHtml("gear",null),true):ewNone(true);
  const evOn=(typeof EVENT_EQUIP!=="undefined"?EVENT_EQUIP:[]).find(x=>x.id===+(b.special||{}).event);
  const L=sp?[stone("upper"),stone("lower"),ewSlot("event","Event equipment",evOn?evOn.name:"",iconHtml("gear",evOn&&evOn.id),false),stone("garment"),ring()]:EW_L.map(k=>gearSlot(k,false));
  const R=sp?[stone("middle",true),ownSlot(0),shield(),ownSlot(1),ownSlot(2)]:EW_R.map(k=>gearSlot(k,true));
  // arrows only for jobs that can hold a bow, or when some are set
  const ammo=!sp&&(b.gear.ammo&&b.gear.ammo.id||gearChoices("weapon").some(it=>BUILD.WTYPE[it.type]==="Bow"))?`<div class="ewAmmo">${gearSlot("ammo",false)}</div>`:"";
  const html=`<div class="equipWin"><div class="ewHead"><span>Equipped Items</span>${i>=0?`<span class="ewSet">${esc(altName(c,i))}</span>`:""}</div>
    <div class="ewTabs" role="tablist">${[["normal","Normal Equip"],["special","Special Equip"]].map(([k,t])=>`<button type="button" role="tab" data-ewtab="${k}" aria-selected="${EW_TAB===k}">${t}</button>`).join("")}</div>
    <div class="ewBody"><div class="ewCol">${L.join("")}</div><div class="ewChar">${lookHtml(ewWorn(b,sp))}</div><div class="ewCol">${R.join("")}</div>${ammo}</div></div>${ewLookCtl()}${ewPicker()}`;
  // the button you pressed keeps focus through the redraw, and the open grid its scroll
  const a=document.activeElement,f=a&&el.contains(a)?["ewtab","ewsex","ewopen","ewpick","ewtrans","ewslot"].map(k=>a.dataset[k]!=null?`[data-${k}="${a.dataset[k]}"]`:null).find(Boolean):null;
  if(renderEquipWin.html===html)return;renderEquipWin.html=html;const g=el.querySelector(".ewPickGrid"),top=g&&g.scrollTop;
  el.innerHTML=html;drawLook(el);gearSelMark();const g2=el.querySelector(".ewPickGrid");if(g2&&top)g2.scrollTop=top;if(f)el.querySelector(f)?.focus({preventScroll:true})}
// a hair style on its own (the Stylist's hair grids), drawn k times its size, painted by drawLook like a look's canvas
function headCanvas(sex,hair,color,k=1){const h=typeof JOB_SPRITES!=="undefined"&&(JOB_SPRITES.head[sex]||{})[hair];if(!h)return "";
  return `<canvas class="ewPic lookHead" width="${h[2]}" height="${h[3]}" style="width:${h[2]*k}px;height:${h[3]*k}px" data-head="${[...h.slice(0,4),0,0].join(",")}" data-hair="${sex},${hair},${color}"></canvas>`}
// the costume sheets (data/costumelooks.js: "head", or a body's garment sheet by job), each loaded the first time a look wears one; the
// looks are painted again once it has
const COS_IMG=new Map();
function costumeImg(key){const CL=typeof COSTUME_LOOKS!=="undefined"&&COSTUME_LOOKS,s=CL&&(key==="head"?CL.head:CL.robe.bodies[key]);if(!s)return null;
  if(!COS_IMG.has(key))COS_IMG.set(key,Object.assign(new Image(),{onload:()=>drawLook(document),src:`${s.file}?v=${s.v}`}));return COS_IMG.get(key)}
// each look's canvas in root (lookCanvas, headCanvas): the body [x,y,w,h on the sheet, x,y in the canvas] from the job sheet, each index
// coloured with the clothes colour's palette, then the head the same from the hair sheet with the hair colour's; once both sheets have
// loaded. Costumes are drawn from their sheets as they are: a garment behind the body, headgear over the head
function drawLook(root){const bp=ewPx(EW_SHEET),hp=ewPx(EW_HAIR);if(!bp||!hp)return;
  root.querySelectorAll("canvas.ewPic").forEach(c=>{const [k,j,s]=(c.dataset.pal||"").split(","),body=k&&((JOB_SPRITES[k]||{})[j]||{})[s];if(body||!c.dataset.body)paintLook(c,bp,hp,body)})}
function paintLook(c,bp,hp,body){const g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);
  // through a canvas of its own: putImageData would replace the body under the head instead of drawing over it
  const paint=(px,at,pal)=>{const [x,y,w,h,l,t]=at.split(",").map(Number),img=g.createImageData(w,h);
    for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){const s=((y+yy)*px.width+x+xx)*4,o=(yy*w+xx)*4,rgb=px.data[s+3]&&pal[px.data[s]];
      if(rgb){img.data[o]=parseInt(rgb.slice(0,2),16);img.data[o+1]=parseInt(rgb.slice(2,4),16);img.data[o+2]=parseInt(rgb.slice(4),16);img.data[o+3]=255}}
    const pc=document.createElement("canvas");pc.width=w;pc.height=h;pc.getContext("2d").putImageData(img,0,0);g.drawImage(pc,l,t)};
  const sheet=(im,at)=>{if(!im||!im.complete||!im.naturalWidth)return;const [x,y,w,h,l,t]=at.map(Number);g.drawImage(im,x,y,w,h,l,t,w,h)};
  const robe=c.dataset.robe&&c.dataset.robe.split(",");
  if(robe)sheet(costumeImg(robe[0]),robe.slice(1,7));
  if(c.dataset.body)paint(bp,c.dataset.body,ewPal(body,+c.dataset.dye));
  if(c.dataset.head){const [sex,n,color]=c.dataset.hair.split(",");paint(hp,c.dataset.head,ewPal(JOB_SPRITES.hairPal[sex][n],+color))}
  if(c.dataset.acc){const im=costumeImg("head");c.dataset.acc.split(";").forEach(a=>sheet(im,a.split(",")))}}
$("equipWin").addEventListener("click",e=>{const t=e.target.closest("button");if(!t||t.disabled)return;const L=state.look;
  if(t.dataset.ewtab){EW_TAB=t.dataset.ewtab;renderEquipWin();return}
  if(t.dataset.ewtrans){L.trans=t.dataset.ewtrans==="1";save();renderEquipWin();return}
  if(t.dataset.ewsex){if(L.sex===t.dataset.ewsex)return;L.sex=t.dataset.ewsex;if(L.hair>ewHairs(L.sex))L.hair=1;save();renderEquipWin();return}
  if(t.dataset.ewopen){EW_PICK=EW_PICK===t.dataset.ewopen?null:t.dataset.ewopen;renderEquipWin();
    if(EW_PICK)$("ewPicker")?.scrollIntoView({block:"nearest",behavior:"smooth"});return}
  if(t.dataset.ewclose!=null){const k=EW_PICK;EW_PICK=null;renderEquipWin();$("equipWin").querySelector(`[data-ewopen="${k}"]`)?.focus();return}
  if(t.dataset.ewpick){const [k,x]=t.dataset.ewpick.split(",");L[k]=+x;save();renderEquipWin();return}
  const k=t.dataset.ewslot;if(!k)return;
  if(EW_TAB==="special")state.gearSel.special=k;else state.gearSel.normal=k;save();if(EW_TAB==="special")renderStones();else renderGearTable();gearSelMark();
  const to=EW_TAB==="special"?$("specialTable").querySelector(`tr[data-sk="${k}"] select, tr[data-sk="${k}"] input`):null,to0=EW_TAB==="special"?(k==="ring"?$("stoneRow").querySelector("[data-ringon]"):k==="shield"?$("stoneRow").querySelector("[data-shadow]"):k.startsWith("own")?$("specialOwn").querySelector(`[data-i="${k.slice(3)}"] [data-f=name]`):$("stoneRow").querySelector(`[data-costume="${k}"]`))
    :$("gearTable").querySelector(`tr[data-slot="${k}"] input.item`);
  const go=to||to0;if(go){const d=go.closest("details");if(d)d.open=true;go.scrollIntoView({block:"nearest",behavior:"smooth"});go.focus({preventScroll:true})}});
// Escape closes the open grid, back to its button
$("equipWin").addEventListener("keydown",e=>{if(e.key!=="Escape"||!EW_PICK)return;e.preventDefault();const k=EW_PICK;EW_PICK=null;renderEquipWin();$("equipWin").querySelector(`[data-ewopen="${k}"]`)?.focus()});
// ---- class picker (the Skill tree's Job): a button with the job's look, icon and name that opens every job's in groups, like a list
// of classes to pick from. Each job shows its male and female look side by side (a Bard only male, a Dancer only female), undyed, each
// with a random hair style and colour, rolled each time you open the tab (the button and the list show the same). groups: [[heading,
// [job…]]…]; onPick(job) when another job is picked; mine(job), if given, is the looks the button shows instead (the Stylist's look).
// Returns set(job, fresh), which shows that job on the button (fresh: roll new hair) ----
// hair styles left out of the roll, as they read as the other gender's: long male styles, short and spiky female ones
const CP_HAIR_SKIP={m:[14,31,36,38,39],f:[22,24,26,29,30,31,32,35,42]};
function classPicker(el,groups,onPick,mine){let cur=null,shown="",looks={};
  const rnd=j=>{const S=typeof JOB_SPRITES!=="undefined"&&JOB_SPRITES,bj=S&&(S.body[j]||S.body.Novice);if(!bj)return [];
    return ["m","f"].filter(s=>bj[s]).map(sex=>{const ok=Array.from({length:ewHairs(sex)},(_,i)=>i+1).filter(n=>!CP_HAIR_SKIP[sex].includes(n)),
        hair=ok.length?ok[Math.floor(Math.random()*ok.length)]:1;
      return {sex,hair,color:Math.floor(Math.random()*ewColors(sex,hair)),dye:0}})};
  const lookOf=j=>looks[j]||(looks[j]=rnd(j));
  // the pair stands a little apart, from the feet: male on the left
  const look=(j,Ls)=>`<span class="ewStage cpPair">${Ls.map((L,i)=>`<span class="ewFeet" style="left:${Ls.length<2?50:i?66:34}%">${lookCanvas(j,L,L.trans)}</span>`).join("")}</span>`;
  el.classList.add("classPick");
  el.innerHTML=`<button type="button" class="cpBtn" aria-haspopup="listbox" aria-expanded="false"></button><div class="cpPop" role="listbox" aria-label="Job" hidden></div>`;
  const btn=el.firstChild,pop=el.lastChild;
  const close=focus=>{if(pop.hidden)return;pop.hidden=true;btn.setAttribute("aria-expanded","false");if(focus)btn.focus()};
  // drawn as it opens, in the hair rolled when the tab opened
  const open=()=>{pop.innerHTML=groups.map(([g,js])=>`<div class="cpGrp">${esc(g)}</div><div class="cpGrid">${js.map(j=>
      `<button type="button" role="option" class="cpOpt" data-job="${esc(j)}" aria-selected="${j===cur}">${look(j,lookOf(j))}${iconHtml("job",j,.8)}<span class="cpName">${esc(j)}</span></button>`).join("")}</div>`).join("");
    // as wide as fits between the picker and the window's right edge
    pop.style.width=Math.max(220,Math.min(760,innerWidth-el.getBoundingClientRect().left-16))+"px";
    pop.hidden=false;btn.setAttribute("aria-expanded","true");drawLook(pop);(pop.querySelector('[aria-selected="true"]')||pop.querySelector(".cpOpt")).focus()};
  btn.addEventListener("click",()=>pop.hidden?open():close());
  pop.addEventListener("click",e=>{const o=e.target.closest(".cpOpt");if(!o)return;close(true);if(o.dataset.job!==cur)onPick(o.dataset.job)});
  // arrows move through the jobs as they're laid out (up and down to the nearest in the row above or below), Home / End to the first
  // and last; Escape closes
  pop.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();close(true);return}
    const os=[...pop.querySelectorAll(".cpOpt")],i=os.indexOf(document.activeElement);if(i<0)return;
    const box=o=>o.getBoundingClientRect(),mid=o=>box(o).left+box(o).width/2,r=box(os[i]),dn=e.key==="ArrowDown";let n=-1;
    if(e.key==="ArrowLeft")n=i-1;else if(e.key==="ArrowRight")n=i+1;else if(e.key==="Home")n=0;else if(e.key==="End")n=os.length-1;
    else if(dn||e.key==="ArrowUp"){const by=os.filter(o=>dn?box(o).top>=r.bottom-1:box(o).bottom<=r.top+1);if(!by.length){e.preventDefault();return}
      const y=(dn?Math.min:Math.max)(...by.map(o=>box(o).top)),row=by.filter(o=>Math.abs(box(o).top-y)<2);
      n=os.indexOf(row.reduce((a,o)=>Math.abs(mid(o)-mid(os[i]))<Math.abs(mid(a)-mid(os[i]))?o:a))}
    else return;
    e.preventDefault();if(os[n])os[n].focus()});
  document.addEventListener("click",e=>{if(!el.contains(e.target))close()});
  el.addEventListener("focusout",e=>{if(e.relatedTarget&&!el.contains(e.relatedTarget))close()});
  return (job,fresh)=>{if(fresh)looks={};const html=`${look(job,mine?mine(job):lookOf(job))}${iconHtml("job",job)}<span class="cpName"><span class="cpLbl">Job</span>${esc(job)}</span><svg class="ic cpChev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
    cur=job;btn.setAttribute("aria-label",`Job: ${job}`);if(shown===html)return;shown=html;btn.innerHTML=html;drawLook(btn);
    // a look taller or wider than one on foot (riding the Halter Lead's mount) is drawn smaller, to fit the button: 94px above the
    // feet and 47px to each side at the stage's scale (.7)
    const cs=[...btn.querySelectorAll(".ewFeet canvas")],px=(c,k)=>parseFloat(c.style[k])||0;
    const up=Math.max(...cs.map(c=>-px(c,"top"))),side=Math.max(...cs.map(c=>Math.max(-px(c,"left"),px(c,"left")+c.width))),k=Math.min(1,94/up,47/side);
    if(k<1)btn.querySelectorAll(".ewFeet").forEach(f=>f.style.transform=`scale(${(.7*k).toFixed(3)})`)}}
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
  const r=BUILD_LAST;if(!r)return;const jb=r.jobBonus;
  $("jobBonusNote").textContent=`Job Lv ${r.fields.jobLv} bonus: `+BUILD.STAT6.map(k=>`${k.toUpperCase()} +${jb[k]}`).join(" · ")+(BUILD.curve(state.job,"hp",num(c.baseLv))==null?" · no HP/SP table for this job, type Max HP/SP after switching back":"");
  // check against the game: type the in-game totals, see the difference per stat
  const ck=b.check||{},rows=CHECKS.map(([k,label,get])=>{const mine=get(r.fields),g=ck[k];const d=g!=null&&g!==""&&mine!=null?num(g)-mine:null;
    return `<label>${label}<span class="bar"><input data-ck="${k}" type="number" value="${esc(g??"")}" placeholder="${mine??"–"}" class="fill">${d==null?"":`<span class="${Math.abs(d)<0.5?"good":"bad"}">${d===0?"✓":(d>0?"+":"")+fmtP(+d.toFixed(1))}</span>`}</span></label>`}).join("");
  if(!$("checkGrid").contains(document.activeElement))$("checkGrid").innerHTML=rows;
  // cards the Character tab's Cards rows model from your gear: listed as counted there, not as missing
  // the other gear set's own notes while the table shows it
  const un=editAlt(c)?(x=>x?withSnap(x,()=>BUILD_LAST.unmodelled):[])(altChar(c,altIdx(c))):r.unmodelled;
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
function renderStatWin(c){const el=$("statWin"),b=buildOf(c),r=BUILD_LAST,lv=num(c.baseLv)||1,f=r&&r.fields;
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
  const one=y=>withSnap(y,()=>{const o=gearStats(),r=BUILD_LAST;if(r){o.def=sumStat(cf("defTxt"));o.mdef=r.status.softMdef+r.hardMdef}return o});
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
  CHECKS.forEach(([kk,,get])=>{const inp=$("checkGrid").querySelector(`[data-ck="${kk}"]`),mark=inp.nextElementSibling,g=b.check[kk],mine=BUILD_LAST?get(BUILD_LAST.fields):null;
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
// ---- other gear sets: + Add set adds one and Remove set takes it away; the gear table edits set i after "Set i" is picked. Your gear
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

// From storage under the slot: open or shut (kept), Put on wears the piece in the gear the table edits
$("slotStore").addEventListener("toggle",e=>{if(state.gearSel.storeOpen!==e.target.open){state.gearSel.storeOpen=e.target.open;save()}});
$("slotStore").addEventListener("click",e=>{const p=e.target.closest("[data-slotput]");if(!p)return;const c=C(),x=storage().items[+p.dataset.slotput];if(!x)return;
  storePut(c,altIdx(c),p.dataset.rows.split(","),x);storeRedraw();showToast(`Put on ${gameName(x)} in ${setLabel(altIdx(c))}`)});
