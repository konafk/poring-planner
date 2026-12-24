// ---- what the character's skills, buffs, food, gear and stats come to ----
// Data tables and the steps that turn a saved character into the numbers the model (js/model.js) works with: deriveChar at the end runs
// them in order. No page elements here: the cards that show and change these are in js/char.js, js/buffs.js, js/skills.js and js/build-ui.js
const calcMob=()=>MOBS.find(m=>m.id===(SET().calcMobId||cur().mobIds[0]));
// the NPC shops that sell it (data/shops.js): [[shop name, [[map, x, y], ...], price, the quest that opens it or undefined], ...],
// and the cheapest one's price
const SHOPS_OF={};(typeof NPC_SHOPS!=="undefined"?NPC_SHOPS:[]).forEach(([name,at,items,quest])=>items.forEach(([id,z])=>(SHOPS_OF[id]=SHOPS_OF[id]||[]).push([name,at,z,quest])));
const shopPrice=id=>SHOPS_OF[id]?Math.min(...SHOPS_OF[id].map(s=>s[2])):null;
// ---- stats: status ATK/MATK/HIT/FLEE from the renewal formulas (irowiki.org/wiki/Stats) ----
const STATS=["str","agi","vit","dex","luk"];
const RANGED=["Bow","Musical instrument","Whip"];
const statIn=(o,k)=>k==="int"?sumStat(o.intTxt):o.st&&o.st[k]!=null&&o.st[k]!==""?sumStat(o.st[k]):null;
const statVal=(c,k)=>statIn(MX.eff&&c===C()&&MX.eff.st?MX.eff:c,k);
function derived(c){const g=k=>statVal(c,k)??0;const lv=num(c.baseLv),str=g("str"),agi=g("agi"),int=g("int"),dex=g("dex"),luk=g("luk"),vit=g("vit");const r=RANGED.includes(c.weapon);
  return {atk:Math.floor(lv/4+(r?dex+str/5:str+dex/5)+luk/3),matk:Math.floor(lv/4)+Math.floor(int*1.5)+Math.floor(dex/5)+Math.floor(luk/3),
    hit:175+lv+dex+Math.floor(luk/3),flee:100+lv+agi+Math.floor(luk/5),def:Math.floor(lv/2)+Math.floor(vit/2+agi/5),
    crit:1+luk*0.3+lv/100,aspdTerm:Math.sqrt(agi*agi/2+dex*dex/(r?7:5))/4,vit,int}}
// ASPD base + weapon penalty for 1st and 2nd jobs on Zero (RO樂園攻速計算機 2026-09-07, sheet "攻速懲罰表"); missing = unknown. Novice: measured
// in game (sir-quackberry's Zero Global ASPD calculator)
const ASPD_T={Novice:{"Bare hands":156,"Dagger":-15,"One-handed sword":-17,"One-handed axe":-10,"One-handed mace":-10,"One-handed staff":-25},
 Swordsman:{"Bare hands":156,"One-handed mace":-10,"Two-handed mace":-10,"Dagger":-7,"One-handed sword":-7,"Two-handed sword":-14,"One-handed axe":-15,"Two-handed axe":-20,"One-handed spear":-17,"Two-handed spear":-25},
 Mage:{"Bare hands":146,"One-handed staff":-5,"Two-handed staff":-5,"Dagger":0},Archer:{"Bare hands":156,"Dagger":-15,"Bow":-10},
 Acolyte:{"Bare hands":156,"One-handed mace":-5,"Two-handed mace":-5,"One-handed staff":-20,"Two-handed staff":-20},
 Merchant:{"Bare hands":156,"One-handed mace":-10,"Two-handed mace":-10,"Dagger":-12,"One-handed sword":-12,"One-handed axe":-8,"Two-handed axe":-15},
 Thief:{"Bare hands":156,"Dagger":-8,"Bow":-13,"One-handed sword":-10,"One-handed axe":-20},
 Knight:{"Bare hands":156,"One-handed mace":-5,"Two-handed mace":-5,"Dagger":-9,"One-handed sword":-5,"Two-handed sword":-2,"One-handed axe":-10,"Two-handed axe":-15,"One-handed spear":-15,"Two-handed spear":-20},
 Crusader:{"Bare hands":156,"One-handed mace":-5,"Two-handed mace":-5,"Dagger":-8,"One-handed sword":-3,"Two-handed sword":-15,"One-handed axe":-10,"Two-handed axe":-15,"One-handed spear":-13,"Two-handed spear":-10},
 Wizard:{"Bare hands":146,"One-handed staff":-3,"Two-handed staff":-3,"Dagger":-4},Sage:{"Bare hands":151,"One-handed staff":-10,"Two-handed staff":-10,"Dagger":-8,"Book":2},
 Hunter:{"Bare hands":156,"Dagger":-13,"Bow":-7},Bard:{"Bare hands":156,"Dagger":-13,"Bow":-8,"Musical instrument":-5},Dancer:{"Bare hands":156,"Dagger":-13,"Bow":-8,"Whip":-5},
 Priest:{"Bare hands":156,"One-handed mace":-3,"Two-handed mace":-3,"One-handed staff":-20,"Two-handed staff":-20,"Book":-4,"Knuckle":-20},Monk:{"Bare hands":156,"One-handed mace":-3,"Two-handed mace":-3,"One-handed staff":-20,"Two-handed staff":-18,"Knuckle":0},
 Blacksmith:{"Bare hands":156,"One-handed mace":-8,"Two-handed mace":-8,"Dagger":-10,"One-handed sword":-10,"One-handed axe":-6,"Two-handed axe":-10},Alchemist:{"Bare hands":156,"One-handed mace":-5,"Two-handed mace":-5,"Dagger":-10,"One-handed sword":-5,"One-handed axe":-5,"Two-handed axe":-12},
 Assassin:{"Bare hands":156,"Dagger":-2,"One-handed sword":-10,"One-handed axe":-11,"Katar":-2},Rogue:{"Bare hands":156,"Dagger":-5,"Bow":-10,"One-handed sword":-10}};
