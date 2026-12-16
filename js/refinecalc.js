// ---- Refine calculator (Simulators): what taking a piece of gear from one refine to another costs on average, with the official rates
// (data/refinerates.js). Each try is a step in a chain: a success goes up 1; a failure with the normal or Enriched ore destroys the
// piece (and its cards), so you start again on a new one at +0; with HD ore (from +7) it goes down 1; with Carnium or Bradium (the tries
// to +11 and up) it goes down 3 or breaks, how often each not known, so those numbers are a range (always down 3 … always breaks); with
// Blacksmith Blessings (the tries to +8 … +14) it stays. The expected tries at each refine come from the passages from each refine to the
// next (rcPass), which give the ore, fees and pieces destroyed. "Cheapest" picks each try's ore (and Blessings) to make the whole climb
// cheapest at your prices (the cheapest passage at each refine, from +0 up, counting a Carnium / Bradium failure as a break). Saved per account in state.refcalc:
// slot (a piece of your gear it started from, or ""), type, from, to, plan, steps (each try's pick when you pick them: {refine it takes it
// to: "n" | "e" | "h", with "b" after it for Blessings}), px (the zeny prices you typed, by ore name), base (a
// replacement item's price, bought at From), kp (by ore name: bought with KP or not,
// when you said), kpx (the KP prices you typed) and have (how many of the item you have at From) ----
const RC_TYPES=[["armor","Armor"],["weapon_lv1","Weapon Lv 1"],["weapon_lv2","Weapon Lv 2"],["weapon_lv3","Weapon Lv 3"],["weapon_lv4","Weapon Lv 4"]];
// the Ore picks: "+ Blessings" puts Blacksmith Blessings on every try they work for (+7 → +8 to +13 → +14). Cheapest ("best", which
// risks the item wherever that's cheaper) isn't in the list, only Cheapest with lowest risk: past +7 the rates are too low to gamble the item
const RC_PLANS=[["n","Normal ore"],["e","Enriched ore"],["h","HD ore"],["eh","Enriched, then HD ore"],["nb","Normal ore + Blessings"],["eb","Enriched ore + Blessings"],["hb","HD ore + Blessings"],["safe","Cheapest with lowest risk"],["custom","Pick each try's ore"]];
// the Ore list's groups: ore only, ore with Blessings, the rest
const rcGroup=k=>k==="safe"||k==="custom"?"Other":k.endsWith("b")?"With Blessings":"Ore only";
const rcOptgroups=(xs,opt)=>[...new Set(xs.map(x=>rcGroup(x[0])))].map(g=>`<optgroup label="${g}">${xs.filter(x=>rcGroup(x[0])===g).map(opt).join("")}</optgroup>`).join("");
const RC_MAX=20;
const rcHi=lv=>lv>REFINE_HI_FROM;
// an ore that isn't out on Global yet (REFINE_FUTURE), left out while Future content is hidden
const rcFuture=e=>REFINE_FUTURE.has(e[0])&&!(typeof SHOW_FUTURE!=="undefined"&&SHOW_FUTURE);
// the ores a try to +lv can use: to +10 normal, Enriched, and HD on armor and Lv 3–4 weapons from +7; above +10 Carnium / Bradium and their
// HD; each with Blacksmith Blessings too on the tries to +8 … +14
const rcOres=(type,lv)=>rcHi(lv)?(rcFuture(REFINE_ORE_HI[type].n)?["h"]:["n","h"]):["n","e",...(REFINE_ORE[type].h&&lv>REFINE_HD_FROM?["h"]:[])];
const rcOpts=(type,lv)=>{const o=rcOres(type,lv);return REFINE_BLESS_N[lv]?[...o,...o.map(x=>x+"b")]:o};
const rcOre=(type,o,lv)=>(rcHi(lv)?REFINE_ORE_HI:REFINE_ORE)[type][o[0]];
// a try's rate: Enriched and HD ore to +10 have the "Special" rate (REFINE_RATES e), the rest the normal one
const rcRate=(type,o,lv)=>REFINE_RATES[type][o[0]!=="n"&&!rcHi(lv)?"e":"n"][lv-1]/100;
const rcBlessN=(s,lv)=>s[1]==="b"?REFINE_BLESS_N[lv]||0:0;
// a try with pick s at the refine below +lv: its chance to go up, to stay (Blessings), to go down to +to, and to break the piece; brk is
// how much of a Carnium / Bradium failure breaks it (the rest goes down 3)
function rcMove(type,s,lv,brk){const p=rcRate(type,s,lv),q=1-p;
  if(rcBlessN(s,lv))return {p,stay:q,down:0,to:0,brk:0};
  if(s[0]==="h")return {p,stay:0,down:q,to:lv-2,brk:0};
  if(rcHi(lv))return {p,stay:0,down:q*(1-brk),to:Math.max(0,lv-1-REFINE_HI_DROP),brk:q*brk};
  return {p,stay:0,down:0,to:0,brk:q}}
// a piece of your gear: its refine schedule (the build simulator's), as a calculator type
const rcTypeOf=it=>{const k=it&&(REFINE_RATES[it.refine]?it.refine:(it.slot||[]).includes("weapon")?`weapon_lv${it.wlv||1}`:"armor");return REFINE_RATES[k]?k:"armor"};
const rcGear=rc=>{const g=rc.slot&&(buildOf(C()).gear||{})[rc.slot];return g&&g.id&&BUILD.item(g.id)?{g,it:BUILD.item(g.id)}:null};
// the Blacksmith Blessing's exchange (Yakt: 30 Blacksmith Blessing Powder and 10 Zelstar), from the client's NPC recipes
const rcBlessRecipe=()=>(typeof CLIENT!=="undefined"&&CLIENT.recipes||[]).find(r=>r.type==="npc"&&r.id===REFINE_BLESS[0])||null;
// what the exchange's items cost: in zeny at your Market prices (null unless you have them all), in KP at the KP shop's (the items it
// doesn't sell left out: unpaid lists them)
const rcBlessZ=()=>{const r=rcBlessRecipe();return r&&r.mats.every(([i])=>state.prices[i]>0)?r.mats.reduce((a,[i,n])=>a+n*state.prices[i],0):null};
// the Blessings bought with KP: what their exchange takes for the whole Blessings (Powder and Zelstar), under the Blessing tile
const rcBlessMats=(o,l)=>{const r=o.id===REFINE_BLESS[0]&&o.px==null&&o.kp!=null?rcBlessRecipe():null;if(!r)return "";
  const n=v=>Math.ceil(v-1e-9);
  return r.mats.map(([i,k])=>`<br>${rcRg(n(l)*k,n(o.n)*k,rcN)} × ${itemIcon(i,1,"il")}${infoLink("item",i,itemName(i))}`).join("")};
