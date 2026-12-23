// The model on its own (js/calc.js, js/derive.js, js/model.js): it loads and works with no page and none of the scripts that draw it,
// what it works out depends only on what it's given, and it leaves the page's character alone. Run: node tests/calc.test.mjs
import { readFileSync } from "fs";
import vm from "vm";
import assert from "assert/strict";

const root = new URL("../", import.meta.url);
const scripts = [...readFileSync(new URL("index.html", root), "utf8").matchAll(/<script src="([^"?]+)"><\/script>/g)].map(m => m[1]);
const store = {}, ctx = vm.createContext({ console, setTimeout: () => 0, clearTimeout() {},   // no document: touching a page element throws
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } } });
const run = code => vm.runInContext(code, ctx), j = code => JSON.parse(run(`JSON.stringify(${code})`));
for (const src of scripts.slice(0, scripts.indexOf("js/model.js") + 1)) vm.runInContext(readFileSync(new URL(src, root), "utf8"), ctx, { filename: src });

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name) };
run(`globalThis.KNIGHT={mode:"status",baseLv:70,jobLv:50,atkTxt:"120+300",hitTxt:"400",fleeTxt:"250",aspd:175,defTxt:"40+60",maxHp:8000,maxSp:400,intTxt:"10",weapon:"Two-handed sword",wElem:"Neutral",
  st:{str:"80",agi:"60",vit:"30",dex:"40",luk:"1"},pbuffs:{blessing:{on:true,lv:10}},preset:0,a:{...JOBS.Knight.p[0]}};
  globalThis.PORING=MOBS.find(m=>m.name==="Poring");globalThis.EPM=o=>calcFor({char:KNIGHT,job:"Knight",...o},()=>mobRow(PORING,2).epm)`);

t("the model works with no page and no drawing code loaded", () => {
  const r = j(`calcFor({char:KNIGHT,job:"Knight"},()=>({row:mobRow(PORING,2),maps:Object.keys(MAPMOBS).map(mp=>[mapStats(mp,2),huntMap(mp,2,1)]).filter(x=>x[0]).length,steps:wkRun("dmg",()=>mobRow(PORING,2)).steps.length}))`);
  assert.ok(r.row.epm > 0 && r.row.sec > 0); assert.ok(r.maps > 50, `only ${r.maps} maps`); assert.ok(r.steps > 3);
});

t("calcFor leaves the page's character, the one it's given and the context as they were", () => {
  run(`state.job="Mage";C();deriveChar()`);
  const page = run(`JSON.stringify(state)`), given = run(`JSON.stringify(KNIGHT)`), mx = run(`globalThis.MX0=MX;JSON.stringify(MX)`);
  run(`EPM()`); assert.throws(() => run(`calcFor({char:KNIGHT,job:"Knight"},()=>{throw Error("x")})`));
  assert.equal(run(`JSON.stringify(state)`), page); assert.equal(run(`JSON.stringify(KNIGHT)`), given);
  assert.ok(run(`MX===MX0`)); assert.equal(run(`JSON.stringify(MX)`), mx);
});

t("the character, the job and the settings are all inputs", () => {
  const base = run(`EPM()`);
  assert.equal(run(`state.job="Priest";C();deriveChar();const e=EPM();e`), base);                        // whatever the page is on
  assert.equal(run(`EPM({set:{...state,bonus:0}})`), base);
  assert.ok(run(`EPM({set:{...state,bonus:100}})`) > base * 1.5);                                        // Base EXP % 200
  assert.ok(run(`calcFor({char:{...KNIGHT,atkTxt:"120+600"},job:"Knight"},()=>dmgPerHit(PORING)>1.5*calcFor({char:KNIGHT},()=>dmgPerHit(PORING)))`));
  // another attack for a moment (withAtk) is a copy: the character's own attack stays
  assert.equal(run(`calcFor({char:KNIGHT,job:"Knight"},()=>{const a=C().a;withAtk(BASIC,()=>{if(C().a!==BASIC)throw Error("not swapped")});return C().a===a})`), true);
});

t("the row cache's key holds every input but the monster, so none can be left out", () => {
  const same = j(`Object.keys(MX).filter(k=>{const k0=withMx({char:C()},mxKey),v=k==="noItems"?!MX.noItems:k==="job"?"Knight":k==="el"?"Fire":k==="mobbed"?7:k==="hs"?true:{};return withMx({char:C(),[k]:v},mxKey)===k0})`);
  assert.deepEqual(same, ["mob"]);
  // and a cached row is the one worked out afresh, with each input swapped in the same pass
  const f = `(()=>{const m=MOBS.find(x=>x.name==="Orc Warrior")||PORING;return JSON.stringify([null,"Fire","Holy"].flatMap(el=>[null,1,5].map(mobbed=>withMx({el,mobbed},()=>mobRow0(m,2)))))})`;
  assert.equal(run(`calcFor({char:KNIGHT,job:"Knight"},()=>rowPass(()=>{${f}();return ${f}()}))`), run(`calcFor({char:KNIGHT,job:"Knight"},${f})`));
});