const aspdBase=(job,w)=>{const t=ASPD_T[job];if(!t||t[w]==null)return null;return t["Bare hands"]+(w==="Bare hands"?0:t[w])};
// with an Assassin's left-hand weapon, its delay comes off too (BUILD.LEFT_ASPD)
const aspdBaseOf=(c,w=c.weapon,lw=c.lw)=>{const ab=aspdBase(JOB(),w);return ab==null?null:ab-(BUILD.dualOk(JOB(),w,lw)?BUILD.LEFT_ASPD[lw]:0)};
// a shield (the tick box in status-window mode, the gear table in build mode) costs the job's shield penalty. It takes the left
// hand, so it's never worn with an Assassin's second weapon or a two-handed weapon
const shieldPen=(c,w=c.weapon,lw=c.lw,sh=c.shield)=>sh&&!BUILD.twoHanded(w)&&!BUILD.dualOk(JOB(),w,lw)?BUILD.SHIELD_ASPD[JOB()]||0:0;
const aspdStart=c=>{const ab=aspdBaseOf(c);return ab==null?null:ab-shieldPen(c)};
// ---- skill tree: learned levels per character in c.skills = {slug: level}, from data/skills.js (roz.prontera.info planner) ----
// a 1st or 2nd job has Basic Skill Lv 9 from its Novice days (and may have learned First Aid and Play Dead, the Novice quest skills): as
// in the game's skill window, the Novice skills sit in the 1st-job tree's first column, which its own skills leave free, and take none of
// its points (nov). Basic Skill can't be lowered there (def)
const NOV_TREES={};
const treesOf=job=>{const t=(typeof SKILLS!=="undefined"&&SKILLS[job])||[];if(job==="Novice")return t;
  return NOV_TREES[job]||(NOV_TREES[job]=(()=>{const nov=t.find(x=>x.job==="Novice"),r=t.filter(x=>x.job!=="Novice");if(!nov||!r.length)return r;
    const taken=new Set(r[0].skills.map(x=>x.slot)),add=nov.skills.filter(x=>!taken.has(x.slot)).map(x=>({...x,nov:true,...x.slug==="basic-skill"?{def:true}:{}}));
    return [{...r[0],skills:[...add,...r[0].skills]},...r.slice(1)]})())};