const rcBlessKp=()=>{const r=rcBlessRecipe(),m=r?r.mats.filter(([i])=>REFINE_KP[i]!=null):[];return m.length?{kp:m.reduce((a,[i,n])=>a+n*REFINE_KP[i],0),unpaid:r.mats.filter(([i])=>REFINE_KP[i]==null)}:null};
// one ore's zeny price ([id, name, fee, NPC price]): what you typed here, else your Market price for it, else an NPC's (for the Blessing,
// its exchange at your Market prices); null when none is known
const rcDefPx=e=>{const [id,,,npc]=e;return id!=null&&state.prices[id]>0?state.prices[id]:npc??(e===REFINE_BLESS?rcBlessZ():null)};
// or its KP price, for the Enriched and HD ores and the Blessing (not the normal ores, which the KP shop doesn't sell): what you typed
// (rc.kpx), else the shop's (the Blessing's: its 10 Zelstar). One with a KP price and no zeny price is bought with KP unless you say otherwise
const RC_NOKP=new Set([...Object.values(REFINE_ORE),...Object.values(REFINE_ORE_HI)].map(t=>t.n[1]));
const rcKpOk=e=>!RC_NOKP.has(e[1]);
const rcKpDef=e=>e===REFINE_BLESS?(rcBlessKp()||{}).kp??null:REFINE_KP[e[0]]??null;
const rcPaysKp=(e,rc=state.refcalc)=>{if(!rcKpOk(e))return false;const k=rc.kp[e[1]];return k!=null?k:rcKpDef(e)!=null&&rc.px[e[1]]==null&&rcDefPx(e)==null};
const rcKpPx=(e,rc=state.refcalc)=>rcPaysKp(e,rc)?rc.kpx[e[1]]??rcKpDef(e):null;
const rcPx=(e,rc=state.refcalc)=>{if(rcPaysKp(e,rc))return null;const v=rc.px[e[1]];return v!=null?v:rcDefPx(e)};
const rcPrice=(type,o,lv,rc=state.refcalc)=>rcPx(rcOre(type,o,lv),rc);
// what an ore weighs in Cheapest: its zeny price, or its KP price × RC_KP_RANK, so Cheapest spends the fewest KP first and then the least
// zeny (there's no exchange rate between them); null when neither is known
const RC_KP_RANK=1e9;
const rcVal=(e,rc)=>{if(!rcPaysKp(e,rc))return rcPx(e,rc);const k=rcKpPx(e,rc);return k!=null?k*RC_KP_RANK:null};
// a replacement item, already at From (bought from a player): what you typed, else your Market price for the piece of your gear picked
// when From is +0; 0 when neither
const rcDefBase=rc=>{const x=rcGear(rc);return !rc.from&&x&&state.prices[x.it.id]>0?state.prices[x.it.id]:null};
const rcBase=rc=>rc.base!=null?rc.base:rcDefBase(rc)??0;
// a failed try at +j that sends the piece down to +i (i < j) or breaks it (back to From on a replacement item bought at From): how much of
// the climb from +i to +j comes again, per refine i below j
const rcBack=(m,i,floor=0)=>(m.down&&i>=m.to?m.down:0)+(i>=floor?m.brk:0);
// below From (only after a failure drops the item there): X[t][k], the expected tries at +k from being at +t until back at From: a
// success climbs 1, a failure goes down (or stays), a break ends it, since a replacement item is bought at From. A small linear system
// (one row per refine below From), solved by elimination
function rcBelow(type,plan,brk,floor,to){const n=floor,A=[];
  for(let t=0;t<n;t++){const m=rcMove(type,plan[t+1],t+1,brk),r=Array(n).fill(0);r[t]+=1-m.stay;
    if(t+1<n)r[t+1]-=m.p;if(m.down)r[m.to]-=m.down;
    A.push([...r,...Array(n).fill(0).map((_,k)=>k===t?1:0)])}
  for(let c=0;c<n;c++){let b=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[b][c]))b=r;[A[c],A[b]]=[A[b],A[c]];
    const d=A[c][c];for(let k=0;k<2*n;k++)A[c][k]/=d;
    for(let r=0;r<n;r++)if(r!==c&&A[r][c]){const f=A[r][c];for(let k=0;k<2*n;k++)A[r][k]-=f*A[c][k]}}
  return A.map(r=>{const v=Array(to).fill(0);for(let k=0;k<n;k++)v[k]=Math.max(0,r[n+k]);return v})}
// the passages from From up: V[j][i], the expected tries at +i on the way from first reaching +j to first reaching +j+1. A failure that
// goes down means the passages from there again (and, below From, the way back up to it: rcBelow); a break means the passages from From
// again, on a replacement item bought there. The chain only goes up 1 at a time, so V[j] = (one try at +j + the passages a failure
// repeats) / its rate: sums of positive numbers, which stay exact even for +0 → +20's quadrillions of tries. Only V[floor] … V[to-1]
function rcPass(type,to,plan,brk,floor=0){const V=[],X=floor?rcBelow(type,plan,brk,floor,to):[];
  for(let j=0;j<to;j++){if(j<floor){V.push(Array(to).fill(0));continue}
    const m=rcMove(type,plan[j+1],j+1,brk),v=Array(to).fill(0);v[j]=1;
    for(let i=floor;i<j;i++){const w=rcBack(m,i,floor);if(w)for(let k=0;k<=i;k++)v[k]+=w*V[i][k]}
    if(m.down&&m.to<floor)X[m.to].forEach((x,k)=>v[k]+=m.down*x);
    V.push(v.map(x=>x/m.p))}
  return V}
