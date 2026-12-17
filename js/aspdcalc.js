// ---- the ASPD tab (Simulators): a flat ASPD bonus against an After Attack Delay cut (ASPD %), in attacks a second, worked out
// the planner's way (build.js): ASPD = floor(ASPD1 + (195 − ASPD1) × ASPD % + flat ASPD), capped at 190, or 193 from base Lv 100
// (BUILD.aspdCap), and 1000 / ((200 − ASPD) × 20) attacks a second (atkPerSec in model.js). The boxes are kept in this browser
// (KEY_ASPDCALC), not in the account: an empty ASPD box and Base Lv 100 switch follow the character in use ----
const KEY_ASPDCALC="rozero-farm-planner-aspdcalc";
const ASC={aspd:null,flat:1,pct:7,lv100:null};
try{Object.assign(ASC,JSON.parse(localStorage.getItem(KEY_ASPDCALC)||"{}"))}catch(e){}
const acSave=()=>{try{localStorage.setItem(KEY_ASPDCALC,JSON.stringify(ASC))}catch(e){}};
const ASC_MIN=100;
const acMineLv100=()=>num(C().baseLv)>=100;
const acLv100=()=>ASC.lv100??acMineLv100();
const acCap=()=>BUILD.aspdCap(acLv100()?100:1);
// the ASPD with a flat bonus f and an ASPD % (After Attack Delay −) p on top of ASPD a, as build.js does it
const acAspd=(a,f,p)=>Math.min(acCap(),Math.floor(a+(195-a)*p/100+f+1e-9));
const acAps=v=>1000/((200-v)*20);
const acPts=[];
function renderAspdCalc(){if(!$("aspdCard"))return;
  const cap=acCap(),mine=Math.min(cap,aspdEff()),a=Math.max(ASC_MIN,Math.min(cap,ASC.aspd??mine)),f=ASC.flat,p=ASC.pct;
  const box=(id,v,ph)=>{const el=$(id);if(ph!=null)el.placeholder=ph;el.max=id==="asA"?cap:el.max;if(document.activeElement!==el)el.value=v??""};
  box("asA",ASC.aspd,mine);box("asF",f);box("asP",p);
  $("asLv").checked=acLv100();$("asCap").textContent=`cap ${cap}`;
  const opts=[["none","No bonus",acAspd(a,0,0)],["flat",`+${f} ASPD`,acAspd(a,f,0)],["pct",`−${p}% delay`,acAspd(a,0,p)],["both","Both",acAspd(a,f,p)]];
  const b=acAps(opts[0][2]),gain=v=>{const g=(acAps(v)/b-1)*100;return g>0?`+${g.toFixed(1)}% attacks`:"no gain"};
  $("asTiles").innerHTML=opts.map(([k,n,v],i)=>infoTile(`<span class="asKey ${k}"></span>${n}`,`${acAps(v).toFixed(2)} / s`,
    `ASPD ${v}${v>=cap?" (cap)":""} · ${(1/acAps(v)).toFixed(2)} s an attack${i?` · ${gain(v)}`:""}`)).join("");
  // which wins, and the ASPD where the two give the same: (195 − ASPD) × p% = f, so ASPD = 195 − 100 f / p (before rounding down)
  const vf=opts[1][2],vp=opts[2][2],tie=p>0&&f>0?195-100*f/p:null;
  let t=vf===vp?`At ASPD ${a} both come to ASPD ${vf}.`
    :`<b>${vp>vf?`−${p}% delay`:`+${f} ASPD`}</b> wins at ASPD ${a}: ${(Math.abs(acAps(vp)-acAps(vf))/Math.min(acAps(vp),acAps(vf))*100).toFixed(1)}% more attacks.`;
  if(f>0&&p===0)t+=" The delay cut is 0%.";
  else if(p>0&&f===0)t+=" The flat bonus is 0.";
  else if(tie!=null)t+=tie<=ASC_MIN?` The flat bonus wins at every ASPD from ${ASC_MIN}.`:tie>=cap?` The delay cut wins at every ASPD up to the cap.`
    :` They're about even near ASPD ${+tie.toFixed(1)}: below it the delay cut wins, above it the flat bonus.`;
  if(opts[3][2]>=cap&&a<cap)t+=` With both you reach the cap of ${cap}.`;
  $("asVerdict").innerHTML=t;
  aspdChart(a,f,p,cap);
  // every ASPD from 150 (or yours, lower) to the cap
  const lo=Math.min(150,a),rows=[];for(let v=cap;v>=lo;v--)rows.push(v);
  $("asRows").innerHTML=rows.map(v=>`<tr${v===a?' class="sel"':""}><td>${v}${v===a?' <span class="pill">yours</span>':""}${v===cap?' <span class="pill">cap</span>':""}</td><td><b>${acAps(v).toFixed(2)}</b></td><td>${(1/acAps(v)).toFixed(2)} s</td><td>${fmtN(acAps(v)*60)}</td></tr>`).join("");
  acSave()}