const SK_CACHE={};
// every skill a job can learn, by slug (1st-job tree included); tier = which tree it sits in
const skOf=job=>SK_CACHE[job]||(SK_CACHE[job]=(()=>{const m={};treesOf(job).forEach((t,ti)=>t.skills.forEach(s=>{if(!m[s.slug])m[s.slug]={...s,tier:ti}}));return m})());
// skills the job change gives ("def" in the data: the 1st-job quest skills, Redemptio) are always learned, at their max level
const SK_GIVEN={};
const givenOf=job=>SK_GIVEN[job]||(SK_GIVEN[job]=Object.values(skOf(job)).filter(s=>s.def));
const grantSkills=(L,job)=>{for(const s of givenOf(job))if((L[s.slug]||0)<s.max)L[s.slug]=s.max;return L};
const learned=(c,job=JOB())=>{if(!c.skills||typeof c.skills!=="object")c.skills={};return grantSkills(c.skills,job)};
// a tree is set once you learn a skill of the job that it doesn't simply get
const hasTree=(c,job=JOB())=>{const S=skOf(job);return Object.entries(c.skills||{}).some(([k,v])=>v>0&&S[k]&&!S[k].def)};
const skLv=(c,slug,job=JOB())=>{const s=skOf(job)[slug];return s&&s.def?s.max:(c.skills||{})[slug]||0};
// raising a skill raises what it needs; lowering is refused while a learned skill still needs the old level
// (job: the tree to use, your character's by default; the Skill tree tab passes the job it plans)
function raiseSkill(c,slug,lv,job=JOB()){const s=skOf(job)[slug];if(!s)return;lv=Math.max(0,Math.min(s.max,lv));const L=learned(c,job);if((L[slug]||0)>=lv)return;L[slug]=lv;(s.pre||[]).forEach(([p,n])=>raiseSkill(c,p,n,job))}
function lowerSkill(c,slug,lv,job=JOB()){const S=skOf(job),L=learned(c,job);if(S[slug]&&S[slug].def&&lv<S[slug].max)return [`${S[slug].name} ${S[slug].nov?"is learned as a Novice":"comes with the job change"}`];
  const why=Object.keys(L).filter(k=>L[k]>0&&S[k]).flatMap(k=>(S[k].pre||[]).filter(([p,n])=>p===slug&&n>lv).map(([,n])=>`${S[k].name} needs ${S[slug].name} Lv ${n}`));
  if(why.length)return why;if(lv<=0)delete L[slug];else L[slug]=lv;return null}
// level rows: [SP, damage %, hits, variable cast ms, fixed cast ms, after-cast delay ms, cooldown ms, description]
const skRow=(s,lv)=>{const r=(s.lv||[])[lv-1]||[];const m=String(r[7]||"").match(/(\d+)\s*hits?\b|Hits:\s*(\d+)/i);const hits=r[2]!=null?r[2]:m?+(m[1]||m[2]):null;
  return [r[0],r[1],hits,r[3],r[4],r[5],r[6],r[7]||""]};
// attack presets are max-level; with a skill tree they scale to the learned level using the data's level rows
const SK_ALIAS={"frost driver":"frost-diver"};
const normSk=x=>String(x).toLowerCase().replace(/\(.*?\)/g,"").replace(/\blv\s*\d+\b/g,"").replace(/[^a-z ]/g," ").replace(/\s+/g," ").trim();
function presetSkill(p){if(!p||p.type==="spellfist"||/^(copied:|card:|basic attack|combo)/i.test(p.name))return null;const S=skOf(JOB()),n=normSk(p.name);
  const slug=SK_ALIAS[n]||Object.keys(S).find(k=>normSk(S[k].name)===n)||Object.keys(S).find(k=>n.startsWith(normSk(S[k].name)));return slug?S[slug]:null}
function levelPreset(p,c){if(p.type==="spellfist")return sgPreset(p,c);const s=presetSkill(p),a={...p};if(!s||!hasTree(c))return {a};const lv=skLv(c,s.slug);if(lv>=s.max)return {a,lv,s};if(lv<=0)return {a,lv:0,s};
  const hi=skRow(s,s.max),lo=skRow(s,lv),k=i=>hi[i]&&lo[i]!=null?lo[i]/hi[i]:null;
  if(k(1)!=null)a.pct=Math.round(p.pct*k(1));if(k(2)!=null)a.hits=Math.round(p.hits*k(2)*100)/100;if(lo[0]!=null)a.sp=lo[0];
  const cHi=(hi[3]||0)+(hi[4]||0),cLo=(lo[3]||0)+(lo[4]||0);if(cHi>0){const f=cLo/cHi;a.cast=Math.round(num(p.cast)*f*100)/100;if(p.vct!=null)a.vct=p.vct*f;if(p.fct!=null)a.fct=p.fct*f}
  const dHi=Math.max(hi[5]||0,hi[6]||0),dLo=Math.max(lo[5]||0,lo[6]||0);if(dHi>0)a.delay=Math.round(num(p.delay)*dLo/dHi*100)/100;
  if(p.gcd!=null&&hi[5])a.gcd=p.gcd*(lo[5]||0)/hi[5];if(p.cd!=null&&hi[6])a.cd=p.cd*(lo[6]||0)/hi[6];
  // zeny per use follows the level's "Zeny Cost: 300Z" (Mammonite: 100 × Lv)
  if(p.zeny!=null){const z=String(lo[7]).match(/Zeny Cost:?\s*([\d,]+)/i);if(z)a.zeny=+z[1].replace(/,/g,"")}
  a.name=/Lv\s*\d+/.test(p.name)?p.name.replace(/Lv\s*\d+/,"Lv"+lv):`${p.name} Lv${lv}`;return {a,lv,s}}