// Cheapest's passage rate: below From a break counts as getting past the try, since it ends with an item bought at From (a ranking
// shortcut: the counts themselves come from rcPass)
const rcPassP=(m,j,floor=0)=>m.p+(j<floor?m.brk:0);
// the pick for each try, {refine it takes it to: pick}
function rcPlan(rc=state.refcalc){const t=rc.type,out={};
  if(rc.plan==="best"||rc.plan==="safe")return rcBest(rc,rc.plan==="safe");
  for(let lv=1;lv<=RC_MAX;lv++){const ok=rcOpts(t,lv),ores=rcOres(t,lv);let o;
    if(rc.plan==="custom")o=rc.steps[lv];
    // HD ore (h, hb, and nh from before): HD from +7, normal ore below it; eh: Enriched below it
    else{o=rc.plan==="nh"||rc.plan==="eh"?(ores.includes("h")?"h":rc.plan[0]):rc.plan[0];if(!ores.includes(o))o=ores.includes("n")?"n":ores[0];if(rc.plan.endsWith("b")&&REFINE_BLESS_N[lv])o+="b"}
    // a pick this try can't use (Carnium hidden as future content): the same with the first ore it can, Blessings kept
    o=o||"";out[lv]=ok.includes(o)?o:ok.includes(ores[0]+o.slice(1))?ores[0]+o.slice(1):ok[0]}
  return out}
// what a try costs, the chance of a break counted as a new piece: null for the fee when not known (then 0 here). An ore or Blessing with
// no price is Infinity (left out), or 0 with lax
const rcCost=(rc,s,lv,brk,base,lax=false)=>{const px=rcVal(rcOre(rc.type,s,lv),rc),bp=rcVal(REFINE_BLESS,rc),nb=rcBlessN(s,lv);
  if(!lax&&((px==null&&s[0]!=="n")||(nb&&bp==null)))return Infinity;
  return (rcOre(rc.type,s,lv)[2]||0)+(px||0)+nb*(bp||0)+rcMove(rc.type,s,lv,brk).brk*base};
// Cheapest: each passage from +j to +j+1 costs (its try + the passages a failure repeats) / its rate, so picking the cheapest try at +0,
// then +1 and so on up, given the ones below, makes the whole climb cheapest. A Carnium / Bradium failure counts as a break here; an ore or
// Blessing with no price known isn't considered; one bought with KP weighs its KP × RC_KP_RANK (rcVal), so fewer KP always win.
// safe ("Cheapest with lowest risk"): only the picks a failure never destroys the item with (Blessings, HD ore, a 100% rate), and HD ore
// only when the refines it can drop to are safe too; a try with no such pick (below +7, past Enriched ore's 100%) takes the one least
// likely to destroy it (Enriched over normal), the cheaper on a tie. When no allowed pick has a price, it takes the one with the fewest tries
// (lax). A break goes back to From (rc.from), on a replacement item bought there. The picks below From (only after a drop there) are
// ranked with a shortcut (rcPassP: a break counts as passing that try); once they're picked, a drop below From from higher up weighs the
// exact way back to From with them (rcBelow), as rcCalc counts it
function rcBest(rc,safe=false){const {type,to,from}=rc,base=rcBase(rc),plan={},C=[],T=[],ok=[true];for(let lv=1;lv<=RC_MAX;lv++)plan[lv]=rcOpts(type,lv)[0];
  let Ec=[],Et=[];   // from +t below From back to From, with the picks below From: its cost and its tries
  // a pick's passage: its cost (Infinity when a price is missing) and its tries
  const passOf=(o,lv,j)=>{const m=rcMove(type,o,lv,1),p=j<from?rcPassP(m,j,from):m.p;let c=rcCost(rc,o,lv,1,base),t=1;
    for(let i=j<from?0:from;i<j;i++){const w=rcBack(m,i,from);if(w){c+=w*C[i];t+=w*T[i]}}
    if(j>=from&&m.down&&m.to<from){c+=m.down*Ec[m.to];t+=m.down*Et[m.to]}
    return {m,c:c/p,t:t/p}};
  for(let j=0;j<to;j++){
    if(j===from&&from>0){const X=rcBelow(type,plan,1,from,from),k=Array.from({length:from},(_,i)=>rcCost(rc,plan[i+1],i+1,1,base));
      Ec=X.map(x=>x.reduce((a,v,i)=>a+(v>0?v*k[i]:0),0));Et=X.map(x=>x.reduce((a,v)=>a+v,0))}const lv=j+1,opts=rcOpts(type,lv),low=Math.min(...opts.map(o=>rcMove(type,o,lv,1).brk)),
      pick=(only,lax)=>{let bo=null,bv=Infinity;
        for(const o of opts){const q=passOf(o,lv,j),m=q.m;
          if(only==="low"?m.brk>low+1e-12:only&&(m.brk>0||(m.down>0&&!ok.slice(m.to+1,lv).every(Boolean))))continue;
          const v=lax?q.t:q.c;if(!isFinite(v))continue;
          if(v<bv*(1-1e-9)){bv=v;bo=o}}
        return bo};
    let bo=safe?pick(true):null;if(safe&&bo==null)bo=pick(true,true);ok[lv]=bo!=null;
    if(safe&&bo==null)bo=pick("low")??pick("low",true);
    if(bo==null)bo=pick(false)??opts[0];
    const q=passOf(bo,lv,j);plan[lv]=bo;C.push(q.c);T.push(q.t)}
  return plan}