// attacks a second at every ASPD, with no bonus, the flat bonus and the delay cut; a dashed line at your ASPD
function aspdChart(a,f,p,cap){const svg=$("asChart");if(!svg)return;
  const W=chartW(svg),H=W<600?260:320,pl=44,pr=18,pt=16,pb=34,x0=Math.max(100,Math.min(140,a-10)),x1=cap;svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const S=[["none","No bonus",v=>acAspd(v,0,0)],["flat",`+${f} ASPD`,v=>acAspd(v,f,0)],["pct",`−${p}% delay`,v=>acAspd(v,0,p)]];
  const ymax=Math.max(1,Math.ceil(acAps(cap)+.5)),X=v=>pl+(v-x0)/(x1-x0)*(W-pl-pr),Y=v=>pt+(1-v/ymax)*(H-pt-pb);
  let g="";const xs=W<600?10:5;
  for(let v=Math.ceil(x0/xs)*xs;v<=x1;v+=xs)g+=`<text x="${X(v)}" y="${H-12}" text-anchor="middle">${v}</text>`;
  for(let y=0;y<=ymax;y++)g+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--grid)" stroke-dasharray="4 4"/><text x="${pl-8}" y="${Y(y)+4}" text-anchor="end">${y}</text>`;
  g+=`<text x="${pl+6}" y="${pt+12}" style="fill:var(--fg)">attacks / s</text>`;
  g+=`<line x1="${X(a)}" x2="${X(a)}" y1="${pt}" y2="${H-pb}" stroke="var(--fg)" stroke-dasharray="3 4"/>`;
  acPts.length=0;
  for(let v=x0;v<=x1;v++)acPts.push({v,x:X(v),y:S.map(([,,fn])=>Y(acAps(fn(v))))});
  S.forEach(([k,,fn],i)=>{const pts=acPts.map((q,j)=>`${q.x.toFixed(1)},${q.y[i].toFixed(1)}`).join(" ");
    g+=`<polyline class="asLine ${k}" points="${pts}" fill="none" stroke-width="${i?2.5:2}" stroke-linejoin="round"${i?"":' stroke-dasharray="5 4"'}/>`});
  S.forEach(([k,,fn])=>g+=`<circle class="asDot ${k}" cx="${X(a)}" cy="${Y(acAps(fn(a)))}" r="4.5" stroke="var(--surface)" stroke-width="2"/>`);
  // the legend over the chart (the three lines run close together, so names on the lines would overlap)
  $("asLegend").innerHTML=S.map(([k,n])=>`<span><span class="asKey ${k}"></span>${esc(n)}</span>`).join("")+`<span><span class="asKey you"></span>your ASPD (${a})</span>`;
  g+=`<line id="asHair" y1="${pt}" y2="${H-pb}" stroke="var(--muted)" stroke-dasharray="3 3" visibility="hidden"/>`;
  svg.innerHTML=g;svg.dataset.names=JSON.stringify(S.map(([k,n])=>[k,n]))}
(function setupAspdCalc(){if(!$("aspdCard"))return;
  const ids={asA:"aspd",asF:"flat",asP:"pct"},lim={asF:[0,99],asP:[0,100]};
  $("aspdCard").addEventListener("input",e=>{const k=ids[e.target.id];if(!k)return;const v=e.target.value.trim();
    if(v===""||!isFinite(+v)){ASC[k]=k==="aspd"?null:0}else{const [lo,hi]=lim[e.target.id]||[ASC_MIN,acCap()];ASC[k]=Math.max(lo,Math.min(hi,Math.round(+v)))}
    renderAspdCalc()});
  $("asLv").addEventListener("change",e=>{ASC.lv100=e.target.checked===acMineLv100()?null:e.target.checked;renderAspdCalc()});
  $("asMine").addEventListener("click",()=>{ASC.aspd=ASC.lv100=null;renderAspdCalc()});
  // hover: the ASPD under the pointer and each line's attacks a second
  const svg=$("asChart"),tip=$("asTip"),hide=()=>{tip.hidden=true;const h=$("asHair");if(h)h.setAttribute("visibility","hidden")};
  svg.addEventListener("pointermove",e=>{if(!acPts.length)return;const r=svg.getBoundingClientRect(),k=r.width/svg.viewBox.baseVal.width,px=(e.clientX-r.left)/k;
    const q=acPts.reduce((a,b)=>Math.abs(b.x-px)<Math.abs(a.x-px)?b:a),h=$("asHair"),names=JSON.parse(svg.dataset.names||"[]"),f=ASC.flat,p=ASC.pct;
    h.setAttribute("x1",q.x);h.setAttribute("x2",q.x);h.setAttribute("visibility","visible");
    const vs=[acAspd(q.v,0,0),acAspd(q.v,f,0),acAspd(q.v,0,p)];
    tip.innerHTML=`<b>ASPD ${q.v}</b>`+names.map(([k,n],i)=>`<div><span class="asKey ${k}"></span>${esc(n)}: ${acAps(vs[i]).toFixed(2)} / s <span class="muted">(ASPD ${vs[i]})</span></div>`).join("");
    tip.hidden=false;const w=tip.offsetWidth/2;tip.style.left=Math.min(Math.max(q.x*k,w),r.width-w)+"px";tip.style.top=Math.min(...q.y)*k+"px"});
  svg.addEventListener("pointerleave",hide);
  let w=typeof innerWidth==="number"?innerWidth:0,t=0;
  addEventListener("resize",()=>{clearTimeout(t);t=setTimeout(()=>{if(Math.abs(innerWidth-w)<40)return;w=innerWidth;if(!$("aspdCard").hidden)renderAspdCalc()},150)});
})();