// Sage's Spell Fist and Hindsight attacks: named with their levels (learned ones with a skill tree, else Sage options); lv 0 when one isn't learned
function sgPreset(p,c){const a={...p},g={...SAGE_D,...(c.sage||{})},t=hasTree(c),lvOf=(slug,k)=>t?skLv(c,slug):Math.max(0,num(g[k]));
  const lv=[];a.name=p.name.replace(/Spell Fist Lv\d+/,()=>{const n=lvOf("spell-fist","sfLv");lv.push(n);return "Spell Fist Lv"+n}).replace(/Hindsight Lv\d+/,()=>{const n=lvOf("hindsight","hsLv");lv.push(n);return "Hindsight Lv"+n});
  return {a,lv:Math.min(...lv),s:true,named:true}}
const refreshPreset=c=>{if(c.preset>=0){const p=JOBS[JOB()].p[c.preset];if(p)c.a=levelPreset(p,c).a}};
// passives: values come from the skill's own description at the learned level; this table only says what they need.
// any: bonus lines that count with any weapon (Music / Dance Lessons' Max SP %, checked on a Dancer with no whip)
const SK_PASSIVE={"sword-mastery":{w:["Dagger","One-handed sword"]},"two-handed-sword-mastery":{w:["Two-handed sword"]},"spear-mastery":{w:["One-handed spear","Two-handed spear"]},
  "mace-mastery":{w:["One-handed mace","Two-handed mace"]},"axe-mastery":{w:["One-handed axe","Two-handed axe"]},"axe-mastery-2":{w:["One-handed axe","Two-handed axe"]},
  "katar-mastery":{w:["Katar"]},"advanced-katar-mastery":{w:["Katar"]},"iron-fists":{w:["Knuckle","Bare hands"]},"study":{w:["Book"]},"music-lessons":{w:["Musical instrument"],any:["sp_percent"]},
  "dance-lessons":{w:["Whip"],any:["sp_percent"]},"weaponry-research":{},"demon-bane":{races:["Undead","Demon"]},"beastbane":{races:["Brute","Insect"]},"owls-eye":{},"vultures-eye":{},
  "improve-dodge":{},"flee":{},"faith":{},"soul-drain":{},"meditation":{},"spiritual-thrift":{},"plagiarism":{},"hilt-binding":{}};
// self-buffs you can switch on; added on top of the status window like consumables
const SK_BUFF={"two-hand-quicken":{w:["Two-handed sword"]},"spear-quicken":{w:["One-handed spear","Two-handed spear"]},"adrenaline-rush":{w:["One-handed axe","Two-handed axe","One-handed mace","Two-handed mace"]},
  "power-thrust":{},"improve-concentration":{},"increase-agility":{},"blessing":{},"angelus":{},"falcon-eyes":{},"fury":{},"impositio-manus":{},"endow-quake":{},"endow-tsunami":{},
  "endow-tornado":{},"endow-blaze":{},"volcano":{},"deluge":{},"whirlwind":{},"battle-theme":{},"lady-luck":{},"focus-ballet":{},"perfect-tablature":{},"peco-peco-ride":{},
  "aura-blade":{},"spear-dynamo":{w:["One-handed spear","Two-handed spear"]},"mystical-amplification":{},"basilica":{},"maximum-power-thrust":{},
  "summon-spirit-sphere":{},"shadow-spell":{},"stealth":{},"close-confine":{},"endure":{}};
// a self-buff whose level text has no numbers: what its description says it gives
const SK_TXT={"close-confine":"FLEE +50"};
const skBuffTxt=(s,lv)=>SK_TXT[s.slug]||(skRow(s,lv)||[])[7]||"";
// ASPD the skill descriptions leave out, from the RO樂園攻速計算機 sheet ("增益"): potion/skill value (× AGI/200 into ASPD1) and ASPD %.
// Study's "ASPD +x%" is really a potion/skill value: a flat 4 at any level on Zero (the sheet's Book of Evolution, books only).
// Falcon Eyes is True Sight (SN_SIGHT, the sheet's 狙殺瞄準): its description leaves out the +5 to every stat
const SK_ASPD={"two-hand-quicken":l=>[["aspd_mod",null,null,7],["aspd_percent",null,null,10]],"spear-quicken":l=>[["aspd_mod",null,null,7],["aspd_percent",null,null,10]],
  "adrenaline-rush":l=>[["aspd_mod",null,null,7],["aspd_percent",null,null,10]],"study":()=>[["aspd_mod",null,null,4]],
  "falcon-eyes":l=>["str","agi","vit","int","dex","luk"].map(k=>[k,null,null,5]),
  // riding a Peco Peco: potion/skill value −(50 − 10 × Cavalier Mastery level), nothing at Lv 5 (rAthena renewal status_base_amotion_pc: it joins the potion value × AGI/200); the client's
  // Cavalier Mastery text gives the same steps as "ASPD: 60%" … "100%"
  "peco-peco-ride":(l,c)=>{const v=50-10*cavLv(c);return v>0?[["aspd_mod",null,null,-v]]:[]}};