// the climb from +from to +to with a plan: per try its expected count, and the totals; chance: this piece gets there without breaking.
// brk: how much of a Carnium / Bradium failure breaks the piece (1, the default: all of it)
function rcCalc(rc=state.refcalc,plan=rcPlan(rc),brk=1){const {type,from,to}=rc;
  const V=rcPass(type,to,plan,brk,from),x=Array(to).fill(0);for(let j=from;j<to;j++)V[j].forEach((v,i)=>x[i]+=v);
  // the chance a passage ends without a break: a success, or a failure that goes down and climbs back without one, and tries again
  const g=[];for(let j=0;j<to;j++){const m=rcMove(type,plan[j+1],j+1,brk);let back=1;for(let i=m.to;i<j;i++)back*=g[i];g.push(m.p/(1-m.stay-m.down*back))}
  // (rounding can take it a hair past 1 when nothing can break: kept to 0 … 1, so "items broken" never shows -0)
  const chance=Math.min(1,Math.max(0,g.slice(from).reduce((a,v)=>a*v,1)));
  const bp=rcPx(REFINE_BLESS,rc),bkp=rcKpPx(REFINE_BLESS,rc);
  const steps=x.map((v,j)=>{const lv=j+1,o=plan[lv],m=rcMove(type,o,lv,brk),e=rcOre(type,o,lv),[id,name,fee]=e,nb=rcBlessN(o,lv);
    return {lv,o,p:m.p,tries:v,id,name,fee,px:rcPx(e,rc),kp:rcKpPx(e,rc),nb,broke:v*m.brk,hi:rcHi(lv)&&!nb&&o[0]==="n"}});
  // per ore (and the Blessings): how many, and its price in zeny or in KP
  const ore={},add=(name,id,px,kp,k)=>{const x=ore[name]=ore[name]||{name,id,px,kp,n:0};x.n+=k};
  steps.forEach(s=>{add(s.name,s.id,s.px,s.kp,s.tries);if(s.nb)add(REFINE_BLESS[1],REFINE_BLESS[0],bp,bkp,s.tries*s.nb)});
  // the ores this plan uses at all (one it never needs, such as the ore below +7 when nothing can break, isn't listed)
  for(const k in ore)if(!(ore[k].n>0))delete ore[k];
  const sum=f=>steps.reduce((a,s)=>a+f(s),0),broke=sum(s=>s.broke),base=rcBase(rc);
  const os=Object.values(ore),fees=sum(s=>s.tries*(s.fee||0)),oreZ=os.reduce((a,o)=>a+(o.px==null?0:o.n*o.px),0),oreKp=os.reduce((a,o)=>a+(o.kp==null?0:o.n*o.kp),0);
  const unpriced=os.filter(o=>o.px==null&&o.kp==null).map(o=>o.name),nofee=steps.some(s=>s.fee==null&&s.tries>0);
  return {steps,plan,tries:sum(s=>s.tries),broke,chance,ore:os,fees,oreZ,oreKp,pieceZ:broke*base,total:fees+oreZ+broke*base,unpriced,nofee,
    ranged:steps.some(s=>s.hi&&s.tries>0)}}
// how many of n items break on average, each with chance c to get there: the k-th breaks when it and every one before it does, so
// (1 − c) + (1 − c)² + … + (1 − c)^n
const rcHaveBroke=(c,n)=>{let s=0,q=1;for(let k=0;k<n;k++){q*=Math.max(0,1-c);s+=q}return s};
// what the refines add: the build simulator's table (data/refine.js) for the gear picked, else for the type
const rcGain=rc=>{const x=rcGear(rc),at=r=>r<1?[0,0,0]:x?BUILD.refineAt(x.it,r):(REFINE[rc.type]||[])[r-1]||[0,0,0];
  const a=at(rc.from),b=at(rc.to),d=b.map((v,i)=>v-a[i]);
  return rc.type==="armor"?`DEF +${d[2]}`:`ATK +${d[0]}${d[1]?` · MATK +${d[1]}`:""}`};
// numbers: small ones with decimals, then whole, then short (1.2 million, 3.4 billion …) once they're too long to read
const rcBig=v=>{for(const [d,w] of [[1e15,"quadrillion"],[1e12,"trillion"],[1e9,"billion"]])if(v>=d)return `${+(v/d).toPrecision(3)} ${w}`;return fmtN(v)};
const rcN=v=>!isFinite(v)?"–":v<10?v.toFixed(2).replace(/\.?0+$/,""):v<1000?v.toFixed(1).replace(/\.0$/,""):rcBig(v);
const rcZ=v=>!isFinite(v)?"–":rcBig(v);
const rcPct=v=>v>=.9995?"100%":v>=.1?`${(v*100).toFixed(0)}%`:v>=.001?`${+(v*100).toPrecision(2)}%`:`${+(v*100).toPrecision(2)}%`;
// a number from the two ends of the range (a: a Carnium / Bradium failure always goes down 3, b: it always breaks): one when they agree
const rcRg=(a,b,f)=>{const lo=Math.min(a,b),hi=Math.max(a,b);return hi-lo<=1e-9*Math.max(1,hi)||f(lo)===f(hi)?f(hi):`${f(lo)} – ${f(hi)}`};
// the ores (and Blessings) this climb can use, for the price boxes: those to +10 when a failure can take the item below +10 (it starts
// there, HD ore takes +10 to +9, Carnium / Bradium take 3 off up to +12); Blessings when a try they work for is in it and the plan may use
// them (Cheapest, or a plan or your own picks with some)
const rcLowFrom=()=>rcFuture(REFINE_ORE_HI.armor.n)?REFINE_HI_FROM:REFINE_HI_FROM+REFINE_HI_DROP-1;
function rcEntries(rc){const out=rc.from<=rcLowFrom()?[...Object.values(REFINE_ORE[rc.type])]:[];
  if(rc.to>REFINE_HI_FROM)out.push(...Object.values(REFINE_ORE_HI[rc.type]).filter(e=>!rcFuture(e)));
  const blessUse=rc.plan==="best"||rc.plan==="safe"||(rc.plan==="custom"?Object.values(rc.steps).some(s=>/b$/.test(s)):rc.plan.endsWith("b"));
  if(blessUse&&Object.keys(REFINE_BLESS_N).some(lv=>lv>rc.from&&lv<=rc.to))out.push(REFINE_BLESS);
  return out}
