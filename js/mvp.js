// ---- MVP tracker tab: a timer for every MVP room in the game client (data/mvps.js), the normal one and its PvP copy apart, since each
// has its own MVP on its own clock. Press Killed when the kill broadcast shows: the window the MVP comes back in follows from the respawn
// times players report (MVP_WIN_DEF, editable, since the server's times aren't in the client). Timers are per game server (Skadi, Odin,
// Loki) and shared by every account in this browser, in a key of their own (MVP_KEY) rather than the account's save: the tracker is
// often open in a second browser tab, and an account save from another tab reloads the page. Every write reads the key afresh first, so
// two tabs don't undo each other's kills. Copy for Discord gives the timers as Discord timestamps (each reader sees their own time) and a
// share code at the end, which Paste timers reads back: a guildmate copies the message from Discord and pastes it here ----
const MVP_KEY="rozero-mvp-tracker";
// minutes from the kill broadcast to the window the MVP comes back in, as players report them: the normal rooms 3 h ± 5 min, the PvP
// rooms 2 h ± 5 min, the same for every MVP
const MVP_WIN_DEF={n:[175,185],z:[115,125]};
const MVP_ZONES={n:"Normal",z:"PvP"};
// how long past its window an MVP counts as up: after that nobody logged the kill that most likely came since, so its timer is greyed
const MVP_STALE_H=3;
// kills kept per timer (for the spots it died on and the gaps between kills)
const MVP_HIST=40;
// the timers: one per room, and one per PvP copy (<room>_z)
const MVP_LIST=(typeof MVP_ROOMS==="undefined"?[]:MVP_ROOMS).flatMap(([room,id,map,size,pvp])=>[["n",""],...(pvp?[["z","_z"]]:[])]
  .map(([zone,s])=>({key:room+s,room,id,map,size,zone})));
const MVP_BY_KEY=new Map(MVP_LIST.map(m=>[m.key,m]));
const mvpName=m=>{const x=MOB_BY_ID.get(m.id),c=typeof CLIENT!=="undefined"&&CLIENT.mobLv&&CLIENT.mobLv[m.id];return x?x.name:c?c[0]:`#${m.id}`};
const mvpLabel=m=>`${mvpName(m)}${m.zone==="z"?" (PvP)":""}`;
// Lv 60 · Earth 2 · L · Demi-Human, as on the monster's page
const mvpStats=m=>{const x=MOB_BY_ID.get(m.id);return x?`Lv ${x.lv} · ${x.el?`<span class="el ${esc(x.el)}">${esc(x.el)} ${x.elv}</span>`:"element –"} · ${esc(x.size||"size –")} · ${esc(x.race||"race –")}`:""};

// ---- storage: {server, servers: {skadi: {t: {key: {kt: the kill broadcast (ms), x, y: where it died}}, h: {key: [{kt, x, y}, ...] newest first},
// f: {key: when you pressed Start} (a fight going on), my: {key: [{s, d, m}, ...] your own kills, newest first: this browser's in Online too}}}, cfg: {zone: "" | "n" | "z", warn: minutes before the
// window to warn (0: no warning), sound, notify (desktop notifications), mute: {key: true} (no alerts), hide: {key: true} (a room nobody hunts: off the list unless
// showHidden, and off the timeline, the alerts and Copy for Discord; its timer stays), pin: {key: true} (on top of the list, Full and Focus: 📌, or Start), showHidden, timeline: the next 3 hours shown (Full and Focus), clock: durations as 05:21 rather than 5m 21s, win: {n: [min, max], z: [min, max]},
// mode: "online" (a board in the database, MVP_ON; the default, and where the site has no database it works as offline) or "local"
// (offline: the timers above, this browser's alone), whichever was picked last; board: the online board
// picked ("" everyone's on the server, else a guild board's code), guilds: the guild boards joined [{code, name}], sort: the list's order, "" soonest first, "none" the ones not logged (or not known) first, "name" by name, "level" by level, "kill" the last kill newest first, "killOld" oldest first}}
const mvpCell=v=>{const x=Math.round(+v);return v!==""&&v!=null&&Number.isFinite(x)&&x>=0&&x<1000?x:null};
const mvpTime=v=>{const x=Math.round(+v);return Number.isFinite(x)&&x>1e12&&x<1e13?x:null};
function mvpEntry(e){e=objOr(e);const kt=mvpTime(e.kt);if(kt==null)return null;
  const o={kt},x=mvpCell(e.x),y=mvpCell(e.y);if(x!=null&&y!=null){o.x=x;o.y=y}return o}
// your own kill of it (my): s when you pressed Start, d when it fell (Kill), m when the kill broadcast showed (Broadcast);
// a kill has d or m. A fight longer than MVP_FIGHT_H hours is a Start nobody stopped, so its start is dropped
const MVP_FIGHT_H=3;
function mvpFight(e){e=objOr(e);const s=mvpTime(e.s),d=mvpTime(e.d),m=mvpTime(e.m);if(d==null&&m==null)return null;
  const end=d??m,o={};if(s!=null&&s<=end&&end-s<MVP_FIGHT_H*36e5)o.s=s;if(d!=null)o.d=d;if(m!=null&&(d==null||m>=d))o.m=m;return o.d==null&&o.m==null?null:o}
const mvpFightAt=x=>x.m??x.d;
function mvpClean(o){o=objOr(o);const servers={};
  MKT_SERVERS.forEach(([k])=>{const s=objOr(objOr(o.servers)[k]),t={},h={},f={},my={};
    MVP_LIST.forEach(m=>{const e=mvpEntry(objOr(s.t)[m.key]);if(e)t[m.key]=e;
      const hs=(Array.isArray(objOr(s.h)[m.key])?s.h[m.key]:[]).map(mvpEntry).filter(x=>x&&x.kt!=null).sort((a,b)=>b.kt-a.kt).slice(0,MVP_HIST);if(hs.length)h[m.key]=hs;
      const fs=mvpTime(objOr(s.f)[m.key]);if(fs!=null)f[m.key]=fs;
      const ys=(Array.isArray(objOr(s.my)[m.key])?s.my[m.key]:[]).map(mvpFight).filter(Boolean).sort((a,b)=>mvpFightAt(b)-mvpFightAt(a)).slice(0,MVP_HIST);if(ys.length)my[m.key]=ys});
    servers[k]={t,h,f,my}});
  const c=objOr(o.cfg),w=objOr(c.win),win={};
  Object.entries(MVP_WIN_DEF).forEach(([z,d])=>{const v=Array.isArray(w[z])?w[z].map(x=>Math.round(+x)):[];
    win[z]=v.length===2&&v.every(x=>Number.isFinite(x)&&x>=1&&x<=24*60)&&v[0]<=v[1]?v:[...d]});
  const mute={};Object.entries(objOr(c.mute)).forEach(([k,v])=>{if(v===true&&MVP_BY_KEY.has(k))mute[k]=true});
  const hide={};Object.entries(objOr(c.hide)).forEach(([k,v])=>{if(v===true&&MVP_BY_KEY.has(k))hide[k]=true});
  const pin={};Object.entries(objOr(c.pin)).forEach(([k,v])=>{if(v===true&&MVP_BY_KEY.has(k))pin[k]=true});
  const warn=Math.round(+c.warn);
  return {server:MKT_SERVERS.some(([k])=>k===o.server)?o.server:typeof state!=="undefined"&&state.mktServer||"skadi",servers,
    cfg:{mode:["local","online"].includes(c.mode)?c.mode:"",...mvpGuildsClean(c),zone:["n","z"].includes(c.zone)?c.zone:"",sort:["none","name","level","kill","killOld"].includes(c.sort)?c.sort:"",q:typeof c.q==="string"?c.q.slice(0,40):"",warn:Number.isFinite(warn)&&warn>=0&&warn<=60?warn:5,sound:c.sound!==false,notify:c.notify===true,mute,hide,pin,showHidden:c.showHidden===true,timeline:c.timeline!==false,clock:c.clock===true,win,view:["focus","list"].includes(c.view)?"focus":"full",layout:["cols","grid"].includes(c.layout)?c.layout:"list"}}}
// the guild boards joined: [{code, name, own: you made it, nick: the name you log under on it}] (up to 20), and board: the one picked ("" the public board)
const MVP_CODE=/^[a-z0-9]{12,40}$/;
function mvpGuildsClean(c){const seen=new Set(),guilds=(Array.isArray(c.guilds)?c.guilds:[]).map(objOr)
    .filter(g=>typeof g.code==="string"&&MVP_CODE.test(g.code)&&!seen.has(g.code)&&seen.add(g.code)).slice(0,20)
    .map(g=>{const nick=typeof g.nick==="string"?g.nick.trim().slice(0,24):"";return {code:g.code,name:String(g.name||"Guild board").trim().slice(0,40)||"Guild board",...(g.own===true?{own:true}:{}),...(nick?{nick}:{})}});
  return {guilds,board:guilds.some(g=>g.code===c.board)?c.board:""}}
const mvpRead=()=>{let o=null;try{o=JSON.parse(localStorage.getItem(MVP_KEY))}catch(e){}return mvpClean(o)};
let MVPT=mvpRead();
// change the timers: fn gets what storage holds now (not this tab's copy), so a kill another tab logged a moment ago stays
function mvpSave(fn){const o=mvpRead();fn(o);MVPT=mvpClean(o);try{localStorage.setItem(MVP_KEY,JSON.stringify(MVPT))}catch(e){}}
// the timers shown: this browser's (offline), or the server's board (online). mvpSave hands its callback a fresh copy of storage,
// so the offline timers are the only ones it ever writes
const mvpSrv=(o=MVPT)=>o===MVPT&&mvpOnline()?mvpBoard():o.servers[o.server];
const mvpWin=z=>MVPT.cfg.win[z]||MVP_WIN_DEF[z];

// ---- a timer's state at time now: none (nobody logged it), wait (window to come: A, B), open (in the window), up (its window is
// over; since: from), stale (up for more than MVP_STALE_H hours: a kill nobody logged most likely came)
function mvpStat(m,now=Date.now()){const e=mvpSrv().t[m.key];if(!e)return {s:"none"};
  const [a,b]=mvpWin(m.zone),A=e.kt+a*6e4,B=e.kt+b*6e4;
  if(now<A)return {s:"wait",e,A,B};if(now<=B)return {s:"open",e,A,B};
  return {s:now-B>MVP_STALE_H*36e5?"stale":"up",e,A,B,from:B}}
const MVP_ORDER={open:0,up:1,wait:2,stale:3,none:4},MVP_ORDER_NONE={none:0,stale:1,open:2,up:3,wait:4};
// soonest first (by=""), or the ones nobody logged first (by="none"), or by name (by="name") or level, lowest first (by="level"), or
// by the last kill (by="kill" newest first, "killOld" oldest first)
const mvpLv=m=>(MOB_BY_ID.get(m.id)||{}).lv||0;
// a timer's last kill, for sorting by it: none logged goes last either way
const mvpLast=m=>{const e=mvpSrv().t[m.key];return e?e.kt:null};
// the list's order on the tab: the pinned ones first, each part in the order picked
const mvpPinned=m=>!!MVPT.cfg.pin[m.key];
const mvpOrder=(list,now,by="")=>list.sort((a,b)=>mvpPinned(b)-mvpPinned(a)||mvpSort(a,b,now,by));
const mvpSort=(a,b,now,by="")=>{if(by==="kill"||by==="killOld"){const x=mvpLast(a),y=mvpLast(b);
    return (x==null)-(y==null)||(x!=null&&y!=null?(by==="kill"?y-x:x-y):0)||mvpName(a).localeCompare(mvpName(b))||a.zone.localeCompare(b.zone)}
  if(by==="name"||by==="level")return (by==="level"?mvpLv(a)-mvpLv(b):0)||mvpName(a).localeCompare(mvpName(b))||a.zone.localeCompare(b.zone);
  const x=mvpStat(a,now),y=mvpStat(b,now),o=by==="none"?MVP_ORDER_NONE:MVP_ORDER;return o[x.s]-o[y.s]
  ||(x.s==="open"?x.B-y.B:x.s==="wait"?x.A-y.A:x.s==="up"||x.s==="stale"?y.from-x.from:0)||mvpName(a).localeCompare(mvpName(b))||a.zone.localeCompare(b.zone)};