const cavLv=c=>Math.min(5,skLv(c,"cavalier-mastery"));
const rideTxt=c=>`riding: ASPD ${50+10*cavLv(c)}% (Cavalier Mastery Lv ${cavLv(c)})`;
const SECOND=job=>!["Novice",...FIRST_JOBS].includes(job);
// description -> effects: {mastery, pct (physical damage %), spCost, myEle {el: %} (your spells of that element), physEle {el: %} (your physical
// attacks of that element), stat: bonus lines (shown in the status window), statPct: [stat, %] lines (Improve Concentration)}
function skillFx(desc,c){const d=String(desc||""),o={mastery:0,pct:0,spCost:0,myEle:{},physEle:{},physVs:{},stat:[],statPct:[]},stat=(k,v)=>o.stat.push([k,null,null,v]);let m;
  // "Fire Damage +20%", "Fire Magical Damage +5%" and "Critical Damage +20%" are read further down; they aren't a damage bonus on every hit
  const gen=d.replace(/(?:Fire|Water|Wind|Earth)(?: Magical)? Damage\s*\+\d+(?:\.\d+)?%|Critical Damage\s*\+\d+(?:\.\d+)?%/gi,"");
  if((m=gen.match(/Damage(?: Increase)?:?\s*\+(\d+(?:\.\d+)?)%/i))||(m=gen.match(/^Self:\s*\+(\d+)%/i)))o.pct+=+m[1];
  else if((m=gen.match(/(?<!M)(?:Damage|ATK):?\s*\+(\d+)(?![\d.%])/i))&&!/ATK\/MATK/i.test(gen)&&!/Bonus vs/i.test(gen))o.mastery+=+m[1];
  if((m=d.match(/ATK\/MATK\s*\+(\d+)/i))){stat("atk",+m[1]);stat("matk",+m[1])}
  // Mystical Amplification "MATK +50%", Shadow Spell "MATK +50", Spear Dynamo "ATK +15%" (a monster's "Target MATK" isn't yours)
  else{if((m=d.match(/(?<![\w\/]|Target )MATK\s*\+(\d+)%/)))stat("matk_percent",+m[1]);else if((m=d.match(/(?<![\w\/]|Target )MATK\s*\+(\d+)(?![\d%])/)))stat("matk",+m[1])}
  if((m=d.match(/(?<![\w\/])ATK\s*\+(\d+)%/)))stat("atk_percent",+m[1]);
  // Aura Blade "Additional Damage: Base Level x8", Summon Spirit Sphere +3 damage a sphere: added like a mastery
  if((m=d.match(/Additional Damage:\s*Base Level x(\d+)/i)))o.mastery+=num(c.baseLv)*+m[1];
  if((m=d.match(/Max Spirit Sphere:\s*(\d+)/i)))o.mastery+=3*+m[1];
  // Maximum Power-Thrust "Damage Increase 300%"
  if((m=d.match(/^Damage Increase (\d+)%/i)))o.pct+=+m[1];
  if((m=d.match(/\bMDEF\s*\+(\d+)(?![\d%])/)))stat("mdef",+m[1]);
  // Basilica "Holy Magic +15%, Physical vs Undead +25%"
  if((m=d.match(/Holy Magic\s*\+(\d+)%/i)))o.myEle.Holy=(o.myEle.Holy||0)+ +m[1];
  if((m=d.match(/Physical vs (\w+)\s*\+(\d+)%/i)))o.physVs[m[2]?m[1]:""]=+m[2];
  d.replace(/((?:STR|AGI|VIT|INT|DEX|LUK)(?:,\s*(?:STR|AGI|VIT|INT|DEX|LUK))*)\s*\+(\d+)(%?)/g,(_,ks,v,pc)=>{ks.split(/,\s*/).forEach(k=>{k=k.toLowerCase();
    if(pc)o.statPct.push([k,+v]);else if(+v)stat(k,+v)})});
  if((m=d.match(/\bHIT(?: Rate)?\s*\+(\d+)/i)))stat("hit",+m[1]);
  if((m=d.match(/\bCRIT\s*\+(\d+(?:\.\d+)?)/i)))stat("crit",+m[1]);
  const fl=[...d.matchAll(/FLEE\s*\+(\d+)/gi)].map(x=>+x[1]);if(fl.length)stat("flee",SECOND(JOB())?fl[fl.length-1]:fl[0]);
  if((m=d.match(/\bMHP\s*\+(\d+)(?![\d%])/i)))stat("hp",+m[1]);if((m=d.match(/\bMHP\s*\+(\d+)%/i)))stat("hp_percent",+m[1]);
  if((m=d.match(/(?:Max SP|MSP)\s*\+(\d+)%/i)))stat("sp_percent",+m[1]);
  // Angelus: "VIT-based Defense +50%, HP +500"; Battle Theme: "DEF +75."
  if((m=d.match(/VIT-based Defense\s*\+(\d+)%/i)))stat("vit_def_percent",+m[1]);
  if((m=d.match(/(?:^|,\s*)HP\s*\+(\d+)(?![\d%])/)))stat("hp",+m[1]);
  if((m=d.match(/\bDEF\s*\+(\d+)(?![\d%])/)))stat("def",+m[1]);
  if((m=d.match(/ASPD:?\s*\+(\d+(?:\.\d+)?)%/i)))stat("aspd_percent",+m[1]);if((m=d.match(/After Attack Delay\s*-(\d+)%/i)))stat("aspd_percent",+m[1]);
  if((m=d.match(/Critical Damage\s*\+(\d+)%/i)))stat("crit_damage_percent",+m[1]);
  if((m=d.match(/SP Consumption\s*-(\d+)%/i)))o.spCost-=+m[1];
  // an element's "Damage" bonus counts for spells and physical attacks of that element; a "Magical Damage" one only for spells
  d.replace(/(Fire|Water|Wind|Earth)( Magical)? Damage\s*\+(\d+)%/g,(_,el,mag,v)=>{o.myEle[el]=(o.myEle[el]||0)+ +v;if(!mag)o.physEle[el]=(o.physEle[el]||0)+ +v});
  return o}