let RC_PX_TYPE="",RC_PX_OF=null;   // the price boxes' key, and the settings object they were drawn from
// the price boxes, for the ores the climb can use and a replacement item: drawn again when they or the gear picked change. Each box is
// the item's icon and name over its price, with its unit after it: z, or a z | KP switch for the ones the KP shop sells. Then the items
// you have and the replacement item, apart from the ores. Also drawn again when the settings are replaced (another account, an import),
// so the boxes never show the old values
function rcPxRow(rc){const es=rcEntries(rc),x=rcGear(rc),kps=es.map(e=>rcPaysKp(e,rc)),k=rc.type+"|"+rc.slot+"|"+rc.from+"|"+es.map(e=>e[1]).join()+"|"+kps.join();
  if(RC_PX_TYPE===k&&RC_PX_OF===rc)return;RC_PX_TYPE=k;RC_PX_OF=rc;
  const bk=rcBlessKp(),bkNote=e=>e===REFINE_BLESS&&bk?`: its 10 Zelstar${bk.unpaid.length?`, not its ${bk.unpaid.map(([i,n])=>`${n} ${itemName(i)}`).join(", ")}`:""}`:"";
  const unit=u=>`<span class="rcUnit">${u}</span>`;
  $("rcPx").innerHTML=es.map((e,i)=>{const [id,name]=e,kp=kps[i],nm=esc(name),sw=rcKpOk(e)?`<span class="seg rcSeg" role="radiogroup" aria-label="${nm}: pay in">${[["z",false,"Bought with zeny"],["KP",true,`Bought with KP${rcKpDef(e)!=null?` (${fmtN(rcKpDef(e))} KP in the KP shop${esc(bkNote(e))})`:""}`]].map(([l,v,t])=>`<button type="button" role="radio" aria-checked="${kp===v}" data-rckp="${nm}" data-rckpv="${v}" title="${t}">${l}</button>`).join("")}</span>`:unit("z");
    if(kp){const d=rcKpDef(e),v=rc.kpx[name];
      const t=`One ${nm} in KP: empty takes ${d!=null?`the KP shop's price (${fmtN(d)} KP${esc(bkNote(e))})`:"no price (none known: type one)"}`;
      return `<div class="rcPxBox"><div class="rcPxHead" title="${t}">${itemIcon(id,1,"il")}<span>${nm}</span></div><div class="rcPxIn"><input type="number" min="0" step="1" data-rckpx="${nm}" value="${v??""}" placeholder="${d!=null?fmtN(d):"KP"}" title="${t}" aria-label="${nm} in KP">${sw}</div></div>`}
    const d=rcDefPx(e),v=rc.px[name],src=id!=null&&state.prices[id]>0?"your Market price":e[3]!=null?"an NPC's price":"its exchange (30 Blacksmith Blessing Powder, 10 Zelstar) at your Market prices";
    const t=`One ${nm}: empty takes ${d!=null?`${src} (${fmtN(d)} z)`:"no price (none known: type one)"}`;
    return `<div class="rcPxBox"><div class="rcPxHead" title="${t}">${itemIcon(id,1,"il")}<span>${nm}</span></div><div class="rcPxIn"><input type="number" min="0" step="1" data-rcpx="${nm}" value="${v??""}" placeholder="${d!=null?fmtN(d):"price"}" title="${t}" aria-label="${nm} in zeny">${sw}</div></div>`}).join("")
    +`<span class="rcPxBreak" aria-hidden="true"></span>`
    +`<div class="rcPxBox"><div class="rcPxHead" title="How many of the item you have at +${rc.from}: the chance at least one of them reaches +${rc.to} before a failure destroys them all"><span>Items you have (+${rc.from})</span></div><div class="rcPxIn"><input type="number" min="1" step="1" id="rcHave" value="${rc.have}" aria-label="Items you have at +${rc.from}">${unit("×")}</div></div>`
    +`<div class="rcPxBox"><div class="rcPxHead" title="Another copy of the item already at +${rc.from} (bought from a player), bought each time a failure destroys yours to go on from there: empty is ${rcDefBase(rc)!=null?"your Market price for it":"0"}"><span>Replacement item (+${rc.from})</span></div><div class="rcPxIn"><input type="number" min="0" step="1" id="rcBase" value="${rc.base??""}" placeholder="${rcDefBase(rc)!=null?fmtN(rcDefBase(rc)):"0"}" aria-label="Replacement item (+${rc.from}) price">${unit("z")}</div></div>`}
