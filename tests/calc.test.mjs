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

t("tools/export_icons.py finds the buff items where the page keeps them", () => {
  const py = readFileSync(new URL("tools/export_icons.py", root), "utf8"), file = py.match(/os\.path\.join\(ROOT, "js", "([\w-]+\.js)"\)/)[1];
  assert.ok(readFileSync(new URL(`js/${file}`, root), "utf8").includes("const CONS_PRESETS="), `CONS_PRESETS isn't in js/${file}`);
});

console.log(`${n} tests passed`);