// all effects from learned passives and switched-on buffs, for the current weapon
// your stats before any buff, which a skill's "DEX, AGI +12%" is a share of: the ones you typed, or what the build's gear and passives come
// to. Not the ones on the page: those have the last redraw's buffs in them, this skill's own share too
function statsBare(c,passive){if(c.mode!=="build")return k=>statIn(c,k)||0;
  const F=BUILD.compute({...buildOf(c),baseLv:c.baseLv,jobLv:c.jobLv,skills:learned(c),today:todayUtc(),extra:passive},JOB(),aspdBase).fields;return k=>statIn(F,k)||0}
function skillEffects(c){const pcts=[],out={mastery:[],pct:0,spCost:0,myEle:{},physEle:{},physVs:{},stat:[],buffStat:[]};if(!hasTree(c))return out;const S=skOf(JOB()),w=c.weapon;
  const take=(slug,cond,isBuff)=>{const s=S[slug],lv=skLv(c,slug);if(!s||lv<=0)return;const off=cond.w&&!cond.w.includes(w);if(off&&!cond.any)return;const fx=skillFx(skBuffTxt(s,lv),c);
    if(off){(isBuff?out.buffStat:out.stat).push(...fx.stat.filter(b=>cond.any.includes(b[0])));return}
    if(SK_ASPD[slug]){if(slug==="study")fx.stat=fx.stat.filter(b=>b[0]!=="aspd_percent");fx.stat.push(...SK_ASPD[slug](lv,c))}
    pcts.push(...fx.statPct);if(fx.mastery)out.mastery.push({v:fx.mastery,races:cond.races||null});out.pct+=fx.pct;out.spCost+=fx.spCost;for(const k in fx.myEle)out.myEle[k]=(out.myEle[k]||0)+fx.myEle[k];for(const k in fx.physEle)out.physEle[k]=(out.physEle[k]||0)+fx.physEle[k];for(const k in fx.physVs)out.physVs[k]=(out.physVs[k]||0)+fx.physVs[k];
    // the data's bonus lines (s.g) only for what the level's description doesn't give: Improve Dodge Lv10 is FLEE +30 (+40 after
    // the 2nd job), not that plus its per-level lines; Hilt Binding's STR +1 is only a line
    const got=new Set(fx.stat.map(b=>b[0]));(isBuff?out.buffStat:out.stat).push(...fx.stat);(s.g||[]).forEach(g=>(g.b||[]).forEach(b=>{if(!got.has(b[0]))(isBuff?out.buffStat:out.stat).push(b)}))};
  for(const k in SK_PASSIVE)take(k,SK_PASSIVE[k],false);for(const k in SK_BUFF)if((c.buffs||{})[k]&&!pbOverOwn(k,c))take(k,SK_BUFF[k],true);
  if(pcts.length){const st=statsBare(c,out.stat);pcts.forEach(([k,p])=>{const v=Math.floor(st(k)*p/100);if(v)out.buffStat.push([k,null,null,v])})}return out}
