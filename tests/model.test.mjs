// Damage and tracker maths in js/*.js, run against the real data files with a stand-in page. Run: node tests/model.test.mjs
import { readFileSync, readdirSync } from "fs";
import vm from "vm";
import assert from "assert/strict";

// a stand-in for every page element: any property is another stand-in, calling one returns one, it reads as "" and iterates as empty
const stub = () => {
  const own = {};
  const p = new Proxy(function () {}, {
    get: (_, k) => k in own ? own[k] : k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? [][Symbol.iterator] : k === "then" ? undefined : (own[k] = stub()),
    set: (_, k, v) => (own[k] = v, true),
    apply: () => stub(),
  });
  return p;
};
const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
// a fresh copy of the page's scripts; save (optional) is what localStorage holds for the account when they load, raw (optional) the whole localStorage
const load = (save, raw) => {
  const store = raw ?? (save ? { "rozero-farm-planner-v1": JSON.stringify(save) } : {});
  const ctx = vm.createContext({
    document: stub(), console, setTimeout: () => 0, clearTimeout() {}, navigator: stub(), location: stub(), scrollTo() {}, addEventListener() {},
    localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } },
  });
  for (const [, src] of html.matchAll(/<script src="([^"?]+)(?:\?v=[^"]*)?"><\/script>/g)) vm.runInContext(readFileSync(new URL(src, root), "utf8"), ctx, { filename: src });
  // the page starts a new character in Build from gear; the tests' characters type their status window unless they say otherwise
  vm.runInContext(`NEW_CHAR_MODE="status"`, ctx);
  return code => vm.runInContext(code, ctx);
};
const run = load();

let n = 0;
const t = (name, fn) => { run("state.sessions=[{id:'s1',name:'t',mobIds:[],entries:[]}];state.current='s1';state.chars={};state.bonus=0;state.dropBonus=0"); fn(); n++; console.log("ok", name); };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ""} ${a} != ${b}`);
// a kill by whole hits: the damage of u uses (avg each) covers the Dummy's 10,000 HP, overshooting by less than one landed hit (max)
const overkill = (u, avg, max) => assert.ok(u * avg >= 10000 - 1e-6 && u * avg <= 10000 + max, `${u} uses × ${avg} vs 10000 HP`);
// a made-up monster, so the expected numbers don't depend on the exported tables
const MOB = "({id:-1,name:'Dummy',lv:50,hp:10000,exp:2000,el:'Water',elv:1,size:'L',race:'Brute',def:20,mdef:10,vit:30,int:20,hit100:200,flee95:250,atkMin:100,atkMax:200,drops:[]})";
// pick a job and character fields, then redo what renderAll does before the maths reads them
// Buy with Discount off unless a test turns it on, so prices are the NPC prices
const setup = (job, fields) => run(`state.job=${JSON.stringify(job)};state.chars={};state.recovery={discount:false};Object.assign(C(),${JSON.stringify(fields)});
  if(C().a&&${JSON.stringify(!!fields.a)})C().a={...C().a};setMx({fx:skillEffects(C())});applyBuild();applyConsumables();`);

t("element table and weapon size modifiers", () => {
  assert.equal(run(`elemMult({el:'Water',elv:1},'Wind')`), 150);
  assert.equal(run(`elemMult({el:'Ghost',elv:4},'Neutral')`), 0);
  assert.equal(run(`elemMult({},'Fire')`), 100);                      // no element: Neutral 1
  assert.equal(run(`sizeMod({size:'L'},'Dagger')`), 50);
  assert.equal(run(`sizeMod({size:'S'},'Spear')`), 75);              // old saves' weapon names still work
});

t("physical damage per hit: weapon share takes size and element, status ATK stays Neutral", () => {
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", wElem: "Wind", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  // no STR typed, so no +0.5%/STR on weapon ATK. Pool = 300 × size 100% × Wind vs Water 150% + 2 × 100 status ATK × 100%
  const pool = 300 * 1.5 + 200, df = 20, soft = Math.floor((50 + 30) / 2);
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor(pool * (4000 + df) / (4000 + 10 * df) - soft));
  run(`C().ignDef=50`);                                              // ignore DEF halves hard DEF only
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor(pool * (4000 + 10) / (4000 + 100) - soft));
});

t("Assassin dual wield: both hands on basic attacks, hand masteries, left weapon's own size and element", () => {
  const basic = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  // gear side 300 = right weapon 200 + left weapon 80 + 20 other gear; no STR typed, so weapon ATK isn't scaled
  setup("Assassin", { atkTxt: "100+300", wAtk: 200, weapon: "One-handed sword", wElem: "Wind", lw: "Dagger", lwAtk: 80, lwElem: "Neutral", st: {}, a: basic });
  const df = 20, soft = Math.floor((50 + 30) / 2), hit = pool => Math.floor(pool * (4000 + df) / (4000 + 10 * df) - soft);
  // right: 1h sword vs Large 75% + other gear, Wind vs Water 150%; status ATK doubled, Neutral. No skill tree: masteries Lv 5
  const right = Math.floor(hit((200 * 0.75 + 20) * 1.5 + 2 * 100) * 100 / 100);
  // left: dagger vs Large 50%, Neutral; status ATK once
  const left = Math.floor(hit(80 * 0.5 + 100 + 20) * 80 / 100);
  assert.equal(run(`dmgPerHit(${MOB})`), right);
  assert.equal(run(`leftDmg(${MOB})`), left);
  near(run(`perUse(${MOB})`), right + left);
  run(`C().skills={"righthand-mastery":2,"lefthand-mastery":1}`);   // learned levels: 70% and 40%
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor(hit((200 * 0.75 + 20) * 1.5 + 200) * 70 / 100));
  assert.equal(run(`leftDmg(${MOB})`), Math.floor(hit(80 * 0.5 + 120) * 40 / 100));
  run(`C().skills={}`);
  // Double Attack repeats only the right hand
  run(`C().a.hits=1.5`);
  near(run(`perUse(${MOB})`), right * 1.5 + left);
  // skills use the right hand only, at full damage, with status ATK once (not twice) while dual-wielding
  run(`C().a={...C().a,type:"phys",hits:1}`);
  assert.equal(run(`leftDmg(${MOB})`), 0);
  assert.equal(run(`dmgPerHit(${MOB})`), hit((200 * 0.75 + 20) * 1.5 + 100));
  // a katar (or any other job) is never dual wield, and the left weapon's ATK counts as equipment ATK
  setup("Assassin", { atkTxt: "100+300", wAtk: 200, weapon: "Katar", wElem: "Neutral", lw: "Dagger", lwAtk: 80, st: {}, a: basic });
  assert.equal(run(`dualOn()`), false);
  assert.equal(run(`leftDmg(${MOB})`), 0);
  setup("Rogue", { atkTxt: "100+300", wAtk: 200, weapon: "Dagger", lw: "Dagger", lwAtk: 80, st: {}, a: basic });
  assert.equal(run(`dualOn()`), false);
});

t("skills with no melee / ranged tag in their text use the preset's, else the weapon", () => {
  const r = (job, name, w) => run(`isRangedHit(JOBS.${job}.p.find(p=>p.name.startsWith("${name}")),"${w}")`);
  assert.equal(r("Knight", "Clashing Spiral", "Two-handed spear"), true);
  assert.equal(r("Blacksmith", "Axe Boomerang", "Two-handed axe"), true);
  assert.equal(r("Rogue", "Sightless Mind", "Bow"), false);
  assert.equal(r("Knight", "Bash", "Two-handed spear"), false);
  assert.equal(r("Archer", "Double Strafe", "Bow"), true);
});

t("physical damage: cards and ATK % scale weapon + equipment ATK only, ATK % adds next to the cards", () => {
  const basic = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  // gear side 300 = weapon 200 + 100 other gear; status ATK 100 counts twice; Neutral weapon vs Water 1, 1h sword vs Large 75%
  setup("Knight", { atkTxt: "100+300", wAtk: 200, weapon: "One-handed sword", wElem: "Neutral", st: {}, rangePct: 15, a: basic });
  const df = 20, soft = Math.floor((50 + 30) / 2), hit = (pool, full = 1.15) => Math.floor(pool * full * (4000 + df) / (4000 + 10 * df) - soft);
  const post = 200 * 0.75 + 100;
  assert.equal(run(`dmgPerHit(${MOB})`), hit(post + 200));
  const B = (race, size) => `{race:{Brute:${race}},size:{L:${size}},ele:{},kind:{},all:0,group:{}}`;
  run(`C().bx={phys:${B(20, 10)},magic:${B(0, 0)}}`);                 // +20% vs Brute, +10% vs Large: each its own multiplier,
  assert.equal(run(`dmgPerHit(${MOB})`), hit(post * 1.2 * 1.1 + 200));  // on post ATK only, not status ATK
  run("C().atkPct=19");                                               // ATK +19%: post ATK × 19% added, not × the cards
  assert.equal(run(`dmgPerHit(${MOB})`), hit(post * (1.2 * 1.1 + 0.19) + 200));
  run("C().dmgBonus=10");                                             // the extra damage % box is on the whole hit
  assert.equal(run(`dmgPerHit(${MOB})`), hit(post * (1.2 * 1.1 + 0.19) + 200, 1.15 * 1.1));
});

t("Skill damage and attack lists: no damage skill is left out unnoticed", () => {
  // skills with damage the skill data gives no number for, and those that aren't used as an attack (reactive, PvP only, needs water, warps away …)
  const noTable = "stone-fling,counter-attack,fire-pillar,frost-nova,stave-crasher,soul-siphon,land-mine,freezing-trap,blast-mine,claymore-trap,high-speed-cart-ram,bomb".split(",");
  const noAttack = "fire-wall,ruwach,sight-blaster,waterball,hindsight,spell-fist,unchained-serenade,poison-react,snatch,raging-trifecta-blow,raging-quadruple-blow,raging-thrust,glacier-fist,chain-crush-combo,shadow-spell,martyrs-reckoning,duple-light".split(",");
  assert.equal(run(`${JSON.stringify(noTable)}.filter(k=>skfHit(skfAny(k))).join()`), "");
  const gaps = run(`(()=>{const o=[],was=state.job;for(const j in SKILLS){state.job=j;const has=new Set(JOBS[j].p.map(p=>(presetSkill(p)||{}).slug));
    skfRows(j).forEach(s=>{if(!has.has(s.slug)&&!${JSON.stringify(noAttack)}.includes(s.slug))o.push(j+" "+s.slug)})}state.job=was;return o.join()})()`);
  assert.equal(gaps, "");
  setup("Hunter", { baseLv: 80, atkTxt: "100+200", skills: { "blitz-beat": 5, "steel-crow": 10, "falcon-assault": 5, envenom: 0 }, st: { agi: "80", dex: "60" } });
  assert.equal(run("SKF_SP['blitz-beat'].you(C(),skfAny('blitz-beat'),5)[0]"), run("fmtN(blitzBase(5))") + " a hit");
  assert.match(run("SKF_SP.envenom.you(C(),skfAny('envenom'),10)[1]"), /^450 /);
  assert.match(run("SKF_SP['duple-light'].you(C(),skfAny('duple-light'),10)[0]"), /^1000% ATK, 1600% MATK$/);
  run("C().maxSp=600"); assert.equal(run("skfAt(C(),skfAny('guillotine-fist'),5)"), 6800);
});

t("melee / ranged %: a skill follows its description, a basic attack or a skill that doesn't say follows the weapon", () => {
  const atk = (name, type = "phys") => JSON.stringify({ name, type, pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 });
  const ranged = (name, weapon, type) => run(`isRangedHit(${atk(name, type)},${JSON.stringify(weapon)})`);
  for (const n of ["Spear Boomerang Lv5", "Spear Boomerang Lv2", "Cannon Spear Lv5", "Spear Stab Lv10", "Brandish Spear Lv10", "Shield Boomerang Lv5", "Copied: Cannon Spear Lv5"]) assert.equal(ranged(n, "Two-handed spear"), true, n);
  for (const n of ["Spear Boomerang Lv1", "Pierce Lv10", "Holy Cross Lv10 (spear)"]) assert.equal(ranged(n, "Two-handed spear"), false, n);
  assert.equal(ranged("Sand Attack Lv1", "Bow"), false, "a melee skill with a bow");
  assert.equal(ranged("Bash Lv10", "One-handed sword"), false, "the text doesn't say: the weapon");
  assert.equal(ranged("Double Strafe Lv10", "Bow"), true, "the text doesn't say: the weapon");
  assert.equal(ranged("Basic attack", "Two-handed spear", "auto"), false);
  assert.equal(ranged("Basic attack", "Bow", "auto"), true);
  // Archer Skeleton Card (ranged +10%) in a Partizan: a ranged skill gains from it, a melee one and a basic attack don't
  const dmg = (name, type) => { run(`C().a=${atk(name, type)};applyBuild()`); return run(`dmgPerHit(${MOB})`) };
  const wear = cards => setup("Knight", { mode: "build", baseLv: 50, jobLv: 40, build: { base: { str: 50, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, gear: { weapon: { id: 1457, cards } } }, cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {}, a: JSON.parse(atk("Spear Stab Lv10")) });
  wear([]);
  const plain = [dmg("Spear Stab Lv10"), dmg("Pierce Lv10"), dmg("Basic attack", "auto")];
  wear([4094]);
  const stab = dmg("Spear Stab Lv10");
  assert.equal(run("C().rangePct"), 10, "the box shows the attack's %");
  assert.ok(stab > plain[0] * 1.08 && stab < plain[0] * 1.12, `${stab} vs ${plain[0]}`);
  assert.equal(dmg("Pierce Lv10"), plain[1]);
  assert.equal(run("C().rangePct"), 0);
  assert.equal(dmg("Basic attack", "auto"), plain[2]);
  // the Status window's box applies as typed, to whichever attack is picked
  setup("Knight", { atkTxt: "100+300", wAtk: 200, weapon: "Two-handed spear", wElem: "Neutral", st: {}, rangePct: 15, a: JSON.parse(atk("Pierce Lv10")) });
  assert.equal(run("distPct()"), 15);
  // consumables' ranged % follows the skill as well
  run(`C().cons=[{on:true,name:"x",eff:"Ranged damage +50%"}];C().a=${atk("Pierce Lv10")}`);
  const melee = run(`bonusParts(${MOB}).full`);
  run(`C().a=${atk("Cannon Spear Lv5")}`);
  near(run(`bonusParts(${MOB}).full`), melee * 1.5);
});

t("ATK %: not in the status window's ATK; build mode and consumables pass it on as atkPct", () => {
  run(`state.job="Knight";state.chars={};C().mode='build';C().build={base:{str:50,agi:1,vit:1,int:1,dex:1,luk:1},gear:{}};C().cons={}`);
  const r = run(`(()=>{const a=BUILD.compute({base:{str:50,agi:1,vit:1,int:1,dex:1,luk:1},gear:{},extra:[]},"Knight",aspdBase).fields,
    b=BUILD.compute({base:{str:50,agi:1,vit:1,int:1,dex:1,luk:1},gear:{},extra:[["atk",null,null,40],["atk_percent",null,null,19]]},"Knight",aspdBase).fields;return {a,b}})()`);
  assert.equal(Number(r.b.atkTxt.split("+")[1]) - Number(r.a.atkTxt.split("+")[1]), 40);   // ATK +40 shows, ATK +19% doesn't
  assert.equal(r.b.atkPct, 19);
});

t("Formulas tab, Skill damage: each skill's formula read with your stats, damage % by level", () => {
  // the formula reader: + − × /, brackets, floor; a name it isn't given, or anything else, is null
  assert.equal(run(`skfVal("100 + slv * 30",{slv:3})`), 190);
  assert.equal(run(`skfVal("floor((230 * slv + agi * 3) * base_level / 100)",{slv:10,agi:90,base_level:75})`), 1927);
  assert.equal(run(`skfVal("150 + cart_weight / 80",{cart_weight:4000})`), 200);
  assert.equal(run(`skfVal("100 + str",{slv:1})`), null);
  assert.equal(run(`skfVal("alert(1)",{alert:1})`), null);
  assert.equal(run(`skfVal("100 +",{})`), null);
  assert.equal(run(`skfTxt("floor((230 * slv + agi * 3) * base_level / 100)")`), "floor((230 × Lv + AGI × 3) × BaseLv / 100)");
  run(`state.job="Knight";state.chars={};C().mode='build';C().baseLv=60;C().build={base:{str:50,agi:1,vit:1,int:1,dex:1,luk:1},gear:{}};C().cons={};C().skills={pierce:10,"bash":3};
    setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  const rows = run(`skfRows("Knight").map(s=>s.slug)`);
  assert.ok(rows.includes("pierce") && rows.includes("bash") && rows.includes("magnum-break"), rows);   // the 1st-job skills too
  assert.ok(!rows.includes("two-hand-quicken"));                                                      // no damage %
  assert.equal(run(`skfYours(C(),skOf("Knight").pierce)`), 100 + 100 + 2 * run(`statVal(C(),"str")`));
  assert.equal(run(`skfYours(C(),skOf("Knight").bash)`), 190);
  assert.equal(run(`skfYours(C(),skOf("Knight")["magnum-break"])`), null);                            // not learned
  run("renderSkillFormulas()");
  const h = run(`skfHtml(C(),"Knight")`);
  assert.match(h, /100 \+ Lv × 10 \+ STR × 2%/);
  assert.match(h, /<b>200<\/b>/);                                                                     // Pierce Lv 10 in bold
  // another job: its skills, no Yours; all jobs: each job's own skills under its name, Yours only for the skills your job has
  const wiz = run(`skfHtml(C(),"Wizard")`);
  assert.match(wiz, /Storm Gust/); assert.match(wiz, /Fire Ball/); assert.doesNotMatch(wiz, /not learned|\(Lv \d+\)/);
  const all = run(`skfHtml(C(),"all")`), heads = [...all.matchAll(/<tr class="grp"><td colspan="6">([^<]+)</g)].map(x => x[1]);
  assert.ok(heads.includes("Swordsman") && heads.includes("Knight") && heads.includes("Rogue") && !heads.includes("Novice"), heads);
  assert.equal(all.replace(/<tr class="sub">.*?<\/tr>/g, "").match(/>Storm Gust</g).length, 1);        // once, under Wizard (and as a Shadow Spell cast)
  assert.match(all, /190% <span class="muted">\(Lv 3\)/);                                             // your Bash
  run(`state.refSkillJob="Nobody"`); assert.equal(run("skfPick()"), ""); run(`delete state.refSkillJob`);
  run(`renderSkillFormulas();renderSkillFormulas("skfCard")`);                                          // both tables draw
  // Expected: ATK or MATK × Yours × hits, from the skill's own text
  assert.equal(run(`skfKind(skOf("Wizard")["cold-bolt"])`), "matk"); assert.equal(run(`skfKind(skOf("Knight").bash)`), "atk");
  assert.equal(run(`skfKind(skOf("Crusader")["grand-cross"])`), "both");
  const ex = run(`JSON.stringify(skfExp(skOf("Knight").bash,190,3))`), atk = run(`sumStat(cf("atkTxt"))`);
  assert.equal(ex, JSON.stringify({ k: "atk", base: atk, per: Math.floor(atk * 1.9), h: 1, all: Math.floor(atk * 1.9) }));
  assert.equal(run(`skfExp(skOf("Archer")["double-strafe"],190,10).h`), 2);
  // Grand Cross: (ATK + MATK) × Yours × 3 hits
  const gc = JSON.parse(run(`JSON.stringify(skfExp(skOf("Crusader")["grand-cross"],500,10))`)), mk = run("matkOf()");
  assert.equal(gc.k, "both"); assert.equal(gc.atk, atk); assert.equal(gc.matk, mk); assert.equal(gc.h, 3);
  assert.equal(gc.all, Math.floor((atk + mk) * 5) * 3);
  assert.match(run(`skfExpTxt(skOf("Crusader")["grand-cross"],500,10)`), /\(ATK [\d,]+ \+ MATK [\d,]+; [\d,]+ × 3 hits\)/);
  assert.match(run(`skfHtml(C(),"Knight")`), /<td class="exp">[\d,]+ <span class="muted">\(ATK /);
  // Rogue Shadow Spell: its own row (Spell Lv by level), then each magic skill it can cast at your Spell Lv, with its MATK + added
  assert.equal(run(`JSON.stringify(skfSS(skOf("Rogue")["shadow-spell"],10))`), JSON.stringify({ sl: 7, matk: 50, ch: 30 }));
  run(`state.job="Rogue";C().skills={"shadow-spell":10,plagiarism:10};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.ok(run(`skfRows("Rogue").map(s=>s.slug)`).includes("shadow-spell"));
  const rg = run(`skfHtml(C(),"")`), mk2 = run("matkOf()");
  assert.match(rg, /Spell Lv 7, MATK \+50, 30%/);
  assert.match(rg, /↳ .*Cold Bolt/); assert.match(rg, /↳ .*Earth Spike/);
  assert.match(rg, /\(Spell Lv 5\)/);                                                               // Earth Spike stops at its Lv 5
  const cb = run(`skfAt(C(),skfAny("cold-bolt"),7)`), cbh = run(`skRow(skfAny("cold-bolt"),7)[2]`);
  assert.ok(rg.includes(`${run(`fmtN(${Math.floor((mk2 + 50) * cb / 100) * cbh})`)} <span class="muted">(MATK ${run(`fmtN(${mk2})`)} + 50`), "Cold Bolt Lv 7 Expected");
  run(`C().buffs={"shadow-spell":true}`);                                                             // switched on: its MATK + is already in your MATK
  assert.doesNotMatch(run(`skfHtml(C(),"")`), /\(MATK [\d,]+ \+ 50/);
  // Sage Spell Fist: one row per bolt, 100 × bolt Lv + 100 × Spell Fist Lv %, one hit at your MATK
  // Meteor Storm: (125 + INT)% a hit, one meteor; Shadow Spell Lv 10 casts it at Lv 7 (4 hits), in the table and as the attack
  assert.match(wiz, /Meteor Storm<\/td>/); assert.match(rg, /↳ .*Meteor Storm<\/td>/);
  const ms = run(`skfAt(C(),skfAny("meteor-storm"),7)`); assert.equal(ms, 125 + run(`statVal(C(),"int")`));
  assert.equal(run(`skRow(skfAny("meteor-storm"),7)[2]`), 4); assert.equal(run(`skRow(skfAny("meteor-storm"),10)[2]`), 5);
  assert.equal(run(`(()=>{const a=C().a;C().a={...JOBS.Rogue.p.find(p=>p.name==="Shadow Spell: Meteor Storm Lv7")};const m=${MOB},ok=ssDmg(m)===magicDmg(m,${ms},"Fire",50)*4&&ssDmg(m)>0;C().a=a;return ok})()`), true);
  run(`state.job="Sage";C().buffs={};C().skills={"spell-fist":10,"fire-bolt":10,"cold-bolt":5};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  const sg = run(`skfHtml(C(),"")`), mk3 = run("matkOf()");
  assert.match(sg, /100 × bolt Lv \+ 100 × Lv%/); assert.match(sg, /50% a basic attack/);
  assert.match(sg, /2000% <span class="muted">\(bolt Lv 10, Lv 10\)/);                           // Fire Bolt 10
  assert.match(sg, /1500% <span class="muted">\(bolt Lv 5, Lv 10\)/);                            // Cold Bolt 5
  assert.ok(sg.includes(`${run(`fmtN(${Math.floor(mk3 * 20)})`)} <span class="muted">(MATK ${run(`fmtN(${mk3})`)})`), "Fire Bolt Spell Fist Expected");
  assert.match(sg, /↳ .*Lightning Bolt.*bolt not learned/);
  assert.match(run(`skfHtml(C(),"Sage")`), /bolt Lv 5/);                                            // your job picked by name: the same
  assert.match(run(`skfHtml(C(),"all")`), /Spell Fist/);
  // Sage Hindsight: each skill its level lines add, cast at half its level, at your MATK; a skill you haven't learned or a later level adds
  assert.equal(run(`skfHSList(skOf("Sage").hindsight).map(o=>o.x.slug+"@"+o.at).join()`),
    "fire-bolt@1,cold-bolt@1,lightning-bolt@1,soul-strike@4,fire-ball@4,frost-diver@7,earth-spike@7,thunder-storm@10,heavens-drive@10");
  run(`C().skills={...C().skills,hindsight:7,"free-cast":4,"soul-strike":10,"earth-spike":5}`);
  const hs = run(`skfHtml(C(),"")`), fb = run(`skfAt(C(),skfAny("fire-bolt"),3)`);
  assert.match(hs, /Cast Lv 3, 14% a basic attack/);
  assert.ok(hs.includes(`${run(`fmtN(${Math.floor(mk3 * fb / 100) * 3})`)} <span class="muted">(MATK ${run(`fmtN(${mk3})`)}; `), "Hindsight Fire Bolt Lv 3 Expected");
  assert.match(hs, /needs Hindsight Lv 10/); assert.match(hs, /\(Cast Lv 3\)/);
  assert.match(hs, /Frost Diver.*?not learned/);
  run(`state.job="Knight";C().buffs={};C().skills={pierce:10,"bash":3}`);
  // the Skills card's window: saved as {on, x, y}, shut at first
  assert.equal(run("JSON.stringify(state.skfWin)"), JSON.stringify({ on: false, x: null, y: null }));
  run("state.skfWin.on=true;skfWinApply();state.skfWin.on=false;skfWinApply()");
});

t("Assassin left weapon slows base ASPD by a quarter of its delay", () => {
  run(`state.job="Assassin";state.chars={}`);
  assert.equal(run(`aspdBaseOf({weapon:"Dagger",lw:""})`), 154);
  assert.equal(run(`aspdBaseOf({weapon:"Dagger",lw:"Dagger"})`), 144);
  assert.equal(run(`aspdBaseOf({weapon:"Dagger",lw:"One-handed sword"})`), 142);
  assert.equal(run(`aspdBaseOf({weapon:"Katar",lw:"Dagger"})`), 154);
  // a shield costs the job's shield penalty (Assassin 6), but never alongside a left-hand weapon
  assert.equal(run(`aspdStart({weapon:"Dagger",lw:"",shield:true})`), 148);
  assert.equal(run(`aspdStart({weapon:"Dagger",lw:"Dagger",shield:true})`), 144);
  run(`state.job="Knight"`);
  assert.equal(run(`aspdStart({weapon:"One-handed sword",shield:true})`), 156 - 5 - 5);
});

t("magic damage per hit: MATK × skill %, MDEF factor, soft MDEF, element", () => {
  setup("Wizard", { matkTxt: "200+100", st: {}, intTxt: "", a: { name: "x", type: "magic", pct: 100, hits: 3, el: "Wind", cast: 0, delay: 0, sp: 10, targets: 1 } });
  const md = 10, soft = Math.floor((50 + 20) / 4);
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor((300 * (1000 + md) / (1000 + 10 * md) - soft) * 1.5));
  run(`C().a.el='Water'`);                                           // Water vs Water 1: 25%
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor((300 * (1000 + md) / (1000 + 10 * md) - soft) * 0.25));
});

t("hit chance and uses per kill spread over misses", () => {
  setup("Knight", { atkTxt: "100+300", hitTxt: "250", wAtk: 0, weapon: "Two-handed spear", wElem: "Neutral", st: {}, a: { name: "x", type: "phys", pct: 100, hits: 2, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`hitChance(${MOB})`), 100);                         // 100 + 250 − 200, capped at 100
  run(`C().hitTxt="120"`);
  assert.equal(run(`hitChance(${MOB})`), 20);
  run(`C().hitTxt="1"`);
  assert.equal(run(`hitChance(${MOB})`), 5);                          // floor 5%
  run(`C().hitTxt="150"`);
  const d = run(`dmgPerHit(${MOB})`);
  near(run(`usesPerKill(${MOB})`), Math.ceil(10000 / (d * 2)) / 0.5);
  assert.equal(run(`C().a.type="magic";hitChance(${MOB})`), 100);      // magic always lands
});

t("uses per kill counts whole hits and crits: 3.5 hits of HP takes 4 hits, or 3 when two of them crit", () => {
  setup("Knight", { atkTxt: "100+300", hitTxt: "250", wAtk: 0, weapon: "Two-handed spear", wElem: "Neutral", crit: 30, critDmg: 0, st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const d = run(`dmgPerHit(${MOB})`), mob = `({...${MOB},hp:${Math.ceil(3.5 * d)}})`;
  near(run("critMul()"), 1.4);
  near(run(`critChance(${mob})`), 0.3);
  const two = c => 3 * c * c * (1 - c) + c ** 3;                         // 1.4 + 1.4 + 1 = 3.8 hits' worth; one crit's 3.4 isn't enough
  near(run(`usesPerKill(${mob})`), 3 * two(0.3) + 4 * (1 - two(0.3)));
  run(`C().hitTxt="150"`);                                              // 50% hit: crits always land, so 65% of swings land, 0.3 / 0.65 of them crits
  near(run(`usesPerKill(${mob})`), (3 * two(0.3 / 0.65) + 4 * (1 - two(0.3 / 0.65))) / 0.65);
  run(`C().crit=0`);
  near(run(`usesPerKill(${mob})`), 4 / 0.5);
});

t("cast time: variable part shrinks with DEX and INT, fixed part doesn't", () => {
  setup("Wizard", { st: { dex: "60" }, intTxt: "70", a: { name: "x", type: "magic", pct: 100, hits: 1, el: "Fire", vct: 4, fct: 1, cast: 5, delay: 0, sp: 0, targets: 1 } });
  near(run(`vctFactor()`), 1 - Math.sqrt((2 * 60 + 70) / 530));
  near(run(`castSec()`), 4 * (1 - Math.sqrt(190 / 530)) + 1);
  run(`C().st.dex="230";C().intTxt="70"`);                            // 2×230 + 70 = 530: no variable cast left
  near(run(`castSec()`), 1);
});

t("skill delay: after-cast delay % only cuts the after-cast delay; the attack interval overlaps the cast", () => {
  const SK = { name: "x", type: "magic", pct: 100, hits: 1, el: "Fire", vct: 0, fct: 0, cast: 0, delay: 0.7, gcd: 0.3, cd: 0.7, sp: 0, targets: 1 };
  setup("Wizard", { st: {}, intTxt: "", aspd: 190, acdPct: 30, hitScale: 0, a: SK });
  near(run("delaySec()"), 0.7);                                       // the cooldown holds you: 30% off the 0.3 s after-cast delay is wasted
  run(`C().a={...C().a,cd:0.1}`);
  near(run("delaySec()"), 0.21);                                      // no long cooldown: the % now counts
  run(`C().a={...C().a,cd:0,gcd:0.3};C().acdPct=0`);
  near(run("useSec()"), 0.3);                                         // no cast, 0.3 s delay: ASPD 190 (0.2 s) is past the cap
  run(`C().aspd=175`);
  near(run("useSec()"), 0.5);                                         // ASPD 175: the 0.5 s attack interval holds you
  run(`C().aspd=150;C().a={...C().a,vct:2,cast:2}`);
  near(run("useSec()"), 2.3);                                         // a 2 s cast covers the 1 s attack interval: 2 + 0.3, not 2 + 1
  run(`C().a={...C().a,delay:0.5};delete C().a.cd;delete C().a.gcd;C().acdPct=20`);
  near(run("delaySec()"), 0.4);                                       // a typed delay is an after-cast delay
});

t("fixed cast %: only the highest cut counts", () => {
  run(`C().mode='build';C().a={name:'x',type:'magic',pct:100,hits:1,el:'Fire',cast:1,delay:0,sp:0,targets:1};C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{}}`);
  const r = run(`BUILD.compute({base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{},extra:[["cast_time_fixed_percent",null,null,-30],["cast_time_fixed_percent",null,null,-50],["cast_time_variable_percent",null,null,-10],["cast_time_variable_percent",null,null,-20]]},"Wizard",aspdBase).fields`);
  assert.equal(r.fctPct, 50);
  assert.equal(r.vctPct, 30);                                          // variable cast % cuts add up
});

t("party Even Share and EXP bonus", () => {
  // in-game kills with +10% EXP item and +10% EXP gear
  run(`state.bonus=10;C().bx={exp:{all:10,race:{}}};cur().partyN=3`);
  assert.equal(run(`killExp({exp:32822})`), 15753);                             // Boulder Dwarf Captain, party of 3
  run(`cur().partyN=4`);
  assert.equal(run(`killExp({exp:32822})`), 12800);                   // Boulder Dwarf Captain, party of 4
  run(`cur().partyN=2`);
  assert.equal(run(`killExp({exp:33361})`), 22017);                             // Boulder Dwarf Squad Leader, party of 2
  run(`cur().partyN=1`);
  assert.equal(run(`killExp({exp:32822})`), 39386);                             // solo: 32,822 × 1.20, rounded down
  [0, 10, 20, 30, 30, 30, 30, 30, 30, 30, 30, 30].forEach((p, i) => { run(`cur().partyN=${i + 1}`); assert.equal(run(`partyBonus()`), p); });
});

t("job EXP per kill: gear and the Base EXP % box count for job EXP too", () => {
  // in game, party of 3: Captain (job 6,564) with 10% gear gave 14,441 / 2,888; the game shares by damage dealt, so it comes out
  // 1 EXP above the model
  run(`state.bonus=0;C().bx={exp:{all:10,race:{}}};cur().partyN=3`);
  assert.equal(run(`killExp({exp:32822,job:6564})`), 14440);
  assert.equal(run(`killJobExp({exp:32822,job:6564})`), 2887);
  run(`state.bonus=10;delete C().bx`);                                  // Base EXP 110%
  assert.equal(run(`killExp({exp:33361,job:6672})`), 14678);
  assert.equal(run(`killJobExp({exp:33361,job:6672})`), 2934);
});

t("death penalty: the rate the game shows, 100% costs 10% EXP, 50% costs 5%, 0% nothing", () => {
  run(`delete state.deathRate`); assert.equal(run(`diePct()`), 10);
  run(`state.deathRate=50`); assert.equal(run(`diePct()`), 5);
  run(`state.deathRate=0`); assert.equal(run(`diePct()`), 0);
  run(`state.deathRate=30`); assert.equal(run(`diePct()`), 10);        // not one the game has: 100%
  run(`state.deathRate=100`);
});

t("Account Death Penalty Buff halves the server's death penalty", () => {
  run(`state.deathRate=100;state.acctBuffs={"Account Death Penalty Buff":true}`); assert.equal(run(`diePct()`), 5);
  run(`state.deathRate=0`); assert.equal(run(`diePct()`), 0);
  run(`state.deathRate=100;state.acctBuffs={}`); assert.equal(run(`diePct()`), 10);
});

t("a save at Death penalty 50% loads as the Account Death Penalty Buff on a 100% server", () => {
  const r = load({ deathRate: 50 });
  assert.equal(r(`state.deathRate`), 100);
  assert.equal(r(`state.acctBuffs["Account Death Penalty Buff"]`), true);
  assert.equal(r(`diePct()`), 5);
  const r2 = load({ deathRate: 0 });
  assert.equal(r2(`state.deathRate`), 0);
  assert.equal(r2(`!!(state.acctBuffs||{})["Account Death Penalty Buff"]`), false);
});

t("EXP and drop rate buffs add up: account buffs, Essential Package, Growth Elixir, Bubble Gum (client text)", () => {
  run(`state.acctBuffs={};C().consItems={}`);
  assert.equal(run(`dropPct()`), 0); assert.equal(run(`consSum("exp_base")`), 0);
  run(`state.acctBuffs={"Account EXP Buff":true,"Account Drop Rate Buff":true}`);
  assert.equal(run(`consSum("exp_base")`), 10); assert.equal(run(`consSum("exp_job")`), 10); assert.equal(run(`dropPct()`), 10);
  // Essential Package: "EXP/item drop rate +10%", base and job EXP like every EXP buff
  run(`C().consItems={"Essential Package":true,"Bubble Gum":true,"Growth Elixir":true}`);
  assert.equal(run(`consSum("exp_base")`), 70); assert.equal(run(`consSum("exp_job")`), 70); assert.equal(run(`dropPct()`), 120);
  // a plain "EXP +x%" line counts for both too
  assert.equal(run(`JSON.stringify(parseCons("EXP +5%").lines)`), JSON.stringify([["exp_base", null, null, 5], ["exp_job", null, null, 5]]));
  // the server's rate adds on top
  run(`state.dropBonus=100`); assert.equal(run(`dropPct()`), 220);
  run(`state.acctBuffs={};C().consItems={};state.dropBonus=0`);
});

t("Inn Buff: Base/Job EXP +10%, never on top of a Growth Elixir (client: using one removes the Inn Buff)", () => {
  run(`state.acctBuffs={};C().consItems={"Inn Buff":true}`);
  assert.equal(run(`consSum("exp_base")`), 10); assert.equal(run(`consSum("exp_job")`), 10);
  // both ticked (an old save, or set by hand): the Growth Elixir counts, the Inn Buff doesn't
  run(`C().consItems={"Inn Buff":true,"Growth Elixir":true}`);
  assert.equal(run(`consSum("exp_base")`), 50); assert.equal(run(`consSum("exp_job")`), 50);
  run(`C().consItems={}`);
});

t("Agi Up Potion: flat ASPD from its box, +1 when it's empty", () => {
  run(`C().consItems={"Agi Up Potion":true};delete state.agiUpAspd`); assert.equal(run(`consSum("aspd")`), 1);
  run(`state.agiUpAspd=3`); assert.equal(run(`consSum("aspd")`), 3);
  run(`state.agiUpAspd=""`); assert.equal(run(`consSum("aspd")`), 1);
  run(`state.agiUpAspd=99`); assert.equal(run(`consSum("aspd")`), 20);
  run(`C().consItems={};delete state.agiUpAspd`); assert.equal(run(`consSum("aspd")`), 0);
});

t("EXP table log: oldest first, each dated, none is the current table", () => {
  const log = run("EXP_TABLE_LOG.map(x=>({until:x.until,top:Math.max(...Object.keys(x.table).map(Number)),same:x.table===EXP_TABLE}))");
  assert.ok(log.length >= 1);
  log.forEach((x, i) => { assert.ok(Number.isFinite(x.until)); assert.ok(x.top >= 1); assert.equal(x.same, false); if (i) assert.ok(x.until > log[i - 1].until) });
  assert.equal(run(`lvExp(70,${log[0].until - 1})`), 568722300); assert.equal(run(`lvExp(70,${log[log.length - 1].until})`), 192576600);
});

t("EXP tables tab: every table to pick from, oldest first, the current one last", () => {
  const vs = run("JSON.stringify(expVersions().map(v=>[v.key,v.name,v.label,v.table===EXP_TABLE]))");
  assert.deepEqual(JSON.parse(vs).slice(0, 1), [["0", "Before 12 Nov 2026", "Before 12 Nov 2026", false]]);
  assert.deepEqual(JSON.parse(vs).at(-1), ["cur", "Current", "Current (since 12 Nov 2026)", true]);
  assert.equal(run("expPct(192576600,568722300)"), "−66.1%"); assert.equal(run("expPct(5,0)"), "–");
  run(`state.expVer="nope";state.expCmp="0";renderExp()`);                       // an unknown pick falls back to the current table
  // how each table grows, worked out from the numbers: the old one ×1.2 a level, the 12 November one in steps with a jump at 51, 61, 71
  assert.equal(run("expGrowthTxt(EXP_TABLE_LOG[0].table)"), "Lv 2–70 ×1.2 each");
  assert.equal(run("expGrowthTxt(EXP_TABLE)"), "Lv 2–50 ×1.15 each · Lv 51 ×5 · Lv 52–60 ×1.1 each · Lv 61 ×4 · Lv 62–70 ×1.1 each · Lv 71 ×3 · Lv 72–80 ×1.05 each");
  // the levels the new table adds go against the old table's last level: Lv 71 is ×1.02 the old Lv 70, not ×3 (that's the new Lv 70)
  assert.equal(run("expPastTxt(EXP_TABLE_LOG[0].table,EXP_TABLE,70,'Before 12 Nov 2026','Current')"),
    "Past Lv 70 of Before 12 Nov 2026 (568,722,300 EXP): Current Lv 71 takes 577,729,800, ×1.02 that (+1.6%), then Lv 72–80 ×1.05 each. Lv 80: ×1.58 (+57.6%)");
  run(`globalThis.getEl=document.getElementById;globalThis.expEls={refBaseTable:{tHead:{},tBodies:[{}]},expCmpNote:{}};
    document.getElementById=id=>expEls[id]||getEl(id);state.expVer="cur";state.expCmp="0";renderExp();document.getElementById=getEl`);
  const body = run("expEls.refBaseTable.tBodies[0].innerHTML"), chg = l => body.match(new RegExp(`<tr[^>]*><td>${l}</td>(?:<td[^>]*>.*?</td>){2}<td[^>]*>(.*?)</td>`))[1].replace(/<[^>]+>/g, "");
  assert.deepEqual([70, 71, 80].map(chg), ["−66.1%", "+1.6% vs Lv 70", "+57.6% vs Lv 70"]);
  assert.match(run("expEls.expCmpNote.innerHTML"), /Past Lv 70 of Before 12 Nov 2026/);
});

t("tracker: entries logged before the 12 November 2026 maintenance use the old EXP table", () => {
  const h = 36e5, old = Date.UTC(2026, 10, 11), now = Date.UTC(2026, 11, 1);
  assert.equal(run("lvExp(50)"), 1731900); assert.equal(run(`lvExp(50,${old})`), 14834800); assert.equal(run(`lvExp(50,${now})`), 1731900);
  assert.equal(run("lvExp(80)"), 896248000); assert.equal(run(`lvExp(75,${old})`), null);
  run(`cur().entries=[{t:${old},lv:50,pct:10},{t:${old + h},lv:50,pct:20}];cur().pauses=[]`);
  near(run("stats(cur())").avgRaw, 1483480);                                 // 10% of the old Lv 50's 14,834,800 in an hour
  run(`cur().entries=[{t:${now},lv:50,pct:10},{t:${now + h},lv:50,pct:20}]`);
  near(run("stats(cur())").avgRaw, 173190);                                  // the same 10% of the new 1,731,900
});

t("tracker: EXP rate across a level-up, with paused time left out", () => {
  const h = 36e5, t0 = Date.UTC(2026, 11, 1);                          // after the 12 November 2026 EXP table
  run(`cur().entries=[{t:${t0},lv:10,pct:50},{t:${t0 + h},lv:11,pct:25}];cur().pauses=[]`);
  const exp = run("EXP_TABLE[10]") * 0.5 + run("EXP_TABLE[11]") * 0.25;
  let s = run("stats(cur())");
  near(s.avgRaw, exp);
  near(s.nextH, run("EXP_TABLE[11]") * 0.75 / exp);
  run(`cur().pauses=[{from:${t0 + h / 4},to:${t0 + h / 2}}]`);        // 15 min away: same EXP over 45 min
  s = run("stats(cur())");
  near(s.avgRaw, exp / 0.75);
  assert.equal(s.spanMin, 45);
});

t("tracker: entries on a picked date, and pasted times running past midnight", () => {
  assert.equal(run(`entryTime(21,30,"2026-10-04")`), new Date(2026, 9, 4, 21, 30).getTime());
  assert.deepEqual([...run(`pasteTimes([[23,50],[0,10],[0,40]],"2026-10-04")`)],
    [new Date(2026, 9, 4, 23, 50), new Date(2026, 9, 5, 0, 10), new Date(2026, 9, 5, 0, 40)].map(d => d.getTime()));
  const a = new Date(2026, 9, 4, 23, 50).getTime(), b = new Date(2026, 9, 5, 0, 10).getTime();
  assert.equal(run(`multiDay([{t:${a - 6e5}},{t:${a}}])`), false);
  assert.equal(run(`multiDay([{t:${a}},{t:${b}}])`), true);
});

t("tracker: pasted lines, with or without a time", () => {
  const p = line => { const r = run(`pasteLine(${JSON.stringify(line)})`); return r && [...r] };
  assert.deepEqual(p("15:05 17.9% 63%"), [15, 5, 17.9, 63]);
  assert.deepEqual(p("1505 17.9%"), [15, 5, 17.9, null]);
  assert.deepEqual(p("[09:40] 2.5% / 80%"), [9, 40, 2.5, 80]);
  // no time: the current time is filled in later
  assert.deepEqual(p("17.9% 63%"), [null, null, 17.9, 63]);
  assert.deepEqual(p("17.9"), [null, null, 17.9, null]);
  assert.deepEqual(p("100% 50%"), [null, null, 100, 50]);
  assert.deepEqual(p("45.123% 12%"), [null, null, 45.123, 12]);
  // the % signs can be left out
  assert.deepEqual(p("15:05 17.9 63"), [15, 5, 17.9, 63]);
  assert.deepEqual(p("20.4 65"), [null, null, 20.4, 65]);
  assert.equal(p("25:00 17%"), null);
  assert.equal(p("15:05"), null);
  assert.equal(p(""), null);
});

t("tracker: job EXP % wraps at a job level-up", () => {
  const t0 = 1e12;
  run(`cur().entries=[{t:${t0},lv:10,pct:1,jpct:80},{t:${t0 + 18e5},lv:10,pct:2,jpct:95},{t:${t0 + 36e5},lv:10,pct:3,jpct:10}];cur().pauses=[]`);
  const j = run("jobRate(cur())");
  near(j.rate, 15 + 15);                                              // 80 → 95 → (100) → 10 in one hour
  assert.equal(j.last, 10);
});

t("tracker: a small job EXP % drop is a loss, not a level-up", () => {
  const t0 = 1e12;
  // 65 → 69.4 → 78.2 (mistyped) → 71.7: the typo cancels out, the session gained 6.7%, not 6.7% + a whole level
  run(`cur().entries=[{t:${t0},lv:67,pct:0.5,jpct:65},{t:${t0 + 36e5},lv:67,pct:5,jpct:69.4},{t:${t0 + 72e5},lv:67,pct:6.8,jpct:78.2},{t:${t0 + 108e5},lv:67,pct:7.3,jpct:71.7}];cur().pauses=[]`);
  const j = run("jobRate(cur())");
  near(j.rate, 6.7 / 3);
  assert.equal(j.last, 71.7);
});

t("tracker: a job level-up counts the job EXP it took when job levels are known", () => {
  const t0 = 1e12, tb = run("JOB_EXP.second");
  // Sage Job Lv 66 at 90% → Job Lv 67 at 10% in one hour: 10% of Job Lv 66 + 10% of Job Lv 67, in % of Job Lv 67
  run(`state.job='Sage';state.chars={};C().jobLv=67;cur().job='Sage';cur().entries=[{t:${t0},lv:66,pct:1,jpct:90,jlv:66},{t:${t0 + 36e5},lv:66,pct:2,jpct:10,jlv:67}];cur().pauses=[]`);
  near(run("jobRate(cur())").rate, (0.1 * tb[65] + 0.1 * tb[66]) / tb[66] * 100);
});

t("tracker: entry job levels run across sessions of the same job", () => {
  const t0 = 1e12, h = 36e5;
  // an older session (a) and the current one (b); Job % drops 95 → 5 in b, a job level-up
  run(`C().jobLv=10;state.sessions=[{id:'a',name:'a',mobIds:[],entries:[{t:${t0},lv:5,pct:1,jpct:80},{t:${t0 + h},lv:5,pct:2,jpct:90}]},
    {id:'b',name:'b',mobIds:[],entries:[{t:${t0 + 2 * h},lv:5,pct:3,jpct:95},{t:${t0 + 3 * h},lv:5,pct:4,jpct:5}]}];state.current='b'`);
  const lv = id => run(`(()=>{const s=state.sessions.find(x=>x.id==='${id}'),m=entryJobLvs(s);return s.entries.map(e=>m.get(e))})()`);
  assert.deepEqual([...lv("b")], [9, 10]);                            // only the newest entry is your current job level
  assert.deepEqual([...lv("a")], [9, 9]);                             // opening the older session doesn't make it Job Lv 10
  // a job level saved on an entry wins over working it out
  run(`state.sessions[0].entries[0].jlv=8`);
  assert.deepEqual([...lv("a")], [8, 8]);
});

t("job EXP: the last job level is the max and needs no EXP", () => {
  run(`state.job="Novice";state.chars={};state.goalJobLv=null`);
  const t = run("JOB_EXP.novice");
  assert.equal(run("jobMax()"), 10);                                  // Novice Job Lv 10 is the max (official guide)
  assert.equal(run("C().jobLv=9;jobNeed()"), t[8]);
  assert.equal(run("C().jobLv=10;jobNeed()"), null);
  assert.equal(run("jobMax('first')"), 50);
  assert.equal(run("jobMax('second')"), 70);
  // job goal from Job Lv 1 at 0% to the max: every entry but the max level's own
  const t0 = 1e12;
  run(`C().jobLv=1;cur().entries=[{t:${t0},lv:10,pct:0,jpct:0},{t:${t0 + 36e5},lv:10,pct:1,jpct:10}];cur().pauses=[]`);
  const g = run("renderJobGoal(cur())"), rate = 10 / 100 * t[0];   // 10% of Job Lv 1 per hour
  assert.equal(g.hi, 10);
  near(g.pts[g.pts.length - 1].h * rate, t.slice(0, 9).reduce((x, y) => x + y, 0) - 0.1 * t[0]); // already 10% into Job Lv 1
  assert.equal(run("C().jobLv=10;renderJobGoal(cur())"), undefined); // at the max: a note, no goal
  // the job goal input and section give way to the note, and come back below the max
  run(`globalThis.getEl=document.getElementById;globalThis.jgEls={goalJobLvL:{},goalJobSec:{},goalJobMax:{}};document.getElementById=id=>jgEls[id]||getEl(id)`);
  run("C().jobLv=10;renderJobGoal(cur())");
  assert.deepEqual([...run(`[jgEls.goalJobLvL.hidden,jgEls.goalJobSec.hidden,jgEls.goalJobMax.hidden,jgEls.goalJobMax.textContent]`)], [true, true, false, "Job Lv 10 is the max for Novice."]);
  run("C().jobLv=1;renderJobGoal(cur())");
  assert.deepEqual([...run(`[jgEls.goalJobLvL.hidden,jgEls.goalJobSec.hidden,jgEls.goalJobMax.hidden]`)], [false, false, true]);
  run(`document.getElementById=getEl`);
});

t("walking time: the current session first, then another of the same job, then 2s", () => {
  setup("Knight", { atkTxt: "100+300", hitTxt: "400", wAtk: 0, weapon: "Two-handed spear", wElem: "Neutral", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const t0 = 1e12, sess = (id, pct) => `{id:'${id}',name:'${id}',job:'Knight',mobIds:[1002],entries:[{t:${t0},lv:30,pct:10},{t:${t0 + 36e5},lv:30,pct:${pct}}]}`;
  run(`state.sessions=[${sess("a", 20)},${sess("b", 15)},{id:'c',name:'c',mobIds:[],entries:[]}];state.current='b'`);
  const walk = id => run(`sessionPace(state.sessions.find(s=>s.id==='${id}')).walk`);
  assert.ok(walk("a") > 1 && walk("b") > walk("a"));                 // slower EXP, so more walking per kill
  near(run("walkSec()"), walk("b"));
  run("state.current='c'");
  near(run("walkSec()"), walk("a"));                                 // the current session has no pace yet
  run("state.sessions.forEach(s=>s.job='Mage')");
  assert.equal(run("walkSec()"), 2);                                  // no session of this job
});

t("session map: auto is the best open map, a picked one wins while its monsters spawn there", () => {
  run(`cur().mobIds=[];cur().name='New session';toggleSessMob(1002)`);
  const om = run(`JSON.stringify(openMaps(MOBS.find(m=>m.id===1002)))`), maps = JSON.parse(om).map(x => x[0]);
  assert.ok(maps.length >= 2);
  assert.equal(run(`sessMap(cur())`), maps[0]);                      // nothing picked: the old best-map rule
  assert.equal(run(`cur().name`), run(`mapLabel(${JSON.stringify(maps[0])})`));   // named after the map: its name (its code)
  // a session named by its map code before still counts as auto-named: adding a monster renames it the new way
  const other = run(`MAPMOBS[sessMap(cur())].find(x=>x.m.id!==1002).m.id`);
  run(`cur().name=mapCode(sessMap(cur()));toggleSessMob(${other})`);
  assert.equal(run(`cur().name`), run(`mapLabel(sessMap(cur()))`));
  run(`toggleSessMob(${other})`);
  run(`cur().map=${JSON.stringify(maps[1])}`);
  assert.equal(run(`sessMap(cur())`), maps[1]);
  assert.equal(run(`sessMix(cur()).mp`), maps[1]);                   // spawn weights come from the picked map
  assert.equal(run(`mobMap(MOBS.find(m=>m.id===1002))`), maps[1]);   // the Map planner follows it
  run(`cur().map='no_such_map'`);
  assert.equal(run(`sessMap(cur())`), maps[0]);                      // a map none of them spawn on falls back to auto
  run(`cur().map=${JSON.stringify(maps[1])};toggleSessMob(1002)`);
  assert.equal(run(`cur().map`), maps[1]);                           // taking out the last monster keeps the map, to pick from it again
  assert.equal(run(`sessMap(cur())`), maps[1]);
  const off = run(`MOBS.find(m=>!m.boss&&openMaps(m).length&&!(SPAWN[m.id]||[]).some(x=>x[0]===${JSON.stringify(maps[1])})).id`);
  run(`toggleSessMob(${off})`);
  assert.equal(run(`cur().map`), undefined);                         // a monster that doesn't spawn there drops the pick
});

t("Map planner's Farm here: the map's hunted monsters, and a picked map holds even when marked closed", () => {
  const mp = run(`JSON.stringify(openMaps(MOBS.find(m=>m.id===1002))[1][0])`);
  const ids = JSON.parse(run(`JSON.stringify(mapHuntIds(${mp}))`));
  assert.ok(ids.includes(1002) && ids.length > 1);
  assert.ok(!run(`mapHuntIds(${mp}).some(id=>MOBS.find(m=>m.id===id).boss)`));
  run(`cur().mobIds=mapHuntIds(${mp});cur().map=${mp}`);
  assert.equal(run(`sessMap(cur())`), JSON.parse(mp));
  run(`state.closed=[...(state.closed||[]),${mp}]`);
  assert.equal(run(`sessMap(cur())`), JSON.parse(mp));              // closed: no longer in the auto list, but your pick stays
  assert.notEqual(run(`sessMapAuto(cur())`), JSON.parse(mp));
  run(`state.closed=state.closed.filter(c=>c!==${mp})`);
});

t("zeny per kill: the loot value scaled by the drop rate bonus", () => {
  assert.equal(run(`zenyKill({loot:200})`), 200);
  assert.equal(run(`state.dropBonus=50;zenyKill({loot:200})`), 300);
  assert.equal(run(`zenyKill({})`), 0);
});

t("a restored save is cleaned up before anything uses it", () => {
  // what a broken or hand-made backup or share link could hold
  const bad = "x\"'><img src=x onerror=1>";
  const app = load({ job: "Sage", tab: bad, refTier: bad, current: "s1", prices: { "904": 3000, [bad]: 5000, "938": bad }, npcPrices: { "904": 10, [bad]: 1 },
    sessions: [{ id: "s1", name: "S", mobIds: [1002], entries: [{ t: 1e12, lv: 40, pct: 10 }, { t: 1e12 + 36e5, lv: 40, pct: 30 }],
      pauses: [{ from: bad, to: 1e12 + 1e6 }, { from: 1e12 + 1e5, to: bad }, { from: 1e12 + 2e5, to: 1e12 + 3e5 }, { from: 1e12 + 4e5 }] }],
    chars: { Sage: { skills: { "spell-fist": bad, "fire-bolt": "7", hindsight: 3.6, "cold-bolt": -2 }, build: { check: { atk: bad, hit: "250", sp: "" } } }, Knight: "junk" } });
  assert.deepEqual(app("JSON.stringify(cur().pauses)"), JSON.stringify([{ from: 1e12 + 2e5, to: 1e12 + 3e5 }, { from: 1e12 + 4e5 }]));
  assert.deepEqual(app("JSON.stringify(state.chars.Sage.skills)"), JSON.stringify({ "fire-bolt": 7, hindsight: 4, "basic-skill": 9, "energy-coat": 1, "create-elemental-converter": 1 }));   // the Novice days and the job change give these three
  assert.deepEqual(app("JSON.stringify(state.chars.Sage.build.check)"), JSON.stringify({ hit: 250 }));
  assert.equal(app("'Knight' in state.chars"), false);
  assert.deepEqual(app("JSON.stringify(state.prices)"), JSON.stringify({ "904": 3000 }));   // item ids only, numbers only
  assert.deepEqual(app("JSON.stringify(state.npcPrices)"), "{}");   // NPC prices can't be typed any more: a saved one is dropped
  assert.equal(app("state.tab"), "home");                              // not one of the tabs: back to Home
  assert.ok(app("stats(cur())").avgRaw > 0);                            // the tracker maths still runs
});

t("Vitata: you cast Heal Lv1, so healing takes time away from attacking", () => {
  setup("Sage", { matkTxt: "300+200", aspd: 170, defTxt: "10+10", maxSp: 800, maxHp: 4000, hitScale: 1, mobInterval: 1.5, st: {}, intTxt: "",
    sage: { hsOn: false, hsAuto: false }, ec: { on: false }, cards: { vitata: false, healSp: 13, healHp: 357, spBonus: 25 } });
  const off = run(`fightSec(${MOB})`);
  assert.equal(run(`healShare(${MOB})`), 0);                         // no Vitata: no healing
  run("CRD().vitata=true");
  const d = run(`defense(${MOB})`), heals = d.hp / 357, f = heals * Math.max(0.3, 1 / run("atkPerSec()"));
  near(run(`healsPerSec(${MOB})`), heals);
  near(run(`healShare(${MOB})`), f);
  assert.ok(f > 0 && f < 1);
  near(run(`fightSec(${MOB})`), off / (1 - f));                       // the fight takes longer by the time spent healing
  near(d.healSP, heals * 13 * 1.25);                                  // Heal's SP carries Vitata's +25%
  run("CRD().healHp=0.01");                                             // a heal too small to keep up
  assert.equal(run(`fightSec(${MOB})`), Infinity);
});

t("skill buffs: element and crit damage bonuses don't become damage on every hit", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  // hit with the buff off and on; the skill is learned at max and the buff ticked, as on the Skills card
  const hit = (job, slug, fields) => [false, true].map(on => run(`(()=>{state.job=${JSON.stringify(job)};state.chars={};const c=C();Object.assign(c,${JSON.stringify(fields)});
    c.skills={${JSON.stringify(slug)}:skOf(state.job)[${JSON.stringify(slug)}].max};c.buffs={${JSON.stringify(slug)}:${on}};
    setMx({fx:skillEffects(c)});applyBuild();applyConsumables();return {d:dmgPerHit(${MOB}),k:bonusMul(${MOB},c.a.type==="magic"),crit:MX.fx.buffStat.filter(b=>b[0]==="crit_damage_percent").reduce((x,b)=>x+b[3],0)}})()`));
  const phys = el => ({ atkTxt: "100+300", wAtk: 0, wElem: el, st: {}, a: AUTO });
  // Lady Luck: "CRIT +10, Critical Damage +20%" only adds crit damage
  let [off, on] = hit("Dancer", "lady-luck", phys("Neutral"));
  assert.equal(on.d, off.d);
  assert.equal(on.crit, 20);
  // Volcano: "Fire Damage +20%" counts for a Fire weapon, not a Water one (its ATK +30 counts for both)
  const vol = hit("Sage", "volcano", phys("Water")), volFire = hit("Sage", "volcano", phys("Fire"));
  near(vol[1].k, vol[0].k, "Water weapon bonus");                       // its ATK +30 still raises the hit
  near(volFire[1].k / volFire[0].k, 1.2, "Fire weapon bonus");
  // Endow Blaze: "Fire Magical Damage +5%" leaves physical hits alone and adds 5% to Fire spells
  [off, on] = hit("Sage", "endow-blaze", phys("Fire"));
  assert.equal(on.d, off.d);
  const bolt = { name: "x", type: "magic", pct: 100, hits: 1, el: "Fire", cast: 0, delay: 0, sp: 0, targets: 1 };
  [off, on] = hit("Sage", "endow-blaze", { matkTxt: "300+200", st: {}, intTxt: "", a: bolt });
  near(on.k / off.k, 1.05, "Fire spell bonus");
  assert.ok(on.d > off.d);
});

t("monster table filters", () => {
  const m = (e, v, txt) => run(`matchF(${JSON.stringify(e)},${JSON.stringify(v)},${JSON.stringify(txt ?? null)})`);
  assert.ok(m("<350", 300) && !m("<350", 350));
  assert.ok(m("100-200", 150) && !m("100-200", 201));
  assert.ok(m("fire", null, "Fire 2") && !m("fire", null, "Water 1"));
  assert.ok(m("-", null) && !m("-", 5));
  assert.ok(m("<10 or >100", 150) && !m("<10 or >100", 50));
});

t("info tables: filters, header sort, blanks last, saved sort on a missing column falls back", () => {
  const rows = `[{name:"a",price:500,per:3},{name:"b",price:null,per:10},{name:"c",price:2000,per:null}]`;
  const ids = () => run(`tableRows("recTable",${rows}).map(r=>r.name).join()`);
  run(`state.tfilt={};state.tsort={recTable:["price",-1]}`);
  assert.equal(ids(), "c,a,b");                                         // no price sorts last either way
  run(`state.tsort={recTable:["price",1]}`);
  assert.equal(ids(), "a,c,b");
  run(`state.tfilt={recTable:{per:"<5 or -"}}`);
  assert.equal(ids(), "a,c");
  run(`state.tfilt={};state.tsort={recTable:["constructor",1]}`);       // not a column: the table's own default
  assert.equal(run(`tblSort("recTable").join()`), "per,1");
  run(`state.tsort={}`);
});

t("market: prices typed as 450k or 1.5m, categories, and the change from the price before", () => {
  assert.equal(run(`JSON.stringify(["1,500,000","1.5m","450kz",".5k","12 k",""].map(parseZ))`), "[1500000,1500000,450000,500,12000,null]");
  assert.ok(run(`Number.isNaN(parseZ("abc"))&&Number.isNaN(parseZ("1.2.3m"))`));
  assert.equal(run(`zShort(1500000)+" "+zShort(450000)+" "+zShort(900)`), "1.5m 450k 900");
  assert.equal(run(`[4001,909,501].map(mktCat).join()`), "card,etc,cons");      // Poring Card, Jellopy, Red Potion
  assert.equal(run(`mktCat(EQUIP.find(e=>e.type==="katar").id)+","+mktCat(EQUIP.find(e=>e.slot.includes("armor")).id)`), "weapon,armor");
  run(`state.prices={"4001":400000};state.priceSeen={};stampPrices(1e9)`);
  assert.equal(run(`JSON.stringify(state.priceSeen["4001"])`), "[1000000000,null,400000]"); // a new price has nothing before it
  run(`state.prices["4001"]=500000;stampPrices(1e9+120000)`);
  assert.equal(run(`JSON.stringify(state.priceSeen["4001"])`), "[1000120000,400000,500000]");
  near(run(`priceMove("4001")`), 25);
  run(`state.prices["4001"]=550000;stampPrices(1e9+130000)`);                     // within a minute: the same edit, so it still compares with 400k
  assert.equal(run(`state.priceSeen["4001"][1]`), 400000);
  run(`delete state.prices["4001"];stampPrices(1e9+200000)`);
  assert.equal(run(`Object.keys(state.priceSeen).length`), 0);
  run(`state.prices={};state.priceSeen={}`);
});

t("market: refined and optioned copies, Refine ≥ and random option filters pick the cheapest copy that fits", () => {
  run(`state.prices={"28028":200000};state.priceSeen={};state.priceVars={"28028":[{r:7,o:[{k:"atk",v:20}],p:3000000,t:null},{r:9,o:[],p:5000000,t:null}]};state.mkt={cat:"",sort:"recent",q:"",max:null,refine:null,opts:[]}`);
  assert.equal(run(`mktPrice("28028")`), 200000);                                   // no filters: the plain price
  run(`state.mkt.refine=7`);
  assert.equal(run(`mktPrice("28028")`), 3000000);
  run(`state.mkt.opts=[{k:"atk",v:25}]`);
  assert.equal(run(`mktPrice("28028")`), null);                                      // ATK 20 is under 25
  run(`state.mkt.opts=[{k:"atk",v:null}]`);
  assert.equal(run(`mktPrice("28028")`), 3000000);                                   // any value
  run(`state.mkt.refine=8;state.mkt.opts=[]`);
  assert.equal(run(`mktPrice("28028")+" "+varTxt(mktBest("28028"))`), "5000000 +9");
  run(`state.prices={};state.priceVars={};stampPrices()`);
  run(`state.mkt={cat:"",sort:"recent",q:"",max:null,refine:null,opts:[]}`);
});

t("market: each server keeps its own prices; prices from before the servers are Skadi's", () => {
  const r = load({ prices: { "909": 30 }, serverPrices: { odin: { prices: { "909": 50, "x": 1 }, npcPrices: { "909": 3 } }, mars: { prices: { "1": 1 } } } });
  assert.equal(r(`state.mktServer+" "+state.prices["909"]+" "+Object.keys(state.serverPrices).join()`), "skadi 30 odin");
  assert.equal(r(`JSON.stringify(state.serverPrices.odin.prices)+JSON.stringify(state.serverPrices.odin.npcPrices)`), '{"909":50}{}');
  r(`switchServer("odin")`);
  assert.equal(r(`state.mktServer+" "+state.prices["909"]+" "+state.serverPrices.skadi.prices["909"]+" "+("odin" in state.serverPrices)`), "odin 50 30 false");
  r(`switchServer("loki")`);
  assert.equal(r(`Object.keys(state.prices).length+" "+Object.keys(state.serverPrices).sort().join()`), "0 odin,skadi");
  r(`switchServer("skadi")`);
  assert.equal(r(`state.prices["909"]`), 30);
});

t("market: slots: cards that fit the gear, the memorial enchant, the Taming Ring's egg, and the Card / enchant / egg filter", () => {
  const katar = run(`EQUIP.find(e=>e.type==="katar"&&e.slots===2).id`);
  assert.ok(run(`cardsFor(MKT_GEAR[${katar}]).every(c=>c.slot.includes("weapon"))&&cardsFor(MKT_GEAR[${katar}]).length>20`));
  assert.ok(run(`cardsFor(MKT_GEAR[28540]).every(c=>c.slot.some(s=>s.startsWith("accessory")))`));   // Expedition Ring: accessory cards
  assert.ok(run(`enchantsFor(MKT_GEAR[15221]).includes("STR +1")&&!enchantsFor(MKT_GEAR[15221]).includes("essence")`)); // Expedition's Armor
  assert.ok(run(`enchantsFor(MKT_GEAR[15223]).includes("MaxHP +400")`));                              // Expeditionary Force Chain Mail
  assert.equal(run(`enchantsFor(MKT_GEAR[28540]).length+enchantsFor(MKT_GEAR[${katar}]).length`), 0); // rings and weapons have none
  assert.ok(run(`copyable("24966")&&!copyable("909")&&!copyable("4001")`));
  assert.equal(run(`newCopy("${katar}").c.length`), 2);
  const hydra = run(`CARDS.find(c=>c.name==="Hydra Card").id`);
  run(`state.prices={"${katar}":200000,"24966":300000};state.priceVars={"${katar}":[{r:7,o:[],c:[${hydra},${hydra}],p:9000000,t:null}],"24966":[{r:0,o:[],egg:313582,p:500000,t:null}]};state.mkt={cat:"",sort:"recent",q:"",max:null,refine:null,opts:[],slot:""}`);
  assert.equal(run(`varTxt(state.priceVars["${katar}"][0])`), "+7 · Hydra Card ×2");
  assert.equal(run(`varTxt(state.priceVars["24966"][0])`), "Poring Egg Lv.1");
  run(`state.mkt.slot="hydra"`);
  assert.equal(run(`mktPrice("${katar}")+" "+mktPrice("24966")`), "9000000 null");
  run(`state.mkt.slot="poring egg, lv.1"`);
  assert.equal(run(`mktPrice("24966")`), 500000);
  // what a copy saves: card ids or null per slot (4 at most), the enchant line, the egg id; nothing else
  const r = load({ prices: { "15221": 1, "24966": 1 }, priceVars: { "15221": [{ r: 9, o: [], c: [4001, "x", -2, 4002, 4003], e: "STR +1", egg: "evil", p: 5 }], "24966": [{ r: 0, o: [], c: [null], e: "", egg: 313582, p: 5 }] } });
  assert.equal(r(`JSON.stringify(state.priceVars)`), '{"15221":[{"r":9,"o":[],"p":5,"t":null,"c":[4001,null,null,4002],"e":"STR +1"}],"24966":[{"r":0,"o":[],"p":5,"t":null,"egg":313582}]}');
  run(`state.prices={};state.priceVars={};state.mkt.slot=""`);
});

t("cloud sync: which way it goes after a Discord login", () => {
  const acc = data => JSON.stringify({ allAccounts: 1, active: "a0", accounts: [{ id: "a0", name: "A", data }] });
  const empty = acc({ sessions: [], chars: {} }), mine = acc({ job: "Sage", chars: { Sage: {} }, sessions: [] }), other = acc({ job: "Hunter", chars: { Hunter: {} }, sessions: [] });
  const plan = (local, cloud, cloudAt, base) => run(`syncPlan(${JSON.stringify({ local, cloud, cloudAt, base })})`);
  const h = t => run(`textHash(${JSON.stringify(t)})`);
  assert.ok(!run(`hasChar(${JSON.stringify(empty)})`) && run(`hasChar(${JSON.stringify(mine)})`));
  assert.equal(plan(mine, null, null, null), "up");                       // no cloud copy yet
  assert.equal(plan(empty, null, null, null), "none");                    // nothing to send
  assert.equal(plan(empty, mine, 5, null), "down");                       // no character here: take the cloud's
  assert.equal(plan(mine, mine, 5, null), "same");
  assert.equal(plan(mine, other, 5, null), "ask");                        // never synced and different
  assert.equal(plan(mine, other, 5, { at: 5, h: "x" }), "up");            // cloud unchanged since the last sync: this browser's wins
  assert.equal(plan(mine, other, 9, { at: 5, h: h(mine) }), "down");      // only the cloud changed
  assert.equal(plan(mine, other, 9, { at: 5, h: "x" }), "ask");           // both changed
  assert.match(run(`syncSummary(${JSON.stringify(mine)})`), /^1 account · Sage/);
  // a different save revision alone isn't a difference
  const rev = r => acc({ rev: r, job: "Sage", chars: { Sage: {} }, sessions: [] });
  assert.equal(plan(rev(3), rev(8), 9, { at: 5, h: "x" }), "same");
  // what differs: the character's parts and each session's log
  const a = acc({ job: "Sage", chars: { Sage: { baseLv: 60, eq: [] } }, sessions: [{ id: "s1", name: "GH", entries: [{ t: 1, lv: 1, pct: 1 }] }] });
  const b = acc({ job: "Sage", chars: { Sage: { baseLv: 61, eq: [] } }, sessions: [{ id: "s1", name: "GH", entries: [{ t: 1, lv: 1, pct: 1 }, { t: 2, lv: 1, pct: 2 }] }] });
  const d = run(`syncDiff(${JSON.stringify(a)},${JSON.stringify(b)})`);
  assert.equal(JSON.stringify(d.map(r => r.what)), JSON.stringify(["Sage character", "Session “GH”"]));
  assert.equal(d[0].cloud, "differs: stats");
  assert.match(d[1].cloud, /^1 entry/); assert.match(d[1].local, /^2 entries/);
  assert.equal(run(`syncDiff(${JSON.stringify(rev(1))},${JSON.stringify(rev(2))})`).length, 0);
  // folded panels, the open tab and the tables' sorts, filters and columns stay with each browser: not compared, not hashed, not sent up
  const fold = (r, c) => acc({ rev: r, collapsed: c, tab: c.x ? "maps" : "track", sort: "epm", dir: c.x ? 1 : -1, tsort: { t: c.x ? ["a", 1] : ["b", -1] }, filters: c, hideCols: { t: c.x ? ["A"] : [] }, mkt: { q: c.x ? "x" : "" }, job: "Sage", chars: { Sage: {} }, sessions: [] });
  assert.equal(plan(fold(1, { x: true }), fold(2, {}), 9, { at: 5, h: "x" }), "same");
  assert.equal(run(`syncDiff(${JSON.stringify(fold(1, { x: true }))},${JSON.stringify(fold(1, {}))})`).length, 0);
  assert.equal(run(`syncHash(${JSON.stringify(fold(1, { x: true }))})`), run(`syncHash(${JSON.stringify(fold(4, { y: false }))})`));
  assert.equal(run(`JSON.stringify(Object.keys(JSON.parse(syncStrip(${JSON.stringify(fold(1, { x: true }))})).accounts[0].data).sort())`), '["chars","job","rev","sessions"]');
  // real settings still count
  assert.equal(run(`syncDiff(${JSON.stringify(acc({ bonus: 1 }))},${JSON.stringify(acc({ bonus: 2 }))})`)[0].cloud, "differ: bonus");
  // a sync noted before the folds were left out (the whole text's hash) still counts as this browser unchanged
  assert.equal(plan(mine, other, 9, { at: 5, h: h(mine) }), "down");
});

t("Restore and the cloud sync write an all-accounts backup the same way", () => {
  assert.equal(run(`writeAccounts({allAccounts:1,accounts:[]})`), "That backup has no accounts in it.");
  assert.equal(run(`writeAccounts({allAccounts:1,accounts:[{id:""}]})`), "That backup has no accounts in it.");
});

t("market: a saved copy keeps only a refine of 0-20, options with a key, and a price", () => {
  const r = load({ prices: { "28028": 1 }, priceVars: { "28028": [{ r: 99, o: [{ k: "atk", v: "x" }, { v: 3 }], p: -5, t: "y", evil: "<b>" }], "999": [{ r: 1, p: 1 }] }, mkt: { refine: 50, opts: "atk" } });
  assert.equal(r(`JSON.stringify(state.priceVars)`), '{"28028":[{"r":20,"o":[{"k":"atk","v":null}],"p":0,"t":null}]}');
  assert.equal(r(`state.mkt.refine+","+state.mkt.opts.length`), "null,0");
});

t("market: the list shows what players posted and your favourites, never your own unposted prices or a sell button", () => {
  const r = load({ prices: { "909": 50 }, mktFav: ["4001", "4001", "x", 7] });
  assert.equal(r(`JSON.stringify(state.mktFav)+" "+state.mkt.favOnly`), '["4001"] false');   // repeats and junk dropped
  r(`const getEl=document.getElementById,list={innerHTML:""};document.getElementById=id=>id==="mktList"?list:getEl(id);renderMarket()`);
  const html = () => r(`$("mktList").innerHTML`);
  assert.match(html(), /data-fav="4001" aria-pressed="true"/);                 // a favourite stays on the list while nobody sells it
  assert.match(html(), /nobody sells it now/);
  assert.doesNotMatch(html(), /data-fav="909"|data-sadd|\+ sell/);             // your own price is on My market, not here
  r(`state.mkt.favOnly=true;state.mktFav=[];renderMarket()`);
  assert.match(html(), /No favourites yet/);
});

t("Hunter tables: an older save's sort carries over to the shared table sort", () => {
  const r = load({ bestSort: "secT", bestDir: 1, huntSort: "cost", huntDir: -1 });
  assert.equal(r(`tblSort("bestTable").join()`), "secT,1");
  assert.equal(r(`tblSort("huntTable").join()`), "cost,-1");
  assert.equal(r(`"bestSort" in state||"huntDir" in state`), false);
  assert.equal(run(`tblSort("huntTable").join()`), "net,-1");          // a new save starts on net zeny / hr
});

t("map names: in-game codes, source codes and unique names all find the same map", () => {
  assert.equal(run(`mapCode("sp_d05")`), "in_sphinx5");
  assert.equal(run(`mapName("sp_d05")`), "Sphinx B5F");
  for (const s of ["in_sphinx5", "SP_D05", "sp_dun05", " Sphinx B5F "]) assert.equal(run(`mapKey(${JSON.stringify(s)})`), "sp_d05");
  assert.equal(run(`mapKey("mjo_dun03")`), "mjo_d03");
  assert.equal(run(`mapKey("Prontera Field")`), "prontera field");      // a name many maps share stays as typed
  assert.equal(run(`mapCode("nowhere")`), "nowhere");
  run(`state.regions={};state.closed=["in_sphinx5"]`);                  // a map closed by its in-game code
  assert.ok(run(`isClosed("sp_d05")`) && !run(`isClosed("sp_d04")`));
  run(`state.closed=[]`);
});

t("roadmap: regions open on their update's day, or after its month when the day isn't known, unless you say otherwise", () => {
  run(`var ROADMAP_TODAY="2026-10-19";state.regions={};state.closed=[]`);
  assert.equal(run(`regionOf("tow_d01").id`), "ct");
  assert.ok(run(`isClosed("tow_d01")&&isClosed("alde_dun04")&&isClosed("gl_chu")`));  // Clock Tower update: 29 October
  assert.ok(!run(`isClosed("pay_d00")||isClosed("um_fild01")||isClosed("cmd_fild01")`)); // not on the roadmap (Umbala, Comodo are out): open
  assert.ok(!run(`isClosed("sp_d05")||isClosed("maz_d01")||isClosed("mjo_d03")`)); // opened before Clock Tower
  assert.ok(!run(`isClosed("an_d01")||isClosed("an_d02")`));                     // Ant Hell is open, only its memorial isn't
  assert.equal(run(`upStatus(ROADMAP.find(u=>u.name==="Clock Tower"))`), "");            // no countdown ("due 29 Oct 2026", "in 2 months")
  assert.equal(run(`upStatus(ROADMAP.find(u=>u.name==="Glast Heim"))`), "");
  const awk = `ROADMAP.find(u=>u.name==="Awakening System")`;                       // only "second half of 2027"
  assert.equal(run(`upWhen(${awk})`), "2nd half 2027");
  assert.equal(run(`upStatus(${awk})`), "date not announced");
  assert.ok(run(`ROADMAP_TODAY="2027-12-31";var o=upOut(${awk});ROADMAP_TODAY="2028-01-01";o===false&&upOut(${awk})`));
  run(`ROADMAP_TODAY="2026-10-19"`);
  assert.equal(run(`capTxt(capNow())`), "Base 70 / Job 70");                       // the 1 October update raised it, not Clock Tower
  assert.equal(run(`upStatus(ROADMAP.find(u=>u.name==="Level 70 & new dungeons"))`), "out");
  assert.equal(run(`ROADMAP.find(u=>u.name==="Clock Tower").cap`), undefined);
  assert.equal(run(`mapArrives("gl_chu")`), "Glast Heim update, Dec 2026");
  const alarm = `MOBS.find(m=>m.name==="Alarm")`;                                      // only in the Clock Tower
  assert.ok(run(`!openMaps(${alarm}).length`));
  assert.equal(run(`mobArrives(${alarm})`), "Clock Tower update, 29 Oct 2026");
  run(`ROADMAP_TODAY="2026-10-28"`);
  assert.ok(run(`isClosed("tow_d01")`));
  run(`ROADMAP_TODAY="2026-10-29"`);                                                 // its day has come: open
  assert.ok(!run(`isClosed("tow_d01")`));
  run(`ROADMAP_TODAY="2026-11-01"`);
  assert.ok(!run(`isClosed("tow_d01")`) && run(`isClosed("gl_chu")`));
  assert.ok(run(`isClosed("iz_d03")&&isClosed("iz_d04")`) && !run(`isClosed("iz_d02")`)); // Byalan 4F & 5F: 12 November
  assert.equal(run(`regionOf("iz_dun04").id`), "by");
  assert.equal(run(`mapArrives("iz_d04")`), "Level 80 & Ant Hell update, 12 Nov 2026");
  assert.ok(run(`isClosed("bea_d01")`) && !run(`isClosed("bea_d02")`));            // Western Cave Karu: 12 November too
  run(`ROADMAP_TODAY="2026-11-12"`);
  assert.ok(!run(`isClosed("iz_d03")||isClosed("iz_d04")||isClosed("bea_d01")`));
  assert.equal(run(`capTxt(capNow())`), "Base 80 / Job 70");                       // the 12 November update raises it
  run(`ROADMAP_TODAY="2026-11-01"`);
  assert.equal(run(`capTxt(capNow())`), "Base 70 / Job 70");
  assert.equal(run(`mapArrives("tow_d01")`), "");
  run(`ROADMAP_TODAY="2026-10-19"`);
  run(`toggleRegion("ct")`);                                                          // your call: open before the roadmap says so
  assert.ok(!run(`isClosed("tow_d01")`) && run(`state.regions.ct`) === false && run(`mapArrives("tow_d01")`) === "");
  run(`toggleRegion("ct")`);                                                          // back to the roadmap
  assert.ok(run(`isClosed("tow_d01")`) && !run(`"ct" in state.regions`));
  run(`ROADMAP_TODAY="2026-11-01";toggleRegion("ct")`);                              // closed after it's out
  assert.ok(run(`isClosed("tow_d01")&&state.regions.ct===true`));
  run(`state.regions={};ROADMAP_TODAY=undefined`);
});

t("monsters with no EXP in the data are listed but left out of EXP averages", () => {
  const gi = run(`MOBS.find(m=>m.name==="Giearth")`);
  assert.ok(gi.expUnknown && gi.exp === 0);
  assert.equal(run(`fmtExp(MOBS.find(m=>m.name==="Giearth"))`), "?");
  assert.ok(run(`MAPMOBS.mjo_d03.some(x=>x.m.name==="Giearth"&&x.n===5)`));
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const r = run(`mapStats0("mjo_d03",2)`);
  assert.equal([...r.unkNames].sort().join(), "Cramp,Giearth");
  // only the monsters with known EXP make up EXP / kill
  const known = run(`MAPMOBS.mjo_d03.filter(x=>!x.m.boss&&!x.m.expUnknown).map(x=>x.m.name)`);
  assert.ok(known.includes("Mist") && !known.includes("Giearth"));
  assert.ok(r.epk > 0 && isFinite(r.epm));
});

t("base EXP matches in-game kills: Mist, Skel Worker (Lv 70 Sage, +15%); Clock Tower B2F on ragnadex.com", () => {
  run(`state.bonus=15`);
  assert.equal(run(`killExp(MOBS.find(m=>m.name==="Mist"))`), 94937);
  assert.equal(run(`killExp(MOBS.find(m=>m.name==="Skel Worker"))`), 69887);
  // Clock Tower B2F: ragnadex.com's HP and EXP (checked for Zero), chosen over the in-game kills of 2026-11-12
  assert.equal(run(`["Brilight","High Orc","Orc Archer"].map(n=>(m=>[m.hp,m.exp,m.job].join("/"))(MOBS.find(m=>m.name===n))).join()`), "88720/53232/10646,103962/62377/12475,94836/56901/11380");
  // their HP: base EXP is 60% of it
  assert.equal(run(`["Brilight","High Orc","Orc Archer"].map(n=>(m=>Math.floor(m.hp*0.6)===m.exp)(MOBS.find(m=>m.name===n))).join()`), "true,true,true");
  // Penomena's HP (ragnadex.com, checked for Zero): its base EXP is 60% of it too
  assert.equal(run(`(m=>m.hp+" "+(Math.floor(m.hp*0.6)===m.exp))(MOBS.find(m=>m.name==="Penomena"))`), "99350 true");
  // no * on the Clock Tower's EXP any more: ragnadex.com marks it checked for Zero
  assert.equal(run(`fmtExp(MOBS.find(m=>m.name==="Penomena"))`), "59,610");
  assert.equal(run(`MOBS.filter(m=>m.expUnsure).length`), 0);
  assert.equal(run(`["Brilight","High Orc","Orc Archer","Mist"].map(n=>fmtExp(MOBS.find(m=>m.name===n))).join(" ")`), "53,232 62,377 56,901 82,554");
  assert.equal(run(`EXP_UNSURE.size`), run(`[...EXP_UNSURE].filter(id=>MOBS.some(m=>m.id===id&&!m.expUnknown)).length`));
  // Mist's job EXP isn't known yet
  assert.ok(run(`(m=>!m.expUnknown&&m.jobUnknown)(MOBS.find(m=>m.name==="Mist"))`));
});

t("mini bosses are tagged apart from Boss class: Vocal is a mini boss, Owl Duke only Boss class", () => {
  const mob = name => `MOBS.find(m=>m.name===${JSON.stringify(name)})`;
  assert.equal(run(`JSON.stringify([${mob("Vocal")}.mini,${mob("Vocal")}.boss,${mob("Eclipse")}.mini,${mob("Eclipse")}.boss,${mob("Owl Duke")}.mini,${mob("Owl Duke")}.boss,${mob("Poring")}.mini])`),
    JSON.stringify([true, false, true, true, false, true, false]));
  // every listed mini boss is a monster we have, spawning at most twice on a map
  assert.equal(run(`[...MINIBOSS].filter(id=>!MOBS.some(m=>m.id===id)).length`), 0);
  assert.ok(run(`MOBS.filter(m=>m.mini).every(m=>(SPAWN[m.id]||[]).every(([,n])=>n<=5))`));
  assert.ok(run(`BOSS_PILL(${mob("Vocal")})`).includes(">mini boss<") && run(`BOSS_PILL(${mob("Vocal")})`).includes("not Boss class"));
  assert.ok(run(`BOSS_PILL(${mob("Owl Duke")})`).includes(">boss<"));
  assert.equal(run(`BOSS_PILL(${mob("Poring")})`), "");
  // the name filter text carries the tag, so "mini" finds them
  assert.ok(run(`matchF("mini",null,colText(${mob("Vocal")},"name"))`) && !run(`matchF("mini",null,colText(${mob("Poring")},"name"))`));
});

t("Amon Ra is in the monster tables as an MVP, Boss class, on Pyramid B2F", () => {
  const ra = `MOBS.find(m=>m.id===1511)`;
  assert.equal(run(`JSON.stringify([${ra}.name,${ra}.lv,${ra}.mvp,${ra}.boss,${ra}.mini,${ra}.el,${ra}.size,${ra}.race,${ra}.expUnknown])`),
    JSON.stringify(["Amon Ra", 69, true, true, false, "Earth", "L", "Demi-Human", true]));
  assert.equal(run(`MOBS.filter(m=>m.mvp).length`), run(`MVP.size`));
  // every MVP is a Boss-class monster we have, one on its map, and none is a mini boss
  assert.ok(run(`MVP.size`) > 20);
  assert.ok(run(`MOBS.filter(m=>m.mvp).every(m=>m.boss&&!m.mini&&(SPAWN[m.id]||[]).every(([,n])=>n===1||n===null))`));
  assert.ok(run(`MOBS.filter(m=>m.mvp&&SPAWN[m.id]).length`) >= 15);
  // the client's table doesn't have Mistress, Eddga, Pharaoh or Drake on their maps, and no estimate stands in
  assert.equal(run(`[1059,1115,1157,1112].filter(i=>SPAWN[i]).length`), 0);
  // Maya and Phreeoni came with the 26 November MVP Raids: one each, in Ant Hell 2F's and the Sograt Desert's boss tables
  assert.equal(run(`JSON.stringify([SPAWN[1147],SPAWN[1159]])`), JSON.stringify([[["an_d02", 1, 1]], [["moc_fild17", 1, 1]]]));
  assert.equal(run(`MOBS.find(m=>m.name==="Baphomet").mvp`), true);
  assert.equal(run(`JSON.stringify(SPAWN[1511])`), JSON.stringify([["pry_d06", 1, 1]]));
  assert.ok(run(`BOSS_PILL(${ra})`).includes(">MVP<"));
  assert.ok(run(`matchF("mvp",null,colText(${ra},"name"))`));
  // the Boss dropdown: MVPs lists it, Bosses and No bosses leave it out
  assert.equal(run(`JSON.stringify(["mvp","boss","noboss",""].map(b=>mobFOk(${ra},{boss:b})))`), JSON.stringify([true, false, false, true]));
  assert.equal(run(`mobFOk(MOBS.find(m=>m.name==="Owl Duke"),{boss:"mvp"})`), false);
  // its drops count as MVP drops in Item info, and it's no longer an other source there (Safety Ring)
  assert.equal(run(`itemFromOk("2615","mvp")`), true);
  assert.doesNotMatch(run(`otherSourcesHtml("2615")`), /Amon Ra/);
});

t("Item info: every item, gear and cards too, and an item's droppers in its details popup", () => {
  // no drop panel or card prefix box under the list: a row opens the details popup
  assert.doesNotMatch(html, /id="itemSel"|id="itemDropTable"|id="itemCardQ"/);
  // gear and cards are listed, as Weapon, Armor and Card
  assert.equal(run(`["2244","4001","600005"].every(id=>itemInfoIds().includes(id))`), true);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(["2244","4001"].map(itemInfoCat))`)), ["Armor", "Card"]);
  assert.equal(run(`itemInfoCat(600005)`), "Weapon");                     // Advanced Guild Claymore
  // Dropped by: every dropper, with your chance, the zeny a kill brings from it and the best open map
  const d = run(`infoDroppers("909")`);
  assert.match(d, /<th>Monster<\/th><th>Chance<\/th><th[^>]*>Zeny \/ kill<\/th><th>Best open map<\/th>/);
  assert.equal((d.match(/<tr>/g) || []).length - 1, run(`ITEM_DROPS["909"].length`));
  // gear lists its droppers the same way, and the sources beyond them as Other sources
  const g = run(`popGear(2244).body`);
  assert.match(g, />Dropped by</); assert.match(g, />Other sources</); assert.match(g, /Furious Wild Rose/);
  // a whole gear name finds the card named in it on the Cards tab
  assert.equal(run(`cardDbOk(CARDS.find(c=>c.name==="Hydra Card"),{q:"+5 double bloody damascus"})`), true);
});

t("Monsters & maps: the table's own filters find a monster, and an empty table says what its dropdowns leave out", () => {
  // no second search or level range over the table: its name and Lv filters do that
  assert.doesNotMatch(html, /id="mobInput"|id="minLv"|id="maxLv"|mobPickList/);
  // a level range saved before carries over to the Lv filter; the full range leaves no filter
  const old = load({ minLv: 40, maxLv: 70, sessions: [] });
  assert.equal(old(`state.filters.lv+"|"+("minLv" in state)`), "40-70|false");
  assert.equal(load({ minLv: 1, maxLv: 99 })(`String(state.filters.lv)`), "undefined");
  // the table with No bosses (the default) and a name filter for an MVP: empty, but it says one more matches, with a link to show it
  const mt = run(`globalThis.getEl=document.getElementById;const mt={tb:{innerHTML:""},querySelector(){return this.tb},classList:{toggle(){}}},mn={textContent:""};
    document.getElementById=id=>id==="mobTable"?mt:id==="mobNote"?mn:getEl(id);
    state.mobF={boss:"noboss"};state.filters={name:"Osiris"};renderMobs();[mt.tb.innerHTML,mn.textContent]`);
  assert.match(mt[0], /No monsters match these filters\. 1 more monster matches.*id="showAllMobs"/);
  assert.match(mt[1], new RegExp(`^0 of ${run(`MOBS.length`)} monsters`));
  // with every monster shown it's listed, and no link
  const all = run(`state.mobF={};state.hideClosed=false;renderMobs();mt.tb.innerHTML`);
  assert.match(all, />Osiris</);
  assert.doesNotMatch(all, /showAllMobs/);
  // Hide monsters with no open map hides the ones with no map at all too (Eddga isn't on any map in the client's table)
  assert.equal(run(`!!SPAWN[1115]`), false);
  const mvps = () => run(`state.filters={};state.mobF={boss:"mvp"};renderMobs();mt.tb.innerHTML`);
  assert.match(mvps(), /data-id="1115"/);
  run(`state.hideClosed=true`);
  assert.doesNotMatch(mvps(), /data-id="1115"|none open/);
  run(`state.filters={};state.mobF={boss:"noboss"};state.hideClosed=true;document.getElementById=getEl`);
});

t("Zeny Hunter: net zeny per hour is loot less skill and item costs, and counts monsters with no EXP", () => {
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, potOn: false, cons: [], hpRegen6: 1, recovery: { hpItem: "501", spItem: "548", overrides: {} }, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const mob = MOB.replace("drops:[]", "drops:[],loot:500");
  const r = run(`huntMob0(${mob},2)`), sec = run(`fightSec(${mob})`) + 2;
  near(r.zk, 500); near(r.loot, 500 * 3600 / sec);
  assert.ok(r.hpZ > 0); near(r.cost, r.hpZ); near(r.net, r.loot - r.hpZ);  // the only cost: HP items for the HP it takes off you
  run(`state.dropBonus=50`);                                            // drop rate bonus scales loot
  near(run(`huntMob0(${mob},2)`).loot, 750 * 3600 / sec);
  run(`state.dropBonus=0;C().a.zeny=100`);                              // Mammonite-style zeny per use comes off each kill
  near(run(`huntMob0(${mob},2)`).zk, 500 - 100 * run(`usesPerKill(${mob})`));
  run(`C().a.zeny=0;C().potOn=true;C().potType="conc"`);   // a Concentration Potion (1,200 z at a Tool Dealer) every 30 min: 2,400 z/hr
  const p = run(`huntMob0(${mob},2)`);
  near(p.cost, 2400 + p.hpZ); near(p.net, p.loot - 2400 - p.hpZ);
  run(`C().potOn=false`);
  // Giearth has no EXP in the data but still drops loot, so it counts towards zeny on its map
  const map = run(`huntMap0("mjo_d03",2)`);
  assert.ok(map.earn.some(x => x.m.name === "Giearth") && map.epm > 0 && map.loot > 0);  // net can go below 0: this character loses ~4k HP/min there
  // monsters you skip are left out
  const id = run(`MOBS.find(m=>m.name==="Giearth").id`);
  run(`state.skipMobs=[${id}]`);
  assert.ok(!run(`huntMap0("mjo_d03",2)`).earn.some(x => x.m.name === "Giearth"));
  run(`state.skipMobs=[]`);
});

t("skill items: catalysts and arrows per use, your prices, support casts and ground buffs come off zeny", () => {
  const pre = (job, name) => `({...JOBS.${job}.p.find(p=>p.name.startsWith(${JSON.stringify(name)}))})`;
  setup("Alchemist", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed axe", st: {}, potOn: false, cons: [], });
  run(`C().a=${pre("Alchemist", "Acid Bomb")}`);
  assert.equal(run(`useItems().map(x=>consName(x.id)+" "+x.qty).join()`), "Acid Bottle 1,Bottle Grenade 1");
  near(run(`useZeny()`), 200 + 200);                                     // NPC prices from data/consumables.js
  run(`C().itemPrices={7136:350}`);                                      // a market price for Acid Bottles
  near(run(`useZeny()`), 350 + 200);
  const mob = MOB.replace("drops:[]", "drops:[],loot:5000");
  near(run(`skillZeny(${mob})`), 550 * run(`usesPerKill(${mob})`));
  const r = run(`mobRow0(${mob},2)`);                                    // zeny per kill and per hour are after the bottles
  near(r.zk, 5000 - r.zc); near(r.zph, r.zk / r.tot * 3600 - r.hc);
  run(`C().supCasts={bomb:0.5}`);                                         // half a Bomb a kill: a Bottle Grenade every other kill
  assert.equal(run(`supShown().map(s=>s.key).join()`), "bomb");             // no skill tree: offered
  run(`C().skills={"acid-terror":5}`);                                     // a skill tree without Bomb: still shown, as casts are typed
  assert.equal(run(`supShown().map(s=>s.key).join()`), "bomb");
  run(`C().supCasts={}`); assert.equal(run(`supShown().length`), 0);     // ... and hidden once they're cleared
  run(`C().skills.bomb=1`); assert.equal(run(`supShown().map(s=>s.key).join()`), "bomb");
  run(`C().skills={};C().supCasts={bomb:0.5}`);
  near(run(`skillZeny(${mob})`), 550 * run(`usesPerKill(${mob})`) + 100);
  // arrows: bows fire one per basic attack and a.arrows per skill, of the attack's element; melee weapons fire none
  setup("Archer", { atkTxt: "100+300", wAtk: 0, weapon: "Bow", wElem: "Neutral", st: {}, potOn: false, cons: [] });
  run(`C().a={...BASIC}`);
  assert.equal(run(`useItems().map(x=>consName(x.id)+" "+x.qty).join()`), "Arrow 1");
  run(`C().wElem="Fire"`);
  assert.equal(run(`useItems().map(x=>consName(x.id)).join()`), "Fire Arrow");
  run(`C().a=${pre("Archer", "Double Strafe")}`);
  assert.equal(run(`useItems()[0].qty`), 1);
  setup("Rogue", { weapon: "Bow", wElem: "Neutral", st: {} });
  run(`C().a=${pre("Rogue", "Triangle Shot")}`);
  assert.equal(run(`useItems()[0].qty`), 3);
  run(`C().weapon="Dagger"`);
  assert.equal(run(`useItems().length`), 0);
  // Venom Knife throws, and uses up, a Venom Knife
  setup("Assassin", { st: {} });
  run(`C().a=${pre("Assassin", "Venom Knife")}`);
  assert.equal(run(`useItems().map(x=>consName(x.id)+" "+x.qty).join()`), "Venom Knife 1");
  near(run(`useZeny()`), 50);
  // Mammonite costs 100 z × the learned level
  setup("Merchant", { st: {} });
  run(`C().skills={mammonite:3}`);
  assert.equal(run(`levelPreset(JOBS.Merchant.p[0],C()).a.zeny`), 300);
  // Volcano: a gemstone every 60 s × Lv, per hour like the ASPD potion; it's in the map planner's net zeny / hr
  setup("Sage", { atkTxt: "100+300", wAtk: 0, st: {}, potOn: false, cons: [], sage: { hsOn: false, hsAuto: false } });
  run(`C().skills={volcano:5};C().buffs={volcano:true};setMx({fx:skillEffects(C())})`);
  near(run(`fieldCostHr()`), 12 * 450);
  const m = run(`mapStats0("mjo_d03",2)`);
  near(m.zph, m.zg - 12 * 450);
  // weight: Volcano's gems weigh 0.1 each
  const h = run(`useHour(${mob},2)`);
  near(h.w, 12 * 0.1); near(h.z, 12 * 450);
});

t("market prices: a drop sold to players counts at its player price instead of its NPC price", () => {
  const mob = "({id:-2,name:'Seller',loot:50,drops:[[909,10],[4001,0.5]]})";
  near(run(`zenyKill(${mob})`), 50);                                     // no prices typed: the exported loot value only
  run(`state.prices={909:200}`);                                          // players pay 200, NPC price from the data (data/prices.js)
  near(run(`zenyKill(${mob})`), 50 + (200 - run(`NPCSELL[909]`)) * 0.10);
  run(`state.npcPrices={909:10}`);                                        // NPC pays 10: that part is already in the loot value
  near(run(`zenyKill(${mob})`), 50 + (200 - 10) * 0.10);
  run(`state.dropBonus=100`);                                             // drop bonus doubles the chance (capped at 100%)
  near(run(`zenyKill(${mob})`), 100 + 190 * 0.20);
  run(`state.prices={909:5};state.npcPrices={909:10};state.dropBonus=0`); // cheaper than the NPC: you'd sell to the NPC
  near(run(`zenyKill(${mob})`), 50);
  assert.ok(run(`hasLoot({drops:[[909,10]]})`) === false);
  run(`state.prices={909:200};state.npcPrices={}`);
  assert.ok(run(`hasLoot({drops:[[909,10]]})`));                         // a priced drop gives a monster with no loot value a zeny figure
  run(`state.prices={}`);
});

t("weight: loot fills you to 70%; kill times leave selling out", () => {
  const atk = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, a: atk, maxW: 0 });
  assert.equal(run(`ITEMW[909]`), 1);                                      // Jellopy weighs 1
  const mob = MOB.replace("drops:[]", "drops:[[909,100]]");
  const tot = run(`fightSec(${mob})`) + 2;
  assert.equal(run(`tripInfo(${mob},2)`), null);                            // no Max Weight typed: off
  run(`Object.assign(C(),{maxW:1000,curW:100})`);
  near(run(`weightKill(${mob})`), 1);
  near(run(`mobRow0(${mob},2)`).tot, tot);                                  // no town trips in the kill time
  const t = run(`tripInfo(${mob},2)`);
  assert.equal(Math.round(t.kills), 600);                                   // 700 − 100 starting weight (gear, potions) = 600 kills
  near(t.min, 600 * tot / 60);
  run(`C().curW=800`); assert.ok(run(`tripInfo(${mob},2)`).kills < 1);     // already past 70%
  run(`C().curW=100;C().baseLv=99`);                                        // far above the monster: the drop penalty means less loot to carry
  assert.ok(run(`dropPenalty(${mob})`) > 0);
  near(run(`weightKill(${mob})`), 1 - run(`dropPenalty(${mob})`) / 100);
  run(`C().maxW=0;C().curW=0`);
});

t("the old sell timer's saved trip and settings are dropped", () => {
  const r = load({ sessions: [{ id: "a", name: "x", mobIds: [], entries: [], trip: { from: 5, due: 9, rang: true } }], current: "a", tripMin: 25, tripEarly: 2, tripSound: false, tripNotify: true });
  assert.equal(r(`state.sessions[0].trip`), undefined);
  assert.equal(r(`JSON.stringify(["tripMin","tripEarly","tripSound","tripNotify"].map(k=>state[k]))`), JSON.stringify([null, null, null, null]));
});

t("NPC prices: the database's NPC price is the default, a typed one overrides it", () => {
  assert.ok(run(`NPCSELL[909]`) > 0);                                     // Jellopy has an NPC price in data/prices.js
  assert.equal(run(`npcSell(909)`), run(`NPCSELL[909]`));
  run(`state.npcPrices={909:1}`); assert.equal(run(`npcSell(909)`), 1);    // typed value wins
  run(`state.npcPrices={909:0}`); assert.equal(run(`npcSell(909)`), 0);    // even 0
  run(`state.npcPrices={}`);
  assert.equal(run(`npcSell(-99)`), 0);                                   // unknown item: 0
  // every drop in loot.js is listed; null where the database has no price, which counts as 0
  assert.deepEqual(run(`Object.values(LOOT).flatMap(v=>v[3].map(d=>String(d[0]))).filter(id=>!(id in NPCSELL)).length`), 0);
  assert.equal(run(`NPCSELL[7001]`), null); assert.equal(run(`npcSell(7001)`), 0);
  // players pay 200, an NPC 10, at 10%: the loot value plus what the player price beats the NPC price by
  run(`NPCSELL[-5]=10;state.prices={"-5":200}`);
  near(run(`zenyKill({loot:50,drops:[[-5,10]]})`), 50 + (200 - 10) * 0.10);
  run(`delete NPCSELL[-5];state.prices={}`);
});

t("drop level penalty: monster Lv − base Lv, none down to −19, 50% from −40", () => {
  run(`C().baseLv=60`);
  for (const lv of [99, 60, 41]) assert.equal(run(`dropPenalty({lv:${lv}})`), 0);  // gap +39, 0, −19: free band
  assert.equal(run(`penNote({lv:41})`), "");
  for (const lv of [20, 1]) assert.equal(run(`dropPenalty({lv:${lv}})`), 50);    // gap −40, −59
  assert.equal(run(`penNote({lv:20})`), "drops −50% (Lv gap −40)");
  assert.equal(run(`dropPenalty({lv:30})`), 0);                                   // −30: not in the guide, counted as none
  assert.match(run(`penNote({lv:30})`), /unknown/);
  assert.equal(run(`dropPenalty({})`), 0);                                        // no monster level: no penalty
});

t("drop level penalty scales zeny per kill and the Zeny Hunter", () => {
  run(`C().baseLv=60`);
  const mob = "({id:-3,name:'Low',lv:20,loot:100,drops:[[909,10]]})";
  near(run(`zenyKill(${mob})`), 50);                                     // loot value halved
  run(`state.prices={909:200};state.npcPrices={909:10}`);
  near(run(`zenyKill(${mob})`), 50 + 190 * 0.05);                         // the market part too: 10% chance becomes 5%
  run(`state.dropBonus=100`);                                             // bonus and penalty both apply: 10% × 2 × 0.5
  near(run(`zenyKill(${mob})`), 100 + 190 * 0.10);
  run(`state.dropBonus=0;state.prices={};state.npcPrices={}`);
  // a monster far below the character earns less in the rankings
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, potOn: false, cons: [], a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const low = MOB.replace("drops:[]", "drops:[],loot:500").replace("lv:50", "lv:20");
  run(`C().baseLv=50`); const near0 = run(`huntMob0(${low},2)`);
  run(`C().baseLv=60`); const far = run(`huntMob0(${low},2)`);
  near(near0.zk, 500); near(far.zk, 250); assert.ok(far.net < near0.net);
  const real = run(`MOBS.find(m=>m.id===1002)`).lv;                       // Poring: ranks lower once you outlevel it by 40
  run(`C().baseLv=${real}`); const a = run(`huntMob0(MOBS.find(m=>m.id===1002),2)`);
  run(`C().baseLv=${real + 40}`); const b = run(`huntMob0(MOBS.find(m=>m.id===1002),2)`);
  near(b.zk, a.zk / 2);
});

t("drops with no published rate (Nordfeld Cave Boulder Dwarves) are listed as ? and earn nothing", () => {
  const m = "MOBS.find(m=>m.id===25327)";
  assert.equal(run(`JSON.stringify(${m}.drops.map(([id])=>itemName(id)))`), JSON.stringify(["Coal", "Boulder Dwarf Siege Trooper Card", "Advanced Boulder Dwarf Token", "Nordfeld Soldier's Armor", "Hill Patrol Boots"]));   // no Archeologist's Shoes on Global
  // the gear told by hand comes with its affix count: 3 from the Siege Trooper, 4 from the Swordmaster (a boss the farm tables don't have)
  assert.match(run(`fromHtml(470466)`), /Boulder Dwarf Siege Trooper<\/a> <span class="note">Lv 64 · 3 affixes[\s\S]*data-info="mob:25336">Boulder Dwarf Swordmaster<\/a> <span class="note">Lv 64 · 4 affixes<\/span> <span class="pill">mini boss/);
  assert.ok(run(`MOBS.find(m=>m.id===25336).mini`));
  // gear a monster drops rolls from the monster drop pool for its type; an MVP's weapon from the MVP pool; headgear has none
  assert.equal(run(`JSON.stringify(gearAffixPool(BUILD.item(470466)))`), '["monsterDrop","Shoes"]');
  assert.equal(run(`JSON.stringify(gearAffixPool(BUILD.item(1168)))`), '["mvp","Melee Series"]');           // Zweihander: Doppelganger
  assert.equal(run(`gearAffixPool(BUILD.item(401510))`), null);
  assert.match(run(`popGear(470466).body`), /<h3>Affixes<\/h3>[\s\S]*up to 3 random affixes[\s\S]*1st affix: one of these/);
  assert.match(run(`popGear(19357).body`), /<h3>Affixes<\/h3>[\s\S]*data-info="item:108494"[\s\S]*STR/);   // Clock Casket: Clock Tower Gear's rolls
  assert.match(run(`affixGearBlocks()`), /Monster drops · shoes[\s\S]*Hill Patrol Boots/);                                                  // the Swordmaster: from the client, tagged a boss
  assert.ok(run(`[25327,25328,25329].every(id=>{const x=MOBS.find(m=>m.id===id);return x.drops.length&&x.drops.every(([,ch])=>ch==null)&&x.loot==null})`));
  assert.equal(run(`chTxt(null)`), "?"); assert.equal(run(`chTxt(5)`), "5%"); assert.equal(run(`yourCh(${m},null)`), null);
  assert.ok(run(`dropNames(${m})`).startsWith("Coal ? (NPC 250 z)"));
  run(`state.prices={300942:5000000}`);                                // even a market price adds nothing without a rate
  assert.equal(run(`hasLoot(${m})`), false); assert.equal(run(`zenyKill(${m})`), 0); assert.equal(run(`weightKill(${m})`), 0);
  assert.equal(run(`dropZ(${m},300942,null)`), 0);
  run(`state.prices={}`);
});

t("monster variants (data/client.js): bosses and C<n>_ sprites name their base, and take nothing else from it", () => {
  [[20176, "Boss Bathory"], [20177, "Boss Penomena"], [20175, "Boss Joker"], [20178, "Boss Infinite High Orc"], [20179, "Boss Arclouse"],
    [2721, "Enhanced Owl Duke"], [2885, "Enhanced Bathory"], [2717, "Enhanced Penomena"]].forEach(([id, tag]) => assert.equal(run(`MOB_VARIANT[${id}]`), tag));
  assert.equal(run(`MOB_VARIANT[1102]`), undefined);  // Bathory itself
  assert.ok(run(`bossTag(MOBS.find(m=>m.id===20176))`).includes("Boss Bathory"));  // so a Monster filter finds it
  assert.equal(run(`MOBS.find(m=>m.id===20176).hp`), null);  // the base's HP isn't copied
});
t("gear fixes from the client (data/client.js): the guild staffs' MATK and armour weights", () => {
  [[550005, 140], [640001, 200], [550004, 145], [26147, 115], [2052, 180], [26146, 125]].forEach(([id, matk]) => assert.equal(run(`BUILD.item(${id}).matk`), matk));
  assert.equal(run(`BUILD.item(540118).matk`), 125);  // ★ Book: its MATK comes from its text, the stats table's 0 changes nothing
  assert.equal(run(`JSON.stringify(BUILD.item(550005).g||null)`), "null");  // the MATK isn't also added as a bonus line
  assert.equal(run(`BUILD.item(480008).w`), 30);  // Advanced Guild Manteau, weightless before
});
t("gear built from the client (data/client.js): the 26 November Lv.N weapons and headgear, with their type, level and jobs", () => {
  const it = id => JSON.parse(run(`JSON.stringify(EQUIP.find(e=>e.id===${id})||null)`));
  const axe = it(28144);  // Lv.5 Two-Handed Axe: weapon level and refine from its text, base MATK from the stats table, its classes
  assert.deepEqual([axe.type, axe.wlv, axe.refine, axe.atk, axe.matk, axe.jobs], ["axe_2h", 5, "weapon_lv5", 10, 10, ["swordsman", "merchant"]]);
  assert.equal(axe.g, undefined);  // its "MATK +10" is the weapon's own MATK, not a bonus as well
  assert.deepEqual(it(700071).g, [{ b: [["matk", null, null, 10]] }]);  // a bow has no MATK in the stats table: its MATK +10 is a bonus
  assert.equal(run(`wearsJob(EQUIP.find(e=>e.id===28144),"Blacksmith")&&!wearsJob(EQUIP.find(e=>e.id===28144),"Mage")`), true);
  assert.deepEqual([it(400359).slot, it(410208).slot, it(400359).jobs], [["head_upper"], ["head_middle"], undefined]);  // "Helm", All Jobs
  // Huuma Shuriken and the guns (no class here uses them) and shadow gear stay items
  [810029, 24781].forEach(id => { assert.equal(it(id), null); assert.ok(run(`!!CLIENT.items[${id}]`)) });
  // the 3 December update (patch 431) gave the Lv.1-2 Shirt, Shield, Sandals, Hood and Clip and Lv.5 Dagger their text, so they're
  // gear now too (All Jobs, DEF 0, a card slot from itemInfo_data.lub): 85 + 11
  assert.deepEqual([it(480249).slot, it(490286).slot, it(480249).def], [["garment"], ["accessory_1", "accessory_2"], 0]);
  [480249, 490286, 510100].forEach(id => assert.ok(run(`!CLIENT.items[${id}]`)));
  assert.equal(run(`EQUIP.filter(e=>/^Lv\\.\\d /.test(e.name)).length`), 96);
});
t("Taming Ring tab: each pet's Lv.1 (Cordial) and Lv.2 (Loyal) egg, filtered by kind or searched", () => {
  // every egg pairs with its pet, both levels
  const pets = JSON.parse(run(`JSON.stringify(ringPets().map(p=>[p.pet,p.lv.map(x=>x&&x.id)]))`));
  assert.equal(pets.length * 2, run(`TAMING_EGGS.length`));
  assert.ok(pets.every(([, l]) => l.length === 2 && l.every(Boolean)));
  assert.deepEqual(pets[0], ["Poring", [313582, 313583]]);
  assert.match(run(`ringFx(TAMING_EGGS.find(x=>x.id===313596))`), /^<span class="muted"[^>]*>Perfect Dodge \+2<\/span>$/);
  assert.deepEqual(JSON.parse(run(`JSON.stringify([...ringKinds(ringPets().find(p=>p.pet==="Isis"))])`)), ["atk"]);
  const draw = o => run(`state.ring=${JSON.stringify(o)};(()=>{const g=document.getElementById,els={};["ringIcon","ringBuy","ringKind","ringQ","ringRows","ringCount"].forEach(k=>els[k]={innerHTML:"",value:"",textContent:""});
    document.getElementById=id=>els[id]||g(id);try{renderRing()}finally{document.getElementById=g}return JSON.stringify({rows:els.ringRows.innerHTML,count:els.ringCount.textContent})})()`);
  const every = JSON.parse(draw({ kind: "", q: "" }));
  assert.equal(every.count, `${pets.length} of ${pets.length} pets`);
  assert.match(every.rows, /Poring[\s\S]*data-info="item:313582">Poring Egg Lv\.1<[\s\S]*LUK \+2, CRIT \+1[\s\S]*data-info="item:313583">Poring Egg Lv\.2<[\s\S]*LUK \+3, CRIT \+1/);   // each egg's icon, name and bonus
  const hp = JSON.parse(draw({ kind: "hpsp", q: "" })).rows;
  assert.ok(hp.includes("Peco Peco") && hp.includes("Rocker") && !hp.includes("Isis"));
  const flee = JSON.parse(draw({ kind: "", q: "flee" })).rows;
  assert.ok(flee.includes("Chonchon") && !flee.includes("Poring<"));
  // an egg's details: its bonus, its intimacy, the other level and the pet's own egg (the client has no text for the egg enchants)
  const pop = run(`popItem(313625).body`);
  assert.match(pop, /<h3>Taming Ring<\/h3>[\s\S]*After-attack delay -1%, AGI \+1[\s\S]*Loyal[\s\S]*data-info="item:640"[\s\S]*data-info="mob:1155"[\s\S]*data-info="item:9022"[\s\S]*data-info="item:313624"/);
  assert.ok(!pop.includes("No monster the farm tables know drops it"));
  assert.equal(run(`ringPets().every(p=>ringBaseEgg(p.pet))`), true);                 // every pet has its own egg in the client
  // every pet has its taming item (a Taming Item in the client) and its monster; Dokebi is tamed with an Old Broom
  assert.equal(run(`ringPets().every(p=>{const t=ringTame(p.pet);return t&&CLIENT_ITEMS[t.item][1]==="Taming Item"&&MOB_BY_ID.has(t.mob)})`), true);
  // and its in-game text names that pet ("Monster Dokebi loves it"), three by the client's other names for them
  const ALIAS = { "Baby Desert Wolf": "Desert Wolf cub", "Ground Petite": "Green Petite", "Little Poring": "Picky Poring" };
  for (const [pet] of pets) assert.ok(run(`ITEM_TEXT[ringTame(${JSON.stringify(pet)}).item]`).includes(ALIAS[pet] ?? `Monster ${pet} l`), pet);
  assert.equal(run(`ITEM_TEXT[313625]`), "Increased ASPD (After Attack Delay −1%), AGI +1.");   // the egg enchants have their text now
  assert.match(every.rows, /data-info="mob:1110">Dokebi<[\s\S]*?data-info="item:637">Old Broom</);
  assert.match(JSON.parse(draw({ kind: "", q: "old broom" })).rows, /Dokebi/);
  // the taming item's and the pet egg's details tell the same story
  assert.match(run(`popItem(637).body`), /Use it on a [\s\S]*Dokebi[\s\S]*Dokebi Egg[\s\S]*MATK \+1%[\s\S]*MATK \+2%/);
  assert.match(run(`popItem(9019).body`), /Holds a [\s\S]*Dokebi[\s\S]*Tamed with [\s\S]*Old Broom/);
  // the Taming Merchant sells the ring, in the ring's details and on the tab
  assert.match(run(`popItem(24966).body`), /Sold by[\s\S]*Taming Merchant[\s\S]*50,000 z/);
  assert.match(run(`(()=>{const g=document.getElementById,els={};["ringIcon","ringBuy","ringKind","ringQ","ringRows","ringCount"].forEach(k=>els[k]={innerHTML:"",value:"",textContent:""});
    document.getElementById=id=>els[id]||g(id);try{renderRing()}finally{document.getElementById=g}return els.ringBuy.innerHTML})()`), /Taming Merchant<\/b> for 50,000 z[\s\S]*\/navi prontera 218\/211/);
});
t("Affixes tab: the client's upgrade items with the gear they take, and the rolls players reported", () => {
  // every reported item is one the client lists, and every gear it takes is in the equipment data
  assert.equal(run(`Object.keys(AFFIX_ITEMS).every(i=>CLIENT.upgrades[i])`), true);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(CLIENT.upgrades[108494])`)), [19333, 19334, 19357, 19358]);
  assert.equal(run(`Object.values(CLIENT.upgrades).flat().every(g=>BUILD.item(g))`), true);
  run(`const getEl=document.getElementById,els={affixItems:{innerHTML:""},affixMore:{innerHTML:""}};document.getElementById=id=>els[id]||getEl(id);renderAffixItems();document.getElementById=getEl`);
  const rep = run(`els.affixItems.innerHTML`), more = run(`els.affixMore.innerHTML`);
  assert.ok(rep.indexOf("Clock Tower Gear") < rep.indexOf("Nordfeld Helm Scroll"));     // newest first
  assert.ok(rep.includes("Clock Casket") && rep.includes("up to +5") && rep.includes("up to +20"));
  assert.equal(run(`affixRange(1,5)+"|"+affixRange(3,3)`), "+1–5|+3");                                  // a min once one is reported
  assert.match(run(`affixRows({rolls:[],seen:["CRI"]})`), /CRI<\/td><td class="muted">seen, value not reported yet/);   // a line seen with no value
  assert.ok(!rep.includes("Weight") && more.includes("★ Chain") && more.includes("None reported yet"));
  // one affix from each list, where reported (Nordfeld Helm Scroll: MaxHP or MaxSP, then a stat, ATK, MATK, HIT or FLEE)
  assert.equal(rep.split("Each use gives").length - 1, 1);
  const nord = rep.slice(rep.indexOf("Nordfeld Helm Scroll"));
  assert.match(nord, /Each use gives <b>2 affixes<\/b>, one from each list/);
  assert.match(nord, /1st affix: one of these[\s\S]*MaxHP[\s\S]*MaxSP[\s\S]*2nd affix: one of these[\s\S]*STR[\s\S]*HIT/);
});
t("Job Essences (data/essences.js) have their name and In-game text for the details popup", () => {
  assert.equal(run(`ITEM_TEXT[29399]`), "For every 1 level of [Cavalier Mastery] learned, CRI +3.\n[Bowling Bash] damage +20%.\nFor every armor refine level, Increases ASPD (After Attack Delay -1%).");  // the 26 November client's wording
  assert.equal(run(`ESSENCES.every(x=>ITEM_TEXT[x.id]===x.t&&CLIENT_ITEMS[x.id][0]===x.name)`), true);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(CLIENT_ITEMS[29574])`)), ["Alchemist Essence II Lv.2", "Enchant Stone"]);  // the one the catalog lacks
});
t("box contents (data/client.js): a selection box says to choose one, with refine and count", () => {
  assert.equal(run(`CLIENT.boxes[200923][0]`), "pick");
  assert.deepEqual(JSON.parse(run(`JSON.stringify(CLIENT.boxes[200923][1])`)), [[510214, 1, 7, 0]]);
  assert.equal(run(`CLIENT.boxes[108025][0]`), "all");
  assert.equal(run(`CLIENT.boxes[909]`), undefined);  // Jellopy isn't a box
  assert.deepEqual(JSON.parse(run(`JSON.stringify(CLIENT.boxes[108083][1].map(r=>r[1]))`)).every(n => n === 5), true);
});
t("drops seen in game (data/client.js): on the monster and the item, rate unknown, earning nothing", () => {
  [[480999, "General's Cape", 20178, "Orc General"], [481000, "Hunter's Cape", 1211, "Brilight"], [481001, "Rotating Gear", 1269, "Clock"]].forEach(([id, item, mob, name]) => {
    assert.equal(run(`itemName(${id})`), item);
    assert.ok(run(`MOBS.find(m=>m.id===${mob}).drops.some(([i,ch])=>i===${id}&&ch==null)`));
    assert.equal(run(`JSON.stringify(ITEM_INFO[${id}].d.map(r=>[r[0],r[1],r[4]]))`), JSON.stringify([[mob, name, null]]));
    assert.equal(run(`ITEMTYPE[${id}]`), "a");
  });
  // Brilight's zeny per kill is what its other drops earn, as before
  near(run(`zenyKill(MOBS.find(m=>m.id===1211))`), run(`zenyKill({loot:LOOT[1211][0],drops:LOOT[1211][3].filter(([,ch])=>ch!=null)})`));
  assert.equal(run(`hasLoot(MOBS.find(m=>m.id===20178))`), false);
});

t("auto loot: drops of a group you don't loot earn nothing", () => {
  run(`C().baseLv=1;state.dropBonus=0;state.prices={};state.npcPrices={};state.autoLoot={}`);
  assert.equal(run(`ITEMTYPE[909]`), "e"); assert.equal(run(`ITEMTYPE[4001]`), "c"); assert.equal(run(`ITEMTYPE[1202]`), "w");
  const mob = "({id:-4,name:'Looter',lv:1,loot:50,drops:[[909,10],[4001,0.5]]})";
  near(run(`zenyKill(${mob})`), 50);                                       // everything looted: the database's loot value as is
  run(`state.autoLoot={c:false}`);                                          // cards left behind: only the Jellopy counts
  near(run(`zenyKill(${mob})`), run(`NPCSELL[909]`) * 0.10);
  run(`state.prices={4001:100000}`);                                        // a market price doesn't matter for an item you don't pick up
  near(run(`zenyKill(${mob})`), run(`NPCSELL[909]`) * 0.10);
  assert.equal(run(`dropZ(${mob},4001,0.5)`), 0);
  run(`state.autoLoot={}`);                                                 // each drop's share adds up to zeny per kill
  const sum = run(`(m=>m.drops.reduce((a,[id,ch])=>a+dropZ(m,id,ch),0))(MOBS.find(m=>m.id===1002))`);
  assert.ok(Math.abs(run(`zenyKill(MOBS.find(m=>m.id===1002))`) - sum) <= 1);   // loot.js rounds its loot value to the zeny
  run(`state.prices={};state.autoLoot={}`);
});

t("Zeny Hunter monster picks: passing monsters by drops them from the map and lengthens the walk", () => {
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, potOn: false, cons: [], a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  run(`state.huntOff={};state.huntAuto=false`);
  const all = run(`huntMap0("mjo_d03",2)`);
  assert.equal(all.earn.length, all.mobs.length); near(all.walk, 2);
  const off = all.mobs[all.mobs.length - 1], rest = all.n - off.n;
  run(`state.huntOff={mjo_d03:[${off.m.id}]}`);
  const r = run(`huntMap0("mjo_d03",2)`);
  assert.ok(r.manual && !r.earn.some(x => x.m.id === off.m.id) && r.mobs.find(x => x.m.id === off.m.id).on === false);
  assert.equal(r.n, rest);
  const walked = 2 * Math.sqrt(all.n / rest), jumps = all.n / rest - 1;
  assert.equal(run("canTele()"), false);                                     // no Creamy Card, no Teleport skill: Fly Wings cost too much, so it walks
  near(r.walk, walked); assert.equal(r.tele, 0);
  run(`CRD().creamy=true;state.teleSec=0`);                                 // Creamy Card: free, instant teleports beat the longer walk
  const cr = run(`huntMap0("mjo_d03",2)`); near(cr.tele, jumps); near(cr.walk, 2); near(cr.cost - cr.hpZ, r.cost - r.hpZ);  // HP lost / min is time-weighted, so the walk moves its HP items
  run(`state.noTele=["mjo_d03"]`);                                            // a map that blocks teleport only walks
  const nt = run(`huntMap0("mjo_d03",2)`); near(nt.walk, walked); assert.equal(nt.tele, 0);
  run(`state.noTele=[];CRD().creamy=false;C().skills={teleport:1}`);        // the Teleport skill works the same
  assert.equal(run("canTele()"), true); near(run(`huntMap0("mjo_d03",2)`).tele, jumps);
  run(`C().skills={};delete state.teleSec`);
  run(`state.huntOff={};state.huntAuto=true`);                              // best-paying: never worse than hunting everything
  const a = run(`huntMap0("mjo_d03",2)`);
  assert.ok(a.net >= all.net - 1e-6 && !a.manual);
  const m40 = run(`huntMap0("mjo_d03",2,40)`);                               // but it keeps at least that many spawns
  assert.ok(m40.n >= Math.min(40, all.n) && m40.net <= a.net + 1e-6);
  run(`state.huntOff={mjo_d03:[]};`);                                       // a map you set by hand ignores best-paying
  near(run(`huntMap0("mjo_d03",2)`).net, all.net);
  run(`state.huntOff={};state.huntAuto=false`);
});

t("Zeny Hunter single monsters: passing the map's others costs the same as unticking them there", () => {
  setup("Knight", { baseLv: 80, atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, potOn: false, cons: [], a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  run(`state.huntOff={};state.huntAuto=false`);
  const marc = "MOBS.find(m=>m.id===1045)", r = run(`huntMob(${marc},2,20)`), all = run(`huntMap0("${r.on}",2)`), n = all.mobs.find(x => x.m.id === 1045).n;
  assert.ok(n < all.n); near(r.walk, 2 * Math.sqrt(all.n / n)); near(r.secT, run(`fightSec(${marc})`) + r.walk);
  assert.ok(r.net < run(`huntMob0(${marc},2)`).net && r.mp === null && r.m.id === 1045);
  run(`state.huntOff={"${r.on}":${JSON.stringify(all.mobs.map(x => x.m.id).filter(id => id !== 1045))}}`);
  near(run(`huntMap0("${r.on}",2)`).net, r.net);
  run(`state.huntOff={"${r.on}":[1045]}`); near(run(`huntMob(${marc},2,20)`).net, r.net);       // your picks for the map don't change it
  run(`state.huntOff={}`);
  // on whichever of its open maps nets the most, of those with enough of them
  const maps = run(`openMaps(${marc})`), nets = maps.map(([mp]) => run(`huntMob1(${marc},2,0)`) && run(`huntMobOn(${marc},${JSON.stringify(mp)},2)`).net);
  near(run(`huntMob1(${marc},2,0)`).net, Math.max(...nets));
  run(`CRD().creamy=true;state.teleSec=0`); const tp = run(`huntMob(${marc},2,20)`); near(tp.walk, 2); assert.ok(tp.tele > 0 && tp.net > r.net);
  run(`CRD().creamy=false;delete state.teleSec`);
  // no known spawn count anywhere: the plain walk
  run(`{const m=${marc};globalThis.SP0=SPAWN[m.id];SPAWN[m.id]=SP0.map(([mp])=>[mp,null])}`);
  const u = run(`huntMob(${marc},2)`); near(u.walk, 2); near(u.net, run(`huntMob0(${marc},2)`).net); assert.ok(u.on);
  run(`SPAWN[1045]=SP0`);
});

t("Zeny Hunter weight: per kill from the drops you loot, per hour from the kill pace", () => {
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, potOn: false, cons: [], a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  run(`state.huntOff={};state.huntAuto=false;state.autoLoot={};state.dropBonus=0;C().baseLv=1;C().maxW=0`);
  const mob = "({id:-5,name:'Heavy',lv:1,hp:100,exp:10,el:'Water',elv:1,size:'S',race:'Brute',def:0,mdef:0,vit:0,int:0,atkMin:1,atkMax:2,loot:50,drops:[[909,50],[4001,1]]})";
  near(run(`weightKill(${mob})`), run(`ITEMW[909]`) * 0.5 + run(`ITEMW[4001]||0`) * 0.01);
  const h = run(`huntMob0(${mob},2)`); near(h.wk, run(`weightKill(${mob})`)); near(h.wph, h.wk * h.kph);
  run(`state.autoLoot={e:false}`);                                          // Jellopy left on the ground weighs nothing
  near(run(`weightKill(${mob})`), (run(`ITEMW[4001]||0`)) * 0.01);
  run(`state.autoLoot={}`);
  const m = run(`huntMap0("mjo_d03",2)`), wsum = m.earn.reduce((a, x) => a + x.n * run(`weightKill(MOBS.find(m=>m.id===${x.m.id}))`), 0);
  near(m.wk, wsum / m.n); near(m.wph, m.wk * m.kph);                        // spawn-weighted over the monsters you hunt
});

t("Zeny Hunter level filter: monsters outside the Lv range, or with a drop penalty, are passed by", () => {
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed spear", st: {}, potOn: false, cons: [], a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  run(`state.huntOff={};state.huntAuto=false;state.huntMinLv=null;state.huntMaxLv=null;state.huntNoPen=false;C().baseLv=1`);
  const all = run(`huntMap0("mjo_d03",2)`), lvs = all.mobs.map(x => x.m.lv), lo = Math.min(...lvs), hi = Math.max(...lvs);
  assert.ok(lo < hi && all.mobs.every(x => !x.lvOut));
  run(`state.huntMinLv=${lo + 1}`);                                         // the lowest-level monsters are passed by: a longer walk
  const r = run(`huntMap0("mjo_d03",2)`), out = all.mobs.filter(x => x.m.lv === lo);
  assert.ok(!r.earn.some(x => x.m.lv < lo + 1) && out.every(o => r.mobs.find(x => x.m.id === o.m.id).lvOut));
  assert.equal(r.n, all.n - out.reduce((a, x) => a + x.n, 0)); near(r.walk, 2 * Math.sqrt(all.n / r.n));
  run(`state.huntOff={mjo_d03:[${r.earn.map(x => x.m.id).join(",")}]}`);   // a pick of yours that leaves nothing in range hunts the whole range
  near(run(`huntMap0("mjo_d03",2)`).net, r.net);
  run(`state.huntOff={};state.huntMinLv=null;state.huntMaxLv=${lo - 1}`);   // nothing in range: the map drops out
  assert.equal(run(`huntMap0("mjo_d03",2)`), null);
  run(`state.huntMaxLv=null;state.huntNoPen=true;C().baseLv=${lo + 40}`);   // 40 levels above the lowest: they lose half their drops, so they're skipped
  assert.equal(run(`dropPenalty(MOBS.find(m=>m.id===${out[0].m.id}))`), 50);
  const np = run(`huntMap0("mjo_d03",2)`);
  assert.ok(np.mobs.filter(x => x.lvOut).every(x => x.m.lv <= lo + 40 - 40) && np.mobs.some(x => x.lvOut));
  assert.equal(run(`huntLvOk(MOBS.find(m=>m.id===${out[0].m.id}))`), false);
  run(`state.huntNoPen=false;C().baseLv=1`);
});

t("Overcharge raises NPC sales; Buy with Discount (Lv 10 on the account) cuts NPC purchases", () => {
  const atk = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Blacksmith", { atkTxt: "100+300", st: {}, a: atk, skills: {}, itemPrice: 1000, potOn: true, potType: "conc", cons: [] });
  const mob = "({id:-3,name:'Seller',lv:50,loot:100,drops:[[909,10]]})";
  run(`C().baseLv=50;state.dropBonus=0;state.prices={};state.npcPrices={}`);
  near(run(`zenyKill(${mob})`), 100);                                     // no skills learned
  near(run(`potCostHr()`), 2400);
  run(`C().skills={overcharge:10,discount:10}`);
  assert.equal(run(`skRate("overcharge")`), 24);                          // Lv 10: 24% in Zero's skill data
  assert.equal(run(`(C().skills.overcharge=1,skRate("overcharge"))`), 7);  // Lv 1: 7%
  run(`C().skills.overcharge=10`);
  near(run(`zenyKill(${mob})`), 124);                                     // NPC loot value +24%
  run(`state.prices={909:200};state.npcPrices={909:10}`);                 // a market price replaces the NPC price you'd get with Overcharge
  near(run(`zenyKill(${mob})`), 124 + (200 - Math.floor(10 * 1.24)) * 0.10);
  near(run(`potCostHr()`), 2400);                                         // this character's own Discount doesn't count
  run(`state.recovery.discount=true`);                                    // Buy with Discount: −24% (Lv 10) on what you buy from NPCs
  near(run(`potCostHr()`), 2400 * 0.76);
  run(`REC().spItem="custom"`);                                          // a Custom SP item (typed 1,000 z) takes it too
  near(run(`spItemPrice()`), 760);
  run(`C().skills={}`);                                                   // on any job, not only the Merchant line
  near(run(`potCostHr()`), 2400 * 0.76);
  run(`state.recovery.discount=false`);                                   // off: NPC prices
  near(run(`potCostHr()`), 2400);
  run(`state.prices={};state.npcPrices={};C().skills={};C().potOn=false`);
});

t("recovery items: cost per HP / SP, the cheapest pick and healing per hour", () => {
  setup("Merchant", { st: {}, potOn: false, cons: [] });
  run(`state.recovery={discount:true}`);
  const per = id => run(`recItem("${id}").per`);
  near(per(501), 8 / 45); assert.equal(+per(501).toFixed(3), 0.178);       // Red Potion at the Discount price
  near(per(548), 23 / 32); assert.equal(+per(548).toFixed(2), 0.72);        // Cheese: 25–39 SP, avg 32
  near(per(510), 49 / 62); assert.equal(+per(510).toFixed(2), 0.79);        // Blue Herb: 51–73, avg 62
  near(per(578), 200 / 101); assert.equal(+per(578).toFixed(2), 1.98);      // Strawberry at the 200 z player price
  assert.equal(per(505), null);                                             // Blue Potion: not sold by NPCs, no price
  assert.equal(run(`recPick("hp")`), null); assert.equal(run(`recPick("sp")`), null);   // None by default: no Auto (cheapest) any more
  run(`REC().hpItem="501"`);                                                // Red Potion
  // healing per hour: 202 HP lost / min ≈ 2.2k z/hr with Red Potions, 1,089 ≈ 11.6k
  near(run(`hpHeal(202).z`), 202 * 60 / 45 * 8); assert.equal(Math.round(run(`hpHeal(202).z`) / 100) / 10, 2.2);
  assert.equal(Math.round(run(`hpHeal(1089).z`) / 100) / 10, 11.6);
  near(run(`hpHeal(202).n`), 202 * 60 / 45);
  assert.equal(run(`hpHeal(null).z`), 0);
  // Discount off: the NPC price
  run(`state.recovery.discount=false`);
  near(per(501), 10 / 45); near(per(548), 28 / 32); near(per(578), 200 / 101);
  run(`state.recovery.discount=true`);
  // your values per item: a dearer Cheese makes Blue Herb the cheapest; a price on Blue Potion lets it be picked
  run(`REC().overrides={"548":{disc:100}}`);
  assert.ok(per(548) > per(510));
  run(`REC().overrides["505"]={player:6}`);
  near(per(505), 0.1);
  run(`REC().overrides={"501":{min:40,max:50,w:5}}`);
  near(run(`recItem("501").avg`), 45); near(run(`recItem("501").perW`), 9); assert.equal(run(`recItem("501").edited`), true);
  run(`REC().overrides={}`);
  // a picked item; one with no price is still the one used, at no cost
  run(`REC().spItem="578"`);
  near(run(`spItemAmt()`), 101); near(run(`spItemPrice()`), 200);
  run(`REC().spItem="505"`);
  assert.equal(run(`recPick("sp").name`), "Blue Potion"); assert.equal(run(`spItemPrice()`), 0);
  run(`REC().hpItem="504"`);
  near(run(`hpHeal(100).z`), 100 * 60 / 325 * 996);
  // Custom: the restores / costs boxes, as before
  run(`REC().spItem="custom";C().itemSp=50;C().itemPrice=300;C().skills={}`);
  near(run(`spItemAmt()`), 50); near(run(`spItemPrice()`), 300 * 0.76);     // with Buy with Discount
  run(`state.recovery.discount=false`); near(run(`spItemPrice()`), 300); run(`state.recovery.discount=true`);
  run(`REC().hpItem="custom";C().itemHp=200;C().itemHpPrice=500`);              // a Custom HP item: its own boxes
  assert.equal(run(`recPick("hp").name`), "Custom HP item");
  near(run(`hpHeal(100).n`), 100 * 60 / 200); near(run(`hpHeal(100).z`), 100 * 60 / 200 * 500 * 0.76);
  near(run(`spItemAmt()`), 50);                                 // the SP item keeps its own
  // None: no HP item (HP loss costs nothing) and no SP item (auto-use has nothing to use, so you rest)
  run(`REC().hpItem="none";REC().spItem="none"`);
  assert.equal(run(`recPick("hp")`), null); assert.equal(run(`recPick("sp")`), null);
  assert.equal(run(`hpHeal(202).z`), 0); assert.equal(run(`hpHeal(202).n`), 0);
  assert.equal(run(`spItemAmt()`), 0); assert.equal(run(`spItemPrice()`), 0);
  run(`REC().spItem="none";REC().hpItem="none"`);
  // items that heal HP and SP: listed as an HP item and as an SP item. Yggdrasil Berry / Seed: all / half of Max HP and SP, at the price you type
  run(`C().maxHp=2000;C().maxSp=300`);
  assert.equal(run(`recItem("607","hp").avg`), 2000); assert.equal(run(`recItem("607","sp").avg`), 300);
  assert.equal(run(`recItem("608","hp").avg`), 1000); assert.equal(run(`recItem("608","sp").avg`), 150);
  assert.equal(run(`recItems().filter(x=>x.id==="607").map(x=>x.kind).join()`), "hp,sp");
  near(run(`recItem("526","hp").avg`), 365); near(run(`recItem("526","sp").avg`), 50);   // Royal Jelly: 325–405 HP, 40–60 SP
  run(`REC().overrides={"607":{player:5000}};REC().spItem="607"`);
  near(run(`spItemAmt()`), 300); near(run(`spItemPrice()`), 5000); near(run(`recItem("607","hp").per`), 2.5);
  run(`REC().overrides={"526":{spMin:30,spMax:30}}`);                        // the SP side's own amounts; the HP side keeps its own
  near(run(`recItem("526","sp").avg`), 30); near(run(`recItem("526","hp").avg`), 365);
  run(`REC().overrides={};REC().spItem="none"`);
});

t("recovery items: SP items in the SP model, Heal cost / hr and Net zeny / hr in the EXP Hunter", () => {
  const sk = { name: "x", type: "phys", pct: 300, hits: 1, el: "Neutral", cast: 0, delay: 1, sp: 40, targets: 1 };
  setup("Merchant", { atkTxt: "100+300", wAtk: 0, st: {}, a: sk, potOn: false, cons: [], spRegen: 5, maxSp: 300, hpRegen6: 1 });
  run(`state.recovery={discount:true};state.skipMobs=[];REC().spItem="548";REC().hpItem="501"`);   // Cheese, Red Potion
  const mob = MOB.replace("drops:[]", "drops:[],loot:5000");
  // SP items per second cover what regen doesn't, at the Cheese's 32 SP each
  const short = run(`withMob(${mob},()=>spNeedPerSec()-regenPerSec())`);
  assert.ok(short > 0);
  near(run(`withMob(${mob},()=>itemsPerSec())`), short / 32);
  const r = run(`mobRow0(${mob},2)`);
  near(r.hc, r.sph * 23); near(r.sph, short / 32 * 3600);
  const m = run(`mapStats0("prt_f08",2)`);
  near(m.zb, m.zph + m.spZ); near(m.heal, m.hpZ + m.spZ); near(m.net, m.zb - m.heal);
  near(m.spZ, m.spHr * 23);
  if (m.hpm != null) near(m.hpZ, m.hpm * 60 / 45 * 8);
  near(run(`mapSpShort("prt_f08",2,null)`) / 32, m.spHr);                 // auto-use on: the items cover the whole shortfall
  // Zeny Hunter: Costs / hr hold HP items for the HP lost, SP items, the ASPD potion and ground buffs
  const hm = run(`huntMob0(${mob},2)`);
  assert.ok(hm.hpm > 0 && hm.hpZ > 0);
  near(hm.hpZ, hm.hpm * 60 / 45 * 8); near(hm.spZ, hm.spHr * 23); near(hm.cost, hm.hpZ + hm.spZ + hm.other); near(hm.net, hm.loot - hm.cost);
  near(hm.cost, run(`huntCostHr(${mob})`) + hm.hpZ);
  const hmap = run(`huntMap0("prt_f08",2)`);
  near(hmap.cost, hmap.hpZ + hmap.spZ + hmap.other); near(hmap.net, hmap.loot - hmap.cost);
  if (hmap.hpm != null) near(hmap.hpZ, hmap.hpm * 60 / 45 * 8);
  run(`REC().spItem="none";REC().hpItem="none"`);                           // None: no SP items bought, no HP items either
  const m3 = run(`mapStats0("prt_f08",2)`);
  assert.equal(m3.spZ, 0); assert.equal(m3.hpZ, 0); near(m3.net, m3.zph);
  run(`REC().spItem="548";REC().hpItem="501"`);
  run(`REC().spItem="none"`);                                               // no SP item: you rest, none bought
  const m2 = run(`mapStats0("prt_f08",2)`);
  assert.equal(m2.spZ, 0); near(m2.net, m2.zph - m2.hpZ);
});

t("recovery items: saves load with defaults, older SP items carry over, bad values are dropped", () => {
  const S = [{ id: "s1", name: "t", mobIds: [1002], entries: [{ t: 1, lv: 50, pct: 1 }, { t: 60001, lv: 50, pct: 2 }], pauses: [{ from: 10, to: 20 }] }];
  const app = load({ job: "Merchant", current: "s1", sessions: S, chars: { Merchant: { itemSp: 37, itemPrice: 200 }, Sage: { itemSp: 60, itemPrice: 450 },
    Wizard: { recovery: { hpItem: 501, spItem: "548", scaleByStats: "yes", refStats: { vit: "40", int: "x", job: 3 }, overrides: { 548: { disc: "30", w: -1, bogus: 5 }, 999: { disc: 1 }, 501: "x" } } } } });
  assert.equal(app("state.chars.Merchant.recovery.spItem"), "none");       // the 37 SP for 200 z default: None
  assert.equal(app("JSON.stringify(state.chars.Sage.recovery)"), JSON.stringify({ hpItem: "none", spItem: "custom", overrides: {} }));
  assert.equal(app("JSON.stringify(state.chars.Wizard.recovery)"), JSON.stringify({ hpItem: "none", spItem: "548", overrides: { 548: { disc: 30 } } }));
  assert.equal(app("state.recovery.discount"), true);                      // Buy with Discount: on by default
  assert.equal(app("JSON.stringify(state.sessions[0].entries)"), JSON.stringify(S[0].entries));
  assert.equal(app("JSON.stringify(state.sessions[0].pauses)"), JSON.stringify(S[0].pauses));
  assert.equal(load({ sessions: S, recovery: { discount: false } })("state.recovery.discount"), false);
  // the "auto-use when needed" switch is gone: a save that had it off rested, so its SP item becomes None; one that had it on keeps its item
  const sw = load({ sessions: S, chars: { Knight: { autoSp: false, recovery: { spItem: "548" } }, Wizard: { autoSp: true, recovery: { spItem: "548" } } } });
  assert.equal(sw("state.chars.Knight.recovery.spItem+'|'+state.chars.Wizard.recovery.spItem"), "none|548");
  assert.equal(sw("'autoSp' in state.chars.Knight||'autoSp' in state.chars.Wizard"), false);
});

t("recovery items: three accounts load, switch and keep their own settings", () => {
  const bk = JSON.parse(readFileSync(new URL("tests/fixtures/backup-2-accounts.json", root), "utf8"));
  const gem = { job: "Alchemist", current: "g1", sessions: [{ id: "g1", name: "Gemini", mobIds: [], entries: [] }], chars: { Alchemist: { baseLv: 55 } } };
  const store = { "rozero-farm-planner-accounts": JSON.stringify({ list: [{ id: "a0", name: "Kona" }, { id: "aFX", name: "FXFighter" }, { id: "aGem", name: "Gemini" }], active: "a0" }),
    "rozero-farm-planner-v1": JSON.stringify(bk.accounts[0].data), "rozero-farm-planner-v1:aFX": JSON.stringify(bk.accounts[1].data), "rozero-farm-planner-v1:aGem": JSON.stringify(gem) };
  const want = { a0: "Sage", aFX: "Merchant", aGem: "Alchemist" };
  for (const id of ["a0", "aFX", "aGem"]) {
    store["rozero-farm-planner-accounts"] = JSON.stringify({ ...JSON.parse(store["rozero-farm-planner-accounts"]), active: id });
    const app = load(null, store);                                           // the page reloads on each account switch
    assert.equal(app("state.job"), want[id], id);
    assert.equal(app(`REC().hpItem`), "none", id);
    app(`REC().overrides={"501":{disc:${id === "aFX" ? 7 : 9}}};state.recovery.discount=${id !== "aGem"};save()`);
  }
  assert.equal(JSON.parse(store["rozero-farm-planner-v1:aFX"]).chars.Merchant.recovery.overrides["501"].disc, 7);
  assert.equal(JSON.parse(store["rozero-farm-planner-v1"]).chars.Sage.recovery.overrides["501"].disc, 9);
  assert.equal(JSON.parse(store["rozero-farm-planner-v1:aGem"]).recovery.discount, false);
  assert.equal(JSON.parse(store["rozero-farm-planner-v1:aFX"]).sessions.length, bk.accounts[1].data.sessions.length);
  const app = load(null, store);                                             // aGem is still the active one: its settings came back
  assert.equal(app(`recItem("501").price`), 10);                             // Discount off for this account: NPC price
  run(`state.job="Merchant";state.chars={};REC().overrides={"548":{disc:20}};REC().spItem="custom"`);  // and a share link keeps them
  const after = JSON.parse(run(`JSON.stringify(unpackState(JSON.parse(JSON.stringify(packState(state)))))`));
  assert.deepEqual(after.chars.Merchant.recovery, { hpItem: "none", spItem: "custom", overrides: { 548: { disc: 20 } } });
});

t("spawn counts come from the client's navigation table (normal channels)", () => {
  const sp = (id, mp) => run(`JSON.stringify((SPAWN[${id}]||[]).find(x=>x[0]==="${mp}"))`);
  assert.equal(sp(1002, "prt_f08"), JSON.stringify(["prt_f08", 87, 131]));  // Poring: 87 on prt_fild08, 131 on the PvP channel (20 / 30 before the 12 November 2026 patch)
  assert.equal(sp(1169, "mjo_d03"), JSON.stringify(["mjo_d03", 78, 78]));  // Skel Worker on mjo_dun03
  assert.equal(sp(1013, "maz_d03"), JSON.stringify(["maz_d03", 20, 20]));  // Wolf on prt_maze03: missing before
  assert.equal(sp(1045, "bea_d02"), JSON.stringify(["bea_d02", 30, 30]));  // Marc on North Cave (Luanda) since the patch
  assert.equal(sp(1278, "bea_d02"), JSON.stringify(["bea_d02", 50, 50]));  // Stalactic Golem there: 65 before the patch
  assert.equal(sp(1046, "gef_d01"), JSON.stringify(["gef_d01", 1, 1]));    // Doppelganger, from the client's b_gef_d01 boss table
  assert.equal(sp(1002, "prt_fild06"), JSON.stringify(["prt_fild06", 20, 30]));  // old field name: PvP count from prt_f06_z
  assert.equal(sp(1037, "mjolnir_04"), JSON.stringify(["mjolnir_04", 43, 65]));  // from mjo_f04_z
  assert.equal(sp(1031, "prt_maze02"), JSON.stringify(["prt_maze02", 32, 32]));  // from maz_d02_z
  assert.equal(sp(1087, "gef_fild03"), JSON.stringify(["gef_fild03", 1, 1]));    // Orc Hero, from b_gef_f03 / b_gef_f03_z
  assert.equal(run(`Object.values(SPAWN).flat().filter(x=>!(x[1]>0)&&x[1]!==null).length`), 0);
  // maps the client doesn't list yet: which monsters come, but no count (no estimate), and only on the roadmap's regions
  assert.equal(sp(1117, "gl_chu"), JSON.stringify(["gl_chu", null]));      // Evil Druid in Glast Heim's Chivalry
  assert.equal(sp(1045, "iz_d03"), JSON.stringify(["iz_d03", 40, 40]));    // Marc on Undersea Cave 4F: counted since the 12 November 2026 patch
  assert.ok(run(`Object.values(SPAWN).flat().filter(x=>x[1]===null).every(x=>regionOf(x[0]))`));
  assert.equal(run(`Object.values(SPAWN).flat().filter(x=>x[1]===null&&x.length!==2).length`), 0);
  assert.equal(run(`spN(null)+" "+spN(30)`), "? 30");
  assert.ok(run(`mapStats("gl_chu",0)`) == null);                          // nothing to weight by: out of the map rankings
  assert.equal(run(`MAPMOBS.prt_f08.find(x=>x.m.id===1002).n`), 87);      // the app uses the normal-channel count
});

t("gear CRIT against a race only counts against that race", () => {
  setup("Knight", { a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 }, st: {} });
  run(`C().bx={critRace:{Brute:7}}`);
  const base = run(`critChance({race:"Plant"})`);
  near(run(`critChance({race:"Brute"})`) - base, 0.07);
  near(run(`critChance()`), base);                     // no monster: your plain CRIT
  run(`delete C().bx`);
});

t("damage against Boulder Dwarves counts only against Boulder Dwarves, from cards and Equipment stats lines", () => {
  const g = id => run(`JSON.stringify((CARDS.find(e=>e.id===${id})||{}).g||null)`);
  assert.equal(g(300944), JSON.stringify([{ b: [["physical_damage_percent", "monster_group", "boulder_dwarf", 30]] }]));  // Captain
  assert.equal(g(300943), JSON.stringify([{ b: [["magic_damage_percent", "monster_group", "boulder_dwarf", 30]] }]));     // Squad Leader
  setup("Knight", { mode: "status", eq: [{ by: "group", t: "Boulder Dwarf", ch: "phys", v: 30 }] });
  const cap = "({name:'Boulder Dwarf Captain',el:'Earth',size:'M',race:'Demi-Human'})", other = "({name:'Poring',el:'Earth',size:'M',race:'Demi-Human'})";
  near(run(`bonusMul(${cap})/bonusMul(${other})`), 1.3);
  near(run(`bonusMul(${cap},true)/bonusMul(${other},true)`), 1);         // physical line: spells don't get it
  near(run(`bonusMul({...${cap},name:'Cannon Boulder Dwarf'})/bonusMul(${other})`), 1.3);
  setup("Knight", { mode: "status", eq: [] });
});

t("auto-cast cards in your gear: spells, physical skills, Lex Aeterna, Impositio Manus at the reported chances", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", matkTxt: "100+100", intTxt: "50", wAtk: 0, wElem: "Neutral", hitTxt: "300", crit: 0, aspd: 170, defTxt: "10+10",
    hitScale: 1, mobInterval: 1.5, st: {}, skills: {}, a: AUTO });
  const M = 'MOBS.find(x=>x.name==="Orc Warrior")', p0 = run(`procPerUse(${M})`);
  const wear = g => run(`C().mode='build';C().build={gear:${JSON.stringify(g)}}`);
  wear({ weapon: { id: 500099, cards: [4203, 4203] } });                       // two Mutant Dragonoid: Fire Ball Lv3, 5% each
  assert.equal(run("cardAcs()[0].n"), 2);
  near(run(`procPerUse(${M})`), p0 + run(`spellDmg(${M},spellAt("Fire Ball",3))`) * (1 - 0.95 ** 2));
  assert.deepEqual(JSON.parse(run(`JSON.stringify(spellAt("Meteor Storm",1))`)), { el: "Fire", lv: 1, pct: 175, hits: 1 });  // (125 + INT)%
  wear({ weapon: { id: 500099, cards: [4212] } });                             // Bongun (worn here as a test): Bash Lv1 130%, 2%, rolls to hit
  const bash = run(`physAcDmg(${M},cardAcs()[0])`); assert.ok(bash > 0);
  near(run(`procPerUse(${M})`), p0 + bash * 0.02);
  wear({ acc1: { id: 2607, cards: [4238] } });                                         // Owl Baron: Lex Aeterna 3%, the swing again
  near(run(`procPerUse(${M})`), p0 * 1.03 + 0.03 * run(`perUse(${M})`));
  wear({ acc1: { id: 2607, cards: [4237] }, acc2: { id: 2607, cards: [4238] } });                // the pair adds Lightning Bolt Lv5 at 2%
  assert.deepEqual(JSON.parse(run("JSON.stringify(cardAcs().map(x=>x.name))")), ["Owl Duke & Owl Baron", "Owl Baron", "Owl Duke"]);
  near(run("impoAtk()"), 15 * (1 - 0.997 ** (run("atkPerSec()") * 120)));     // Owl Duke: Impositio Manus Lv3, ATK +15 while up
  run("C().pbuffs={impositio:{on:true}}"); assert.equal(run("impoAtk()"), 0); run("C().pbuffs={}");
  run("C().a={...C().a,type:'phys'}"); assert.equal(run(`cardAcDmg(${M})`), 0); assert.equal(run("impoAtk()"), 0);  // basic attacks only
  run(`C().a=${JSON.stringify(AUTO)}`);
  run("C().mode='status'"); assert.equal(run("cardAcs().length"), 0);
});

t("cards that give items on kills add to zeny per kill: reported chances, each copy adding, race ones on that race", () => {
  setup("Knight", { st: {}, skills: {} });
  const M = 'MOBS.find(x=>x.name==="Orc Warrior")', z0 = run(`zenyKill(${M})`), w0 = run(`weightKill(${M})`);
  run("C().mode='build';C().build={gear:{acc1:{id:2607,cards:[4196]},acc2:{id:2607,cards:[4196]}}}");     // two Marin: Jellopy 40%, Large Jellopy 0.2%
  assert.deepEqual(JSON.parse(run(`JSON.stringify(cardDrops(${M}))`)), [[909, 40], [7126, 0.2]]);
  near(run(`zenyKill(${M})`), z0 + (3 * 0.4 + 10 * 0.002) * run("ocMul()"));
  near(run(`weightKill(${M})`), w0 + 0.4 + 0.002);
  run("C().build={gear:{acc1:{id:2607,cards:[4190]}}}");                               // Wraith: Undead only
  assert.equal(run(`cardDrops(${M}).length`), 0);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(cardDrops({...${M},race:"Undead"}))`)), [[12027, 1]]);
  near(run(`cardDropZ({...${M},race:"Undead"})`), 0);                          // Giggling Box: no NPC price known, none typed
  run("state.prices[12027]=5000"); near(run(`cardDropZ({...${M},race:"Undead"})`), 50); run("delete state.prices[12027]");
  run("C().mode='status'"); assert.equal(run(`cardDrops(${M}).length`), 0);
});

t("cards that give a skill: Marine Sphere's Magnum Break and Poison Spore's Envenom as attacks, Pirate Skeleton's Discount", () => {
  setup("Knight", { st: {}, skills: {}, itemPrice: 1000, potOn: true, potType: "conc", cons: [] });
  const p = JSON.parse(run(`JSON.stringify(JOBS.Knight.p.filter(x=>x.card).map(x=>[x.name,x.pct,x.el,x.sp,x.card]))`));
  assert.deepEqual(p, [["Card: Magnum Break Lv3", 160, "Fire", 30, 4084], ["Card: Envenom Lv3", 100, "Poison", 12, 4048]]);
  assert.equal(run(`JOBS.Rogue.p.filter(x=>x.card).length`), 2);                        // every job, after Plagiarism's copies
  assert.equal(run(`presetSkill(JOBS.Knight.p.find(x=>x.card))`), null);                 // your own Magnum Break level doesn't change it
  run("state.recovery.discount=false;state.prices={};state.npcPrices={}");
  const full = run("potCostHr()");
  run("C().mode='build';C().build={gear:{acc1:{id:2607,cards:[4073]}}}");                         // Pirate Skeleton: Discount Lv 5, −15%
  near(run("potCostHr()"), full * 0.85);
  run("state.recovery.discount=true"); near(run("discMul()"), 0.76);                     // the account's Lv 10 is higher
  run("C().mode='status';state.recovery.discount=false"); near(run("potCostHr()"), full);
});

t("Job Essence SP cost lines: flat and % for the skill they name", () => {
  const MB = { name: "Magnum Break Lv10", type: "phys", pct: 300, hits: 1, el: "Fire", cast: 0, delay: 0, sp: 30, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", hitTxt: "300", crit: 0, aspd: 170, defTxt: "10+10", hitScale: 1, mobInterval: 1.5, st: {}, skills: {}, a: MB });
  const sp0 = run("skillSPPerSec()"), u = run("useSec()");
  run("C().bx={...(C().bx||{}),spOf:{'Magnum Break':-10},spPctOf:{'Magnum Break':-15}}");
  near(run("skillSPPerSec()"), (30 - 10) * (run("spCostMul()") - 0.15) / u);
  assert.ok(run("skillSPPerSec()") < sp0);
  run("C().bx={...C().bx,spOf:{'Double Strafe':-5},spPctOf:{}}"); near(run("skillSPPerSec()"), sp0);  // another skill's: nothing
  run("C().bx={...C().bx,spOf:{},spPctOf:{}}");
});

t("Goblin Leader and Orc Lady Cards: +30% physical damage to Goblins / Orcs, Orc Lady not against MVPs", () => {
  const g = id => run(`JSON.stringify((CARDS.find(e=>e.id===${id})||{}).g||null)`);
  assert.equal(g(4155), JSON.stringify([{ b: [["physical_damage_percent", "monster_group", "goblin", 30]] }]));
  assert.equal(g(4255), JSON.stringify([{ b: [["physical_damage_percent", "monster_group", "orc_no_mvp", 30]] }]));
  setup("Knight", { mode: "status", eq: [{ by: "group", t: "Goblin", ch: "phys", v: 30 }, { by: "group", t: "Orc (not MVP)", ch: "phys", v: 30 }] });
  const mob = n => `({name:${JSON.stringify(n)},el:'Earth',size:'M',race:'Demi-Human'${/Hero|Lord/.test(n) ? ",mvp:true,boss:true" : ""}})`;
  const other = run(`bonusMul(${mob("Poring")})`);
  for (const n of ["Goblin Archer", "Goblin (1122)", "Panzer Goblin", "Orc Warrior", "High Orc", "Orc Lady"]) near(run(`bonusMul(${mob(n)})`) / other, 1.3);
  for (const n of ["Orc Hero", "Orc Lord"]) near(run(`bonusMul(${mob(n)})`) / other, 1);   // MVPs: no
  setup("Knight", { mode: "status", eq: [] });
});

t("Equipment stats: Fill from gear turns the gear saved in Build from gear into lines, and the lines count like the gear", () => {
  const own = [{ name: "Event Ring", opts: [{ k: "dmg_race_demon", v: 5 }, { k: "mdmg_race_demon", v: 5 }, { k: "res_ele_fire", v: 10 }, { k: "mele_fire", v: 4 }] }];
  setup("Knight", { mode: "status", eq: [], build: { base: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, gear: {} } });
  assert.equal(run("gearSaved(C())"), false);
  run(`C().build.special={ring:313627,own:${JSON.stringify(own)}}`);              // Taming Ring egg: physical damage +1%
  assert.equal(run("gearSaved(C())"), true);
  assert.deepEqual(JSON.parse(run("JSON.stringify(gearEqRows(C()))")), [
    { by: "race", t: "Demon", ch: "both", v: 5 }, { by: "all", t: "", ch: "phys", v: 1 }, { by: "myEle", t: "Fire", ch: "both", v: 4 }, { by: "takenEle", t: "Fire", ch: "both", v: -10 }]);
  // the filled lines give status window mode the same bonuses build mode reads from the gear
  run("C().eq=gearEqRows(C());applyBuild()");
  const fromEq = run("JSON.stringify(C().bx)");
  run("C().mode='build';applyBuild()");
  const bx = JSON.parse(run("JSON.stringify(C().bx)")), eq = JSON.parse(fromEq);
  for (const k of ["phys", "magic", "myEle", "taken", "exp", "critRace", "spCost", "spRec", "hpRec"]) assert.deepEqual(eq[k], bx[k], k);
  // CRIT vs a race: a flat line, counted against that race only
  setup("Knight", { mode: "status", eq: [{ by: "critRace", t: "Brute", ch: "both", v: 7 }] });
  assert.equal(run("critRace({race:'Brute'})"), 7);
  assert.equal(run("critRace({race:'Demon'})"), 0);
  setup("Knight", { mode: "status", eq: [] });
});

t("gear from the client check: Guild options are GvG-only, race CRIT and damage taken are in", () => {
  const g = id => run(`JSON.stringify((EQUIP.concat(CARDS).find(e=>e.id===${id})||{}).g||null)`);
  assert.equal(g(560003), "null");                     // Advanced Guild Fist: Guillotine Fist cast -30% in Siege only
  assert.ok(g(4297).includes('["crit","race","brute",7]'));   // Cruiser Card
  assert.ok(g(2254).includes('["damage_taken_percent","race","demon",-3]'));   // Angel Wing
  assert.ok(g(4312).includes('"cls":["acolyte"]'));    // Fur Seal Card: Acolyte Class vs Demon/Undead
  assert.equal(g(27270), JSON.stringify([{ b: [["mdef", null, null, 10, 1]] }]));   // Extra Joker Card: MDEF +10 per shield refine, ATK / MATK +70 only in the set's transform
  assert.ok(!g(27273).includes('"atk"'));   // Orc General Card: ATK +25 only with High Orc Card (the set)
  assert.ok(run(`ITEM_INFO[27273].t`).includes("While using a knuckle"));
  assert.ok(!g(4199).includes('"agi"'));   // Merman Card: AGI / DEX +5 / +3 are the five-card set's
  assert.ok(g(4159).includes('{"r":9,"b":[["flee",null,null,20]]}'));   // Nine Tail Card: FLEE +20 at refine 9+
  assert.ok(g(4288).includes('["int",null,null,2]'));   // Carat Card: INT +2
  assert.ok(g(300551).includes('{"r":9,"b":[["hp",null,null,300]'));   // A-Ji & Geffen Card: MHP +300 on a +9 garment
  assert.ok(g(4153).includes('["physical_damage_percent","monster_group","aster",30]'));   // Crab Card vs Aster
  assert.ok(run(`SETS.some(s=>s.slug==="crab-shell-fish-aster-card"&&s.pieces.length===3)`));
  assert.ok(run(`ITEM_INFO[4288].t`).startsWith("INT +2."));   // Carat Card's text, from the client
  // a monster group counts against whole words of the name: Aster, not Mastering
  assert.equal(run(`groupMul({group:{Aster:30}},{name:"Mastering"})`), 1);
  assert.equal(run(`groupMul({group:{Aster:30}},{name:"Aster"})`), 1.3);
  assert.equal(run(`groupMul({group:{"Boulder Dwarf":30}},{name:"Boulder Dwarf Captain"})`), 1.3);
  // cards the client doesn't have yet are marked
  assert.ok(run(`notInGame(4246)&&!notInGame(4247)`));   // Assaulter Card isn't out yet, Aster Card is
});

t("Spell Fist: each basic attack also lands its physical hit", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  const char = { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", matkTxt: "300+200", hitTxt: "220", crit: 0, aspd: 170, st: {}, intTxt: "",
    sage: { sfLv: 10, boltLv: 10, bolts: { Fire: true, Water: false, Wind: false }, hsOn: false, hsAuto: false }, ec: { on: false }, cards: { daSF: false, vitata: false } };
  setup("Sage", { ...char, a: AUTO });
  const phys = run(`dmgPerHit(${MOB})`) * run(`hitChance(${MOB})`) / 100;   // a plain basic attack's hit, misses averaged in
  assert.ok(phys > 0);
  setup("Sage", { ...char, preset: 0, a: JSON.parse(run("JSON.stringify(JOBS.Sage.p[0])")) });   // the Spell Fist preset
  near(run(`sfPerAttack(${MOB})`), run(`sfMagic(${MOB})`) + phys);
  near(run(`hitChance(${MOB})`), 100);                                    // the Spell Fist proc itself still always lands
  run("CRD().daSF=true;CRD().daPct=7");                                        // Side Winder: the 2nd hit is physical too
  near(run(`sfPerAttack(${MOB})`), run(`sfMagic(${MOB})`) + phys * 1.07);
  // a card auto-cast rolls once per swing, double attack or not: only the hit is doubled
  const one = run(`withAtk(BASIC,()=>withEl(null,()=>useAvg(${MOB},dmgPerHit(${MOB}),0)))`);
  run("C().bx={...(C().bx||{}),daAny:3}");                                  // the Double Attack Stone's Lv 3 (21%) wins over Side Winder's 7%
  near(run(`sfPhys(${MOB},daFactor())`) - run(`sfPhys(${MOB})`), one * 0.21);
  run("C().bx={...C().bx,daAny:0}");
  run("C().atkTxt='0'");                                                   // no ATK still leaves the 1 damage minimum
  assert.ok(run(`sfPhys(${MOB})`) < phys);
});

t("Spell Fist: the bolt at 100%, then × (100 × bolt Lv + 100 × Spell Fist Lv)%", () => {
  setup("Sage", { matkTxt: "300+200", intTxt: "", st: {}, sage: { sfLv: 10, boltLv: 10, bolts: { Fire: true, Water: false, Wind: false }, hsOn: false, hsAuto: false },
    ec: { on: false }, cards: {}, a: JSON.parse(run("JSON.stringify(JOBS.Sage.p[0])")) });
  assert.equal(run("sfPct()"), 2000);
  const bolt = run(`magicDmg(${MOB},100,'Fire')`);
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor(bolt * 20));        // soft MDEF taken off the bolt, then × 20
  assert.ok(run(`dmgPerHit(${MOB})`) < run(`magicDmg(${MOB},2000,'Fire')`));
  run("G().sfLv=5");
  assert.equal(run("sfPct()"), 1500);                                 // Spell Fist Lv5 with Lv10 bolts
  run("G().boltLv=3");
  assert.equal(run("sfPct()"), 800);
});

t("Sage's Essence: gear's bolt damage % counts on Spell Fist and Hindsight procs, by the bolt's element", () => {
  const sg = (opts, name) => { const i = run(`JOBS.Sage.p.findIndex(p=>p.name===${JSON.stringify(name)})`);
    setup("Sage", { mode: "build", baseLv: 50, jobLv: 40, build: { base: { str: 1, agi: 1, vit: 1, int: 60, dex: 1, luk: 1 }, gear: { armor: { id: 15221, refine: 0, opts } } },
      cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {}, sage: { sfLv: 10, boltLv: 10, bolts: { Fire: true, Water: true, Wind: true }, hsLv: 10, dbOn: false },
      ec: { on: false }, cards: { daSF: false, vitata: false }, preset: i, a: JSON.parse(run(`JSON.stringify(JOBS.Sage.p[${i}])`)) }) };
  sg([], "Spell Fist Lv10 + Hindsight Lv10");
  const sf0 = run(`sfHit(${MOB},'Wind')`), hs0 = run(`hsHit(${MOB},'Wind')`), base = run(`magicDmg(${MOB},100,'Wind')`);
  assert.equal(run("C().skillPct"), 0);
  sg([{ k: "ess_29576", v: "" }], "Spell Fist Lv10 + Hindsight Lv10");      // Sage's Essence II Lv.2: Fire / Cold / Lightning Bolt +40%
  assert.deepEqual(JSON.parse(run("JSON.stringify(C().bx.bolt)")), { Fire: 40, Water: 40, Wind: 40 });
  assert.equal(run("C().skillPct"), 0);                                       // the attack isn't named after a bolt: only its procs take it
  const sf = run(`sfHit(${MOB},'Wind')`), hs = run(`hsHit(${MOB},'Wind')`);
  assert.ok(sf > sf0 && hs > hs0, `${sf} > ${sf0}, ${hs} > ${hs0}`);
  assert.equal(sf, Math.floor(run(`magicDmg(${MOB},100,'Wind',0,40)`) * run("sfPct()") / 100));
  assert.equal(hs, 5 * run(`magicDmg(${MOB},100,'Wind',0,40)`));
  assert.equal(run(`magicDmg(${MOB},100,'Wind')`), base);                   // other magic (auto-casts) unchanged
});

t("Sage attacks: Spell Fist, Hindsight, or both, named with their levels", () => {
  const sage = { matkTxt: "300+200", intTxt: "", st: {}, aspd: 170, sage: { sfLv: 10, boltLv: 10, bolts: { Fire: true, Water: false, Wind: false }, hsLv: 10, dbOn: false },
    ec: { on: false }, cards: { daSF: false, vitata: false } };
  const pick = name => `JOBS.Sage.p.findIndex(p=>p.name===${JSON.stringify(name)})`;
  const on = name => { const i = run(pick(name)); assert.ok(i >= 0, name); setup("Sage", { ...sage, preset: i, a: JSON.parse(run(`JSON.stringify(JOBS.Sage.p[${i}])`)) }) };
  on("Spell Fist Lv10");
  near(run("sfChance()"), 0.5); near(run("hsChance()"), 0);
  near(run("sgUpkeep()"), 106 / 300);                                            // Spell Fist's 76 SP and a bolt every 300 s
  on("Hindsight Lv10");
  near(run("sfChance()"), 0); near(run("hsChance()"), 0.2);                       // Lv × 2%, a Lv5 bolt at 100% MATK
  near(run("sgUpkeep()"), 0);
  near(run(`dmgPerHit(${MOB})`), 5 * run(`magicDmg(${MOB},100,'Fire')`));         // one proc is the Hindsight bolt, not Spell Fist's
  near(run(`sfMagic(${MOB})`), 0.2 * run("hsSustain()") * 5 * run(`magicDmg(${MOB},100,'Fire')`));
  on("Spell Fist Lv10 + Hindsight Lv10");
  near(run("sfChance()"), 0.5); near(run("hsChance()"), 0.2);
  near(run(`sfMagic(${MOB})`), 0.5 * run(`sfHit(${MOB},'Fire')`) + 0.2 * run("hsSustain()") * 5 * run(`magicDmg(${MOB},100,'Fire')`));
  // names follow Sage options, or the learned levels with a skill tree; "not learned" at 0
  run("G().sfLv=7;G().hsLv=4");
  assert.equal(run(`levelPreset(JOBS.Sage.p[C().preset],C()).a.name`), "Spell Fist Lv7 + Hindsight Lv4");
  run("C().skills={'spell-fist':3}");
  assert.equal(run(`levelPreset(JOBS.Sage.p[C().preset],C()).lv`), 0);
  assert.equal(run(`levelPreset(JOBS.Sage.p[0],C()).a.name`), "Spell Fist Lv3");
});

t("Foresight: half the variable cast for 5 casts, plus its own 1 s cast, only when that saves time", () => {
  // a made-up spell: 4 s variable + 1 s fixed cast, 0.5 s delay, no monster on you (no interrupted casts)
  const BOLT = { name: "x", type: "magic", pct: 100, hits: 1, el: "Fire", vct: 4, fct: 1, cd: 0.5, gcd: 0, sp: 20, targets: 1, cast: 5, delay: 0.5 };
  setup("Sage", { matkTxt: "300", intTxt: "0", st: { dex: "0" }, aspd: 150, sage: { fsOn: true }, cards: { vitata: false }, a: BOLT });
  near(run("plainUseSec()"), 5.5);
  near(run("fsUseSec()"), 2 + 1 + 0.5 + 1 / 5);                                  // half of 4 s, + 1 s, + 0.5 s, + Foresight's 1 s every 5 casts
  assert.equal(run("fsUsed()"), true);
  near(run("useSec()"), 3.7);
  near(run("skillSPPerSec()"), (20 + 1 / 5) / 3.7);                               // Foresight's 1 SP every 5 casts
  run("C().st.dex='200';C().intTxt='130'");                                       // 2 × DEX + INT ≥ 530: no variable cast left to halve
  assert.equal(run("fsUsed()"), false);
  near(run("useSec()"), run("plainUseSec()"));
  run("C().st.dex='0';C().skills={'study':1}");                                   // a skill tree without Foresight learned
  assert.equal(run("fsUsed()"), false);
  run("C().skills={};G().fsOn=false");
  assert.equal(run("fsUsed()"), false);
});

t("Auto Shadow Spell procs on a miss too; card auto-casts need a hit", () => {
  setup("Rogue", { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", matkTxt: "100+50", intTxt: "40", hitTxt: "1", crit: 0, st: {},
    a: JSON.parse(run(`JSON.stringify(JOBS.Rogue.p.find(p=>p.name.startsWith("Shadow Spell: Fire Bolt")))`)) });
  const per = run(`perUse(${MOB})`), hc = run(`hitChance(${MOB})`) / 100, ss = run(`ssDmg(${MOB})`);
  assert.ok(hc < 0.1 && ss > 0);
  overkill(run(`usesPerKill(${MOB})`), per * hc + ss * 0.3, per + ss * 0.3);    // the 30% Shadow Spell isn't cut by the misses
});

t("Duple Light: a physical orb per hit (own hit roll) and a magic orb half the time", () => {
  const dl = JSON.parse(run(`JSON.stringify(JOBS.Priest.p.find(p=>p.dl))`));
  setup("Priest", { atkTxt: "100+150", wAtk: 0, wElem: "Neutral", matkTxt: "200+100", intTxt: "", hitTxt: "250", crit: 0, st: {}, maxSp: 300, a: dl });
  const hc = run(`hitChance(${MOB})`) / 100;
  const orb = (type, pct, el) => run(`withAtk({...C().a,dl:false,type:'${type}',pct:${pct},el:'${el}'},()=>dmgPerHit(${MOB}))`);
  near(run(`dlDmg(${MOB})`), orb("phys", 1000, "W") * hc + orb("magic", 1600, "Neutral") * 0.5);
  const orbs = JSON.parse(run(`JSON.stringify(dlParts(${MOB}))`));       // one orb of each, shown apart from the basic hit
  near(orbs.phys, orb("phys", 1000, "W"));
  near(orbs.mag, orb("magic", 1600, "Neutral"));
  near(orbs.hc, hc);
  const base = run(`dmgPerHit(${MOB})`);
  overkill(run(`usesPerKill(${MOB})`), (base + run(`dlDmg(${MOB})`)) * hc, base + run(`dlDmg(${MOB})`));   // both orbs need the basic attack to land
  near(run("dlUpkeep()"), 100 / 360);                                  // 100 SP every 6 minutes
  run("C().skills={'duple-light':3}");                                   // a skill tree at Lv3: same chances, Lv3 damage %
  near(run(`dlDmg(${MOB})`), orb("phys", 650, "W") * hc + orb("magic", 1040, "Neutral") * 0.5);
  near(run("dlUpkeep()"), 65 / 150);                                   // 65 SP every 150 s
  run("C().skills={}");
  near(run("skillSPPerSec()"), 100 / 360);
  run("C().a={...C().a,dl:false}");
  assert.equal(run(`dlDmg(${MOB})`), 0);
  assert.equal(run(`dlParts(${MOB})`), null);
});

t("Damage per hit low – high: Duple Light's orbs and Spell Fist's bolt on top of the hit", () => {
  const dl = JSON.parse(run(`JSON.stringify(JOBS.Priest.p.find(p=>p.dl))`));
  setup("Priest", { atkTxt: "100+150", wAtk: 0, wElem: "Neutral", matkTxt: "200+100", intTxt: "", hitTxt: "250", crit: 0, st: {}, maxSp: 300, a: dl });
  const hc = run(`hitChance(${MOB})`) / 100;
  const orb = (type, pct, el) => run(`withAtk({...C().a,dl:false,type:'${type}',pct:${pct},el:'${el}'},()=>dmgPerHit(${MOB}))`);
  const base = run(`dmgPerHit(${MOB})`), p = orb("phys", 1000, "W"), m = orb("magic", 1600, "Neutral");
  let r = run(`hitRange(${MOB})`);
  near(r.lo, base);
  near(r.hi, base + p + m);
  near(r.avg, base + p * hc + m * 0.5);
  near(r.avg, base + run(`dlDmg(${MOB})`));
  run("C().a={...C().a,dl:false}");
  assert.equal(run(`hitRange(${MOB})`), null);                              // a plain basic attack: every hit the same
  const char = { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", matkTxt: "300+200", hitTxt: "220", crit: 0, aspd: 170, st: {}, intTxt: "",
    sage: { sfLv: 10, boltLv: 10, bolts: { Fire: true, Water: false, Wind: false }, hsLv: 0 }, ec: { on: false }, cards: { daSF: false, vitata: false } };
  setup("Sage", { ...char, preset: 0, a: JSON.parse(run("JSON.stringify(JOBS.Sage.p[0])")) });
  const ph = run(`withAtk(BASIC,()=>withEl(null,()=>dmgPerHit(${MOB})))`), sf = run(`sfHit(${MOB},atkEl())`);
  r = run(`hitRange(${MOB})`);
  near(r.lo, ph);
  near(r.hi, ph + sf);
  near(r.avg, ph + 0.5 * sf);                                                // Spell Fist Lv10: half the swings
  assert.ok(sf > ph);
});

t("Turn Undead: Undead element only, 20% to kill outright at Lv10, otherwise 30% MATK; bosses only take the damage", () => {
  const tu = JSON.parse(run(`JSON.stringify(JOBS.Priest.p.find(p=>p.tu))`));
  setup("Priest", { matkTxt: "200+100", intTxt: "", st: {}, maxSp: 300, a: tu });
  assert.equal(run(`dmgPerHit(${MOB})`), 0);                                // Water: can't be used
  assert.equal(run(`usesPerKill(${MOB})`), Infinity);
  const und = MOB.replace("el:'Water'", "el:'Undead'"), d = run(`dmgPerHit(${und})`), N = Math.ceil(10000 / d);
  assert.ok(d > 0 && N > 1);
  near(run(`tuKill(${und})`), 0.2);
  near(run(`usesPerKill(${und})`), (1 - 0.8 ** N) / 0.2);                    // each cast may end it early
  const boss = und.replace("drops:[]", "drops:[],boss:1");
  assert.equal(run(`usesPerKill(${boss})`), N);
  run("C().skills={'turn-undead':3}");                                       // a skill tree at Lv3: 6%
  near(run(`tuKill(${und})`), 0.06);
  run("C().skills={}");
});

t("Blitz Beat: falcon hits that always land, ignore DEF and bonuses; auto Blitz on basic attacks", () => {
  const blitz = JSON.parse(run(`JSON.stringify(JOBS.Hunter.p.find(p=>p.falcon))`));
  setup("Hunter", { atkTxt: "100+150", wAtk: 120, weapon: "Bow", wElem: "Neutral", hitTxt: "1", crit: 0, jobLv: 50, dmgBonus: 50,
    st: { agi: "90", dex: "80", luk: "60" }, a: blitz });
  const per = (Math.floor(90 / 2) + Math.floor(80 / 10)) * 2 + 6 * 10 + 20 * 5;   // Steel Crow Lv10 without a skill tree
  assert.equal(run(`dmgPerHit(${MOB})`), per);                         // Neutral vs Water 1: 100%; the +50% extra damage isn't counted
  assert.equal(run(`hitChance(${MOB})`), 100);
  near(run(`perUse(${MOB})`), per * 5);
  const auto = JSON.parse(run(`JSON.stringify(JOBS.Hunter.p.find(p=>p.autoBlitz))`));
  run(`C().a=${JSON.stringify(auto)}`);
  assert.equal(run("autoBlitzLv()"), 5);                               // Job Lv 50: (50 + 9) / 10 = 5
  near(run(`autoBlitzDmg(${MOB})`), 0.2 * per * 5);                     // LUK 60: 20% per basic attack that hits
  run("C().jobLv=25");
  assert.equal(run("autoBlitzLv()"), 3);
  const hc = run(`hitChance(${MOB})`) / 100;
  const ab = run(`dmgPerHit(${MOB})`) + run(`autoBlitzDmg(${MOB})`);
  overkill(run(`usesPerKill(${MOB})`), ab * hc, ab);
  assert.equal(run(`JOBS.Monk.p[0].pct`), 1600);                       // Throw Spirit Sphere Lv5 on Global: 600 + 200 × Lv
  const fa = JSON.parse(run(`JSON.stringify(JOBS.Hunter.p.find(p=>p.falcon==="assault"))`));
  run(`C().a=${JSON.stringify(fa)};C().baseLv=99`);                    // Falcon Assault Lv5: the Lv5 Blitz Beat hit / 10 × 5 × (55 + 99/5)
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor(per / 10 * 5 * (55 + 99 / 5)));
  assert.equal(run(`hitChance(${MOB})`), 100);
  near(run(`perUse(${MOB})`), Math.floor(per / 10 * 5 * (55 + 99 / 5)));
});

t("Martyr's Reckoning, Guillotine Fist, the Chain Crush combo, Excruciating Palm's HP, Cannon Spear crits", () => {
  const mr = JSON.parse(run(`JSON.stringify(JOBS.Crusader.p.find(p=>p.mr))`));
  setup("Crusader", { atkTxt: "100+150", wAtk: 120, weapon: "One-handed sword", wElem: "Neutral", hitTxt: "1", crit: 50, maxHp: 8000, maxSp: 400,
    st: {}, a: mr });
  assert.equal(run(`dmgPerHit(${MOB})`), Math.floor(0.09 * 8000 * 1.4));     // 9% of Max HP × 1.4 at Lv5, Neutral vs Water 1
  assert.equal(run(`hitChance(${MOB})`), 100);
  assert.equal(run(`critChance(${MOB})`), 0);
  near(run("selfHpPerSec()"), 0.09 * 8000 * run("atkPerSec()"));           // 9% of Max HP per attack
  near(run("skillSPPerSec()"), 20 * run("atkPerSec()"));                    // 100 SP per 5 attacks
  near(run(`(()=>{const d=defense(${MOB});return d.self})()`), 0.09 * 8000 * run("atkPerSec()"));
  const gf = JSON.parse(run(`JSON.stringify(JOBS.Monk.p.find(p=>p.asura))`));
  setup("Monk", { atkTxt: "100+150", wAtk: 120, weapon: "Knuckle", wElem: "Neutral", maxSp: 437, st: { str: "80" }, a: gf });
  assert.equal(run(`pctEff()`), (8 + 43) * 100);                             // (8 + SP/10) × 100% with Max SP 437
  near(run("skillSPPerSec()"), 437 / run("useSec()"));                       // all your SP every use
  const cc = JSON.parse(run(`JSON.stringify(JOBS.Monk.p.find(p=>/Chain Crush/.test(p.name)))`));
  run(`C().a=${JSON.stringify(cc)}`);
  assert.equal(run(`pctEff()`), 4400 + 10 * 80 + 500);                       // 500 (+500 knuckle) + (1600 + 5×STR) + (2300 + 5×STR)
  const ep = JSON.parse(run(`JSON.stringify(JOBS.Monk.p.find(p=>p.name==="Excruciating Palm"))`));
  run(`C().a=${JSON.stringify(ep)}`);
  near(run("selfHpPerSec()"), 200 / run("useSec()"));                        // Excruciating Palm costs 200 HP a use
  const cs = JSON.parse(run(`JSON.stringify(JOBS.Crusader.p.find(p=>/Cannon Spear/.test(p.name)))`));
  setup("Crusader", { atkTxt: "100+150", wAtk: 120, weapon: "Two-handed spear", wElem: "Neutral", hitTxt: "300", crit: 30, critDmg: 20, st: {}, a: cs });
  near(run(`critChance(${MOB})`), 0.3);                                        // Cannon Spear crits with your CRIT
  near(run("critMul()"), 1.4 * 1.1);                                           // × 1.4 with half of the 20% crit damage
  run(`C().a={...C().a,critHalf:false}`);
  assert.equal(run(`critChance(${MOB})`), 0);                                  // other skills don't crit
  for (const [job, re] of [["Hunter", /Focused Arrow Strike/], ["Assassin", /Soul Destroyer/]]) {
    const sk = JSON.parse(run(`JSON.stringify(Object.values(JOBS).flatMap(j=>j.p).find(p=>${re}.test(p.name)))`));
    setup(job, { atkTxt: "100+150", wAtk: 120, weapon: job === "Hunter" ? "Bow" : "Katar", wElem: "Neutral", hitTxt: "300", crit: 30, critDmg: 50, st: {}, a: sk });
    near(run(`critChance(${MOB})`), (job === "Hunter" ? 0.15 : 0.3) - run(`(${MOB}).luk||0`) * 0.002); // half your CRIT (a katar doubles it first)
    near(run("critMul()"), 1.4 * 1.25);                                         // half of the 50% crit damage
  }
});

t("auto-cast spells from cards work on any job's basic attacks", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", matkTxt: "100+50", intTxt: "40", hitTxt: "300", crit: 0, st: {}, a: AUTO });
  const off = run(`usesPerKill(${MOB})`);
  run("C().ac={on:true,spell:'Fire Bolt',lv:3,pct:5}");
  const per = run(`dmgPerHit(${MOB})`), hc = run(`hitChance(${MOB})`) / 100;
  const bolt = run(`magicDmg(${MOB},120,'Fire')`) * 3;                     // (100 + ½ × 40 INT)% × 3 hits, Fire vs Water 1
  near(run(`acDmg(${MOB})`), bolt);
  overkill(run(`usesPerKill(${MOB})`), per * hc + bolt * 0.05 * hc, per + bolt * 0.05);   // only procs on swings that connect
  assert.ok(run(`usesPerKill(${MOB})`) < off);
  run("C().ac.spell='Soul Strike';C().ac.lv=10");                          // Soul Strike Lv10: 5 Ghost hits
  near(run(`acDmg(${MOB})`), run(`magicDmg(${MOB},100,'Ghost')`) * 5);
  run("C().a={...C().a,type:'phys',pct:400}");                             // skills don't proc it
  assert.equal(run(`acDmg(${MOB})`), 0);
  // a Mage swinging a staff gets both its physical hit and the auto-cast
  setup("Mage", { atkTxt: "60+50", wAtk: 0, wElem: "Neutral", matkTxt: "200+100", intTxt: "80", hitTxt: "300", crit: 0, st: {}, a: AUTO });
  run("C().ac={on:true,spell:'Cold Bolt',lv:10,pct:10}");
  assert.ok(run(`dmgPerHit(${MOB})`) > 1 && run(`acDmg(${MOB})`) > 0);
});

t("elemental converter: one element picked, or the best per monster / map", () => {
  setup("Knight", { atkTxt: "150+200", wAtk: 0, wElem: "Neutral", weapon: "Two-handed sword", hitTxt: "300", st: {}, potOn: false, cons: [], converters: true, convEl: "",
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Neutral", "Fire", "Water", "Earth", "Wind", "Shadow", "Holy"]));   // auto: your weapon, each converter, Cursed Water, Aspersio Scroll
  const jakk = `MOBS.find(m=>m.name==="Jakk")`;
  assert.equal(run(`elemMult(${jakk},"Fire")`), 0);                          // Fire 2 takes nothing from Fire
  assert.equal(run(`mobRow(${jakk},0).el2`), "Water");
  run(`C().convEl="Fire"`);                                                  // only one converter can be on
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Fire"]));
  assert.equal(run(`mobRow(${jakk},0).el2`), "Fire");
  assert.equal(run(`mapStats(mapKey("gef_dun01"),0).el2`), "Fire");
  assert.ok(run(`withEl("Fire",()=>hitPctOf(${jakk}))`) < run(`withEl("Water",()=>hitPctOf(${jakk}))`));
  // bought from players (made by Sages): 3 an hour at what players pay, off zeny/hr; none on the weapon's own element or without a price
  assert.equal(run(`convCostHr()`), 0);
  run(`state.prices[12114]=1500`);
  near(run(`convCostHr()`), 4500);
  near(run(`mobRow(${jakk},0).hc`), 4500);
  run(`C().convEl=""`);
  assert.equal(run(`withEl("Neutral",()=>convCostHr())`), 0);              // auto, on your weapon's own element
  near(run(`withEl("Fire",()=>convCostHr())`), 4500);
  assert.equal(run(`withEl("Water",()=>convCostHr())`), 0);                // no price typed for Water
  run(`C().converters=false`);
  assert.equal(run(`convCostHr()`), 0);
  assert.equal(run(`JSON.stringify(elOptions())`), "[null]");
  run(`delete state.prices[12114]`);
  // Cursed Water (Shadow) lasts 20 min like a converter; the Aspersio Scroll casts Aspersio Lv 5 (180 s) and uses up a Holy Water: 20 of each an hour
  run(`state.prices[12020]=1000;state.prices[12217]=300;state.prices[523]=200;C().converters=true`);
  near(run(`withEl("Shadow",()=>convCostHr())`), 3000);
  near(run(`withEl("Holy",()=>convCostHr())`), 20 * 500);
  assert.ok(run(`CONV_IDS.includes(12020)&&CONV_IDS.includes(523)`));
  assert.equal(run(`convEls().includes("Poison")`), false);                // Enchant Poison is an Assassin skill
  run(`delete state.prices[12020];delete state.prices[12217];delete state.prices[523]`);
});

t("Enchant Poison: an Assassin's Poison weapon, for SP rather than zeny", () => {
  setup("Assassin", { atkTxt: "150+200", wAtk: 0, wElem: "Neutral", weapon: "Katar", hitTxt: "300", st: {}, potOn: false, cons: [], converters: true, convEl: "", skills: {},
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.ok(run(`convEls().includes("Poison")`));
  assert.ok(run(`elOptions().includes("Poison")`));
  assert.equal(run(`withEl("Poison",()=>convCostHr())`), 0);
  near(run(`withEl("Poison",()=>convSpPerSec())`), 20 / 165);              // Lv 10 with no skill tree set: 20 SP every 165 s
  assert.equal(run(`withEl("Fire",()=>convSpPerSec())`), 0);
  assert.ok(run(`withEl("Poison",()=>skillSPPerSec())`) > run(`withEl("Fire",()=>skillSPPerSec())`));
  run(`C().convEl="Poison"`);
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Poison"]));
  near(run(`convSpPerSec()`), 20 / 165);
  run(`C().wElem="Poison"`);                                                 // a Poison weapon already: nothing to cast
  assert.equal(run(`convSpPerSec()`), 0);
});

t("Sage Endows: Fire, Water, Wind and Earth weapons for SP and a Point", () => {
  setup("Sage", { atkTxt: "150+200", wAtk: 0, wElem: "Neutral", weapon: "Book", hitTxt: "300", st: {}, potOn: false, cons: [], converters: true, convEl: "", skills: {},
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  // the Endows cast each element by default; Cursed Water and the Aspersio Scroll stay items, and no Enchant Poison
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Neutral", "Fire", "Water", "Earth", "Wind", "Shadow", "Holy"]));
  assert.equal(run(`convName("Fire")`), "Endow Blaze");
  assert.equal(run(`convName("Water")+","+convName("Wind")+","+convName("Earth")`), "Endow Tsunami,Endow Tornado,Endow Quake");
  assert.equal(run(`convName("Shadow")`), "Cursed Water");
  assert.equal(run(`convEls().includes("Poison")`), false);
  // Lv 5 with no skill tree set: 40 SP and a Scarlet Point every 30 minutes
  const spm = run(`spCostMul()`);
  near(run(`withEl("Fire",()=>convSpPerSec())`), 40 * spm / 1800);
  assert.equal(run(`JSON.stringify(convIds("Fire"))`), "[6360]");
  // the Point Merchant sells the Points for 200 z: 2 an hour, a price you type for players doesn't count
  near(run(`withEl("Fire",()=>convCostHr())`), 400);
  run(`state.prices[6360]=500`);
  near(run(`withEl("Fire",()=>convCostHr())`), 400);
  run(`state.recovery.discount=true`);                                      // Discount Lv 10 off the NPC: 152 z
  near(run(`withEl("Fire",()=>convCostHr())`), 2 * 152);
  run(`state.recovery.discount=false`);
  assert.ok(!run(`CONV_IDS.includes(6360)`) && run(`CONV_IDS.includes(12114)`));   // no player price needed for the Points
  const jakk = `MOBS.find(m=>m.name==="Jakk")`;
  assert.equal(run(`mobRow(${jakk},0).el2`), "Water");
  // a skill tree with Endow Blaze Lv 1: 10 minutes, so 6 Points an hour; Endow Tsunami not learned falls back to the Water converter
  run(`C().skills={"endow-blaze":1};C().convEl="Fire"`);
  assert.equal(run(`convSkLv("Fire")`), 1);
  near(run(`convCostHr()`), 1200);
  near(run(`convSpPerSec()`), 40 * run(`spCostMul()`) / 600);
  assert.equal(run(`convName("Water")`), "Water converter");
  assert.equal(run(`JSON.stringify(convIds("Water"))`), "[12115]");
  run(`C().wElem="Fire"`);                                                   // a Fire weapon already: nothing to cast
  assert.equal(run(`convCostHr()`), 0);
  assert.equal(run(`convSpPerSec()`), 0);
  run(`delete state.prices[6360]`);
  // the Lv box: with no skill tree it keeps its own level per element
  run(`C().skills={};C().wElem="Neutral";C().convEl="";state.prices[6360]=500`);
  assert.equal(run(`setConvLv("Fire",2)`), null);
  assert.equal(run(`convSkLv("Fire")+","+hasTree(C())+","+C().convLv.Fire`), "2,false,2");
  near(run(`withEl("Fire",()=>convCostHr())`), 800);                        // 15 minutes: 4 an hour
  assert.equal(run(`convSkLv("Water")`), 5);                                 // the others stay at Lv 5
  // having Endow Blaze doesn't take the Fire converter away: switched to it, Fire costs a converter from players and no SP
  run(`state.prices[12114]=1500;setConvItem("Fire",true)`);
  assert.equal(run(`convName("Fire")`), "Fire converter");
  assert.equal(run(`convSkLv("Fire")`), 2);                                  // the Endow's level stays as it was
  near(run(`withEl("Fire",()=>convCostHr())`), 4500);
  assert.equal(run(`withEl("Fire",()=>convSpPerSec())`), 0);
  assert.equal(run(`convName("Water")`), "Endow Tsunami");                   // the other elements keep their Endow
  assert.ok(run(`convEls().includes("Fire")`));
  run(`setConvLv("Fire",3)`);                                                // picking a level casts the Endow again
  assert.equal(run(`convName("Fire")+","+convSkLv("Fire")`), "Endow Blaze,3");
  run(`setConvItem("Shadow",true)`);                                         // nothing to switch where there's no skill
  assert.equal(run(`"Shadow" in C().convItem`), false);
  run(`delete state.prices[12114]`);
  // with a skill tree it is the tree's level: raising it raises what it needs, and the tree refuses a lower level a learned skill needs
  run(`C().skills={"endow-blaze":1}`);
  run(`setConvLv("Fire",4)`);
  assert.equal(run(`C().skills["endow-blaze"]+","+C().skills["study"]+","+C().skills["fire-bolt"]`), "4,5,1");
  assert.equal(run(`convSkLv("Fire")`), 4);
  run(`C().skills.volcano=1`);                                               // Volcano needs Endow Blaze Lv 2
  assert.ok(run(`setConvLv("Fire",1)`)[0].includes("Volcano"));
  assert.equal(run(`convSkLv("Fire")`), 4);
  run(`setConvItem("Fire",true)`);                                           // the converter leaves the tree's level alone
  assert.equal(run(`C().skills["endow-blaze"]+","+convName("Fire")`), "4,Fire converter");
  run(`delete C().skills.volcano;C().skills["endow-blaze"]=0;setConvItem("Fire",false)`);   // not learned: the converter
  assert.equal(run(`convName("Fire")`), "Fire converter");
  run(`delete state.prices[6360]`);
  // the Endow buff's extra element damage goes by its level: +1% a level, on Fire spells only
  for (const lv of [1, 3, 5]) {
    run(`C().skills={"endow-blaze":${lv}};C().buffs={"endow-blaze":true};setMx({fx:skillEffects(C())})`);
    assert.equal(run(`MX.fx.myEle.Fire`), lv);
    assert.equal(run(`MX.fx.physEle.Fire||0`), 0);
  }
  run(`C().buffs={};setMx({fx:skillEffects(C())})`);
});

t("Spell Fist hits with the bolt's element: the Weapon element picker and a party Endow leave it alone", () => {
  setup("Sage", { atkTxt: "150+200", wAtk: 0, wElem: "Neutral", weapon: "Book", matkTxt: "200+100", intTxt: "80", hitTxt: "300", st: {}, potOn: false, cons: [],
    converters: true, convEl: "Water", skills: {}, preset: 0, sage: { bolts: { Fire: true, Water: false, Wind: false } } });
  run(`C().a={...JOBS.Sage.p[0]}`);
  assert.equal(run(`C().a.type`), "spellfist");
  assert.equal(run(`convOn()`), false);
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Fire"]));    // only the ticked bolts
  assert.equal(run(`withEl("Fire",()=>atkEl()+","+convCostHr()+","+convSpPerSec())`), "Fire,0,0");
  const jakk = `MOBS.find(m=>m.name==="Jakk")`;
  const before = run(`withEl("Fire",()=>dmgPerHit(${jakk}))`);
  run(`C().pbuffs={endowWater:{on:true,lv:5}}`);
  assert.equal(run(`withEl("Fire",()=>atkEl())`), "Fire");
  assert.equal(run(`withEl("Fire",()=>dmgPerHit(${jakk}))`), before);
});

t("Endows from a party Sage (Buffs from others): your weapon's element, free, and +Lv% to that element's spells", () => {
  setup("Knight", { atkTxt: "150+200", wAtk: 0, wElem: "Neutral", weapon: "Two-handed sword", hitTxt: "300", st: {}, potOn: false, cons: [], converters: false, convEl: "",
    pbuffs: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`atkEl()`), "Neutral");
  run(`C().pbuffs={endowWater:{on:true,lv:3}}`);
  assert.equal(run(`atkEl()+","+wElNow()`), "Water,Water");
  assert.equal(run(`JSON.stringify(pEndow())`), JSON.stringify({ el: "Water", lv: 3, name: "Endow Tsunami" }));
  run(`C().pbuffs={endowFire:{on:true,lv:5},endowWater:{on:true}}`);         // the first ticked counts
  assert.equal(run(`pEndow().el`), "Fire");
  // with Weapon element on, the Endow is the free baseline and the items still compete; a fixed converter goes over it
  run(`C().converters=true;state.prices[12115]=1500`);
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Fire", "Water", "Earth", "Wind", "Shadow", "Holy"]));
  assert.equal(run(`withEl("Fire",()=>convCostHr())`), 0);
  assert.equal(run(`convWith("Fire")`), "Fire (Endow Blaze)");
  run(`C().convEl="Water"`);
  assert.equal(run(`JSON.stringify(elOptions())`), JSON.stringify(["Water"]));
  near(run(`withEl("Water",()=>convCostHr())`), 4500);
  run(`delete state.prices[12115];C().converters=false;C().convEl=""`);
  // +5% to Fire spells (an auto-cast Fire Bolt), not to Water ones
  const mob = `MOBS.find(m=>m.name==="Poring")`;
  run(`C().pbuffs={}`);
  const fire0 = run(`bonusParts(${mob},true).post`), phys0 = run(`bonusParts(${mob},false).post`);
  run(`C().pbuffs={endowFire:{on:true,lv:5}}`);
  near(run(`withEl("Fire",()=>bonusParts(${mob},true).post)`), fire0 * 1.05);
  near(run(`withEl("Water",()=>bonusParts(${mob},true).post)`), fire0);
  near(run(`bonusParts(${mob},false).post`), phys0);
  run(`C().pbuffs={}`);
});

t("a party Sage's Volcano, Deluge, Whirlwind: element damage on attacks and spells, a stat line, one at a time", () => {
  setup("Knight", { atkTxt: "150+200", matkTxt: "50+0", fleeTxt: "100", maxHp: 4000, wAtk: 0, wElem: "Neutral", weapon: "Two-handed sword", hitTxt: "300", st: {}, potOn: false,
    cons: [], converters: false, convEl: "", pbuffs: {}, buffs: {}, skills: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const mob = `MOBS.find(m=>m.name==="Poring")`;
  const phys0 = run(`withEl("Fire",()=>bonusParts(${mob},false).post)`), mag0 = run(`withEl("Fire",()=>bonusParts(${mob},true).post)`);
  run(`C().pbuffs={volcano:{on:true,lv:3}};setMx({fx:skillEffects(C())});applyConsumables()`);
  near(run(`withEl("Fire",()=>bonusParts(${mob},false).post)`), phys0 * 1.17);   // Volcano Lv 3: Fire damage +17%
  near(run(`withEl("Fire",()=>bonusParts(${mob},true).post)`), mag0 * 1.17);
  near(run(`withEl("Water",()=>bonusParts(${mob},false).post)`), phys0);
  assert.equal(run(`cf("atkTxt")`), "150+220");                                  // ATK/MATK +20
  assert.equal(run(`pbEff(PBUFF.find(b=>b.k==="volcano"),3)`), "Fire damage +17%, ATK +20, MATK +20");
  run(`C().pbuffs={whirlwind:{on:true,lv:5}};applyConsumables()`);
  assert.equal(run(`cf("fleeTxt")`), "115");                                     // Whirlwind Lv 5: FLEE +15
  assert.equal(run(`pbEff(PBUFF.find(b=>b.k==="deluge"),2)`), "Water damage +14%, Max HP +9%");
  run(`C().pbuffs={}`);
});

t("more buffs from others: Priest, Merchant / Blacksmith, Bard / Dancer songs, Enchant Poison", () => {
  setup("Knight", { atkTxt: "150+200", matkTxt: "50+0", hitTxt: "200", fleeTxt: "100", crit: 10, critDmg: 0, maxSp: 300, maxHp: 4000, wElem: "Neutral", weapon: "Two-handed sword",
    st: { luk: "10", int: "20" }, potOn: false, cons: [], converters: false, convEl: "", pbuffs: {}, buffs: {}, skills: {},
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 1, sp: 0, targets: 1 } });
  const mob = `MOBS.find(m=>m.name==="Poring")`;
  const full0 = run(`bonusParts(${mob},false).full`), sp0 = run(`spRegen8()`), cm0 = run(`critMul()`), exp0 = run(`killExp(${mob})`);
  run(`C().pbuffs={gloria:{on:true},uproar:{on:true},pthrust:{on:true,lv:5},magnificat:{on:true},ladyLuck:{on:true,lv:10},strings:{on:true,lv:10},mental:{on:true,lv:5}};setMx({fx:skillEffects(C())});applyConsumables()`);
  assert.equal(run(`statVal(C(),"luk")`), 40);                                   // Gloria: LUK +30
  assert.equal(run(`cf("atkTxt").split("+")[1]`), "230");                     // Crazy Uproar: ATK +30
  near(run(`bonusParts(${mob},false).full`), full0 * 1.15);                     // Power Thrust Lv 5, the party's +15%
  assert.equal(run(`spRegen8()`), sp0 * 2);                                      // Magnificat
  near(run(`critMul()`), cm0 * 1.2);                                            // Lady Luck Lv 10: Critical damage +20%
  near(run(`delaySec()`), 0.7);                                                  // Magic Strings Lv 10: global delay −30%
  assert.equal(run(`killExp(${mob})`) > exp0, true);                             // Mental Sensing: EXP +60%
  // one song at a time: the handler unticks; the model counts the ticked ones. Enchant Poison: the weapon's element
  run(`C().pbuffs={epoison:{on:true}}`);
  assert.equal(run(`wElNow()`), "Poison");
  assert.equal(run(`pbEff(PBUFF.find(b=>b.k==="gypsy"),10)`), "Max SP +20%, SP consumption -15%");
  run(`C().pbuffs={}`);
});

t("Provoke on the monster: DEF down, its damage up, not on bosses or Undead", () => {
  setup("Knight", { atkTxt: "150+200", hitTxt: "300", weapon: "Two-handed sword", st: {}, potOn: false, cons: [], pbuffs: {}, buffs: {}, skills: {},
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const mob = `MOBS.find(m=>!m.boss&&m.def>10&&m.race!=="Undead"&&m.el!=="Undead")`, boss = `MOBS.find(m=>m.boss&&m.def>10)`;
  const d0 = run(`effDef(${mob})`), s0 = run(`mobSoftDef(${mob})`), t0 = run(`takenMul(${mob})`), b0 = run(`effDef(${boss})`);
  run(`C().pbuffs={provoke:{on:true,lv:10}}`);
  near(run(`effDef(${mob})`), d0 * 0.45);                                       // Lv 10: DEF −55%
  assert.equal(run(`mobSoftDef(${mob})`) < s0 || s0 === 0, true);
  near(run(`takenMul(${mob})`), t0 * 1.32);                                     // its damage +32%
  near(run(`effDef(${boss})`), b0);                                             // bosses aren't provoked
  // Weapon Perfection: a dagger on a large monster loses its size penalty
  const big = `MOBS.find(m=>m.size==="L")`;
  assert.equal(run(`sizeMod(${big},"Dagger")`) < 100, true);
  run(`C().pbuffs={wperfect:{on:true}}`);
  assert.equal(run(`sizeMod(${big},"Dagger")`), 100);
  run(`C().pbuffs={}`);
  run("C().bx={...(C().bx||{}),noSize:1}");                                     // the Drake Card does the same
  assert.equal(run(`sizeMod(${big},"Dagger")`), 100);
  run("C().bx={...C().bx,noSize:0}");
  assert.equal(run(`JSON.stringify(CARDS.find(e=>e.id===4137).g)`), JSON.stringify([{ b: [["no_size_penalty", null, null, 1]] }]));
});

t("more self-buffs from Zero's skill text: Mystical Amplification, Aura Blade, Spear Dynamo, Basilica, Shadow Spell, Endure", () => {
  const fx = (job, slug, lv, extra = {}) => {
    setup(job, { baseLv: 80, potOn: false, cons: [], pbuffs: {}, skills: { [slug]: lv }, buffs: { [slug]: true }, ...extra });
    return JSON.parse(run(`JSON.stringify(skillEffects(C()))`));
  };
  const has = (o, t, v) => o.buffStat.some(b => b[0] === t && b[3] === v);
  assert.ok(has(fx("Wizard", "mystical-amplification", 10), "matk_percent", 50));
  assert.equal(fx("Knight", "aura-blade", 5).mastery[0].v, 80 * 8);                  // Base Lv × 8
  const sd = fx("Knight", "spear-dynamo", 5, { weapon: "Two-handed spear" });
  assert.ok(has(sd, "hit", 50) && has(sd, "atk_percent", 15));
  const ba = fx("Priest", "basilica", 5);
  assert.equal(ba.myEle.Holy, 15); assert.equal(ba.physVs.Undead, 25);
  const sh = fx("Rogue", "shadow-spell", 10);
  assert.ok(has(sh, "matk", 50) && !sh.mastery.length);                              // MATK +50, not a mastery
  assert.ok(has(fx("Swordsman", "endure", 10), "mdef", 10));
  assert.ok(has(fx("Rogue", "close-confine", 1, { skills: { "close-confine": 1, "divest-helm": 1 } }), "flee", 50)); // given at the job change: another learned skill makes the tree
  assert.equal(fx("Monk", "summon-spirit-sphere", 5).mastery[0].v, 15);               // +3 a sphere
  assert.equal(fx("Blacksmith", "maximum-power-thrust", 5).pct, 300);
});

t("on the monster: Signum Crucis, Mind Breaker and the Divests", () => {
  setup("Knight", { atkTxt: "150+200", weapon: "Two-handed sword", st: {}, potOn: false, cons: [], pbuffs: {}, buffs: {}, skills: {} });
  const demon = `MOBS.find(m=>m.race==="Demon"&&m.def>10)`, brute = `MOBS.find(m=>m.race==="Brute"&&m.def>10&&m.el!=="Undead")`;
  const d0 = run(`effDef(${demon})`), b0 = run(`effDef(${brute})`), md0 = run(`effMdef(${brute})`), t0 = run(`takenMul(${brute})`);
  run(`C().pbuffs={signum:{on:true,lv:10}}`);
  near(run(`effDef(${demon})`), d0 * 0.5); near(run(`effDef(${brute})`), b0);       // Demon and Undead only
  run(`C().pbuffs={mindBreaker:{on:true,lv:5},divShield:{on:true},divWeapon:{on:true}}`);
  near(run(`effMdef(${brute})`), md0 * 0.4); near(run(`effDef(${brute})`), b0 * 0.85); near(run(`takenMul(${brute})`), t0 * 0.75);
  run(`C().pbuffs={}`);
});

t("ASPD potion and buffs from others (RO樂園攻速計算機 values)", () => {
  setup("Knight", { baseLv: 90, atkTxt: "100+300", aspd: 160, weapon: "Two-handed sword", st: { str: "50", agi: "80", vit: "1", int: "1", dex: "40", luk: "1" }, intTxt: "1",
    potOn: true, potType: "conc", cons: [], pbuffs: {}, buffs: {}, skills: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`aspdEff()`), Math.floor(160 + 4 * 80 / 200));          // Concentration: 4 × AGI/200 on top of the typed ASPD
  run(`C().potType="bers";setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.equal(run(`aspdEff()`), Math.floor(160 + 9 * 80 / 200));          // Berserk is 9 and Knights can drink it
  assert.equal(run(`potOk("bers","Priest")`), false);
  // base level (rAthena): Berserk from 85, Awakening from 40; below it the strongest one you can drink is used
  run(`C().baseLv=84`); assert.equal(run(`potOk("bers")`), false); assert.equal(run(`potKey(C())`), "awak");
  run(`C().baseLv=39`); assert.equal(run(`potKey(C())`), "conc");
  run(`C().baseLv=""`); assert.equal(run(`potKey(C())`), "bers");          // blank base level: not held back
  assert.equal(run(`potOk("awak","Bard",99)`), false); assert.equal(run(`potOk("bers","Assassin",99)`), false);
  run(`C().baseLv=90;C().potType="bers"`);
  run(`C().potOn=false;C().pbuffs={incAgi:{on:true,lv:10},canto:{on:true}};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  const lines = run(`JSON.stringify(aspdBuffLines())`);
  assert.ok(lines.includes('"agi",null,null,19') && !lines.includes('"agi",null,null,12'));   // Canto Candidus replaces Increase AGI
  assert.deepEqual(JSON.parse(run(`JSON.stringify(aspdFrom())`)), ["Canto Candidus"]);   // what Your numbers' ASPD tile names
  run(`C().pbuffs={adren:{on:true}}`);
  assert.equal(run(`aspdBuffLines().length`), 0);                           // Adrenaline Rush needs an axe or mace
  run(`C().pbuffs={};C().skills={"two-hand-quicken":10};C().buffs={"two-hand-quicken":true};setMx({fx:skillEffects(C())})`);
  assert.ok(run(`JSON.stringify(MX.fx.buffStat)`).includes('"aspd_mod",null,null,7'));      // Two-Hand Quicken: value 7, +10%
  run(`state.job="Hunter";state.chars={};Object.assign(C(),{weapon:"Bow",skills:{"falcon-eyes":10},buffs:{"falcon-eyes":true}});setMx({fx:skillEffects(C())})`);
  assert.equal(run(`MX.fx.buffStat.filter(b=>["agi","dex"].includes(b[0])).reduce((a,b)=>a+b[3],0)`), 10);   // Falcon Eyes (True Sight): AGI, DEX +5
});

t("Clementia and Canto Candidus: one of each pair on a character, over your own Blessing / Increase AGI", () => {
  setup("Priest", { aspd: 150, weapon: "One-handed mace", st: { str: "1", agi: "50", vit: "1", int: "1", dex: "1", luk: "1" }, intTxt: "1", potOn: false, cons: [], pbuffs: {},
    skills: { "increase-agility": 10, blessing: 10 }, buffs: { "increase-agility": true, blessing: true } });
  run(`setMx({fx:skillEffects(C())})`);
  const own = () => JSON.parse(run(`JSON.stringify(MX.fx.buffStat.map(b=>b[0]))`));
  assert.ok(own().includes("agi") && own().includes("str"));
  run(`C().pbuffs={canto:{on:true},clementia:{on:true}};setMx({fx:skillEffects(C())})`);
  assert.ok(!own().includes("agi") && !own().includes("str"));              // the advanced buffs replace your own
  assert.deepEqual(JSON.parse(run(`JSON.stringify(aspdFrom())`)), ["Canto Candidus"]);
  run(`C().pbuffs={};setMx({fx:skillEffects(C())})`);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(aspdFrom())`)), ["Increase Agility"]);
});

t("ASPD: Novice row, riding a Peco Peco, Awakening Potion for Novices", () => {
  // Novice: base 156, a dagger −15, a shield −10 (in game)
  assert.equal(run(`aspdBase("Novice","Dagger")`), 141);
  assert.equal(run(`BUILD.SHIELD_ASPD.Novice`), 10);
  const nov = run(`BUILD.compute({base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{},extra:[]},"Novice",aspdBase).fields.aspd`);
  assert.equal(nov, Math.floor(156 + Math.sqrt(1 / 2 + 1 / 5) / 4));
  assert.equal(run(`potOk("awak","Novice",99)`), true);                     // the client: all but Acolyte, Priest, Bard, Dancer
  // riding: potion/skill value −(50 − 10 × Cavalier Mastery), nothing at Lv 5
  setup("Knight", { aspd: 160, weapon: "Two-handed sword", st: { str: "1", agi: "80", vit: "1", int: "1", dex: "1", luk: "1" }, intTxt: "1", potOn: false, cons: [], pbuffs: {},
    skills: { "peco-peco-ride": 1, "cavalier-mastery": 2 }, buffs: { "peco-peco-ride": true } });
  run(`setMx({fx:skillEffects(C())})`);
  assert.ok(run(`JSON.stringify(MX.fx.buffStat)`).includes('"aspd_mod",null,null,-30'));
  run(`C().skills["cavalier-mastery"]=5;setMx({fx:skillEffects(C())})`);
  assert.ok(!run(`JSON.stringify(MX.fx.buffStat)`).includes('aspd_mod'));
  run(`C().buffs={};C().skills["cavalier-mastery"]=0;setMx({fx:skillEffects(C())})`);
  assert.ok(!run(`JSON.stringify(MX.fx.buffStat)`).includes('aspd_mod'));    // not riding: no cut
});

t("Max SP from Dance Lessons with any weapon, Max HP from Angelus", () => {
  setup("Dancer", { atkTxt: "100+100", aspd: 160, weapon: "Bow", maxHp: 1000, maxSp: 300, st: { vit: "9", int: "11" }, intTxt: "11",
    cons: [], pbuffs: {}, buffs: {}, skills: { "dance-lessons": 10 } });
  const sk = () => JSON.parse(run(`setMx({fx:skillEffects(C())});JSON.stringify({stat:MX.fx.stat,mastery:MX.fx.mastery})`));
  let fx = sk();
  assert.deepEqual(fx.stat.map(b => [b[0], b[3]]), [["sp_percent", 10]]);   // with a bow: only the Max SP % (a Dancer with no whip had it in game)
  assert.equal(fx.mastery.length, 0);
  run(`C().weapon="Whip"`); fx = sk();
  assert.ok(fx.stat.some(b => b[0] === "sp_percent" && b[3] === 10) && fx.stat.some(b => b[0] === "crit") && fx.mastery.length === 1);
  run(`C().pbuffs={angelus:{on:true,lv:10}};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.ok(run(`JSON.stringify(aspdBuffLines())`).includes('"hp",null,null,500'));   // Zero's Angelus: Max HP +50 per level
  assert.equal(run(`cf("maxHp")`), 1500);
});

t("Angelus: VIT-based DEF % on the VIT / 2 part of soft DEF, from others or your own Skills card, both modes", () => {
  // status window: VIT 61 -> VIT / 2 = 30; Lv 10 is +50% -> soft DEF +15, typed 40+60 -> 55+60; Max HP 3000 + 500
  setup("Acolyte", { atkTxt: "50+20", aspd: 150, weapon: "One-handed mace", maxHp: 3000, maxSp: 300, defTxt: "40+60", st: { vit: "61", int: "40" }, intTxt: "40",
    cons: [], pbuffs: { angelus: { on: true, lv: 10 } }, buffs: {}, skills: {} });
  run(`setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.equal(run(`cf("defTxt")`), "55+60");
  assert.equal(run(`cf("maxHp")`), 3500);
  assert.equal(run(`pbEff(PBUFF.find(b=>b.k==="angelus"),4)`), "Max HP +200, VIT DEF +20%");
  // your own Angelus Lv 4 from the Skills card: the same lines from its skill text, and the one from others isn't counted twice
  run(`C().skills={"angelus":4};C().buffs={"angelus":true};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(MX.fx.buffStat.map(b=>[b[0],b[3]]))`)), [["vit_def_percent", 20], ["hp", 200]]);
  assert.equal(run(`aspdBuffLines().length`), 0);
  assert.equal(run(`cf("defTxt")`), "46+60");                              // 30 × 20% = 6
  assert.equal(run(`cf("maxHp")`), 3200);
  // build mode: the same on the computed soft DEF and Max HP
  setup("Acolyte", { mode: "build", baseLv: 50, jobLv: 40, build: { base: { str: 1, agi: 1, vit: 60, int: 1, dex: 1, luk: 1 }, gear: {} }, cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {} });
  run(`setMx({fx:skillEffects(C())});applyBuild()`);
  const def0 = run(`MX.build.status.softDef`), vit = run(`MX.build.total.vit`), hp0 = run(`C().maxHp`);
  run(`C().pbuffs={angelus:{on:true,lv:10}};setMx({fx:skillEffects(C())});applyBuild()`);
  assert.equal(run(`MX.build.status.softDef`), def0 + Math.floor(Math.floor(vit / 2) / 2));
  assert.equal(run(`C().maxHp`), hp0 + 500);                                // flat Max HP, after the VIT multiplier
  assert.equal(run(`MX.build.unmodelled.length`), 0);
});

t("buffs from others: Zero's Impositio Manus, Assumptio and Adrenaline Rush values", () => {
  setup("Blacksmith", { atkTxt: "100+100", matkTxt: "50+0", hitTxt: "200", aspd: 160, weapon: "Two-handed axe", maxHp: 4000, defTxt: "40+60", st: { vit: "40" },
    cons: [], pbuffs: { impositio: { on: true, lv: 5 }, assumptio: { on: true, lv: 5 }, adren: { on: true } }, buffs: {}, skills: {} });
  run(`setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.equal(run(`cf("atkTxt")`), "100+125");                            // ATK +25
  assert.equal(run(`cf("defTxt")`), "40+310");                             // Assumptio Lv 5: DEF +250
  assert.equal(run(`cf("hitTxt")`), "220");                                // Adrenaline Rush Lv 5: HIT +20
  assert.equal(run(`consSum("heal_pct")`), 10);                            // Assumptio Lv 5: Heal received +10%
  // build mode: DEF on the gear side, and Heal received isn't listed as not counted (consSum counts it)
  setup("Blacksmith", { mode: "build", baseLv: 50, jobLv: 40, build: { base: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, gear: {} }, cons: [], consStat: {}, pbuffs: { assumptio: { on: true, lv: 5 } }, buffs: {}, skills: {} });
  assert.equal(run(`MX.build.acc.def`), 250);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(MX.build.unmodelled)`)), []);
});

t("consumables: cooking dishes; an old save's stat table and food buffs become dishes or a row", () => {
  setup("Knight", { atkTxt: "100+300", aspd: 160, weapon: "Two-handed sword", st: { str: "50", agi: "80", vit: "1", int: "1", dex: "40", luk: "1" }, intTxt: "1",
    potOn: false, cons: [], consStat: { str: { n: 10, p: 10 } }, pbuffs: { agiFood: { on: true, lv: 7 }, dexFood: { on: false, lv: 5 } }, buffs: {}, skills: {},
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`statVal(C(),"str")`), 50 + 10 + Math.floor(60 * 0.10));  // +10, then 10% of 60
  assert.equal(run(`statVal(C(),"agi")`), 87);                              // AGI food Lv 7 from an old save
  assert.equal(run(`JSON.stringify(C().pbuffs)`), "{}");
  // AGI +7 is a dish's (Steamed Alligator with Vegetable); STR +10 with +10% isn't, so it's a row
  assert.equal(run(`JSON.stringify(C().food)`), JSON.stringify({ agi: 12087 }));
  assert.equal(run(`JSON.stringify(C().cons)`), JSON.stringify([{ on: true, name: "Stat food", eff: "STR +10, STR +10%" }]));
  assert.equal(run(`"consStat" in C()`), false);
  assert.equal(run(`potCostHr()`), 0);                                       // consumables carry no zeny cost
  assert.equal(run(`PBUFF.some(b=>b.k==="bandage")`), false);               // Yggdrasil's Blessing (Battle Bandage) is gone
  // the effect text follows the level you typed
  const eff = (k, lv) => run(`pbEff(PBUFF.find(b=>b.k==="${k}"),${lv})`);
  assert.equal(eff("blessing", 5), "STR +5, INT +5, DEX +5, HIT +10");
  assert.equal(eff("incAgi", 3), "AGI +5, ASPD +3%");
  assert.equal(eff("riff", 3), "ASPD +6%");
  assert.equal(eff("riff", 10), "ASPD +20%");                               // the client: After Attack Delay −2% a level
  assert.equal(eff("canto", 70), "AGI +19, ASPD +17% (Increase AGI Lv 10 + Priest Job Lv/10)");
  assert.equal(eff("canto", 50), "AGI +17, ASPD +15% (Increase AGI Lv 10 + Priest Job Lv/10)");
  assert.equal(run(`JSON.stringify(SK_ASPD.study(1))`), run(`JSON.stringify(SK_ASPD.study(10))`)); // Study: a flat potion/skill value 4
  assert.equal(run(`SK_ASPD.study(10)[0][3]`), 4);
  assert.equal(eff("clementia", 70), "STR +17, INT +17, DEX +17, HIT +27 (Blessing Lv 10 + Priest Job Lv/10)");
  run(`C().pbuffs={bandage:{on:true}};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.equal(run(`statVal(C(),"luk")`), 1);                               // an old save's tick adds nothing
  run(`C().pbuffs={};C().cons=[{on:true,name:"x",eff:"HIT +5"},{on:true,name:"Stat food",eff:"DEX +7, LUK +7"}];applyConsumables()`);
  assert.equal(run(`statVal(C(),"luk")`), 8);
  assert.equal(run(`sumStat(cf("hitTxt"))-sumStat(C().hitTxt)`), 5 + 7 + 2); // HIT +5, DEX +7, and LUK 1 → 8 adds floor(8/3)
  run(`C().addOnTop=false;applyConsumables()`);                             // the typed status window already has them
  assert.equal(run(`statVal(C(),"luk")`), 1);
  assert.equal(run(`cf("hitTxt")`), run(`C().hitTxt`));
  run(`C().addOnTop=true`);
  // Blessing of Yggdrasil (Stappy, for Yggdrasil Dew or Zelstar, 1 hour): all stats +7, ATK/MATK +30, HIT/FLEE +5, no zeny
  run(`C().cons=[];C().food={};C().yggOn=true;applyConsumables()`);
  assert.equal(run(`statVal(C(),"luk")`), 8);
  assert.equal(run(`statVal(C(),"str")`), 57);
  // stacking: a dish and Yggdrasil don't add, the higher counts; a listed course meal stacks on top
  run(`C().food={str:12075,agi:12060};applyConsumables()`);                // Steamed Tongue STR +10, Steamed Bat Wing in Pumpkin AGI +5
  assert.equal(run(`statVal(C(),"str")`), 60); assert.equal(run(`statVal(C(),"agi")`), 80 + 7);  // STR 50 + 10 (not 17); AGI dish 5 < 7
  run(`C().consItems={"Premium Course Meal":true};applyConsumables()`);
  assert.equal(run(`statVal(C(),"str")`), 65);
  // Mixed Dish Lv.9: every stat +9, not added to a stat dish or Yggdrasil (the highest counts); the course meal still on top
  run(`C().food={str:12075,mix:100079};applyConsumables()`);
  assert.equal(run(`statVal(C(),"str")`), 65); assert.equal(run(`statVal(C(),"agi")`), 80 + 9 + 5); // STR dish 10 > 9; AGI 9 > 7, + meal 5
  run(`C().food={};C().cons=[];C().consItems={};applyConsumables()`);
  assert.equal(run(`sumStat(cf("hitTxt"))-sumStat(C().hitTxt)`), 5 + 7 + 2); // HIT +5, DEX +7, LUK +7
  assert.equal(run(`sumStat(cf("fleeTxt"))-sumStat(C().fleeTxt)`), 5 + 7 + 1); // FLEE +5, AGI +7, LUK +7
  assert.equal(run(`potCostHr()`), 0);
  run(`C().yggOn=false;applyConsumables()`);
  assert.equal(run(`statVal(C(),"luk")`), 1);
  const r = run(`JSON.stringify(BUILD.parseOptions("DEX +5%, LUK +3"))`);
  assert.equal(r, JSON.stringify({ lines: [["dex_percent", null, null, 5], ["luk", null, null, 3]], bad: [] }));
  // your own buffs (+ Add under Buffs from others) count like other consumables, only while ticked
  setup("Merchant", { atkTxt: "100+0", st: { str: "50" }, cons: [], pbuffs: {}, buffs: {}, skills: {}, pbuffOwn: [{ on: true, name: "Guild buff", eff: "STR +5, ATK +20" }] });
  assert.equal(run(`JSON.stringify(consLines().lines)`), JSON.stringify([["str", null, null, 5], ["atk", null, null, 20]]));
  run(`C().pbuffOwn[0].eff="STR +5, nonsense"`); assert.equal(run(`consLines().bad.join()`), "Guild buff: nonsense");
  run(`C().pbuffOwn[0].on=false`); assert.equal(run(`consLines().lines.length`), 0);
});

t("clan: a buff that stays on, two stats +1, Max HP +30, Max SP +10, counted in build mode", () => {
  // build mode counts it like the other buffs
  setup("Knight", { mode: "build", baseLv: 3, jobLv: 1, build: { base: { str: 10, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, gear: {} }, cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {}, clan: "archwand" });
  run(`applyBuild()`);
  assert.deepEqual([run(`MX.build.acc.st.int`), run(`MX.build.acc.st.dex`), run(`MX.build.acc.hp`), run(`MX.build.acc.sp`)], [1, 1, 30, 10]);
  // it stacks with Blessing of Yggdrasil (all stats +7), unlike food
  run(`C().yggOn=true;applyBuild()`);
  assert.equal(run(`MX.build.acc.st.int`), 8);
  run(`C().yggOn=false;C().clan="crossbow";applyBuild()`);
  assert.deepEqual([run(`MX.build.acc.st.dex`), run(`MX.build.acc.st.agi`), run(`MX.build.acc.st.int`)], [1, 1, 0]);
  assert.equal(run(`clanEff(CLANS.goldenmace)`), "LUK +1, INT +1, Max HP +30, Max SP +10");
  // it can't be switched off, so a typed status window already has it: nothing is added on top
  setup("Knight", { atkTxt: "100+300", aspd: 160, weapon: "Two-handed sword", maxHp: 1000, maxSp: 100, st: { str: "50", agi: "80", vit: "1", int: "1", dex: "40", luk: "1" }, intTxt: "1",
    potOn: false, cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {}, clan: "sword" });
  run(`applyConsumables()`);
  assert.equal(run(`statVal(C(),"str")`), 50);
  assert.equal(run(`cf("maxHp")`), 1000);
});

t("Thief Double Attack: daggers hit twice 7% × Lv of the time with HIT +1% × Lv; other weapons don't", () => {
  const AUTO = { name: "Basic attack", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  const ORC = MOB.replace("size:'L'", "size:'M'").replace("hit100:200", "hit100:250");   // a Medium monster you hit 80% of the time
  const base = { atkTxt: "60+150", wAtk: 150, wElem: "Neutral", hitTxt: "230", crit: 0, aspd: 170, st: {}, skills: {}, a: AUTO };
  setup("Thief", { ...base, weapon: "Dagger" });
  const hit = run(`dmgPerHit(${ORC})`);
  near(run(`perUse(${ORC})`), hit);                                          // not learned, no a.da: one hit
  assert.equal(run(`hitChance(${ORC})`), 80);
  run("C().skills={'double-attack':5}");                                     // learned Lv5: 35% twice, HIT +5%
  near(run(`perUse(${ORC})`), hit * 1.35);
  assert.equal(run(`hitChance(${ORC})`), 85);
  run("C().skills={'double-attack':10}");
  near(run(`perUse(${ORC})`), hit * 1.7);
  assert.equal(run(`hitChance(${ORC})`), 90);
  const dagger = run(`dpsOf(${ORC})`);
  run("C().a={...C().a,type:'phys'}");                                       // skills don't double attack
  near(run(`perUse(${ORC})`), hit); assert.equal(run(`hitChance(${ORC})`), 80);
  // the same character with a Saber (one-handed sword): 100% vs Medium, but no Double Attack
  setup("Thief", { ...base, weapon: "One-handed sword", skills: { "double-attack": 10 } });
  near(run(`perUse(${ORC})`), run(`dmgPerHit(${ORC})`)); assert.equal(run(`hitChance(${ORC})`), 80);
  assert.ok(dagger > run(`dpsOf(${ORC})`) * 1.2, "dagger 75% × 1.7 beats a sword's 100% on orcs");
  // the Side Winder Card is a Double Attack item too: with it the learned Lv10 works with the sword
  run("CRD().daSF=true;CRD().daPct=7");near(run(`perUse(${ORC})`), run(`dmgPerHit(${ORC})`) * 1.7);run("CRD().daSF=false");
  // the Double Attack Stone (Garment): Double Attack with any weapon, at Lv 3 or the learned level if higher (Lv10 here: 70%, HIT +10%)
  run("C().bx={...(C().bx||{}),daAny:3}");
  near(run(`perUse(${ORC})`), run(`dmgPerHit(${ORC})`) * 1.7); assert.equal(run(`hitChance(${ORC})`), 90);
  run("C().skills={'double-attack':2}");                                     // learned lower: the stone's Lv 3, 21% and HIT +3%
  near(run(`perUse(${ORC})`), run(`dmgPerHit(${ORC})`) * 1.21); assert.equal(run(`hitChance(${ORC})`), 83);
  run("C().weapon='Dagger'");assert.equal(run("daSkill().lv"), 3);
  near(run("daFactor()"), 1.21);                                             // Spell Fist's hits double 21% of the time too
  run("C().skills={'double-attack':5}");near(run("daFactor()"), 1.35);run("C().skills={'double-attack':2}"); // or at the learned level
  run("CRD().daSF=true;CRD().daPct=30");near(run("daFactor()"), 1.3);run("CRD().daSF=false");   // Side Winder's, when higher
  run("C().bx={...C().bx,daAny:0}");
  // no skill tree: the preset that names it counts Lv10, a dagger still needed
  setup("Thief", { ...base, weapon: "Dagger", preset: 0, a: JSON.parse(run("JSON.stringify(JOBS.Thief.p[0])")) });
  near(run(`perUse(${ORC})`), hit * 1.7);
  // a save from before: a Thief on the preset with 1.5 hits averaged in takes the new preset, its session snapshot too
  const old = { ...JSON.parse(run("JSON.stringify(JOBS.Thief.p[0])")), hits: 1.5 }; delete old.da;
  const app = load({ job: "Thief", current: "s", chars: { Thief: { ...base, weapon: "Dagger", preset: 0, a: old } },
    sessions: [{ id: "s", name: "s", job: "Thief", mobIds: [], entries: [], snap: { at: 1, c: { ...base, preset: 0, a: old } } }] });
  assert.deepEqual(JSON.parse(app("JSON.stringify([C().a.hits,C().a.da,cur().snap.c.a.hits,cur().snap.c.a.da])")), [1, true, 1, true]);
});

t("damage-taken cards: the ranged cut on ranged monsters only, melee reflect counted on every use, monster ranges from the data", () => {
  setup("Knight", { st: {}, skills: {}, cons: [], mode: "status", bx: null });
  assert.equal(run("MOBS.find(m=>m.id===1016).range"), 9);                        // Archer Skeleton: ranged
  assert.equal(run("MOBS.find(m=>m.id===1023).range"), 1);                        // Orc Warrior: melee
  assert.equal(run("MOBS.find(m=>m.id===25321).range"), 1);                       // Nordfeld's Mace Boulder Dwarf: melee, reported
  assert.equal(run("MOBS.filter(m=>m.range==null).length"), 0);                     // every monster has a range
  const arch = `({...${MOB},range:9})`, melee = `({...${MOB},range:1})`, unk = MOB;
  const plain = run(`mobHitDmg(${melee})`);
  assert.equal(run(`reflectDmg(${melee})`), 0);                                    // status window mode: no build lines
  run("C().mode='build';C().bx={taken:{race:{},size:{},ele:{},kind:{}},rangedTaken:-35,reflect:30}");
  near(run(`mobHitDmg(${arch})`), plain * 0.65); near(run(`mobHitDmg(${melee})`), plain); near(run(`mobHitDmg(${unk})`), plain);
  const h = run(`hitsOnYou(${melee})/crowdN(${melee})`);
  near(run(`reflectDmg(${melee})`), plain * h * 0.30 * run("useSec()"));
  assert.equal(run(`reflectDmg(${arch})`), 0); assert.equal(run(`reflectDmg(${unk})`), 0);
  const with30 = run(`usesPerKill(${melee})`);
  run("C().bx.reflect=0");
  assert.ok(run(`usesPerKill(${melee})`) >= with30);
  // the cards' rows carry the lines
  const g = id => run(`JSON.stringify(CARDS.find(c=>c.id===${id}).g)`);
  assert.ok(g(4045).includes('["ranged_taken_percent",null,null,-35]')); assert.ok(g(27272).includes('["ranged_taken_percent",null,null,-1,1]'));
  assert.ok(g(4135).includes('["melee_reflect_percent",null,null,30]')); assert.ok(g(27153).includes('["def_rate_percent",null,null,-90]'));
});

t("a card counts only in a worn item's own card slots: none in a row with no item, past the item's slots, or beside a two-handed weapon", () => {
  setup("Knight", { st: {}, skills: {}, cons: [], mode: "build", bx: null });
  const n = gear => run(`C().build={gear:${JSON.stringify(gear)}};cardsInGear(C(),[27266])`);   // Hunter Fly
  assert.equal(n({ acc1: { id: 2607, cards: [27266] } }), 1);                          // in a Clip [1]
  assert.equal(n({ acc1: { cards: [27266] } }), 0);                                    // the row has no item
  assert.equal(n({ acc1: { id: 2601, cards: [27266] } }), 0);                          // a Ring has no card slot
  assert.equal(n({ weapon: { id: 1201, cards: [27266, 27266, 27266, 27266] } }), 3);    // a Knife [3]: the fourth is past its slots
  assert.equal(n({ shield: { id: 2116, cards: [27266] } }), 1);
  assert.equal(n({ weapon: { id: 620039 }, shield: { id: 2116, cards: [27266] } }), 0); // a Battle Axe takes both hands
  assert.equal(n({ headTop: { id: 5093, cards: [27266] }, headMid: { id: 5093, cards: [27266] } }), 1);   // a Coif fills two rows, counts once
  assert.equal(run(`cardInGear(C(),[27266])`), true);
  const b = gear => run(`BUILD.compute({base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:${JSON.stringify(gear)}},"Knight",aspdBase).worn.map(w=>w.cards.length).join()`);
  assert.equal(b({ weapon: { id: 1201, cards: [4040, 4040, 4040, 4040] } }), "3");    // the build counts the same way
});

t("cards that cast when you're hit: Guard blocks (with a shield), Kyrie Eleison absorbs, Dark Lord's Meteor Storm adds damage", () => {
  setup("Crusader", { st: {}, skills: {}, cons: [], mode: "build", maxHp: 5000, matkTxt: "200+100", intTxt: "50+0",
    build: { base: { int: 1 }, gear: { armor: { id: 450311, cards: [4299] }, shoes: { id: 470011, cards: [4236] } } }, bx: { taken: { race: {}, size: {}, ele: {}, kind: {} }, shield: false } });
  const m = `({...${MOB},range:1})`, h = run(`hitsOnYou(${m})`), d = run(`mobHitDmg(${m})`);
  assert.equal(run(`guardBlock(${m})`), 0);                                       // Guard needs a shield
  run("C().bx.shield=true");
  const a = h * 0.03 * 300, g = a / (1 + a) * 0.14;                               // Lv 3: 14%
  near(run(`guardBlock(${m})`), g);
  const hp = run(`num(cf("maxHp"))`), k = Math.min(10, hp * 0.30 / d, h * (1 - g) * 120);   // Lv 10: MHP 30%, 10 blocks
  near(run(`kyrieShare(${m})`), k / (k + 1 / 0.03));
  near(run(`hurtShare(${m})`), (1 - g) * (1 - k / (k + 1 / 0.03)));
  run("C().build.base.int=99"); near(run(`kyrieShare(${m})`), k / (k + 1 / 0.10)); // base INT 99: 10%
  run("C().skills={guard:10}"); near(run(`guardBlock(${m})`), a / (1 + a) * 0.30);  // a Crusader with Guard Lv 10: Lv 10, 30%
  assert.equal(run(`hitAcDmg(${m})`), 0);
  run("C().build.gear.shoes.cards=[4168];C().skills={}");                          // Dark Lord: Meteor Storm Lv 5, 10%
  near(run(`hitAcDmg(${m})`), h * (1 - g) * 0.10 * run(`spellDmg(${m},spellAt("Meteor Storm",5))`) * run("useSec()"));
  assert.ok(run(`hitAcDmg(${m})`) > 0);
  run("C().mode='status'"); assert.equal(run(`hurtShare(${m})`), 1); assert.equal(run(`hitAcDmg(${m})`), 0);
});

t("damage taken from race / size / element cuts HP lost, heal cost and raises net zeny", () => {
  // a Thief like Chainsmoker: Poo Poo Hat's own −10% from Demi-Human, Muffler and Boots each rolled "Resistance to Demi-Human 7%"
  run(`state.job="Thief";state.chars={};state.recovery={discount:false};Object.assign(C(),{baseLv:45,jobLv:40,mode:"build",st:{},eq:[],skills:{},recovery:{hpItem:"501",spItem:"548",overrides:{}}})`);
  const orc = "MOBS.find(m=>m.id===1023)", mp = "gef_fild03";
  const set = g => { run(`C().build={base:{str:60,agi:70,vit:20,int:1,dex:30,luk:1},gear:${g}};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
    return JSON.parse(run(`JSON.stringify({mul:takenMul(${orc}),hit:mobHitDmg(${orc}),hpm:hpLossPerMin(${orc}),map:(r=>({hpm:r.hpm,heal:r.heal,net:r.net}))(mapStats(${JSON.stringify(mp)},2)),un:MX.build.unmodelled})`)); };
  const none = set(`{weapon:{id:1222},garment:{id:480378},shoes:{id:470233}}`);      // the same DEF, no resist
  assert.equal(run(`${orc}.race`), "Demi-Human");
  const res = `{k:"res_race_demi_human",v:7}`;
  const all = set(`{weapon:{id:1222},headTop:{id:2289},garment:{id:480378,opts:[${res}]},shoes:{id:470233,opts:[${res}]}}`);
  near(all.mul, 0.76);
  near(none.mul, 1); near(all.hit, none.hit * 0.76, "a monster's hit");
  assert.ok(all.hpm < none.hpm && all.map.hpm < none.map.hpm && all.map.heal < none.map.heal && all.map.net > none.map.net);
  // typed the way the game names it
  const typed = set(`{weapon:{id:1222},headTop:{id:2289},garment:{id:480378,opts:"Resistance to Demi-Human 7%"},shoes:{id:470233,opts:"Resistance to Demi-Human 7%"}}`);
  near(typed.mul, 0.76); assert.deepEqual(typed.un, []);
  // status window mode: Equipment stats lines, by race, size and element
  run(`C().mode="status";C().eq=[{by:"takenRace",t:"Demi-Human",v:-24}];applyBuild()`); near(run(`takenMul(${orc})`), 0.76);
  run(`C().eq=[{by:"takenSize",t:"M",v:-10},{by:"takenEle",t:"Earth",v:-20}];applyBuild()`); near(run(`takenMul(${orc})`), 0.9 * 0.8);
  run(`C().eq=[{by:"takenSize",t:"L",v:-10}];applyBuild()`); near(run(`takenMul(${orc})`), 1);   // orcs are Medium
  // each kind of cut stops at −70% (official guide, Option Maximum Limit System), each kind on its own
  run(`C().eq=[{by:"takenRace",t:"Demi-Human",v:-50},{by:"takenRace",t:"Demi-Human",v:-40}];applyBuild()`); near(run(`takenMul(${orc})`), 0.3);
  run(`C().eq=[{by:"takenRace",t:"Demi-Human",v:-90},{by:"takenSize",t:"M",v:-80}];applyBuild()`); near(run(`takenMul(${orc})`), 0.3 * 0.3);
});

t("maps too slow to farm rank last with a badge; nrd_dun02 needs base Lv 50", () => {
  run(`state.job="Thief";state.chars={};state.recovery={discount:false};state.maxSec=60;Object.assign(C(),{baseLv:45,jobLv:40,atkTxt:"60+150",hitTxt:"150",fleeTxt:"150",aspd:165,
    defTxt:"20+10",maxHp:3000,maxSp:200,st:{},eq:[],weapon:"Dagger",skills:{}});setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  const rank = () => JSON.parse(run(`JSON.stringify(rankRows(Object.keys(MAPMOBS).filter(mp=>!isClosed(mp)&&!lvLocked(mp)).map(mp=>mapStats(mp,2)).filter(r=>r&&r.N>=20),r=>r.epm).map(r=>({mp:r.mp,rank:r.rank,slow:r.slow,secT:r.secT,epm:r.epm})))`));
  // Lv 45: nrd_dun02 is locked, so it isn't ranked and isn't its Boulder Dwarves' open map
  assert.equal(run("lvLocked('nrd_dun02')"), true);
  assert.ok(!rank().some(r => r.mp === "nrd_dun02"));
  assert.ok(!run("openMaps(MOBS.find(m=>m.id===25327)).some(x=>x[0]==='nrd_dun02')"));
  assert.match(run("lockPill('nrd_dun02')"), /Lv 50\+/);
  // Lv 50: it can be entered, has the best EXP / min, but takes far over 60 s a kill: ranked after every map that isn't too slow
  run("C().baseLv=50");
  let rows = rank(), nrd = rows.find(r => r.mp === "nrd_dun02");
  assert.ok(nrd.secT > 60 && nrd.slow && rows.every(r => r.epm <= nrd.epm));
  const first = rows.findIndex(r => r.slow);
  assert.ok(first > 0 && rows.slice(first).every(r => r.slow) && rows.slice(0, first).every(r => r.secT <= 60));
  assert.match(run("slowPill({slow:true,secT:175})"), /too slow/);
  // the table's default sort (EXP / min) keeps them last too; another column sorts them in place
  run("state.tsort={}");
  const shown = JSON.parse(run(`JSON.stringify(sortRows("bestTable",[{mp:"a",epm:9,slow:true},{mp:"b",epm:5,slow:false},{mp:"c",epm:7,slow:false}]).map(r=>r.mp))`));
  assert.deepEqual(shown, ["c", "b", "a"]);
  run(`state.tsort={bestTable:["secT",1]}`);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(sortRows("bestTable",[{mp:"a",secT:9,slow:true},{mp:"b",secT:5}]).map(r=>r.mp))`)), ["b", "a"]);
  run(`state.tsort={bestTable:["epm",-1]}`);                                  // epm picked by hand is the default column: still last
  assert.deepEqual(JSON.parse(run(`JSON.stringify(sortRows("bestTable",[{mp:"a",epm:9,slow:true},{mp:"b",epm:5}]).map(r=>r.mp))`)), ["b", "a"]);
  run("state.tsort={}");
  // 0 is no limit: back to plain EXP / min
  run("state.maxSec=0"); rows = rank(); assert.equal(rows[0].mp, "nrd_dun02"); assert.ok(!rows.some(r => r.slow));
  run("state.maxSec=200"); assert.equal(rank()[0].mp, "nrd_dun02");                    // an editable limit
  run("delete state.maxSec"); assert.equal(run("maxSecKill()"), 60);                     // saves from before: 60
});

t("a table's saved column filters are listed for the Filters on chip", () => {
  run(`state.tfilt={bestTable:{sus:">80",mp:"",nope:"x"}}`);                // the saved filter that hid every orc map
  assert.deepEqual(JSON.parse(run(`JSON.stringify(activeFilters("bestTable").map(([k,,v])=>[k,v]))`)), [["sus", ">80"]]);
  run("filterRows('bestTable',[])");                                         // draws the chip without failing
  run(`state.tfilt={}`); assert.equal(run(`activeFilters("bestTable").length`), 0);
});

t("FLEE reads like the status window: every FLEE (Improve Dodge included) + Perfect Dodge", () => {
  const b = (job, skills, luk = 25) => { run(`state.job=${JSON.stringify(job)};state.chars={};Object.assign(C(),{baseLv:45,jobLv:40,mode:"build",st:{},eq:[],skills:${JSON.stringify(skills)}});
    C().build={base:{str:40,agi:60,vit:10,int:1,dex:30,luk:${luk}},gear:{}};setMx({fx:skillEffects(C())});applyBuild()`); return run("MX.build"); };
  const r0 = b("Thief", {}), st = r0.status.flee, pd = 1 + Math.floor(r0.total.luk / 10);
  assert.ok(pd > 1); assert.equal(r0.fields.fleeTxt, `${st}+${pd}`);         // Perfect Dodge 1 + LUK / 10
  // Improve Dodge Lv10: FLEE +30 for a Thief, +40 after the 2nd job, in the first number (not its per-level data lines on top)
  assert.equal(b("Thief", { "improve-dodge": 10 }).fields.fleeTxt, `${st + 30}+${pd}`);
  assert.equal(b("Assassin", { "improve-dodge": 10 }).fields.fleeTxt, `${b("Assassin", {}).status.flee + 40}+${1 + Math.floor(b("Assassin", {}).total.luk / 10)}`);
  // Perfect Dodge from gear goes in the second number
  b("Thief", {});
  run(`C().build.gear={garment:{id:480378,cards:[4285]}};applyBuild()`);     // Muffler with a Choco Card: FLEE +10, Perfect Dodge +5
  assert.equal(run("MX.build.fields.fleeTxt"), `${st + run("MX.build.acc.flee")}+${pd + 5}`);
  assert.ok(run("MX.build.acc.flee") > 0 && !run("MX.build.unmodelled").some(x => /perfect/i.test(x)));
  // the check against the game compares the FLEE number only
  run(`state.job="Thief"`); assert.equal(run(`CHECKS.find(x=>x[0]==="flee")[2]({fleeTxt:"273+1"})`), 273);
  // other skills with data lines: Owl's Eye Lv10 is DEX +10, Faith Lv10 MHP +2000
  assert.equal(b("Hunter", { "owls-eye": 10 }).total.dex - b("Hunter", {}).total.dex, 10);
  run(`state.job="Crusader";C().skills={faith:10}`); assert.deepEqual(JSON.parse(run("JSON.stringify(skillEffects(C()).stat.filter(x=>x[0]==='hp').map(x=>x[3]))")), [2000]);
});

t("option lines typed before the lists aren't lost when the rows replace them", () => {
  run(`state.job="Knight";state.chars={};Object.assign(C(),{mode:"build",build:{base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{headTop:{id:18730,opts:"MaxHP +100, MaxSP +50, EXP +5%, Healing +3%, Movement Speed +5%"}}}})`);
  assert.match(run("optFoot(buildOf(C()).gear.headTop,2)"), /Kept as typed, not counted: EXP \+5%, Healing \+3%, Movement Speed \+5%/);   // shown before any pick
  run("(()=>{const g=buildOf(C()).gear.headTop,rows=BUILD.optRows(g.opts);rows.push({k:'flee',v:3});optSet(g,rows)})()");   // picking a 3rd option in the lists
  assert.deepEqual(JSON.parse(run("JSON.stringify(buildOf(C()).gear.headTop)")), { id: 18730,
    opts: [{ k: "hp", v: 100 }, { k: "sp", v: 50 }, { k: "flee", v: 3 }], optsText: "EXP +5%, Healing +3%, Movement Speed +5%" });
  assert.match(run("optFoot(buildOf(C()).gear.headTop,3)"), /Kept as typed, not counted: EXP \+5%/);
  assert.match(run("optFoot({},5)"), /max 5 options/); assert.equal(run("optFoot({},4)"), "");
  // taken off and put back on, it comes back with them
  run("(()=>{const g=buildOf(C()).gear.headTop;gearPut(C(),g,2289);gearPut(C(),g,18730)})()");
  assert.equal(run("buildOf(C()).gear.headTop.optsText"), "EXP +5%, Healing +3%, Movement Speed +5%");
  assert.equal(run("buildOf(C()).gear.headTop.opts.length"), 3);
  run("optDrop(buildOf(C()).gear.headTop)"); assert.equal(run("optFoot(buildOf(C()).gear.headTop,3)"), "");   // remove
});

t("in-game gear names fill the item and its cards: card prefixes and suffixes, Double / Triple, cut-off names", () => {
  run(`state.job="Thief";state.chars={};Object.assign(C(),{mode:"build",baseLv:60})`);
  const rd = (slot, txt) => JSON.parse(run(`JSON.stringify(readGear(${JSON.stringify(slot)},${JSON.stringify(txt)}))`));
  assert.deepEqual(rd("headTop", "Novice Criatura Academy Hat"), { id: 18730, refine: null, cards: [4545] });   // Novice Poring Card
  // two Hydra Cards ("Bloody"): the 2-slot Damascus, not the 1-slot copy that would drop one; Triple keeps as many as fit
  assert.deepEqual(rd("weapon", "Double Bloody Damascus"), { id: 510132, refine: null, cards: [4035, 4035] });
  assert.deepEqual(rd("weapon", "+7 Triple Bloody Damascus"), { id: 510132, refine: 7, cards: [4035, 4035] });
  assert.equal(rd("weapon", "Bloody Damascus").cards.length, 1);
  // the equipment window cuts long names: "Hard Nordfeld Soldier" is Nordfeld Soldier's Armor with a Pupa Card
  assert.deepEqual(rd("armor", "Hard Nordfeld Soldier"), { id: 450588, refine: null, cards: [4003] });
  assert.deepEqual(rd("weapon", "+5 Double Bloody Damascus"), { id: 510132, refine: 5, cards: [4035, 4035] });
  // one Hydra Card fits all three Damascus copies: the first is filled in, the other two are in alts
  const one = rd("weapon", "Bloody Damascus");
  assert.deepEqual([one, ...one.alts].map(r => r.id).sort(), [1222, 510132, 510137]);
  assert.deepEqual(rd("garment", "+4 Shark Family Muffler"), { id: 480378, refine: 4, cards: [300835] });
  assert.deepEqual(rd("garment", "Baby Shark Muffler [1]"), { id: 480378, refine: null, cards: [300834] });
  // Poo Poo Hat: damage from Demi-Human −10% of its own
  run(`C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{headTop:{id:2289}}};setMx({fx:skillEffects(C())});applyBuild()`);
  assert.deepEqual(JSON.parse(run("JSON.stringify(C().bx.taken.race)")), { "Demi-Human": -10 });
});

t("every monster in a drop list has a picture: its own, or the one whose sprite it shares", () => {
  assert.equal(run("mobPicId(2606)"), 1015);   // Furious Zombie: the client draws it as a Zombie
  assert.equal(run("mobPicId(1015)"), 1015);
  assert.equal(run("mobIcon(1078).includes(' none')"), false);   // Red Plant, drawn from the client
  // only monsters the client doesn't have yet (Glast Heim's) go without
  assert.ok(+run("[...new Set(Object.values(ITEM_INFO).flatMap(x=>(x.d||[]).map(r=>r[0])))].filter(m=>mobIcon(m).includes(' none')).length") <= 10);
});

t("cards carry the name they give their gear: affix before or after the item name", () => {
  const card = id => JSON.parse(run(`JSON.stringify((({affix,affixPos})=>({affix,affixPos}))(BUILD.item(${id})))`));
  assert.deepEqual(card(4035), { affix: "Bloody", affixPos: "prefix" });          // Hydra
  assert.deepEqual(card(4003), { affix: "Hard", affixPos: "prefix" });            // Pupa
  assert.deepEqual(card(4545), { affix: "Novice", affixPos: "prefix" });          // Novice Poring
  assert.deepEqual(card(300834), { affix: "Baby Shark", affixPos: "prefix" });
  assert.deepEqual(card(300835), { affix: "Shark Family", affixPos: "prefix" });
  assert.deepEqual(card(4050), { affix: "of Hermes", affixPos: "suffix" });       // Matyr
  // the client's names win over the database's: A-Ji & Geffen Card is "Azi" on Global, Alarm Card's "of Seeker" goes after the name
  assert.deepEqual(card(300551), { affix: "Azi", affixPos: "prefix" });
  assert.deepEqual(card(4244), { affix: "of Seeker", affixPos: "suffix" });
  // every "of ..." name goes after the item's; the client's postfix table puts three more there (Khalitzburg Card's "Hellborn")
  assert.deepEqual(card(4136), { affix: "Hellborn", affixPos: "suffix" });
  assert.equal(run("CARDS.filter(c=>c.affix&&c.affix.startsWith('of ')&&c.affixPos!=='suffix').length"), 0);
  assert.equal(run("cardName({id:4035})"), "Bloody");
  assert.equal(run("cardName(BUILD.item(4003))"), "Hard");
  // Item info: find card by prefix, by part of it, or from a whole gear name
  const find = q => JSON.parse(run(`JSON.stringify(cardsByAffix(${JSON.stringify(q)}).map(c=>c.id))`));
  assert.deepEqual(find("bloody"), [4035]);
  assert.ok(find("of herm").includes(4050));
  assert.deepEqual(find("+5 Double Bloody Damascus"), [4035]);
  assert.ok(find("Hard Nordfeld Soldier").includes(4003));
  assert.deepEqual(find(" "), []);
});

t("cards any job can slot: Side Winder, Hunter Fly, Vitata", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", hitTxt: "300", crit: 0, aspd: 170, defTxt: "10+10", hitScale: 1, mobInterval: 1.5,
    st: {}, skills: {}, a: AUTO });
  assert.equal(run("JSON.stringify(CRD())"), run("JSON.stringify(CARD_D)"));  // all off for a new job
  const per = run(`perUse(${MOB})`), hp = run(`hpLossPerMin(${MOB})`), fight = run(`fightSec(${MOB})`), sp = run("spNeedPerSec()");
  run("CRD().daSF=true;CRD().daPct=7");                                     // Side Winder: basic attacks hit twice 7% of the time
  near(run(`perUse(${MOB})`), per * 1.07);
  run("C().skills={'double-attack':10}");                                   // a Knight can't learn Double Attack: still the card's 7%
  near(run(`perUse(${MOB})`), per * 1.07);                                  // (a Thief with the card uses the learned level, any weapon)
  run("C().skills={};C().a={...AUTO_,type:'phys',pct:300,sp:10}".replace("AUTO_", JSON.stringify(AUTO)));
  const skillPer = run(`perUse(${MOB})`);
  run("CRD().daSF=false");
  near(run(`perUse(${MOB})`), skillPer);                                    // skills don't double attack
  run(`C().a=${JSON.stringify(AUTO)}`);
  run("CRD().hfOn=true");                                                   // Hunter Fly: HP back from basic attacks
  const hf = run("hfHpPerSec()"), n = run("atkPerSec()") * 5;
  near(hf, (1 - Math.pow(0.95, n)) * 100);
  near(run(`hpLossPerMin(${MOB})`), Math.max(0, hp - hf * 60));
  const raw = run(`defense(${MOB})`).taken;                                  // Hunter Fly and HP regen each come off once
  near(run(`hpLossPerMin(${MOB})`), Math.max(0, raw - hf - run("hpRegenPerSec()")) * 60);
  run("C().a={...C().a,type:'magic'}");                                     // spells don't trigger it
  assert.equal(run("hfHpPerSec()"), 0);
  run(`C().a=${JSON.stringify(AUTO)};CRD().hfOn=false;CRD().vitata=true`);  // Vitata: you cast Heal Lv1 as on a Sage
  const heals = hp / 60 / 357, f = heals * Math.max(0.3, 1 / run("atkPerSec()"));
  near(run(`healsPerSec(${MOB})`), heals);
  near(run(`fightSec(${MOB})`), fight / (1 - f));
  near(run(`withMob(${MOB},()=>spNeedPerSec())`), sp + heals * 13 * 1.25);   // Heal's SP, +25%
  assert.equal(run(`hpLossPerMin(${MOB})`), 0);                             // Heal covers the HP, so no HP items on top
  run("C().hpRegen6=60");                                                   // more HP regen: fewer Heals
  near(run(`healsPerSec(${MOB})`), Math.max(0, raw - 10) / 357);
  run("C().hpRegen6=0");
  run("C().a={...C().a,sp:20}");
  near(run(`withMob(${MOB},()=>spNeedPerSec()-defSP())`), 20 * 1.25 / run("useSec()"));   // skills cost +25% SP
  run("C().mode='build';C().build={gear:{acc1:{id:2607,cards:[4053]}}}");    // build mode: the card in your gear already counts its +25%
  assert.equal(run("vitPct()"), 0);
});

t("cards: Hunter Fly and Dracula copies (box or counted in the gear) roll on every attack, one restore at a time", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed sword", hitTxt: "300", aspd: 170, maxSp: 500, st: {}, skills: {}, a: AUTO });
  const n5 = run("atkPerSec()") * 5, n7 = run("atkPerSec()") * 7;
  run("CRD().hfOn=true");
  near(run("hfHpPerSec()"), (1 - Math.pow(0.95, n5)) * 100);              // 1 copy, as before
  run("CRD().hfN=2");                                                      // 2 copies: twice the rolls, still 100 HP/s at most
  near(run("hfHpPerSec()"), (1 - Math.pow(0.95, 2 * n5)) * 100);
  assert.ok(run("hfHpPerSec()") < 2 * (1 - Math.pow(0.95, n5)) * 100);
  run("CRD().hfN=9"); assert.equal(run("hfCards()"), 4);                    // 1–4
  run("CRD().hfN='';CRD().hfOn=false"); assert.equal(run("hfHpPerSec()"), 0);
  run("CRD().dracOn=true");
  near(run("dracSPPerSec()"), (1 - Math.pow(0.9, n7)) * 20);
  run("CRD().dracN=2");
  near(run("dracSPPerSec()"), (1 - Math.pow(0.9, 2 * n7)) * 20);
  run("CRD().dracOn=false;CRD().dracN=1");
  // build mode counts the copies in the gear, and they count as ticked
  run("C().mode='build';C().build={gear:{weapon:{id:500099,cards:[27266,27266,27268,0]}}}");
  assert.equal(run("cardsInGear(C(),[HUNTER_FLY])"), 2); assert.equal(run("hfCards()"), 2); assert.equal(run("dracCards()"), 1);
  const na = run("atkPerSec()") * 5;
  near(run("hfHpPerSec()"), (1 - Math.pow(0.95, 2 * na)) * 100);
  run("C().mode='status'"); assert.equal(run("hfCards()"), 0);               // status window mode: the boxes again
  // an old save without the counts loads as 1, and a share link keeps a 2
  const app = load({ job: "Knight", current: "s1", sessions: [{ id: "s1", name: "t", mobIds: [], entries: [] }], chars: { Knight: { cards: { hfOn: true, dracOn: true } } } });
  assert.equal(app("CRD().hfN"), 1); assert.equal(app("CRD().dracN"), 1); assert.equal(app("hfCards()"), 1);
  run(`state.job="Knight";state.chars={};CRD().hfOn=true;CRD().hfN=2`);
  const packed = JSON.parse(run(`JSON.stringify(packState(state))`));
  assert.ok(!JSON.stringify(packed).includes('"dracN"'));                   // defaults aren't written
  const back = JSON.parse(run(`JSON.stringify(unpackState(${JSON.stringify(packed)}))`));
  assert.equal(back.chars.Knight.cards.hfN, 2);
});

t("cards: in build mode every Cards row follows the gear, and its tick boxes don't count", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, weapon: "Two-handed sword", hitTxt: "300", aspd: 170, maxSp: 500, st: {}, skills: {}, a: AUTO });
  // every box ticked, nothing in the gear: build mode counts none of them
  run(`Object.assign(CRD(),{vitata:true,daSF:true,creamy:true,phen:true,bbfly:true,hfOn:true,dracOn:true,dpOn:true,killSp:["Brute"]});C().mode="build";C().build={gear:{}}`);
  for (const k of ["vitata", "daSF", "creamy", "phen", "bbfly", "hfOn", "dracOn", "dpOn"]) assert.equal(run(`cdOn("${k}")`), false, k);
  assert.equal(run("JSON.stringify(killSpOn())"), "[]"); assert.equal(run("hfCards()"), 0); assert.equal(run("noBreak()"), false); assert.equal(run("creamyOn()"), false);
  assert.equal(run("vctCards()"), 0); assert.equal(run("vitPct()"), 0);
  // the cards slotted, boxes unticked: each one counts
  run(`Object.assign(CRD(),{vitata:false,daSF:false,creamy:false,phen:false,bbfly:false,hfOn:false,dracOn:false,dpOn:false,killSp:[]});
    C().build={gear:{weapon:{id:500099,cards:[4117,4167,4171,4289]},garment:{id:20864,cards:[4040]},shoes:{id:470011,cards:[4077]},acc1:{id:2607,cards:[4053]},acc2:{id:2607,cards:[27266]}}}`);
  for (const k of ["vitata", "daSF", "creamy", "phen", "dpOn", "hfOn"]) assert.equal(run(`cdOn("${k}")`), true, k);
  assert.equal(run(`cdOn("bbfly")`), false);
  assert.equal(run("JSON.stringify(killSpOn().sort())"), JSON.stringify(["Brute", "Plant"]));
  assert.equal(run("daFactor()"), 1 + run("num(CRD().daPct)") / 100);           // Side Winder
  assert.equal(run("noBreak()"), true); assert.equal(run("vctCards()"), 0);       // Phen's cast +% comes from the gear's own line
  assert.equal(run("creamyOn()"), true); assert.equal(run("hfCards()"), 1);
  assert.equal(run("vitPct()"), 0);                                               // Vitata's SP cost from the gear too
  // status window mode: the boxes again
  run(`C().mode="status"`);
  assert.equal(run(`cdOn("daSF")`), false); assert.equal(run("JSON.stringify(killSpOn())"), "[]");
  run(`CRD().phen=true`); assert.equal(run("vctCards()"), 25);
});

t("cards: a Sage's old Vitata, Hunter Fly and Side Winder settings move out of Sage options", () => {
  const app = load({ job: "Sage", current: "s1", sessions: [{ id: "s1", name: "t", mobIds: [], entries: [] }],
    chars: { Sage: { sage: { hsLv: 10, vitata: false, hfOn: true, hfHp: 120, daSF: true } }, Knight: { sage: { vitata: true } }, Wizard: { sage: { hsLv: 5 } } } });
  const keys = ["vitata", "spBonus", "healSp", "healHp", "hfOn", "hfPct", "hfHp", "daSF", "daPct"];
  assert.equal(app(`JSON.stringify(${JSON.stringify(keys)}.map(k=>state.chars.Sage.cards[k]))`), JSON.stringify([false, 25, 13, 357, true, 5, 120, true, 7]));
  assert.equal(app("Object.keys(CARD_D).filter(k=>k in state.chars.Sage.sage).length"), 0);   // gone from Sage options
  assert.equal(app("state.chars.Sage.sage.hsLv"), 10);
  assert.equal(app("state.chars.Knight.cards"), undefined);                 // only a Sage's settings carry over
  assert.equal(app("JSON.stringify(state.chars.Knight.sage)"), "{}");
  const old = load({ job: "Sage", current: "s1", sessions: [{ id: "s1", name: "t", mobIds: [], entries: [] }], chars: { Sage: { sage: { hsLv: 10 } } } });
  assert.equal(old("state.chars.Sage.cards.vitata"), true);                 // Vitata was on by default in Sage options
  assert.equal(run("state.job='Sage';state.chars={};CRD().vitata"), true);  // and still is for a new Sage
});

t("Energy Coat works on any Mage, Wizard or Sage attack", () => {
  setup("Wizard", { matkTxt: "300+200", aspd: 170, defTxt: "10+10", maxSp: 1000, maxHp: 4000, hitScale: 1, mobInterval: 1.5, spRegen: 40, hpRegen6: 1, st: {}, intTxt: "",
    a: { name: "x", type: "magic", pct: 100, hits: 1, el: "Fire", cast: 0, delay: 1, sp: 1, targets: 1 } });
  assert.equal(run("ecOn()"), false);                                       // off for a new Wizard
  const raw = run(`defense(${MOB})`).taken, sp = run(`withMob(${MOB},()=>spNeedPerSec())`);
  run("ECO().on=true");
  let d = run(`defense(${MOB})`);
  assert.equal(d.red, 30);                                                  // 40 SP per 8 s holds full SP: −30%, 3% of Max SP a hit
  near(d.hp, raw * 0.7 - 1 / 6);                                            // less HP regen (1 per 6 s)
  near(d.ecSP, raw / run(`mobHitDmg(${MOB})`) * 0.03 * 1000);
  near(run(`hpLossPerMin(${MOB})`), d.hp * 60);
  near(run(`withMob(${MOB},()=>spNeedPerSec())`), sp + d.ecSP);
  run("C().a={...C().a,sp:60}");                                            // the skill eats the regen: SP runs low, −6%
  assert.equal(run(`defense(${MOB})`).red, 6);
  run("REC().spItem=\"548\";ECO().spPct=70");              // SP items (Cheese) keep it around 70%: −24%
  assert.equal(run(`defense(${MOB})`).red, 24);
  run("state.job='Knight';state.chars={};ECO().on=true");                   // not a Mage-line job
  assert.equal(run("ecOn()"), false);
});

t("Energy Coat: a Sage's old setting moves out of Sage options", () => {
  const S = [{ id: "s1", name: "t", mobIds: [], entries: [] }];
  const app = load({ job: "Sage", current: "s1", sessions: S, chars: { Sage: { sage: { hsLv: 10, ecOn: false, autoSpPct: 30 } }, Wizard: { sage: { ecOn: true } } } });
  assert.equal(app("JSON.stringify(state.chars.Sage.ec)"), JSON.stringify({ on: false, spPct: 30 }));
  assert.equal(app("'ecOn' in state.chars.Sage.sage||'autoSpPct' in state.chars.Sage.sage"), false);
  assert.equal(app("state.chars.Wizard.ec"), undefined);                    // only a Sage's setting carries over
  const old = load({ job: "Sage", current: "s1", sessions: S, chars: { Sage: { sage: { hsLv: 10 } } } });
  assert.equal(old("JSON.stringify(state.chars.Sage.ec)"), JSON.stringify({ on: true, spPct: 50 }));   // it was on by default
  assert.equal(run("state.job='Sage';state.chars={};ecOn()"), true);       // and still is for a new Sage
});

t("SP regen: Increase SP Recovery adds to auto regen; consumables restore SP / HP over time and cut SP cost", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Wizard", { atkTxt: "100+300", maxSp: 500, maxHp: 4000, spRegen: 0, st: { int: "30" }, intTxt: "30", skills: {}, cons: [], a: AUTO });
  const base = run("regenPerSec()");
  near(base, (1 + 5 + 5) / 8);
  run(`C().skills={"increase-sp-recovery":10}`);                           // Lv 10: 10 × (3 + 0.2% of 500) = 40 SP every 10 s
  assert.equal(run("isrPer10()"), 40); near(run("regenPerSec()"), base + 4);
  run(`C().skills={};C().consItems={"Small Mana Potion":true}`);
  near(run("consSPPerSec()"), 500 * 0.05 / 5); near(run("regenPerSec()"), base + 5);
  run(`C().consItems={};C().cons=[{on:true,name:"",eff:"HP +5% every 5s, SP +2/s"}]`);
  near(run("consHPPerSec()"), 4000 * 0.05 / 5); near(run("consSPPerSec()"), 2);
  run(`C().cons=[];C().consItems={"Mimir's Well":true}`);
  near(run("spCostMul()"), 0.9);
  run(`C().consItems={}`); near(run("spCostMul()"), 1); near(run("consSPPerSec()"), 0);
});

t("event consumables: presets and the effect lines they use", () => {
  setup("Wizard", { atkTxt: "100+300", st: {}, skills: {}, cons: [], fctPct: 10 });
  const lines = eff => run(`JSON.stringify(parseCons(${JSON.stringify(eff)}))`);
  assert.equal(lines("ATK/MATK +30, HIT/FLEE +30"), JSON.stringify({ lines: [["atk", null, null, 30], ["matk", null, null, 30], ["hit", null, null, 30], ["flee", null, null, 30]], bad: [] }));
  assert.equal(JSON.parse(lines("All stats +5")).lines.length, 6);
  assert.equal(lines("Base/Job EXP +50%"), JSON.stringify({ lines: [["exp_base", null, null, 50], ["exp_job", null, null, 50]], bad: [] }));
  assert.equal(lines("Casting cannot be interrupted, Crit damage +5%"), JSON.stringify({ lines: [["no_break", null, null, 1], ["crit_dmg", null, null, 5]], bad: [] }));
  // written the way the item tooltips are
  const kinds = eff => JSON.parse(lines(eff)).lines.map(l => l[0] + " " + l[3]).join(", ");
  assert.equal(kinds("+7 All Stats"), "str 7, agi 7, vit 7, int 7, dex 7, luk 7");
  assert.equal(kinds("HIT/FLEE 30"), "hit 30, flee 30");
  assert.equal(kinds("MHP/MSP +5%"), "hp_percent 5, sp_percent 5");
  assert.equal(kinds("Cri damage / ranged damage / magic damage +5%"), "crit_dmg 5, range_dmg 5, magic_dmg 5");
  assert.equal(kinds("Incoming Heal and Recovery Item effect +20%"), "heal_pct 20, rec_item_pct 20");
  assert.equal(kinds("SP Consumption -5%, Fixed Cast Time -30%"), "sp_cost_percent -5, fct_percent -30");
  // Nordfeld Beer: physical and magic damage against the Boulder Dwarf group, or one of them when the line says so
  assert.equal(lines("Damage to Boulder Dwarves +10%"), JSON.stringify({ lines: [["physical_damage_percent", "monster_group", "boulder_dwarf", 10], ["magic_damage_percent", "monster_group", "boulder_dwarf", 10]], bad: [] }));
  assert.equal(kinds("Physical damage against Boulder Dwarf +5%"), "physical_damage_percent 5");
  // ... which in status-window mode goes on top of the Equipment Stats rows, against Boulder Dwarves only
  run(`C().cons=[{on:true,name:"Nordfeld Beer",eff:"Damage to Boulder Dwarves +10%"}];applyBuild()`);
  assert.equal(run(`JSON.stringify([C().bx.phys.group,C().bx.magic.group])`), JSON.stringify([{ "Boulder Dwarf": 10 }, { "Boulder Dwarf": 10 }]));
  assert.equal(run(`groupMul(C().bx.phys,{name:"Boulder Dwarf Siege Trooper"})`), 1.1);
  assert.equal(run(`groupMul(C().bx.phys,{name:"Poring"})`), 1);
  run(`C().cons=[];applyBuild()`);
  // every preset reads without leftovers
  assert.equal(run(`CONS_PRESETS.flatMap(p=>parseCons(p.eff).bad).join()`), "");
  // fixed cast: only the highest % cut counts
  assert.equal(run("fctPctEff()"), 10);
  // the listed items are ticked by name (c.consItems)
  run(`C().consItems={"Challenge Drink":true}`);
  assert.equal(run("fctPctEff()"), 30); near(run("spCostMul()"), 0.95);
  assert.equal(run("noBreak()"), false);
  run(`C().consItems["Unlimited Drink"]=true`); assert.equal(run("noBreak()"), true);
  run(`C().consItems={}`);
  // an older save's row that is exactly a listed item becomes its tick (an unticked row stays unticked); other rows stay rows
  run(`C().cons=[{on:true,name:"Mimir's Well",eff:"Max SP +10%, SP consumption -10%"},{on:false,name:"Enriched Abrasive",eff:"CRIT +30"},{on:true,name:"Mine",eff:"ATK +5"}]`);
  assert.equal(run(`JSON.stringify(consItemsOf(C()))`), JSON.stringify({ "Mimir's Well": true }));
  assert.equal(run(`C().cons.map(r=>r.name).join()`), "Mine");
  assert.equal(run(`ownRows(C()).map(r=>r.name).join()`), "Mimir's Well,Mine");
  run(`C().cons=[];C().consItems={}`);
  // Growth Elixir: +50% base and job EXP per kill
  const mob = "({id:-4,name:'E',lv:10,exp:100,job:60,drops:[]})";
  run(`state.bonus=0`);
  assert.equal(run(`killExp(${mob})`), 100); assert.equal(run(`killJobExp(${mob})`), 60);
  run(`C().cons=[{on:true,name:"Growth Elixir",eff:"Base/Job EXP +50%"}]`);
  assert.equal(run(`killExp(${mob})`), 150); assert.equal(run(`killJobExp(${mob})`), 90);
  // Unlimited Drink: ranged damage only with a ranged weapon, magic damage only on spells
  const tgt = "({id:-5,name:'T',lv:10,hp:1e9,def:0,mdef:0,race:'Brute',size:'M',el:'Neutral',elv:1})";
  setup("Hunter", { atkTxt: "300+200", weapon: "Bow", st: {}, skills: {}, cons: [], a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const bow0 = run(`bonusMul(${tgt})`);
  run(`C().cons=[{on:true,name:"",eff:"Ranged damage +5%, Magic damage +5%"}]`);
  near(run(`bonusMul(${tgt})`), bow0 * 1.05); near(run(`bonusMul(${tgt},true)`) / bow0, 1.05);
  run(`C().weapon="Dagger"`); near(run(`bonusMul(${tgt})`), bow0);
  // Ale's Blessing: HP / SP items and Heal received +20%
  setup("Merchant", { st: {}, cons: [], potOn: false });
  run(`state.recovery={discount:true}`);
  near(run(`recItem("501").avg`), 45);
  run(`C().consItems={"Ale's Blessing":true}`);
  near(run(`recItem("501").avg`), 54); near(run(`recItem("548").avg`), 32 * 1.2);
  run(`CRD().healHp=100`); near(run(`healHpEff()`), 120);
  // gear (build mode): Heal received adds to the consumables', Heal power multiplies; HP and SP items each by their own bonus
  run("C().bx={...(C().bx||{}),healRecv:2,healPow:3,itemHp:2,itemSp:3}");
  near(run(`healHpEff()`), 100 * 1.22 * 1.03);
  near(run(`recItem("501").avg`), 45 * 1.22);                              // Ale's Blessing +20% and the stone +2%
  run("C().bx={...C().bx,healRecv:0,healPow:0,itemHp:0,itemSp:0}");
  const r0 = run(`hpRegenPerSec(null)`); run("C().bx={...C().bx,hpPer10:10}");  // Recovery Stone (Middle): 10 HP every 10 s
  near(run(`hpRegenPerSec(null)`), r0 + 1); run("C().bx={...C().bx,hpPer10:0}");
  run(`C().cons=[]`);
});

t("SP back from cards: Dracula, Dark Priest, +5 SP per kill, SP recovery %", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", wAtk: 0, wElem: "Neutral", weapon: "Two-handed sword", hitTxt: "300", crit: 0, aspd: 170, maxSp: 500, spRegen: 0,
    st: { int: "30" }, intTxt: "30", skills: {}, a: AUTO });
  const mob = `({...${MOB},race:'Brute'})`, at = code => run(`withMob(${mob},()=>${code})`);
  const base = at("regenPerSec()");
  near(base, (1 + 5 + 5) / 8);                                              // 1 + 500/100 + 30/6 per 8 s
  run("CRD().dracOn=true");                                                 // Dracula: 10% per attack, 20 SP/s for 7 s
  near(at("dracSPPerSec()"), (1 - Math.pow(0.9, run("atkPerSec()") * 7)) * 20);
  near(at("regenPerSec()"), base + at("dracSPPerSec()"));
  run("CRD().dracOn=false;CRD().dpOn=true");                                // Dark Priest: Sages only
  assert.equal(at("dpSPPerSec()"), 0);
  run("CRD().dpOn=false;CRD().killSp=['Brute']");                           // Nereid: +5 SP per Brute kill, over the fight time
  near(at("killSPPerSec()"), 5 / at(`rawFight(${mob})`));
  assert.equal(at(`withMob({...MX.mob,race:'Plant'},killSPPerSec)`), 0);  // other races don't count
  run("C().weapon='Bow'");                                                  // melee only
  assert.equal(at("killSPPerSec()"), 0);
  run("C().weapon='Two-handed spear';C().a={...C().a,type:'phys',name:'Cannon Spear Lv5'}"); // a ranged skill, even with a spear
  assert.equal(at("killSPPerSec()"), 0);
  run(`C().a=${JSON.stringify(AUTO)}`);
  run("C().weapon='Two-handed sword';C().a={...C().a,type:'magic'}");       // physical only
  assert.equal(at("killSPPerSec()"), 0);
  run(`C().a=${JSON.stringify(AUTO)};CRD().killSp=[]`);
  // the Recovery Stone (Lower): 1 SP per kill of any race, any attack, on top of the cards
  run("C().bx={...(C().bx||{}),spKill:1};C().a={...C().a,type:'magic'}");
  near(at("killSPPerSec()"), 1 / at(`rawFight(${mob})`)); assert.equal(at(`killSPPerSec("card")`), 0);
  run(`C().a=${JSON.stringify(AUTO)};C().bx={...C().bx,spKill:0}`);
  near(at("regenPerSec()"), base);
  run("C().eq=[{by:'spRec',v:15}];applyBuild()");                           // Eggyra Card in status window mode: an Equipment stats line
  assert.equal(run("spRegen8()"), Math.floor(11 * 1.15));
  run("C().spRegen=20");                                                    // a typed regen already has it
  assert.equal(run("spRegen8()"), 20);
  setup("Sage", { matkTxt: "300+200", atkTxt: "100+300", wAtk: 0, hitTxt: "300", crit: 0, aspd: 170, st: {}, intTxt: "", cards: { dpOn: true } });
  const hc = at(`withAtk(BASIC,()=>hitChance(${mob}))`) / 100;               // Dark Priest on a Sage: 1 SP per physical hit that lands
  near(at("dpSPPerSec()"), run("atkPerSec()") * hc);
  run("C().mode='build';C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{shoes:{id:470011,cards:[4070]}}};applyBuild()");   // build mode: Eggyra in your shoes
  assert.equal(run("C().bx.spRec"), 15);
});

t("HP regen works like SP regen: worked out unless typed, HP Recovery +% gear, Increase HP Recovery, none when overweight", () => {
  setup("Knight", { atkTxt: "100+300", maxHp: 5000, st: { vit: "40" }, skills: {}, cons: [], eq: [], hpRegen6: 0 });
  assert.equal(run("hpRegen6()"), 8 + 25);                                    // VIT/5 + Max HP/200
  near(run("hpRegenPerSec()"), 33 / 6);
  run("C().eq=[{by:'hpRec',v:10}];applyBuild()");                           // Muka Card in status window mode: an Equipment stats line
  assert.equal(run("hpRegen6()"), Math.floor(33 * 1.1));
  run("C().hpRegen6=50");                                                   // a typed regen already has it
  assert.equal(run("hpRegen6()"), 50);
  run("C().skills={'increase-hp-recovery':10}");                            // Increase HP Recovery Lv 10: 10 × (5 + 0.2% of 5000) per 10 s
  assert.equal(run("ihrPer10()"), 150);
  near(run("hpRegenPerSec()"), 50 / 6 + 15);
  run("C().mode='build';C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{acc1:{id:2607,cards:[4036]}}};applyBuild()");   // build mode: Muka in a ring
  assert.equal(run("C().bx.hpRec"), 10);
});

t("an old \"HP back per minute\" box carries over as the 6 s tick", () => {
  const app = load({ chars: { Knight: { hpRegen: 300 }, Sage: { hpRegen: 0 } } });
  assert.equal(app("state.chars.Knight.hpRegen6"), 30);
  assert.equal(app("state.chars.Knight.hpRegen"), undefined);
  assert.equal(app("state.chars.Sage.hpRegen6"), undefined);
});

t("hits interrupt casts unless Phen or Bloody Butterfly", () => {
  const BOLT = { name: "x", type: "magic", pct: 100, hits: 1, el: "Fire", cast: 2, delay: 0, sp: 10, targets: 1 };
  setup("Wizard", { matkTxt: "300+200", aspd: 170, fleeTxt: "1", hitScale: 1, mobInterval: 1.5, fixedShare: 0, vctPct: 0, st: {}, intTxt: "", a: BOLT });
  const at = code => run(`withMob(${MOB},()=>${code})`);
  const l = 1 / 1.5;                                                        // FLEE 1: every swing lands
  near(at(`hitsOnYou(${MOB})`), l);
  near(run("castSec()"), 2);
  near(at("castEff()"), Math.expm1(l * 2) / l);                              // restarts after each hit: ~2.9 s on average
  near(at("useSec()"), Math.max(Math.expm1(l * 2) / l, 1 / run("atkPerSec()")));
  run("C().hitScale=0");                                                    // nothing reaches you: the plain cast
  near(at("castEff()"), 2);
  run("C().hitScale=1;CRD().phen=true");                                    // Phen: never interrupted, cast +25%
  near(run("castSec()"), 2.5);
  near(at("castEff()"), 2.5);
  run("CRD().phen=false;CRD().bbfly=true");                                 // Bloody Butterfly: +30%
  near(at("castEff()"), 2.6);
  run("CRD().bbfly=false;C().a={...C().a,type:'auto'}");                    // basic attacks have no cast
  near(at("useSec()"), 1 / run("atkPerSec()"));
  run(`C().a=${JSON.stringify(BOLT)};C().mode='build';C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{acc1:{id:2607,cards:[4077]}}};CRD().phen=true;applyBuild()`);
  assert.equal(run("noBreak()"), true);                                     // build mode: Phen in your gear, its +25% counted from there
  assert.equal(run("vctCards()"), 0);
  near(run("C().vctPct"), -25);
});

t("share links leave out defaults and get every value back", () => {
  run(`state.job="Hunter";C().baseLv=67;C().atkTxt="150+210";AC();CRD().hfOn=true;ECO();
    state.job="Sage";C().eq=[{slot:"w",id:1601,ref:7}];G().bolts={Fire:true,Water:false,Wind:true};CRD();ECO();applyBuild();
    state.job="Assassin";C();state.maxSec=40;state.prices={"512":150};
    const s=state.sessions[0];s.mobIds=[1031];s.pauses=[{from:5}];s.entries=[{t:1791227430624,lv:60,pct:0,jpct:0},{t:1791227652213,lv:60,pct:2.44},{t:1791227848687,lv:61,pct:0.5,jpct:3.4,jlv:41}]`);
  const before = JSON.parse(run("JSON.stringify(state)"));
  const packed = run("JSON.stringify(packState(state))");
  assert.ok(packed.length < JSON.stringify(before).length / 2, `packed ${packed.length} of ${JSON.stringify(before).length}`);
  const after = JSON.parse(run(`JSON.stringify(unpackState(JSON.parse(${JSON.stringify(packed)})))`));
  for (const j in before.chars) delete before.chars[j].bx;                     // gear totals: applyBuild works them out again
  // every value the save had comes back; anything new is a default the page would fill in anyway
  const has = (a, b, at) => { if (a && typeof a === "object" && !Array.isArray(a)) for (const k in a) has(a[k], b?.[k], `${at}.${k}`); else assert.deepEqual(b, a, at) };
  has(before, after, "state");
  assert.deepEqual(after.sessions[0].entries, before.sessions[0].entries);
  assert.equal(after.chars.Sage.sage.sfLv, 10);
  assert.equal(run("JSON.stringify(unpackState({sessions:[]}))"), '{"sessions":[]}');  // older links, not packed, load as they are
});

t("share links leave archived sessions out, and open on a session that's left", () => {
  run(`var KEEP_SESS=[state.sessions,state.current];state.sessions=[{id:"a",name:"Alpha",mobIds:[],entries:[],archived:true},{id:"b",name:"Beta",mobIds:[],entries:[]}];state.current="a"`);
  const sh = JSON.parse(run("JSON.stringify(noArchived(state))"));
  assert.deepEqual(sh.sessions.map(s => s.id), ["b"]);
  assert.equal(sh.current, "b");
  assert.equal(run("state.sessions.length"), 2);                              // the page's own sessions stay as they are
  run(`state.current="b"`);
  assert.equal(JSON.parse(run("JSON.stringify(noArchived(state))")).current, "b");
  run(`state.sessions[1].archived=true`);
  const none = JSON.parse(run("JSON.stringify(noArchived(state))"));
  assert.deepEqual([none.sessions.length, none.current], [0, null]);
  run("[state.sessions,state.current]=KEEP_SESS");
});

t("share links get a real two-account backup back", () => {
  const bk = JSON.parse(readFileSync(new URL("tests/fixtures/backup-2-accounts.json", root), "utf8"));
  for (const a of bk.accounts) {
    const r = load(a.data);                                                  // the page as it opens with this account saved
    const before = JSON.parse(r("JSON.stringify(state)")), packed = r("JSON.stringify(packState(state))");
    const after = JSON.parse(r(`JSON.stringify(unpackState(JSON.parse(${JSON.stringify(packed)})))`));
    for (const j in before.chars) delete before.chars[j].bx;
    before.sessions.forEach(s => delete s.walk);                              // worked out again from the snapshot
    const has = (x, y, at) => { if (x && typeof x === "object" && !Array.isArray(x)) for (const k in x) has(x[k], y?.[k], `${at}.${k}`); else assert.deepEqual(y, x, at) };
    has(before, after, a.name);
    assert.ok(packed.length < JSON.stringify(before).length, a.name);
  }
});

t("base-level skills scale only above Lv100, except the three Zero skills missing that check", () => {
  const pre = (job, name) => `({...JOBS.${job}.p.find(p=>p.name.startsWith(${JSON.stringify(name)}))})`;
  setup("Assassin", { baseLv: 60, st: { str: 1, int: 1 } });
  run(`C().a=${pre("Assassin", "Meteor Assault")};C().a.sadd=[]`);
  near(run(`pctEff()`), 1400);                                            // Lv60: no × 60/100
  run(`C().a=${pre("Assassin", "Soul Destroyer")};C().a.sadd=[]`);
  near(run(`pctEff()`), 1500 * 60 / 100);                                 // the bug: × 60/100
  // Attack details says so: a real element for the summary line, so the text renderChar writes can be read back
  run(`globalThis.getEl=document.getElementById;const sum={textContent:""};document.getElementById=id=>id==="atkSummary"?sum:getEl(id);
    C().preset=JOBS.Assassin.p.findIndex(p=>p.name.startsWith("Soul Destroyer"));renderChar()`);
  assert.match(run(`$("atkSummary").textContent`), /Zero bug: .*× 60\/100 at Lv 60\): 900% per hit/);
  run(`C().preset=JOBS.Assassin.p.findIndex(p=>p.name.startsWith("Meteor Assault"));C().a=${pre("Assassin", "Meteor Assault")};C().a.sadd=[];renderChar()`);
  assert.match(run(`$("atkSummary").textContent`), /base level only raises it above Lv100, so no change at Lv 60: 1400% per hit/);
  run(`document.getElementById=getEl`);
  setup("Blacksmith", { baseLv: 72, st: {} });
  run(`C().a=${pre("Blacksmith", "Axe Tornado")};C().a.sadd=[]`);
  near(run(`pctEff()`), 4300 * 72 / 100);
  setup("Rogue", { baseLv: 99, st: {} });
  run(`C().a=${pre("Rogue", "Triangle Shot")};C().a.sadd=[]`);
  near(run(`pctEff()`), 2300 * 99 / 100);
  // a save from before blvBug gets it back from the preset
  run(`C().preset=JOBS.Rogue.p.findIndex(p=>p.name.startsWith("Triangle Shot"));delete C().a.blvBug`);
  assert.equal(run(`C().a.blvBug`), true);
  // Sonic Blow is 100% lower on Zero Global at every level: 1100% at Lv10, 600% at Lv5
  setup("Assassin", { st: {} });
  const sb = `JOBS.Assassin.p.find(p=>p.name.startsWith("Sonic Blow"))`;
  run(`C().skills={"sonic-blow":5,"katar-mastery":4}`);
  assert.equal(run(`levelPreset(${sb},C()).a.pct`), 600);
  run(`C().skills={"sonic-blow":10,"katar-mastery":4}`);
  assert.equal(run(`levelPreset(${sb},C()).a.pct`), 1100);
});

t("shield skills add the shield's weight + 4 × its refine to their %", () => {
  const pre = name => `({...JOBS.Crusader.p.find(p=>p.name.startsWith(${JSON.stringify(name)}))})`;
  setup("Crusader", { st: {}, shieldW: 130, shieldRef: 7 });               // a +7 Shield (weight 130), typed in
  run(`C().a=${pre("Rapid Smiting")}`);
  near(run(`pctEff()`), 2600 + 130 + 4 * 7);
  run(`C().a=${pre("Shield Boomerang")}`);
  near(run(`pctEff()`), 400 + 130 + 4 * 7);
  run(`C().a=${pre("Smite")}`);                                            // Smite takes none of it
  near(run(`pctEff()`), 200);
  // build mode reads the Shield row, not the boxes: a +4 Guard (460058) weighs 30
  run(`C().a=${pre("Rapid Smiting")};C().mode='build';C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{shield:{id:460058,refine:4,cards:[]}}};applyBuild()`);
  assert.equal(run(`BUILD.item(460058).w`), 30);
  near(run(`pctEff()`), 2600 + 30 + 4 * 4);
  run(`C().build.gear={};applyBuild()`);                                   // no shield: no bonus
  near(run(`pctEff()`), 2600);
  // every shield the data has carries its weight: more than 0, but for the Lv.1 / Lv.2 Shield, which the client says weigh 0
  assert.equal(run(`EQUIP.filter(x=>(x.slot||[]).includes("shield")&&!(x.w>0||x.w===0&&/^Lv\\.\\d /.test(x.name))).map(x=>x.name).join()`), "");
  assert.deepEqual([run(`BUILD.item(460048).w`), run(`BUILD.item(460049).w`)], [0, 0]);
  // a preset saved before the flag existed picks it up again
  run(`C().mode='status';C().preset=JOBS.Crusader.p.findIndex(p=>p.name.startsWith("Rapid Smiting"));delete C().a.shw`);
  assert.equal(run(`C().a.shw`), true);
});

t("skill check: Grimtooth, the Monk combo, Acid Bomb and Axe Boomerang", () => {
  const pre = (job, name) => `({...JOBS.${job}.p.find(p=>p.name.startsWith(${JSON.stringify(name)}))})`;
  setup("Assassin", { st: { agi: 50 } });
  run(`C().a=${pre("Assassin", "Grimtooth")}`);
  near(run(`pctEff()`), 300 + 50);                                         // ATK 300% at Lv5 in game, + AGI
  // Raging Quadruple Blow doubles with a knuckle, Raging Thrust adds 5 × STR
  setup("Monk", { st: { str: 40 }, weapon: "Knuckle" });
  run(`C().a=${pre("Monk", "Combo")}`);
  near(run(`pctEff()`), 1000 + 1600 + 5 * 40);
  run(`C().weapon="One-handed mace"`);
  near(run(`pctEff()`), 500 + 1600 + 5 * 40);
  // Acid Bomb: + 10 × the monster's VIT, only when there's a monster
  setup("Alchemist", { baseLv: 90, st: {}, intTxt: "30" });
  run(`C().a=${pre("Alchemist", "Acid Bomb")}`);
  near(run(`pctEff(${MOB})`), 4000 + 2 * 30 + 10 * 30);                    // the Dummy has VIT 30
  near(run(`pctEff()`), 4000 + 2 * 30);
  // Axe Boomerang: + the axe's weight, typed in or from the Weapon row
  setup("Blacksmith", { baseLv: 90, st: {}, weaponW: 250 });
  run(`C().a=${pre("Blacksmith", "Axe Boomerang")}`);
  near(run(`pctEff()`), 500 + 250);
  const axe = run(`EQUIP.find(x=>x.type==="axe_2h"&&x.w>0).id`);
  run(`C().mode='build';C().build={base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:{weapon:{id:${axe},refine:0,cards:[]}}};applyBuild()`);
  near(run(`pctEff()`), 500 + run(`BUILD.item(${axe}).w`));
  // weapons carry their weight; starter and guild weapons weigh nothing
  assert.equal(run(`EQUIP.filter(x=>(x.slot||[]).includes("weapon")&&x.w>0).length>300`), true);
  assert.equal(run(`EQUIP.find(x=>x.name==="Novice Battle Axe").w`), undefined);
});

t("Farm without items: HP and SP out against regen, cards, Heal and Indulge, graded green / yellow / red", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", aspd: 170, defTxt: "10+10", fleeTxt: "0", maxHp: 6000, maxSp: 300, hitScale: 1, mobInterval: 1.5, hpRegen6: 30, spRegen: 8, st: {}, intTxt: "", a: AUTO });
  const sus = (w = 2) => run(`susMob(${MOB},${w})`), F = run(`rawFight(${MOB})`), raw = run(`defense(${MOB})`).taken;
  let s = sus();
  near(s.hpOutM, raw * F / (F + 2) * 60);                              // HP lost only while fighting
  near(s.hpInM, 5 * 60);                                                // regen (30 per 6 s) over fight + walk
  near(s.hpCov, Math.min(100, 5 * (F + 2) / (raw * F) * 100));
  near(s.spCov, 100);                                                   // basic attacks use no SP
  near(s.score, s.hpCov);
  assert.equal(s.cls, s.score >= 99.95 && s.burst < 0.5 ? "good" : s.score >= 50 && s.burst < 1 ? "warnc" : "bad");
  run("C().fleeTxt='500'");                                             // dodge everything you can (95%): far less HP lost
  assert.ok(sus().hpOutM < s.hpOutM && sus().score >= s.score);
  run("C().fleeTxt='0';C().hpRegen6=6000");                             // regen far above the damage: green
  s = sus(); assert.equal(s.score, 100); assert.equal(s.cls, "good");
  run("C().hpRegen6=1;C().maxHp=10");                                   // one kill takes all your HP and you have no Heal: red
  s = sus(); assert.ok(s.burst >= 1); assert.equal(s.cls, "bad");
  // Heal: spare SP pays for it at the learned level, (BaseLv + INT) / 5 × 3 × Lv + MATK per cast
  setup("Crusader", { baseLv: 60, atkTxt: "100+300", matkTxt: "100", aspd: 170, defTxt: "10+10", fleeTxt: "0", maxHp: 6000, maxSp: 600, hitScale: 1, mobInterval: 1.5, hpRegen6: 6, spRegen: 400, st: {}, intTxt: "40", a: AUTO });
  const noHeal = sus();
  run("C().skills={heal:10,faith:10}");
  const h = run("healOpt()");
  assert.equal(h.name, "Heal Lv10"); near(h.hp, Math.floor((60 + 40) / 5) * 3 * 10 + 100); near(h.sp, 40);
  s = sus();
  assert.ok(s.healsM > 0); near(s.healM, s.healsM * h.hp);
  assert.ok(s.hpCov > noHeal.hpCov); assert.equal(s.burst, 0);         // with a Heal, a long fight isn't a threat on its own
  run("C().spRegen=1");                                                 // little spare SP: only as many Heals as it pays for
  const few = sus(); assert.ok(few.healsM < s.healsM && few.hpCov < s.hpCov);
  // Indulge (Sage): spare HP turns into SP at (10 × Lv)% of 10% of Max HP, less its SP
  setup("Sage", { matkTxt: "300+200", aspd: 170, defTxt: "10+10", fleeTxt: "0", maxSp: 300, maxHp: 4000, hitScale: 0, mobInterval: 1.5, hpRegen6: 600, spRegen: 1, st: {}, intTxt: "",
    sage: { hsOn: false, hsAuto: false }, ec: { on: false }, cards: { vitata: false }, a: { ...AUTO, type: "magic", pct: 100, sp: 30, el: "Fire", cast: 1, delay: 1 } });
  const dry = sus();
  assert.ok(dry.spCov < 100 && dry.hpCov === 100);
  run("C().skills={indulge:5,'increase-sp-recovery':1,'magic-rod':1}");
  const ind = run("indulgeOpt()");
  near(ind.sp, 400 * 0.5 - 5);
  s = sus(); assert.ok(s.indsM > 0 && s.spCov > dry.spCov); near(s.indM, s.indsM * ind.sp);
  // a map adds up its monsters by spawns, and comes back on every EXP Hunter row
  setup("Knight", {});
  const mp = run("Object.keys(MAPMOBS).find(mp=>!isClosed(mp)&&mapStats(mp,2))");
  const r = run(`mapStats(${JSON.stringify(mp)},2)`);
  assert.ok(r.sus && r.sus.score >= 0 && r.sus.score <= 100 && ["good", "warnc", "bad"].includes(r.sus.cls));
  // it never changes what the rest of the page counts (SP items stay on for it)
  run(`REC().spItem="548"`); const before = run(`itemsOnNow()`); run(`susMob(${MOB},2)`); assert.equal(run(`itemsOnNow()`), before);
});

t("a map's own count of monsters on you: every monster there, hits add up, FLEE / DEF crowd penalty; room dungeons (Labyrinth Forest 1F / 3F, Sunken Ship) start at 3", () => {
  const AUTO = { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 };
  setup("Knight", { atkTxt: "100+300", aspd: 170, defTxt: "40+60", fleeTxt: "200", maxHp: 6000, hitScale: 1, mobInterval: 1.5, st: {}, a: AUTO });
  const one = run(`({d:dodge(${MOB}),h:hitsOnYou(${MOB}),dmg:mobHitDmg(${MOB})})`);
  near(one.d, 95 + 200 - 250);                                              // one at a time: as before
  const at = n => run(`withMx({mobbed:${n}},()=>({d:dodge(${MOB}),h:hitsOnYou(${MOB}),dmg:mobHitDmg(${MOB})}))`);
  const two = at(2);
  near(two.d, one.d); near(two.h, 2 * one.h); near(two.dmg, one.dmg);       // two: twice the hits, no penalty yet
  const four = at(4);
  near(four.d, Math.max(0, 95 + 200 * 0.8 - 250));                          // 4: FLEE −20%
  near(four.h, 4 * (100 - four.d) / 100 / 1.5);
  near(four.dmg, Math.max(1, 150 * (4000 + 54) / (4000 + 540) - 36));     // DEF −10%: hard 60 → 54, soft 40 → 36
  near(at(20).d, 0);
  near(run(`withMx({mobbed:4},()=>(crowdN(${MOB})))`), 4);   // the map's count wins, aggressive or not
  assert.equal(run(`crowdN(${MOB})`), 1);                                   // elsewhere a passive monster is 1 on you                                                        // FLEE can't go below 0
  run("C().fleeTxt='900'"); near(at(1).d, 95);                              // dodge tops out at 95%: 5% of swings always land
  // per map: Labyrinth Forest defaults to 3, a typed count wins, other maps have none (the Character tab's per-monster count applies)
  assert.equal(run("mobbedOf('maz_d01')"), 3); assert.equal(run("mobbedOf('maz_d03')"), 3); assert.equal(run("mobbedOf('prt_maze02')"), null);
  assert.equal(run("mobbedOf('tre_d01')"), 3); assert.equal(run("mobbedOf('tre_d02')"), 3);              // Sunken Ship's cabins: a room dungeon too
  assert.equal(run("mobbedOf('gon_d02')"), 3); assert.equal(run("mobbedOf('sp_d05')"), 3);               // Kunlun's Chess Terrace, Sphinx B5F
  assert.equal(run("mobbedOf('c_tower4')"), null);                                                       // only a few room warps: normal
  assert.equal(run("ROOM_MAPS.every(mp=>MAPMOBS[mp])"), true);                                           // every room dungeon is a real spawn map assert.equal(run(`mobbedOf(mapKey('pay_dun00'))`), null);
  setup("Knight", { fleeTxt: "100", defTxt: "0+0", hpRegen6: 1, hitScale: 1 });   // the default attack hurts Payon Cave's monsters; no DEF, little regen
  const P = JSON.stringify(run("mapKey('pay_dun00')")), set = n => run(`state.mobbed={[${P}]:${n}}`);
  set(4); assert.equal(run(`mobbedOf(${P})`), 4);
  const hp4 = run(`mapStats(${P},2).hpm`); run("state.mobbed={}"); const hp1 = run(`mapStats(${P},2).hpm`);
  assert.ok(hp4 > hp1); assert.equal(run("MX.mobbed"), null);                     // and nothing outside the map changes
  const s1 = run(`mapStats(${P},2).sus.score`); set(6); assert.ok(s1 >= run(`mapStats(${P},2).sus.score`));
  run("state.mobbed={}");
});

t("preset cast times and delays match the in-game skill table", () => {
  // fixed / variable cast, cooldown and after-cast delay at the preset's level, for every preset the table has a row for
  const bad = run(`(()=>{const out=[];for(const j in JOBS){state.job=j;for(const p of JOBS[j].p){const s=presetSkill(p);if(!s||p.fct==null)continue;
    const r=skRow(s,s.max),near=(a,b)=>Math.abs(a-b)<1e-9;
    if(!near(p.fct,(r[4]||0)/1000)||!near(p.vct,(r[3]||0)/1000)||!near(p.delay,Math.max(r[5]||0,r[6]||0)/1000)||!near(p.gcd||0,(r[5]||0)/1000)||!near(p.cd||0,(r[6]||0)/1000))
      out.push(j+": "+p.name)}}return out.join(", ")})()`);
  assert.equal(bad, "");
});

t("walking comes from the stats a session was logged with: lowering ATK or MATK only adds fight time", () => {
  const bk = JSON.parse(readFileSync(new URL("tests/fixtures/backup-2-accounts.json", root), "utf8"));
  const app = load(bk.accounts[0].data);                                     // a Sage on Spell Fist (Hindsight auto) with 17 sessions
  app("renderAll()");
  assert.equal(app("state.sessions.filter(s=>s.snap&&s.snap.est).length"), 17);   // saved before snapshots: they take today's stats once
  const w0 = app("walkSec()"), maps = app(`JSON.stringify(Object.keys(MAPMOBS).filter(mp=>!isClosed(mp)))`);
  const secs = () => JSON.parse(app(`JSON.stringify(${maps}.map(mp=>{const r=mapStats(mp,walkSec());return r?r.secT:null}))`));
  assert.match(app("walkSrcTxt()"), /^walk calibrated from nrd_dun02 run 8/);
  // the self-check: on every open map, sec / kill never falls when MATK or ATK goes down, and the walking stays put
  let before = secs();
  for (const lower of [`C().matkTxt="114+172"`, `C().matkTxt="114+100"`, `C().atkTxt="29+60"`]) {
    app(`${lower};renderAll()`);
    near(app("walkSec()"), w0, lower);
    const after = secs();
    JSON.parse(maps).forEach((mp, i) => { if (before[i] != null && after[i] != null) assert.ok(after[i] >= before[i] - 1e-9, `${mp}: ${before[i]} → ${after[i]} after ${lower}`) });
    before = after;
  }
  assert.equal(app("C().matkTxt"), "114+100");                               // working a session out puts your character back
  // the reported case: Lv 70, MATK 126+227 then 126+172, with Hindsight on and off: gef_fild06 and mjolnir_05 never get faster
  const two = () => JSON.parse(app(`JSON.stringify(["gef_fild06","mjolnir_05"].map(mp=>{const r=mapStats(mapKey(mp),walkSec());return [r.sec,r.walk,r.secT]}))`));
  for (const hs of [true, false]) {
    app(`C().baseLv=70;C().a={...C().a,hs:${hs}};C().matkTxt="126+227";renderAll()`); const hi = two();
    app(`C().matkTxt="126+172";renderAll()`); const lo = two();
    hi.forEach(([sec, walk, secT], i) => { near(lo[i][1], walk); assert.ok(lo[i][0] > sec && lo[i][2] > secT, `hs ${hs}: ${hi[i]} → ${lo[i]}`) });
  }
});

t("a session keeps the stats it was logged with", () => {
  setup("Knight", { atkTxt: "100+300", hitTxt: "400", wAtk: 0, weapon: "Two-handed spear", wElem: "Neutral", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const t0 = 1e12;
  run(`state.sessions=[{id:'b',name:'b',job:'Knight',mobIds:[1013],entries:[{t:${t0},lv:30,pct:10},{t:${t0 + 36e5},lv:30,pct:15}]}];state.current='b';snapSession(cur())`);   // Wolves
  const w = run("walkSec()");
  near(w, run("pace0(cur(),true).walk"));
  run(`C().atkTxt="100+100";applyConsumables()`);                           // less weapon ATK: longer fights
  near(run("walkSec()"), w);                                                 // the session's walking doesn't move
  assert.ok(run("pace0(cur(),true).walk") < w);                              // (worked out from today's stats it would shrink)
  near(run("sessionPace(cur()).fight") + w, run("sessionPace(cur()).obs"));  // its fight time is the logged one too
  assert.equal(run("C().atkTxt"), "100+100");
  assert.match(run("walkSrcTxt()"), /^walk calibrated from b \(stats from /);
  // logging again takes the stats you have then for the new stretch; the hour logged before keeps its own fight time
  const fOld = run("snapFight(cur(),cur().snap.c)");
  run(`cur().entries.push({t:${t0 + 72e5},lv:30,pct:20});snapSession(cur(),[${t0},${t0 + 36e5}])`);
  assert.equal(run("cur().snapHist.length"), 1);
  const fNew = run("snapFight(cur(),cur().snap.c)"), obs = run("sessionPace(cur()).obs");
  assert.ok(fNew > fOld);
  near(run("walkSec()"), obs - (fOld + fNew) / 2);                          // two equal stretches: half the kills at each fight time
  assert.ok(run("walkSec()") < w && run("walkSec()") > obs - fNew);         // not all of the session at the new stats
  assert.match(run("walkSrcTxt()"), /the entries before keep the stats they were logged with/);
  // logging with stats that don't change the fight time keeps no history
  run(`C().curW=123;cur().entries.push({t:${t0 + 108e5},lv:30,pct:25});snapSession(cur(),[${t0},${t0 + 36e5},${t0 + 72e5}])`);
  assert.equal(run("cur().snapHist.length"), 1);
  // the history survives a share link
  const back = JSON.parse(run("JSON.stringify(unpackState(packState(JSON.parse(JSON.stringify(state)))))"));
  assert.deepEqual(back.sessions[0].snapHist.map(x => [x.t, x.c.atkTxt, "$d" in x]), [[t0 + 36e5, "100+300", false]]);
});

t("a session keeps the EXP bonus % it was logged with: raising it raises EXP / min instead of stretching the walking", () => {
  setup("Knight", { atkTxt: "100+300", hitTxt: "400", wAtk: 0, weapon: "Two-handed spear", wElem: "Neutral", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const t0 = 1e12, wolf = "MOBS.find(m=>m.id===1013)";
  run(`state.bonus=15;state.sessions=[{id:'b',name:'b',job:'Knight',mobIds:[1013],entries:[{t:${t0},lv:30,pct:10},{t:${t0 + 36e5},lv:30,pct:15}]}];state.current='b';snapSession(cur())`);
  assert.equal(run("cur().snap.bonus"), 15);
  const w = run("walkSec()"), kph = run("sessionPace(cur()).kph"), epm = run(`mobRow0(${wolf},walkSec()).epm`);
  run("state.bonus=115");                                                    // a Double EXP weekend: +100 on top of the gear's 15
  near(run("walkSec()"), w);                                                 // the logged hour still took as many kills
  near(run("sessionPace(cur()).kph"), kph);
  near(run(`mobRow0(${wolf},walkSec()).epm`) / epm, run(`killExp(${wolf})`) / run(`withBonus(cur(),()=>killExp(${wolf}))`));
  assert.ok(run(`mobRow0(${wolf},walkSec()).epm`) > epm * 1.8);
  // logging during the weekend takes the new bonus for the session
  run(`cur().entries.push({t:${t0 + 72e5},lv:30,pct:25});snapSession(cur(),[${t0},${t0 + 36e5}])`);
  assert.equal(run("cur().snap.bonus"), 115);
  // the bonus survives a share link
  const back = JSON.parse(run("JSON.stringify(unpackState(packState(JSON.parse(JSON.stringify(state)))))"));
  assert.equal(back.sessions[0].snap.bonus, 115);
  run("state.bonus=0");
});

t("deaths: the EXP a death costs isn't negative EXP / hr", () => {
  const t0 = 1e12, L = run(`lvExp(30,${t0})`), st = es => run(`cur().entries=${JSON.stringify(es)};cur().pauses=[];stats(cur())`);
  // the Died button: your EXP just before (20%), then a second later 10% less
  const b = st([{ t: t0, lv: 30, pct: 10 }, { t: t0 + 36e5, lv: 30, pct: 20 }, { t: t0 + 36e5 + 1000, lv: 30, pct: 10, died: 10 }]);
  near(b.avgRaw, 0.1 * L / ((36e5 + 1000) / 36e5));
  assert.equal(b.deaths, 1);
  near(b.recRaw, 0.1 * L / ((36e5 + 1000) / 36e5));                         // the last minute runs from before the death
  // only the EXP after a death, noted later (the form's "Died since the last entry" or "died" on a pasted line): the 10% comes back
  near(st([{ t: t0, lv: 30, pct: 10 }, { t: t0 + 36e5, lv: 30, pct: 15, died: 10 }]).avgRaw, 0.15 * L);
  // dying at 3%: it takes you to 0%, so only 3% is given back
  near(st([{ t: t0, lv: 30, pct: 0 }, { t: t0 + 36e5, lv: 30, pct: 3 }, { t: t0 + 36e5 + 1000, lv: 30, pct: 0, died: 10 }]).avgRaw, 0.03 * L / ((36e5 + 1000) / 36e5));
  near(st([{ t: t0, lv: 30, pct: 10 }, { t: t0 + 36e5, lv: 30, pct: 5 }]).avgRaw, -0.05 * L);   // a drop not marked as a death still counts
});

t("another tab saved: a stale tab doesn't overwrite it, it adds its new entries and reloads", () => {
  const key = "rozero-farm-planner-v1", sess = (es) => ({ id: "s1", name: "x", mobIds: [], entries: es.map(t => ({ t, lv: 30, pct: t })) });
  const store = { [key]: JSON.stringify({ job: "Knight", current: "s1", tab: "char", sessions: [sess([1, 2])] }) };
  const a = load(null, store), b = load(null, store);                        // two tabs on one account
  for (const tab of [a, b]) tab("globalThis.RELOADS=0;location={reload(){RELOADS++}}");
  a("cur().entries.push({t:3,lv:30,pct:3});save()");
  const rev = JSON.parse(store[key]).rev;
  assert.ok(rev > 0);
  b("cur().entries=cur().entries.filter(e=>e.t!==1);cur().entries.push({t:4,lv:30,pct:4});cur().pauses=[{from:5,to:6}];C().baseLv=55;save()");
  const s = JSON.parse(store[key]);
  assert.deepEqual(s.sessions[0].entries.map(e => e.t), [1, 2, 3, 4]);       // a's entry stays, b's new one is added by time
  assert.deepEqual(s.sessions[0].pauses, [{ from: 5, to: 6 }]);
  assert.equal(s.rev, rev + 1);
  assert.notEqual(s.chars && s.chars.Knight && s.chars.Knight.baseLv, 55);   // b's other changes give way to the newer save
  assert.equal(b("RELOADS"), 1);
  b("cur().entries.push({t:7,lv:30,pct:7});save()");                         // until it has reloaded it writes nothing more
  assert.equal(JSON.parse(store[key]).sessions[0].entries.length, 4);
  a("cur().entries=cur().entries.filter(e=>e.t!==2);save()");               // a, also behind now, merges too: nothing of its own is new
  assert.deepEqual(JSON.parse(store[key]).sessions[0].entries.map(e => e.t), [1, 2, 3, 4]);
  assert.equal(a("RELOADS"), 1);
  const c = load(null, store);                                               // a fresh tab saves as usual
  c("cur().entries=cur().entries.filter(e=>e.t!==2);save()");
  assert.deepEqual(JSON.parse(store[key]).sessions[0].entries.map(e => e.t), [1, 3, 4]);
});

t("HP lost: casters and ranged attackers still take hits; Vitata's Heal covers it instead of HP items", () => {
  const agg = MOB.replace("drops:[]", "drops:[],agg:true");
  setup("Wizard", { matkTxt: "200+300", fleeTxt: "100", defTxt: "10+10", maxHp: 3000, hitScale: 0.3, mobInterval: 1.5, st: { vit: "1" }, a: { name: "x", type: "magic", pct: 100, hits: 3, el: "Fire", cast: 1, delay: 1, sp: 10, targets: 1 } });
  const loss = run(`hpLossPerMin(${agg})`);
  assert.ok(loss > 0);
  near(run(`hpItemsPerMin(${agg})`), loss);
  near(run(`hpTakenPerMin(${agg})`) - run("hpRegenPerSec()") * 60, loss);
  run("CRD().vitata=true");
  assert.ok(run(`hpLossPerMin(${agg})`) > 0);                               // still lost: the Heals cost SP and time instead
  assert.equal(run(`hpItemsPerMin(${agg})`), 0);
  const m = run(`mapStats0("mjolnir_05",2)`);                                // Argiope, Mantis and Driller on Mt. Mjolnir
  assert.ok(m.hpm > 0); assert.equal(m.hpi, 0); assert.equal(m.hpZ, 0);
  setup("Hunter", { atkTxt: "100+300", fleeTxt: "100", defTxt: "10+10", maxHp: 3000, weapon: "Bow", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.ok(run(`hpLossPerMin(${agg})`) > 0);                               // a bow too
});

t("max base level: the EXP Hunter ranks by net zeny, EXP gear lines are flagged", () => {
  setup("Knight", { baseLv: 70 });                                             // 70 is no longer the max since the 12 November 2026 patch
  run("state.tsort={}");
  assert.equal(run("MAX_BASE_LV"), 80);
  assert.equal(run("GOAL_TOP_LV"), 80);                                        // the EXP table runs to 80 since the 12 November 2026 update
  assert.equal(run(`JSON.stringify(tblSort("bestTable"))`), '["epm",-1]');
  run("C().baseLv=MAX_BASE_LV");
  assert.equal(run(`JSON.stringify(tblSort("bestTable"))`), '["net",-1]');
  run(`state.tsort["bestTable@max"]=["zph",-1]`);                            // a column you pick at the max level is kept for it
  assert.equal(run(`JSON.stringify(tblSort("bestTable"))`), '["zph",-1]');
  run("C().baseLv=60");
  assert.equal(run(`JSON.stringify(tblSort("bestTable"))`), '["epm",-1]');
});

t("EXP Hunter: weight columns and calibration to your logs", () => {
  setup("Knight", { atkTxt: "100+300", hitTxt: "400", wAtk: 0, weapon: "Two-handed spear", wElem: "Neutral", maxW: 3000, curW: 300, st: {},
    a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const r = run(`mapStats0("prt_f08",2)`), wk = run(`(()=>{let a=0,n=0;MAPMOBS.prt_f08.forEach(({m,n:c})=>{if(m.boss||m.expUnknown||!isFinite(fightSec(m)))return;a+=c*weightKill(m);n+=c});return a/n})()`);
  near(r.wk, wk);
  near(r.wph, r.wk * 3600 / r.secT);
  near(r.trip, (3000 * 0.7 - 300) / r.wk * r.secT / 3600);                 // kills to 70% × seconds a kill
  run("C().maxW=0;C().st={}");
  assert.equal(run(`mapStats0("prt_f08",2).trip`), null);                    // weight off
  const c = run(`(()=>{const r=mapStats0("prt_f08",2),o={...r};calApply(r,0.5);return {o,r}})()`);
  near(c.r.epm, c.o.epm / 2); near(c.r.secT, c.o.secT * 2);
  near(c.r.net, c.o.zg / 2 - (c.o.zg - c.o.zph) - c.o.hpZ);                // loot halves, hourly costs don't
  assert.equal(run("median([3,1,2])"), 2); assert.equal(run("median([4,1,2,3])"), 2.5); assert.equal(run("median([])"), null);
  // two 2-hour sessions: the one the walking comes from projects exactly; the slower one is under its projection
  const t0 = 1e12, sess = (id, pct) => `{id:'${id}',name:'${id}',job:'Knight',mobIds:[1002],entries:[{t:${t0},lv:30,pct:10},{t:${t0 + 72e5},lv:30,pct:${pct}}]}`;
  run(`state.sessions=[${sess("a", 20)},${sess("b", 15)}];state.current='a';state.sessions.forEach(snapSession)`);
  const cal = run(`calInfo(walkSec())`), at = cal.maps[run("sessMap(cur())")].list;
  assert.equal(cal.n, 2);
  near(at.find(x => x.s.id === "a").ratio, 1);
  const rb = at.find(x => x.s.id === "b").ratio;
  assert.ok(rb < 1);
  near(cal.k, (1 + rb) / 2);
});

t("ignore DEF / MDEF of one race, size, element or boss / normal only lowers that monster's defence", () => {
  setup("Knight", { ignDef: 10, ignMdef: 0 });
  const mob = MOB;                                                     // Brute, Large, Water, normal, DEF 20, MDEF 10
  run(`C().bx={...C().bx,ign:{def:{race:{Brute:20},size:{L:5},ele:{Fire:50},kind:{normal:5}},mdef:{race:{Dragon:15},size:{},ele:{},kind:{boss:30}}}}`);
  near(run(`effDef(${mob})`), 20 * (1 - 0.40));                       // 10 plain + 20 Brute + 5 Large + 5 normal; Fire doesn't match
  near(run(`effMdef(${mob})`), 10);                                    // Dragon and boss don't match
  near(run(`effMdef({...${mob},race:'Dragon'})`), 10 * 0.85);
  near(run(`effDef({...${mob},boss:true})`), 20 * (1 - 0.35));         // not a normal monster
  run(`C().bx.ign.def.race.Brute=200`);
  near(run(`effDef(${mob})`), 0);                                      // at most 100%
});

t("Your numbers: total abilities, the ones for some monsters or skills, the window's settings kept", () => {
  run(`{state.job="Knight";state.chars={};const c=C();c.mode="build";const b=buildOf(c);b.base={str:50,agi:30,vit:10,int:1,dex:30,luk:1};
    const id=n=>EQUIP.find(x=>x.name===n).id;b.gear={weapon:{id:id("Pike"),cards:[4035,4035]},shoes:{id:470466,refine:7}};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()}`);
  const tot = Object.fromEntries(JSON.parse(run("JSON.stringify(abilTotals(MX.build.acc))")).map(x => [x.l, x]));
  assert.equal(tot.FLEE.v, 15); assert.equal(tot.HIT.v, 10);           // Hill Patrol Boots at +7
  assert.equal(tot.MaxHP.v, 200); assert.equal(tot.MaxSP.v, 75);
  assert.equal(tot["ASPD %"].v, 5); assert.equal(tot["ASPD %"].good, true);  // After-attack delay −5% counts as ASPD +5%
  const cond = JSON.parse(run("JSON.stringify(abilCond(MX.build.acc))")).map(x => x.t);
  assert.ok(cond.includes("Physical damage vs Demi-Human +40%"), cond.join(" | ")); // two Hydra Cards
  assert.deepEqual(JSON.parse(run("JSON.stringify(abilTotals(null))")), []);
  // the window: floating or not, where it was dragged, which sections are open
  const nw = s => JSON.parse(load({ numWin: s })("JSON.stringify(state.numWin)"));
  assert.deepEqual(nw(undefined), { on: false, x: null, y: null, secs: { abil: true, cond: true, off: false, farm: true } });
  assert.deepEqual(nw({ on: true, x: "40", y: "x", secs: { abil: false, off: "yes" } }), { on: true, x: 40, y: null, secs: { abil: false, cond: true, off: false, farm: true } });
});

t("gear editor: what refining adds, a set still missing pieces, Winter Snowflake counted, the slot kept", () => {
  const j = s => JSON.parse(run(`JSON.stringify(${s})`));
  // the refine table: DEF = refine² on armor pieces, ATK and MATK by weapon level, nothing on an accessory
  const pick = slot => `EQUIP.find(x=>(x.slot||[]).includes("${slot}")&&!x.refine)`;
  assert.equal(j(`refAddTxt(${pick("armor")},7)`), "Refine +7: DEF +49");
  assert.equal(j(`refAddTxt(EQUIP.find(x=>x.name==="Pike"),7)`), "Refine +7: ATK +14, MATK +14");
  assert.equal(j(`refAddTxt(${pick("accessory")},7)`), "");
  assert.equal(j(`refAddTxt(EQUIP.find(x=>x.name==="Pike"),0)`), "");
  // a set with one piece worn: its name, how many, the ones missing, and none of its bonuses
  const line = j(`(()=>{const st=SETS.find(s=>s.pieces.length>1&&s.pieces.every(p=>{const it=BUILD.item(+String(p).split("-").pop());return it&&!it.type&&(it.slot||[]).length}));
    const it=BUILD.item(+String(st.pieces[0]).split("-").pop()),k=BUILD.SLOTS.find(s=>(it.slot||[]).some(x=>x===s.k||x.startsWith(s.k.replace(/\\d$/,"")))||(it.slot||[]).includes(s.slot));
    if(!k)return null;const gear={[k.k]:{id:it.id}};return {name:st.name,n:st.pieces.length,txt:rowSetLine(gear,k.k).replace(/<[^>]+>/g,"")}})()`);
  assert.ok(line, "a set to test"); assert.ok(line.txt.includes(`${line.name} 1/${line.n}, missing:`), line.txt);
  // Winter Snowflake in the Event equipment slot: physical and magic damage +10%, EXP +10%
  run(`{state.job="Knight";state.chars={};const c=C();c.mode="build";const b=buildOf(c);b.base={str:50,agi:30,vit:10,int:1,dex:30,luk:1};b.gear={};b.special={event:1270114};setMx({fx:skillEffects(C())});applyBuild()}`);
  assert.deepEqual(j("[MX.build.acc.phys.all,MX.build.acc.magic.all,MX.build.acc.exp.all]"), [10, 10, 10]);
  run(`{buildOf(C()).special={};applyBuild()}`);
  assert.deepEqual(j("[MX.build.acc.phys.all,MX.build.acc.exp.all]"), [0, 0]);
  // the slot each tab picked and From storage open or shut, cleaned on load
  const gs = s => JSON.parse(load({ gearSel: s })("JSON.stringify(state.gearSel)"));
  assert.deepEqual(gs(undefined), { normal: "weapon", special: "upper", storeOpen: false });
  assert.deepEqual(gs({ normal: "shoes", special: "event", storeOpen: true }), { normal: "shoes", special: "event", storeOpen: true });
  assert.deepEqual(gs({ normal: "<b>", special: 3, storeOpen: "yes" }), { normal: "weapon", special: "upper", storeOpen: false });
});

t("one more stat point: what it changes, against the monster picked, without touching the character", () => {
  run(`{state.job="Knight";state.chars={};state.calcMobId=1002;const c=C();c.mode="build";const b=buildOf(c);b.base={str:50,agi:30,vit:11,int:1,dex:30,luk:99};
    b.gear={weapon:{id:EQUIP.find(x=>x.name==="Pike").id}};b.check={hp:9999};setMx({fx:skillEffects(C())});applyBuild();applyConsumables()}`);
  const mine = run("JSON.stringify(gearStats())"), before = run("JSON.stringify(C())");   // gearStats fills in a few defaults first
  const d = k => Object.fromEntries(JSON.parse(run(`JSON.stringify(statNextDiff(C(),"${k}"))`)).map(x => [x.key, x]));
  const str = d("str");
  assert.ok(str.atk.dv > 0 && str.atk.good, JSON.stringify(str.atk));
  assert.ok(str.dmg && str.dmg.dv > 0, "damage per hit goes up against Poring");
  assert.equal(str.flee, undefined);                                    // nothing STR doesn't change
  const vit = d("vit");
  assert.ok(vit.hp && vit.hp.dv > 0, "Max HP shows even with an in-game Max HP typed");
  assert.ok(vit.def && vit.def.dv > 0);                              // soft DEF is VIT / 2, so 11 → 12 adds one
  assert.equal(run(`statNextDiff(C(),"luk")`), null);                  // at 99
  assert.equal(run("JSON.stringify(C())"), before);                    // the character is untouched
  assert.equal(run("JSON.stringify(gearStats())"), mine);
});

t("other gear sets: up to 3 worked out next to your gear without touching it, swapped in and out; older saves move over", () => {
  run(`state.job="Knight";state.chars={};state.calcMobId=1002;const c=C();c.mode="build";const b=buildOf(c);b.base={str:50,agi:30,vit:10,int:1,dex:30,luk:1};
    const id=n=>EQUIP.find(x=>x.name===n).id;b.gear={weapon:{id:id("Pike")}};b.check={hp:9999};
    altOf(c,0).gear={weapon:{id:id("Zweihander"),refine:7}};altOf(c,2).gear={weapon:{id:id("Pike"),refine:10}};
    setMx({fx:skillEffects(C())});applyBuild();applyConsumables()`);
  assert.deepEqual(JSON.parse(run("JSON.stringify(altList(C()))")), [0, 2]);   // set 2 is empty
  const mine = run("JSON.stringify(gearStats())"), M = JSON.parse(mine);
  const [S1, S3] = [0, 2].map(i => JSON.parse(run(`JSON.stringify(withSnap(altChar(C(),${i}),gearStats))`)));
  assert.ok(S1.atk > S3.atk && S3.atk > M.atk, `${S1.atk} ${S3.atk} ${M.atk}`);
  assert.equal(M.hp, 9999);                                               // the in-game Max HP typed for your gear
  assert.notEqual(S1.hp, 9999);                                           // doesn't count for the other sets
  assert.equal(run("JSON.stringify(gearStats())"), mine);                 // your gear is untouched afterwards
  assert.equal(run("'alts' in altChar(C(),0).build"), false);
  assert.equal(run("altChar(C(),1)"), null);
  // the formulas table: a value per row for each set
  const f = run("(()=>{const av=[0,2].map(i=>withSnap(altChar(C(),i),()=>refFormulas().vals)),r=refFormulas(av);return [av[0].length,av[1].length,r.vals.length,(r.html.match(/class=\"chg\"/g)||[]).length]})()");
  assert.equal(f[0], f[2]); assert.equal(f[1], f[2]); assert.ok(f[3] > 0);
  // the gear table edits the set picked; Swap wears a set and keeps yours in its place
  run("C().gearEdit='alt2'"); assert.equal(run("gearSet()===altOf(C(),2)"), true);
  run("C().gearEdit='alt7'"); assert.equal(run("gearSet()===buildOf(C())"), true);   // no such set
  run("delete C().gearEdit"); assert.equal(run("gearSet()===buildOf(C())"), true);
  const pike = run("buildOf(C()).gear.weapon.id"), zwei = run("altOf(C(),0).gear.weapon.id");
  run("altSwap(C(),0)"); assert.equal(run("buildOf(C()).gear.weapon.id"), zwei); assert.equal(run("altOf(C(),0).gear.weapon.id"), pike);
  run("altSwap(C(),0)"); assert.equal(run("buildOf(C()).gear.weapon.id"), pike);
  assert.equal(run("altOf(C(),2).gear.weapon.refine"), 10);               // the other sets stay as they were
  assert.equal(run("'alts' in (charSnap().build||{})"), false);           // session snapshots don't keep them
  // as many sets as you add, up to ALT_MAX; removing one moves the ones after it up and the table back to your gear
  run("C().gearEdit='alt2'"); assert.equal(run("altAdd(C())"), 3); assert.equal(run("altN(C())"), 4);
  assert.equal(run("altList(C()).join()"), "0,2");                        // the new one is empty
  run("altDel(C(),0)"); assert.equal(run("altN(C())"), 3); assert.equal(run("altOf(C(),1).gear.weapon.refine"), 10);
  assert.equal(run("altIdx(C())"), -1); assert.equal(run("JSON.stringify(altList(C()))"), "[1]");
  run("while(altAdd(C())>=0);"); assert.equal(run("altN(C())"), run("ALT_MAX")); assert.equal(run("altAdd(C())"), -1);
  // older saves: a Try other gear copy is your character again and the gear tried is set 1; one other set (build.alt) is set 1
  const B = id => ({ base: { str: 9 }, gear: { weapon: { id } } });
  const app = load({ job: "Knight", chars: { Knight: { mode: "build", baseLv: 60, build: B(2), trial: { base: { mode: "build", baseLv: 50, build: B(1) } } },
    Wizard: { mode: "build", gearEdit: "alt", build: { ...B(1), alt: { gear: { weapon: { id: 3 } } } } } } });
  assert.equal(app("state.chars.Knight.baseLv"), 50);
  assert.equal(app("JSON.stringify([state.chars.Knight.build.gear,state.chars.Knight.build.alts[0].gear,'trial' in state.chars.Knight])"), JSON.stringify([{ weapon: { id: 1 } }, { weapon: { id: 2 } }, false]));
  assert.equal(app("JSON.stringify([state.chars.Wizard.build.alts[0].gear,'alt' in state.chars.Wizard.build,state.chars.Wizard.gearEdit])"), JSON.stringify([{ weapon: { id: 3 } }, false, "alt0"]));
  // the three sets that were always there: empty ones at the end go, unless the table is editing one
  const E = { gear: {} }, three = load({ job: "Knight", chars: { Knight: { mode: "build", build: { ...B(1), alts: [E, B(2), E, E] } },
    Wizard: { mode: "build", gearEdit: "alt2", build: { ...B(1), alts: [B(2), null, E] } } } });
  assert.equal(three("JSON.stringify(state.chars.Knight.build.alts)"), JSON.stringify([E, B(2)]));
  assert.equal(three("JSON.stringify(state.chars.Wizard.build.alts)"), JSON.stringify([B(2), E, E]));
});

t("remembered gear: swapping a part out and back keeps its refine, cards and affixes", () => {
  run(`{state.job="Knight";state.chars={};const c=C();c.mode="build";const b=buildOf(c);const id=n=>EQUIP.find(x=>x.name===n).id;
    globalThis.PIKE=id("Pike");globalThis.ZWEI=id("Zweihander");globalThis.CARD=CARDS.find(x=>(x.slot||[]).includes("weapon")).id;
    b.gear={weapon:{id:PIKE,refine:7,cards:[CARD],opts:[{k:BUILD.OPTIONS[0].k,v:5}]}}}`);
  const w = () => JSON.parse(run("JSON.stringify(buildOf(C()).gear.weapon)"));
  run("gearPut(C(),buildOf(C()).gear.weapon,ZWEI)");
  assert.equal(w().id, run("ZWEI")); assert.equal(w().refine, 0); assert.deepEqual(w().cards, []); assert.deepEqual(w().opts, []);   // a new item: +0, bare
  run("buildOf(C()).gear.weapon.refine=4");
  run("gearPut(C(),buildOf(C()).gear.weapon,PIKE)");                                             // back: as it was
  assert.equal(w().refine, 7); assert.deepEqual(w().cards, [run("CARD")]); assert.equal(w().opts.length, 1);
  run("gearPut(C(),buildOf(C()).gear.weapon,ZWEI)"); assert.equal(w().refine, 4); assert.equal(w().opts.length, 0);
  run("memKeep(C(),{id:PIKE,refine:0,cards:[null],opts:[]})"); assert.equal(run("PIKE in memOf(C())"), false);   // nothing to keep
  run("for(let i=0;i<MEM_N+5;i++)memOf(C())[-1-i]={refine:1,cards:[],opts:[],t:i};memKeep(C(),buildOf(C()).gear.weapon)");
  assert.equal(run("Object.keys(memOf(C())).length"), run("MEM_N")); assert.equal(run("ZWEI in memOf(C())"), true);   // the oldest go
  assert.equal(run("'mem' in charSnap().build"), false);
});

t("storage: pieces and sets kept for every character, put back on as stored", () => {
  run(`{state.storage={items:[],sets:[]};state.job="Knight";state.chars={};const c=C();c.mode="build";const b=buildOf(c);const id=n=>EQUIP.find(x=>x.name===n).id;
    globalThis.PIKE=id("Pike");globalThis.ZWEI=id("Zweihander");globalThis.CARD=CARDS.find(x=>(x.slot||[]).includes("weapon")).id;
    b.gear={weapon:{id:PIKE,refine:7,cards:[CARD,null],opts:[{k:BUILD.OPTIONS[0].k,v:5}]}}}`);
  const w = () => JSON.parse(run("JSON.stringify(buildOf(C()).gear.weapon)"));
  assert.equal(run("storeAdd(buildOf(C()).gear.weapon)"), "added");
  assert.equal(run("storeAdd(buildOf(C()).gear.weapon)"), "same");                                // the same piece again: kept once
  assert.deepEqual(JSON.parse(run("JSON.stringify(storage().items[0].cards)")), [run("CARD")]);   // the empty box at the end doesn't count
  run("buildOf(C()).gear.weapon.refine=9"); assert.equal(run("storeAdd(buildOf(C()).gear.weapon)"), "added");   // +9: another piece
  assert.equal(run("storage().items.length"), 2); assert.equal(run("storage().items[0].refine"), 9);           // newest first
  // put the +7 back on over a Zweihander: the Zweihander comes off remembered, the Pike is as stored
  run("gearPut(C(),buildOf(C()).gear.weapon,ZWEI);buildOf(C()).gear.weapon.refine=3");
  run("storePut(C(),-1,['weapon'],storage().items[1])");
  assert.equal(w().id, run("PIKE")); assert.equal(w().refine, 7); assert.deepEqual(w().cards, [run("CARD")]); assert.equal(w().opts.length, 1);
  assert.equal(run("memOf(C())[ZWEI].refine"), 3);
  // the same item worn is replaced by the stored one
  run("storePut(C(),-1,['weapon'],storage().items[0])"); assert.equal(w().refine, 9);
  // another character of the account sees the same storage; a job that can't wear it gets no places
  run("state.job='Wizard'"); assert.equal(run("storage().items.length"), 2); assert.equal(run("storePlaces(storage().items[0]).length"), 0);
  run("state.job='Knight'"); assert.deepEqual(JSON.parse(run("JSON.stringify(storePlaces(storage().items[0]))")), [["weapon"]]);
  // a stored set: put on as your gear; pieces your job can't wear stay off
  assert.equal(run("storeSetAdd(buildOf(C()),'  MVP  ')"), true); assert.equal(run("storage().sets[0].name"), "MVP"); assert.equal(run("storage().sets[0].job"), "Knight");
  run("buildOf(C()).gear={}"); assert.deepEqual(JSON.parse(run("JSON.stringify(storePutSet(C(),-1,storage().sets[0]))")), []); assert.equal(w().refine, 9);
  run("state.job='Wizard';buildOf(C()).mode='build'"); const off = JSON.parse(run("JSON.stringify(storePutSet(C(),-1,storage().sets[0]))"));
  assert.deepEqual(off, ["Pike"]); assert.equal(run("'weapon' in buildOf(C()).gear"), false);
  // storeAll: every piece once (a multi-slot headgear's rows count once), never the arrows
  run("state.job='Knight';storage().items=[]");
  assert.deepEqual(JSON.parse(run("JSON.stringify(storeAll({weapon:{id:PIKE,refine:1},ammo:{id:PIKE},headTop:{id:ZWEI},headMid:{id:ZWEI}}))")), { added: 2, same: 0, full: 0 });
  assert.equal(run("'storage' in charSnap()"), false);                                           // share links don't carry it
  // a save's storage is cleaned when the page loads: bad pieces and sets go, notes are trimmed text
  const two = load({ job: "Knight", storage: { items: [{ id: 1201, refine: "7", cards: [4001, "x"], note: "  for MVPs  " }, { id: "x" }, null],
    sets: [{ name: "Farm", gear: { weapon: { id: 1201 } }, job: "Nope" }, { gear: [] }] } });
  assert.deepEqual(JSON.parse(two("JSON.stringify(state.storage.items)")), [{ id: 1201, refine: 7, cards: [4001, null], opts: [], note: "for MVPs", t: 0 }]);
  assert.equal(two("state.storage.sets.length"), 1); assert.equal(two("'job' in state.storage.sets[0]"), false);
});

t("refine bonuses under a gear row: reached, the next one, the rest", () => {
  // Hill Patrol Boots: FLEE +15, HIT +10 at +7
  const st = r => JSON.parse(run(`JSON.stringify(refFx(BUILD.item(470466),${r}).map(x=>x.st))`));
  assert.deepEqual(st(6), ["", "next"]); assert.deepEqual(st(7), ["", "on"]); assert.deepEqual(st(12), ["", "on"]);
  // several steps: the lowest one not reached is next, the ones after it are off
  const it = run("JSON.stringify(EQUIP.find(x=>(x.g||[]).filter(g=>g.r!=null).length>1).id)");
  const rs = JSON.parse(run(`JSON.stringify(BUILD.item(${it}).g.map(g=>g.r).filter(r=>r!=null))`)), lo = Math.min(...rs);
  const marks = JSON.parse(run(`JSON.stringify(refFx(BUILD.item(${it}),0).filter(x=>x.st).map(x=>x.st))`));
  assert.equal(marks.filter(x => x === "next").length, rs.filter(r => r === lo).length); assert.equal(marks.filter(x => x === "off").length, rs.filter(r => r !== lo).length);
  assert.match(run("refFxLine(BUILD.item(470466),7)"), /class="ref-on"[^>]*>at \+7: FLEE \+15, HIT \+10</);
  assert.equal(run("refFxLine(null,0)"), "");
  // Storage lists only the refine bonuses, marked at the stored piece's refine
  assert.match(run("storeDet({id:470466,refine:6,cards:[],opts:[]})"), /class="storeRef"><span class="ref-next"[^>]*>at \+7: FLEE \+15, HIT \+10<\/span><\/div>/);
  assert.doesNotMatch(run("storeDet({id:470466,refine:7,cards:[],opts:[]})"), /MaxSP/);
  assert.equal(run("storeDet({id:BUILD.item(470466)&&EQUIP.find(x=>!(x.g||[]).some(g=>g.r!=null)).id,refine:5,cards:[],opts:[]})"), "");
});

t("stored sets: each piece's refine bonuses, and the item sets they complete with a combined refine marked", () => {
  // Expedition Set (Physical): manteau, armor, ring, boots; ATK +20, and at combined refine +21 cast and attack delay -5%
  const gear = r => JSON.stringify({ garment: { id: 20868, refine: r }, armor: { id: 15221, refine: 7 }, acc1: { id: 28540, refine: 0 }, shoes: { id: 22151, refine: 7 } });
  const done = r => JSON.parse(run(`JSON.stringify(setsDone(${gear(r)}).map(d=>[d.st.slug,d.sum]))`));
  assert.deepEqual(done(6), [["expedition-physical-set", 20]]);
  assert.match(run(`storeSetFx({gear:${gear(6)}})`), /<b>Expedition Set \(Physical\)<\/b>: ATK \+20 · <span class="ref-next"[^>]*>combined refine \+21:/);
  assert.match(run(`storeSetFx({gear:${gear(7)}})`), /<span class="ref-on" title="Counted: the pieces' refines add up to \+21">combined refine \+21:/);
  // a piece missing: no set
  assert.deepEqual(JSON.parse(run(`JSON.stringify(setsDone({garment:{id:20868,refine:7},armor:{id:15221,refine:7}}))`)), []);
  // a piece's own refine bonus is listed by name
  assert.match(run(`storeSetFx({gear:{shoes:{id:470466,refine:7}}})`), /storeRefOf">\+7 Hill Patrol Boots:<\/span> <span class="ref-on"/);
  assert.equal(run(`storeSetFx({gear:{}})`), "");
  // under the Equipment table: the sets the gear being edited completes, hidden when none
  run(`globalThis.gsGet=document.getElementById;globalThis.gsEl={};document.getElementById=id=>id==="gearSets"?gsEl:gsGet(id)`);
  run(`renderGearSets({gear:${gear(7)}})`);
  assert.equal(run(`gsEl.hidden`), false);
  assert.match(run(`gsEl.innerHTML`), /<b title="Expedition Manteau\n[^"]*">Expedition Set \(Physical\)<\/b>: ATK \+20 · <span class="ref-on"/);
  // under a stored piece: the sets it belongs to, its pieces on hover, with the set's bonuses
  assert.match(run(`storeDet({id:22151,refine:7,cards:[],opts:[]})`), /<div class="storeRef storeSetFx"><b title="Expedition Manteau\n[^"]*">Expedition Set \(Physical\)<\/b> \(4 pieces\): ATK \+20 · combined refine \+21:/);
  assert.doesNotMatch(run(`storeDet({id:470466,refine:7,cards:[],opts:[]})`), /storeSetFx/);
  assert.equal(run(`JSON.stringify(setsWith(0,[]))`), "[]");
  run(`renderGearSets({gear:{}})`);
  assert.equal(run(`gsEl.hidden`), true);
  run(`document.getElementById=gsGet`);
});

t("take off: a row or every row, remembered; a multi-slot headgear leaves every row it fills", () => {
  run(`{state.job="Knight";state.chars={};const c=C();c.mode="build";const id=n=>EQUIP.find(x=>x.name===n).id;globalThis.PIKE=id("Pike");
    const hat=EQUIP.find(x=>(x.slot||[]).includes("head_upper")&&(x.slot||[]).includes("head_middle"));globalThis.HAT=hat.id;
    buildOf(c).gear={weapon:{id:PIKE,refine:7},headTop:{id:HAT,refine:2},headMid:{id:HAT,refine:2},acc1:{id:2601},acc2:{id:2601}}}`);
  run("gearOff(C(),buildOf(C()),'headMid')");
  assert.equal(run("'headTop' in buildOf(C()).gear || 'headMid' in buildOf(C()).gear"), false); assert.equal(run("memOf(C())[HAT].refine"), 2);
  run("gearOff(C(),buildOf(C()),'shield')");                                                     // an empty row: nothing happens
  assert.equal(run("gearOffAll(C(),buildOf(C()))"), 3);                                          // the Pike and both rings
  assert.equal(run("Object.keys(buildOf(C()).gear).length"), 0); assert.equal(run("memOf(C())[PIKE].refine"), 7);
  // where Storage floats is kept per account: whole pixels, or null for the corner
  const f = load({ job: "Knight", storeFloat: { on: true, x: "12.4", y: "x" } });
  assert.deepEqual(JSON.parse(f("JSON.stringify(state.storeFloat)")), { on: true, shut: false, x: 12, y: null });
  assert.deepEqual(JSON.parse(load()("JSON.stringify(state.storeFloat)")), { on: false, shut: false, x: null, y: null });
});

t("named gear sets: renaming, the name going with the gear on Swap, and saved loadouts from older saves coming in as sets", () => {
  run(`{state.job="Knight";state.chars={};const c=C();c.mode="build";const id=n=>EQUIP.find(x=>x.name===n).id;
    globalThis.PIKE=id("Pike");globalThis.ZWEI=id("Zweihander");buildOf(c).gear={weapon:{id:PIKE,refine:7}}}`);
  run("altAdd(C());altAdd(C());altOf(C(),0).gear={weapon:{id:ZWEI,refine:9}}");
  assert.equal(run("altName(C(),0)"), "Set 1");
  run("altRename(C(),0,'  Boss  ')"); assert.equal(run("altName(C(),0)"), "Boss");
  run("altRename(C(),1,'x'.repeat(99))"); assert.equal(run("altName(C(),1).length"), run("SET_NAME_MAX"));
  run("altRename(C(),1,' ')"); assert.equal(run("altName(C(),1)"), "Set 2"); assert.equal(run("'name' in altOf(C(),1)"), false);
  assert.equal(run("setLabel(0)"), "Boss"); assert.equal(run("setLabel(-1)"), "My gear");
  // Swap: Boss's gear is yours and keeps its name; your gear goes to the set, unnamed; swapping back puts both back
  run("altSwap(C(),0)"); assert.equal(run("buildOf(C()).gear.weapon.id"), run("ZWEI")); assert.equal(run("buildOf(C()).setName"), "Boss");
  assert.equal(run("altName(C(),0)"), "Set 1"); assert.equal(run("altOf(C(),0).gear.weapon.id"), run("PIKE"));
  assert.equal(run("'setName' in charSnap().build || 'setName' in altChar(C(),0).build"), false);
  run("altSwap(C(),0)"); assert.equal(run("altName(C(),0)"), "Boss"); assert.equal(run("'setName' in buildOf(C())"), false);
  assert.equal(run("altOf(C(),0).gear.weapon.id"), run("ZWEI"));
  // older saves: each saved loadout is a named set; one with the same gear as a set names it (if it has none)
  const G = id => ({ weapon: { id, refine: 1 } }), lo = (name, id) => ({ name, gear: G(id), stones: {}, special: {} });
  const old = load({ job: "Knight", chars: { Knight: { mode: "build", build: { base: {}, gear: G(1),
    alts: [{ gear: G(2) }, { name: "Mine", gear: G(3) }], loadouts: [lo("Farm", 1), lo(" Boss ", 2), lo("Other", 3), null, lo("", 4)] } } } });
  const ob = JSON.parse(old("JSON.stringify(state.chars.Knight.build)"));
  assert.deepEqual(ob.alts.map(a => [a.name, a.gear.weapon.id]), [["Boss", 2], ["Mine", 3], ["Farm", 1], [undefined, 4]]);
  assert.equal("loadouts" in ob, false);
  // more than ALT_MAX sets: the ones that don't fit wait, and come in as a set is removed
  const many = load({ job: "Knight", chars: { Knight: { mode: "build", build: { base: {}, gear: {},
    alts: Array.from({ length: 9 }, (_, i) => ({ gear: G(100 + i) })), loadouts: [lo("A", 1), lo("B", 2), lo("C", 3)] } } } });
  assert.equal(many("altN(C())"), 10); assert.equal(many("altName(C(),9)"), "A");
  assert.equal(many("JSON.stringify(buildOf(C()).loadouts.map(x=>x.name))"), JSON.stringify(["B", "C"]));
  many("altDel(C(),0)"); assert.equal(many("altN(C())"), 10); assert.equal(many("altName(C(),9)"), "B");
  assert.equal(many("buildOf(C()).loadouts.length"), 1);
  many("altDel(C(),0)"); assert.equal(many("altName(C(),9)"), "C"); assert.equal(many("'loadouts' in buildOf(C())"), false);
});

t("crowds: aggressive or assisting monsters gang up, and from 3 at once FLEE and DEF drop", () => {
  const agg = MOB.replace("drops:[]", "drops:[],agg:true"), calm = MOB;
  setup("Knight", { atkTxt: "100+300", fleeTxt: "240", defTxt: "20+40", maxHp: 5000, hitScale: 0.3, mobInterval: 1.5, st: { vit: "1" }, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`crowdN(${calm})`), 1); assert.equal(run(`crowdN(${agg})`), 2);         // 2 unless you change it
  assert.equal(run(`crowdN({...${calm},assist:true})`), 2);                                // assist counts like aggressive
  near(run(`hitsOnYou(${agg})`), 2 * run(`hitsOnYou(${calm})`));                         // two swinging, no penalty yet
  near(run(`dodge(${agg})`), 85);                                                         // 95 + 240 − 250
  run("C().crowd=4");
  near(run(`dodge(${agg})`), 95 + 240 * 0.8 - 250);                                      // FLEE −20% with 4 on you
  near(run("crowdDef(4)"), 0.9);
  const hard = 40 * 0.9, soft = 20 * 0.9;                                                 // DEF −10%
  near(run(`mobHitDmg(${agg})`), Math.max(1, 150 * (4000 + hard) / (4000 + 10 * hard) - soft));
  run("C().crowd=null");
  assert.equal(run(`crowdN(${agg})`), 2);
});

t("poison: monsters with Poison Attack poison you part of the time: HP drain, no regen, VIT DEF −25%", () => {
  assert.equal(run(`JSON.stringify(MOBS.find(m=>m.name==="Argiope").poison)`), "[3,500,5000]");   // rAthena: Lv 3, 5% a swing, 5 s delay
  assert.equal(run(`MOBS.find(m=>m.name==="Wolf").assist`), true);
  const pm = MOB.replace("drops:[]", "drops:[],poison:[3,500,5000]");
  setup("Knight", { atkTxt: "100+300", fleeTxt: "100", defTxt: "20+40", maxHp: 5000, hitScale: 0.3, mobInterval: 1.5, baseLv: 50, st: { vit: "0", luk: "0" }, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  assert.equal(run(`poisonUp(${MOB})`), 0);
  // 1 monster: 0.2 swings/s reach you, 5% try it → once every 100 s + 5 s delay; dodge 0 so it lands (120%, capped at 100%); 60% to poison
  const a = 1 / (5 + 1 / (0.2 * 0.05)) * 0.6, D = 60, u = a * D / (1 + a * D);
  near(run(`poisonUp(${pm})`), u);
  near(run("poisonHpPerSec()"), 2 + 75);                                                  // 2 + 1.5% of 5000
  const d = run(`defense(${pm})`);
  near(d.psn, u * 77);
  near(run(`hpRegenPerSec(${pm})`), run("hpRegenPerSec(null)") * (1 - u));                // no natural regen while poisoned
  near(run(`regenPerSec(${pm})`), run("regenPerSec(null)") * (1 - u));
  near(run(`mobHitDmg(${pm})`), 150 * 4040 / 4400 - 20 * (1 - 0.25 * u));               // VIT DEF −25% while poisoned
  run(`C().st={vit:"50",luk:"20"};applyConsumables()`);                                  // VIT and LUK resist it
  const a2 = 1 / (5 + 1 / (0.2 * 0.05)) * Math.max(0, 0.6 * 0.5 - 20 / 1000), D2 = 60 * (1 - 0.0075 * 50) - 2;
  near(run(`poisonUp(${pm})`), a2 * D2 / (1 + a2 * D2));
});

t("damage per hit and hits to die: your hit, its hits on you through your DEF, and its ATK skills", () => {
  setup("Knight", { atkTxt: "100+300", fleeTxt: "100", defTxt: "20+40", maxHp: 5000, crit: 0, hitScale: 0.3, mobInterval: 1.5, st: { vit: "1" }, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  // your hit: the one the farming maths uses (no Duple Light or Spell Fist, so low = average = high), with uses per kill
  const y = run(`yourHit(${MOB})`), one = run(`dmgPerHit(${MOB})+leftDmg(${MOB})`);
  assert.deepEqual([y.lo, y.avg, y.hi], [one, one, one]);
  assert.equal(y.uses, run(`usesPerKill(${MOB})`));
  assert.equal(y.crit, null);                                                            // no CRIT: no crit line
  run("C().crit=40");
  const yc = run(`yourHit(${MOB})`);
  assert.ok(yc.critCh > 0); assert.equal(yc.crit, Math.floor(one * run("critMul()")));   // a crit as useAvg counts it
  // its hits on you: ATK 100–200 through hard DEF 40 and soft DEF 20 (one monster, no crowd cut), 5,000 HP
  const at = atk => atk * 4040 / 4400 - 20, h = run(`mobHit(${MOB})`);
  near(h.lo, at(100)); near(h.avg, at(150)); near(h.hi, at(200));
  near(h.avg, run(`mobHitDmg(${MOB})`));                                                 // the same hit HP lost / min counts
  assert.equal(h.die, Math.ceil(5000 / at(150)));                                        // 43
  assert.equal(h.few, Math.ceil(5000 / at(200))); assert.equal(h.many, Math.ceil(5000 / at(100)));
  assert.equal(h.skill, null);
  assert.equal(run("hitsToDie(100,500)"), 5); assert.equal(run("hitsToDie(99,500)"), 6); // the hit that takes it to 0 kills
  assert.equal(run("hitsToDie(0,500)"), null); assert.equal(run("hitsToDie(100,0)"), null);
  // damage-taken cuts count (gear's −20% from Brute, as in takenMul)
  const cut = run(`(()=>{const c=C(),k=c.bx;c.bx={taken:{race:{Brute:-20},size:{},ele:{},kind:{}}};try{return mobHit(${MOB}).avg}finally{c.bx=k}})()`);
  near(cut, at(150) * 0.8);
  // skills: Bash Lv 10 is ATK 400% (its skill text), from its average ATK; Double Strafe hits twice; magic and monster-only skills have no numbers
  assert.deepEqual(JSON.parse(run("JSON.stringify(mskAtk(5,10))")), { pct: 400, hits: 1 });
  assert.equal(run("mskAtk(46,4)").hits, 2);
  assert.equal(run("mskAtk(19,5)"), null);                                               // Fire Bolt: magic
  assert.equal(run("mskAtk(197,1)"), null);                                              // Emotion
  assert.equal(run("mskAtk(5,11)"), null);                                               // past the levels the text has
  const sk = MOB.replace("drops:[]", "drops:[],skills:[[197,'Idling',1,5,0,5000,'',1],[5,'Attacking',10,5,0,5000,'',1]]");
  const bash = run(`mobSkillHit(${sk},5,10)`);
  near(bash.per, at(600)); assert.equal(bash.die, Math.ceil(5000 / at(600)));
  assert.deepEqual(JSON.parse(run(`JSON.stringify(mobHit(${sk}).skill)`)), { name: "Bash", lv: 10, die: bash.die, per: bash.per, hits: 1 });
  // the Monsters table and the map list read them off the monster's row
  const r = run(`(()=>{const r=mobRow0(${sk},0);return {hit:r.hit,mob:r.mob,uses:r.uses}})()`);
  assert.equal(r.mob.die, 43); assert.equal(r.mob.skill.die, bash.die); assert.equal(r.hit.uses, r.uses);
  assert.equal(run("dieLeast(" + JSON.stringify(r.mob) + ")"), bash.die);
  // no ATK data: "?"; no Max HP: no hits to die
  assert.equal(run(`mobHit({...${MOB},atkMin:null,atkMax:null})`), null);
  run("C().maxHp=0"); assert.equal(run(`mobHit(${MOB}).die`), null);
  assert.deepEqual([1, 3, 4, 6, 7, null].map(n => run(`dieCls(${n})`)), ["bad", "bad", "warnc", "warnc", "good", ""]);
});

t("a fresh session is named after its map and follows it while the name is the default", () => {
  run(`cur().name="New session";toggleSessMob(25328)`);
  assert.equal(run(`cur().name`), run(`mapLabel(sessMap(cur()))`));
  assert.equal(run(`cur().name`), "Nordfeld Cave 2F (nrd_dun02)");
  run(`toggleSessMob(25329)`);                                       // same map: still its name
  assert.equal(run(`cur().name`), "Nordfeld Cave 2F (nrd_dun02)");
  run(`cur().name="my run";toggleSessMob(25329)`);                    // a name you typed is kept
  assert.equal(run(`cur().name`), "my run");
});

t("Equipment and Cards tabs: effects text, filters and job names", () => {
  assert.equal(run(`fxLine(["damage_percent","race","demi_human",20])`), "Physical damage vs Demi-Human +20%");
  assert.equal(run(`fxLine(["str",null,null,2])`), "STR +2");
  assert.equal(run(`fxLine(["matk_percent",null,null,1,2])`), "MATK +1% per 2 refines");
  assert.equal(run(`fxLine(["skill_damage_percent",null,null,20,null,"Sonic Blow"])`), "Sonic Blow: Skill damage +20%");
  assert.equal(run(`fxLine(["magic_damage_percent","element","fire",10])`), "Fire magic damage +10%");
  assert.equal(run(`fxGroup({r:7,b:[["hp",null,null,150],["sp",null,null,50]]})`), "at +7: MaxHP +150, MaxSP +50");
  assert.equal(run(`jobsTxt(BUILD.item(480378))`), "All but Novice");                                // Muffler
  assert.equal(run(`jobsTxt(BUILD.item(1407))`), "Swordsman");                                      // Pike
  assert.equal(run(`jobsTxt(BUILD.item(2607))`), "All jobs");                                       // Clip: no job list
  assert.equal(run(`gearKind(BUILD.item(5093))`), "Upper / Middle headgear");                      // Coif
  const ok = (id, f, job = "Knight") => run(`eqDbOk(BUILD.item(${id}),{...EQDB_D,...${JSON.stringify(f)}},${JSON.stringify(job)})`);
  assert.equal(ok(1407, {}), true);                                                                   // a Knight wears Swordsman gear
  assert.equal(ok(1407, {}, "Mage"), false);                                                          // "Your job" by default
  assert.equal(ok(1407, { job: "" }, "Mage"), true);
  assert.equal(ok(1407, { type: "w:spear_1h" }), true); assert.equal(ok(1407, { type: "w:dagger" }), false); assert.equal(ok(1407, { type: "a:" }), false);
  assert.equal(ok(2607, { type: "a:accessory" }), true); assert.equal(ok(5093, { type: "a:head_middle", job: "" }), true);
  assert.equal(ok(1407, { slots: "3" }), true); assert.equal(ok(1407, { slots: "1+" }), true); assert.equal(ok(1168, { slots: "1+" }), false);
  assert.equal(ok(1168, { atk: "200" }), true); assert.equal(ok(1168, { atk: "201" }), false);
  assert.equal(ok(1168, { lvMin: "50" }), false); assert.equal(ok(1168, { lvMax: "48" }), true);
  assert.equal(ok(1407, { q: "pik" }), true); assert.equal(ok(1407, { q: "#1407" }), true);
  const cd = (id, f) => run(`cardDbOk(BUILD.item(${id}),{...CARDDB_D,...${JSON.stringify(f)}})`);
  assert.equal(cd(4122, { slot: "head" }), true); assert.equal(cd(4053, { slot: "accessory" }), true); assert.equal(cd(4035, { slot: "armor" }), false);
  assert.equal(cd(4053, { q: "healing" }), true);                                                    // its in-game name
  assert.equal(cd(4035, { q: "demi-human" }), true);                                                 // its effect
});

t("Equip from the Equipment and Cards tabs: into your gear or another set, headgear in every row it covers, cards in a slot", () => {
  run("state.job='Knight';C().mode='build'");
  assert.equal(run(`JSON.stringify(eqPlaces(BUILD.item(1407),'Knight'))`), JSON.stringify([["weapon"]]));
  assert.equal(run(`JSON.stringify(eqPlaces(BUILD.item(1207),'Assassin'))`), JSON.stringify([["weapon"], ["shield"]]));   // dual wield
  assert.equal(run(`JSON.stringify(eqPlaces(BUILD.item(2607),'Knight'))`), JSON.stringify([["acc1"], ["acc2"]]));
  assert.equal(run(`JSON.stringify(eqPlaces(BUILD.item(5093),'Knight'))`), JSON.stringify([["headTop", "headMid"]]));
  run("eqPut(C(),-1,['weapon'],1407);buildOf(C()).gear.weapon.refine=7");
  assert.equal(run("buildOf(C()).gear.weapon.id"), 1407);
  run("eqPut(C(),-1,['headTop','headMid'],5093)");                                                  // Coif covers upper and middle
  assert.equal(run("JSON.stringify([buildOf(C()).gear.headTop.id,buildOf(C()).gear.headMid.id])"), "[5093,5093]");
  run("eqPut(C(),-1,['headTop'],2217)");                                                             // Biretta: the Coif comes off both rows
  assert.equal(run("JSON.stringify([buildOf(C()).gear.headTop.id,'headMid' in buildOf(C()).gear])"), "[2217,false]");
  // a new set: only that item on, your gear untouched
  run("const i=altAdd(C());eqPut(C(),i,['weapon'],530055)");
  assert.equal(run("JSON.stringify([buildOf(C()).alts[0].gear.weapon.id,buildOf(C()).gear.weapon.id])"), "[530055,1407]");
  assert.equal(run("JSON.stringify(wornIn(C(),1407))"), JSON.stringify(["My gear"]));
  assert.equal(run("JSON.stringify(wornIn(C(),530055))"), JSON.stringify(["Set 1"]));
  // a weapon card: 3 boxes on your Pike, 4 on the set's Pike; none for a garment card
  const ts = JSON.parse(run("JSON.stringify(cardTargets(C(),BUILD.item(4035)).map(x=>[x.set,x.row,x.box]))"));
  assert.equal(ts.length, 7); assert.deepEqual(ts[0], [-1, "weapon", 0]); assert.deepEqual(ts[6], [0, "weapon", 3]);
  assert.equal(run("cardTargets(C(),BUILD.item(4102)).length"), 0);
  run("cardPut(C(),-1,'weapon',2,4035)");
  assert.equal(run("JSON.stringify(buildOf(C()).gear.weapon.cards)"), JSON.stringify([null, null, 4035]));
  assert.equal(run("JSON.stringify(wornIn(C(),4035,true))"), JSON.stringify(["My gear"]));
  // swapping the Pike out and back keeps its refine and card
  run("eqPut(C(),-1,['weapon'],1168);eqPut(C(),-1,['weapon'],1407)");
  assert.equal(run("JSON.stringify([buildOf(C()).gear.weapon.refine,buildOf(C()).gear.weapon.cards])"), JSON.stringify([7, [null, null, 4035]]));
  // a set made here has no "Special equipment" difference from your gear when neither has any
  run("buildOf(C()).special={own:[]};delete buildOf(C()).alts[0].special");
  assert.equal(run("altDiff(C(),0).includes('Special equipment')"), false);
});

t("Equipment and Cards tabs: each item's cell in the icon and card picture sheets", () => {
  const S = JSON.parse(run("JSON.stringify(ICON_SHEETS)"));
  for (const k of ["gear", "card"]) assert.equal(new Set(S[k].ids).size, S[k].ids.length, `${k} ids repeat`);
  const at = (k, id) => S[k].ids.indexOf(id), pos = (k, i) => `-${i % S[k].cols * S[k].w}px -${Math.floor(i / S[k].cols) * S[k].h}px`;
  assert.ok(at("gear", 1168) >= 0); assert.ok(at("card", 4035) >= 0);                               // Zweihander, Hydra Card
  assert.ok(run(`iconHtml("gear",1168)`).includes(`background-position:${pos("gear", at("gear", 1168))}`));
  assert.ok(run(`iconHtml("card",4035)`).includes(`background-position:${pos("card", at("card", 4035))}`));
  assert.ok(run(`iconHtml("gear",-5)`).includes("none"));                                            // no image: an empty cell
  // half size (the gear table's card boxes): the whole sheet scaled with it
  const h = run(`iconHtml("card",4035,.5)`), rows = Math.ceil(S.card.ids.length / S.card.cols), i = at("card", 4035);
  assert.ok(h.includes(`width:${S.card.w / 2}px;height:${S.card.h / 2}px;background-size:${S.card.cols * S.card.w / 2}px ${rows * S.card.h / 2}px;`));
  assert.ok(h.includes(`background-position:-${i % S.card.cols * S.card.w / 2}px -${Math.floor(i / S.card.cols) * S.card.h / 2}px`));
  // its own class: "card" is the page's panel style (padding and a border)
  assert.ok(h.includes('class="ico ico-card"')); assert.ok(!/class="([^"]*)"/.exec(run(`iconHtml("card",4035)`))[1].split(" ").includes("card"));
});

t("Skill tree: each skill's icon cell, by slug", () => {
  // every skill's icon from the client, as for cards, gear and items; the database's sheet (roz.prontera.info's copies) is the fallback
  const C = JSON.parse(run("JSON.stringify(ICON_SHEETS.skill)")), D = JSON.parse(run("JSON.stringify(ICON_SHEETS.skillDb)")), slugs = JSON.parse(run("JSON.stringify([...new Set(Object.values(SKILLS).flat().flatMap(t=>t.skills.map(s=>s.slug)))])"));
  for (const S of [C, D]) assert.equal(new Set(S.ids).size, S.ids.length, "skill ids repeat");
  assert.equal(C.file, "img/skill-client.png");
  assert.deepEqual(slugs.filter(s => !C.ids.includes(s)), [], "skills with no client icon");
  // Skilled Special Singer is the one roz.prontera.info has no picture for
  assert.deepEqual(slugs.filter(s => !D.ids.includes(s)), ["skilled-special-singer"]);
  const i = C.ids.indexOf("bash");
  assert.ok(run(`iconHtml("skill","bash")`).includes(`class="ico ico-skill" aria-hidden="true" style="background-position:-${i % C.cols * C.w}px -${Math.floor(i / C.cols) * C.h}px"`));
});

t("Skill tree: quest skills cost no points and are tagged", () => {
  assert.deepEqual(JSON.parse(run(`JSON.stringify(treesOf("Sage").at(-1).skills.filter(s=>s.free).map(s=>s.slug))`)),
    ["elemental-change-water", "elemental-change-wind", "elemental-change-ground", "elemental-change-fire", "create-elemental-converter"]);
  assert.equal(run(`treeUsed(treesOf("Sage").at(-1),{"create-elemental-converter":1,"elemental-change-fire":1,"study":5})`), 5);
  for (const [job, slug] of [["Knight", "charge-attack"], ["Priest", "redemptio"], ["Assassin", "venom-knife"], ["Rogue", "close-confine"]])
    assert.equal(run(`skOf(${JSON.stringify(job)})[${JSON.stringify(slug)}].free`), true, slug);
  const html = run(`treesHtml("Knight",{},70)`);
  assert.match(html, /class="sk quest" data-sk="charge-attack"><span class="qtag"/);
  assert.doesNotMatch(html, /data-sk="bash"><span class="qtag"/);
});

t("Skill tree: the job change gives the quest skills but the Elemental Changes, and 1st and 2nd jobs have the Novice skills in their 1st-job tree", () => {
  assert.deepEqual(JSON.parse(run(`JSON.stringify(Object.values(skOf("Priest")).filter(s=>s.def&&!s.nov).map(s=>s.slug))`)), ["holy-light", "redemptio"]);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(Object.values(skOf("Sage")).filter(s=>s.free&&!s.def&&!s.nov).map(s=>s.slug))`)),
    ["elemental-change-water", "elemental-change-wind", "elemental-change-ground", "elemental-change-fire"]);
  for (const [job, slug] of [["Wizard", "energy-coat"], ["Knight", "charge-attack"], ["Sage", "create-elemental-converter"], ["Rogue", "close-confine"]])
    assert.equal(run(`skOf(${JSON.stringify(job)})[${JSON.stringify(slug)}].def`), true, slug);
  // the client's quest skills: Create Deadly Poison isn't one (it costs points), Venom Knife is; Sonic Acceleration isn't in its Assassin tree
  assert.equal(run(`skOf("Assassin")["create-deadly-poison"].free`), undefined);
  assert.equal(run(`treeUsed(treesOf("Assassin").at(-1),{"create-deadly-poison":1,"venom-knife":1})`), 1);
  assert.equal(run(`skOf("Assassin")["sonic-acceleration"]`), undefined);
  for (const [job, slug] of [["Assassin", "venom-knife"], ["Blacksmith", "dubious-salesmanship"], ["Monk", "spiritual-bestowment"],
    ["Monk", "excruciating-palm"], ["Alchemist", "bioethics"]])
    assert.equal(run(`skOf(${JSON.stringify(job)})[${JSON.stringify(slug)}].free&&skOf(${JSON.stringify(job)})[${JSON.stringify(slug)}].def`), true, slug);
  // the Novice skills sit in the 1st-job tree's first column, as in the game's skill window: Basic Skill Lv 9 from the Novice days (can't
  // be lowered), First Aid and Play Dead the quest skills; none take the 1st job's points
  assert.deepEqual(JSON.parse(run(`JSON.stringify(["Novice","Mage","Wizard"].map(j=>treesOf(j).map(t=>t.job)))`)), [["Novice"], ["Mage"], ["Mage", "Wizard"]]);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(treesOf("Wizard")[0].skills.filter(s=>s.nov).map(s=>[s.slug,s.slot,!!s.def]))`)),
    [["basic-skill", 0, true], ["first-aid", 7, false], ["play-dead", 14, false]]);
  assert.equal(run(`new Set(treesOf("Knight")[0].skills.map(s=>s.slot)).size`), run(`treesOf("Knight")[0].skills.length`));
  assert.equal(run(`state.job="Mage";state.chars={};skLv(C(),"basic-skill")`), 9);
  assert.match(run(`stepSkill(C(),"basic-skill","dn","Mage").join()`), /is learned as a Novice/);
  assert.equal(run(`treeUsed(treesOf("Mage")[0],{"basic-skill":9,"first-aid":1,"cold-bolt":10})`), 10);
  assert.match(run(`treesHtml("Mage",learned(C()),50)`), /data-sk="basic-skill"><span class="qtag" title="Learned as a Novice/);
  // given skills are learned without a click, can't be lowered, and don't count as a tree you set
  run(`state.job="Priest";state.chars={}`);
  assert.equal(run(`skLv(C(),"redemptio")`), 1);
  assert.equal(run(`hasTree(C())`), false);
  assert.equal(run(`learned(C())["holy-light"]`), 1);
  assert.match(run(`stepSkill(C(),"redemptio","dn","Priest").join()`), /comes with the job change/);
  assert.equal(run(`skLv(C(),"redemptio")`), 1);
  run(`raiseSkill(C(),"heal",3)`);
  assert.equal(run(`hasTree(C())`), true);
  const html = run(`treesHtml("Priest",learned(C()),70)`);
  assert.match(html, /class="sk on quest" data-sk="redemptio"><span class="qtag" title="Given at the job change: no skill points">Job<\/span>/);
  assert.match(html, /data-sk="redemptio">[\s\S]*?data-act="dn" aria-label="Lower" disabled>/);
  // the Skill tree tab's plan gets them too
  assert.equal(run(`state.skPlan={job:"Wizard"};planOf().skills["energy-coat"]`), 1);
});

t("Skill tree: a 2nd job's points can go on its 1st-job skills", () => {
  // a Sage at Job Lv 70 (69 points) with 68 in the Sage tree and Increase SP Recovery Lv 1 past the Mage's 49: full, nothing over
  const L = `{...Object.fromEntries(treesOf("Mage")[0].skills.filter(s=>!s.free&&!s.nov).map(s=>[s.slug,0])),"cold-bolt":10,"lightning-bolt":10,"fire-bolt":10,"napalm-beat":7,"soul-strike":5,"safety-wall":5,"stone-curse":1,"earth-spike":1,"increase-sp-recovery":1}`;
  // the Sage from the game's skill window
  const SAGE = { study: 5, "cast-cancel": 1, "magic-rod": 1, "endow-tsunami": 2, "endow-tornado": 2, "endow-blaze": 2, "heavens-drive": 5, "free-cast": 4,
    "spell-breaker": 3, deluge: 3, whirlwind: 3, volcano: 3, hindsight: 10, dispell: 5, "blinding-mist": 1, "land-protector": 3, "double-bolt": 5, "spell-fist": 10 };
  const tally = sage => JSON.parse(run(`JSON.stringify(treeTally("Sage",{...${L},...${JSON.stringify(sage)}},70).map(({used,pts,from,spill,n,over})=>({used,pts,from,spill,n,over})))`));
  const T = tally(SAGE);
  assert.equal(T[0].used, 50); assert.equal(T[1].used, 68);
  assert.deepEqual(T.map(x => [x.from, x.spill, x.n, x.over]), [[1, 0, 49, 0], [0, 1, 69, 0]]);
  assert.match(run(`tallyTxt(${JSON.stringify(T[1])},treesOf("Sage"),1)`), /^68 \+ 1 in Mage = 69 \/ 69$/);
  // one more point is over, on both trees
  const U = tally({ ...SAGE, "free-cast": 5 });
  assert.deepEqual(U.map(x => x.over), [1, 1]);
  // a 1st job has no 2nd-job points to borrow
  assert.equal(run(`treeTally("Mage",${L},50)[0].over`), 1);
});

t("Stylist: a saved look is cleaned, and drawn as the job's body allows", () => {
  const app = load({ stylist: { job: "Knight", sex: "x", hair: "abc", color: -3, dye: 2.6, trans: 1 } });
  assert.equal(app("JSON.stringify(state.stylist)"), JSON.stringify({ job: "Knight", sex: "m", hair: 1, color: 0, dye: 3, trans: true, ride: false, cos: {}, gear: {} }));
  // the Halter Lead's mount: a Lord Knight on a lion, with the mounted body's own clothes colours
  app(`state.stylist.ride=true`);
  assert.equal(app("JSON.stringify((({key,ride,dyes})=>({key,ride,dyes}))(styleOf()))"),
    JSON.stringify({ key: "Knight+~", ride: true, dyes: app("JOB_SPRITES.rideTransPal.Knight.m.c.length") }));
  // a Knight's or Crusader's Peco Peco (Peco Peco Ride): a Lord Knight's own mounted body, with its own clothes colours; offered
  // beside the Halter Lead, and only to those two jobs
  app(`state.stylist.ride="peco"`);
  assert.equal(app("JSON.stringify((({key,ride,dyes,canRide,canPeco})=>({key,ride,dyes,canRide,canPeco}))(styleOf()))"),
    JSON.stringify({ key: "Knight+@", ride: "peco", dyes: app("JOB_SPRITES.pecoTransPal.Knight.m.c.length"), canRide: true, canPeco: true }));
  assert.equal(app("styName(styleOf())"), "Lord Knight on a Peco Peco");
  assert.deepEqual(app(`JSON.stringify(Object.keys(JOB_SPRITES.peco).concat(Object.keys(JOB_SPRITES.pecoTrans)))`), JSON.stringify(["Knight", "Crusader", "Knight", "Crusader"]));
  assert.equal(app(`state.stylist.job="Crusader";state.stylist.trans=false;JSON.stringify((({key,ride})=>({key,ride}))(styleOf()))`), JSON.stringify({ key: "Crusader@", ride: "peco" }));
  assert.equal(app(`state.stylist.job="Hunter";JSON.stringify((({key,ride,canPeco})=>({key,ride,canPeco}))(styleOf()))`), JSON.stringify({ key: "Hunter", ride: false, canPeco: false }));
  assert.equal(load({ stylist: { ride: "peco" } })("state.stylist.ride"), "peco");
  app(`state.stylist.job="Knight";state.stylist.trans=true;state.stylist.ride=false`);
  // the Knight's transcendent look has its own clothes colours; a number past the last falls back to the first
  assert.equal(app("JSON.stringify((({job,trans,sex,dye,dyes})=>({job,trans,sex,dye,dyes}))(styleOf()))"),
    JSON.stringify({ job: "Knight", trans: true, sex: "m", dye: 3, dyes: app("JOB_SPRITES.transPal.Knight.m.c.length") }));
  // Dancers are female only; an unknown job takes yours, and a 1st job has no transcendent look
  app(`state.stylist={job:"Dancer",sex:"m",hair:99,color:0,dye:0,trans:false}`);
  assert.equal(app("styleOf().sex"), "f"); assert.equal(app("styleOf().hair"), 1);
  app(`state.job="Mage";state.stylist.job="Nope";state.stylist.trans=true`);
  assert.equal(app("styleOf().job"), "Mage"); assert.equal(app("styleOf().trans"), false);
  // a hair style on its own: its place on the hair sheet, drawn twice its size
  const h = app("JSON.stringify(JOB_SPRITES.head.f[7])");
  const [x, y, w, hh] = JSON.parse(h);
  assert.match(app(`headCanvas("f",7,3,2)`), new RegExp(`width="${w}" height="${hh}" style="width:${w * 2}px;height:${hh * 2}px" data-head="${x},${y},${w},${hh},0,0" data-hair="f,7,3"`));
});

t("Enchant Stone Craft Box: the costumes the official guide lists, any 5 for a random stone box", () => {
  const app = load({});
  const box = app("popItem(104676).body");
  // the four slot boxes it gives one of, and the guide's costumes by the game's names (Poker Face is its Expressionless Mask)
  for (const id of [104675, 104674, 104673, 104672]) assert.match(box, new RegExp(`data-info="item:${id}"`));
  assert.match(box, /any 5 of the costumes below[\s\S]*Random 1 of these[\s\S]*<th>Costume<\/th><th>Slot<\/th>/);
  assert.equal(app("JSON.stringify(boxOf(201165).rows.map(r=>r[1]))"), "[1,30]");
  // an upgrade item's target gear as a table: Clock Tower Gear's four hats, the Nordfeld Helm Scroll's helm; the Quartermaster's exchanges
  const ctg = app("popItem(108494).body");
  assert.match(ctg, /<h3>Target items<\/h3>[\s\S]*<th>Item<\/th><th>Type<\/th>/);
  for (const g of [19333, 19334, 19357, 19358]) assert.match(ctg, new RegExp(`data-info="gear:${g}"`));
  assert.match(app("popItem(107871).body"), /Target items[\s\S]*data-info="gear:401510"[\s\S]*Made from[\s\S]*10×/);
  assert.equal(app("JSON.stringify(RECIPES_MAKING[401509][0].mats)"), "[[1002995,100],[1002996,100],[1002997,100]]");
  // and back: the helm and a Clock Tower hat list what works on them
  assert.match(app("popGear(401510).body"), /Enchant and upgrade items[\s\S]*data-info="item:107871"/);
  assert.match(app("popGear(19357).body"), /Enchant and upgrade items[\s\S]*data-info="item:108494"/);
  // a costume new in the client with a drop told by hand keeps the client's name and counts as a costume
  assert.equal(app("itemName(19791)"), "[Costume] Alarm Mask"); assert.equal(app("ITEMTYPE[19791]"), "o");          // Essential Package: the Blessing, named with no amount, is one
  assert.match(box, /\[Costume\] Mini Propeller</);
  assert.match(box, /\[Costume\] Poker Face</);
  // not a (Bound) version, nor a costume the guide doesn't list
  assert.doesNotMatch(box, /\(Bound\)/);
  assert.doesNotMatch(box, /Shining Sun/);
  // a listed costume's card points at the box; a stone box says it gives one stone at random
  assert.match(app("popItem(19635).body"), /data-info="item:104676"/);
  assert.equal(app("infoCraft(19507)"), "");
  assert.match(app("popItem(104675).body"), /rowspan="\d+" class="boxOne">Random 1 of these/);
  // other boxes: a scroll that says something may appear is random, a package gives all of it, with the amounts its text gives
  assert.match(app("popItem(108434).body"), /Random 1 of these/);
  const pk = app("JSON.stringify(boxOf(200999))"), p = JSON.parse(pk);
  assert.equal(p.kind, "all"); assert.ok(p.rows.some(r => r[1] === 30) && p.rows.some(r => r[1] === 2), pk);
  assert.equal(app("boxOf(201203).rows[0][1]"), 5);
  assert.ok(app("boxOf(104672).rows.every(r=>r[1]===1)"));                             // a stone box: one stone                                   // Bubble Gum 5ea Box: "containing 5"
});

t("Stylist share link: the look and what's worn, read back as it's drawn", () => {
  const app = load({});
  const hat = app(`Object.keys(COSTUME_LOOKS.gear).find(id=>COSTUME_LOOKS.items[id]&&stySlotsOf("gear",id).includes("upper"))`);
  app(`state.stylist={job:"Knight",sex:"f",hair:5,color:3,dye:2,trans:true,ride:false,cos:{middle:19794,lower:19794,garment:480574},gear:{upper:${hat}}}`);
  const url = app("styUrl()");
  assert.match(url, new RegExp(`#stylist/knight/f/h5/c3/d2/trans/hu${hat}/cm19794/cl19794/cg480574$`));
  const before = app("JSON.stringify(state.stylist)");
  assert.equal(app(`JSON.stringify(hashStyle(${JSON.stringify(url.slice(url.indexOf("#")))}))`), before);
  // case doesn't matter; a job with no look, a piece in a slot it doesn't take, a normal garment and unknown parts are left out
  assert.equal(app(`hashStyle("#stylist/Nope/f")`), null);
  assert.equal(app(`hashStyle("#skill/knight/bash")`), null);
  assert.equal(app(`JSON.stringify(hashStyle("#STYLIST/Dancer/H0/cu19794/hg${hat}/zz9/ride"))`),
    JSON.stringify({ job: "Dancer", sex: "m", hair: 1, color: 0, dye: 0, trans: false, ride: true, cos: {}, gear: {} }));
  // a Peco Peco goes in the link as peco
  app(`state.stylist={job:"Crusader",sex:"f",hair:1,color:0,dye:0,trans:false,ride:"peco",cos:{},gear:{}}`);
  assert.match(app("styUrl()"), /#stylist\/crusader\/f\/h1\/c0\/d0\/peco$/);
  assert.equal(app(`hashStyle("#stylist/crusader/f/peco").ride`), "peco");
});

t("Stylist weapons and shields: worn in the Gear row, drawn in the moving preview from each job's sprites", () => {
  const app = load({ stylist: { job: "Knight", gear: { weapon: "1101", shield: 460058, garment: 2 }, cos: { weapon: 1101 } } });
  // kept in the gear only (no costume weapons)
  assert.equal(app("JSON.stringify([state.stylist.gear,state.stylist.cos])"), JSON.stringify([{ weapon: 1101, shield: 460058, garment: 2 }, {}]));
  // a weapon's view (its weapontable.lub name) and a shield's; a two-handed weapon takes the shield's slot too
  assert.equal(app(`JSON.stringify([COSTUME_LOOKS.items[1101],COSTUME_LOOKS.gear[1101],COSTUME_LOOKS.items[460058],COSTUME_LOOKS.gear[1116]])`),
    JSON.stringify([["w", 2], ["weapon"], ["s", 1], ["weapon", "shield"]]));
  assert.ok(app("STY_COS.gear.weapon.length") > 300 && app("STY_COS.cos.weapon.length") === 0);
  assert.equal(app(`STY_COS.gear.shield.every(id=>COSTUME_LOOKS.items[id][0]==="s")&&STY_COS.gear.shield.length`), 15);   // two-handed weapons only under Weapon
  assert.equal(app(`JSON.stringify(styKindSlots("gear").map(([k])=>k))`), JSON.stringify(["upper", "middle", "lower", "weapon", "shield"]));
  app(`state.stylist.gear={};styWear("gear",1101);styWear("gear",460058)`);
  assert.equal(app(`JSON.stringify(wornOf({gear:state.stylist.gear}))`), JSON.stringify({ head: [], effects: [], robe: null, weapon: 2, shield: 1 }));
  app(`styWear("gear",1116)`);
  assert.equal(app("JSON.stringify(state.stylist.gear)"), JSON.stringify({ weapon: 1116, shield: 1116 }));
  assert.equal(app(`JSON.stringify(wornOf({gear:state.stylist.gear}))`), JSON.stringify({ head: [], effects: [], robe: null, weapon: 48, shield: null }));
  // drawn where the client has the sprite: on foot, the transcendent look (its job's), a Peco Peco's weapons but no shield, nothing on
  // the Halter Lead's mounts, a Mage's Guard but no Buckler
  const ok = (id, key, sex = "m") => app(`styCosOk(${id},{key:${JSON.stringify(key)},sex:"${sex}"})`);
  assert.deepEqual(["Knight", "Knight+", "Knight@", "Knight+@", "Knight~"].map(k => ok(1101, k)), [true, true, true, true, false]);
  assert.deepEqual(["Knight", "Knight+", "Knight@", "Knight~"].map(k => ok(460058, k, "f")), [true, true, false, false]);
  assert.deepEqual([460058, 460059].map(id => ok(id, "Mage")), [true, false]);
  assert.equal(app(`LOOK_FILES.weapon.some(k=>k.includes("+"))||LOOK_FILES.shield.some(k=>/[+@~]/.test(k))`), false);
  // the list says what it holds; a link keeps them (w weapon, s shield)
  app(`STY_AT=["gear","weapon"];state.stylist={job:"Knight",sex:"m",hair:1,color:0,dye:0,trans:false,ride:false,cos:{},gear:{weapon:1101,shield:460058}}`);
  assert.match(app("styUrl()"), /\/hw1101\/hs460058$/);
  assert.equal(app(`JSON.stringify(hashStyle("#stylist/knight/hw1101/hs460058/hs1101").gear)`), JSON.stringify({ weapon: 1101, shield: 460058 }));
  // Start from my look brings the gear set's weapon and shield
  assert.equal(app(`JSON.stringify(wornFromSet({gear:{weapon:{id:1101},shield:{id:460058}}}).gear)`), JSON.stringify({ weapon: 1101, shield: 460058 }));
});

t("Stylist effect costumes: worn like the rest, each layer's keys played as the client does", () => {
  const app = load({ stylist: { job: "Knight", cos: { lower: 20240, garment: 480097 } } });
  assert.equal(app("JSON.stringify(wornOf(state.stylist).effects)"), "[149,150]");                      // Gift of Snow and Snow Powder
  assert.equal(app("wornOf(state.stylist).robe"), null);
  assert.equal(app("JSON.stringify([wornOf({cos:{garment:480803}}).head,wornOf({cos:{garment:480803}}).robe])"), "[[2828],null]"); // Shield of Scorn: a garment drawn as headgear
  assert.ok(app("[20240,421063,480097,481037,420304,421071].every(i=>{const e=COSTUME_LOOKS.items[i];return e[0]==='e'&&COSTUME_LOOKS.effect[e[1]]&&LOOK_HAS['effect/'+e[1]]})"));
  // a pose at frame 10 and what changes per frame from it, until the pose at 20, the last: shown there, gone after
  const at = f => app(`JSON.stringify(fxLayer([[0,1],[[10,0,5,6,-4,4,-3,3,0,0,0,0,255],[10,1,1,0,0,0,0,0,0,3,0.5,2,-10],[20,0,15,6,-4,4,-3,3,0,0,0,20,155]],1],${f}))`);
  assert.equal(at(9), "null");
  assert.deepEqual(JSON.parse(at(12)), { i: 1, x: 7, y: 6, l: -4, r: 4, t: -3, b: 3, a: 4, o: 235 / 255 });
  assert.equal(at(25), "null");
});

t("Stylist costumes: worn by slot, drawn on the look from the client's sheets", () => {
  const app = load({ stylist: { job: "Knight", cos: { upper: "19930", middle: -1, garment: 480574, weapon: 1101 } } });
  assert.equal(app("JSON.stringify(state.stylist.cos)"), JSON.stringify({ upper: 19930, garment: 480574 }));   // item ids by slot only
  // a costume that takes two slots (the Annoyed Mask: middle and lower) fills both and takes off what was in them; wearing it again
  // takes it off
  assert.equal(app("JSON.stringify(COSTUMES[19794])"), JSON.stringify(["middle", "lower"]));
  app(`state.stylist.cos={lower:19683};styWear("cos",19794)`);
  assert.equal(app("JSON.stringify(state.stylist.cos)"), JSON.stringify({ middle: 19794, lower: 19794 }));
  app(`styWear("cos",19794)`);
  assert.equal(app("JSON.stringify(state.stylist.cos)"), "{}");
  // on the look: headgear on the head anchor (one costume in two slots drawn once), the garment on the Knight's garment sheet, or the
  // Lord Knight's for the transcendent look
  const cos = "{upper:19930,middle:19794,lower:19794,garment:480574}";
  const html = app(`lookCanvas("Knight",{sex:"m",hair:1,color:0,dye:0,cos:${cos}})`);
  assert.equal((html.match(/data-acc="([^"]*)"/) || [])[1].split(";").length, 2);
  assert.match(html, /data-robe="Knight(,-?\d+){6}"/);
  assert.match(app(`lookCanvas("Knight",{sex:"m",hair:1,color:0,dye:0,cos:${cos}},true)`), /data-robe="Knight\+,/);
  assert.doesNotMatch(app(`lookCanvas("Knight",{sex:"m",hair:1,color:0,dye:0})`), /data-acc|data-robe/);
  // the canvas grows to hold them: the wings are wider than the Knight
  const w = s => +s.match(/width="(\d+)"/)[1];
  assert.ok(w(html) > w(app(`lookCanvas("Knight",{sex:"m",hair:1,color:0,dye:0})`)));
  // normal headgear shows too, under costumes, as in game: each slot shows its costume, else its headgear, and a piece in two slots
  // shows from its highest. 2225 (upper and middle) with 2218 (lower): both drawn
  const n = L => ((app(`lookCanvas("Knight",{sex:"m",hair:1,color:0,dye:0,...${L}})`).match(/data-acc="([^"]*)"/) || [, ""])[1].split(";").filter(Boolean)).length;
  assert.equal(n("{gear:{upper:2225,middle:2225,lower:2218}}"), 2);
  // an upper costume (5915) covers the whole two-slot headgear; a middle one (19291) doesn't, as the headgear shows from upper
  assert.equal(n("{gear:{upper:2225,middle:2225,lower:2218},cos:{upper:5915}}"), 2);
  assert.equal(n("{gear:{upper:2225,middle:2225,lower:2218},cos:{middle:19291}}"), 3);
  // headgear and costumes are worn apart; the few costumes only the gear data has (named "[Costume] ...") are costumes
  app(`state.stylist.gear={};state.stylist.cos={};styWear("gear",2225);styWear("cos",5915)`);
  assert.equal(app("JSON.stringify([state.stylist.gear,state.stylist.cos])"), JSON.stringify([{ upper: 2225, middle: 2225 }, { upper: 5915 }]));
  assert.equal(app(`Object.keys(COSTUME_LOOKS.gear).filter(i=>styCosName(i).startsWith("[Costume]")).length`), 0);
  assert.equal(app(`STY_COS.cos.middle.includes("19638")`), true);
  // "Start from my look" brings in what the character wears: the gear set's headgear (Goggles in upper and middle, a lower one) and
  // Special equipment's costumes, replacing what the Stylist had
  app(`state.job="Knight";const b=gearSet(C());b.gear={headTop:{id:2225},headMid:{id:2225},headLow:{id:2218},armor:{id:2301}};b.special={costume:{upper:5915,garment:480574}};
    state.look={sex:"m",hair:7,color:2,dye:1,trans:false};state.stylist={job:"Mage",cos:{lower:19683},gear:{}};styFromMine()`);
  assert.equal(app("JSON.stringify(state.stylist)"), JSON.stringify({ job: "Knight", sex: "m", hair: 7, color: 2, dye: 1, trans: false,
    ride: false, cos: { upper: 5915, garment: 480574 }, gear: { upper: 2225, middle: 2225, lower: 2218 } }));
  // the lists: costumes with a look in the client, by name; one with no look for this body is greyed out, not hidden
  assert.ok(app("STY_COS.cos.upper.length") > 300 && app("STY_COS.cos.garment.length") > 40);
  assert.equal(app(`STY_COS.cos.upper.every((id,i,a)=>!i||styCosName(a[i-1]).localeCompare(styCosName(id))<=0)`), true);
  // the newer garments (Wings of Raguel, view 56), one SPR every job's ACT shares: drawn on every body, still and turning
  assert.equal(app(`JSON.stringify(COSTUME_LOOKS.items[20578])`), JSON.stringify(["r", 56]));
  assert.equal(app(`Object.values(COSTUME_LOOKS.robe.bodies).every(b=>b.at[56])`), true);
  assert.equal(app(`["56-Knight-m","56-Knight+-f","56-Novice~-m","56-Knight@-m","56-Crusader+@-f"].every(k=>LOOK_FILES.robe.includes(k))`), true);
  // the Peco Peco bodies: still, moving, and their garment sheets
  assert.equal(app(`["Knight@","Knight+@","Crusader@","Crusader+@"].every(k=>COSTUME_LOOKS.robe.bodies[k]&&["m","f"].every(s=>LOOK_FILES.body.includes(k+"-"+s)))`), true);
  // a headgear that draws nothing facing you (the Low Ponytail, behind the head): offered, adds nothing to the still look, and its
  // turning preview has it
  assert.equal(app(`JSON.stringify(COSTUME_LOOKS.head.at[1617])`), JSON.stringify({ m: [0, 0, 0, 0, 0, 0], f: [0, 0, 0, 0, 0, 0] }));
  const pony = app(`stySlotsOf("cos",31345)[0]`);
  assert.equal(app(`STY_COS.cos.${pony}.includes("31345")&&styCosOk(31345,{sex:"m",key:"Knight"})`), true);
  assert.doesNotMatch(app(`lookCanvas("Knight",{sex:"m",hair:1,color:0,dye:0,cos:{${pony}:31345}})`), /data-acc/);
  assert.equal(app(`LOOK_FILES.head.includes("1617-m")`), true);
});

t("Stylist animation: every frame of a look, drawn by anchors", () => {
  // every job's body (both genders where it has them) and every hair style has its frames; the pieces' list names their files
  assert.equal(run(`Object.keys(JOB_SPRITES.body).every(j=>Object.keys(JOB_SPRITES.body[j]).every(s=>LOOK_HAS["body/"+j+"-"+s]))`), true);
  assert.equal(run(`["m","f"].every(s=>Object.keys(JOB_SPRITES.head[s]).every(n=>LOOK_HAS["hair/"+n+"-"+s]))`), true);
  // a piece: its actions (stand, walk, sit and attack at least, all in LOOK_ACTS) in 8 directions, frames of layers [image, x, y,
  // mirror, scale x, scale y] and the anchor
  const src = readFileSync(new URL("data/looks/body/Knight-m.js", root), "utf8");
  const p = JSON.parse(src.slice(src.indexOf(",") + 1, src.lastIndexOf(")")));
  const keys = JSON.parse(run(`JSON.stringify(LOOK_ACTS.map(([k])=>k))`));
  assert.ok(["stand", "walk", "sit", "attack"].every(k => p.act[k]) && Object.keys(p.act).every(k => keys.includes(k)));
  assert.ok(Object.values(p.act).every(dirs => dirs.length === 8 && dirs.every(d => d.f.length > 0 && d.d > 0)));
  assert.ok(p.act.walk[0].f.length > 1 && p.act.walk[0].f.every(([ls, a]) => ls.length && a.length === 2 && ls.every(l => l.length === 6 && p.img[l[0]])));
  // headgear and garments: each picture sheet stored once, named by its contents, and shared by the pieces with the same pictures (a
  // garment's on most jobs, a headgear's on both genders); every sheet a piece names is there, and none is left over
  const sheetOf = (k, x) => { const s = readFileSync(new URL(`data/looks/${k}/${x}.js`, root), "utf8"); return JSON.parse(s.slice(s.indexOf(",") + 1, s.lastIndexOf(")"))).sheet };
  for (const k of ["head", "robe"]) {
    const used = new Set(JSON.parse(run(`JSON.stringify(LOOK_FILES.${k})`)).map(x => sheetOf(k, x)));
    assert.ok([...used].every(f => new RegExp(`^img/looks/${k}/[0-9a-f]{16}\\.png$`).test(f)), k);
    assert.deepEqual(readdirSync(new URL(`img/looks/${k}/`, root)).map(f => `img/looks/${k}/${f}`).sort(), [...used].sort(), k);
  }
  assert.equal(sheetOf("robe", "56-Knight-m"), sheetOf("robe", "56-Wizard-f"));   // Wings of Raguel: one SPR for every job
  // drawn on a canvas stand-in: the body, then the hair attached by anchors; walking moves through the frames with the time
  const drawn = run(`(()=>{LOOKS["body/Knight-m"]={...${JSON.stringify(p)},im:{naturalWidth:1,naturalHeight:1}};
    LOOKS["hair/1-m"]={img:[[0,0,10,10]],act:Object.fromEntries(LOOK_ACTS.map(([a])=>[a,Array.from({length:8},()=>({d:4,f:[[[[0,0,0,0,1,1]],[0,-70]]]}))])),im:{}};
    const calls=[];lookTinted=(k)=>k;const g={imageSmoothingEnabled:true,save(){},restore(){},translate(){},scale(){},drawImage:(im,...a)=>calls.push([im,...a])};
    const o={job:"Knight",trans:false,sex:"m",hair:1,color:0,dye:0,worn:{head:[],robe:null}};
    lookAnimDraw(g,o,"walk",0,0,90,168);const first=calls.splice(0);lookAnimDraw(g,o,"walk",0,150,90,168);
    return JSON.stringify([first.map(c=>c[0]),first.at(-1).slice(5,7),calls[0].slice(1,5)])})()`);
  const [order, hairAt, later] = JSON.parse(drawn);
  assert.deepEqual(order, ["body/Knight-m", "hair/1-m"]);
  const a = p.act.walk[0].f[0][1];
  assert.deepEqual(hairAt, [90 + a[0] - 0 - 5, 168 + a[1] + 70 - 5]);           // the hair's anchor on the body's, the image centred
  assert.deepEqual(later, p.img[p.act.walk[0].f[1][0][0][0]].slice(0, 4));        // 150 ms in: the second walking frame (100 ms each)
  // the actions a body offers are those its file has frames for, in LOOK_ACTS' order; one it lacks draws standing, and Dead stops on
  // its last frame where the others loop
  const fr = (n, i0) => Array.from({ length: 8 }, () => ({ d: 4, f: Array.from({ length: n }, (_, i) => [[[i0 + i, 0, 0, 0, 1, 1]], [0, -70]]) }));
  const anim = run(`(()=>{const P={img:Array.from({length:20},(_,i)=>[i,0,1,1]),act:{stand:${JSON.stringify(fr(1, 0))},dead:${JSON.stringify(fr(3, 10))},
      walk:Array.from({length:8},()=>({d:4,f:[]}))},im:{naturalWidth:1,naturalHeight:1}};LOOKS["body/Knight-m"]=P;
    const im=[];lookTinted=(k)=>k;const g={imageSmoothingEnabled:true,save(){},restore(){},translate(){},scale(){},drawImage:(i,...a)=>{if(i==="body/Knight-m")im.push(a[0])}};
    const o={job:"Knight",trans:false,sex:"m",hair:1,color:0,dye:0,worn:{head:[],robe:null}};
    for(const [a,t] of [["cast",0],["dead",0],["dead",250],["dead",5000]])lookAnimDraw(g,o,a,0,t,90,168);
    return JSON.stringify([lookActs(P).map(([k])=>k),im])})()`);
  assert.deepEqual(JSON.parse(anim), [["stand", "dead"], [0, 10, 12, 12]]);
});

t("Equipment and Cards tabs: in-game text, where to get it and the Where to get filter", () => {
  // Eddga Card: its bonus line is only MaxHP -25%; Endure is in the in-game text, which the search and the card's effects use
  assert.match(run(`itemText(4123)`), /Endure/);
  const cd = (id, f) => run(`cardDbOk(BUILD.item(${id}),{...CARDDB_D,...${JSON.stringify(f)}})`);
  assert.equal(cd(4123, { q: "endure" }), true);
  assert.equal(cd(4123, { from: "mvp" }), true); assert.equal(cd(4123, { from: "normal" }), false);    // Eddga is an MVP
  assert.equal(cd(4035, { from: "normal" }), true); assert.equal(cd(4035, { from: "mvp" }), false);    // Hydra
  assert.equal(cd(300834, { from: "none" }), true);                                                   // Baby Shark Card: an event card
  assert.equal(cd(4123, { q: "eddga lv 84" }), true);                                                 // by monster
  assert.match(run(`fromTxt(4123)`), /^Eddga Lv 84 \(MVP\) [\d.]+%$/);
  // gear: monster drops (Zweihander from Doppelganger, an MVP), quests (Antlers), the filter on the Equipment tab
  const ok = (id, f) => run(`eqDbOk(BUILD.item(${id}),{...EQDB_D,job:"",...${JSON.stringify(f)}},"Knight")`);
  assert.equal(ok(1168, { from: "mvp" }), true); assert.equal(ok(1168, { from: "quest" }), false);
  assert.equal(ok(2284, { from: "quest" }), true); assert.equal(ok(2284, { from: "none" }), false);
  assert.equal(ok(1168, { q: "doppelganger" }), true);
  assert.match(run(`fromHtml(2284)`), /quest/);
  assert.match(run(`fromHtml(-1)`), /no known source/);
  assert.match(run(`fromHtml(15225)`), /made<\/span> Equipment Enhancer/); assert.equal(run(`fromOk(15225,"none")`), false);   // Expeditionary Force Robe: made, not dropped
  // champion monsters read as their name, not its code
  assert.equal(run(`JSON.stringify(ITEM_INFO)`).includes("C5_"), false);
});

t("Item info: every item in the client, by category, with the drops' columns blank for the ones no monster drops", () => {
  assert.equal(run(`itemName(5915)`), "[Costume] Angel's Veil");                                     // a costume nothing else names
  assert.equal(run(`clientCat(5915)`), "Costume"); assert.equal(run(`itemGroupTxt(5915)`), "Costume");
  assert.equal(run(`itemName(909)`), "Jellopy"); assert.match(run(`itemGroupTxt(909)`), /^\S/);      // a drop keeps its auto-loot group
  const all = run(`JSON.stringify(allItemIds())`);
  for (const id of ["909", "5915", "1029", "25429", "25470", "501"]) assert.ok(JSON.parse(all).includes(id), id); // drop, costume, material, memorial, recovery
  assert.ok(!JSON.parse(all).includes("15221"));                                                      // gear no monster drops stays on the Equipment tab
  assert.equal(new Set(JSON.parse(all)).size, JSON.parse(all).length);
  assert.ok(run(`CLIENT_CATS.includes("Costume")&&CLIENT_CATS.includes("Consumable")`));
  // the table's columns don't need a drop: Best drop and Dropped by sort as blank
  assert.equal(run(`TABLES.itemTable.cols.best.n({id:"5915",b:null})`), null);
  assert.match(run(`popItem("5915").sub`), /Costume/); assert.match(run(`popItem("5915").body`), /No monster/);
  assert.ok(run(`Object.keys(CLIENT_ITEMS).every(id=>!/ none"/.test(itemIcon(id)))`), "every client item has an icon");
});

t("Item info: the Where to get filter, and other sources the farm tables don't have", () => {
  // War Axe: Chimera (a mini boss) and two MVPs (Turtle General, Lord of Death) drop it, all in the farm tables
  assert.equal(run(`itemFromOk("1306","mvp")`), true);
  assert.equal(run(`itemFromOk("1306","mini")`), true);
  assert.equal(run(`itemFromOk("1306","normal")`), false);
  assert.equal(run(`itemFromOk("507","mini")`), true);                                               // Red Herb: mini bosses drop it
  assert.equal(run(`itemFromOk("507","mvp")`), false);
  assert.equal(run(`itemFromOk("507","")`), true);
  assert.equal(run(`otherSourcesHtml("1306")`), "");                                                  // every one is in the table
  // Tao Gunka's drops: an MVP the farm tables don't have (the database has no HP for it), so only its drop list has it
  const o = run(`otherSourcesHtml("2296")`);
  assert.match(o, /Tao Gunka/); assert.match(o, /MVP/);
  assert.equal(run(`otherSourcesHtml("507")`), "");                                                   // nothing beyond the table
});

t("My numbers: Monsters & maps and the monster popup can leave your character's numbers out", () => {
  setup("Knight", { mode: "build", build: { base: { str: 50, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, gear: {} } });
  const pop = () => run(`popMob(MOBS.find(m=>m.id===1002))`);
  assert.match(pop().body, /You \(Knight\)/); assert.match(pop().acts, /data-mine checked/);
  run(`state.hideMine=true`);
  assert.doesNotMatch(pop().body, /You \(Knight\)/); assert.match(pop().acts, /data-mine>/);   // the game's numbers only, the switch off
  run(`delete state.hideMine`);
  setup("Knight", {});                                                                                    // not set up: no switch to show
  assert.doesNotMatch(pop().acts, /data-mine/);
});

t("details popup: a monster, an item, gear and a card, linked to each other", () => {
  assert.equal(run(`infoKind(909)`), "item");                                                        // Jellopy
  assert.equal(run(`infoKind(1168)`), "gear");                                                       // Zweihander
  assert.equal(run(`infoKind(4123)`), "card");                                                       // Eddga Card
  const m = run(`popMob(MOBS.find(m=>m.id===1002))`);                                                // Poring
  assert.equal(m.title, "Poring");
  assert.match(m.body, /data-info="item:909"/);                                                      // its drops open theirs
  assert.match(m.body, /data-infomap="/);                                                            // and its maps the planner
  assert.match(m.acts, /data-infoact="farm"/); assert.doesNotMatch(m.acts, /mobinfo/);              // no Monster info tab: the popup is its details
  // what Monster info had: a drops table, a skills table, the spawns' world map and table
  assert.match(m.body, /<h3>Drops<\/h3><\/summary><div class="scroll"><table[^>]*><thead><tr><th>Item<\/th><th>Chance<\/th>/);
  assert.match(m.body, /<h3>Spawns<\/h3><\/summary><div class="worldMap" id="infoMobWorld">/); assert.equal(typeof m.after, "function");
  assert.match(m.body, /class="mobChip"><span class="ico ico-mob[^>]*><\/span><a href="#" data-info="mob:/);                          // the other monsters on a map, with pictures
  // sections fold, and a folded one stays folded in the next popup
  assert.match(m.body, /<details class="infoSec" data-fold="info:Drops" open><summary>/);
  run("state.collapsed={'info:Drops':true}");
  assert.match(run(`popMob(MOBS.find(m=>m.id===1002)).body`), /<details class="infoSec" data-fold="info:Drops"><summary>/);
  run("state.collapsed={}");
  assert.equal(run(`infoSecKey("Made from (3 ways)")`), "info:Made from");
  // no character: no You tile
  assert.ok(!run("charSet()")); assert.doesNotMatch(m.body, /<div class="k">You/); assert.match(m.body, /<div class="k">Best map/);
  assert.match(m.body, /<th>Other monsters<\/th>/);
  const ms = run(`popMob(MOBS.find(m=>m.skills&&m.skills.length))`);
  assert.match(ms.body, /<h3>Skills<\/h3><\/summary><div class="scroll"><table[^>]*><thead><tr><th>Skill<\/th><th>When<\/th>/);
  const i = run(`popItem("909")`);
  assert.match(i.acts, /class="infoPay priceIn">Players pay<input[^>]*data-infoprice="909"/);        // a box for the player price, in the bottom bar (Settings → Price boxes hides it)
  assert.match(i.body, /NPC pays 3 z/); assert.doesNotMatch(run(`popItem("1002996").body`), /no NPC price/);
  // only where the price counts: a recipe material yes; a box, a costume, an upgrade scroll no
  assert.match(run(`popItem("1002996").acts`), /data-infoprice/);
  for (const id of [201165, 410252, 107871]) assert.doesNotMatch(run(`popItem("${id}").acts`), /data-infoprice/);
  assert.match(i.body, /data-info="mob:1002"/);                                                      // Poring drops it
  const g = run(`popGear(1168)`);
  assert.equal(g.title, "Zweihander");
  assert.match(g.body, /data-info="mob:1046">Doppelganger/);                                          // Doppelganger: an MVP, links to its own
  assert.doesNotMatch(run(`popGear(2296).body`), /data-info="mob:/);                                 // Tao Gunka: an MVP the farm tables don't have
  assert.match(g.acts, /data-infoact="equip"/);
  assert.match(run(`popGear(1306).body`), /data-info="mob:\d+">Chimera/);                             // War Axe: Chimera links to its own
  const c = run(`popCard(4123)`);
  assert.match(c.title, /Eddga/); assert.match(c.acts, /data-infoact="cardtab"/);
  assert.match(run(`fromHtml(1306)`), /data-info="mob:\d+"/);                                         // Where to get links open the popup
});

t("a new character starts in Build from gear; a saved one with no mode stays on its status window", () => {
  run(`NEW_CHAR_MODE="build";state.job="Knight";state.chars={}`);
  assert.equal(run(`C().mode`), "build");
  run(`state.chars={Knight:{baseLv:50}}`);
  assert.notEqual(run(`C().mode`), "build");
  run(`NEW_CHAR_MODE="status"`);
});

t("item lists: items sharing a name are told apart by their slot count, as the game writes it", () => {
  setup("Mage", {});
  const arc = run(`JSON.stringify(gearChoices("weapon").filter(x=>x.name==="Arc Wand").map(x=>labelOf(x,gearChoices("weapon"))).sort())`);
  assert.equal(arc, JSON.stringify(["Arc Wand [1]", "Arc Wand [2]"]));
  assert.equal(run(`labelOf({name:"Knife",id:1},[{name:"Knife",id:1}])`), "Knife");                       // one of its name: the name alone
  assert.equal(run(`labelOf({name:"Axe",id:1,slots:3,atk:38},[{name:"Axe",id:1,slots:3,atk:38},{name:"Axe",id:2,slots:3,atk:38}])`), "Axe [3]");   // alike but the id: one label
  assert.equal(run(`labelOf({name:"Axe",id:1,slots:3,atk:38},[{name:"Axe",id:1,slots:3,atk:38},{name:"Axe",id:2,slots:3,atk:40}])`), "Axe [3] #1");   // same slots, other stats: the id
  assert.equal(run(`pickList([{name:"Axe",id:1,slots:3},{name:"Axe",id:2,slots:3}]).get("Axe [3]")`), 1);                     // the list keeps the first
});

t("equipment window: gear named as the game shows it, and the job's look (Bards male, Dancers female)", () => {
  setup("Novice", { mode: "build" });
  const muf = run(`EQUIP.find(x=>/muffler/i.test(x.name)).id`), name = run(`BUILD.item(${muf}).name`);
  assert.equal(run(`gameName({id:${muf},refine:5,cards:[]})`), `+5 ${name}`);
  assert.equal(run(`gameName({})`), "");
  // two of one card: "Double <its name>" before the item name
  const card = run(`(CARDS.find(c=>cardName(c)&&c.affixPos!=="suffix"&&!/^of /i.test(cardName(c)))||{}).id`);
  if (card) assert.equal(run(`gameName({id:${muf},refine:0,cards:[${card},${card}]})`), `Double ${run(`cardName(BUILD.item(${card}))`)} ${name}`);
  run(`state.look={sex:"m",hair:2};state.job="Dancer"`);
  assert.match(run(`ewLookCtl()`), /data-ewsex="m" aria-checked="false" disabled/);   // a male look still draws a Dancer female
  assert.match(run(`ewLookCtl()`), /data-ewsex="f" aria-checked="true"/);
  assert.match(run(`lookHtml({})`), /data-pal="bodyPal,Dancer,f"/);
  run(`state.job="Knight"`);
  assert.match(run(`ewLookCtl()`), /data-ewsex="m" aria-checked="true" title/); assert.match(run(`ewLookCtl()`), /aria-label="Hair style 2: /);
  assert.match(run(`ewLookCtl()`), /data-ewtrans="1" aria-checked="false">Lord Knight</);
  // Hair opens a grid of every hair style, the one worn pressed
  run(`EW_PICK="hair"`);
  assert.match(run(`ewPicker()`), /data-ewpick="hair,2" aria-pressed="true"/); assert.match(run(`ewPicker()`), /data-ewpick="hair,1" aria-pressed="false"/);
  run(`EW_PICK=null`); assert.equal(run(`ewPicker()`), "");
});

t("Recipes: search by item or material, the popup's Made from and Used in, and every item's icon", () => {
  // Cooking from the client's cookbooks (60 dishes, Lv 1–10) in place of the database's 29, the Tip Box's 6 potions and 4 fruit juices,
  // and the 5 Jellostones, 8 Expedition and 16 Expeditionary Force pieces, 5 Mithril crafts, and the client's 61 NPC crafts (the 2 Februs offers on Global, the Hat Maker's 2, 33 hat quests, the Quartermaster's two helms and Helm Scroll,
  // Jade's 3 Gemstone swaps, Puchuchartan's 4 elemental ores, Oridecon and Elunium at Tadde, Kantstaff and Christopher Gillenlow, whose Oridecon replaces the database's,
  // Yakt's Blacksmith Blessing, Brewer Burkel's daily Nordfeld Beer, the Wrapping Attendant's 3 gemstone pouches, and the Alchemist's 10 potion boxes)
  assert.equal(run(`RECIPES.filter(r=>r.cat!=="Cooking").length-1+60+10+34+68`), run(`RECIPE_LIST.length`));
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===6635))`), "Yakt (Exchange with Zelstar) · moc_para01 22,35");    // Blacksmith Blessing
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===6635).mats)`), "[[1002357,30],[25399,10]]");
  assert.equal(run(`RECIPE_LIST.filter(r=>r.id===984).map(recipeNpc).join("|")`), "Tadde (Process refining stones) · izlude 145,122|Kantstaff (Process refining stones) · prt_mk 153,162|Christopher Gillenlow (Make Oridecon) · prontera 179,184");  // Oridecon: no database row
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===985).mats)`), "[[757,5]]");                                     // Elunium
  assert.equal(run(`RECIPE_LIST.filter(r=>r.cat==="Headgear").length`), 39);
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===716))`), "Jade (Gemstone Exchange, up to 100 per trade) · payon 173,238");  // Red Gemstone
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===716).mats)`), "[[717,2]]");
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===100192))`), "Wrapping Attendant (Gemstone Pouch Exchange) · payon 163,96");  // Blue Gemstone Pouch
  assert.equal(run(`JSON.stringify([100192,100193,100194].map(i=>RECIPE_LIST.find(r=>r.id===i).mats))`), "[[[717,500]],[[715,500]],[[716,500]]]");
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===108775))`), "Alchemist (Potion Box Exchange) · prt_in 129,67");          // White Potion 20ea Box
  assert.equal(run(`JSON.stringify([108772,108773,108774,108775,108776].map(i=>RECIPE_LIST.find(r=>r.id===i)).map(r=>[r.mats[0][0],r.mats[0][1],r.fee]))`), "[[501,20,550],[502,20,750],[503,20,1400],[504,20,6500],[505,20,6500]]");
  assert.equal(run(`JSON.stringify([107721,107722,107723,107724,108777].map(i=>RECIPE_LIST.find(r=>r.id===i)).map(r=>[itemName(r.mats[0][0]),r.fee]))`), '[["[NFS] Red Potion",550],["[NFS] Orange Potion",750],["[NFS] Yellow Potion",1400],["[NFS] White Potion",6500],["[NFS] Blue Potion",6500]]');
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===990))`), "Puchuchartan (Elemental Fusion) · umbala 219,188");    // Red Blood
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===990).mats)`), "[[904,20]]");
  // what a player makes: the skill and every job whose tree has it, or a dish's cookbook; none for an NPC's
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.cat==="Arrows"))`), "Arrow Crafting skill · Archer, Hunter, Bard, Dancer");
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.cat==="Brewing"))`), "Prepare Potion skill · Alchemist");
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.id===1301))`), "Smith Axe skill · Blacksmith");                       // Axe
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.id===998))`), "Iron Tempering skill · Blacksmith");                    // Iron
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.id===12114))`), "Create Elemental Converter skill · Sage");
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.id===523))`), "Aqua Benedicta skill · Acolyte, Priest, Monk");         // Holy Water
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.id===678))`), "Create Deadly Poison skill · Assassin");                // Poison Bottle
  assert.match(run(`recipeSkill(RECIPE_LIST.find(r=>r.cat==="Cooking"&&r.lv===3))`), /^Uses .*Cookbook/);
  assert.equal(run(`recipeSkill(RECIPE_LIST.find(r=>r.id===990&&r.npc))`), "");
  assert.equal(run(`RECIPE_LIST.filter(r=>r.cat==="Forging"&&!r.npc&&!recipeSkill(r)).map(r=>r.id).join()`), "1000");     // Star Crumb
  // a hat quest: the Tip Box's materials by id, any fee only it and the NPC's lines have, the quest's level
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===5031))`), "Mini Pot (quest, Lv 40+) · geffen 83,189");
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===5031).mats)`), "[[5009,1],[1041,1],[999,25],[747,1]]");
  assert.equal(run(`RECIPE_LIST.find(r=>r.id===2272).fee`), 10000);                                                          // Stop Post
  assert.equal(run(`RECIPE_LIST.find(r=>r.id===2273).fee`), 3500);                                                           // Doctor Band
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===5024).mats)`), "[[539,20],[530,5],[538,15],[529,10],[999,10]]"); // Cake Hat: no Tip Box guide
  // who a quest starts with, when it isn't who makes the hat, gets its own /navi
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===5082))`), "Hat Artisan (quest, Lv 15+) · aldebaran 51,202 · starts with Puppy · aldebaran 86,72");
  assert.match(run(`recipeNpcHtml(RECIPE_LIST.find(r=>r.id===5082))`), /starts with Puppy · <a [^>]*data-copynavi="\/navi aldebaran 86\/72"/);
  assert.equal(run(`recipeOk(RECIPE_LIST.find(r=>r.id===5082),{q:"puppy",cat:""})`), true);
  // every hat has a Where to get: its quest, or who makes it; the database's quest name stays when it has one
  assert.equal(run(`RECIPE_LIST.filter(r=>r.cat==="Headgear"&&!fromOk(r.id,"quest")).length`), 0);
  assert.equal(run(`itemInfo(5076).q[0]`), "Grandmother’s Beanie");
  assert.equal(run(`itemInfo(19357).q[0]`), "Made by Februs");
  assert.equal(run(`itemInfo(5031).q[0]`), "Crafting Mine Hat");
  assert.ok(run(`!RECIPE_LIST.some(r=>[5001,5004,5073,2285,2250,5447,5064,5065].includes(r.id))`), "the Tip Box's hats no source says Global offers stay out");
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===19357))`), "Februs · prontera 50,293");                            // Clock Casket
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===19358).mats)`), "[[1061,200],[983,5],[2252,1],[25506,1],[25429,50]]"); // Black Witch Hat
  assert.equal(run(`RECIPE_LIST.find(r=>r.id===19357).fee`), 50000);
  assert.ok(run(`!RECIPE_LIST.some(r=>[19361,19332,19356].includes(r.id))`), "Februs's crafts Global doesn't offer yet stay out");
  assert.match(run(`recipeNpcHtml(RECIPE_LIST.find(r=>r.id===19333))`), /data-copynavi="\/navi aldebaran 130\/140"/);          // Hat Maker
  assert.match(run(`recipeNpcHtml(RECIPE_LIST.find(r=>r.id===19357))`), />\/navi prontera 50\/293</);                            // Februs
  assert.equal(run(`RECIPE_LIST.filter(r=>r.cat==="Potions").length`), 6); assert.equal(run(`RECIPE_LIST.filter(r=>r.cat==="Fruit Juice").length`), 4);
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===502&&r.cat==="Potions"))`), "Old Pharmacist · alberta_in 16,28");   // Orange Potion: Red + Yellow Herb
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===531))`), "Marienne (quest) · prt_in 49,172");                     // Apple Juice
  assert.ok(run(`TIPBOX_RECIPES.every(r=>RECIPE_CATS.includes(r.cat)&&r.fee>0&&r.mats.every(([id,n])=>!/^#|Unknown/.test(itemName(id))&&n>0))`));
  // the database's dyes and Mixture & Counteragent have the Tip Box guide's materials and fees
  assert.ok(run(`TIPBOX_RECIPES.filter(r=>!TIPBOX_ONLY.includes(r)).every(t=>{const d=RECIPES.find(r=>r.cat===t.cat&&r.id===t.id);
    return d&&d.fee===t.fee&&JSON.stringify([...d.mats].sort())===JSON.stringify([...t.mats].sort())})`));
  assert.equal(run(`RECIPE_LIST.filter(r=>r.cat==="Cooking"&&r.lv===3).length`), 6);
  assert.equal(run(`JSON.stringify(RECIPE_LIST.find(r=>r.id===12048).mats)`), "[[518,2],[509,10],[7452,1]]");   // Honey Herbal Tea: the book's 2 Honey
  assert.ok(run(`RECIPE_LIST.filter(r=>r.cat==="Cooking").every(r=>r.mats.every(([id])=>!/^#|Unknown/.test(itemName(id))&&!/ none"/.test(itemIcon(id))))`), "every ingredient has a name and an icon");
  assert.equal(run(`shopPrice(7472)`), 750); assert.equal(run(`shopPrice(12127)`), 2000);              // the Cooking Ingredient Trader
  assert.equal(run(`shopPrice(717)`), 450); assert.equal(run(`SHOPS_OF[717][0][1].length`), 12);        // the Tool Dealers' Blue Gemstone
  assert.equal(run(`shopPrice(107452)`), 3000);                                                          // Brewer Telsa's Nordfeld Beer,
  assert.equal(run(`shopQuest(SHOPS_OF[107452][0][3])`), "after the Nordfeld: Special Beer! quest · ");  // after Burkel's quest
  assert.equal(run(`recipeNpc(RECIPE_LIST.find(r=>r.id===107452))`), "Brewer Burkel (Nordfeld: Special Beer! daily quest) · nordfeld 205,142");
  assert.ok(run(`RECIPES.every(r=>RECIPE_CATS.includes(r.cat)&&r.mats.length&&r.mats.every(([id,n])=>RECIPE_ITEMN[id]&&n>0))`));
  assert.equal(run(`itemName(1301)`), "Axe");                                                          // a recipe's name for an item no monster drops
  const ok = (q, cat) => run(`RECIPES.filter(r=>recipeOk(r,{q:${JSON.stringify(q)},cat:${JSON.stringify(cat || "")}})).map(r=>r.id)`);
  assert.ok(ok("axe").includes(1301));
  assert.ok(ok("jellopy").includes(1750));                                                             // a material finds what it turns into: Arrow
  assert.ok(ok("jellopy", "Forging").every(id => run(`RECIPES_MAKING[${id}][0].cat`) === "Forging"));
  assert.ok(ok("#998").length > 10);                                                                   // Iron, by its number
  // Materials worth: your Market price first, else what an NPC pays; +? counted for a material with neither
  const blade = "RECIPES.find(r=>r.id===1107)";                                                        // 25 Tooth of Bat + 45 Iron
  run(`state.prices={998:100,913:50}`);
  assert.deepEqual(run(`JSON.stringify(recipeWorth(${blade}))`), JSON.stringify({ z: 45 * 100 + 25 * 50, unknown: 0 }));
  // an NPC's fee counts too: Counteragent = Alcohol + Detrimindexta + Empty Bottle + 3,000 z at Morgenstein
  const ca = "RECIPES.find(r=>r.id===973)";
  assert.equal(run(`${ca}.cat`), "Mixture & Counteragent"); assert.equal(run(`${ca}.npc[0]`), "Morgenstein");
  run(`state.prices={970:1000,971:2000,713:10}`);
  assert.equal(run(`recipeWorth(${ca}).z`), 3000 + 1000 + 2000 + 10);
  assert.ok(ok("javadullihan").includes(983));                                                        // by NPC: Black Dyestuffs
  assert.ok(ok("counteragent").includes(975));                                                        // Scarlet Dyestuffs uses it
  run(`state.prices={}`);
  const i = run(`popItem("909")`);                                                                     // Jellopy
  assert.match(i.body, /Used in/); assert.match(i.acts, /data-infoact="recipes"/);
  assert.match(run(`popItem("1750").body`), /Made from \(\d+ ways\)/);                                // Arrow: many ways
  // Made from is one table, a row per way: what it makes, then its materials
  const arrow = run(`popItem("1750").body`).split("<h3>Used in")[0], mt = arrow.split('<th>Makes</th>').length - 1;
  assert.equal(mt, 1); assert.match(arrow, /<th>Makes<\/th><th>Materials<\/th>/);
  assert.match(run(`popGear(19333).body`), /<th>Makes<\/th><th>Materials<\/th>[\s\S]*Clock Tower Manager Headphones[\s\S]*100×<\/span> <a href="#" data-info="item:25506">Cute Broom/);
  assert.match(run(`popGear(1107).body`), /Made from/);                                                // Blade: a forged weapon
  // icons: drops and recipe items from the item sheet, gear from its own, cards their picture
  assert.match(run(`itemIcon(909)`), /ico-item"/);
  assert.match(run(`itemIcon(1301)`), /ico-gear"/);
  assert.match(run(`itemIcon(4124)`), /ico-card"/);                                                  // Medusa Card: the client's picture
  assert.match(run(`itemIcon(4123)`), /ico-cardDb"/);                                                // Eddga Card: not in the client's card pictures since 26 Nov, the database's
  assert.ok(run(`[...Object.keys(ITEMN),...Object.keys(RECIPE_ITEMN)].every(id=>!/ none"/.test(itemIcon(id)))`), "every item has an icon");
  // Memorial: 5 Jello Fragments make their Jellostone, and an Expedition piece takes its Subjugation Team piece, crystals and stones
  const mem = id => run(`JSON.stringify(RECIPE_LIST.find(r=>r.cat==="Memorial"&&r.id===${id}))`);
  assert.deepEqual(JSON.parse(mem(25470)).mats, [[25465, 5]]);                                        // Crimson Jellostone: 5 Poring Jello Fragment
  assert.deepEqual(JSON.parse(mem(15221)).mats, [[15220, 1], [25424, 50], [25470, 2]]);                // Expedition's Armor
  assert.equal(run(`itemName(25470)`), "Crimson Jellostone"); assert.equal(run(`itemName(15221)`), "Expedition's Armor");
  const memOk = q => run(`RECIPE_LIST.filter(r=>recipeOk(r,{q:${JSON.stringify(q)},cat:"Memorial"})).map(r=>r.id)`);
  assert.deepEqual([...memOk("poporing")], [25471]);                                                       // a fragment finds its stone
  assert.ok(memOk("equipment enhancer").length === 24);                                                // the NPC, by its client name
  assert.deepEqual([...memOk("mysterious artisan")].sort(), [28568, 28569, 28570, 28571]);               // the Oath rings and earrings
  assert.match(run(`popItem("25465").body`), /Used in/); assert.match(run(`popGear(15221).body`), /Made from/);
  assert.doesNotMatch(run(`recipeWhere(RECIPE_LIST.find(r=>r.id===25470))`), /undefined| z</);         // no fee to show
  // a costume enchant stone: what it gives, its slot, and the box it comes out of at random
  const stone = run(`popItem("6908").body`);
  assert.match(stone, /<h3>Enchant stone<\/h3>[\s\S]*ASPD \+1[\s\S]*costume garment/);
  assert.match(stone, /<h3>Comes in<\/h3>[\s\S]*<th>Box<\/th><th>You get<\/th>[\s\S]*data-info="item:104672"[\s\S]*Random 1 <span class="note">of 4/); assert.doesNotMatch(stone, /No monster/);
  assert.match(run(`popItem("25304").body`), /Set: Critical Stones \(Upper, Middle, Lower\)/);
  // Used in is the same table: the item each recipe makes, with its icon and link, then all its materials, this item among them
  const frag = run(`popItem("25465").body`).split("<h3>Used in")[1];
  assert.match(frag, /<th>Makes<\/th><th>Materials<\/th>/);
  assert.match(frag, /ico-item[^>]*>[\s\S]*?data-info="item:25470">Crimson Jellostone<\/a>[\s\S]*?5×<\/span> <a href="#" data-info="item:25465">/);
  // Mithril Ore: no monster drops it, but the hard mode boxes do, and Thor's Flame makes Mithril from it for the Oath rings
  assert.deepEqual(JSON.parse(mem(25430)).mats, [[25429, 10]]);
  assert.deepEqual(JSON.parse(mem(28570)).mats, [[25459, 15], [25430, 10]]);                          // Ring of Blue Oath
  const ore = run(`popItem("25429")`);
  assert.equal(ore.title, "Mithril Ore"); assert.match(ore.body, /Orc's Memory<\/b> hard mode/); assert.doesNotMatch(ore.body, /No monster/);
  assert.match(run(`popItem("25465").body`), /Poring Village<\/b> on Monday/);
  assert.match(run(`popItem("990").body`), /Ant Hell<\/b> hard mode/);                               // Red Blood: the hard mode boxes' elemental ores
  assert.ok(run(`MEMORIALS.every(m=>(m.hard||[]).every(x=>x[0]))`), "every hard mode reward is an item");                       // a Jello Fragment's weekday
  assert.ok(run(`RECIPE_LIST.filter(r=>r.cat==="Memorial").flatMap(r=>[r.id,...r.mats.map(m=>m[0])]).every(id=>!/ none"/.test(itemIcon(id)))`), "every memorial item has an icon");
});

t("monster pictures: every monster has one, at icon height in lists and full size in the popup", () => {
  const S = JSON.parse(run("JSON.stringify(ICON_SHEETS.mob)")), i = S.ids.indexOf(1002), rows = Math.ceil(S.ids.length / S.cols);
  assert.equal(new Set(S.ids).size, S.ids.length, "mob ids repeat");
  assert.ok(run(`MOBS.every(m=>!/ none"/.test(mobIcon(m.id)))`), "every monster has a picture");
  const h = run(`mobIcon(1002)`);                                                                     // Poring: half size, 24 x 24
  assert.ok(h.includes('class="ico ico-mob"'));
  assert.ok(h.includes(`width:${S.w / 2}px;height:${S.h / 2}px;background-size:${S.cols * S.w / 2}px ${rows * S.h / 2}px;`));
  assert.ok(h.includes(`background-position:-${i % S.cols * S.w / 2}px -${Math.floor(i / S.cols) * S.h / 2}px`));
  assert.ok(!run(`mobIcon(1002,2)`).includes("width:"));                                             // full size: the class's 48 x 48
  assert.match(run(`popMob(MOB_BY_ID.get(1002)).ico`), /ico-mob"/);
  assert.match(run(`infoDroppers(909)`), /ico-mob il"/);                                              // Jellopy's droppers
  assert.match(run(`mobIcon(-5)`), / none"/);                                                         // no picture: an empty cell
});

t("memorial gear: Subjugation Team and Expedition lines as the client describes them, each set bonus counted once", () => {
  const acc = gear => run(`BUILD.compute({baseLv:70,jobLv:1,base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:${JSON.stringify(gear)}},"Knight",aspdBase).acc`);
  const none = acc({});
  const armor = r => acc({ armor: { id: 15221, refine: r } });                   // Expedition's Armor: MaxHP +500, MaxSP +30, DEF +30; at +3 DEF +10, MaxHP +50
  assert.deepEqual([armor(0).hp, armor(0).sp, armor(0).def], [500, 30, 30]);
  assert.deepEqual([armor(3).hp, armor(3).def], [550, 40]);
  assert.equal(armor(0).aspdPct, none.aspdPct);                                  // its after-attack delay is the set's, not the armor's
  assert.equal(armor(0).fct, none.fct);
  assert.deepEqual([acc({ armor: { id: 15220 } }).hp, acc({ armor: { id: 15220 } }).def], [300, 20]);
  assert.equal(acc({ acc2: { id: 28570 } }).st.int, 2);                           // Ring of Blue Oath: INT +2, DEX +2 at any refine
  assert.equal(acc({ acc2: { id: 28570, refine: 7 } }).st.dex, 4);
  const set = acc({ armor: { id: 15221, refine: 6 }, garment: { id: 20868, refine: 5 }, shoes: { id: 22151, refine: 5 }, acc1: { id: 28540, refine: 5 } });
  assert.equal(set.atk - none.atk, 20);
  assert.equal(set.aspdPct - none.aspdPct, 5);                                    // total refine 21: after-attack delay −5% once
  assert.ok(!set.unmodelled.some(x => /heal/.test(x)));                           // HP / SP heal effect lines are quiet
});

t("Jellostones: what the wanted Expedition pieces still need, and when the last stone is ready", () => {
  run(`state.jello={frag:{},stone:{},want:[],crystals:0}`);
  assert.equal(run(`jelloReady()`), null);                                        // nothing wanted
  run(`state.jello.want=[15221]`);                                                // Expedition's Armor: 2 Crimson Jellostone
  assert.deepEqual(run(`jelloShort().find(x=>x.j.stone[0]===25470)`).stones, 2);
  assert.equal(run(`jelloShort().find(x=>x.j.stone[0]===25470)`).frags, 10);
  run(`state.jello.stone[25470]=1;state.jello.frag[25465]=5`);                     // one stone and 5 fragments: craft now, ready in 3 days
  const now = Date.UTC(2026, 9, 21, 12);
  assert.equal(run(`jelloReady(${now})`), now + 3 * 864e5);
  run(`state.jello.craft={id:25470,due:${now + 864e5}};state.jello.frag={}`);      // the one crafting counts too
  assert.equal(run(`jelloShort().find(x=>x.j.stone[0]===25470)`).stones, 0);
  assert.equal(run(`jelloReady(${now})`), null);
  // Expedition Ring: 3 Dusk = 15 Drops fragments at one a Wednesday and a fifth of each weekend box (1.4 a week), then the last 3-day craft
  run(`state.jello={frag:{},stone:{},want:[28540],crystals:0}`);
  const d = (run(`jelloReady(${now})`) - now) / 864e5;
  assert.ok(d > 15 / 1.4 * 7 && d < 15 / 1.4 * 7 + 10, String(d));
  assert.equal(run(`jelloNeed()[25472]`), 3);
});

t("Jellostones: Expeditionary Force pieces count like the Expedition ones, Conqueror ones by name with future content", () => {
  assert.equal(run(`EXPEDITIONARY.length+" "+LATER_RUNGS.conqueror.pieces.length`), "16 16");
  assert.ok(run(`EXPEDITIONARY.every(x=>EXPEDITION.some(e=>e.id===x.from[0])&&BUILD.item(x.id).name===x.name&&BUILD.item(x.id).lv===80)`)); // each from an Expedition piece, and on the Equipment tab
  assert.ok(run(`EXPEDITION.every(e=>EXPEDITIONARY.filter(x=>x.from[0]===e.id).length===2)`));              // two ways to go from each
  assert.ok(run(`LATER_RUNGS.conqueror.pieces.every(x=>EXPEDITIONARY.some(c=>c.id===x.from[0]&&c.name===x.from[1]))`)); // each from an Expeditionary Force one
  // Expedition's Armor (2 Crimson), then Expeditionary Force Chain Mail (4) and Conqueror's Mail (6): 12 Crimson Jellostones in all
  run(`state.jello={frag:{},stone:{},want:[15221,15223,"Conqueror's Mail"],crystals:0}`);
  assert.equal(run(`SHOW_FUTURE`), false);                                        // future content is hidden by default: the Conqueror piece doesn't count
  assert.equal(run(`jelloNeed()[25470]`), 6);
  assert.equal(run(`JSON.stringify(memCrystals().map(([c,n])=>[c[1],n]))`), JSON.stringify([["Faintly Glowing Crystal", 50], ["Crystal of Blue Light", 50]]));
  run(`SHOW_FUTURE=true`);
  assert.equal(run(`jelloNeed()[25470]`), 12);
  assert.equal(run(`JSON.stringify(memCrystals().map(([c,n])=>[c[1],n]))`), JSON.stringify([["Faintly Glowing Crystal", 50], ["Crystal of Blue Light", 50], ["Crimson Crystal", 50]]));
  // a saved want list keeps ids (even as text) and Conqueror names, turns the names used before the update into ids, and drops what isn't an upgrade
  run(`SHOW_FUTURE=false`);
  const r = load({ jello: { want: ["15221", "Contingent Mail", "Conqueror's Mail", "Nope", 909] } });
  assert.equal(r(`JSON.stringify(state.jello.want)`), JSON.stringify([15221, 15223, "Conqueror's Mail"]));
});

t("memorial enchants: every pool's chances add up to 100%, the Job Essences' too (the Ninja's with them)", () => {
  assert.equal(run(`Object.entries(MEM_ENCHANT).flatMap(([g,ps])=>Object.entries(ps).filter(([,r])=>Math.abs(r.reduce((t,[,v])=>t+v,0)-100)>0.2).map(([p])=>g+" "+p)).join()`), "");
  // Expeditionary Force armor: 26 essences at 0.1% (Lv.1) and 0.05% (Lv.2), 3.9% in all, the Ninja's two hidden
  assert.equal(run(`memEssences("expeditionary").length`), 48);
  assert.equal(run(`Math.round(memEssences("expeditionary").reduce((t,e)=>t+e.v,0)*100)/100`), 3.6);
  // and the 1st jobs' Lv.1 ones, seen on it, with no chance; none on the others
  assert.deepEqual(JSON.parse(run(`JSON.stringify(["subjugation","expedition","expeditionary"].map(g=>memFirst(g).filter(e=>e.v===null).length))`)), [0, 0, 6]);
  assert.ok(run(`MEMORIALS.find(m=>m.lv===80).normal.some(x=>x[0]===25476)&&!/ none"/.test(mobIcon(20081))`));   // Red Magic Crystal, and the boss's picture
});

t("memorial dungeons: each has its monsters, with pictures", () => {
  assert.equal(run(`MEMORIALS.flatMap(m=>m.mobs.filter(([id])=>/ none"/.test(mobIcon(id))).map(x=>x[1])).join()`), "");
  assert.ok(run(`MEMORIALS.every(m=>m.mobs.length>=4)`));
});

t("Expeditionary Force gear: its own lines, the +5 ones, and the set's from a combined refine of 25", () => {
  const acc = gear => run(`BUILD.compute({baseLv:80,jobLv:1,base:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},gear:${JSON.stringify(gear)}},"Knight",aspdBase).acc`);
  const none = acc({}), robe = r => acc({ armor: { id: 15225, refine: r } });
  assert.deepEqual([robe(0).hp, robe(0).sp, robe(0).def, robe(5).def, robe(5).sp], [500, 70, 40, 50, 90]);
  assert.equal(robe(0).matk, none.matk);                                          // MATK +25 is the set's, not the robe's
  const melee = r => acc({ armor: { id: 15223, refine: r }, garment: { id: 20870, refine: 6 }, shoes: { id: 22153, refine: 6 }, acc1: { id: 28542, refine: 6 } });
  assert.equal(melee(6).atk - none.atk, 25);
  assert.deepEqual([melee(6).aspdPct - none.aspdPct, melee(7).aspdPct - none.aspdPct], [5, 12]); // the cloak's 5%, and the set's 7% from 25
  assert.equal(melee(7).critDmg - none.critDmg, 2);
  assert.equal(run(`BUILD.item(1815).el+" "+BUILD.item(1131).el`), "shadow water"); // the new MVPs' weapons have their element
});

t("Star weapons: each ★ weapon's certificates come from its own weapon, and the monster that gets you copies fastest", () => {
  assert.equal(run(`STAR_W.length`), 17);                                         // the ★ weapons in Global's client
  const src = id => JSON.parse(run(`JSON.stringify(starSrc(STAR_W.find(x=>x.id===${id})).map(x=>x.id))`));
  assert.deepEqual(src(540118), [540106]);                                        // ★ Book: the Book monsters drop
  assert.deepEqual(src(510183), [510131]);                                        // ★ Stiletto: Stiletto, not any dagger
  // ★ Book: Mimic, Garm Baby and Lude drop it with no published rate: listed, not timed
  const book = JSON.parse(run(`JSON.stringify(starMobs(STAR_W.find(x=>x.id===540118)).map(o=>[o.id,o.per,o.unk]))`));
  assert.ok(book.some(([id, per, unk]) => id === 1191 && per === 0 && unk), JSON.stringify(book));
  // ★ Jur: Martin drops the Jur at 0.05%, twice that with +100% drop bonus
  const per = () => run(`starMobs(STAR_W.find(x=>x.id===610092)).find(o=>o.id===1145).per`);
  near(per(), 0.0005);
  run(`state.dropBonus=100`);
  near(per(), 0.001);
  run(`state.dropBonus=0;state.star={have:{610092:40},refine:9}`);
  assert.equal(run(`starLeft(STAR_W.find(x=>x.id===610092))`), 60);
  run(`state.star.have[610092]=150`);
  assert.equal(run(`starLeft(STAR_W.find(x=>x.id===610092))`), 0);
  setup("Assassin", { atkTxt: "300+300", st: {}, a: { name: "x", type: "auto", pct: 100, hits: 1, el: "W", cast: 0, delay: 0, sp: 0, targets: 1 } });
  const b = JSON.parse(run(`JSON.stringify((()=>{const b=starBest(STAR_W.find(x=>x.id===510183),0);return b&&{ph:b.ph,per:b.per,kph:b.kph,ds:b.ds}})())`));
  assert.ok(b && b.ph > 0 && b.ds.every(([id]) => id === 510131), JSON.stringify(b));   // a Stiletto dropper
  near(b.ph, b.per * b.kph);
  // a save from before the rename keeps its certificates and refine under stellar; they move to star
  const old = load({ stellar: { have: { 610092: 40 }, refine: 9 } });
  assert.equal(old(`JSON.stringify(state.star)`), JSON.stringify({ have: { 610092: 40 }, refine: 9 }));
  assert.equal(old(`"stellar" in state`), false);
});

t("Brewing simulator: rAthena's Prepare Potion rate and each potion's random term", () => {
  const v = "({jobLv:50,int:60,dex:60,luk:40,pp:10,pr:10,hom:0})";
  assert.equal(run(`brewBase(${v})`), 5800);                                        // the numbers roz.prontera.info's calculator starts with
  const ch = id => JSON.parse(run(`JSON.stringify(brewChance(${v},${id}))`));
  near(ch(501).lo, 0.781); near(ch(501).hi, 0.88); near(ch(501).avg, 0.8305);      // +20% and 0.1–10%: its 78.10 / 83.05 / 88.00%
  near(ch(970).avg, 0.7305); near(ch(7136).avg, 0.6305);                            // Alcohol +10%, Acid Bottle none
  assert.deepEqual(ch(505), { lo: 0.58, hi: 0.58, avg: 0.58 });                     // Blue Potion: no random term
  near(ch(546).lo, 0.53); near(ch(546).avg, 0.5545); near(ch(547).avg, 0.5295); near(ch(7139).avg, 0.5295);
  assert.equal(run(`brewChance({jobLv:70,int:999,dex:999,luk:999,pp:10,pr:10,hom:5},501).avg`), 1);   // never over 100%
  assert.equal(run(`brewChance({jobLv:1,int:1,dex:1,luk:1,pp:0,pr:0,hom:0},547).lo`), 0.0001);       // nor under 0.01%
  assert.ok(run(`BREW_RECIPES.every(r=>BREW_MANUAL[r.id])`));                       // every potion has its guide
  // a run of tries lands near the average
  const r = JSON.parse(run(`(()=>{let s=1;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;return JSON.stringify(brewRoll(${v},501,20000,rnd))})()`));
  assert.equal(r.ok + r.fail, 20000);
  assert.ok(Math.abs(r.ok / 20000 - 0.8305) < 0.02, JSON.stringify(r));
});

t("Cooking simulator: dish levels, kits, cook mastery", () => {
  assert.deepEqual(JSON.parse(run(`JSON.stringify([12041,12045,12046,12068,12070].map(dishLv))`)), [1, 5, 1, 3, 5]);
  assert.equal(run(`dishFx(12068)`), "LUK +3");
  assert.ok(run(`COOK_RECIPES.every(r=>dishFx(r.id)===dishFx(r.id).slice(0,3)+" +"+dishLv(r.id))`));   // the text's +N is the dish's level
  // Fried Grasshopper Legs (Lv 1, 3 ingredients), Outdoor kit, Base Lv 50, DEX 50, LUK 30, mastery 0:
  // 1200 + 1020 + 1020 − 400 − 710 − 1000 = 1130, plus 600–2900 and minus 100–400
  const v = "({baseLv:50,dex:50,luk:30,mastery:0,kit:11})", r = "RECIPES.find(x=>x.id===12041)";
  const c = JSON.parse(run(`JSON.stringify(cookChance(${v},${r}))`));
  near(c.lo, 0.133); near(c.hi, 0.393); near(c.avg, (1130 + 1750 - 250) / 10000);
  near(run(`cookChance(${v},${r},13).avg`), (1130 + 2400 + 1750 - 250) / 10000);   // Professional: two kit levels more
  assert.equal(run(`cookChance(${v},${r},15).avg`), 1);                            // rAthena's Fantastic kit always works
  near(run(`cookChance({...${v},mastery:1999},${r}).avg`), (1130 + 3950 - 250) / 10000);   // 30–49% at full mastery
  assert.equal(run(`cookMastery(0,${r},true)`), 5);
  assert.equal(run(`cookMastery(0,${r},false)`), 0);                               // never under 0
  assert.equal(run(`cookMastery(100,RECIPES.find(x=>x.id===12045),true)`), 120);   // Lv 5: 20 a dish
  assert.equal(run(`cookMastery(100,RECIPES.find(x=>x.id===12045),false)`), 90);   // and 4 + 2×3 off
  assert.equal(run(`cookMastery(1995,${r},true)`), 1999);
  const roll = JSON.parse(run(`(()=>{let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;return JSON.stringify(cookRoll(${v},${r},500,rnd))})()`));
  assert.equal(roll.ok + roll.fail, 500);
  assert.ok(roll.ok > 0 && roll.mastery > 0 && roll.mastery <= 1999, JSON.stringify(roll));   // mastery climbs as dishes work
});

t("Brewing and Cooking simulators: typed numbers over the character's, saved per account", () => {
  setup("Alchemist", { jobLv: 40, baseLv: 60, st: { dex: "50+5", luk: "20" }, intTxt: "30", skills: { "potion-research": 5, "prepare-potion": 7 } });
  assert.equal(run(`JSON.stringify(brewVals())`), JSON.stringify({ jobLv: 40, int: 30, dex: 55, luk: 20, pp: 7, pr: 5, hom: 0 }));
  run(`state.craftSim.brew={dex:90,hom:3}`);
  assert.equal(run(`brewVals().dex`), 90); assert.equal(run(`brewVals().hom`), 3); assert.equal(run(`brewVals().luk`), 20);
  assert.equal(run(`JSON.stringify(cookVals())`), JSON.stringify({ baseLv: 60, dex: 55, luk: 20, mastery: 0, kit: 11 }));
  // a save's simulator settings are cleaned up when it loads
  const run2 = load({ craftSim: { brew: { dex: "70", pp: 40, junk: 1 }, cook: { kit: 20, mastery: -5, luk: "x" } } });
  assert.deepEqual(JSON.parse(run2(`JSON.stringify(state.craftSim)`)), { brew: { dex: 70, pp: 10 }, cook: { mastery: 0, kit: 13 } });
});

t("world maps: Lutie, its field and the Toy Factory are on the client's Midgard North, Lutie a town; Karu and Undersea Cave 4F on Midgard", () => {
  assert.equal(run("WORLDMAPS.map(w=>w.name).join()"), "Midgard,Midgard North,Nordfeld");
  assert.equal(run("['xmas','xma_f01','xma_d01','xma_d02'].map(m=>WORLDMAPS[worldOf(m)]?.name).join()"), "Midgard North,Midgard North,Midgard North,Midgard North");
  assert.equal(run("TOWNS.xmas+' '+isTown('xmas')"), "Lutie, the Snow Village true");
  assert.equal(run("dunOf('xma_d02').floors.map(f=>f[0]).join()"), "xma_d01,xma_d02");
  assert.equal(run("['bea_d01','iz_d03','iz_d04'].map(m=>WORLDMAPS[worldOf(m)]?.name).join()"), "Midgard,Midgard,Midgard");
  // no picture name with a space in it
  assert.equal(run("WORLDMAPS.filter(w=>/\\s/.test(w.file)).length"), 0);
});

t("Maps tab: All floors adds up a dungeon's spawn counts from SPAWN, by level, and an unknown count stays unknown", () => {
  const d = "dunOf('alde_dun01')";
  assert.equal(run(`${d}.n`), "Clock Tower Dungeon");
  assert.equal(run(`${d}.floors.length`), 8);
  const floors = JSON.parse(run(`JSON.stringify(${d}.floors.map(f=>f[0]))`));
  const spawn = JSON.parse(run("JSON.stringify(SPAWN)")), want = {};
  for (const [id, rows] of Object.entries(spawn)) for (const [mp, c] of rows) if (floors.includes(mp)) want[id] = (want[id] ?? 0) + c;
  const got = JSON.parse(run(`JSON.stringify(dunMobs(${d}).map(x=>[x.m.id,x.n,x.m.lv]))`));
  assert.deepEqual(Object.fromEntries(got.map(([id, c]) => [id, c])), want);
  assert.deepEqual(got.map(x => x[2]), got.map(x => x[2]).sort((a, b) => a - b));
  // made-up floors: 5 + 7 add up, and 5 + unknown (either way round) is unknown, not 5
  assert.deepEqual(JSON.parse(run(`(()=>{const m=id=>({id,name:"M"+id,lv:id});Object.assign(MAPMOBS,{t_a:[{m:m(1),n:5},{m:m(2),n:5},{m:m(3),n:null}],t_b:[{m:m(1),n:7},{m:m(2),n:null},{m:m(3),n:5}]});
    const r=dunMobs({floors:[["t_a"],["t_b"],["no_such_map"]]}).map(x=>x.n);delete MAPMOBS.t_a;delete MAPMOBS.t_b;return JSON.stringify(r)})()`)), [12, null, null]);
  assert.equal(run("spSum([5,7])"), "≈12");
  assert.equal(run("spSum([5,null])"), "?");
  // All floors holds only while its floor is the map showing
  run("state.map=state.mapAll='alde_dun01'");
  assert.equal(run("mapDun(mapKey(state.map)).n"), "Clock Tower Dungeon");
  run("state.map='prt_f08'");
  assert.equal(run("mapDun(mapKey(state.map))"), null);
  // the Map card's line: a town, an open field with its levels
  assert.equal(run("mapFactsTxt('prontera')").split(" · ")[1], "town");
  assert.match(run("mapFactsTxt('prt_f08')"), /open · on the .+ map · monsters Lv \d+/);
});

t("Monsters & maps: works with no character; the old Monster info and Maps tabs open it", () => {
  // no Monster info or Maps tab, and their old links and saved tabs land on Monsters & maps
  assert.doesNotMatch(html, /data-tabbtn="(mobinfo|mapinfo)"|id="(mobInfoCard|mapInfoCard|mobPanel)"/);
  assert.equal(run("OLD_TAB['monster-info']"), "maps");
  // the Monsters and Map cards hide the columns worked out for a character until there is one
  assert.match(readFileSync(new URL("style.css", root), "utf8"), /#mobTable\.noChar[^{]+\{display:none\}/);
  assert.match(html, /id="farmNoChar"/);
  // the Map card takes towns and lists every map
  assert.match(html, /id="mapCard"[\s\S]*id="mapInfoMore"[\s\S]*id="mapInfoTable"/);
  assert.ok(run("mapInfoMaps().includes('prontera')"));
});

t("Navigation: routes from the nearest town, the Kafra teleport in front, and where a cell is on a map's picture", () => {
  // every spawn map a route reaches is one the page has, and every route starts in a town or where a town's Kafra teleports you
  const bad = JSON.parse(run(`JSON.stringify(Object.entries(NAVI_ROUTES).filter(([k,rs])=>!MAPMOBS[k]||!rs.every(([s,c,st])=>(isTown(s)||naviKafraFrom(s).length)&&c>=0&&Array.isArray(st))).map(([k])=>k))`));
  assert.deepEqual(bad, []);
  // Orc Dungeon 1F: Geffen's Kafra teleports you to the Orc Village field, a short walk away
  const g = JSON.parse(run(`JSON.stringify(naviRoute("orc_d01"))`));
  assert.equal(g.start, "gef_f10"); assert.ok(g.kafra.includes("geffen"), g.kafra.join());
  assert.ok(g.kafra.every(k => run(`isTown(${JSON.stringify(k)})`)));
  assert.ok(g.cells < 200, `${g.cells} cells`);
  assert.equal(g.steps[g.steps.length - 1][0], "in_orcs01");   // the last way out is the one into the dungeon
  // Payon Cave 1F: on foot from Archer Village next door, no Kafra
  const p = JSON.parse(run(`JSON.stringify(naviRoute("pay_d00"))`));
  assert.deepEqual(p.kafra, []); assert.equal(p.start, "pay_arche");
  // a map the Navigation has no way into, and one it doesn't have at all
  assert.equal(run(`naviRoute("nrd_dun02")`), null);
  assert.equal(run(`naviRoute("gl_chu")`), null);
  // a 280 x 400 field sits in the middle of its square picture, north up
  assert.deepEqual(JSON.parse(run(`JSON.stringify(NAVI_SIZE.pay_f08)`)), [280, 400]);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(naviAt("pay_f08",0,400))`)), [15, 0]);
  assert.deepEqual(JSON.parse(run(`JSON.stringify(naviAt("pay_f08",280,0))`)), [85, 100]);
  // a spawn map lists its ways out once, at the end of Getting there, without the map the route comes in from; a town keeps its own list
  const rt = run(`naviRouteHtml("orc_d01")`), ls = run(`naviLists("orc_d01")`);
  assert.match(rt, /Other ways out: /);
  assert.doesNotMatch(rt.slice(rt.indexOf("Other ways out")), /data-navito="in_orcs01"/);
  assert.doesNotMatch(ls, /Ways out/);
  assert.match(run(`naviLists("geffen")`), /<b>Ways out<\/b>/);
  // Getting there is a section of its own, open at first
  assert.match(rt, /^<details class="more naviRoute" data-mapfold="Map planner: getting there" open><summary>Getting there<\/summary>/);
  // an MVP's room (the Navigation's b_ maps) is named after its MVP and opens the MVP's details, on the map and in the ways out
  assert.equal(run(`naviName("b_gef_f03")`), "Orc Hero's room");
  assert.equal(run(`naviName("b_pry_d04")`), "Osiris's room");
  const oh = run(`MOBS.find(m=>m.name==="Orc Hero").id`);
  assert.match(run(`naviRouteHtml("gef_fild03")`), new RegExp(`<a href="#" data-info="mob:${oh}">Orc Hero's room</a>`));
  assert.match(run(`naviMarks("gef_fild03")`), new RegExp(`class="naviMark warp" [^>]*data-info="mob:${oh}"`));
  // the walk reads as a time; its cells are in the tooltip
  assert.match(rt, /title="≈[\d,]+ cells walked[^"]*">about [^<]+ on foot</);
});

t("Navigation: each NPC in a map's list has its picture from the client, by its look", () => {
  // every NPC the Navigation places has a look (its sprite's job id); Februs, from the client's dialogue, has none
  const rows = JSON.parse(run("JSON.stringify(Object.values(NAVI_NPCS).flat())"));
  assert.deepEqual(rows.filter(r => r.length < 5).map(r => r[0]), ["Februs"]);
  // each look has a picture, but the castles' guild flags (722, a 3D model in the client); no database sheet under it
  const S = JSON.parse(run("JSON.stringify(ICON_SHEETS.npc)"));
  assert.equal(S.file, "img/npc-client.png"); assert.equal(run(`"npcDb" in ICON_SHEETS`), false);
  assert.deepEqual([...new Set(rows.filter(r => r.length > 4 && !S.ids.includes(r[4])).map(r => r[4]))], [722]);
  // a Kafra Employee in Prontera's list: its dot, its picture at two thirds size (32 px), then its name; a flag gets an empty cell
  const ls = run(`naviLists("prontera")`), k = run(`NAVI_NPCS.prontera.find(r=>r[0]==="Kafra Employee")[4]`), i = S.ids.indexOf(k);
  assert.match(ls, new RegExp(`<li class=""><span class="naviDot npc k"></span><span class="ico ico-npc naviNpcPic" aria-hidden="true" style="width:32px;height:32px;background-size:640px \\d+px;background-position:-${i % S.cols * 32}px -${Math.floor(i / S.cols) * 32}px"></span><span>Kafra Employee <span class="note">`));
  assert.match(ls, /<span class="ico ico-npc naviNpcPic none" aria-hidden="true" style="width:32px;height:32px;"><\/span><span>Kriemhild /);
});

t("a new visitor starts with no session and no job picked", () => {
  const app = load();
  assert.equal(app("state.sessions.length"), 0);
  assert.equal(app("state.current"), null);
  assert.equal(app("state.noJob"), true);
  assert.equal(app("noChar()"), true);
  assert.equal(app("cur()===NO_SESS&&stats(cur())===null&&sessMap(cur())===null"), true);
  app("renderAll();renderHome()");                                          // every tab draws without a session
  // Home's What's new banner: a highlight's days as they stand today, by its first and last day
  const whenOn = day => app(`ROADMAP_TODAY="${day}";JSON.stringify(newsWhen([["2026-10-30","2026-11-01"],["2026-11-06","2026-11-08"]]))`);
  assert.equal(whenOn("2026-10-29"), '{"now":false,"text":"Next: 30 Oct to 1 Nov"}');
  assert.equal(whenOn("2026-10-30"), '{"now":true,"text":"On now, until 1 Nov"}');
  assert.equal(whenOn("2026-11-01"), '{"now":true,"text":"On now, until 1 Nov"}');
  assert.equal(whenOn("2026-11-02"), '{"now":false,"text":"Next: 6 to 8 Nov"}');
  assert.equal(whenOn("2026-11-09"), "null");
  app("ROADMAP_TODAY=undefined");
  assert.equal(app("state.sessions.length"), 0);                           // and reading doesn't make one
  app("sessNow().entries.push({t:1,lv:5,pct:1})");                          // logging EXP (Farm here, New session…) starts one
  assert.equal(app("state.sessions.length+' '+(state.current===state.sessions[0].id)+' '+cur().entries.length"), "1 true 1");
  app("save()");
  const again = load(JSON.parse(app("JSON.stringify(state)")));
  assert.equal(again("state.sessions.length+' '+state.noJob"), "1 true");   // still no job until one is picked or set up
  assert.equal(load({ sessions: [], job: "Mage" })("state.sessions.length+' '+state.noJob+' '+state.current"), "0 undefined null");
  assert.equal(load({ job: "Mage", noJob: "yes" })("state.noJob"), undefined);
  assert.equal(app("C().mode='build';noChar()"), true);                      // build mode with base stats all 1 and no gear: not yet
  assert.equal(app("buildOf(C()).base.str=30;noChar()"), false);             // a raised stat (or a piece of gear) counts as set up
});

t("What's new: the 24 December update (its MVPs' maps), the 10 December one (Lutie's three maps) and the 3 December one (no new maps, so no floors card), every item they link named, every highlight opening one of their cards", () => {
  assert.equal(run("NEWS[0].when+' '+NEWS[0].name+' '+!!newsUpdate(NEWS[0])+' '+NEWS[0].floors.map(f=>f[0]).join('/')"), "2026-12-24 Izlude memorial & Lutie MVPs true xma_f01/xma_d02");
  assert.equal(run("NEWS[1].name+' '+!!newsUpdate(NEWS[1])+' '+NEWS[1].floors.map(f=>f[0]).join('/')"), "Lutie true xma_f01/xma_d01/xma_d02");
  assert.equal(run("NEWS[2].name+' '+!!newsUpdate(NEWS[2])+' '+NEWS[2].floors.length"), "Christmas events true 0");
  // every Lutie floor has monsters to draw
  assert.equal(run("NEWS[1].floors.filter(([mp])=>!(MAPMOBS[mp]||[]).length).join()"), "");
  for (const i of [0, 1, 2]) {
    // a row with one id and a name shows that name (gear, which itemName doesn't know); the others show the item's own
    assert.equal(run(`NEWS[${i}].cards.flatMap(c=>c.groups.flatMap(([,r])=>r.filter(([ids,nm])=>!(ids.length===1&&nm)).flatMap(([ids])=>ids))).filter(id=>itemName(id).startsWith('#')).join()`), "");
    assert.equal(run(`NEWS[${i}].highlights.filter(h=>h[3]!=="newsFloorsCard"&&!NEWS[${i}].cards.some(c=>c.id===h[3])).map(h=>h[0]).join()`), "");
  }
  assert.equal(run("JSON.stringify(NEWS[2].highlights.find(h=>h[0]==='Find the Santa')[4].map(w=>w[0]))"), '["2026-12-05","2026-12-12","2026-12-19","2026-12-26"]');
  assert.equal(run("JSON.stringify(NEWS[1].highlights.find(h=>h[0]==='Card Exchange')[4])"), '[["2026-12-10","2026-12-24"]]');
  // a monster or item named in the text opens its details, under the name it has in the game (or its plural)
  assert.match(run(`newsTitle("15 {mob:1246|Christmas Cookies} (xmas 1, 2)")`), /^15 <a [^>]*data-info="mob:1246"[^>]*><span>.+Christmas<\/span> Cookies<\/a>$/);
  assert.equal(run(`[...JSON.stringify(NEWS).matchAll(/\\{(mob|item):(\\d+)\\|([^{}|]+)\\}/g)].filter(([,k,id,nm])=>{const n=k==="mob"?(MOB_BY_ID.get(+id)||{}).name:itemName(+id);return !n||![n,n+"s",n+"es"].includes(nm)}).map(m=>m[0]).join()`), "");
  assert.equal(run(`NEWS.every(n=>n.cards.every(c=>!/[{}]/.test((c.intro||"")+c.groups.map(g=>newsTitle(g[0])+g[1].map(r=>newsTitle(r[1])+newsText(r[2])).join("")).join(""))))`), true);
  // a title goes without its spots: they're listed under it, with their places when there are several
  const spots = t => run(`newsTitle(${JSON.stringify(t)})+"|"+newsSpots(${JSON.stringify(t)}).replace(/<[^>]*>/g,"")`);
  assert.equal(spots("Winda the Messenger (xmas 131, 153)"), "Winda the Messenger|/navi xmas 131/153");
  assert.equal(spots("Clerk Molden (aldebaran 136, 132), gone"), "Clerk Molden, gone|/navi aldebaran 136/132");
  assert.equal(spots("Joh · Payon (payon 177, 107) and Morroc (morocc 167, 97)"), "Joh · Payon and Morroc|Payon /navi payon 177/107 · Morroc /navi morocc 167/97");
  assert.equal(spots("On the MVP tracker"), "On the MVP tracker|");
  // a spot shows as a /navi command to copy, in every update: none is left without its map
  assert.match(run(`newsText("Winda the Messenger (xmas 131, 153) & co")`), /^Winda the Messenger <a [^>]*data-copynavi="\/navi xmas 131\/153"[^>]*>\/navi xmas 131\/153<\/a> &amp; co$/);
  assert.equal(run(`JSON.stringify(NEWS).match(/\\((?:\\w+ )?\\d+, \\d+ (?:or|and) [^)]*\\)|\\(\\d{1,3}, \\d{1,3}\\)|\\/navi /g)`), null);
});

t("daily quests: a day runs 04:00 to 04:00 UTC, ticks are per character and clear when the day turns", () => {
  const at = iso => Date.parse(iso);
  assert.equal(run(`dailyDay(${at("2026-11-14T03:59:00Z")})`), "2026-11-13");   // before the reset: still yesterday
  assert.equal(run(`dailyDay(${at("2026-11-14T04:00:00Z")})`), "2026-11-14");
  assert.equal(run(`new Date(dailyNext(${at("2026-11-14T03:59:00Z")})).toISOString()`), "2026-11-14T04:00:00.000Z");
  assert.equal(run(`new Date(dailyNext(${at("2026-11-14T04:00:00Z")})).toISOString()`), "2026-11-15T04:00:00.000Z");
  const id = run("DAILIES[0].id");
  run(`state.job="Mage";dailyTick(${id},true)`);
  assert.equal(run("dailyDone().length"), 1);
  assert.equal(run(`state.job="Acolyte";dailyDone().length`), 0);               // another character has its own ticks
  run(`state.job="Mage";C().daily.day="2000-01-01"`);
  assert.equal(run("dailyDone().length"), 0);                                    // yesterday's tick doesn't count today
  run(`dailyTick(${id},true);dailyTick(${id},false)`);
  assert.equal(run("dailyDone().length"), 0);
  // the level filter: a daily with no level in the client always counts as allowed
  assert.equal(run("dailyLvOk({lv:80},79)+' '+dailyLvOk({lv:80},80)+' '+dailyLvOk({lv:null},1)"), "false true true");
  // the level range: both ends count, an empty end is no bound, and a daily with no level always shows
  assert.equal(run("[40,70,71].map(lv=>dailyLvIn({lv},{from:40,to:70}))+' '+dailyLvIn({lv:5},{from:null,to:10})+' '+dailyLvIn({lv:null},{from:40,to:70})"), "true,true,false true true");
  // every daily has an NPC, a task and, where it says where, a place the Navigation command can read
  assert.equal(run("DAILIES.filter(q=>!q.npc[0]||!q.task||(q.where||[]).some(([,at])=>at.split(' ').length!==3)).length"), 0);
  // White Festa (3 December update): the four event dailies by their quests' titles, in Al De Baran, with the event monsters named
  // from the client's spawn list (not in data/mobs.js)
  assert.equal(run("DAILIES.filter(q=>q.id>=17000&&q.id<18000).map(q=>q.title+' / '+q.npc.join(' ')).join('; ')"),
    "Make a Snowflake Bouquet / Marin aldebaran 172 162; Keeping Warm This Winter / Cotty aldebaran 124 238; "
    + "Festa Card Exchange / Twinkle aldebaran 217 212; A Little Attention / Sparkle aldebaran 159 127");
  assert.match(run("dailyMob(20073)+' '+dailyMob(20074)"), /Snow Sprite.*Your Gift Box/);
  assert.deepEqual(JSON.parse(run("JSON.stringify(DAILIES.find(q=>q.id===17390).mobs)")), [1243, 1242, 1063, 1254, 1076]);  // plurals
  // the levels players report, where the NPC's dialogue has none (REPORTED_LEVELS in tools/export_dailies.py)
  assert.equal(run("[21419,21421,22360,22362,22364].map(i=>DAILIES.find(q=>q.id===i).lv).join()"), "60,55,70,60,65");
  // the EXP players report: the same for every daily of a level, and "–" with none
  assert.equal(run("[21102,21216,22364,22360,21114].map(i=>DAILIES.find(q=>q.id===i).exp).join()"), "442960,1102223,2742682,13080608,14132458");
  assert.equal(run("Object.values(DAILIES.filter(q=>q.exp).reduce((o,q)=>((o[q.lv]??=new Set()).add(q.exp),o),{})).every(s=>s.size===1)"), true);
  assert.equal(run("DAILIES.find(q=>q.id===21287).exp"), undefined);
});

t("monster skills: each skill with the monsters that use it, its kind, and the filters", () => {
  // every skill a monster uses is listed once, with each monster's rows for it
  assert.equal(run("mskList().length"), run("new Set(Object.values(MOBSKILL).flat().map(r=>r[0])).size"));
  assert.equal(run("mskList().reduce((s,x)=>s+x.mobs.reduce((t,m)=>t+m.rows.length,0),0)"), run("Object.values(MOBSKILL).flat().length"));
  // Baphomet's Earthquake: its rows, from Baphomet's own list
  assert.ok(run("mskList().find(s=>s.sid===750).mobs.some(x=>x.id===1039&&x.name==='Baphomet'&&x.rows.every(r=>r[0]===750))"));
  // kinds: every kind the list gives is one the tab knows; Stun hit an ailment, Summon Slave a summon, Emotion other
  assert.equal(run("Object.values(MSK_KIND_OF).filter(k=>!MSK_KINDS[k]).length"), 0);
  assert.equal(run("[179,196,197,26,343,186].map(mskKind).join()"), "ail,sum,oth,mov,brk,mag");
  // the kind filter, and text: a skill's name keeps all its monsters, a monster's name keeps only that monster
  const shown = (sid, f) => JSON.parse(run(`JSON.stringify((m=>m&&m.map(x=>x.id))(mskShown(mskList().find(s=>s.sid===${sid}),${JSON.stringify(f)})))`));
  const all = shown(750, { q: "", kind: "", open: false });
  assert.ok(all.length > 1);
  assert.deepEqual(shown(750, { q: "earthq", kind: "", open: false }), all);
  assert.deepEqual(shown(750, { q: "baphomet", kind: "", open: false }), [1039]);
  assert.equal(shown(750, { q: "", kind: "ail", open: false }), null);
  assert.equal(shown(750, { q: "poring", kind: "", open: false }), null);           // no Poring uses it
  // a monster picked: only its skills, only it in each, open map or not; text then narrows its skills by name
  assert.deepEqual(shown(750, { q: "", mob: 1039, kind: "", open: true }), [1039]);
  assert.equal(shown(750, { q: "", mob: 1002, kind: "", open: false }), null);
  assert.equal(shown(750, { q: "heal", mob: 1039, kind: "", open: false }), null);
  const closed = run("mskMobs().find(x=>!mskOpen(x)).id");
  assert.ok(run(`mskList().some(s=>(mskShown(s,{q:'',mob:${closed},kind:'',open:true})||[]).length)`));
  assert.ok(run("mskMobs().length===Object.values(MOBSKILL).filter(l=>l.length).length"));
  // Hide monsters with no open map keeps only monsters that spawn on an open map
  assert.ok(run("mskList().every(s=>(mskShown(s,{q:'',kind:'',open:true})||[]).every(x=>openMaps(x.m).length>0))"));
  // a name two skills share shows the skill's id
  assert.ok(run("MSK_SHARED.has('Stone Curse')&&!MSK_SHARED.has('Earthquake')"));
  // a monster's details link each skill to the tab
  assert.match(run("popMob(MOB_BY_ID.get(1039)).body"), /data-mskill="750"/);
  // saved filters: anything odd goes back to the defaults (Hide monsters with no open map on)
  const fresh = load({ msk: { q: 5, mob: "1039", kind: "nope!", open: "x" } });
  assert.equal(fresh("JSON.stringify(state.msk)"), JSON.stringify({ q: "", mob: null, kind: "", open: true }));
  assert.equal(load({ msk: { mob: 1039 } })("state.msk.mob"), 1039);
});

t("refine calculator: the official rates, the chain's tries and pieces destroyed, HD ore and the cheapest plan", () => {
  // plain Carnium and Bradium are future content: with it hidden (the default) the tries above +10 only have HD Carnium / HD Bradium, and a
  // plan's Carnium becomes HD (Blessings kept); the rest of this test has Future content on
  assert.equal(run("rcOpts('armor',11).join()+' '+rcOpts('weapon_lv3',15).join()"), "h,hb h");
  assert.equal(run(`Object.values(rcPlan({...state.refcalc,type:"armor",from:10,to:15,plan:"nb",steps:{}})).slice(10,15).join()`), "hb,hb,hb,hb,h");
  assert.equal(run(`rcEntries({...state.refcalc,type:"armor",from:10,to:12,plan:"n",steps:{}}).map(e=>e[1]).includes("Carnium")`), false);
  // from +10, HD Carnium can drop it to +9: the +10 ores get price boxes; from +11 with Carnium hidden nothing goes below +10
  assert.equal(run(`rcEntries({...state.refcalc,type:"armor",from:10,to:12,plan:"h",steps:{}}).map(e=>e[1]).join()`), "Elunium,Enriched Elunium,HD Elunium,HD Carnium");
  assert.equal(run(`rcEntries({...state.refcalc,type:"armor",from:11,to:12,plan:"h",steps:{}}).map(e=>e[1]).join()`), "HD Carnium");
  run("SHOW_FUTURE=true");
  // the tables: 20 normal rates per gear, 10 Enriched (it can't go above +10), Enriched never below normal
  assert.ok(run("Object.values(REFINE_RATES).every(r=>r.n.length===20&&r.e.length===10&&r.e.every((v,i)=>v>=r.n[i]))"));
  const calc = o => JSON.parse(run(`JSON.stringify((r=>({tries:r.tries,broke:r.broke,chance:r.chance,fees:r.fees,ore:r.oreZ,pieces:r.pieceZ,unpriced:r.unpriced,plan:Object.values(r.plan).join("")}))(rcCalc({...state.refcalc,px:{},base:null,slot:"",${JSON.stringify(o).slice(1, -1)}})))`));
  // armor +0 → +10 with Elunium: 22,731 tries and 4,960 pieces destroyed (as roz.prontera.info's calculator has it)
  const a = calc({ type: "armor", from: 0, to: 10, plan: "n" });
  assert.equal(Math.round(a.tries), 22731);
  assert.equal(Math.round(a.broke), 4960);
  near(a.fees / (a.tries * 10000), 1);
  assert.deepEqual(a.unpriced, ["Elunium"]);                                     // no price known: none typed, no Market price
  // from +9: the try to +10 comes 1 / its rate times, the piece makes it at that rate, and the rest is new pieces climbing from +0
  const one = calc({ type: "armor", from: 9, to: 10, plan: "n" });
  near(run(`rcCalc({...state.refcalc,type:"armor",from:9,to:10,plan:"n",px:{},base:null,slot:""}).steps[9].tries`), 1 / 0.09);
  near(one.chance, 0.09);
  // HD ore: only from +7 (the tries to +8, +9, +10), on armor and Lv 3–4 weapons; a failure goes down 1, so nothing breaks above +7
  assert.equal(run("rcOpts('armor',7).join()+' '+rcOres('armor',8).join()+' '+rcOres('weapon_lv1',9).join()"), "n,e n,e,h n,e");
  // HD ore has Enriched ore's rate to +10 (the Refine window: 20% for HD Elunium on +9 armor), and the normal one above
  assert.equal(run("[rcRate('armor','h',10),rcRate('armor','n',10),rcRate('armor','hb',9),rcRate('armor','h',11)].join()"), "0.2,0.09,0.4,0.08");
  const hd = calc({ type: "weapon_lv4", from: 9, to: 10, plan: "nh" });
  assert.equal(hd.plan.slice(7, 10), "hhh");
  assert.ok(hd.broke > 0 && hd.broke < calc({ type: "weapon_lv4", from: 9, to: 10, plan: "n" }).broke);   // only below +7, after falling back
  // Phracon and Emveretarcon have an NPC price; a price typed wins over it
  assert.equal(calc({ type: "weapon_lv1", from: 0, to: 1, plan: "n" }).ore, 200 / 0.9);
  assert.equal(JSON.parse(run(`JSON.stringify(rcCalc({...state.refcalc,type:"weapon_lv1",from:0,to:1,plan:"n",px:{Phracon:100},base:null,slot:""}).oreZ)`)), 100 / 0.9);
  // HD ores are items of their own (the client's 10-ore boxes hold them), so an empty box takes your Market price for them
  assert.equal(run(`(()=>{const k=[1001206,1001209,1001210],old=k.map(i=>state.prices[i]);k.forEach((i,n)=>state.prices[i]=1000*(n+1));
    const r=[rcPrice('armor','h',8,{...state.refcalc,px:{}}),rcPrice('armor','h',12,{...state.refcalc,px:{}}),rcPrice('weapon_lv1','h',12,{...state.refcalc,px:{}})].join();
    k.forEach((i,n)=>{if(old[n]==null)delete state.prices[i];else state.prices[i]=old[n]});return r})()`), "1000,2000,3000");
  // KP: an ore with a KP price and no zeny price is bought with KP; its KP isn't in the zeny; Cheapest weighs it only with a zeny per KP.
  // The normal ores are never bought with KP. A Blacksmith Blessing is Yakt's exchange (30 Blacksmith Blessing Powder, 10 Zelstar): its KP
  // price is the 10 Zelstar's (175 KP each), and with Market prices for both items its zeny price is theirs
  const kpc = o => JSON.parse(run(`JSON.stringify((r=>({oreZ:r.oreZ,oreKp:r.oreKp,unpriced:r.unpriced,plan:Object.values(r.plan).slice(6,10).join("")}))(rcCalc({...state.refcalc,slot:"",base:null,bless:false,type:"armor",from:7,to:10,${JSON.stringify(o).slice(1, -1)}})))`));
  const hdKp = kpc({ plan: "nh", px: { Elunium: 5000 }, kp: {}, kpx: {} });
  assert.ok(hdKp.oreKp > 0 && hdKp.unpriced.length === 0);
  assert.equal(kpc({ plan: "nh", px: { Elunium: 5000 }, kp: { "HD Elunium": false }, kpx: {} }).oreKp, 0);   // switched to zeny: unpriced
  // Cheapest spends the fewest KP first: KP ores only where they save KP, never for zeny (normal Elunium costs no KP)
  assert.equal(kpc({ plan: "best", px: { Elunium: 5000 }, kp: {}, kpx: {} }).plan.slice(1), "nnn");
  assert.equal(run(`rcPaysKp(REFINE_ORE.armor.n,{...state.refcalc,px:{},kp:{Elunium:true},kpx:{}})`), false);
  assert.equal(run(`rcKpDef(REFINE_BLESS)+" "+rcPaysKp(REFINE_BLESS,{...state.refcalc,px:{},kp:{},kpx:{}})`), "1750 true");
  assert.equal(run(`(()=>{const k=[1002357,25399,6635],old=k.map(i=>state.prices[i]);delete state.prices[6635];state.prices[1002357]=100000;state.prices[25399]=200000;
    const rc={...state.refcalc,px:{},kp:{},kpx:{}},r=[rcPaysKp(REFINE_BLESS,rc),rcPx(REFINE_BLESS,rc)].join();
    k.forEach((i,n)=>{if(old[n]==null)delete state.prices[i];else state.prices[i]=old[n]});return r})()`), "false,5000000");
  // Cheapest with lowest risk: no item destroyed where a safe pick exists (Lv 3 weapon +9 → +15 never risks it; Cheapest does), and an old
  // saved Cheapest becomes it
  const safeRun = plan => JSON.parse(run(`JSON.stringify((r=>({b:r.broke,p:Object.values(r.plan).slice(7,15).join()}))(rcCalc({...state.refcalc,slot:"",type:"weapon_lv3",from:9,to:15,plan:"${plan}",steps:{},px:{Oridecon:20000,Bradium:100000},kp:{},kpx:{},base:20000000})))`));
  assert.equal(safeRun("safe").b, 0);
  assert.ok(safeRun("best").b > 0);
  assert.equal(safeRun("safe").p, "eb,h,h,nb,nb,nb,nb,h");
  assert.equal(load({ refcalc: { plan: "best" } })("state.refcalc.plan"), "safe");
  // armor +9 → +12 with HD ore: a failure drops it below +9, where a break means an item bought at +9 (not the climb back from below
  // again). Each item either gets there or is destroyed, so the pieces destroyed are (1 − chance) / chance; HD Carnium 1/8% + 12.5/8%
  const hd9 = JSON.parse(run("JSON.stringify((c=>({tries:c.tries,broke:c.broke,chance:c.chance,carn:c.ore.find(o=>o.name==='HD Carnium').n}))(rcCalc({...state.refcalc,type:'armor',from:9,to:12,plan:'h',px:{},kp:{},kpx:{},base:0})))"));
  assert.ok(Math.abs(hd9.broke / ((1 - hd9.chance) / hd9.chance) - 1) < 1e-9);
  near(hd9.carn, 168.75);
  // with Carnium shown, a −3 from +12 lands on +9, so the +10 ores stay in the price boxes up to From +12
  assert.equal(run(`rcEntries({...state.refcalc,type:"armor",from:12,to:13,plan:"n",steps:{}}).map(e=>e[1]).includes("Elunium")`), true);
  assert.equal(run(`rcEntries({...state.refcalc,type:"armor",from:13,to:14,plan:"n",steps:{}}).map(e=>e[1]).includes("Elunium")`), false);
  // Cheapest above From weighs the exact way back from below it: from +9 to +10 on armor with prices, the same plan as its own total says
  {
    const tot = p => Number(run(`rcCalc({...state.refcalc,type:'armor',from:9,to:12,plan:'custom',steps:${JSON.stringify(p)},px:{Elunium:20000,'Enriched Elunium':200000,'HD Elunium':300000,'HD Carnium':400000},kp:{'Enriched Elunium':false,'HD Elunium':false,'HD Carnium':false},kpx:{},base:5000000}).total`));
    const best = JSON.parse(run(`JSON.stringify(rcPlan({...state.refcalc,type:'armor',from:9,to:12,plan:'best',px:{Elunium:20000,'Enriched Elunium':200000,'HD Elunium':300000,'HD Carnium':400000},kp:{'Enriched Elunium':false,'HD Elunium':false,'HD Carnium':false},kpx:{},base:5000000}))`));
    for (const o of ["n", "e", "h"]) { const p = { ...best, 10: o }; assert.ok(tot(best) <= tot(p) * (1 + 1e-9), o) }
  }
  // Avg. items broken, of the items you have: of 2 items with a 50% chance each, the first breaks half the time, the second a quarter
  near(Number(run("rcHaveBroke(0.5,2)")), 0.75);
  assert.equal(run("rcHaveBroke(1.000000000000003,5)"), 0);                          // nothing breaks: 0, not -0
  assert.equal(run("rcCalc({...state.refcalc,type:'armor',from:9,to:12,plan:'hb',px:{},kp:{},kpx:{},base:0}).chance"), 1);
  assert.ok(Math.abs(hd9.tries - 2807.653846153846) < 1e-6);
  for (const [type, from, to, plan] of [["weapon_lv4", 8, 12, "h"], ["armor", 5, 10, "nb"], ["weapon_lv3", 9, 15, "safe"], ["weapon_lv1", 3, 9, "e"]]) {
    const q = JSON.parse(run(`JSON.stringify((c=>({broke:c.broke,chance:c.chance}))(rcCalc({...state.refcalc,type:'${type}',from:${from},to:${to},plan:'${plan}',px:{},kp:{},kpx:{},base:0})))`));
    assert.ok(Math.abs(q.broke - (1 - q.chance) / q.chance) < 1e-6 * Math.max(1, q.broke), `${type} ${from}→${to} ${plan}: ${q.broke} ${q.chance}`);
  }
  // HD ore: HD from +7, normal ore below; a saved "Normal, then HD ore" loads as it
  assert.equal(load({ refcalc: { plan: "nh" } })("state.refcalc.plan"), "h");
  assert.equal(run("JSON.stringify(rcPlan({...state.refcalc,type:'armor',to:9,plan:'h'}))"), run("JSON.stringify(rcPlan({...state.refcalc,type:'armor',to:9,plan:'nh'}))"));
  assert.equal(run("Object.values(rcPlan({...state.refcalc,type:'armor',to:9,plan:'h'})).slice(0,9).join('')"), "nnnnnnnhh");
  assert.equal(run("Object.values(rcPlan({...state.refcalc,type:'armor',to:12,plan:'hb'})).slice(0,12).join()"), "n,n,n,n,n,n,n,hb,hb,hb,hb,hb");
  assert.equal(load({ refcalc: { plan: "hb" } })("state.refcalc.plan"), "hb");
  // Blessings bought with KP: the tile shows the exchange's Powder and Zelstar for the whole Blessings (3 → 90 and 30)
  assert.equal(run("rcBlessMats({id:REFINE_BLESS[0],px:null,kp:1750,n:2.4},2.4).replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').trim()"), "90 × Blacksmith Blessing Powder 30 × Zelstar");
  assert.equal(run("rcBlessMats({id:REFINE_BLESS[0],px:5000000,kp:null,n:2.4},2.4)"), "");
  // a try with no safe pick (armor +4 → +5 to +6 → +7: Enriched below 100%, no Blessings or HD yet) takes the lowest risk, Enriched ore,
  // so it can still break
  assert.equal(run(`Object.values(rcPlan({...state.refcalc,type:"armor",from:0,to:7,plan:"safe",steps:{},px:{Elunium:1},kp:{},kpx:{},base:0})).slice(0,7).join("")`), "eeeeeee");
  assert.ok(JSON.parse(run(`JSON.stringify(rcCalc({...state.refcalc,slot:"",type:"armor",from:0,to:7,plan:"safe",steps:{},px:{Elunium:20000},kp:{},kpx:{},base:0}).broke)`)) > 0);
  // Cheapest: never dearer than a fixed plan at the same prices, and a piece's price counts for each one destroyed
  const px = '{"Oridecon":5000,"Enriched Oridecon":50000,"HD Oridecon":100000}';
  const total = plan => run(`rcCalc({...state.refcalc,type:"weapon_lv3",from:0,to:10,plan:"${plan}",px:${px},base:1000000,slot:""}).total`);
  for (const plan of ["n", "e", "nh", "eh"]) assert.ok(total("best") <= total(plan) + 1e-6, plan);
  near(run(`(r=>r.pieceZ-r.broke*1000000)(rcCalc({...state.refcalc,type:"weapon_lv3",from:0,to:10,plan:"n",px:${px},base:1000000,slot:""}))`), 0);
  // above +10: Carnium / Bradium and their HD ores, no Enriched; a Carnium failure takes 3 off or breaks, so a range from always 3 off
  // (nothing breaks from +10) to always broken; HD Carnium takes 1 off; no fee known, so the fees are left out
  assert.equal(run("rcOpts('armor',11).join()+' '+rcOre('armor','n',11)[1]+' '+rcOre('weapon_lv1','h',20)[1]+' '+rcOpts('armor',15).join()"), "n,h,nb,hb Carnium HD Bradium n,h");
  const hiCalc = (o, brk) => JSON.parse(run(`JSON.stringify((r=>({tries:r.tries,broke:r.broke,chance:r.chance,fees:r.fees,nofee:r.nofee,ranged:r.ranged,unpriced:r.unpriced}))(rcCalc({...state.refcalc,px:{},base:null,slot:"",bless:false,${JSON.stringify(o).slice(1, -1)}},undefined,${brk})))`));
  const up3 = hiCalc({ type: "armor", from: 10, to: 11, plan: "n" }, 0), broken = hiCalc({ type: "armor", from: 10, to: 11, plan: "n" }, 1);
  // always 3 off: back to +7, then Elunium to +8, +9, +10, where a break means an item bought at +10: per failure 1 + 0.2 + 0.04 tries
  // and 1 − 0.2 × 0.2 × 0.09 broken, so 12.5 + 11.5 × 1.24 tries and 11.5 × 0.9964 broken. Always broken: an item bought at +10 each time,
  // so just the Carnium tries, and no fee known for them
  assert.ok(Math.abs(up3.tries - 26.76) < 1e-9 && Math.abs(up3.broke - 11.4586) < 1e-9 && up3.chance > broken.chance && up3.ranged && up3.nofee);
  near(broken.chance, 0.08);
  near(broken.tries, 1 / 0.08);
  assert.equal(broken.fees, 0);
  assert.equal(run("JSON.stringify(rcMove('weapon_lv1','h',11,1))"), JSON.stringify({ p: 0.18, stay: 0, down: 0.8200000000000001, to: 9, brk: 0 }));   // HD Bradium: +10 → +9
  const hdHi = hiCalc({ type: "weapon_lv1", from: 10, to: 11, plan: "nh" }, 1);
  assert.ok(!hdHi.ranged && hdHi.chance > 0.18 && hdHi.chance < 1);              // back at +9 it's Phracon again, which can break it
  // +0 → +20: the last try comes exactly 1 / 5% times, however huge the rest (quadrillions of tries)
  for (const b of [0, 1]) near(+run(`rcCalc({...state.refcalc,type:"armor",from:0,to:20,plan:"n",px:{},base:null,slot:"",bless:false},undefined,${b}).steps[19].tries`) / 20, 1);
  // Blacksmith Blessings (tries to +8 … +14): a failure keeps the refine, so +13 → +14 takes 1 / 8% tries and 22 Blessings each
  const bl = JSON.parse(run(`JSON.stringify((r=>({tries:r.tries,broke:r.broke,ore:r.ore}))(rcCalc({...state.refcalc,type:"armor",from:13,to:14,plan:"nb",px:{},base:null,slot:""})))`));
  near(bl.tries, 1 / 0.08);
  assert.equal(bl.broke, 0);
  near(bl.ore.find(o => o.name === "Blacksmith Blessing").n / (22 / 0.08), 1);
  assert.equal(run(`rcPlan({...state.refcalc,type:"armor",from:5,to:20,plan:"nb"})[15]`), "n");   // none past +14
  // Cheapest above +10 too: never dearer than a fixed plan at the same prices (a Carnium failure counted as a break)
  const hpx = '{"Elunium":5000,"Enriched Elunium":40000,"HD Elunium":90000,"Carnium":50000,"HD Carnium":200000,"Blacksmith Blessing":30000}';
  const htot = plan => run(`rcCalc({...state.refcalc,type:"armor",from:9,to:13,plan:"${plan}",px:${hpx},base:3000000,slot:"",bless:false}).total`);
  for (const plan of ["n", "e", "nh", "eh"]) assert.ok(htot("best") <= htot(plan) + 1e-6 * htot(plan), plan);
  // saved settings: anything odd goes back to the defaults, and the target stays above the current refine
  const fresh = load({ refcalc: { type: "weapon_lv9", from: 19, to: 3, plan: "x", steps: { 8: "h", 11: "h", 21: "n", 9: "q", 12: "nb" }, px: { Oridecon: -1, Elunium: 7000.4 }, base: "5", bless: "yes" } });
  assert.equal(load({ refcalc: { plan: "e", bless: true } })("state.refcalc.plan"), "eb");   // the old Blessing switch becomes the plan's + Blessings
  assert.equal(fresh("JSON.stringify(state.refcalc)"), JSON.stringify({ slot: "", type: "armor", from: 19, to: 20, plan: "n", steps: { 8: "h", 11: "h", 12: "nb" }, px: { Elunium: 7000 }, base: null, kp: {}, kpx: {}, have: 1 }));
  run("SHOW_FUTURE=false");
});

t("a monster's world map opens on the world with the most of its spawns", () => {
  const most = rows => run(`worldMost(${JSON.stringify(rows)})`), nordfeld = +run(`WORLDMAPS.findIndex(w=>w.name==="Nordfeld")`);
  assert.equal(most([["nrd_fild01", 50], ["prt_d02", 20], ["pay_f08", 8]]), nordfeld);   // Nordfeld has more spawns, though Midgard has more maps
  assert.equal(most([["nrd_fild01", 50], ["prt_d02", 60]]), 0);
  assert.equal(most([["nrd_fild01", null], ["prt_d02", 1]]), 0);                   // no count from the client adds none
  assert.equal(most([["nrd_fild01", null], ["prt_d02", null], ["pay_f08", null]]), 0);   // with no counts at all, the most maps
  assert.equal(most([["not_a_map", 9]]), -1);
  assert.equal(most([]), -1);
});

// Show the working (js/working.js): every number's working comes from the maths itself and ends on the number the page shows
t("Show the working: each breakdown ends on the number shown, for several jobs and attacks", () => {
  // what the page shows for each number, worked out as render.js does (mobRow picks the element), and its working
  const shown = `(m=>{const w=walkSec(),r=mobRow(m,w);return {dmg:withEl(r.el2,()=>dmgPerHit(m)),hit:r.hitc,uses:r.uses,time:r.tot,exp:r.epm,zeny:r.zph,hp:r.hpm,aspd:aspdEff(),sp:[spNeedPerSec(),regenPerSec()]}})`;
  const check = (label, keys = ["dmg", "hit", "uses", "time", "exp", "zeny", "hp", "aspd", "sp"]) => {
    const want = run(`${shown}(${MOB})`);
    for (const k of keys) {
      const o = run(`(()=>{const o=working(${JSON.stringify(k)},${MOB});return {v:o.v,shown:o.shown,steps:o.steps.map(s=>[s.l,s.v])}})()`);
      const tag = `${label}: ${k}`;
      assert.ok(o.steps.length >= 2, `${tag} has steps`);
      if (k === "sp") { near(o.v[0], want.sp[0], tag); near(o.v[1], want.sp[1], tag); continue }
      assert.equal(o.v, want[k], tag);
      // the last step is the number itself, said as a result
      const [l, v] = o.steps[o.steps.length - 1];
      assert.match(l, /^=/, `${tag} ends on a result`);
      if (isFinite(want[k])) near(k === "hit" ? v : v, want[k], `${tag} last step`);
      // no result line comes twice (a nested call writing its steps again)
      const eqs = o.steps.filter(([s]) => /^= /.test(s)).map(([s]) => s);
      assert.equal(new Set(eqs).size, eqs.length, `${tag}: ${eqs.join(" | ")}`);
    }
  };
  const preset = (job, name) => `C().a={...JOBS[${JSON.stringify(job)}].p.find(p=>p.name.startsWith(${JSON.stringify(name)}))};C().preset=JOBS[${JSON.stringify(job)}].p.findIndex(p=>p.name.startsWith(${JSON.stringify(name)}))`;
  const base = { baseLv: 90, jobLv: 50, atkTxt: "300+250", matkTxt: "400+150", hitTxt: "320", fleeTxt: "200", defTxt: "60+40", crit: 20, maxHp: 8000, maxSp: 800, aspd: 175, cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {} };
  // Knight: Bowling Bash (STR adds to the %), then a basic attack with crits, a race card and ignore DEF
  setup("Knight", { ...base, weapon: "Two-handed spear", wElem: "Neutral", st: { str: "80", agi: "60", vit: "40", dex: "50", luk: "30" }, intTxt: "10" });
  run(preset("Knight", "Bowling Bash")); check("Knight Bowling Bash");
  run(preset("Knight", "Basic attack") + `;C().bx=null;C().ignDef=30;C().dmgBonus=15`); check("Knight basic attack");
  // Assassin: dual wield basic attacks (left hand on each use)
  setup("Assassin", { ...base, weapon: "One-handed sword", wAtk: 150, wElem: "Wind", lw: "Dagger", lwAtk: 60, lwElem: "Neutral", st: { str: "70", agi: "90", vit: "20", dex: "40", luk: "20" }, intTxt: "1" });
  run(preset("Assassin", "Basic attack")); check("Assassin dual wield");
  // Wizard: Storm Gust (magic, + INT %) and a bolt
  setup("Wizard", { ...base, weapon: "One-handed staff", st: { str: "1", agi: "1", vit: "30", dex: "70", luk: "1" }, intTxt: "90" });
  run(preset("Wizard", "Storm Gust")); check("Wizard Storm Gust");
  run(preset("Wizard", "Fire Bolt")); check("Wizard Fire Bolt");
  // Hunter: the falcon (always hits, no DEF) and Double Strafe
  setup("Hunter", { ...base, weapon: "Bow", wElem: "Neutral", st: { str: "10", agi: "80", vit: "10", dex: "90", luk: "30" }, intTxt: "10" });
  run(preset("Hunter", "Blitz Beat")); check("Hunter Blitz Beat");
  run(preset("Hunter", "Double Strafe")); check("Hunter Double Strafe");
  // Sage: Spell Fist (bolts and the physical hit)
  setup("Sage", { ...base, weapon: "Book", wElem: "Neutral", st: { str: "10", agi: "40", vit: "20", dex: "50", luk: "10" }, intTxt: "80" });
  run(preset("Sage", "Spell Fist")); check("Sage Spell Fist");
  // Crusader: Martyr's Reckoning (HP-based hits, HP spent)
  setup("Crusader", { ...base, weapon: "One-handed sword", wElem: "Neutral", st: { str: "50", agi: "30", vit: "80", dex: "30", luk: "10" }, intTxt: "10" });
  run(preset("Crusader", "Basic attack + Martyr")); check("Crusader Martyr's Reckoning");
  // a character in Build from gear: ASPD's working from the build simulator's own parts
  setup("Knight", { mode: "build", baseLv: 50, jobLv: 40, build: { base: { str: 50, agi: 40, vit: 1, int: 1, dex: 30, luk: 1 }, gear: { weapon: { id: 1457 } } }, cons: [], consStat: {}, pbuffs: {}, buffs: {}, skills: {} });
  run(preset("Knight", "Pierce")); check("Knight in Build from gear");
  const asp = run(`working("aspd").steps.map(s=>s.l)`);
  assert.ok(asp.some(l => /^Base ASPD/.test(l)) && asp.some(l => /AGI and DEX/.test(l)), asp.join(" | "));
  // a map's mix: its time a kill, EXP a minute and net zeny an hour
  setup("Knight", { ...base, weapon: "Two-handed spear", wElem: "Neutral", st: { str: "80", agi: "60", vit: "40", dex: "50", luk: "30" }, intTxt: "10" });
  run(preset("Knight", "Basic attack"));
  const mp = run(`Object.keys(MAPMOBS).find(k=>mapStats(k,walkSec()))`);
  const ms = run(`(r=>({mtime:r.secT,mexp:r.epm,mzeny:r.net}))(mapStats(${JSON.stringify(mp)},walkSec()))`);
  for (const k of ["mtime", "mexp", "mzeny"]) {
    const o = run(`(o=>({v:o.v,last:o.steps[o.steps.length-1]}))(working(${JSON.stringify(k)},${JSON.stringify(mp)}))`);
    near(o.v, ms[k], k); near(o.last.v, ms[k], `${k} last step`);
  }
  // the working leaves the page as it was: nothing is still being written down
  assert.equal(run(`WK`), null);
});

t("Heal & potions tab: Heal at every level, the Vitata Card's, and every HP / SP item, from the farming numbers' own functions", () => {
  setup("Priest", { baseLv: 60, intTxt: "50", matkTxt: "200+50", st: {}, cons: [], potOn: false, cards: { vitata: false } });
  run(`C().skills={heal:10};C().consItems={"Ale's Blessing":true};C().bx={...(C().bx||{}),healRecv:2,healPow:3}`);
  // (Base Lv + INT) / 5 × 3 × Lv + MATK, × Heal received (Ale's +20%, gear +2%) × Heal power (+3%); SP 10 + 3 × Lv from the skill data
  const h10 = run("healAt(10)");
  assert.equal(h10.base, Math.floor((60 + 50) / 5) * 3 * 10 + 250); near(h10.hp, h10.base * 1.22 * 1.03); assert.equal(h10.sp, 40); near(h10.per, h10.hp / 40);
  const opt = run("healOpt()"); near(opt.hp, h10.hp); near(opt.sp, h10.sp);   // the learned level is what farming uses
  for (let lv = 1; lv <= 10; lv++) assert.equal(run(`healAt(${lv}).spBase`), 10 + 3 * lv);
  // the try boxes: another INT / Base Lv / MATK changes the row, never the character or what farming uses
  const tryInt = run("healAt(10,{int:99})");
  assert.equal(tryInt.base, Math.floor((60 + 99) / 5) * 3 * 10 + 250);
  assert.equal(run("healAt(1,{baseLv:99,int:1,matk:0})").base, Math.floor(100 / 5) * 3);
  assert.equal(run("C().intTxt"), "50"); near(run("healOpt().hp"), h10.hp);
  // SP cost cuts and a Job Essence's Heal line count, as in healOpt
  run(`C().bx={...C().bx,spCost:-10,spPctOf:{Heal:-5}}`);
  near(run("healAt(10).sp"), 40 * 0.85); near(run("healOpt().sp"), 40 * 0.85);
  run(`C().bx={...C().bx,spCost:0,spPctOf:{}}`);
  // Vitata Card, any job: the Heal HP box through healHpEff, its SP + 25% even while the card is off; on, it's healOpt's when Heal isn't learned
  setup("Knight", { baseLv: 60, st: {}, cons: [], cards: { vitata: false, healHp: 300, healSp: 13, spBonus: 25 } });
  let v = run("vitataHeal()");
  assert.equal(v.on, false); near(v.hp, run("healHpEff()")); near(v.hp, 300); near(v.sp, 13 * 1.25);
  assert.equal(run("healOpt()"), null);
  run("CRD().vitata=true"); v = run("vitataHeal()");
  assert.equal(v.on, true); near(v.sp, 13 * 1.25);                    // the card's +25% now comes from spCostMul, not added twice
  const vo = run("healOpt()"); assert.equal(vo.name, "Vitata's Heal Lv1"); near(vo.hp, v.hp); near(vo.sp, v.sp);
  near(run("healAt(1).spBase"), 13);                                    // a Knight's Heal Lv 1 row takes the SP from a tree that has Heal
  // potions: every item recItem knows, the same numbers, best zeny per HP / SP first, unpriced last
  setup("Merchant", { st: { vit: "40", int: "10" }, cons: [], potOn: false });
  run(`state.recovery={discount:true};C().consItems={"Ale's Blessing":true};C().bx={...(C().bx||{}),itemHp:2,itemSp:3}`);
  for (const k of ["hp", "sp"]) {
    const rows = run(`potCalc("${k}")`), all = run(`recItems("${k}")`);
    assert.equal(rows.length, all.length);
    for (const x of rows) { const r = run(`recItem("${x.id}","${k}")`); near(x.avg, r.avg, x.name); assert.equal(x.price, r.price); assert.equal(x.per, r.per); assert.equal(x.perW, r.perW) }
    const per = Array.from(rows, x => x.per ?? Infinity); assert.deepEqual(per, [...per].sort((a, b) => a - b));
  }
  near(run(`potCalc("hp").find(x=>x.id==="501").avg`), 45 * 1.22); near(run(`potCalc("sp").find(x=>x.id==="548").avg`), 32 * 1.23);
  const byW = Array.from(run(`potCalc("hp",{sort:"perW"})`), x => x.perW ?? -1); assert.deepEqual(byW, [...byW].sort((a, b) => b - a));
  // Potion Research (Alchemist): +5% a level on the HP potions only, in recItem, so farming counts it too
  setup("Alchemist", { st: {}, cons: [], potOn: false });
  run(`state.recovery={discount:true};C().skills={"potion-research":5}`);
  near(run(`recItem("501").avg`), 45 * 1.25); near(run(`recItem("547").avg`), 325 * 1.25);
  near(run(`recItem("509").avg`), (75 + 115) / 2); near(run(`recItem("548").avg`), 32);   // a herb, and an SP item: not potions
  near(run(`potCalc("hp").find(x=>x.id==="501").avg`), 45 * 1.25);
  // the classic VIT / INT bonus: only when asked, added to the other bonuses; Yggdrasil (a share of Max HP / SP) takes none
  run(`C().st={vit:"40",int:"10"};C().maxHp=5000`);
  near(run(`potCalc("hp",{stat:true}).find(x=>x.id==="501").avg`), 45 * (1.25 + 0.8));
  near(run(`potCalc("hp",{stat:true,vit:10}).find(x=>x.id==="504").avg`), 325 * (1.25 + 0.2));
  near(run(`potCalc("sp",{stat:true}).find(x=>x.id==="548").avg`), 32 * 1.2);
  assert.equal(run(`potCalc("hp",{stat:true}).find(x=>x.id==="607").avg`), run(`recItem("607","hp").avg`));
  near(run(`recItem("501").avg`), 45 * 1.25);                          // the farming numbers leave VIT out
});

t("MVP tracker: the client's rooms, a timer's states, and the share code read back", () => {
  assert.equal(run(`MVP_LIST.length`), 26);                                // 13 rooms, each with a PvP copy
  assert.equal(run(`MVP_BY_KEY.get("b_moc_f17_z").id`), 1159);             // Phreeoni's PvP room
  const now = Math.floor(Date.now() / 1000) * 1000, m = 6e4;              // paste refuses kills still to come
  run(`mvpSave(o=>{o.server="skadi";o.cfg.mode="local";o.cfg.win={n:[175,185],z:[115,125]};o.servers.skadi.t={b_prt_d04:{kt:${now - 100 * m}},b_moc_f17_z:{kt:${now - 120 * m},x:210,y:230},
    b_gef_f03:{kt:${now - 190 * m}},b_maz_d03:{kt:${now - 500 * m}},b_pay_d04:{kt:${now - 200 * m}}};o.servers.skadi.h={}})`);
  const st = k => run(`mvpStat(MVP_BY_KEY.get("${k}"),${now})`);
  assert.equal(st("b_prt_d04").s, "wait"); assert.equal(st("b_prt_d04").A, now + 75 * m);   // the normal window: 175-185 minutes
  assert.equal(st("b_moc_f17_z").s, "open"); assert.equal(st("b_moc_f17_z").B, now + 5 * m); // PvP: 115-125
  assert.equal(st("b_gef_f03").s, "up"); assert.equal(st("b_maz_d03").s, "stale"); assert.equal(st("b_pay_d04").s, "up");
  assert.equal(st("b_an_d02").s, "none");
  // the code holds every timer; pasted into an empty tracker it gives them back, and pasted again it changes nothing
  const code = run(`mvpCode()`);
  run(`mvpSave(o=>{o.servers.skadi.t={}})`);
  { const r = run(`mvpPaste("from Discord: "+${JSON.stringify(code)})`); assert.deepEqual([r.n, r.old, r.other, r.chat], [5, 0, null, 0]); }
  assert.deepEqual(JSON.parse(JSON.stringify(run(`mvpSrv().t.b_moc_f17_z`))), { kt: Math.round((now - 120 * m) / 1000) * 1000, x: 210, y: 230 });
  assert.equal(run(`mvpSrv().t.b_pay_d04.kt`), now - 200 * m);
  assert.equal(run(`mvpEntry({up:${now}})`), null);                          // no timer without a kill time
  assert.equal(run(`mvpPaste(${JSON.stringify(code)}).old`), 5);
  assert.equal(run(`mvpPaste("no code here")`), null);
  // one MVP's Copy: its line and a code for it alone
  { const one = run(`mvpDiscordOne("b_moc_f17_z")`); assert.ok(one.startsWith("**Phreeoni** · PvP · killed <t:")); assert.equal(one.match(/MVP1 skadi (\S+)/)[1].split(":")[0], "b_moc_f17_z"); assert.equal(one.split(" ").filter(x => x.includes(":")).length >= 1, true); }
  assert.equal(run(`mvpDiscordOne("b_an_d02")`), null);
  // the list's order: soonest first, or the ones nobody logged first; a hidden row leaves the list (unless Show hidden), the alerts and the Discord copy
  const order = by => run(`MVP_LIST.filter(m=>["b_prt_d04","b_moc_f17_z","b_an_d02"].includes(m.key)).sort((a,b)=>mvpSort(a,b,${now},"${by}")).map(m=>m.key).join()`);
  assert.equal(order(""), "b_moc_f17_z,b_prt_d04,b_an_d02");
  assert.equal(order("none"), "b_an_d02,b_moc_f17_z,b_prt_d04");
  assert.equal(order("name"), "b_prt_d04,b_an_d02,b_moc_f17_z");          // Golden Thief Bug, Maya, Phreeoni
  assert.equal(order("kill"), "b_prt_d04,b_moc_f17_z,b_an_d02");          // the last kill, newest first, none logged last
  assert.equal(order("killOld"), "b_moc_f17_z,b_prt_d04,b_an_d02");
  { const lv = run(`MVP_LIST.slice().sort((a,b)=>mvpSort(a,b,${now},"level")).map(mvpLv).join()`).split(",").map(Number);   // lowest level first
    assert.ok(lv.every((x, i) => !i || x >= lv[i - 1]) && lv[0] < lv[lv.length - 1]); }
  run(`mvpSave(o=>{o.cfg.hide={b_maz_d03:true,b_maz_d03_z:true}})`);
  assert.equal(run(`MVP_SHOWN().some(m=>m.id===1039)`), false); assert.equal(run(`MVP_SHOWN().length`), 24);
  run(`mvpSave(o=>{o.cfg.showHidden=true})`); assert.equal(run(`MVP_SHOWN().length`), 26);
  assert.equal(run(`mvpDiscord().includes("Baphomet")`), false);
  assert.match(run(`mvpHideBtn(MVP_BY_KEY.get("b_maz_d03"))`), />Show</); assert.match(run(`mvpHideBtn(MVP_BY_KEY.get("b_prt_d04"))`), />Hide</);   // Full's rows
  run(`mvpSave(o=>{o.cfg.hide={};o.cfg.showHidden=false})`);
  // the timeline: on unless switched off, and kept off
  assert.equal(run(`mvpClean({}).cfg.timeline`), true); assert.equal(run(`mvpClean({cfg:{timeline:false}}).cfg.timeline`), false);
  // how long: 5m 21s, or 05:21 with the switch on (off at first), and how long it's been up
  const durs = () => JSON.parse(run(`JSON.stringify([mvpDur(321e3),mvpDur(1500e3),mvpDur(3921e3),mvpDur(-5),mvpHm(5765e3),mvpHm(321e3)])`));
  assert.equal(run(`mvpClean({}).cfg.clock`), false); assert.equal(run(`mvpClean({cfg:{clock:true}}).cfg.clock`), true);
  assert.deepEqual(durs(), ["5m 21s", "25m", "1h 05m", "0m 00s", "1:36", "0:05"]);
  run(`MVPT.cfg.clock=true`); assert.deepEqual(durs(), ["05:21", "25:00", "1:05:21", "00:00", "1:36:05", "05:21"]); run(`MVPT.cfg.clock=false`);
});
t("MVP tracker: Start, Kill and Broadcast time the fight, and the timer counts from the broadcast", () => {
  const T = Math.floor(Date.now() / 1000) * 1000 - 3600e3, m = 6e4, at = t => run(`Date.now=()=>${t}`);
  run(`var MVP_REAL_NOW=Date.now;confirm=()=>true`);
  run(`mvpSave(o=>{o.server="skadi";o.cfg.mode="local";o.cfg.win={n:[175,185],z:[115,125]};o.servers.skadi={t:{},h:{},f:{},my:{}}})`);
  run(`mvpSave(o=>{o.cfg.pin={}})`);
  at(T); run(`mvpStart("b_prt_d04")`);
  assert.equal(run(`mvpFighting("b_prt_d04")`), T);
  // Start pins it: on top of the list whatever the order picked, until unpinned
  assert.equal(run(`MVPT.cfg.pin.b_prt_d04`), true);
  for (const by of ["", "name", "kill"]) assert.equal(run(`mvpOrder(MVP_LIST.slice(),Date.now(),"${by}")[0].key`), "b_prt_d04");
  assert.match(run(`mvpPinBtn(MVP_BY_KEY.get("b_prt_d04"))`), /aria-pressed="true"/); assert.match(run(`mvpPinBtn(MVP_BY_KEY.get("b_an_d02"))`), /aria-pressed="false"/);
  assert.deepEqual(JSON.parse(JSON.stringify(run(`mvpClean({cfg:{pin:{b_prt_d04:true,nope:true,b_an_d02:1}}}).cfg.pin`))), { b_prt_d04: true });
  at(T + 4 * m); run(`mvpDie("b_prt_d04")`);                                 // it falls: the timer from now, the fight stopped
  assert.equal(run(`mvpFighting("b_prt_d04")`), null);
  assert.equal(run(`mvpSrv().t.b_prt_d04.kt`), T + 4 * m);
  assert.deepEqual(JSON.parse(JSON.stringify(run(`mvpPending("b_prt_d04")`))), { s: T, d: T + 4 * m });
  assert.match(run(`mvpMyLine("b_prt_d04",Date.now())`), /waiting for the broadcast/);
  at(T + 4 * m + 8000); run(`mvpMsg("b_prt_d04")`);                        // the broadcast: the timer moves to it, the fall leaves the history
  assert.equal(run(`mvpSrv().t.b_prt_d04.kt`), T + 4 * m + 8000);
  assert.deepEqual(run(`mvpSrv().h.b_prt_d04.map(k=>k.kt).join()`), String(T + 4 * m + 8000));
  assert.equal(run(`mvpPending("b_prt_d04")`), null);
  assert.equal(run(`mvpMyLine("b_prt_d04",Date.now())`).includes("you: fight 4m 00s · broadcast 0m 08s after"), true);
  assert.match(run(`mvpMyHist("b_prt_d04")`), /quickest fight 4m 00s/);
  // Broadcast alone logs the kill, as Killed did; a Kill with no broadcast stays the timer
  at(T + 10 * m); run(`mvpMsg("b_an_d02")`);
  assert.equal(run(`mvpSrv().t.b_an_d02.kt`), T + 10 * m); assert.equal(run(`JSON.stringify(mvpLocal().my.b_an_d02)`), JSON.stringify([{ m: T + 10 * m }]));
  at(T + 11 * m); run(`mvpDie("b_moc_f17_z")`); at(T + 30 * m);
  assert.equal(run(`mvpSrv().t.b_moc_f17_z.kt`), T + 11 * m); assert.equal(run(`mvpPending("b_moc_f17_z")`), null);   // 10 minutes on, no longer waiting
  // storage: a fight with no kill time, a start after the kill or over 3 hours before it, and a bad running start are dropped
  const c = JSON.parse(JSON.stringify(run(`mvpClean({servers:{skadi:{f:{b_prt_d04:"x",b_an_d02:${T}},my:{b_prt_d04:[{s:${T}},{s:${T + m},d:${T}},{s:${T - 4 * 3600e3},d:${T},m:${T + 5000}}]}}}}).servers.skadi`)));
  assert.deepEqual([c.f, c.my], [{ b_an_d02: T }, { b_prt_d04: [{ d: T, m: T + 5000 }, { d: T }] }]);
  assert.equal(run(`MVPT.cfg.pin.b_prt_d04`), true);                          // still pinned after the kill
  run(`Date.now=MVP_REAL_NOW;mvpSave(o=>{o.servers.skadi={t:{},h:{},f:{},my:{}};o.cfg.pin={}})`);
});
t("MVP tracker: the online board, and the offline timers kept apart", () => {
  const now = Math.floor(Date.now() / 1000) * 1000, m = 6e4, iso = t => new Date(t).toISOString();
  run(`mvpSave(o=>{o.server="skadi";o.cfg.mode="local";o.servers.skadi.t={b_prt_d04:{kt:${now - 100 * m}}};o.servers.skadi.h={}})`);
  assert.equal(run(`mvpClean({cfg:{mode:"online"}}).cfg.mode`), "online"); assert.equal(run(`mvpClean({cfg:{mode:"x"}}).cfg.mode`), "");
  assert.equal(run(`mvpClean({}).cfg.mode`), "");                                   // not picked yet
  // not picked: Online, unless the public board is off and there's no guild board; picked, as picked
  run(`mvpSave(o=>{o.cfg.mode="";o.cfg.guilds=[];o.cfg.board=""})`);
  run(`MVP_PUBLIC=null`); assert.equal(run(`mvpOnline()`), true);
  run(`MVP_PUBLIC=false`); assert.equal(run(`mvpOnline()`), false);
  run(`mvpSave(o=>{o.cfg.mode="online"})`); assert.equal(run(`mvpOnline()`), true); assert.equal(run(`mvpCanLog()`), false);   // nowhere to log
  run(`mvpSave(o=>{o.cfg.mode="";o.cfg.guilds=[{code:"abcdefghijkl0123",name:"G"}]})`); assert.equal(run(`mvpOnline()`), true);
  run(`mvpFixBoard()`); assert.equal(run(`MVPT.cfg.board`), "abcdefghijkl0123");                           // the guild board picked
  run(`MVP_PUBLIC=true;mvpSave(o=>{o.cfg.guilds=[];o.cfg.board=""})`);
  assert.equal(run(`mvpClean({}).cfg.view`), "full"); assert.equal(run(`mvpClean({cfg:{view:"list"}}).cfg.view`), "focus"); assert.equal(run(`mvpClean({cfg:{view:"focus",layout:"grid"}}).cfg.layout`), "grid"); assert.equal(run(`mvpClean({}).cfg.layout`), "list"); assert.equal(run(`mvpClean({cfg:{view:"x"}}).cfg.view`), "full"); assert.equal(run(`mvpClean({cfg:{mode:"local"}}).cfg.mode`), "local");   // online first; the last pick kept
  // online: the timers come from the database's board, with who logged each; the offline ones stay in storage untouched
  run(`mvpSave(o=>{o.cfg.mode="online"})`);
  assert.equal(run(`mvpOnline()`), true);
  run(`mvpBoardSet(mvpBoardId(),${JSON.stringify([
    { id: 7, mvp: "b_moc_f17_z", killed_at: iso(now - 120 * m), x: 210, y: 230, kills: 3, mine: false, by_name: "Player Four" },
    { id: 8, mvp: "b_pay_d04", killed_at: iso(now - 200 * m), x: null, y: null, kills: 0, mine: true, by_name: "Me" },
    { id: 9, mvp: "b_nowhere", killed_at: iso(now), kills: 1, mine: false }])})`);
  assert.equal(run(`mvpStat(MVP_BY_KEY.get("b_moc_f17_z"),${now}).s`), "open");
  assert.equal(run(`mvpStat(MVP_BY_KEY.get("b_pay_d04"),${now}).s`), "up");
  assert.equal(run(`mvpStat(MVP_BY_KEY.get("b_prt_d04"),${now}).s`), "none");     // the offline kill isn't on the board
  assert.deepEqual(JSON.parse(JSON.stringify(run(`mvpSrv().t.b_moc_f17_z`))), { kt: now - 120 * m, x: 210, y: 230, id: 7, mine: false, by: "Player Four" });
  assert.equal(run(`mvpSrv().n.b_moc_f17_z`), 3); assert.equal(run(`"b_nowhere" in mvpSrv().t`), false);
  assert.ok(run(`mvpCode()`).includes("b_moc_f17_z:"));                          // Copy for Discord copies the board
  assert.equal(JSON.parse(run(`localStorage.getItem(MVP_KEY)`)).servers.skadi.t.b_prt_d04.kt, now - 100 * m);
  // a paste reads the same either way: the codes' timers, then the chat's kills on the server picked
  const r = JSON.parse(JSON.stringify(run(`mvpPasteRead("MVP1 odin b_an_d02:"+Math.round(${now - 60 * m}/1000).toString(36)+"\\nPlayer One — Yesterday at 9:00 AM\\ngtb pvp",${now})`)));
  assert.deepEqual(r.items.map(x => x.srv + ":" + x.key), ["odin:b_an_d02", "skadi:b_prt_d04_z"]);
  run(`mvpSave(o=>{o.cfg.mode="local"})`); assert.equal(run(`mvpStat(MVP_BY_KEY.get("b_prt_d04"),${now}).s`), "wait");
  // guild boards: codes checked, a board picked only from the list, and each board its own timers
  const g = JSON.parse(JSON.stringify(run(`mvpClean({cfg:{guilds:[{code:"abcdefghijkl0123",name:" Night Watch "},{code:"BAD"},{code:"abcdefghijkl0123",name:"again"}],board:"abcdefghijkl0123"}}).cfg`)));
  assert.deepEqual([g.guilds, g.board], [[{ code: "abcdefghijkl0123", name: "Night Watch" }], "abcdefghijkl0123"]);
  assert.equal(run(`mvpClean({cfg:{guilds:[],board:"abcdefghijkl0123"}}).cfg.board`), "");
  run(`mvpSave(o=>{o.cfg.mode="online";o.cfg.guilds=[{code:"abcdefghijkl0123",name:"G"}];o.cfg.board="abcdefghijkl0123"})`);
  assert.equal(run(`mvpBoardId()`), "skadi|abcdefghijkl0123");
  assert.equal(run(`mvpStat(MVP_BY_KEY.get("b_moc_f17_z"),${now}).s`), "none");            // the public board's kill isn't on the guild's
  // logging: on the public board only with a login; on a guild board a name set for it is enough
  run(`AUTH=null`); assert.equal(run(`mvpCanLog()`), false);
  run(`mvpSave(o=>{o.cfg.guilds[0].nick="  Momo  "})`); assert.equal(run(`mvpGuildCfg().nick`), "Momo"); assert.equal(run(`mvpCanLog()`), true);
  run(`mvpSave(o=>{o.cfg.board=""})`); assert.equal(run(`mvpCanLog()`), false);
  // Join a guild board takes an invite link or the bare code
  assert.equal(run(`mvpCodeIn("https://example.org/planner/#mvp=AbCdEfGhIjKl0123")`), "abcdefghijkl0123");
  assert.equal(run(`mvpCodeIn("  abcdefghijkl0123 ")`), "abcdefghijkl0123");
  run(`mvpSave(o=>{o.cfg.mode="local";o.cfg.guilds=[];o.cfg.board=""})`);
});

t("MVP tracker: Broadcast after a guildmate's Kill doesn't ask, and your own second press still does", () => {
  const T = Math.floor(Date.now() / 1000) * 1000 - 3600e3, m = 6e4, iso = t => new Date(t).toISOString(), at = t => run(`Date.now=()=>${t}`);
  const board = rows => run(`mvpBoardSet(mvpBoardId(),${JSON.stringify(rows)})`), my = k => JSON.parse(run(`JSON.stringify(mvpLocal().my[${JSON.stringify(k)}]||[])`));
  run(`var KEEP=[Date.now,confirm,showToast,mvpSend],ASKED=0,SENT=[],SAID=[];confirm=()=>{ASKED++;return false};showToast=t=>SAID.push(t);mvpSend=rows=>SENT.push(rows[0].mvp);AUTH=null;
    mvpSave(o=>{o.server="skadi";o.cfg.mode="online";o.cfg.win={n:[175,185],z:[115,125]};o.cfg.guilds=[{code:"abcdefghijkl0123",name:"G",nick:"Me"}];o.cfg.board="abcdefghijkl0123";o.servers.skadi={t:{},h:{},f:{},my:{}}})`);
  const row = (mvp, ago, mine) => ({ id: 1, mvp, killed_at: iso(T - ago), kills: 1, mine, by_name: mine ? "Me" : "Momo" });
  at(T); board([row("b_prt_d04", 2 * m, false), row("b_an_d02", 12 * m, false), row("b_moc_f17", 2 * m, true)]);
  run(`mvpMsg("b_prt_d04")`);                                                  // their Kill 2 minutes ago: the same kill, so no popup and nothing to send
  assert.deepEqual([run(`ASKED`), run(`SENT.join()`)], [0, ""]); assert.match(run(`SAID.join()`), /Momo logged this kill 2m 00s ago/);
  run(`mvpMsg("b_prt_d04")`); assert.equal(run(`ASKED`), 0); assert.deepEqual(my("b_prt_d04"), [{ m: T }]);
  run(`mvpMsg("b_an_d02")`); assert.deepEqual([run(`ASKED`), run(`SENT.join()`)], [0, "b_an_d02"]);   // 12 minutes ago: the broadcast goes on the board
  run(`mvpMsg("b_an_d02")`); assert.deepEqual([run(`ASKED`), run(`SENT.join()`)], [1, "b_an_d02"]);   // pressed again: asks
  run(`mvpMsg("b_moc_f17")`); assert.equal(run(`ASKED`), 2);                     // your own kill: asks
  run(`[Date.now,confirm,showToast,mvpSend]=KEEP;mvpBoardSet(mvpBoardId(),[]);mvpSave(o=>{o.cfg.mode="local";o.cfg.guilds=[];o.cfg.board="";o.servers.skadi={t:{},h:{},f:{},my:{}}})`);
});
t("MVP tracker: kill calls pasted from a guild's Discord channel", () => {
  const chat = `Player One [ABC],  — Yesterday at 2:05 PM
gtb norm
gtb pvp
PlayerTwo — Yesterday at 2:30 PM
dopple pvp
Player Three [DEF],  — Yesterday at 3:02 PM
Maya normal
Player Four [GH],  — Yesterday at 4:20 PM
gtb pvp
Player Four [GH],  — Yesterday at 4:48 PM
moonie pvp
Player One [ABC],  — Yesterday at 5:15 PM
gtb nortm
Player One [ABC],  — Yesterday at 5:50 PM
moonie norm
Player One [ABC],  — Yesterday at 6:25 PM
amon ra norm
Player Four [GH],  — Yesterday at 6:40 PM
gtb pvp
Player Four [GH],  — Yesterday at 7:03 PM
amon ra pvp
moonie pvp
Player One [ABC],  — Yesterday at 7:35 PM
orc hero norm
Player One [ABC],  — Yesterday at 8:10 PM
maya norm
maya pvp
Player One [ABC],  — Yesterday at 8:45 PM
gtb norm
Player Four [GH],  — Yesterday at 9:20 PM
osiris pvp`;
  const now = new Date(2026, 11, 13, 10, 0).getTime(), at = (h, mi) => new Date(2026, 11, 12, h, mi).getTime();
  const r = JSON.parse(JSON.stringify(run(`mvpChat(${JSON.stringify(chat)},${now})`)));
  assert.equal(r.kills.length, 17); assert.equal(r.timed, true);
  const k = r.kills.map(x => `${x.key}@${new Date(x.kt).getHours()}:${new Date(x.kt).getMinutes()}`);
  assert.deepEqual(k.slice(0, 3), ["b_prt_d04@14:5", "b_prt_d04_z@14:5", "b_gef_d01_z@14:30"]);
  assert.ok(k.includes("b_prt_d04@17:15"));                                  // "gtb nortm": a typo for norm
  assert.ok(k.includes("b_pry_d06_z@19:3") && k.includes("b_pay_d04_z@19:3")); // two calls under one header
  assert.ok(k.includes("b_gef_f03@19:35") && k.includes("b_pry_d04_z@21:20"));
  assert.deepEqual(r.skipped, []);
  // chat that names an MVP with no room isn't a kill: it's listed as not read
  assert.deepEqual(JSON.parse(JSON.stringify(run(`mvpChat("Player One — Today at 9:00 AM\\nanyone up for bapho?",${now})`))).skipped, ["anyone up for bapho?"]);
  // pasted: each timer takes its newest kill, and every kill joins the history
  run(`mvpSave(o=>{o.server="skadi";o.servers.skadi.t={};o.servers.skadi.h={}})`);
  const p = JSON.parse(JSON.stringify(run(`mvpPaste(${JSON.stringify(chat)},${now})`)));
  assert.equal(p.chat, 17); assert.equal(p.n, 11);
  assert.equal(run(`mvpSrv().t.b_prt_d04.kt`), at(20, 45));
  assert.equal(run(`mvpSrv().t.b_prt_d04_z.kt`), at(18, 40));
  assert.equal(run(`mvpSrv().h.b_prt_d04.length`), 3);                        // 14:05, 17:15, 20:45
  // other ways Discord writes times, and calls with no time at all (logged now)
  assert.equal(run(`mvpHeadTime("Player Four — Today at 9:14 AM",${now})`), new Date(2026, 11, 13, 9, 14).getTime());
  assert.equal(run(`mvpHeadTime("Player Four — 13/12/2026 21:05",${now})`), new Date(2026, 11, 13, 21, 5).getTime());
  assert.equal(run(`mvpHeadTime("back at 3:30",${now})`), null);
  assert.equal(run(`mvpChat("gtb pvp",${now}).kills[0].kt`), now);
  assert.equal(run(`mvpChat("[9:14 AM] Player Four: maya pvp",${now}).kills[0].key`), "b_an_d02_z");
  run(`mvpSave(o=>{o.servers.skadi.t={};o.servers.skadi.h={}})`);
});

t("a redraw draws the open tab's cards, and opening another tab draws the ones it left", () => {
  const r = JSON.parse(run(`(()=>{const keep=[TAB_ON,DREW_ALL,TAB_CARDS.map(x=>[x.f,x.at])],log=[];TAB_CARDS.forEach((x,i)=>x.f=()=>log.push(i));
    const of=f=>{log.length=0;f();return [...log]},on=t=>TAB_CARDS.flatMap((x,i)=>x.tabs.includes(t)?[i]:[]);
    try{TAB_ON=null;const all=of(renderAll);TAB_ON="char";const char=of(renderAll),again=of(()=>drawCards("char")),exp=of(()=>drawCards("exp")),exp2=of(()=>drawCards("exp"));GEN++;const saved=of(()=>drawCards("exp"));
      return JSON.stringify({n:TAB_CARDS.length,all,char,again,exp,exp2,saved,on:{char:on("char"),exp:on("exp")},ref:of(()=>drawCards("ref")),back:of(()=>{GEN--;drawCards("char")}),shared:TAB_CARDS.flatMap((x,i)=>x.tabs.length>1&&x.tabs.includes("char")?[i]:[])})}
    finally{[TAB_ON,DREW_ALL]=keep;TAB_CARDS.forEach((x,i)=>[x.f,x.at]=keep[2][i])}})()`));
  assert.equal(r.all.length, r.n);                                             // no tab open yet: every card
  assert.deepEqual(r.char, r.on.char); assert.deepEqual(r.again, []);          // the open tab's, once
  assert.deepEqual(r.exp, r.on.exp); assert.deepEqual(r.exp2, []);             // left by that redraw, so drawn as its tab opens
  assert.deepEqual(r.saved, r.on.exp);                                         // and again after a save
  assert.ok(r.ref.length && r.shared.every(i => r.char.includes(i)));
});

t("every box of a character's field is on the page once, shows the field and is empty at 0 where it should be", () => {
  const f = JSON.parse(run("JSON.stringify({t:CHAR_TEXT,n:CHAR_NUMS,z:CHAR_NUMS0,a:Object.keys(ATK_FIELDS)})")), all = [...f.t, ...f.n, ...f.z, ...f.a];
  assert.equal(new Set(all).size, all.length);
  for (const id of all) assert.equal(html.split(`id="${id}"`).length, 2, `#${id}`);
  // a page that keeps its elements, unlike the stand-in
  const r = JSON.parse(run(`(()=>{const c={...C(),st:{}},el={},get=document.getElementById;document.getElementById=id=>el[id]=el[id]||{};[...CHAR_TEXT,...CHAR_NUMS,...CHAR_NUMS0].forEach((k,i)=>c[k]=CHAR_TEXT.includes(k)?"1+"+i:i+1);
    const read=()=>Object.fromEntries([...CHAR_TEXT,...CHAR_NUMS,...CHAR_NUMS0].map(k=>[k,$(k).value]));
    try{syncFields(c);const full=read();[...CHAR_NUMS,...CHAR_NUMS0].forEach(k=>c[k]=0);syncFields(c);return JSON.stringify({full,zero:read()})}finally{document.getElementById=get}})()`));
  [...f.t, ...f.n, ...f.z].forEach((k, i) => assert.equal(String(r.full[k]), f.t.includes(k) ? "1+" + i : String(i + 1), k));
  for (const k of f.n) assert.equal(String(r.zero[k]), "0", k);
  for (const k of f.z) assert.equal(r.zero[k], "", k);
});

console.log(`${n} tests passed`);