// a try's pick, as words: the ore, and the Blessings with it
const rcPickName=(type,s,lv)=>{const nb=rcBlessN(s,lv);return rcOre(type,s,lv)[1]+(nb?` + ${nb} Blessing${nb>1?"s":""}`:"")};
function renderRefCalc(){const rc=state.refcalc,b=buildOf(C()),x=rcGear(rc);
  // your gear, the pieces that refine (weapons, armor, shields, headgear, garments, shoes: not accessories or ammo)
  $("rcSlot").innerHTML=`<option value="">Any piece</option>`+BUILD.SLOTS.filter(s=>!/^acc|ammo/.test(s.k)).map(s=>{const g=(b.gear||{})[s.k],it=g&&g.id&&BUILD.item(g.id);
    return it?`<option value="${s.k}">${esc(s.label)}: ${g.refine?`+${g.refine} `:""}${esc(it.name)}</option>`:""}).join("");
  $("rcSlot").value=x?rc.slot:"";$("rcType").value=rc.type;$("rcFrom").value=rc.from;$("rcTo").value=rc.to;$("rcPlan").value=rc.plan;
  rcPxRow(rc);
  if(RC_ITEMS!==String(!rcFuture(REFINE_ORE_HI.armor.n))){RC_ITEMS=String(!rcFuture(REFINE_ORE_HI.armor.n));$("rcItems").tBodies[0].innerHTML=rcItemsHtml();const [h,b]=rcRatesHtml();$("rcRates").tHead.innerHTML=h;$("rcRates").tBodies[0].innerHTML=b;const [eh,eb]=rcEffectsHtml();$("rcEffects").tHead.innerHTML=eh;$("rcEffects").tBodies[0].innerHTML=eb}
  const plan=rcPlan(rc),r=rcCalc(rc,plan,1),lo=rcCalc(rc,plan,0);if(!r||!lo){$("rcTiles").innerHTML="";$("rcRows").innerHTML="";$("rcNote").textContent="";return}
  // no price for the replacement item (none typed, no Market price) while something can break: the zeny leaves them out, so it's "≥"
  const noBase=rc.base==null&&rcDefBase(rc)==null&&r.broke>0;
  const rg=(f,g)=>rcRg(f(lo),f(r),g),ge=r.unpriced.length||r.nofee||noBase?"≥ ":"";
  const tile=(k,v,s)=>infoTile(k,v,s);
  $("rcTiles").innerHTML=tile("Tries",rg(q=>q.tries,rcN),`${r.nofee?"≥ ":""}${rg(q=>q.fees,rcZ)} z in the Blacksmith's fees`)
    // the chance at least one of the items you have gets there: each goes on until it reaches To or is destroyed
    +tile(`Chance to reach +${rc.to}`,rg(q=>1-Math.pow(1-q.chance,rc.have),rcPct),`with ${fmtN(rc.have)} item${rc.have>1?"s":""} at +${rc.from}${rc.have>1?`, each one ${rg(q=>q.chance,rcPct)}`:""}`)
    // of the items you have, how many break on average: each goes on until it gets there or breaks, and you stop once one gets there
    +tile("Avg. items broken",rg(q=>rcHaveBroke(q.chance,rc.have),rcN),"")
    +tile("Zeny",`${ge}${rg(q=>q.total,rcZ)}`,`fees ${r.nofee?"≥ ":""}${rg(q=>q.fees,rcZ)} · ore ${r.unpriced.length?r.oreZ?`≥ ${rg(q=>q.oreZ,rcZ)}`:"?":rg(q=>q.oreZ,rcZ)}${r.broke>0?` · replacement items ${noBase?"?":rg(q=>q.pieceZ,rcZ)} (${rg(q=>q.broke,rcN)} bought until one gets there)`:""}`)
    +(r.oreKp>0?tile("KP",rg(q=>q.oreKp,rcN),"for the ores bought with KP, not in the zeny"):"")
    // each ore and the Blessings: whole items to buy (the average rounded up), the average and the price under it
    +r.ore.map(o=>{const l=(lo.ore.find(q=>q.name===o.name)||o).n,up=v=>rcN(Math.ceil(v-1e-9)),avg=rcRg(l,o.n,rcN);
      return tile(`${itemIcon(o.id,1,"il")}${infoLink("item",o.id,o.name)}`,rcRg(l,o.n,up),`${avg!==rcRg(l,o.n,up)?`${avg} on average · `:""}${o.px!=null?`${fmtN(o.px)} z each`:o.kp!=null?`${fmtN(o.kp)} KP each`:"no price: type one above"}${rcBlessMats(o,l)}`)}).join("");
  $("rcNote").innerHTML=`${x?`${itemIcon(x.it.id,1,"il")}${infoLink("item",x.it.id,x.it.name)}: `:""}+${rc.from} → +${rc.to} adds ${rcGain(rc)}. On average, counting the pieces a failure destroys${r.steps.some(s=>s.o[0]==="h"&&!s.nb)?" and the refines HD ore loses":""}.`
    +(r.ranged?` <span class="note">A failure with ${esc(REFINE_ORE_HI[rc.type].n[1])} takes 3 off the refine or destroys the piece, and the game doesn't say how often each: the numbers run from always 3 off to always destroyed${rc.plan==="best"||rc.plan==="safe"?" (Cheapest counts it as destroyed)":""}.</span>`:"")
    +(noBase?` <span class="note">No price for the replacement item at +${rc.from}: type one above for the zeny to count it.</span>`:"")
    +(r.nofee?` <span class="note">No Blacksmith's fee is known above +10 (the official guide gives none): it's left out.</span>`:"")
    +(r.unpriced.length?` <span class="bad">No price for ${r.unpriced.map(esc).join(", ")}: type it above${rc.plan==="best"||rc.plan==="safe"?" for Cheapest to weigh it":""}.</span>`:"")
    +(rc.plan==="safe"&&r.broke>0?` <span class="note">No pick keeps the item safe on the tries to ${r.steps.filter(s=>s.broke>0).map(s=>`+${s.lv}`).join(", ")}: Blessings and HD ore start at +7 → +8, and Enriched ore stops being 100% sooner, so those take the ore least likely to destroy it.</span>`:"")
    +((rc.plan==="best"||rc.plan==="safe")&&rcEntries(rc).some(e=>e[1]!==REFINE_ORE[rc.type].n[1]&&e[1]!==REFINE_ORE_HI[rc.type].n[1]&&rcVal(e,rc)==null)?` <span class="note">Cheapest only weighs the ores and Blessings it has a price for.</span>`:"");
  const bp=rcPx(REFINE_BLESS,rc),bkp=rcKpPx(REFINE_BLESS,rc);
  // each try's cost: the fee and the ores bought with zeny, plus those bought with KP
  // the tries below From are hidden: they only come after a failure drops the item below From (a destroyed one is replaced by one bought
  // at From), so they're one row with
  // their tries and cost, which opens them (RC_BELOW); none at all when no failure can send it there
  const cost=(s,l)=>{const each=(s.fee||0)+(s.px||0)+s.nb*(bp||0),eachKp=(s.kp||0)+s.nb*(bkp||0),unk=s.fee==null||(s.px==null&&s.kp==null)||(s.nb&&bp==null&&bkp==null);
    return {lo:l.tries*each,hi:s.tries*each,klo:l.tries*eachKp,khi:s.tries*eachKp,unk}};
  const below=r.steps.slice(0,rc.from),bl=lo.steps.slice(0,rc.from),btries=[bl,below].map(a=>a.reduce((t,s)=>t+s.tries,0));
  const bc=below.map((s,i)=>cost(s,bl[i])),sum=k=>bc.reduce((t,c)=>t+c[k],0);
  const head=rc.from&&Math.max(...btries)>1e-9?`<tr class="muted rcBelow"><td class="mono">+0 → +${rc.from}</td><td class="l" colspan="3">After a failure drops it below +${rc.from} <button type="button" class="small" id="rcBelowBtn" aria-expanded="${RC_BELOW}">${RC_BELOW?"Hide":"Show"} these tries</button></td>
      <td>${rcRg(btries[0],btries[1],rcN)}</td><td>${bc.some(c=>c.unk)?"≥ ":""}${rcRg(sum("lo"),sum("hi"),rcZ)}${sum("khi")?` + ${rcRg(sum("klo"),sum("khi"),rcN)} KP`:""}</td></tr>`:"";
  $("rcRows").innerHTML=head+r.steps.map((s,i)=>{const ok=rcOpts(rc.type,s.lv),before=s.lv<=rc.from,l=lo.steps[i],each=(s.fee||0)+(s.px||0)+s.nb*(bp||0),
      eachKp=(s.kp||0)+s.nb*(bkp||0),unk=s.fee==null||(s.px==null&&s.kp==null)||(s.nb&&bp==null&&bkp==null);
    if(before&&!(head&&RC_BELOW))return "";
    return `<tr class="${before?"muted":""}"${before?' title="Only after a failure drops the item below +${rc.from}: it climbs back from there"':""}><td class="mono">+${s.lv-1} → +${s.lv}</td>
      <td class="l"><span class="rcPick">${itemIcon(s.id,1,"il")}<select data-rcstep="${s.lv}" aria-label="Ore for the try to +${s.lv}">${(ok.some(o=>o.endsWith("b"))?rcOptgroups(ok.map(o=>[o]),([o])=>`<option value="${o}"${o===s.o?" selected":""}>${esc(rcPickName(rc.type,o,s.lv))}</option>`):ok.map(o=>`<option value="${o}"${o===s.o?" selected":""}>${esc(rcPickName(rc.type,o,s.lv))}</option>`).join(""))}</select>${s.nb?itemIcon(REFINE_BLESS[0],1,"il"):""}</span></td>
      <td>${rcPct(s.p)}</td><td class="l">${s.nb?`stays at +${s.lv-1}`:s.o[0]==="h"?`back to +${s.lv-2}`:s.hi?`back to +${Math.max(0,s.lv-1-REFINE_HI_DROP)} <span class="bad">or destroyed</span>`:'<span class="bad">destroyed</span>'}</td>
      <td>${rcRg(l.tries,s.tries,rcN)}</td><td>${unk?"≥ ":""}${rcRg(l.tries*each,s.tries*each,rcZ)}${eachKp?` + ${rcRg(l.tries*eachKp,s.tries*eachKp,rcN)} KP`:""}</td></tr>`}).join("")}