t("a redraw's shared fights and buff sums give what each monster gives worked out alone, at any walking", () => {
  const f = `()=>["Orc Warrior","Poring","Zombie"].flatMap(n=>{const m=MOBS.find(x=>x.name===n);return [null,"Fire"].flatMap(el=>[0,2,7.5].map(w=>withMx({el},()=>[mobRow0(m,w),weightKill(m),dropPct(),consSum("exp_base"),pbSum("pb_acd")])))})`;
  const who = `{job:"Knight",char:{...KNIGHT,consItems:Object.fromEntries(CONS_PRESETS.map(x=>[x.name,true])),pbuffs:Object.fromEntries(PBUFF.map(b=>[b.k,{on:true}]))}}`;
  const alone = run(`calcFor(${who},()=>JSON.stringify((${f})()))`);
  assert.equal(run(`rowPass(()=>calcFor(${who},()=>JSON.stringify((${f})())))`), alone);
  // another character inside the same redraw doesn't get this one's sums
  assert.equal(run(`rowPass(()=>calcFor(${who},()=>{(${f})();return calcFor({job:"Knight",char:KNIGHT},()=>JSON.stringify((${f})()))}))`), run(`calcFor({job:"Knight",char:KNIGHT},()=>JSON.stringify((${f})()))`));
  assert.notEqual(run(`calcFor({job:"Knight",char:KNIGHT},()=>JSON.stringify((${f})()))`), alone);
});

t("Improve Concentration is a share of the stats before any buff, however often the page redraws", () => {
  const hunter = mode => `calcFor({job:"Hunter",char:{mode:"${mode}",baseLv:75,jobLv:60,weapon:"Bow",atkTxt:"150+200",hitTxt:"300",intTxt:"10",preset:0,a:{...JOBS.Hunter.p[0]},
    st:{str:"10",agi:"90",vit:"20",dex:"90",luk:"20"},build:{base:{str:10,agi:90,vit:20,int:10,dex:90,luk:20},gear:{}},skills:{"improve-concentration":10,"owls-eye":10},buffs:BUFFS,pbuffs:PB}},()=>
    [1,2,3].map(()=>{deriveChar();return ["agi","dex"].map(k=>statVal(C(),k))}))`;
  const stats = (mode, on, pb = "{}") => { const r = j(hunter(mode).replace("BUFFS", on ? '{"improve-concentration":true}' : "{}").replace("PB", pb)); assert.deepEqual([r[1], r[2]], [r[0], r[0]], mode); return r[0] };
  const pct = +run(`skRow(skOf("Hunter")["improve-concentration"],10)[7].match(/\\+(\\d+)%/)[1]`), up = v => v + Math.floor(v * pct / 100);
  assert.ok(pct > 0);
  for (const mode of ["status", "build"]) {
    const off = stats(mode, false); assert.deepEqual(stats(mode, true), off.map(up), mode);
    // Blessing's DEX is another buff: it adds to the total, not to what the share is taken of
    const bless = '{blessing:{on:true,lv:10}}', b = stats(mode, false, bless); assert.ok(b[1] > off[1]);
    assert.deepEqual(stats(mode, true, bless), b.map((v, i) => v + up(off[i]) - off[i]), mode + " with Blessing");
  }
});

t("a build's skills and buffs go by the weapon in its gear, not the one it had before", () => {
  const f = (t, was) => j(`calcFor({job:"Knight",char:{mode:"build",weapon:"${was}",baseLv:75,jobLv:60,st:{},preset:0,a:{...JOBS.Knight.p[0]},buffs:{"two-hand-quicken":true},
    skills:Object.fromEntries(Object.values(skOf("Knight")).map(s=>[s.slug,s.max])),build:{base:{str:80,agi:60,vit:30,int:1,dex:40,luk:10},
    gear:{weapon:{id:EQUIP.find(e=>e.slot.includes("weapon")&&BUILD.WTYPE[e.type]==="${t}").id,refine:0,cards:[]}}}}},()=>[C().weapon,cf("aspd"),masteryFor(PORING),MX.fx])`);
  const sword = f("Two-handed sword", "Two-handed sword"), spear = f("Two-handed spear", "Two-handed spear");
  assert.equal(sword[0], "Two-handed sword"); assert.notEqual(sword[1], spear[1]);
  assert.deepEqual(f("Two-handed sword", "Two-handed spear"), sword); assert.deepEqual(f("Two-handed spear", "Two-handed sword"), spear);
});

t("every job with all its skills and buffs on comes to the same after another redraw", () => {
  const r = j(`Object.keys(JOBS).flatMap(job=>["status","build"].filter(mode=>calcFor({job,char:{mode,baseLv:75,jobLv:60,atkTxt:"150+200",matkTxt:"100+50",hitTxt:"300",fleeTxt:"200",defTxt:"30+50",aspd:170,maxHp:6000,maxSp:500,intTxt:"40",
    st:{str:"50",agi:"60",vit:"30",dex:"70",luk:"20"},build:{base:{str:50,agi:60,vit:30,int:40,dex:70,luk:20},gear:{}},preset:0,a:{...JOBS[job].p[0]},potOn:true,
    skills:Object.fromEntries(Object.values(skOf(job)).map(s=>[s.slug,s.max])),buffs:Object.fromEntries(Object.keys(SK_BUFF).map(k=>[k,true]))}},()=>{
      const now=()=>JSON.stringify([MX.fx,MX.eff,C()]),a=now();deriveChar();const b=now();deriveChar();return a!==b||b!==now()})).map(mode=>job+" "+mode))`);
  assert.deepEqual(r, []);
});

t("tools/export_icons.py finds the buff items where the page keeps them", () => {
  const py = readFileSync(new URL("tools/export_icons.py", root), "utf8"), file = py.match(/os\.path\.join\(ROOT, "js", "([\w-]+\.js)"\)/)[1];
  assert.ok(readFileSync(new URL(`js/${file}`, root), "utf8").includes("const CONS_PRESETS="), `CONS_PRESETS isn't in js/${file}`);
});

console.log(`${n} tests passed`);