// 1h 05m; under 10 minutes with seconds, since a few seconds count when it's about to come. With Times as 05:21 on (cfg.clock):
// 05:21, and 1:05:21 from an hour up, always with its seconds so hours are never taken for minutes
const mvpDur=ms=>{ms=Math.max(0,ms);const s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),p=x=>String(x).padStart(2,"0");
  if(MVPT.cfg.clock)return `${h?`${h}:`:""}${p(m)}:${p(s%60)}`;
  return h?`${h}h ${String(m).padStart(2,"0")}m`:m>=10?`${m}m`:`${m}m ${String(s%60).padStart(2,"0")}s`};
// 1:36, hours and minutes: how long an MVP has been up, after the time it came (Focus view); with Times as 05:21 on, 1:36:05
const mvpHm=ms=>{if(MVPT.cfg.clock)return mvpDur(ms);const m=Math.floor(Math.max(0,ms)/6e4);return `${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}`};
const mvpClock=t=>new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
const mvpWhen=t=>{const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?mvpClock(t):`${fmtD(t)} ${mvpClock(t)}`};
// the countdown words for a state, and the share of its window gone by (open) or of the wait (wait), for its bar
function mvpLine(m,st,now){
  if(st.s==="wait")return {t:`in ${mvpDur(st.A-now)}`,sub:`window ${mvpClock(st.A)}–${mvpClock(st.B)}`,p:(now-st.e.kt)/(st.A-st.e.kt)};
  if(st.s==="open")return {t:`window open · ${mvpDur(st.B-now)} left`,sub:`${mvpClock(st.A)}–${mvpClock(st.B)}`,p:(now-st.A)/(st.B-st.A)};
  if(st.s==="up")return {t:`up for ${mvpDur(now-st.from)}`,sub:`window ended ${mvpClock(st.B)}`,p:1};
  if(st.s==="stale")return {t:"not known",sub:`last kill ${mvpWhen(st.e.kt)} · most likely killed since`,p:0};
  return {t:"not logged",sub:"nobody logged a kill",p:0}}
// the way in: the portal on the map the room copies (data/navi.js); the PvP room's is the same portal on the PvP channel
const mvpDoor=m=>{const w=(typeof NAVI_WARPS!=="undefined"&&NAVI_WARPS[m.map]||[]).find(w=>w[2]===m.room);return w?[w[0],w[1]]:null};

// ---- online: one board per game server in the planner's database (supabase/schema.sql, mvp_kills) that everyone sees, and only
// players logged in with Discord log on (js/shared.js: the login, sb). The database stamps each kill with who logged it, skips a kill
// logged already, and holds each player to a daily limit. The offline timers stay apart, as they were; Hide, the alerts, the order
// and the respawn times are this browser's either way ----
const MVP_ON={},MVP_POLL=10000;
// the site has the shared database (js/shared.js). That file loads after this one, so nothing here asks before the page has
// loaded: a lookup that missed while loading can keep missing after (seen in the tests' runner)
const mvpShared=()=>{try{return sharedOn()}catch(e){return false}};
// the public board's switch (mvp_public in the database): null until asked, and on if the database has no switch yet
let MVP_PUBLIC=null;
const mvpPubOff=()=>MVP_PUBLIC===false;
async function mvpPublicLoad(){if(!mvpShared())return;let v=true;try{v=(await sb("/rest/v1/rpc/mvp_public",{method:"POST",body:"{}"}))!==false}catch(e){}
  if(v===MVP_PUBLIC)return;MVP_PUBLIC=v;mvpFixBoard();MVP_SIG="";if(mvpOnline())mvpLoad(true);if(TAB_ON==="mvp")renderMvp()}
// with the public board off, a guild board is picked when there is one
function mvpFixBoard(){if(mvpPubOff()&&!MVPT.cfg.board&&MVPT.cfg.guilds.length)mvpSave(o=>{o.cfg.board=o.cfg.guilds[0].code})}
// Online once picked; until you pick, Online too, unless the public board is off and you have no guild board (then Offline)
const mvpOnline=()=>mvpShared()&&(MVPT.cfg.mode==="online"||MVPT.cfg.mode===""&&!(mvpPubOff()&&!MVPT.cfg.guilds.length));
// a board: a server's public one, or a guild's (its code) on that server
const mvpGuild=()=>MVPT.cfg.board||null;
const mvpBoardId=(srv=MVPT.server,g=mvpGuild())=>srv+"|"+(g||"");
const mvpBoard=(id=mvpBoardId())=>MVP_ON[id]||(MVP_ON[id]={t:{},h:{},n:{},at:0,ok:false,err:"",busy:null});
// what went wrong, in words: a table or function the database doesn't have yet means schema.sql hasn't been run with them
const mvpErr=e=>/PGRST20[25]|schema cache|does not exist/i.test(e&&e.message||"")?"the online timers aren't set up on the server yet":(e&&e.message)||"no answer";
const mvpAdmin=()=>typeof REPORT_ADMIN!=="undefined"&&REPORT_ADMIN===true;
// a row from the database as the page keeps a timer: kt (or up), the spot, its id, and who logged it (mine; by: their name, on guild boards only)
function mvpRowEntry(r){const ms=Date.parse(r&&r.killed_at);if(!Number.isFinite(ms))return null;const e={kt:ms};
  if(r.x!=null&&r.y!=null){e.x=+r.x;e.y=+r.y}e.id=+r.id;e.mine=r.mine===true;if(r.by_name)e.by=String(r.by_name).slice(0,40);return e}
function mvpBoardSet(id,rows){const b=mvpBoard(id),t={},n={};
  (Array.isArray(rows)?rows:[]).forEach(r=>{if(!MVP_BY_KEY.has(r.mvp))return;const e=mvpRowEntry(r);if(e){t[r.mvp]=e;n[r.mvp]=+r.kills||0}});
  const first=!b.ok;b.t=t;b.n=n;b.ok=true;b.err="";if(first&&id===mvpBoardId())mvpQuiet()}
async function mvpLoad(force){if(!mvpOnline())return;const srv=MVPT.server,g=mvpGuild(),id=mvpBoardId(),b=mvpBoard(id);
  if(!g&&mvpPubOff()){mvpBoardSet(id,[]);return}   // the public board is off: nothing to fetch
  if(b.busy)return b.busy;if(!force&&Date.now()-b.at<(document.hidden?3:1)*MVP_POLL)return;b.at=Date.now();
  b.busy=sb("/rest/v1/rpc/mvp_board",{method:"POST",body:JSON.stringify({srv,board:g})}).then(r=>mvpBoardSet(id,r))
    .catch(e=>{const m=mvpErr(e);b.err=m[0].toUpperCase()+m.slice(1)+"."})
    .finally(()=>{b.busy=null;if(TAB_ON==="mvp"&&mvpBoardId()===id){MVP_SIG="";renderMvp()}});
  return b.busy}
// one timer's kills, for the edit dialog
async function mvpHistLoad(key){const srv=MVPT.server,g=mvpGuild(),id=mvpBoardId();
  try{const r=await sb("/rest/v1/rpc/mvp_history",{method:"POST",body:JSON.stringify({srv,timer:key,board:g})});
    mvpBoard(id).h[key]=(r||[]).map(mvpRowEntry).filter(Boolean)}catch(e){showToast("Couldn't load its kills: "+mvpErr(e),6000)}
  if(MVP_ED&&MVP_ED.key===key&&$("mvpDlg").open)renderMvpDlg()}
// the guild board picked ({code, name, own, nick}), or null on the public board
const mvpGuildCfg=()=>MVPT.cfg.guilds.find(x=>x.code===MVPT.cfg.board)||null;
// logging online: with a Discord login, or on a guild board under the name set for it (only those with its code reach it)
const mvpLoggedIn=()=>typeof AUTH!=="undefined"&&!!AUTH;
const mvpCanLog=()=>mvpGuildCfg()?mvpLoggedIn()||!!mvpGuildCfg().nick:mvpLoggedIn()&&!mvpPubOff();
function mvpNeedLogin(){if(mvpCanLog())return false;
  showToast(!mvpGuild()&&mvpPubOff()?"To log kills, join your guild's board (its invite link), make one, or use Offline.":mvpGuild()?"Set your name for this guild board (at the top of the tracker), or log in with Discord, to log kills."
    :"Log in with Discord (at the top of the tracker) to log kills on the public board. Guild boards take just a name; the offline timers need nothing.",7000);
  const n=$("mvpNick");if(n)n.focus();return true}
// a write to mvp_kills: logged in, it answers with the rows that went in (a repeat of a logged kill is skipped); with only a name
// (no login) the database gives nothing back, so every row sent counts
async function mvpPostKills(rows,srv){const g=mvpGuildCfg(),li=mvpLoggedIn();
  const r=await sb("/rest/v1/mvp_kills",{method:"POST",headers:{Prefer:li?"return=representation":"return=minimal"},body:JSON.stringify(rows.map(x=>({server:srv,guild:g?g.code:null,...(g&&g.nick?{nick:g.nick}:{}),...x})))});
  return li?(r||[]).length:rows.length}
// rows [{mvp, killed_at, up, x, y}] onto the board picked, on server srv; done gets how many went in (the rest repeat a kill logged already)
async function mvpSend(rows,done,srv=MVPT.server){
  try{const n=await mvpPostKills(rows,srv);if(srv===MVPT.server)await mvpLoad(true);done(n)}
  catch(e){showToast("Couldn't log it: "+mvpErr(e),6000)}}
async function mvpDel(id,close){try{await sb(`/rest/v1/mvp_kills?id=eq.${+id}`,{method:"DELETE"});showToast("Kill deleted.");
    if(close)$("mvpDlg").close();else if(MVP_ED)mvpHistLoad(MVP_ED.key);await mvpLoad(true)}
  catch(e){showToast("Couldn't delete it: "+mvpErr(e),6000)}}
