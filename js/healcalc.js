// ---- the Heal & potions tab (Simulators): Heal at every level and the Vitata Card's Heal Lv1, and every HP / SP item, for the character
// in use. The numbers come from the model's own functions (healAt, vitataHeal, potCalc in model.js), the ones the farming numbers use.
// The try boxes (HC) live only in this page: they change nothing saved, and a reload empties them ----
const HC={baseLv:null,int:null,matk:null,stat:false,vit:null,int2:null,sort:"per"};
const HC_BOX={hcBl:"baseLv",hcInt:"int",hcMatk:"matk",pcVit:"vit",pcInt:"int2"};
// Heal's top level, from the skill data (10)
const HEAL_MAX=(()=>{for(const j in SKILLS)for(const t of SKILLS[j])for(const s of t.skills)if(s.slug==="heal")return s.lv.length;return 10})();
const hcTry=()=>({baseLv:HC.baseLv,int:HC.int,matk:HC.matk});
const signPct=v=>`${v<0?"−":"+"}${+Math.abs(v).toFixed(2)}%`;
function renderHealCalc(){if(!$("healCard"))return;const c=C(),mine={hcBl:num(c.baseLv),hcInt:statVal(c,"int")||0,hcMatk:matkOf(),pcVit:statVal(c,"vit")||0,pcInt:statVal(c,"int")||0};
  for(const id in HC_BOX){const el=$(id);el.placeholder=mine[id];if(document.activeElement!==el)el.value=HC[HC_BOX[id]]??""}
  // Heal: the bonuses, then every level, then the Vitata Card's
  const recv=healRecvPct(),cons=consSum("heal_pct"),gear=num((c.bx||{}).healRecv),pow=healPowPct(),spMul=healSpMul(),lv=skLv(c,"heal");
  $("hcTiles").innerHTML=infoTile("Heal received",signPct(recv),`consumables and buffs ${signPct(cons)} · gear ${signPct(gear)}`)
    +infoTile("Heal power",signPct(pow),"gear: Recovery Skill Stone, the Heal Amount affix")
    +infoTile("SP cost",`× ${+spMul.toFixed(3)}`,"SP cost cuts, and gear's Heal lines (Job Essences)");
  const o=hcTry();
  const row=(label,h,sel,sub)=>`<tr${sel?' class="sel"':""}><td class="name">${label}${sub?`<div class="note">${sub}</div>`:""}</td><td>${h.base!=null?fmtN(h.base):"–"}</td><td><b>${fmtN(h.hp)}</b></td><td>${+h.sp.toFixed(1)}</td><td>${h.per==null?"n/a":fmtSig(h.per)}</td></tr>`;
  const v=vitataHeal();
  $("hcRows").innerHTML=Array.from({length:HEAL_MAX},(_,i)=>{const h=healAt(i+1,o);return row(`Lv ${i+1}${i+1===lv?' <span class="pill">yours</span>':""}`,h,i+1===lv)}).join("")
    +row(`Vitata Card · Lv 1${v.on?' <span class="pill">in use</span>':""}`,{...v,base:num(CRD().healHp)},false,`the Heal HP box on the Cards card, SP cost +${num(CRD().spBonus)}%`);
  $("hcNote").textContent=lv>0?`${state.job} learned Heal Lv ${lv}: the farming numbers use that row.`
    :v.on?"No Heal learned: the farming numbers use the Vitata Card's row."
    :`${state.job} hasn't learned Heal${skRowOf("heal",1)?"":" (it isn't in this job's tree)"}: any job can cast Lv 1 with a Vitata Card.`;
  // potions: the bonuses, then the HP items and the SP items, best first
  $("pcStat").checked=HC.stat;$("pcSort").value=HC.sort;$("pcVit").disabled=$("pcInt").disabled=!HC.stat;
  const bon=k=>{const parts=recBonus(k).filter(([n])=>n!=="Potion Research"),t=parts.reduce((a,[,x])=>a+x,0);
    return `${k.toUpperCase()} items ${signPct(t)} <span class="muted">(${parts.map(([n,x])=>`${n} ${signPct(x)}`).join(", ")})</span>`};
  const pr=skLv(c,"potion-research");
  $("pcBonus").innerHTML=`${bon("hp")}${pr?` · potions ${signPct(5*pr)} more from Potion Research Lv ${pr}`:""} · ${bon("sp")}`
    +(HC.stat?` · with VIT ${HC.vit??mine.pcVit} and INT ${HC.int2??mine.pcInt}: ${signPct(2*(HC.vit??mine.pcVit))} on HP items, ${signPct(2*(HC.int2??mine.pcInt))} on SP items`:"");
  const used={hp:recPick("hp"),sp:recPick("sp")};
  for(const k of ["hp","sp"]){const U=k.toUpperCase(),rows=potCalc(k,{stat:HC.stat,vit:HC.vit,int:HC.int2,sort:HC.sort});
    $(k==="hp"?"pcHpRows":"pcSpRows").innerHTML=rows.map(x=>{const use=used[k]&&used[k].id===x.id,more=Math.abs((x.min+x.max)/2-x.avg)>1e-9;
      // the item's own amount under the total: its range, or what it is before your bonuses
      const base=x.pct!=null?`${x.pct}% of Max ${U}`:x.min!==x.max||more?`${x.min===x.max?fmtN(x.min):`${fmtN(x.min)}–${fmtN(x.max)}`}${more?" before bonuses":""}`:"";
      return `<tr${use?' class="sel"':""}><td class="name">${itemIcon(x.id,1,"il")}${infoLink("item",x.id,x.name)}${use?' <span class="pill">in use</span>':""}${x.edited?' <span class="pill" title="you changed it in the Items list on the Farming tab">changed</span>':""}</td>
        <td><b>${x.avg>0?fmtSig(x.avg):"?"}</b>${x.aOk?"":' <span title="not measured in Zero yet: classic RO\'s amount">?</span>'}${base?`<div class="note">${base}</div>`:""}</td>
        <td>${x.price==null?'<span class="muted">no price</span>':`${fmtN(x.price)} <span class="note">${{disc:"Discount",npc:"NPC",player:"market"}[x.src]}</span>`}</td>
        <td>${x.per==null?"n/a":`<b>${fmtSig(x.per)}</b>`}</td><td>${x.perW==null?"–":fmtSig(x.perW)}${x.wOk?"":' <span title="weight not checked in game yet">?</span>'}</td></tr>`}).join("")}}
(function setupHealCalc(){if(!$("healCard"))return;
  const box=el=>{const k=HC_BOX[el.id];if(!k)return false;const v=el.value.trim();HC[k]=v===""||!isFinite(+v)?null:Math.max(0,Math.round(+v));return true};
  ["healCard","potCard"].forEach(id=>$(id).addEventListener("input",e=>{if(box(e.target))renderHealCalc()}));
  $("hcMine").addEventListener("click",()=>{HC.baseLv=HC.int=HC.matk=null;renderHealCalc()});
  $("pcStat").addEventListener("change",e=>{HC.stat=e.target.checked;renderHealCalc()});
  $("pcSort").addEventListener("change",e=>{HC.sort=e.target.value;renderHealCalc()});
})();
