// ---- Update log: the popup of what changed in the planner (data/updates.js). Home's Update log button opens it; showTab calls
// updAuto when Home opens, and it pops up by itself once when there's a day newer than KEY_UPDSEEN (the newest day you've seen).
// A first visit only records the newest day (new players get the tour's offer, not a list of changes); a share link, an open
// popup or the tour put it off to the next time Home opens. Days newer than the one you'd seen are marked ----
const KEY_UPDSEEN="rozero-farm-planner-updseen";
let updAuto=()=>{};
(function setupUpdates(){
  const dlg=$("updDlg"),list=typeof SITE_UPDATES!=="undefined"?SITE_UPDATES:[],newest=list.length?list[0].date:"";
  if(!dlg||!newest)return;
  const getSeen=()=>{try{return localStorage.getItem(KEY_UPDSEEN)}catch(e){return newest}};
  const setSeen=()=>{try{localStorage.setItem(KEY_UPDSEEN,newest)}catch(e){}};
  // before this log existed nothing was recorded: only the newest day counts as new then
  const seenAt=()=>getSeen()??(list[1]?list[1].date:"");
  const when=d=>new Date(d+"T00:00:00").toLocaleDateString(undefined,{day:"numeric",month:"long",year:"numeric"});
  function draw(){const seen=seenAt();
    $("updDlgBody").innerHTML=list.map(u=>{const fresh=u.date>seen;
      return `<section class="updDay${fresh?" fresh":""}"><h3>${esc(when(u.date))}${fresh?'<span class="updNew">New since your last visit</span>':""}</h3>
        <ul>${u.items.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></section>`}).join("")}
  function open(){if(dlg.open)return;draw();dlg.showModal();$("updDlgBody").scrollTop=0;$("updDlgBody").focus({preventScroll:true})}
  dlg.addEventListener("close",setSeen);
  dlg.querySelector("[data-updclose]").addEventListener("click",()=>dlg.close());
  dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close()});
  $("updBtn").addEventListener("click",open);
  let shown=false;
  if(typeof FIRST_VISIT!=="undefined"&&FIRST_VISIT&&getSeen()===null){setSeen();shown=true}
  updAuto=()=>{if(shown||seenAt()>=newest||location.hash.startsWith("#s="))return;
    setTimeout(()=>{if(shown||TAB_ON!=="home"||document.querySelector("dialog[open], .tourOffer")||document.documentElement.classList.contains("touring"))return;
      shown=true;open()},800)};
})();
