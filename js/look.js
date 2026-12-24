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
  // costumes the client draws as an effect (Gift of Snow), and a garment that's drawn as headgear is (Shield of Scorn), over the rest
  const effects=[...new Set(["upper","middle","lower","garment"].map(k=>look(cos[k])).filter(x=>x&&x[0]==="e").map(x=>x[1]))];
  // a two-handed weapon is in the shield's slot too: no shield then
  const wp=look(gear.weapon),sh=gear.shield!==gear.weapon&&look(gear.shield);
  return {head:["lower","upper","middle"].map(shown).map(look).concat([r]).filter(x=>x&&x[0]==="h").map(x=>x[1]),effects,robe:r&&r[0]==="r"?r[1]:null,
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