// Refine items: every ore and the Blacksmith Blessing, where it comes from, the gear and tries each is for, its rate, the fee and what a
// failure does, in order of level (drawn once)
function rcItemsHtml(){const rows=new Map(),G={armor:"Armor",weapon_lv1:"Lv 1",weapon_lv2:"Lv 2",weapon_lv3:"Lv 3",weapon_lv4:"Lv 4"};
  const add=(e,o,k,hi)=>{const r=rows.get(e[1])||{e,o,hi,g:[]};r.g.push(k);rows.set(e[1],r)};
  for(const [k,t] of Object.entries(REFINE_ORE))for(const [o,e] of Object.entries(t))add(e,o,k,false);
  for(const [k,t] of Object.entries(REFINE_ORE_HI))for(const [o,e] of Object.entries(t))if(!rcFuture(e))add(e,o,k,true);
  const gear=g=>g.includes("armor")?"Armor":`${g.length===4?"Weapons":`Weapon ${g.map(k=>G[k]).join(", ").replace("Lv 3, Lv 4","Lv 3–4")}`}`;
  const src=([id,,,npc])=>[REFINE_SRC[id],npc!=null?`Town Blacksmith sells it, ${fmtN(npc)} z`:"",REFINE_KP[id]!=null?`KP shop, ${fmtN(REFINE_KP[id])} KP (${fmtN(REFINE_KP[id]*10)} KP for 10)`:""].filter(Boolean).join(" · ")||"–";
  const row=(e,f,tries,rate,fail,from=src(e))=>`<tr><td class="l"><span class="rcPick">${itemIcon(e[0],1,"il")}${infoLink("item",e[0],e[1])}</span></td><td class="l">${from}</td><td class="l">${f}</td><td class="l">${tries}</td><td class="l">${rate}</td><td>${e[2]>0?`${fmtN(e[2])} z`:"–"}</td><td class="l">${fail}</td></tr>`;
  // by level: the ores to +10 (normal, Enriched, then HD from +7), then those to +20 (normal, then HD); within each, weapons by level, armor last
  const tier=({o,hi})=>(hi?3:0)+({n:0,e:1,h:hi?1:2})[o],lvl=({g})=>g.includes("armor")?9:Math.min(...g.map(k=>+k.slice(-1)));
  return [...rows.values()].sort((a,b)=>tier(a)-tier(b)||lvl(a)-lvl(b)).map(({e,o,hi,g})=>row(e,gear(g),hi?"+10 → +11 to +19 → +20":o==="h"?"+7 → +8 to +9 → +10":"+0 → +1 to +9 → +10",
      o==="n"||hi?"Normal":"Special",
      o==="h"?"Refine −1":hi?`Refine −${REFINE_HI_DROP} or <span class="bad">destroyed</span>`:'<span class="bad">Destroyed</span>'))
    .join("")+row(REFINE_BLESS,"–","+7 → +8 to +13 → +14 ("+Object.entries(REFINE_BLESS_N).map(([lv,n])=>`${n} to +${lv}`).join(", ")+")","–",
      "Keeps the refine",rcBlessFrom())}
