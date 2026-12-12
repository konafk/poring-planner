// ---- Report a problem (the sidebar's foot): a player who's logged in with Discord sends what went wrong to the site's database
// (supabase/schema.sql, problems), with a few technical details if they leave them ticked. The details are only facts about the
// page: the tab and section open, the site's build, the browser, the window size, the job and the Character tab's mode. Never
// anything saved in this browser (accounts, characters, prices, sessions) and never the character's name: the dialog shows
// exactly what goes with the text before it's sent. Admins read the reports in Settings, Problem reports ----
const REPORT_MAX=2000,REPORT_DRAFT="rozero-farm-planner-report";
let REPORT_D=null,REPORT_BUSY=false,REPORT_OFF=false,REPORT_ADMIN=false;
const reportBrowser=ua=>{const v=re=>(ua.match(re)||[])[1];let b="Other browser";
  for(const [re,n] of [[/Edg(?:A|iOS)?\/(\d+)/,"Edge"],[/OPR\/(\d+)/,"Opera"],[/SamsungBrowser\/(\d+)/,"Samsung Internet"],[/(?:Firefox|FxiOS)\/(\d+)/,"Firefox"],[/(?:Chrome|CriOS)\/(\d+)/,"Chrome"]])
    if(v(re)){b=`${n} ${v(re)}`;break}
  if(b==="Other browser"&&/Safari\//.test(ua)&&v(/Version\/(\d+)/))b=`Safari ${v(/Version\/(\d+)/)}`;
  const os=/Android/.test(ua)?"Android":/iPhone|iPad|iPod/.test(ua)?"iOS":/Windows/.test(ua)?"Windows":/CrOS/.test(ua)?"ChromeOS":/Mac OS X/.test(ua)?"macOS":/Linux/.test(ua)?"Linux":"";
  return os?`${b} on ${os}`:b};
// the details, read when the dialog opens: where the player was and what they were looking at
function reportDetails(){const t=TAB_ON||"home",tab=document.querySelector(`[data-tabbtn="${t}"] span`);
  const sec=[...document.querySelectorAll(".secNav a[aria-current]")].find(a=>!a.closest("[hidden]"));
  const ch=state.chars&&state.chars[state.job],mode=(ch&&ch.mode)||NEW_CHAR_MODE;
  const d={page:tab?tab.textContent:t,section:sec?sec.textContent.trim():"",job:state.job||"",mode:mode==="build"?"Build from gear":"Status window",
    build:document.querySelector('meta[name="build"]')?.content||"not a deployed copy",browser:reportBrowser(navigator.userAgent||""),
    window:`${innerWidth}×${innerHeight}${screen&&screen.width?`, screen ${screen.width}×${screen.height}`:""}`};
  if(!d.section)delete d.section;
  for(const k in d)d[k]=String(d[k]).slice(0,120);
  return d}
const REPORT_LBL={page:"Page",section:"Section",job:"Job",mode:"Character mode",build:"Site build",browser:"Browser",window:"Window"};
const reportLines=d=>Object.keys(REPORT_LBL).filter(k=>d&&d[k]).map(k=>`${REPORT_LBL[k]}: ${d[k]}`).join("\n");
// what goes to the database: the text, and the details only while ticked
const reportBody=()=>({body:$("reportText").value.trim().slice(0,REPORT_MAX),details:$("reportTech").checked&&REPORT_D?REPORT_D:{}});
function renderReport(){const tech=$("reportTech").checked,txt=$("reportText").value.trim();
  $("reportPre").textContent=tech?reportLines(REPORT_D):"Only your text.";
  $("reportWho").innerHTML=AUTH?`Sent as <b>${esc(AUTH.user.name)}</b> on Discord, so the site's owner can message you about it. Nothing you saved on this site goes with it.`
    :"Log in with Discord to send it: reports come from a Discord account, so the site's owner can message you about it. What you typed stays here.";
  $("reportBar").innerHTML=AUTH?`<button type="submit" class="primary"${!txt||REPORT_BUSY||REPORT_OFF?" disabled":""}>${REPORT_BUSY?"Sending…":"Send report"}</button><button type="button" class="ghost" data-reportclose>Cancel</button>`
    :`<button type="button" class="discordBtn" data-reportlogin>Log in with Discord</button><button type="button" class="ghost" data-reportclose>Cancel</button>`}
// reports not switched on in the database yet (the schema hasn't been run since they were added): say so instead of failing
async function reportReady(){if(!AUTH)return;
  try{await sb("/rest/v1/problems?select=id&limit=0");REPORT_OFF=false}
  catch(e){REPORT_OFF=/problems|schema cache|does not exist/i.test(e.message);if(REPORT_OFF)$("reportMsg").textContent="Reports aren't switched on for this site yet. Please try again later."}
  renderReport()}
function openReport(draft){const d=$("reportDlg");REPORT_D=reportDetails();$("reportMsg").textContent="";
  if(draft){$("reportText").value=String(draft.text||"").slice(0,REPORT_MAX);$("reportTech").checked=draft.tech!==false}
  renderReport();if(!d.open)d.showModal();$("reportText").focus();reportReady()}
async function sendReport(){const r=reportBody();if(!r.body||REPORT_BUSY||!AUTH)return;REPORT_BUSY=true;$("reportMsg").textContent="";renderReport();
  try{await sb("/rest/v1/problems",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify(r)});
    $("reportText").value="";$("reportDlg").close();showToast("Thanks! Your report is sent.",5000)}
  catch(e){$("reportMsg").textContent="Couldn't send it: "+e.message}
  finally{REPORT_BUSY=false;renderReport()}}
