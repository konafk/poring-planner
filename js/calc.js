// ---- what the model works on ----
// Everything the maths (js/derive.js, js/model.js) reads besides the game data is in one object, MX. A field left null means the page's own:
//   set     the saved settings (prices, EXP and drop bonus, sessions…): state      job   the job: the settings' job
//   char    the character: the saved one of that job (C(), js/state.js)
//   mob     the monster the SP balance is worked out against: the one picked (calcMob)
//   el      the weapon element or bolt being tried                                 mobbed  the map's own count of monsters on you
//   hs      Hindsight forced on or off while comparing                             noItems as if you carried no SP items
//   fx, eff, build   worked out from the character by deriveChar: its skills' effects (skillEffects), the typed numbers with
//                    consumables on (applyConsumables; read through cf) and Build from gear's result (applyBuild)
// MX is replaced, never changed in place. To work something out for other inputs, run it in withMx, which puts the old ones back after
let MX={set:null,job:null,char:null,mob:null,el:null,mobbed:null,hs:null,noItems:false,fx:null,eff:null,build:null};
const setMx=p=>{MX={...MX,...p}};
const withMx=(p,fn)=>{const k=MX;MX={...k,...p};try{return fn()}finally{MX=k}};
const withMob=(mob,fn)=>withMx({mob},fn),withEl=(el,fn)=>withMx({el},fn);
const SET=()=>MX.set||state;
const JOB=()=>MX.job||SET().job;
// with the character looked up once for a whole pass (C() fills in missing fields each time it reads the saved one). What the pass works
// out from it (fx, eff, build) stays after
function withChar(char,fn){const k=MX.char;setMx({char});try{return fn()}finally{setMx({char:k})}}
// ---- a pass: one redraw (rowPass, js/model.js). Nothing the model reads changes in it once deriveChar has run, so what's the same for every
// monster is worked out once and kept until the pass ends ----
let PASS=null;
// kept per worked-out character: deriveChar makes a new MX.fx each time, so another one's (calcFor) or an older one is never used
const passOf=(k,fn)=>{if(!PASS||!MX.fx)return fn();let o=PASS.get(MX.fx);if(!o)PASS.set(MX.fx,o={});return k in o?o[k]:o[k]=fn()};
// a key for everything the model works on but the monster: numbers and words as they are, objects by which one it is
const oid=(()=>{const ids=new WeakMap();let n=0;return o=>ids.get(o)||(ids.set(o,++n),n)})();
const mxKey=()=>{let s="";const c=MX.char||C();for(const k in MX){if(k==="mob")continue;const v=k==="char"?c:MX[k];s+=(v!==null&&typeof v==="object"?"#"+oid(v):v)+"|"}return s};
// the model on a character ({char}, with its {job} and {set}tings, or the page's own): fn runs with a copy of it worked out from the start,
// so neither it nor the page's character changes. calcFor({char,job:"Knight"},()=>mobRow(m,2)) is a kill of m by that Knight
const calcFor=({char,job=null,set=null},fn)=>withMx({...(set?{set}:{}),...(job?{job}:{})},()=>{
  setMx({char:charFill(JSON.parse(JSON.stringify(char)),JOB())});deriveChar();return fn()});