// Sage options follow the skill tree when one is set: Spell Fist, Hindsight, Double Bolt and bolt levels are the learned ones
const SG_BOLT={Fire:"fire-bolt",Water:"cold-bolt",Wind:"lightning-bolt"};
function sageFromTree(c){if(JOB()!=="Sage"||!hasTree(c))return false;const g=G();
  g.sfLv=skLv(c,"spell-fist");g.hsLv=skLv(c,"hindsight");const db=skLv(c,"double-bolt");if(db)g.dbLv=db;else g.dbOn=false;
  // your ticked bolts stay as chosen; unlearned ones are skipped in sfBolts(), and the bolt level is the lowest learned one in use
  const lv=Object.keys(SG_BOLT).filter(el=>g.bolts[el]&&skLv(c,SG_BOLT[el])).map(el=>skLv(c,SG_BOLT[el]));g.boltLv=lv.length?Math.min(...lv):1;return true}
const masteryFor=m=>num(C().mastery)+(MX.fx?MX.fx.mastery.filter(x=>!x.races||x.races.includes(m.race)).reduce((a,x)=>a+x.v,0):0);
// ---- gear lines typed by hand, and Build from gear ----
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
// today in UTC, "YYYY-MM-DD": event-limited gear options (a group's ev) count before the day their event ends
const todayUtc=()=>new Date().toISOString().slice(0,10);
const buildOf=c=>{if(!c.build)c.build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{}};const b=c.build;if(!b.base)b.base={str:1,agi:1,vit:1,int:1,dex:1,luk:1};if(!b.gear)b.gear={};return b};
// status-window mode: the Equipment Stats window doesn't hold food, so your rows' monster-group damage (Nordfeld Beer) is added on top
const consGroupTo=(bx,c)=>{if(!addOnTop(c))return bx;consLines().lines.forEach(([t,k,g,v])=>{if(k!=="monster_group")return;const n=g==="boulder_dwarf"?"Boulder Dwarf":g;
  [["physical_damage_percent",bx.phys],["magic_damage_percent",bx.magic]].forEach(([x,o])=>{if(t===x)o.group[n]=(o.group[n]||0)+num(v)})});return bx};