// Save in the edit dialog online: fixes your own kill, or logs the time (and spot) as a kill
async function mvpDlgSaveOnline(kt){if(mvpNeedLogin())return;const key=MVP_ED.key,row={killed_at:new Date(kt).toISOString(),x:MVP_ED.x,y:MVP_ED.y};
  if(MVP_ED.id){try{await sb(`/rest/v1/mvp_kills?id=eq.${+MVP_ED.id}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(row)});
      $("mvpDlg").close();showToast("Your kill is fixed.");await mvpLoad(true)}catch(e){showToast("Couldn't save it: "+mvpErr(e),6000)}return}
  mvpSend([{mvp:key,...row}],n=>{if(!n){showToast("A kill within a few minutes of that is logged already. Whoever logged it can fix it in ✎.",7000);return}
    $("mvpDlg").close();showToast(`${mvpLabel(MVP_BY_KEY.get(key))} logged.`)})}
// Paste timers online: everything pasted goes onto the board (kills older than the database takes are left out)
async function mvpPasteOnline(txt){const msg=$("mvpPasteMsg");if(mvpNeedLogin()){msg.textContent=mvpGuild()?"Set your name for this guild board, or log in with Discord, to add timers.":"Log in with Discord to add timers to the public board.";return}
  const now=Date.now(),{items,chat}=mvpPasteRead(txt,now),by={};let old=0;
  if(!items.length){msg.textContent="Nothing to add in that text. Paste a Copy for Discord message (with the code at its end), or kill calls copied from your guild's channel: gtb norm, moonie pvp.";return}
  items.forEach(({srv,key,e})=>{if(now-e.kt>47*36e5){old++;return}
    (by[srv]=by[srv]||[]).push({mvp:key,killed_at:new Date(e.kt).toISOString(),x:e.x??null,y:e.y??null})});
  let n=0,sent=0;
  try{for(const [srv,rows] of Object.entries(by)){sent+=rows.length;
      n+=await mvpPostKills(rows,srv)}}
  catch(e){msg.textContent="Couldn't add them: "+mvpErr(e);return}
  $("mvpPasteDlg").close();await mvpLoad(true);
  showToast(`${chat.kills.length?`${chat.kills.length} kill${chat.kills.length===1?"":"s"} read · `:""}${n} logged online${sent>n?`, ${sent-n} logged already`:""}${old?`, ${old} older than 2 days left out`:""}.`,7000)}
// ---- guild boards: New makes one (logged in) with a random code, Join adds one from its code, Copy code shares it, Leave drops it
// from this browser's list. The code is the key: anyone with it sees the board, so it goes to guildmates only ----
const mvpNewCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>"abcdefghijklmnopqrstuvwxyz0123456789"[x%36]).join("");
function mvpPick(code,name,own){mvpSave(o=>{const was=(o.cfg.guilds||[]).find(x=>x.code===code)||{};o.cfg.guilds=(o.cfg.guilds||[]).filter(x=>x.code!==code);if(code)o.cfg.guilds.push({code,name,...(own||was.own?{own:true}:{}),...(was.nick?{nick:was.nick}:{})});o.cfg.board=code||""});MVP_SIG="";mvpLoad(true);renderMvp()}
// deletes any kill on the board: an admin, or the maker of the guild board picked
const mvpMod=()=>mvpLoggedIn()&&(mvpAdmin()||!!(mvpGuildCfg()||{}).own);
// Join a guild board / New guild board open a box in the bar (MVP_GFORM: "join" or "new") for the code or the board's name
let MVP_GFORM="";
async function mvpGuildNew(name){name=String(name||"").trim().slice(0,40);if(!name){showToast("Name the board first (your guild's name will do).");return}
  if(typeof AUTH==="undefined"||!AUTH){showToast("Log in with Discord to make a guild board. Joining one with its code needs no login.",6000);return}
  const code=mvpNewCode();MVP_GFORM="";
  try{await sb("/rest/v1/mvp_guilds",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({code,name})})}catch(e){showToast("Couldn't make it: "+mvpErr(e),6000);return}
  mvpPick(code,name,true);copyText(mvpInvite(code),`${name} made, and its invite link is copied: post it where only your guild sees it. Anyone with it sees the board.`)}
// an invite link: this page with the board's code after #mvp=. After the #, so the browser never sends the code to a server
const mvpInvite=code=>`${location.origin}${location.pathname}#mvp=${code}`;
// the code in what's pasted or opened: an invite link, or the bare code
const mvpCodeIn=t=>{t=String(t||"").trim();const m=t.match(/#mvp=([a-z0-9]+)/i);return (m?m[1]:t).toLowerCase()};
async function mvpGuildJoin(code){code=mvpCodeIn(code);if(!code)return;
  const had=MVPT.cfg.guilds.find(x=>x.code===code);if(had){MVP_GFORM="";mvpPick(code,had.name,had.own);showToast(`${had.name} is on your list already: it's picked now.`);return}
  if(!MVP_CODE.test(code)){showToast("That isn't a guild board code: it's 12 or more letters and digits.",6000);return}
  try{const r=await sb("/rest/v1/rpc/mvp_guild",{method:"POST",body:JSON.stringify({board:code})});if(!r||!r[0]){showToast("No guild board has that code.",6000);return}
    MVP_GFORM="";mvpPick(code,r[0].name,r[0].mine===true);showToast(`Joined ${r[0].name}.`)}catch(e){showToast("Couldn't join it: "+mvpErr(e),6000)}}
function mvpGuildLeave(){const g=MVPT.cfg.guilds.find(x=>x.code===MVPT.cfg.board);if(!g||!confirm(`Take ${g.name} off your list? It stays for your guildmates, and its code brings it back.`))return;
  mvpSave(o=>{o.cfg.guilds=o.cfg.guilds.filter(x=>x.code!==g.code);o.cfg.board=""});mvpFixBoard();MVP_SIG="";mvpLoad(true);renderMvp()}
// Offline / Online, and the line under it: who you're logged in as, or the login
function renderMvpMode(){const sh=mvpShared(),on=mvpOnline(),el=$("mvpOnBar");
  $("mvpModeWrap").hidden=!sh;$("mvpSync").hidden=!(on&&mvpBoard().ok&&!mvpBoard().err&&(mvpGuild()||!mvpPubOff()));mvpSyncTxt();   // in the header: when the board updates next
  $("mvpMode").innerHTML=[["local","Offline"],["online","Online"]].map(([k,l])=>`<button type="button" role="radio" data-mvpmode="${k}" aria-checked="${(on?"online":"local")===k}" title="${k==="local"?"Your own timers, kept in this browser: no login, works offline":"One board for everyone on this server: anyone can see it, players logged in with Discord log kills"}">${l}</button>`).join("");
  if(!sh){el.hidden=true;return}el.hidden=false;
  if(!on){el.innerHTML=`<span class="note">Offline: these timers are yours alone, kept in this browser. <b>Online</b> shows one board for everyone on this server.</span>`;return}
  const gi=$("mvpGuildIn"),typed=gi?gi.value:"",focused=gi&&document.activeElement===gi;
  const b=mvpBoard(),who=typeof AUTH!=="undefined"&&AUTH?AUTH.user.name:null,c=MVPT.cfg,srvName=esc((MKT_SERVERS.find(([k])=>k===MVPT.server)||[,""])[1]),g=c.guilds.find(x=>x.code===c.board),off=mvpPubOff();
  el.innerHTML=`${off&&!c.guilds.length?"":`<label class="bar note">Board <select id="mvpBoardSel" aria-label="Online board">${off?"":`<option value="">Everyone on ${srvName}</option>`}${c.guilds.map(x=>`<option value="${x.code}" ${x.code===c.board?"selected":""}>${esc(x.name)}</option>`).join("")}</select></label>`}
    ${g?`<label class="bar note" title="The name your kills show on this board. With it you log here without a Discord login">Your name <input id="mvpNick" class="w-m" maxlength="24" placeholder="as in game" value="${esc(g.nick||"")}" aria-label="Your name on this guild board"></label><button type="button" class="small" id="mvpGuildInvite" title="A link that opens this board for a guildmate: anyone with it sees the board">Copy invite link</button><button type="button" class="small" id="mvpGuildCopy" title="Just the code, for Join a guild board: anyone with it sees this board">Copy code</button><button type="button" class="small" id="mvpGuildLeave" title="Take this board off your list (it stays for the others)">Leave</button>`:""}
    ${MVP_GFORM?`<span class="bar"><input id="mvpGuildIn" class="w-l" maxlength="${MVP_GFORM==="join"?300:40}" placeholder="${MVP_GFORM==="join"?"The invite link or code a guildmate copied":"The board's name: your guild's"}" aria-label="${MVP_GFORM==="join"?"Guild board code":"Guild board name"}"><button type="button" class="small primary" id="mvpGuildGo">${MVP_GFORM==="join"?"Join":"Make it"}</button><button type="button" class="small" id="mvpGuildX">Cancel</button></span>`
      :`<button type="button" class="small" id="mvpGuildJoin" title="Open your guild's board with the invite link or code a guildmate gave you">Join a guild board</button><button type="button" class="small" id="mvpGuildNew" title="A board only your guild sees: share its code with them">New guild board</button>`}
    <span class="note">${b.err?`<span class="bad">${esc(b.err)}</span>`:b.ok?g?"":off?"Join your guild's board with its invite link, or make one":"":"Loading the online timers…"}</span>
    <span class="grow"></span>${who?`<span class="note">${g?`Logging as <b>${esc(g.nick||who)}</b>`:`Logged in as <b>${esc(who)}</b>${off?"":": the public board shows no names"}`}</span>`:g?`<span class="note">${g.nick?`Logging as <b>${esc(g.nick)}</b>, or`:"Log kills here under your name, or"}</span> <button type="button" class="small" id="mvpLogin">Log in with Discord</button>`:off?`<button type="button" class="small" id="mvpLogin" title="Needed to make a guild board">Log in with Discord</button>`:`<button type="button" class="small primary" id="mvpLogin" title="Anyone can look at the board; logging kills on it needs a Discord login">Login with Discord to log</button>`}`;
  const gn=$("mvpGuildIn");if(gn){gn.value=typed;if(focused)gn.focus()}}

// Start (a stopwatch while the fight goes on), Kill and Broadcast, in a row and in Focus. Broadcast is the main one while a kill waits
// for its broadcast, Kill otherwise (in a row only: Focus's 💀 keeps the plain look). Focus (emo) shows them as emoji, the word leading the tooltip
const MVP_EMO={start:"⚔️",kill:"💀",msg:"📢"};
function mvpFightBtns(m,now,emo=false){const k=m.key,s=mvpFighting(k,now),p=mvpPending(k,now),l=esc(mvpLabel(m)),e=emo?" mvpEmo":"";
  const word=(w,key)=>emo?MVP_EMO[key]:w,cap=t=>t[0].toUpperCase()+t.slice(1),tip=(w,t)=>emo?`${w}. ${cap(t)}`:cap(t);
  return `${s!=null?`<button type="button" class="small mvpSw${e}" data-mvpstart="${k}" data-mvpsw="${s}" aria-label="Fighting ${l}: stop the fight timer" title="Fighting since ${mvpClockS(s)}: press Kill when it falls. Click to stop the timer without a kill">⏱</button>`
      :`<button type="button" class="small${e}" data-mvpstart="${k}" aria-label="Start fighting ${l}" title="${tip("Start","you start on it: times the fight until Kill")}">${word("Start","start")}</button>`}
    <button type="button" class="small${e}${p||emo?"":" primary"}" data-mvpkill="${k}" aria-label="${l} fell" title="${tip("Kill",`it falls: logs the timer now${s!=null?" and stops the fight timer":""}. Broadcast then moves it to the broadcast`)}">${word("Kill","kill")}</button>
    <button type="button" class="small${e}${p?" primary":""}" data-mvpmsg="${k}" aria-label="${l}: the kill broadcast" title="${tip("Broadcast",p?`it fell at ${mvpClockS(p.d)}: press when the kill broadcast shows. The respawn counts from it`:"the kill broadcast shows: logs the timer, which the respawn counts from")}">${word("Broadcast","msg")}</button>`}
// 📌: on top of the list, or off it again (Start pins it too)
const mvpPinBtn=(m,emo=false)=>{const on=mvpPinned(m);return `<button type="button" class="small mvpPin${emo?" mvpEmo":""}" data-mvppin="${m.key}" aria-pressed="${on}" aria-label="Pin ${esc(mvpLabel(m))} to the top" title="${on?"Pinned to the top: click to unpin":"Pin to the top of the list (Start pins it too)"}">📌</button>`};
// Hide (Show on a hidden one, with Show hidden on), on a row
const mvpHideBtn=m=>{const hid=!mvpLive(m);return `<button type="button" class="small mvpHide" data-mvphide="${m.key}" aria-label="${hid?"Show":"Hide"} ${esc(mvpLabel(m))}" title="${hid?"Back on the list, the timeline, the alerts and Copy for Discord":"Nobody hunts it? Off the list, the timeline, the alerts and Copy for Discord. Its timer stays"}">${hid?"Show":"Hide"}</button>`};
// your last kill of it: the fight's length and how long the broadcast took, or that the broadcast is still to come
function mvpMyLine(key,now){const x=(mvpLocal().my[key]||[])[0];if(!x)return "";
  if(mvpPending(key,now))return `<div class="mvpMy">fell ${esc(mvpClockS(x.d))}${x.s!=null?` · fight ${esc(mvpDur(x.d-x.s))}`:""} · waiting for the broadcast</div>`;
  const bits=[x.s!=null&&x.d!=null?`fight ${mvpDur(x.d-x.s)}`:"",x.d!=null&&x.m!=null?`broadcast ${mvpDur(x.m-x.d)} after`:""].filter(Boolean);
  return bits.length?`<div class="mvpMy" title="Your last kill of it, ${esc(mvpWhen(mvpFightAt(x)))}">you: ${esc(bits.join(" · "))}</div>`:""}
// the stopwatches on the Start buttons, every second
const mvpSwTick=now=>document.querySelectorAll("#mvpCard [data-mvpsw]").forEach(b=>{b.textContent=`⏱ ${mvpDur(now-+b.dataset.mvpsw)}`});

// ---- the tab ----
// the rows the filters show (hidden ones too, faded, with Show hidden on); mvpLive: not hidden, for the timeline, alerts and Discord
const mvpLive=m=>!MVPT.cfg.hide[m.key];
const MVP_SHOWN=()=>MVP_LIST.filter(m=>(mvpLive(m)||MVPT.cfg.showHidden)&&(!MVPT.cfg.zone||m.zone===MVPT.cfg.zone)&&(!MVPT.cfg.q||`${mvpName(m)} ${mapName(m.map)} ${m.map} ${m.room}`.toLowerCase().includes(MVPT.cfg.q.toLowerCase())));
let MVP_SIG="";
function renderMvp(){const now=Date.now(),c=MVPT.cfg,srv=mvpSrv(),list=mvpOrder(MVP_SHOWN(),now,c.sort);
  // the headings that sort: MVP (by name), Comes back (soonest first, or the ones not logged first)
  const byMvp=c.sort==="name"||c.sort==="level",byKill=c.sort==="kill"||c.sort==="killOld";$("mvpSortName").setAttribute("aria-sort",byMvp?"ascending":"none");$("mvpSortWhen").setAttribute("aria-sort",byMvp||byKill?"none":"ascending");
  $("mvpSortKill").setAttribute("aria-sort",c.sort==="kill"?"descending":c.sort==="killOld"?"ascending":"none");$("mvpSortKill").querySelector("span").textContent=c.sort==="kill"?" · newest first":c.sort==="killOld"?" · oldest first":"";
  $("mvpSortName").querySelector("span").textContent=c.sort==="name"?" · by name":c.sort==="level"?" · by level":"";
  $("mvpSortWhen").querySelector("span").textContent=c.sort==="none"?" · not logged first":byMvp||byKill?"":" · soonest first";
  $("mvpServer").innerHTML=MKT_SERVERS.map(([k,l])=>`<option value="${k}" ${k===MVPT.server?"selected":""}>${esc(l)}</option>`).join("");
  renderMvpMode();
  $("mvpView").innerHTML=[["full","Full"],["focus","Focus"]].map(([k,l])=>`<button type="button" role="radio" data-mvpview="${k}" aria-checked="${c.view===k}" title="${k==="full"?"Every detail, the buttons and the timeline":"Just each MVP and when it spawns"}">${l}</button>`).join("");
  // Focus's layouts: a list, two columns, or a grid of tiles
  $("mvpLayout").hidden=c.view!=="focus";
  $("mvpLayout").innerHTML=[["list","List"],["cols","2 columns"],["grid","Grid"]].map(([k,l])=>`<button type="button" role="radio" data-mvplayout="${k}" aria-checked="${c.layout===k}">${l}</button>`).join("");
  $("mvpZone").innerHTML=[["","All"],["n","Normal"],["z","PvP"]].map(([k,l])=>`<button type="button" role="radio" data-mvpzone="${k}" aria-checked="${c.zone===k}">${l}</button>`).join("");
  if(document.activeElement!==$("mvpQ"))$("mvpQ").value=c.q;
  // Show hidden: only when some are hidden, with how many
  const nHide=MVP_LIST.filter(m=>!mvpLive(m)).length;$("mvpHidWrap").hidden=!nHide;$("mvpHidN").textContent=nHide;$("mvpShowHid").checked=c.showHidden;$("mvpTl").checked=c.timeline;$("mvpClk").checked=c.clock;
  $("mvpRows").innerHTML=list.map(m=>{const st=mvpStat(m,now),door=mvpDoor(m),e=st.e,mute=c.mute[m.key],n=srv.n?srv.n[m.key]||0:(srv.h[m.key]||[]).length;
    const hid=!mvpLive(m);
    // "not known" rows are class "unknown": the page's own .stale (a frozen, out-of-date view) would block their buttons
    return `<tr class="mvpRow ${st.s==="stale"?"unknown":st.s}${m.zone==="z"?" pvp":""}${hid?" hid":""}${mvpPinned(m)?" pinned":""}" data-mvprow="${m.key}">
      <td><div class="mvpPinBell">${mvpPinBtn(m)}<button type="button" class="small mvpBell" data-mvpmute="${m.key}" aria-pressed="${!mute}" title="${mute?"Alerts off for this one: click to turn them on":"Alerts on: click to turn them off for this one"}" aria-label="Alerts for ${esc(mvpLabel(m))}">${mute?"🔕":"🔔"}</button></div></td>
      <td class="name"><div class="mvpWho">${mobIcon(m.id,1,"mvpPic")}<div><b>${infoMobLink(m.id,mvpName(m))}</b> <span class="pill ${m.zone==="z"?"down":""}">${MVP_ZONES[m.zone]}</span>
        <div class="note">${mvpStats(m)}</div><div class="note">${esc(mapName(m.map)||m.map)}${door?` ${naviTag(`${mapCode(m.map)} ${door[0]} ${door[1]}`)}`:""}</div></div></div></td>
      <td class="mvpState"><div class="mvpBig" data-mvpt="${m.key}"></div><div class="note" data-mvps="${m.key}"></div><div class="mvpBar"><i data-mvpb="${m.key}"></i></div></td>
      <td class="note">${e?`killed ${mvpWhen(e.kt)}${e.x!=null?` <span title="Where it died">· ${e.x}, ${e.y}</span>`:""}${e.mine?" · by you":e.by?` · by ${esc(e.by)}`:""}`:"–"}${n>1?`<div>${n} kills logged</div>`:""}${mvpMyLine(m.key,now)}</td>
      <td class="acts">${mvpFightBtns(m,now)}
        <button type="button" class="small" data-mvpedit="${m.key}" aria-label="Edit ${esc(mvpLabel(m))}" title="Change the time, mark where it died, see its kills">✎</button>
        <button type="button" class="small" data-mvpcopy="${m.key}" ${e?"":"disabled"} aria-label="Copy ${esc(mvpLabel(m))} for Discord" title="${e?"Copy this one's timer for Discord":"Nothing to copy: no kill logged"}">Copy</button>
        ${mvpHideBtn(m)}</td></tr>`}).join("")
    ||`<tr><td colspan="5" class="note">No MVP matches.</td></tr>`;
  $("mvpWarn").value=c.warn;$("mvpSound").checked=c.sound;$("mvpNotify").checked=c.notify&&typeof Notification!=="undefined"&&Notification.permission==="granted";
  ["n","z"].forEach(z=>{$(`mvpWin_${z}_a`).value=mvpWin(z)[0];$(`mvpWin_${z}_b`).value=mvpWin(z)[1]});
  mvpTick(now)}
// Focus view: each MVP the filters show (not hidden ones) and when it spawns, soonest first, under the timeline. Its name opens ✎
// (the kill time); Start, Kill and Broadcast beside it. Drawn again only when something other than
// the times changes (those change in place, every second at times), keeping the button focused, so a click or Tab isn't lost
function renderMvpList(now){const el=$("mvpList"),on=MVPT.cfg.view==="focus";$("mvpCard").classList.toggle("mvpCompact",on);el.hidden=!on;if(!on)return;
  el.className=`mvpList mt ${MVPT.cfg.layout}`;
  const list=mvpOrder(MVP_SHOWN().filter(mvpLive),now);
  const times=[];let html=list.map(m=>{const st=mvpStat(m,now);
    const [t,sub]=st.s==="wait"?[`${mvpClock(st.A)}–${mvpClock(st.B)}`,`in ${mvpDur(st.A-now)}`]:st.s==="open"?[`now – ${mvpClock(st.B)}`,`${mvpDur(st.B-now)} left`]
      :st.s==="up"?["up",`since ${mvpClock(st.from)} (+${mvpHm(now-st.from)})`]:st.s==="stale"?["not known",""]:["not logged",""];
    times.push(`<b>${t}</b>${sub?`<span class="note">${sub}</span>`:""}`);
    return `<li class="${st.s==="stale"?"unknown":st.s}${mvpPinned(m)?" pinned":""}">${mobIcon(m.id,1,"mvpPic")}<span class="mvpLiName"><button type="button" data-mvpedit="${m.key}" title="Enter the kill broadcast's time, or now">${esc(mvpName(m))}</button>${m.zone==="z"?` <span class="pill down">PvP</span>`:""}</span><span class="mvpLiTime"></span><span class="mvpLiActs">${mvpPinBtn(m,true)}${mvpFightBtns(m,now,true)}</span></li>`}).join("")
    ||`<li class="note">No MVP matches.</li>`;
  // Online with the public board off and no guild board: nothing will come, so say why (Focus hides the board bar)
  if(mvpOnline()&&!mvpGuild()&&mvpPubOff())html=`<li class="note mvpLiOff">Switch to <b>Full</b> to join or make a guild board, or use <b>Offline</b>.</li>`+html;
  // the button focused (a name, 📌, Start, Kill or Broadcast) keeps the focus when the list is drawn again
  const fill=()=>el.querySelectorAll(".mvpLiTime").forEach((n,i)=>{if(n._t!==times[i]){n.innerHTML=times[i];n._t=times[i]}});
  if(html===el.dataset.drawn){fill();return}const f=document.activeElement,k=f&&el.contains(f)?["mvpedit","mvppin","mvpstart","mvpkill","mvpmsg"].find(a=>f.dataset[a]):null,kv=k&&f.dataset[k];
  el.innerHTML=html;el.dataset.drawn=html;fill();if(k)el.querySelector(`[data-${k}="${kv}"]`)?.focus()}
// the header's countdown to the online board's next update (mvpTimer reloads it once MVP_POLL has passed)
function mvpSyncTxt(){const el=$("mvpSync");if(el.hidden)return;const b=mvpBoard();
  el.textContent=b.busy?"Updating…":`Update in ${Math.max(1,Math.ceil((b.at+MVP_POLL-Date.now())/1000))}s`}
// once a second while the tab is open: the countdowns and bars, the timeline, and the whole list when a timer changes state
function mvpTick(now=Date.now()){const list=MVP_SHOWN(),sig=list.map(m=>m.key+mvpStat(m,now).s+(mvpFighting(m.key,now)!=null?"f":"")+(mvpPending(m.key,now)?"p":"")).sort().join();
  if(sig!==MVP_SIG&&MVP_SIG){MVP_SIG=sig;renderMvp();return}MVP_SIG=sig;
  list.forEach(m=>{const st=mvpStat(m,now),l=mvpLine(m,st,now),t=document.querySelector(`[data-mvpt="${m.key}"]`);if(!t)return;
    t.textContent=l.t;document.querySelector(`[data-mvps="${m.key}"]`).textContent=l.sub;
    document.querySelector(`[data-mvpb="${m.key}"]`).style.width=`${Math.max(0,Math.min(1,l.p))*100}%`});
  renderMvpNext(now,list.filter(mvpLive));renderMvpList(now);mvpSwTick(now);mvpSyncTxt();
  $("mvpNow").innerHTML=`<span class="note">Now</span> <b>${new Date(now).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"})}</b>`;
}
// the next three hours: a bar for each window, now at the left; an MVP up now gets a bar across the whole span, first
const MVP_SPAN_H=3;
function renderMvpNext(now,list){const el=$("mvpNext");el.hidden=!MVPT.cfg.timeline;if(el.hidden){el._sig="";return}
  const span=MVP_SPAN_H*36e5,end=now+span,pc=t=>Math.max(0,Math.min(100,(t-now)/span*100));
  const rows=list.map(m=>[m,mvpStat(m,now)]),upNow=rows.filter(([,st])=>st.s==="up").sort((a,b)=>a[1].from-b[1].from);
  const due=rows.filter(([,st])=>(st.s==="wait"&&st.A<end)||st.s==="open").sort((a,b)=>a[1].A-b[1].A);
  // each lane: its MVP, the bar's state, where it starts and how wide (% of the span), and what hovering it says
  const lanes=[...upNow.map(([m,st])=>({m,cls:"up",l:0,w:100,tip:`up for ${mvpDur(now-st.from)}, since ${mvpClock(st.from)}· its window was ${mvpClock(st.A)}–${mvpClock(st.B)}`})),
    ...due.map(([m,st])=>({m,cls:st.s,l:pc(st.A),w:Math.max(.8,pc(st.B)-pc(st.A)),tip:st.s==="open"?`window open ${mvpClock(st.A)}–${mvpClock(st.B)} · ${mvpDur(st.B-now)} left`:`window ${mvpClock(st.A)}–${mvpClock(st.B)} · opens in ${mvpDur(st.A-now)}`}))];
  const sig=lanes.map(x=>x.m.key+x.cls).join()+"|"+mvpClock(now);
  // the same lanes as drawn: the bars move and the words change in place, so a lane being hovered or focused stays as it is
  if(el._sig===sig){lanes.forEach(x=>{const n=el.querySelector(`[data-mvplane="${x.m.key}"]`);if(!n)return;
      const b=n.querySelector(".mvpTrack>i");b.style.left=x.l+"%";b.style.width=x.w+"%";
      n.querySelector(".mvpLaneTip").textContent=x.tip;n.querySelector(".mvpLaneTip").style.left=Math.min(x.l,70)+"%";n.setAttribute("aria-label",`${mvpLabel(x.m)}: ${x.tip}`)});return}
  el._sig=sig;
  const ticks=[1,2].map(h=>`<span class="mvpTickMark" style="left:${h/MVP_SPAN_H*100}%"><span>${mvpClock(now+h*36e5)}</span></span>`).join("");
  const f=document.activeElement,fk=f&&el.contains(f)?f.dataset.mvplane:null;
  // hovering a lane (or tabbing to it) shows its window over the bar
  el.innerHTML=lanes.length?`<div class="mvpLanes">${lanes.map(x=>`<div class="mvpLane" tabindex="0" data-mvplane="${x.m.key}" aria-label="${esc(`${mvpLabel(x.m)}: ${x.tip}`)}"><span class="mvpLaneName">${esc(mvpLabel(x.m))}</span><span class="mvpTrack">${ticks}<i class="${x.cls}" style="left:${x.l}%;width:${x.w}%"></i><span class="mvpLaneTip" style="left:${Math.min(x.l,70)}%">${esc(x.tip)}</span></span></div>`).join("")}</div>`
    :`<div class="note">Nothing is up, and no window opens in the next ${MVP_SPAN_H} hours for the timers logged.</div>`;
  if(fk){const x=el.querySelector(`[data-mvplane="${fk}"]`);if(x)x.focus()}}

// ---- logging a kill ----
// a kill at kt: the timer, and the kill's history (a time within a minute of a logged kill replaces it rather than adding one)
function mvpLog(key,kt,x,y){mvpSave(o=>{const s=mvpSrv(o),h=(s.h[key]||[]).filter(k=>Math.abs(k.kt-kt)>6e4),e={kt};if(x!=null&&y!=null){e.x=x;e.y=y}
  s.t[key]=e;s.h[key]=[e,...h].sort((a,b)=>b.kt-a.kt).slice(0,MVP_HIST)})}
// the timer from a kill at now (Broadcast, or Kill when no broadcast came yet): false when it wasn't logged (cancelled, or no login online)
const mvpBack=(m,t)=>`back between ${mvpClock(t+mvpWin(m.zone)[0]*6e4)} and ${mvpClock(t+mvpWin(m.zone)[1]*6e4)}`;
// the kill logged in the last 20 minutes, which a second press asks about
const mvpJust=(m,now)=>{const e=mvpSrv().t[m.key];return e&&now-e.kt<Math.min(20,mvpWin(m.zone)[0])*6e4?e:null};
const mvpAgain=(m,now)=>{const e=mvpJust(m,now);return !e||confirm(`${mvpLabel(m)} was logged killed ${mvpDur(now-e.kt)} ago. Log another kill now?`)};
function mvpKill(key,now=Date.now(),msg=null,ask=true){const m=MVP_BY_KEY.get(key);
  if(ask&&!mvpAgain(m,now))return false;
  msg=msg||`${mvpLabel(m)} killed at ${mvpClock(now)}: ${mvpBack(m,now)}. Press ✎ to change the time or mark where it died.`;
  if(mvpOnline()){if(mvpNeedLogin())return false;
    mvpSend([{mvp:key,killed_at:new Date(now).toISOString()}],n=>showToast(n?msg:`Someone logged this kill already: it's on the board.`,6000));return true}
  mvpLog(key,now);renderMvp();showToast(msg,6000);return true}

// ---- your own fight: Start when you begin on it, Kill when it falls, Broadcast when the kill broadcast shows. The respawn
// counts from the broadcast, so the timer takes the broadcast's time; Kill logs the timer at once from when it fell, and Broadcast moves
// it on. The fight's length and the gap to the broadcast are this browser's, Online too (the board keeps only the kill) ----
const MVP_MSG_MIN=10;
const mvpLocal=(o=MVPT)=>o.servers[o.server];
const mvpClockS=t=>new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"});
// when you pressed Start on it, while that fight goes on
const mvpFighting=(key,now=Date.now())=>{const s=mvpLocal().f[key];return s!=null&&now-s<MVP_FIGHT_H*36e5&&s<=now+6e4?s:null};
// the kill you pressed Kill on whose broadcast hasn't come yet (within MVP_MSG_MIN minutes)
const mvpPending=(key,now=Date.now())=>{const x=(mvpLocal().my[key]||[])[0];return x&&x.d!=null&&x.m==null&&now-x.d<MVP_MSG_MIN*6e4?x:null};
function mvpStart(key){const m=MVP_BY_KEY.get(key),s=mvpFighting(key);
  if(s!=null){if(!confirm(`Stop ${mvpLabel(m)}'s fight timer (${mvpDur(Date.now()-s)}) without a kill?`))return;mvpSave(o=>{delete mvpLocal(o).f[key]});renderMvp();return}
  // a fight going on goes to the top of the list (📌), and stays there until unpinned
  mvpSave(o=>{mvpLocal(o).f[key]=Date.now();o.cfg.pin=Object.assign(objOr(o.cfg.pin),{[key]:true})});renderMvp();showToast(`${mvpLabel(m)}: fight timer started and pinned to the top. Press Kill when it falls.`)}
function mvpDie(key){const m=MVP_BY_KEY.get(key),now=Date.now(),s=mvpFighting(key,now);
  // a fight you timed is a new kill; without one, a second press soon after a kill asks first
  if(s==null&&!mvpAgain(m,now))return;
  mvpSave(o=>{const L=mvpLocal(o);delete L.f[key];L.my[key]=[{...(s!=null?{s}:{}),d:now},...(L.my[key]||[])].slice(0,MVP_HIST)});
  const msg=`${mvpLabel(m)} fell at ${mvpClockS(now)}${s!=null?` after a ${mvpDur(now-s)} fight`:""}. Press Broadcast when the kill broadcast shows: the respawn counts from it.`;
  if(!mvpKill(key,now,msg,false))renderMvp()}
function mvpMsg(key){const m=MVP_BY_KEY.get(key),now=Date.now(),p=mvpPending(key,now),s=mvpFighting(key,now);
  if(!p){// no Kill pressed: the broadcast is the kill, as Killed was. After someone else's Kill on the online board it's that kill's
    // broadcast, not another kill, so it never asks: within MVP_MSG_MIN minutes the database keeps theirs (there's nothing to send),
    // later the broadcast goes on the board, unless you logged one yourself since
    const e=mvpOnline()?mvpJust(m,now):null,theirs=!!e&&!e.mine,same=theirs&&now-e.kt<MVP_MSG_MIN*6e4,x0=(mvpLocal().my[key]||[])[0],mineToo=!!x0&&Math.abs(now-mvpFightAt(x0))<20*6e4;
    if(!same&&!mvpKill(key,now,null,!theirs||mineToo))return;
    mvpSave(o=>{const L=mvpLocal(o);delete L.f[key];if(!(same&&mineToo))L.my[key]=[{...(s!=null?{s}:{}),m:now},...(L.my[key]||[])].slice(0,MVP_HIST)});renderMvp();
    if(same)showToast(`${mvpLabel(m)}: ${e.by||"someone"} logged this kill ${mvpDur(now-e.kt)} ago, so it's on the board already: ${mvpBack(m,e.kt)}.`,7000);return}
  mvpSave(o=>{const x=(mvpLocal(o).my[key]||[])[0];if(x&&x.d===p.d)x.m=now});
  const gap=mvpDur(now-p.d),msg=`${mvpLabel(m)}: the broadcast came ${gap} after it fell. Timer from ${mvpClockS(now)}: ${mvpBack(m,now)}.`;
  if(mvpOnline()){const e=mvpSrv().t[key];
    // your own kill on the board, from Kill: moved to the broadcast's time
    if(e&&e.mine&&e.id&&Math.abs(e.kt-p.d)<6e4){sb(`/rest/v1/mvp_kills?id=eq.${+e.id}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({killed_at:new Date(now).toISOString()})})
      .then(()=>{showToast(msg,6000);return mvpLoad(true)}).catch(err=>showToast("Couldn't move the kill to the broadcast's time: "+mvpErr(err),6000));renderMvp();return}
    // nothing on the board near it (Kill wasn't logged there): the broadcast logs it
    if(!e||Math.abs(e.kt-p.d)>MVP_MSG_MIN*6e4){if(!mvpKill(key,now,msg,false))renderMvp();return}
    renderMvp();showToast(`${mvpLabel(m)}: the broadcast came ${gap} after it fell. The board keeps the kill as logged${mvpLoggedIn()?"":" (log in with Discord to move your kills to the broadcast's time)"}.`,7000);return}
  // offline: the timer Kill logged moves to the broadcast's time, keeping its spot
  const e=mvpSrv().t[key],own=e&&e.kt===p.d;
  mvpSave(o=>{const S=mvpSrv(o);S.h[key]=(S.h[key]||[]).filter(k=>k.kt!==p.d)});
  mvpLog(key,now,own?e.x:null,own?e.y:null);renderMvp();showToast(msg,6000)}

// ---- the edit dialog: the kill time, where it died (a click on the room's picture), and the kills logged ----
let MVP_ED=null;// {key, x, y, old: the kill time it opened with}
function mvpEdit(key){const m=MVP_BY_KEY.get(key),e=mvpSrv().t[key],on=mvpOnline();
  MVP_ED={key,x:e?e.x??null:null,y:e?e.y??null:null,old:e&&e.kt!=null?e.kt:null,on,id:on&&e&&e.mine?e.id:null};
  // online: Save logs a kill (or fixes yours); Delete takes back your own. Logged out, the dialog only shows the kills
  const can=!on||mvpCanLog();$("mvpDlgSave").disabled=!can;$("mvpDlgSave").title=can?"":mvpGuild()?"Set your name for this guild board, or log in with Discord":"Log in with Discord to log kills online";
  $("mvpDlgClear").hidden=on&&!(e&&e.id&&(e.mine||mvpMod()));$("mvpDlgClear").textContent=on?(e&&e.mine?"Delete my kill":"Delete this kill"):"Clear timer";
  if(on)mvpHistLoad(key);
  $("mvpDlgTitle").innerHTML=`${mobIcon(m.id,1,"mvpPic")}<span>${esc(mvpName(m))} <span class="pill ${m.zone==="z"?"down":""}">${MVP_ZONES[m.zone]}</span></span>`;
  const door=mvpDoor(m);
  $("mvpDlgSub").innerHTML=`${esc(mapName(m.map)||m.map)} MVP room${m.zone==="z"?" (PvP channel)":""}${door?` · way in ${naviTag(`${mapCode(m.map)} ${door[0]} ${door[1]}`)}${m.zone==="z"?" on the PvP channel":""}`:""}`;
  // Kill broadcast at: now, for a new kill; while it's still waiting to respawn, the logged kill's time (to fix it or mark where it died)
  $("mvpKt").value=dtLocal(e&&e.kt!=null&&mvpStat(m).s==="wait"?e.kt:Date.now());renderMvpDlg();$("mvpDlg").showModal()}
function renderMvpDlg(){const m=MVP_BY_KEY.get(MVP_ED.key),h=mvpSrv().h[m.key]||[],[w,hh]=m.size,sq=Math.max(w,hh),v=typeof MINIMAPS!=="undefined"&&MINIMAPS[m.map];
  const at=(x,y)=>`left:${((sq-w)/2+x)/sq*100}%;top:${((sq-hh)/2+hh-y)/sq*100}%`;
  const spots=h.filter(k=>k.x!=null&&!(k.kt===MVP_ED.old&&MVP_ED.x!=null)).map(k=>`<span class="mvpSpot old" style="${at(k.x,k.y)}" title="${esc(`${mvpWhen(k.kt)} (${k.x}, ${k.y})`)}"></span>`).join("");
  $("mvpPic").innerHTML=v?`<img src="img/maps/${esc(m.map)}.png?v=${v}" alt="Map of the room" width="512" height="512">${spots}${MVP_ED.x!=null?`<span class="mvpSpot" style="${at(MVP_ED.x,MVP_ED.y)}"></span>`:""}`:`<div class="note">No picture of this room.</div>`;
  $("mvpX").value=MVP_ED.x??"";$("mvpY").value=MVP_ED.y??"";
  const gaps=h.slice(0,-1).map((k,i)=>k.kt-h[i+1].kt),[a]=mvpWin(m.zone),short=gaps.length?Math.min(...gaps):null;
  const on=MVP_ED.on,adm=on&&mvpMod();
  $("mvpHist").innerHTML=h.length?`<table class="mvpHistT"><thead><tr><th>Killed</th><th title="Since the kill before it: the shortest one is the most the respawn can be">Gap</th><th>Spot</th>${on?"<th>By</th><th></th>":""}</tr></thead><tbody>${h.map((k,i)=>`<tr><td>${esc(mvpWhen(k.kt))}</td><td class="mono">${gaps[i]!=null?esc(mvpDur(gaps[i])):"–"}</td><td class="mono">${k.x!=null?`${k.x}, ${k.y}`:"–"}</td>${on?`<td>${k.mine?"you":esc(k.by||"–")}</td><td>${k.mine||adm?`<button type="button" class="small" data-mvpdel="${k.id}" aria-label="Delete this kill" title="Delete this kill from the online timers">✕</button>`:""}</td>`:""}</tr>`).join("")}</tbody></table>
    ${short!=null?`<div class="note ${short<a*6e4-6e4?"bad":""}">Shortest gap ${esc(mvpDur(short))}${short<a*6e4-6e4?`: shorter than the ${a} minutes the window opens at, so the respawn may be quicker than set (or a kill time is off)`:""}.</div>`:""}`
    :`<div class="note">No kills logged yet.</div>`;
  $("mvpHist").insertAdjacentHTML("beforeend",mvpMyHist(m.key))}
// your own kills of it (Start, Kill, Broadcast): when, how long the fight took and how long after it fell the broadcast came, with the
// quickest fight and the usual wait for the message
function mvpMyHist(key){const my=mvpLocal().my[key]||[];if(!my.length)return "";
  const fights=my.filter(x=>x.s!=null&&x.d!=null).map(x=>x.d-x.s),gaps=my.filter(x=>x.d!=null&&x.m!=null).map(x=>x.m-x.d);
  const avg=a=>a.reduce((s,x)=>s+x,0)/a.length,sum=[fights.length?`quickest fight ${mvpDur(Math.min(...fights))}, average ${mvpDur(avg(fights))}`:"",gaps.length?`the broadcast ${mvpDur(avg(gaps))} after it fell, on average`:""].filter(Boolean);
  return `<div class="mt"><b>Your kills</b> <span class="note">(Start, Kill and Broadcast, in this browser)</span></div>
    <table class="mvpHistT"><thead><tr><th>Started</th><th>Fell</th><th>Fight</th><th title="How long after it fell the kill broadcast showed">Broadcast</th></tr></thead><tbody>${my.map(x=>`<tr><td>${x.s!=null?esc(mvpWhen(x.s)):"–"}</td><td>${x.d!=null?esc(mvpClockS(x.d)):"–"}</td><td class="mono">${x.s!=null&&x.d!=null?esc(mvpDur(x.d-x.s)):"–"}</td><td class="mono">${x.m!=null?esc(x.d!=null?`+${mvpDur(x.m-x.d)}`:mvpClockS(x.m)):"–"}</td></tr>`).join("")}</tbody></table>
    ${sum.length?`<div class="note">${esc(sum.join("; "))}.</div>`:""}`}
function mvpDlgSave(){const kt=Date.parse($("mvpKt").value);if(!Number.isFinite(kt)){showToast("Pick the time it died.");return}
  if(kt>Date.now()+6e4){showToast("That time is still to come.");return}
  if(MVP_ED.on){mvpDlgSaveOnline(kt);return}
  const key=MVP_ED.key;mvpSave(o=>{const s=mvpSrv(o);if(MVP_ED.old!=null&&MVP_ED.old!==kt)s.h[key]=(s.h[key]||[]).filter(k=>k.kt!==MVP_ED.old)});
  mvpLog(key,kt,MVP_ED.x,MVP_ED.y);$("mvpDlg").close();renderMvp()}
function mvpDlgClear(){const m=MVP_BY_KEY.get(MVP_ED.key);
  if(MVP_ED.on){const e=mvpSrv().t[m.key];if(e&&e.id&&confirm(`Delete ${e.mine?"your":"this"} kill of ${mvpLabel(m)} from the online timers?`))mvpDel(e.id,true);return}if(!confirm(`Clear ${mvpLabel(m)}'s timer? Its logged kills stay.`))return;
  mvpSave(o=>{delete mvpSrv(o).t[m.key]});$("mvpDlg").close();renderMvp()}
$("mvpPic").addEventListener("click",e=>{const img=$("mvpPic").querySelector("img");if(!img)return;const r=img.getBoundingClientRect(),m=MVP_BY_KEY.get(MVP_ED.key),[w,h]=m.size,sq=Math.max(w,h);
  const x=Math.round((e.clientX-r.left)/r.width*sq-(sq-w)/2),y=Math.round(h-((e.clientY-r.top)/r.height*sq-(sq-h)/2));
  if(x<0||y<0||x>=w||y>=h)return;MVP_ED.x=x;MVP_ED.y=y;renderMvpDlg()});
$("mvpDlg").addEventListener("change",e=>{if(e.target.id==="mvpX"||e.target.id==="mvpY"){const m=MVP_BY_KEY.get(MVP_ED.key),x=mvpCell($("mvpX").value),y=mvpCell($("mvpY").value);
  if(x!=null&&y!=null&&x<m.size[0]&&y<m.size[1]){MVP_ED.x=x;MVP_ED.y=y}else if($("mvpX").value===""&&$("mvpY").value===""){MVP_ED.x=MVP_ED.y=null}renderMvpDlg()}});
$("mvpDlg").addEventListener("click",e=>{const b=e.target.closest("button");if(e.target===$("mvpDlg")||b&&b.hasAttribute("data-mvpclose")){$("mvpDlg").close();return}if(!b)return;
  if(b.dataset.mvpago!=null)$("mvpKt").value=dtLocal(Date.now()-+b.dataset.mvpago*6e4);
  if(b.id==="mvpSpotClear"){MVP_ED.x=MVP_ED.y=null;renderMvpDlg()}
  if(b.dataset.mvpdel){if(confirm("Delete this kill from the online timers?"))mvpDel(+b.dataset.mvpdel,false);return}
  if(b.id==="mvpDlgSave")mvpDlgSave();if(b.id==="mvpDlgClear")mvpDlgClear()});

// ---- sharing: Discord timestamps (<t:unix:t> shows in each reader's own time) and a share code, which Paste timers reads back ----
// MVP1 <server> <key>:<kill, unix seconds in base 36>[:x:y] …, short enough for Discord's 2,000 characters
const mvpCode=(keys=null)=>`MVP1 ${MVPT.server} `+MVP_LIST.filter(m=>!keys||keys.includes(m.key)).map(m=>[m,mvpSrv().t[m.key]]).filter(([,e])=>e).map(([m,e])=>`${m.key}:${Math.round(e.kt/1000).toString(36)}${e.x!=null?`:${e.x}:${e.y}`:""}`).join(" ");
function mvpDiscord(){const now=Date.now(),u=t=>Math.round(t/1000),list=MVP_LIST.filter(m=>mvpLive(m)&&(!MVPT.cfg.zone||m.zone===MVPT.cfg.zone)).sort((a,b)=>mvpSort(a,b,now));
  const lines=list.map(m=>{const st=mvpStat(m,now);
    if(st.s==="wait")return `**${mvpName(m)}** · ${MVP_ZONES[m.zone]} · <t:${u(st.A)}:t>–<t:${u(st.B)}:t> (<t:${u(st.A)}:R>)`;
    if(st.s==="open")return `**${mvpName(m)}** · ${MVP_ZONES[m.zone]} · window open until <t:${u(st.B)}:t>`;
    if(st.s==="up")return `**${mvpName(m)}** · ${MVP_ZONES[m.zone]} · up since <t:${u(st.from)}:t>`;return null}).filter(Boolean);
  const srv=(MKT_SERVERS.find(([k])=>k===MVPT.server)||[,""])[1];
  return `MVP timers, ${srv} (<t:${u(now)}:t>)\n${lines.join("\n")||"No timers logged."}\n\`${mvpCode()}\``}
// one MVP's timer for Discord (a row's Copy): its kill, its window, and the code for just it
function mvpDiscordOne(key){const m=MVP_BY_KEY.get(key),now=Date.now(),u=t=>Math.round(t/1000),st=mvpStat(m,now),e=st.e;if(!e)return null;
  const head=`**${mvpName(m)}** · ${MVP_ZONES[m.zone]}`,when=`killed <t:${u(e.kt)}:t>`;
  const next=st.s==="wait"?`back <t:${u(st.A)}:t>–<t:${u(st.B)}:t> (<t:${u(st.A)}:R>)`:st.s==="open"?`window open until <t:${u(st.B)}:t>`:st.s==="up"?`up since <t:${u(st.from)}:t>`:"";
  return `${head} · ${when}${next?` · ${next}`:""}\n\`${mvpCode([key])}\``}
// read pasted text: every share code in it; a timer takes the pasted kill when it's newer than its own (and the kill joins its history)
// ---- kill calls from a guild's Discord channel, copied as Discord gives them: a header per message group ("Player Four [GH], — Yesterday
// at 4:20 PM", "Today at 9:14 PM", "12/12/2026 9:14 PM", or the bare time), then lines like "gtb pvp" or "moonie norm". Each line is
// a kill at its group's time (Discord groups an author's messages within a few minutes under one header, so a later one in a group
// counts at the header's time). No header anywhere: the kills are now. A line is an MVP's name or a nickname, and its room: norm /
// normal / n / pve (typos starting with "nor" too) or pvp / pk ----
const MVP_NICK={1086:["gtb","golden bug","bug","golden thief"],1150:["moonie","moonlight","mf","moon","moonlight flower"],1046:["dopple","doppel","dop","doppleganger","doppelganger"],
  1087:["oh","orc hero","ork hero","hero"],1190:["ol","orc lord","ork lord","lord"],1038:["osi","osiris"],1511:["amon","amon ra","amonra","ar"],1039:["bapho","baph","baphomet"],
  1147:["maya"],1159:["phree","phreeoni","phre"],1389:["drac","dracula"],1251:["stormy","storm knight"],1252:["hati","garm"]};
const mvpNorm=t=>String(t).toLowerCase().replace(/[^a-z0-9 ]+/g," ").replace(/\s+/g," ").trim();
// each nickname (and each MVP's own name) → its monster id, longest first so "orc hero" wins over "hero"
const mvpNicks=()=>{const ids=[...new Set(MVP_LIST.map(m=>m.id))],out=[];
  ids.forEach(id=>{const nm=mvpNorm(mvpName(MVP_LIST.find(m=>m.id===id)));new Set([nm,nm.replace(/ /g,""),...(MVP_NICK[id]||[])]).forEach(a=>out.push([a,id]))});
  return out.sort((a,b)=>b[0].length-a[0].length)};
const MVP_ZONE_N=/^(n|nm|nrm|pve|nor\w*|nro\w*|nomr\w*|norma\w*)$/,MVP_ZONE_Z=/^(pvp|pk|pvpe|z)$/;
// a kill call: [the MVP's id, "n" | "z"], or null
function mvpCall(txt,nicks=mvpNicks()){const w=mvpNorm(txt).split(" ").filter(Boolean);let zone=null;
  const rest=w.filter(t=>{if(!zone&&MVP_ZONE_Z.test(t)){zone="z";return false}if(!zone&&MVP_ZONE_N.test(t)){zone="n";return false}return true}).join(" ");
  if(!zone||!rest)return null;const hit=nicks.find(([a])=>rest===a||rest.startsWith(a+" "));return hit?[hit[1],zone]:null}
// the day order the browser writes dates in (Discord writes them the same way): "dmy" or "mdy"
const mvpDayFirst=()=>{try{const p=new Intl.DateTimeFormat(undefined,{day:"numeric",month:"numeric",year:"numeric"}).formatToParts(new Date(2026,10,25));return p.findIndex(x=>x.type==="day")<p.findIndex(x=>x.type==="month")}catch(e){return true}};
// a header's time (ms), or null for a line that isn't one
const MVP_HEAD=/(?:^|[—–]\s*|^\[)\s*(?:(today|yesterday)\s+at\s+|(\d{1,4})[\/.-](\d{1,2})[\/.-](\d{1,4}),?\s+(?:at\s+)?)?(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?\]?\s*$/i;
function mvpHeadTime(line,now){const m=line.trim().match(MVP_HEAD);if(!m)return null;
  // a bare time only on a line of its own or after the author's dash: "back at 3:30" isn't a header
  if(!m[1]&&!m[2]&&!/[—–]/.test(line)&&!/^\s*\[?\d{1,2}:\d{2}/.test(line))return null;
  let h=+m[5];const mi=+m[6],ap=(m[7]||"").toLowerCase()[0];if(ap==="p"&&h<12)h+=12;if(ap==="a"&&h===12)h=0;if(h>23||mi>59)return null;
  const d=new Date(now);
  if(m[2]){let a=+m[2],b=+m[3],y=+m[4];if(a>31){[y,a,b]=[a,b,y]}else{if(a>12||(b<=12&&mvpDayFirst()))[a,b]=[b,a]}if(y<100)y+=2000;
    // a, b: month, day
    d.setFullYear(y,a-1,b)}
  else if((m[1]||"").toLowerCase()==="yesterday")d.setDate(d.getDate()-1);
  d.setHours(h,mi,0,0);let t=d.getTime();
  // a bare time later than now is yesterday's
  if(!m[1]&&!m[2]&&t>now+6e4)t-=864e5;return t}
// read a chat: {kills: [{key, kt, line}], skipped: [lines that look like neither a header nor a call], timed: whether it had headers}
function mvpChat(txt,now=Date.now()){const nicks=mvpNicks(),kills=[],skipped=[];let at=null,timed=false;
  String(txt||"").split(/\r?\n/).forEach(raw=>{const line=raw.replace(/\(edited\)/gi,"").trim();if(!line||/^MVP1 /.test(line)||/^`?MVP1 /.test(line))return;
    const t=mvpHeadTime(line,now);if(t!=null){at=t;timed=true;return}
    // compact mode: "[2:05 PM] Player Four: gtb pvp"
    const cm=line.match(/^\[(\d{1,2}:\d{2}(?:\s*[ap]\.?m\.?)?)\]\s*[^:]+:\s*(.+)$/i);
    let msg=line;if(cm){const t2=mvpHeadTime(cm[1],now);if(t2!=null){at=t2;timed=true}msg=cm[2]}
    msg.split(/[,;&+/]| and /i).forEach(part=>{const c=mvpCall(part,nicks);if(!c){if(mvpNorm(part)&&part===msg&&mvpNorm(part).split(" ").length<=5)skipped.push(line);return}
      const m=MVP_LIST.find(x=>x.id===c[0]&&x.zone===c[1]);if(m)kills.push({key:m.key,kt:at,line})})});
  if(!timed)kills.forEach(k=>k.kt=Math.floor(now/6e4)*6e4);
  return {kills:kills.filter(k=>k.kt!=null&&k.kt<=now+6e4),skipped:[...new Set(skipped)].slice(0,8),timed}}
// read pasted text: every share code in it, and kill calls from a chat. A timer takes a pasted kill when it's newer than its own;
// every pasted kill joins its MVP's history. null: nothing in it
// what a paste holds: [{srv, key, e}], the share codes' timers first, then the chat's kills (oldest first) on the server picked
function mvpPasteRead(txt,now=Date.now()){const codes=[...String(txt||"").matchAll(/MVP1 (\w+)((?: [a-z0-9_]+:[0-9a-z]+(?::\d+:\d+)?)+)/g)],chat=mvpChat(txt,now),items=[];
  codes.forEach(([,srv,body])=>{if(!MKT_SERVERS.some(([k])=>k===srv))return;
    body.trim().split(" ").forEach(p=>{const [key,t,x,y]=p.split(":");if(!MVP_BY_KEY.has(key))return;
      const ms=parseInt(t,36)*1000,e=mvpEntry({kt:ms,x,y});
      if(e&&ms<=now+6e4)items.push({srv,key,e})})});
  [...chat.kills].sort((a,b)=>a.kt-b.kt).forEach(k=>items.push({srv:MVPT.server,key:k.key,e:{kt:k.kt}}));
  return {items,chat}}
function mvpPaste(txt,now=Date.now()){const {items,chat}=mvpPasteRead(txt,now);if(!items.length)return null;
  let n=0,old=0,other=null;const keys=new Set();
  const put=(s,key,e)=>{const ms=e.kt,cur=s.t[key],curT=cur?cur.kt:0;
    s.h[key]=[e,...(s.h[key]||[]).filter(k=>Math.abs(k.kt-ms)>6e4)].sort((a,b)=>b.kt-a.kt).slice(0,MVP_HIST);
    if(ms<=curT){if(!keys.has(key))old++;return}s.t[key]=e;if(!keys.has(key)){n++;keys.add(key)}};
  mvpSave(o=>items.forEach(({srv,key,e})=>{if(srv!==o.server)other=srv;put(o.servers[srv],key,e)}));
  return {n,old,other,chat:chat.kills.length,skipped:chat.skipped,timed:chat.timed}}
// what the paste box would add, as it's typed: the kills read from a chat, and the lines it couldn't read
function renderMvpPastePreview(){const txt=$("mvpPasteTxt").value,ch=mvpChat(txt),code=/MVP1 \w+ /.test(txt),el=$("mvpPastePrev");
  if(!ch.kills.length&&!ch.skipped.length){el.innerHTML=code?'<div class="note">A share code: its timers go in as they are.</div>':"";return}
  const ks=[...ch.kills].sort((a,b)=>b.kt-a.kt);
  el.innerHTML=`${ks.length?`<div class="note">${ks.length} kill${ks.length===1?"":"s"} read${ch.timed?" at their messages' times":", none with a time: logged as now"}${code?", and a share code":""}:</div>
    <table class="mvpHistT"><tbody>${ks.map(k=>{const m=MVP_BY_KEY.get(k.key);return `<tr><td>${esc(mvpWhen(k.kt))}</td><td class="name"><b>${esc(mvpName(m))}</b> <span class="pill ${m.zone==="z"?"down":""}">${MVP_ZONES[m.zone]}</span></td><td class="note">${esc(k.line)}</td></tr>`}).join("")}</tbody></table>`:""}
    ${ch.skipped.length?`<div class="note mt">Not read: ${ch.skipped.map(l=>`“${esc(l)}”`).join(", ")}. A call is the MVP and its room: <i>gtb norm</i>, <i>moonie pvp</i>.</div>`:""}`}

// ---- alerts: a few minutes before a window opens (cfg.warn) and when it opens, for the timers not muted. A toast always, a sound
// and a desktop notification when they're on. Only while the page is open somewhere; each fires once (MVP_FIRED) ----
const MVP_FIRED=new Set();let MVP_AC=null;
function mvpBeep(open){try{MVP_AC=MVP_AC||new (window.AudioContext||window.webkitAudioContext)();const c=MVP_AC,t=c.currentTime;
  (open?[880,1175,1568]:[660,880]).forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=f;o.type="sine";
    g.gain.setValueAtTime(.0001,t+i*.18);g.gain.exponentialRampToValueAtTime(.25,t+i*.18+.02);g.gain.exponentialRampToValueAtTime(.0001,t+i*.18+.16);
    o.connect(g).connect(c.destination);o.start(t+i*.18);o.stop(t+i*.18+.18)})}catch(e){}}
function mvpAlert(m,st,kind){const c=MVPT.cfg,msg=kind==="open"?`${mvpLabel(m)}: window open until ${mvpClock(st.B)}`:`${mvpLabel(m)}: window opens in ${mvpDur(st.A-Date.now())} (${mvpClock(st.A)})`;
  showToast(msg,8000);if(c.sound)mvpBeep(kind==="open");
  if(c.notify&&typeof Notification!=="undefined"&&Notification.permission==="granted")try{new Notification(kind==="open"?"MVP window open":"MVP window soon",{body:msg,tag:m.key})}catch(e){}}
function mvpCheck(){const now=Date.now(),c=MVPT.cfg;
  MVP_LIST.forEach(m=>{if(c.mute[m.key]||!mvpLive(m))return;const st=mvpStat(m,now);if(st.s!=="wait"&&st.s!=="open")return;
    const id=m.key+"@"+st.A;
    if(st.s==="wait"&&c.warn>0&&now>=st.A-c.warn*6e4&&!MVP_FIRED.has(id+"w")){MVP_FIRED.add(id+"w");mvpAlert(m,st,"warn")}
    // not for a window that opened a while before the page did
    if(st.s==="open"&&now-st.A<2*6e4&&!MVP_FIRED.has(id+"o")){MVP_FIRED.add(id+"o");mvpAlert(m,st,"open")}})}
// what's already due when the page opens doesn't ring
function mvpQuiet(){MVP_LIST.forEach(m=>{const st=mvpStat(m);if(st.s==="wait"&&st.A-Date.now()<MVPT.cfg.warn*6e4)MVP_FIRED.add(m.key+"@"+st.A+"w")})}
// once every script has run (see mvpShared)
const mvpAfterLoad=fn=>{if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",fn);else setTimeout(fn)};
mvpAfterLoad(()=>{if(!mvpOnline())mvpQuiet()});
// online: the board again every 10 seconds (every 30 while the page is hidden, for the alerts), and at once when you log in or out
let MVP_WHO;
(function mvpTimer(){setTimeout(()=>{if(mvpOnline()){const who=typeof AUTH!=="undefined"&&AUTH?AUTH.user.id:null;mvpLoad(who!==MVP_WHO);MVP_WHO=who}
  mvpCheck();if(TAB_ON==="mvp")mvpTick();mvpTimer()},1000)})();
// an invite link opened (…#mvp=<code>): the tracker, online, with that board joined. Read as the script loads, since the page puts
// the open tab's name in the address bar after that; then taken out of the address bar, so it isn't shared on by accident
const MVP_INVITE_AT=(String(location.hash||"").match(/^#mvp=([a-z0-9]{12,40})$/i)||[])[1];
function mvpOpenInvite(code){if(!code)return;code=code.toLowerCase();
  if(!mvpShared()){showToast("Guild boards aren't available on this copy of the planner.",6000);return}
  try{history.replaceState(null,"",location.pathname+location.search+"#mvp-tracker")}catch(e){}
  mvpSave(o=>{o.cfg.mode="online"});showTab("mvp");mvpGuildJoin(code)}
if(MVP_INVITE_AT)mvpAfterLoad(()=>mvpOpenInvite(MVP_INVITE_AT));
// the public board's switch: once the page has loaded, and again every 10 minutes
mvpAfterLoad(()=>{mvpPublicLoad();setInterval(mvpPublicLoad,6e5)});
addEventListener("hashchange",()=>{const m=String(location.hash||"").match(/^#mvp=([a-z0-9]{12,40})$/i);if(m)mvpOpenInvite(m[1])});
// another browser tab logged a kill or changed a setting
addEventListener("storage",e=>{if(e.key!==MVP_KEY)return;MVPT=mvpRead();if(TAB_ON==="mvp")renderMvp()});

// ---- the tab's controls ----
$("mvpCard").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
  if(b.id==="mvpLogin"){login();return}
  if(b.id==="mvpGuildNew"||b.id==="mvpGuildJoin"){MVP_GFORM=b.id==="mvpGuildNew"?"new":"join";renderMvpMode();$("mvpGuildIn").focus();return}
  if(b.id==="mvpGuildX"){MVP_GFORM="";renderMvpMode();return}
  if(b.id==="mvpGuildGo"){const v=$("mvpGuildIn").value;if(MVP_GFORM==="join")mvpGuildJoin(v);else mvpGuildNew(v);return}if(b.id==="mvpGuildLeave"){mvpGuildLeave();return}
  if(b.id==="mvpGuildInvite"){const g=mvpGuildCfg();if(g)copyText(mvpInvite(g.code),`${g.name}'s invite link is copied: post it where only your guild sees it. Anyone with it sees the board.`);return}
  if(b.id==="mvpGuildCopy"){const g=MVPT.cfg.guilds.find(x=>x.code===MVPT.cfg.board);if(g)copyText(g.code,`${g.name}'s code is copied: give it to guildmates only. Anyone with it sees the board.`);return}
  if(b.dataset.mvpzone!=null){mvpSave(o=>{o.cfg.zone=b.dataset.mvpzone});renderMvp();return}
  if(b.dataset.mvpstart){mvpStart(b.dataset.mvpstart);return}
  if(b.dataset.mvppin){const k=b.dataset.mvppin;mvpSave(o=>{o.cfg.pin=objOr(o.cfg.pin);if(o.cfg.pin[k])delete o.cfg.pin[k];else o.cfg.pin[k]=true});renderMvp();return}
  if(b.dataset.mvpkill){mvpDie(b.dataset.mvpkill);return}
  if(b.dataset.mvpmsg){mvpMsg(b.dataset.mvpmsg);return}
  if(b.dataset.mvpedit){mvpEdit(b.dataset.mvpedit);return}
  if(b.dataset.mvpcopy){const t=mvpDiscordOne(b.dataset.mvpcopy);if(t)copyText(t,`${mvpLabel(MVP_BY_KEY.get(b.dataset.mvpcopy))} copied for Discord.`);return}
  if(b.dataset.mvpmute){const k=b.dataset.mvpmute;mvpSave(o=>{if(o.cfg.mute&&o.cfg.mute[k])delete o.cfg.mute[k];else o.cfg.mute=Object.assign(objOr(o.cfg.mute),{[k]:true})});renderMvp();return}
  if(b.id==="mvpCopy"){const t=mvpDiscord();copyText(t,t.length>2000?`Copied, but it's ${fmtN(t.length)} characters and Discord takes 2,000: pick Normal or PvP and copy each.`:"Copied for Discord: paste it in your guild's channel. Guildmates can paste the message into Paste timers.")}
  if(b.id==="mvpPasteBtn"){const d=$("mvpPasteDlg");$("mvpPasteTxt").value="";$("mvpPasteMsg").textContent="";$("mvpPastePrev").innerHTML="";d.showModal();$("mvpPasteTxt").focus()}
  if(b.id==="mvpTest"){mvpBeep(true);showToast("This is how an alert sounds.")}
  if(b.id==="mvpSortWhenBtn"){mvpSave(o=>{o.cfg.sort=o.cfg.sort===""?"none":""});renderMvp();return}
  if(b.id==="mvpSortKillBtn"){mvpSave(o=>{o.cfg.sort=o.cfg.sort==="kill"?"killOld":o.cfg.sort==="killOld"?"":"kill"});renderMvp();return}
  if(b.id==="mvpSortNameBtn"){mvpSave(o=>{o.cfg.sort=o.cfg.sort==="name"?"level":o.cfg.sort==="level"?"":"name"});renderMvp();return}
  if(b.dataset.mvphide){const k=b.dataset.mvphide,m=MVP_BY_KEY.get(k),hid=!mvpLive(m);mvpSave(o=>{o.cfg.hide=objOr(o.cfg.hide);if(hid)delete o.cfg.hide[k];else o.cfg.hide[k]=true});renderMvp();
    if(!hid&&!MVPT.cfg.showHidden)showToast(`${mvpLabel(m)} hidden. Show hidden, at the top, brings it back.`);return}
  if(b.id==="mvpWinReset"){mvpSave(o=>{o.cfg.win={n:[...MVP_WIN_DEF.n],z:[...MVP_WIN_DEF.z]}});renderMvp()}});
$("mvpCard").addEventListener("change",async e=>{const t=e.target;
  if(t.id==="mvpNick"){const v=t.value.trim().slice(0,24),code=MVPT.cfg.board;mvpSave(o=>{const g=(o.cfg.guilds||[]).find(x=>x.code===code);if(g){if(v)g.nick=v;else delete g.nick}});renderMvp();
    if(v)showToast(`Your kills on this board show as ${v}.`);return}
  if(t.id==="mvpBoardSel"){mvpSave(o=>{o.cfg.board=t.value});MVP_SIG="";mvpLoad(true);renderMvp();return}
  if(t.id==="mvpShowHid"){mvpSave(o=>{o.cfg.showHidden=t.checked});renderMvp();return}
  if(t.id==="mvpClk"){mvpSave(o=>{o.cfg.clock=t.checked});renderMvp();return}
  if(t.id==="mvpTl"){mvpSave(o=>{o.cfg.timeline=t.checked});renderMvp();return}
  if(t.id==="mvpWarn"){mvpSave(o=>{o.cfg.warn=Math.max(0,Math.min(60,Math.round(num(t.value,5))))});renderMvp()}
  if(t.id==="mvpSound"){mvpSave(o=>{o.cfg.sound=t.checked})}
  if(t.id==="mvpNotify"){let on=t.checked;
    if(on&&typeof Notification==="undefined"){showToast("This browser has no desktop notifications.");on=false}
    else if(on&&Notification.permission!=="granted"){try{on=await Notification.requestPermission()==="granted"}catch(err){on=false}if(!on)showToast("Notifications are blocked for this site: allow them in the browser's site settings.")}
    mvpSave(o=>{o.cfg.notify=on});renderMvp()}
  const wz=t.id.match(/^mvpWin_([nz])_[ab]$/);
  if(wz){const z=wz[1],a=Math.round(num($(`mvpWin_${z}_a`).value)),b=Math.round(num($(`mvpWin_${z}_b`).value));
    if(a>=1&&b>=a&&b<=24*60)mvpSave(o=>{o.cfg.win=Object.assign(objOr(o.cfg.win),{[z]:[a,b]})});else showToast("The window's start has to be 1 minute or more, and no later than its end.");renderMvp()}});
// the card's heading (Offline / Online, Server) shows in the page's header, outside the card, so these listen on their own
$("mvpMode").addEventListener("click",e=>{const b=e.target.closest("[data-mvpmode]");if(!b)return;
  mvpSave(o=>{o.cfg.mode=b.dataset.mvpmode});MVP_SIG="";if(mvpOnline())mvpLoad(true);renderMvp()});
$("mvpView").addEventListener("click",e=>{const b=e.target.closest("[data-mvpview]");if(!b)return;mvpSave(o=>{o.cfg.view=b.dataset.mvpview});renderMvp()});
$("mvpLayout").addEventListener("click",e=>{const b=e.target.closest("[data-mvplayout]");if(!b)return;mvpSave(o=>{o.cfg.layout=b.dataset.mvplayout});renderMvp()});
$("mvpServer").addEventListener("change",e=>{mvpSave(o=>{o.server=e.target.value});MVP_SIG="";if(mvpOnline())mvpLoad(true);renderMvp()});
// Enter in the guild board box does what its button does
$("mvpCard").addEventListener("keydown",e=>{if(e.target.id==="mvpGuildIn"&&e.key==="Enter"){e.preventDefault();$("mvpGuildGo").click()}if(e.target.id==="mvpGuildIn"&&e.key==="Escape"){MVP_GFORM="";renderMvpMode()}});
$("mvpQ").addEventListener("input",e=>{const q=e.target.value;mvpSave(o=>{o.cfg.q=q});renderMvp()});
$("mvpPasteDlg").addEventListener("click",e=>{const d=$("mvpPasteDlg"),b=e.target.closest("button");if(e.target===d||b&&b.hasAttribute("data-mvpclose")){d.close();return}
  if(b&&b.id==="mvpPasteGo"&&mvpOnline()){mvpPasteOnline($("mvpPasteTxt").value);return}
  if(b&&b.id==="mvpPasteGo"){const r=mvpPaste($("mvpPasteTxt").value);
    if(!r){$("mvpPasteMsg").textContent="Nothing to add in that text. Paste a Copy for Discord message (with the code at its end), or kill calls copied from your guild's channel: gtb norm, moonie pvp.";return}
    d.close();renderMvp();const srv=r.other&&(MKT_SERVERS.find(([k])=>k===r.other)||[,r.other])[1];
    showToast(`${r.chat?`${r.chat} kill${r.chat===1?"":"s"} read · `:""}${r.n} timer${r.n===1?"":"s"} updated${r.old?`, ${r.old} with a newer kill already`:""}${srv?` (for ${srv}: pick it to see them)`:""}.`,6000)}});
$("mvpPasteTxt").addEventListener("input",renderMvpPastePreview);