$("reportBtn").hidden=!sharedOn();
$("reportBtn").addEventListener("click",()=>openReport());
$("reportText").addEventListener("input",renderReport);
$("reportTech").addEventListener("change",renderReport);
$("reportForm").addEventListener("submit",e=>{e.preventDefault();sendReport()});
$("reportDlg").addEventListener("click",e=>{const d=$("reportDlg");
  if(e.target===d||e.target.closest("[data-reportclose]")){d.close();return}
  // logging in leaves the page: the text waits in this tab's session storage and the dialog opens again on the way back
  if(e.target.closest("[data-reportlogin]")){try{sessionStorage.setItem(REPORT_DRAFT,JSON.stringify({text:$("reportText").value,tech:$("reportTech").checked}))}catch(err){}login()}});

// ---- Problem reports (Settings, admins only): the database tells the page who's an admin and hands the reports only to them ----
let PROBS=null,PROBS_F="open",PROBS_DEL=0;
async function reportAdminCheck(){REPORT_ADMIN=false;
  if(AUTH)try{REPORT_ADMIN=(await sb("/rest/v1/rpc/is_admin",{method:"POST",body:"{}"}))===true}catch(e){}
  $("probsBtn").hidden=!REPORT_ADMIN}
async function loadProbs(){try{PROBS=(await sb("/rest/v1/rpc/problem_reports",{method:"POST",body:"{}"}))||[]}catch(e){PROBS={err:e.message}}renderProbs()}
function renderProbs(){const el=$("probsList");
  document.querySelectorAll("[data-probsf]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.probsf===PROBS_F)));
  if(PROBS==null){el.innerHTML=`<div class="note">Loading reports…</div>`;$("probsSub").textContent="";return}
  if(PROBS.err){el.innerHTML=`<div class="note bad">Couldn't load the reports: ${esc(PROBS.err)}</div>`;return}
  const open=PROBS.filter(x=>!x.done).length;$("probsSub").textContent=`${open} open · ${PROBS.length} in all`;
  const L=PROBS.filter(x=>PROBS_F==="all"||(PROBS_F==="done")===!!x.done);
  el.innerHTML=L.map(x=>{const id=/^\d+$/.test(x.discord_id||"")?x.discord_id:"",det=x.details&&typeof x.details==="object"?reportLines(x.details):"";
    return `<div class="probItem${x.done?" done":""}" data-prob="${+x.id}">
      <div class="probHead"><b>${esc(x.discord_name||"Discord player")}</b><span class="note">${agoTxt(Date.parse(x.created_at))}</span>${x.done?`<span class="pill">done</span>`:""}
        ${id?`<a class="small discordLink" href="https://discord.com/users/${id}" target="_blank" rel="noopener noreferrer" title="Opens their Discord profile, where you can message them">DM</a>`:""}</div>
      <p class="probText">${esc(x.body)}</p>${det?`<pre class="probDet">${esc(det)}</pre>`:""}
      <div class="bar"><button type="button" class="small" data-probdone>${x.done?"Reopen":"Mark done"}</button><button type="button" class="small ${PROBS_DEL===+x.id?"danger":"ghost"}" data-probdel>${PROBS_DEL===+x.id?"Click again to delete it":"Delete"}</button></div></div>`}).join("")
    ||`<div class="note">${PROBS_F==="open"?"No open reports.":PROBS_F==="done"?"No reports marked done.":"No reports yet."}</div>`}
$("probsBtn").addEventListener("click",()=>{PROBS=null;PROBS_DEL=0;renderProbs();$("probsDlg").showModal();loadProbs()});
$("probsDlg").addEventListener("click",async e=>{const d=$("probsDlg");
  if(e.target===d||e.target.closest("[data-probsclose]")){d.close();return}
  const f=e.target.closest("[data-probsf]");if(f){PROBS_F=f.dataset.probsf;PROBS_DEL=0;renderProbs();return}
  const row=e.target.closest("[data-prob]");if(!row||!Array.isArray(PROBS))return;const pid=+row.dataset.prob,x=PROBS.find(p=>+p.id===pid);if(!x)return;
  try{if(e.target.closest("[data-probdone]")){await sb(`/rest/v1/problems?id=eq.${pid}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({done:!x.done})});x.done=!x.done;renderProbs()}
    else if(e.target.closest("[data-probdel]")){if(PROBS_DEL!==pid){PROBS_DEL=pid;renderProbs();return}PROBS_DEL=0;
      await sb(`/rest/v1/problems?id=eq.${pid}`,{method:"DELETE"});PROBS=PROBS.filter(p=>+p.id!==pid);renderProbs()}}
  catch(err){showToast("Couldn't change it: "+err.message,6000)}});
// logging out (Market or Character tab) takes the admin list away; the menu checks as it opens
$("setBtn").addEventListener("click",()=>{if(!AUTH&&REPORT_ADMIN){REPORT_ADMIN=false;$("probsBtn").hidden=true}},true);
// back from Discord with a report that waited for the login: open it again, as it was
AUTH_DONE.catch(()=>{}).then(()=>{let dr=null;try{dr=JSON.parse(sessionStorage.getItem(REPORT_DRAFT)||"null");sessionStorage.removeItem(REPORT_DRAFT)}catch(e){}
  if(sharedOn()&&AUTH)reportAdminCheck();
  if(dr&&AUTH&&sharedOn())openReport(dr)});
