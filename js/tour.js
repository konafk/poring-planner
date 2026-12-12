// ---- the tour: a few steps that each light up one part of the page with a sentence or two (Take the tour on Home, or "tour" in
// Search). A step on another tab opens that tab first, only in this browser tab (showTab's local switch: the saved open tab stays
// as it was), and a folded card it points at is unfolded for the step only (the class, not state.collapsed), so the tour writes
// nothing to the account. At the end you're back on the tab and scroll you started from.
// A first visit (nothing saved, see index.html) gets one offer of it, never the tour itself; KEY_TOUR remembers the offer or the tour ----
const KEY_TOUR="rozero-farm-planner-tour";
const tourSeen=()=>{try{return !!localStorage.getItem(KEY_TOUR)}catch(e){return true}};
const tourMark=v=>{try{if(localStorage.getItem(KEY_TOUR)!=="done")localStorage.setItem(KEY_TOUR,v)}catch(e){}};
let startTour=()=>{};
(function setupTour(){
  const vis=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden";
  // a closed <details> shows its summary only: point at that (opening it would save it open)
  const shownPart=el=>el&&el.tagName==="DETAILS"&&!el.open?el.querySelector(":scope>summary"):el;
  const STEPS=[
    {tab:"home",el:()=>document.querySelector(".homeSearchBar"),title:"Search anything",
      text:"Type a monster, item, map or tab here, or press / on any tab. Enter opens what you pick."},
    {tab:"char",el:()=>shownPart($("basicsPanel")),title:"Your job and level",
      text:"Pick your job, the attack you farm with and your levels. The damage, EXP and zeny numbers everywhere work from these."},
    {tab:"char",el:()=>{const g=$("gsetFold");return vis(g)?g:document.querySelector('#charCard [data-cmode]').parentElement},title:"Build from gear",
      text:"Build from gear works your stats out from the gear table: pick each piece with its refine and cards. Status window takes the numbers from your in-game status window instead."},
    {tab:"track",el:()=>$("farmCard"),title:"Where to farm",
      text:"Every open map ranked by your EXP / min or zeny / hr. Start a session and log your EXP as you farm to see your real pace."},
    {tab:"maps",el:()=>$("mobCard"),title:"Monster info",
      text:"Every monster's stats, drops and spawns, with your kill time against it. Click one for its details."},
    {tab:"char",el:()=>$("backupCard"),title:"Backup & share",
      text:"Your data stays in this browser. Copy a backup to keep it safe or move it to another device, or a share link to show your build."},
    {tab:null,el:()=>document.querySelector(".side .tabs"),title:"Every other tool",
      text:"Equipment, cards, recipes, daily quests and the rest are in these tabs. You can take this tour again from Home."},
  ];
  let at=-1,dir=1,from=null,peeked=[],raf=0,box=null;
  const els={};
  function build(){
    const root=document.createElement("div");root.className="tour";root.hidden=true;
    root.innerHTML=`<div class="tourShade"></div><div class="tourDim"></div><div class="tourHole"></div>
      <section class="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourTitle" aria-describedby="tourText">
        <div class="tourHead"><span class="note" id="tourCount"></span><button type="button" class="iconX" id="tourClose" aria-label="Close the tour" title="Close (Esc)">×</button></div>
        <h2 id="tourTitle"></h2><p id="tourText"></p>
        <div class="bar tourBar"><span class="tourDots" aria-hidden="true"></span><button type="button" id="tourBack">Back</button><button type="button" class="primary" id="tourNext">Next</button></div>
      </section>`;
    document.body.append(root);
    for(const id of["tourCount","tourClose","tourTitle","tourText","tourBack","tourNext"])els[id]=$(id);
    els.root=root;els.hole=root.querySelector(".tourHole");els.dim=root.querySelector(".tourDim");els.card=root.querySelector(".tourCard");els.dots=root.querySelector(".tourDots");
    els.tourBack.addEventListener("click",()=>go(at-1,-1));
    els.tourNext.addEventListener("click",()=>at>=STEPS.length-1?end():go(at+1,1));
    els.tourClose.addEventListener("click",end);
    // the shade takes clicks, so nothing under it changes while the tour is open; a click on it does nothing
    root.querySelector(".tourShade").addEventListener("click",e=>e.stopPropagation());
  }
  const open=()=>!!els.root&&!els.root.hidden;
  // keys while it's open: Esc closes, → / Enter next, ← back, Tab stays in the card. The page's own keys (/, L, Ctrl+K) wait till
  // it's closed; the browser's (scrolling, reload) still work
  addEventListener("keydown",e=>{if(!open())return;e.stopImmediatePropagation();
    const a=document.activeElement,onBtn=a===els.tourBack||a===els.tourClose;
    if(e.key==="Escape")end();
    else if(e.key==="ArrowRight"||e.key==="Enter"&&!onBtn)els.tourNext.click();
    else if(e.key==="ArrowLeft"){if(!els.tourBack.disabled)els.tourBack.click()}
    else if(e.key==="Tab"){const f=[els.tourClose,els.tourBack,els.tourNext].filter(b=>!b.disabled),i=f.indexOf(a);
      const n=i<0?f.length-1:(i+(e.shiftKey?f.length-1:1))%f.length;f[n].focus()}
    else return;// Enter on Back or ×: the button's own click
    e.preventDefault()},true);
  const sheet=()=>matchMedia("(max-width:640px)").matches;
  // the bars that stay at the top of a narrow window (the tabs, then a tab's section links) cover the top of the page: where their
  // bottom is once stuck
  const topBar=()=>{let b=0;
    for(const el of document.querySelectorAll(".side, .secNav")){if(!vis(el))continue;const cs=getComputedStyle(el),r=el.getBoundingClientRect();
      if(cs.position!=="sticky"||r.width<innerWidth*.6)continue;// the sidebar or section links beside the page on a wide screen
      b=Math.max(b,(parseFloat(cs.top)||0)+r.height)}
    return b};
  // what the open step's part has to stay under: nothing when it's in one of those bars (the tabs, on a phone)
  const under=()=>box&&box.closest(".side, .secNav")?0:topBar();
  function unpeek(){peeked.forEach(c=>{const h=c.querySelector("h2[aria-expanded]");c.classList.toggle("collapsed",!!h&&h.getAttribute("aria-expanded")==="false")});peeked=[]}
  function go(i,d){if(i<0)return;unpeek();dir=d;
    // a step whose part isn't there (another job's panel, a card hidden on this tab) is skipped, the way you were going
    for(;i>=0&&i<STEPS.length;i+=d){const s=STEPS[i];
      if(s.tab&&TAB_ON!==s.tab){showTab(s.tab,true);keepHash()}
      let el=s.el();const card=el&&el.closest&&el.closest(".card.collapsed");
      if(card){card.classList.remove("collapsed");peeked.push(card)}
      if(vis(el)){at=i;box=el;show();return}
      unpeek()}
    if(d<0)return;end()}
  function show(){const s=STEPS[at],n=STEPS.length;
    els.tourCount.textContent=`${at+1} of ${n}`;els.tourTitle.textContent=s.title;els.tourText.textContent=s.text;
    els.dots.innerHTML=STEPS.map((x,i)=>`<i${i===at?' class="on"':""}></i>`).join("");
    els.tourBack.disabled=at===0;els.tourNext.textContent=at===n-1?"Done":"Next";
    // bring the part into view: under the top bar, the top of a tall part; above the sheet on a phone
    const r=box.getBoundingClientRect(),top=under()+12,room=innerHeight-top-(sheet()?els.card.offsetHeight+24:12);
    const y=r.height<=room?r.top-top-(room-r.height)/2:r.top-top;
    scrollTo({top:Math.max(0,scrollY+y),behavior:"instant"});
    place();els.tourNext.focus({preventScroll:true})}
  // the hole around the part and the card beside it, again as the page scrolls or resizes
  function place(){if(!open()||!box)return;
    const pad=6,r=box.getBoundingClientRect(),top=under(),vb=innerHeight,vw=document.documentElement.clientWidth;
    const h={l:Math.max(4,r.left-pad),t:Math.max(top+4,r.top-pad),r:Math.min(vw-4,r.right+pad),b:Math.min(vb-4,r.bottom+pad)};
    const st=els.hole.style,w=Math.max(0,h.r-h.l),hh=Math.max(0,h.b-h.t);st.left=h.l+"px";st.top=h.t+"px";st.width=w+"px";st.height=hh+"px";
    els.dim.style.clipPath=`path(evenodd,"M0 0H${innerWidth}V${vb}H0Z M${h.l} ${h.t}h${w}v${hh}h${-w}Z")`;
    const c=els.card,cs=c.style;
    if(sheet()){cs.left=cs.top="";return}
    const cw=c.offsetWidth,ch=c.offsetHeight,gap=12;
    let y=h.b+gap<=vb-ch-gap?h.b+gap:h.t-gap-ch>=top+gap?h.t-gap-ch:null,x;
    if(y==null){// no room above or below: beside it, else over its bottom corner
      if(h.r+gap+cw<=vw-gap){x=h.r+gap;y=Math.min(Math.max(top+gap,h.t),vb-ch-gap)}
      else if(h.l-gap-cw>=gap){x=h.l-gap-cw;y=Math.min(Math.max(top+gap,h.t),vb-ch-gap)}
      else{x=vw-cw-gap*2;y=vb-ch-gap*2}}
    else x=Math.min(Math.max(gap,h.l),vw-cw-gap);
    cs.left=Math.round(x)+"px";cs.top=Math.round(y)+"px"}
  const later=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(place)};
  addEventListener("scroll",later,{passive:true});addEventListener("resize",later);
  let opener=null;
  startTour=()=>{if(open())return;if(!els.root)build();closeOffer();
    document.querySelectorAll("dialog[open]").forEach(d=>d.close());
    opener=document.activeElement;from={tab:TAB_ON,y:scrollY,hash:location.hash};tourMark("done");
    els.root.hidden=false;document.documentElement.classList.add("touring");go(0,1)};
  // the address keeps the tab you started on, so a reload mid-tour opens that one
  const keepHash=()=>{if(from&&location.hash!==from.hash)try{history.replaceState(null,"",location.pathname+location.search+from.hash)}catch(e){}};
  function end(){if(!open())return;unpeek();els.root.hidden=true;document.documentElement.classList.remove("touring");box=null;at=-1;
    // back where you started, the tab and the address as they were
    if(from){if(TAB_ON!==from.tab)showTab(from.tab,true);keepHash();scrollTo({top:from.y,behavior:"instant"})}
    from=null;if(opener&&opener.focus&&document.contains(opener))opener.focus({preventScroll:true})}
  $("tourBtn").addEventListener("click",startTour);
  // ---- the first visit's offer: once, a small card at the bottom; Take the tour or Not now. Either way it doesn't come back ----
  let offer=null;
  function closeOffer(){if(offer){offer.remove();offer=null}}
  if(typeof FIRST_VISIT!=="undefined"&&FIRST_VISIT&&!tourSeen()&&!location.hash.startsWith("#s=")){
    setTimeout(()=>{if(tourSeen()||open()||document.querySelector("dialog[open]"))return;tourMark("offered");
      offer=document.createElement("section");offer.className="tourCard tourOffer";offer.setAttribute("role","dialog");offer.setAttribute("aria-labelledby","tourOfferTitle");
      offer.innerHTML=`<h2 id="tourOfferTitle">New here?</h2><p>A short tour shows where everything is: about a minute, seven steps.</p>
        <div class="bar tourBar"><button type="button" id="tourOfferNo">Not now</button><button type="button" class="primary" id="tourOfferGo">Take the tour</button></div>`;
      document.body.append(offer);
      $("tourOfferGo").addEventListener("click",startTour);$("tourOfferNo").addEventListener("click",closeOffer);
      offer.addEventListener("keydown",e=>{if(e.key==="Escape")closeOffer()})},800)}
})();