// where a Blessing comes from: "Exchange", opening the Blessing's item card (which has Yakt's exchange)
const rcBlessFrom=()=>infoLink("item",REFINE_BLESS[0],"Exchange");
// every success rate, +1 to +20: Normal and Special (Enriched and HD ore) for each kind of gear; above +10 there's no Special ore, so its
// column repeats Normal, greyed
function rcRatesHtml(){const ks=RC_TYPES.map(([k])=>k);
  const head=`<tr><th class="l" rowspan="2">Try to</th>${RC_TYPES.map(([,name])=>`<th colspan="2">${esc(name)}</th>`).join("")}</tr><tr>${ks.map(()=>`<th>Normal</th><th>Special</th>`).join("")}</tr>`;
  let body="";for(let lv=1;lv<=RC_MAX;lv++)body+=`<tr><td class="l">+${lv}</td>${ks.map(k=>{const n=REFINE_RATES[k].n[lv-1],e=REFINE_RATES[k].e[lv-1];
    return `<td>${n}%</td><td${e==null?' class="note" title="No Special ore above +10: the Normal rate"':""}>${e??n}%</td>`}).join("")}</tr>`;
  return [head,body]}
// what each refine gives, +1 to +20 (the official guide): armor DEF, each weapon level's ATK and MATK, and the random extra ATK and MATK
// above a weapon's safe refine (1 up to the number shown)
function rcEffectsHtml(){const W=["weapon_lv1","weapon_lv2","weapon_lv3","weapon_lv4"],nm=k=>RC_TYPES.find(([t])=>t===k)[1].replace("Weapon ","");
  const head=`<tr><th class="l" rowspan="2">Refine</th><th rowspan="2" title="DEF the refine gives armor">Armor DEF</th><th colspan="4" title="ATK and MATK the refine gives a weapon">Weapon ATK / MATK</th><th colspan="4" title="A random extra ATK and MATK above the weapon's safe refine: at least 1, at most the number shown">Extra ATK / MATK (random)</th></tr><tr>${W.map(k=>`<th>${nm(k)}</th>`).join("")}${W.map(k=>`<th>${nm(k)}</th>`).join("")}</tr>`;
  let body="";for(let lv=1;lv<=RC_MAX;lv++){const over=k=>{const [f,st]=REFINE_OVER[k];return lv>=f?`1–${(lv-f+1)*st}`:'<span class="note">–</span>'};
    body+=`<tr><td class="l">+${lv}</td><td>+${REFINE.armor[lv-1][2]}</td>${W.map(k=>`<td>+${REFINE[k][lv-1][0]}</td>`).join("")}${W.map(k=>`<td>${over(k)}</td>`).join("")}</tr>`}
  return [head,body]}
let RC_BELOW=false;   // the tries below From shown (the table's Show these tries)
let RC_ITEMS="";   // the Refine items table's Future content setting when drawn ("" not yet)
// a refine from a piece of your gear (its slot): its type, refine, and the next refine up as the target
function openRefCalc(slot){const rc=state.refcalc,g=(buildOf(C()).gear||{})[slot],it=g&&g.id&&BUILD.item(g.id);if(!it)return;
  const from=Math.min(RC_MAX-1,Math.max(0,Math.round(num(g.refine))));
  Object.assign(rc,{slot,type:rcTypeOf(it),from,to:Math.max(from+1,Math.min(RC_MAX,rc.to)),base:null});save()}
(function setupRefCalc(){
  $("rcType").innerHTML=RC_TYPES.map(([k,n])=>`<option value="${k}">${n}</option>`).join("");
  $("rcFrom").innerHTML=Array.from({length:RC_MAX},(_,i)=>`<option value="${i}">+${i}</option>`).join("");
  $("rcTo").innerHTML=Array.from({length:RC_MAX},(_,i)=>`<option value="${i+1}">+${i+1}</option>`).join("");
  $("rcPlan").innerHTML=rcOptgroups(RC_PLANS,([k,n])=>`<option value="${k}">${n}</option>`);
  const card=$("refCalcCard");
  card.addEventListener("change",e=>{const t=e.target,rc=state.refcalc;
    if(t.id==="rcSlot"){if(t.value)openRefCalc(t.value);else{rc.slot="";rc.base=null;save()}}
    else if(t.id==="rcType"){rc.type=t.value;rc.slot="";rc.base=null}
    else if(t.id==="rcFrom"){rc.from=+t.value;if(rc.to<=rc.from)rc.to=rc.from+1}
    else if(t.id==="rcTo"){rc.to=+t.value;if(rc.from>=rc.to)rc.from=rc.to-1}
    else if(t.id==="rcPlan"){if(t.value==="custom")rc.steps={...rcPlan(rc)};rc.plan=t.value}
    // picking one try's ore: the plan becomes your own, starting from what it was
    else if(t.dataset.rcstep){const p=rcPlan(rc);p[+t.dataset.rcstep]=t.value;rc.steps=p;rc.plan="custom"}
    else return;
    save();renderRefCalc()});
  // an ore's z | KP switch, and the table's Show these tries
  card.addEventListener("click",e=>{if(e.target.closest("#rcBelowBtn")){RC_BELOW=!RC_BELOW;renderRefCalc();return}
    const t=e.target.closest("[data-rckpv]");if(!t)return;state.refcalc.kp[t.dataset.rckp]=t.dataset.rckpv==="true";save();renderRefCalc()});
  card.addEventListener("input",e=>{const t=e.target,rc=state.refcalc,v=t.value.trim()===""?null:Math.max(0,Math.round(num(t.value)));
    if(t.dataset.rcpx!=null){if(v==null)delete rc.px[t.dataset.rcpx];else rc.px[t.dataset.rcpx]=v}
    else if(t.dataset.rckpx!=null){if(v==null)delete rc.kpx[t.dataset.rckpx];else rc.kpx[t.dataset.rckpx]=v}
    else if(t.id==="rcBase")rc.base=v;
    else if(t.id==="rcHave"){if(v==null||v<1)return;rc.have=Math.min(9999,v)}else return;
    save();renderRefCalc()});
})();