function applyBuild(){const c=C();if(c.mode!=="build"){setMx({build:null});c.bx=consGroupTo(eqToBx(c),c);return}
  const r=BUILD.compute({...buildOf(c),baseLv:c.baseLv,jobLv:c.jobLv,skills:learned(c),today:todayUtc(),extra:[...consLines().lines,...(MX.fx?[...MX.fx.stat,...MX.fx.buffStat]:[]),...aspdBuffLines(c)]},JOB(),aspdBase);setMx({build:r});const F=r.fields,A=r.acc;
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
const agiUpAspd=()=>{const v=SET().agiUpAspd;return v!=null&&v!==""&&Number.isFinite(+v)?Math.max(0,Math.min(20,Math.round(+v))):1};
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
const acctBuffsOf=()=>{if(!SET().acctBuffs||typeof SET().acctBuffs!=="object")SET().acctBuffs={};return SET().acctBuffs};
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
const potJobOk=(k,job=JOB())=>{const p=ASPD_POT[k];return !!p&&!(p.no||[]).includes(job)&&(!p.only||p.only.includes(job))};
// below the potion's base level it can't be drunk (a blank base level doesn't hold it back)
const potLvOk=(k,lv=num(C().baseLv))=>{const p=ASPD_POT[k];return !p||!p.lv||!(lv>0)||lv>=p.lv};
const potOk=(k,job=JOB(),lv)=>potJobOk(k,job)&&potLvOk(k,lv);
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
// a buff counts when ticked and it fits your weapon. It doesn't stack with the same buff switched on under Your skills, and
// Clementia (the advanced Blessing) replaces Blessing, Canto Candidus (the advanced Increase AGI) replaces Increase AGI: a character
// has one of each pair, so ticking one unticks the other, and it replaces your own Blessing / Increase AGI from the Skills card too
const PB_SELF={blessing:"blessing",incAgi:"increase-agility",angelus:"angelus",impositio:"impositio-manus",adren:"adrenaline-rush",volcano:"volcano",deluge:"deluge",whirlwind:"whirlwind",
  pthrust:"power-thrust",tablature:"perfect-tablature",ladyLuck:"lady-luck",ballet:"focus-ballet",battleTheme:"battle-theme"},PB_OVER={blessing:"clementia",incAgi:"canto"};
const PB_PAIRS=[["blessing","clementia"],["incAgi","canto"]];
const pbTicked=(k,c)=>!!(pbuffOf(c)[k]||{}).on;
// your own Skills card buff (skillEffects) that a ticked advanced buff from others replaces
const pbOverOwn=(slug,c)=>{const k=Object.keys(PB_SELF).find(x=>PB_SELF[x]===slug);return !!(k&&PB_OVER[k]&&pbTicked(PB_OVER[k],c))};
const pbOn=(b,c)=>{if(!pbTicked(b.k,c)||(b.w&&!b.w.includes(c.weapon)))return false;const own=PB_SELF[b.k];
  if(own&&(c.buffs||{})[own]&&skLv(c,own))return false;return !(PB_OVER[b.k]&&pbTicked(PB_OVER[b.k],c))};
function aspdBuffLines(c=C()){const out=[];if(c.potOn){const k=potKey(c);if(k)out.push(["aspd_mod",null,null,ASPD_POT[k].mod])}
  PBUFF.forEach(b=>{if(pbOn(b,c))b.fx(pbLv(b,pbuffOf(c)[b.k])).forEach(([t,v])=>out.push([t,null,null,v]))});return out}
// what raises your ASPD, for its tile in Your numbers: the potion, the buffs from others and your own Skills card buffs that have ASPD lines
const ASPD_LINE_T=["aspd","aspd_percent","aspd_mod","agi"];
function aspdFrom(c=C()){const out=[];if(c.potOn){const k=potKey(c);if(k)out.push(ASPD_POT[k].name)}
  PBUFF.forEach(b=>{if(pbOn(b,c)&&b.fx(pbLv(b,pbuffOf(c)[b.k])).some(([t])=>ASPD_LINE_T.includes(t)))out.push(b.name.replace(/ \(.*\)$/,""))});
  if(hasTree(c)){const S=skOf(JOB());Object.keys(c.buffs||{}).forEach(k=>{if(c.buffs[k]&&SK_BUFF[k]&&S[k]&&skLv(c,k)&&!pbOverOwn(k,c)&&(!SK_BUFF[k].w||SK_BUFF[k].w.includes(c.weapon))
    &&skillEffects({...c,buffs:{[k]:true}}).buffStat.some(([t])=>ASPD_LINE_T.includes(t)))out.push(S[k].name.trim())})}
  return out}
// one line type summed over the buffs from others that count (Assumptio's Heal received % for consSum)
const pbSums=()=>{const v={};aspdBuffLines(C()).forEach(([t,,,n])=>v[t]=(v[t]||0)+n);return v};
const pbSum=t=>passOf("pb",pbSums)[t]||0;
// status-window mode: the typed numbers are read with consumables off, so their effect is added here into MX.eff (see cf).
// Unticking "addOnTop" says the typed numbers already include them, so nothing is added
const addOnTop=c=>c.mode!=="build"&&c.addOnTop!==false;
function applyConsumables(){setMx({eff:null});const c=C();if(!addOnTop(c))return;const lines=[...consLines().lines,...(MX.fx?MX.fx.buffStat:[]),...aspdBuffLines(c)];if(!lines.length)return;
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
  setMx({eff:{atkTxt:`${atkSt}+${atkGear}`,matkTxt:`${matkSt}+${matkTot-matkSt}`,hitTxt:String(sumStat(c.hitTxt)+d("hit")+g("hit")),fleeTxt:String(sumStat(c.fleeTxt)+d("flee")+g("flee")),
    atkPct:num(c.atkPct)+g("atk_percent"),matkPct:num(c.matkPct)+g("matk_percent"),defTxt:`${ds+d("def")+vitDef}+${dh+g("def")}`,crit:num(c.crit)+d("crit")+g("crit"),aspd,aspdWk,maxHp:hp,maxSp:sp,st:tmp.st,intTxt:tmp.intTxt}})}
// every step, in order, for the character the model works on (C()): its skills' effects, the Sage options its tree sets, its gear, then
// consumables and buffs. Returns whether the skill tree sets the Sage options. Nothing the last redraw worked out is read: a build's weapon
// comes from its gear first, since the skills' effects and the buffs that need a weapon come before the build is added up
function deriveChar(){setMx({fx:null,eff:null,build:null});const c=C();if(c.mode==="build")c.weapon=BUILD.weaponOf(buildOf(c).gear);
  setMx({fx:skillEffects(C())});const sgTree=sageFromTree(C());applyBuild();charFill(C(),JOB());applyConsumables();return sgTree}
