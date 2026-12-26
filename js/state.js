// ---- storage ----
const $=id=>document.getElementById(id);
const ROOTQ=sel=>[...document.querySelectorAll(sel)];
const KEY="rozero-farm-planner-v1";
// accounts: each one keeps its own full save; the first uses the original key so older saves carry over
const ACCT_KEY="rozero-farm-planner-accounts";
// a reload because another browser tab saved (see start.js) keeps this tab's account, page tab, scroll and unsent log entry
const VIEW_KEY="rozero-farm-planner-view";
const VIEW=(()=>{let v=null;try{v=JSON.parse(sessionStorage.getItem(VIEW_KEY));sessionStorage.removeItem(VIEW_KEY)}catch(e){}return v&&typeof v==="object"?v:null})();
const accts=(()=>{let a=null;try{a=JSON.parse(localStorage.getItem(ACCT_KEY))}catch(e){}
  if(!a||!Array.isArray(a.list)||!a.list.length)a={list:[{id:"a0",name:"Account 1"}],active:"a0"};
  if(VIEW&&a.list.some(x=>x.id===VIEW.acct))a.active=VIEW.acct;
  if(!a.list.some(x=>x.id===a.active))a.active=a.list[0].id;return a})();
// STALE: another tab changed the account list (or this tab found a newer save, below); it writes nothing more and reloads
let STALE=false;
const saveAccts=()=>{if(STALE)return;try{localStorage.setItem(ACCT_KEY,JSON.stringify(accts))}catch(e){}};
const acctKey=id=>id==="a0"?KEY:KEY+":"+id;
// ---- other browser tabs: each tab writes its whole save, so a tab left open on an old copy would wipe what another one logged.
// Every save carries a revision (state.rev), one more than the save it replaces, and the tab keeps the text it last read or wrote
// (LAST_RAW). When storage holds anything else at its next save, another tab (or another tool) wrote since: it doesn't overwrite
// that. The log entries and pauses this tab added since (by time; KNOWN holds the ones storage already had) go into the newer
// save, then the tab reloads with it and says "Updated from another tab" (start.js also reloads when the storage event fires) ----
let LAST_RAW=null,KNOWN=new Set();
const revOf=v=>Number.isFinite(+(v&&v.rev))?+v.rev:0;
const readRaw=()=>{try{return localStorage.getItem(acctKey(accts.active))}catch(e){return null}};
const knownOf=v=>new Set((v&&Array.isArray(v.sessions)?v.sessions:[]).flatMap(s=>[String(s.id),...(s.entries||[]).map(e=>s.id+"@"+e.t),...(s.pauses||[]).map(p=>s.id+"#"+p.from)]));
// reload this tab with what's in storage, keeping its account, page tab, scroll and unsent log entry, and a message to show after it
function reloadView(toast){try{const drafts={};["fPct","fJob","pasteBox"].forEach(id=>{const el=$(id);if(el&&el.value)drafts[id]=el.value});
    sessionStorage.setItem(VIEW_KEY,JSON.stringify({acct:accts.active,tab:document.querySelector('[data-tabbtn][aria-selected="true"]')?.dataset.tabbtn,y:scrollY,drafts,toast}))}catch(e){}
  location.reload()}
function mergeNewer(v,raw){STALE=true;let o=null;try{o=JSON.parse(raw)}catch(e){}
  if(o&&typeof o==="object"&&Array.isArray(o.sessions)){let n=0;
    v.sessions.forEach(s=>{const os=o.sessions.find(x=>x&&String(x.id)===s.id);
      if(!os){if(!KNOWN.has(s.id)&&s.entries.length){o.sessions.push(s);n++}return}// a session started in this tab
      if(!Array.isArray(os.entries))os.entries=[];const ts=new Set(os.entries.map(e=>+(e&&e.t)));
      s.entries.forEach(e=>{if(!KNOWN.has(s.id+"@"+e.t)&&!ts.has(e.t)){os.entries.push(e);n++}});os.entries.sort((a,b)=>a.t-b.t);
      const ps=(s.pauses||[]).filter(p=>!KNOWN.has(s.id+"#"+p.from));if(ps.length){if(!Array.isArray(os.pauses))os.pauses=[];const fs=new Set(os.pauses.map(p=>+(p&&p.from)));
        ps.forEach(p=>{if(!fs.has(p.from)){os.pauses.push(p);n++}});os.pauses.sort((a,b)=>a.from-b.from)}});
    if(n){o.rev=Math.max(revOf(o),revOf(v))+1;try{localStorage.setItem(acctKey(accts.active),JSON.stringify(o))}catch(e){}}}
  reloadView("Updated from another tab")}
const store={get(){LAST_RAW=readRaw();let v=null;try{v=JSON.parse(LAST_RAW)}catch(e){}return v},
  set(v){if(STALE)return;const raw=readRaw();if(raw!==LAST_RAW){mergeNewer(v,raw);return}
    v.rev=revOf(v)+1;const txt=JSON.stringify(v);try{localStorage.setItem(acctKey(accts.active),txt);LAST_RAW=txt;KNOWN=knownOf(v)}catch(e){}}};
let state=store.get();
// a new visitor (or a new account) starts with no session and no job picked: noJob until they pick one (the calculators use a Novice meanwhile)
if(!state||typeof state!=="object")state={noJob:true};
if(state.noJob!==true)delete state.noJob;
if(!Array.isArray(state.sessions))state.sessions=[];
// sessions hold a list of monsters (one map, plus the aggressive ones you end up killing); older saves had a single mobId
state.sessions.forEach(s=>{if(!Array.isArray(s.mobIds))s.mobIds=s.mobId!=null?[s.mobId]:[];delete s.mobId});
// saves can come from a pasted backup: keep ids and names as text and log entries as numbers, dropping entries that aren't
state.sessions.forEach(s=>{s.id=String(s.id);s.name=String(s.name??"Session");s.mobIds=s.mobIds.map(Number).filter(Number.isFinite);if(s.job!=null)s.job=String(s.job);if(s.map!=null&&(typeof s.map!=="string"||!s.map))delete s.map;if(s.archived!==true)delete s.archived;
  s.entries=(Array.isArray(s.entries)?s.entries:[]).map(e=>{const o={t:+(e&&e.t),lv:+(e&&e.lv),pct:+(e&&e.pct)};if(e&&e.jpct!=null&&e.jpct!==""&&isFinite(+e.jpct))o.jpct=+e.jpct;if(e&&+e.jlv>0)o.jlv=+e.jlv;if(e&&+e.died>0)o.died=+e.died;return o})
    .filter(e=>Number.isFinite(e.t)&&Number.isFinite(e.lv)&&Number.isFinite(e.pct));
  delete s.trip;// the old sell timer's running trip
  if(s.pauses!=null)s.pauses=(Array.isArray(s.pauses)?s.pauses:[]).filter(p=>p&&Number.isFinite(+p.from)&&(p.to==null||Number.isFinite(+p.to))).map(p=>p.to==null?{from:+p.from}:{from:+p.from,to:+p.to});
  // the character as it was when entries were logged (model.js charSnap), and the walking worked out from it: a character object and numbers
  // bonus: the EXP bonus % it was logged with; a snapshot saved before it was kept takes the EXP bonus % saved with it
  if(s.snap!=null)s.snap=s.snap&&typeof s.snap==="object"&&s.snap.c&&typeof s.snap.c==="object"&&!Array.isArray(s.snap.c)&&Number.isFinite(+s.snap.at)?{at:+s.snap.at,c:s.snap.c,...(s.snap.est===true?{est:true}:{}),
    bonus:s.snap.bonus!=null&&s.snap.bonus!==""&&Number.isFinite(+s.snap.bonus)?+s.snap.bonus:Number.isFinite(+state.bonus)?+state.bonus:0}:undefined;
  // stats the session was logged with before a change (oldest first; t: the newest entry each covers)
  if(s.snapHist!=null)s.snapHist=(Array.isArray(s.snapHist)?s.snapHist:[]).filter(x=>x&&Number.isFinite(+x.t)&&x.c&&typeof x.c==="object"&&!Array.isArray(x.c)).map(x=>({t:+x.t,c:x.c}));
  if(s.walk!=null){const w=s.walk,n=x=>x==null||!Number.isFinite(+x)?null:+x;s.walk=w&&typeof w==="object"&&typeof w.key==="string"?{key:w.key,sec:n(w.sec),fight:n(w.fight),kph:n(w.kph)}:undefined}});
// what storage already holds (see mergeNewer)
KNOWN=knownOf(state);
// new accounts start as Novice; change it on the Character tab
if(!JOBS[state.job])state.job="Novice";
if(!state.chars||typeof state.chars!=="object")state.chars={};
// per character: learned skill levels and the build-mode "Check against the game" values are numbers; anything else is dropped
// other gear sets: build.alts, as many as you add up to ALT_MAX (gearsets.js); a set's name is at most SET_NAME_MAX characters
const ALT_MAX=10,SET_NAME_MAX=30;
// saved loadouts (build.loadouts: {name, gear, stones, special}) became named gear sets. Each comes in as a set of its own, or names the
// set that already has the same gear (when that set has no name); the ones that don't fit in ALT_MAX sets wait in build.loadouts until a set is removed
const canonJ=v=>JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function loadoutsIn(b){if(!Array.isArray(b.loadouts)){delete b.loadouts;return}if(!Array.isArray(b.alts))b.alts=[];
  const key=s=>canonJ(["gear","stones","special"].map(k=>s[k]&&typeof s[k]==="object"?s[k]:{}));
  b.loadouts=b.loadouts.filter(lo=>{if(!lo||typeof lo!=="object"||Array.isArray(lo))return false;const nm=String(lo.name||"").trim().slice(0,SET_NAME_MAX),same=b.alts.find(a=>key(a)===key(lo));
    if(same){if(nm&&!String(same.name||"").trim())same.name=nm;return false}
    if(b.alts.length>=ALT_MAX)return true;
    b.alts.push({...(nm?{name:nm}:{}),...Object.fromEntries(["gear","stones","special"].map(k=>[k,lo[k]&&typeof lo[k]==="object"?lo[k]:{}]))});return false});
  if(!b.loadouts.length)delete b.loadouts}
const numMap=o=>Object.fromEntries(Object.entries(o&&typeof o==="object"?o:{}).map(([k,v])=>[k,v===""||v==null?NaN:+v]).filter(([,v])=>Number.isFinite(v)));
for(const j in state.chars){let c=state.chars[j];if(!c||typeof c!=="object"){delete state.chars[j];continue}
  // "Try other gear" kept a copy of the character to go back to (c.trial.base): the copy is your character again, and the gear you were
  // trying is the first other gear set (build.alts)
  if(c.trial){const t=c.trial.base,b=c.build;delete c.trial;if(t&&typeof t==="object"&&!Array.isArray(t)){
    if(b&&b.gear&&t.build&&typeof t.build==="object")t.build.alts=[{gear:b.gear,stones:b.stones||{},special:b.special||{}}];state.chars[j]=c=t}}
  // one other gear set (build.alt, the table editing it: gearEdit "alt") became a list (build.alts, "alt0"…). The list was three
  // sets that were always there, so empty ones at its end go, unless the table is editing one
  if(c.build&&typeof c.build==="object"){const b=c.build;if(b.alt){if(!Array.isArray(b.alts)&&typeof b.alt==="object")b.alts=[b.alt];delete b.alt}
    if(b.alts!=null&&!Array.isArray(b.alts))delete b.alts;
    if(b.alts){b.alts=b.alts.map(a=>a&&typeof a==="object"&&!Array.isArray(a)?a:{gear:{}});const ed=/^alt(\d+)$/.exec(c.gearEdit||""),keep=ed?+ed[1]:-1;
      const empty=a=>!Object.keys(a.gear||{}).length&&!Object.values(a.stones||{}).some(Boolean)&&!(a.special&&(a.special.ring||a.special.shield||(a.special.own||[]).length||Object.values(a.special.costume||{}).some(Boolean)));
      while(b.alts.length&&b.alts.length-1>keep&&empty(b.alts[b.alts.length-1]))b.alts.pop()}
    // set names (build.alts[i].name; build.setName: the name of the set you swapped on as your gear) are text
    (b.alts||[]).forEach(a=>{if(a.name!=null&&typeof a.name!=="string")delete a.name});if(b.setName!=null&&typeof b.setName!=="string")delete b.setName;
    loadoutsIn(b)}
  if(c.gearEdit==="alt")c.gearEdit="alt0";
  // SP regen is always worked out now: a tick typed before is dropped (the model's spRegen stays only for tests)
  delete c.spRegen;
  // "SP items: auto-use when needed" is gone: an SP item picked is drunk. A save that had it off rests, so its SP item becomes None
  if(c.autoSp===false&&c.recovery&&typeof c.recovery==="object"&&c.recovery.spItem&&c.recovery.spItem!=="none")c.recovery.spItem="none";
  delete c.autoSp;
  // "HP back per minute" (hpRegen) became "HP regen per 6s" (hpRegen6, blank = worked out): a typed value carries over as 10 ticks a minute
  // the Element card's old "Best per monster / map" (Element on, no element picked) is gone: Element off
  if(c.converters&&!c.convEl)c.converters=false;
  if(c.hpRegen!=null){const v=+c.hpRegen;if(v>0&&c.hpRegen6==null)c.hpRegen6=Math.max(1,Math.round(v/10));delete c.hpRegen}
  if(c.skills!=null)c.skills=Object.fromEntries(Object.entries(numMap(c.skills)).map(([k,v])=>[k,Math.max(0,Math.round(v))]).filter(([,v])=>v>0));
  if(c.build&&typeof c.build==="object"&&c.build.check!=null)c.build.check=numMap(c.build.check);
  // your price per skill item (item id → zeny) and support casts per kill: numbers of 0 or more
  if(c.itemPrices!=null)c.itemPrices=Object.fromEntries(Object.entries(numMap(c.itemPrices)).filter(([k,v])=>/^\d+$/.test(k)&&v>=0));
  if(c.supCasts!=null)c.supCasts=Object.fromEntries(Object.entries(numMap(c.supCasts)).filter(([,v])=>v>=0));
  // recovery items (the HP & SP recovery items card, Farming tab): the HP / SP item picked (text: an item id, "none" or "custom"; the old "auto", the cheapest, reads as "none") and your values per item
  // (numbers of 0 or more). A save from before it with its own SP item typed (not the 37 SP for 200 z default) keeps that as the Custom SP item
  if(c.recovery==null&&((c.itemSp!=null&&+c.itemSp!==37)||(c.itemPrice!=null&&+c.itemPrice!==200)))c.recovery={spItem:"custom"};
  if(c.recovery!=null){const r=c.recovery&&typeof c.recovery==="object"&&!Array.isArray(c.recovery)?c.recovery:{},o=r.overrides&&typeof r.overrides==="object"?r.overrides:{},keys=(x,ks)=>Object.fromEntries(Object.entries(numMap(x)).filter(([k,v])=>ks.includes(k)&&v>=0));
    const it=x=>typeof x==="string"&&x!=="auto"?x:"none";
    c.recovery={hpItem:it(r.hpItem),spItem:it(r.spItem),
      overrides:Object.fromEntries(Object.entries(o).filter(([id])=>Object.hasOwn(RECOVERY,id)).map(([id,x])=>[id,keys(x,["min","max","spMin","spMax","pct","w","npc","disc","player"])]).filter(([,x])=>Object.keys(x).length))}}}
// market prices you typed, one book per game server (each has its own market). The server picked on the Market tab has its book in
// state.prices / npcPrices / priceSeen / priceVars, which every zeny figure reads; the others wait in state.serverPrices[server]
const MKT_SERVERS=[["skadi","Skadi (EU)"],["odin","Odin (SEA)"],["loki","Loki (SEA)"]];
const numOrNull=x=>typeof x==="number"&&isFinite(x)&&x>=0?x:null;
const mktOpts=a=>(Array.isArray(a)?a:[]).filter(x=>x&&typeof x.k==="string").slice(0,5).map(x=>({k:x.k,v:typeof x.v==="number"&&isFinite(x.v)?x.v:null}));
const objOr=o=>o&&typeof o==="object"&&!Array.isArray(o)?o:{};
// a book, numbers only so a pasted backup can't put anything else in:
// prices: what players pay (item id → zeny); npcPrices: always empty now (the Market's NPC box is gone, so an NPC price typed
// before is dropped and every figure uses the game's);
// priceSeen: when each price last changed and the one before it (item id → [time in ms or null, previous price or null, price then]);
// priceVars: refined or optioned copies of gear you saw for sale, beside the plain price (item id → [{r: refine 0-20, o: random options
// [{k: option key, v: value}], p: price, t: when the price was typed (ms) or null, sell: you sell it, and its slots (below)}]);
// sell: the plain prices you sell yourself, not just saw (item id → true), for buyers to DM you about (js/shared.js)
// a copy's slots, kept only when set: c: a card id or null per card slot (up to 4), e: the slot 4 enchant line, egg: the Taming Ring's egg id
const posInt=x=>Number.isInteger(x)&&x>0;
const mktSlots=x=>({...(Array.isArray(x.c)&&x.c.some(posInt)?{c:x.c.slice(0,4).map(v=>posInt(v)?v:null)}:{}),...(typeof x.e==="string"&&x.e&&x.e.length<=60?{e:x.e}:{}),...(posInt(x.egg)?{egg:x.egg}:{})});
function priceBook(o){o=objOr(o);
  const prices=Object.fromEntries(Object.entries(numMap(o.prices)).filter(([k,v])=>/^\d+$/.test(k)&&v>=0)); // keys are item ids
  const npcPrices={};
  const priceSeen=Object.fromEntries(Object.entries(objOr(o.priceSeen)).filter(([k,v])=>k in prices&&Array.isArray(v)).map(([k,v])=>[k,[numOrNull(v[0]),numOrNull(v[1]),numOrNull(v[2])]]));
  for(const id in prices)if(!priceSeen[id])priceSeen[id]=[null,null,prices[id]]; // a price from before the dates: undated
  const priceVars=Object.fromEntries(Object.entries(objOr(o.priceVars)).filter(([k,v])=>k in prices&&Array.isArray(v))
    .map(([k,v])=>[k,v.filter(x=>x&&typeof x==="object").map(x=>({r:Math.min(20,Math.max(0,Math.round(+x.r)||0)),o:mktOpts(x.o),p:numOrNull(x.p)||0,t:numOrNull(x.t),...mktSlots(x),...(x.sell===true?{sell:true}:{})}))]).filter(([,v])=>v.length));
  const sell=Object.fromEntries(Object.entries(objOr(o.sell)).filter(([k,v])=>k in prices&&v===true));
  return {prices,npcPrices,priceSeen,priceVars,sell}}
state.mktServer=MKT_SERVERS.some(([k])=>k===state.mktServer)?state.mktServer:"skadi"; // prices from before the servers are Skadi's
Object.assign(state,priceBook(state));
state.serverPrices=Object.fromEntries(MKT_SERVERS.filter(([k])=>k!==state.mktServer&&objOr(state.serverPrices)[k]).map(([k])=>[k,priceBook(state.serverPrices[k])]));
// the Market list's favourite items (ids, every server), kept on the list even when nobody sells them
state.mktFav=(Array.isArray(state.mktFav)?state.mktFav:[]).filter((x,i,l)=>typeof x==="string"&&/^\d+$/.test(x)&&l.indexOf(x)===i).slice(0,500);
// the Market list's category, sort, search, max price, Refine ≥ (null = any), affixes wanted ({k, v: the least value or null}),
// Card / enchant / egg (text: comma-separated parts a copy's slots must have), type (a weapon type or armor part, "" for any), item
// (one item picked from the search box's suggestions, "" for all), pane (the page's tab: "browse" Market, "mine" My market),
// favOnly (show only your favourites)
{const m=state.mkt&&typeof state.mkt==="object"?state.mkt:{};
  state.mkt={cat:typeof m.cat==="string"?m.cat:"",sort:["recent","low","high","move","name"].includes(m.sort)?m.sort:"recent",q:typeof m.q==="string"?m.q:"",max:numOrNull(m.max),
    refine:Number.isInteger(m.refine)&&m.refine>0&&m.refine<=20?m.refine:null,opts:mktOpts(m.opts),slot:typeof m.slot==="string"?m.slot.slice(0,100):"",type:typeof m.type==="string"?m.type.slice(0,30):"",pane:m.pane==="mine"?"mine":"browse",favOnly:m.favOnly===true,item:typeof m.item==="string"&&/^\d+$/.test(m.item)?m.item:""}}
// auto-loot groups you switched off (true/false by group), and per map the monsters the Zeny Hunter passes by (monster ids)
state.autoLoot=Object.fromEntries(Object.entries(state.autoLoot&&typeof state.autoLoot==="object"?state.autoLoot:{}).filter(([k,v])=>/^[waueco]$/.test(k)&&typeof v==="boolean"));
state.huntOff=Object.fromEntries(Object.entries(state.huntOff&&typeof state.huntOff==="object"?state.huntOff:{}).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[String(k),v.map(Number).filter(Number.isFinite)]));
state.huntAuto=state.huntAuto===true;
state.farmBy=state.farmBy==="zeny"?"zeny":"exp";
// the Zeny Hunter's level filter: a monster Lv range (whole numbers, null = any) and "Skip drop-penalty monsters" (true/false)
["huntMinLv","huntMaxLv"].forEach(k=>{state[k]=state[k]!=null&&state[k]!==""&&Number.isFinite(+state[k])?Math.round(+state[k]):null});
state.huntNoPen=state.huntNoPen===true;
// the EXP Hunter's "Calibrate to my logs" (model.js calInfo)
state.calOn=state.calOn===true;
// sort ([column, 1 or -1]) and column filters (text) of the Monster info, Item info, Market and Hunter tables, by table id
state.tsort=Object.fromEntries(Object.entries(objOr(state.tsort)).filter(([,v])=>Array.isArray(v)&&typeof v[0]==="string"&&(v[1]===1||v[1]===-1)));
// the Hunter tables kept their sort in bestSort/huntSort before they moved to tsort
[["bestTable","bestSort","bestDir"],["huntTable","huntSort","huntDir"]].forEach(([id,k,d])=>{if(typeof state[k]==="string"&&!state.tsort[id])state.tsort[id]=[state[k],state[d]===1?1:-1];delete state[k];delete state[d]});
state.tfilt=Object.fromEntries(Object.entries(objOr(state.tfilt)).map(([k,v])=>[k,Object.fromEntries(Object.entries(objOr(v)).filter(([,x])=>typeof x==="string"))]));
// the Equipment, Cards and Recipes tabs' filters: {key: text as typed}
if(state.itemFrom!=null&&typeof state.itemFrom!=="string")delete state.itemFrom; // Item info's Where to get filter
if(state.itemShow!=null&&typeof state.itemShow!=="string")delete state.itemShow; // Item info's Items: "", "all" or a client category
["eqDb","cardDb","recipeDb"].forEach(k=>{if(state[k]!=null)state[k]=Object.fromEntries(Object.entries(objOr(state[k])).filter(([,x])=>typeof x==="string"))});
state.noTele=(Array.isArray(state.noTele)?state.noTele:[]).map(String);
// possible rampage per map (monsters attacking you together) (Map planner): whole numbers 1–12
state.mobbed=Object.fromEntries(Object.entries(numMap(state.mobbed)).map(([k,v])=>[k,Math.min(12,Math.max(1,Math.round(v)))]));
// per account: buy at the Discount price (on unless switched off): recovery items, the ASPD potion, skill items and Custom HP / SP items;
// all: list the less used recovery items too
state.recovery={discount:!(state.recovery&&state.recovery.discount===false),all:!!(state.recovery&&state.recovery.all===true)};
// the Memorial dungeons tab's Jellostone tracker (memorial.js): whole counts of 0 or more by fragment / stone id, the stone crafting
// ({id, due: ms}), the upgrades you want (MEM_LADDER keys: an Expedition or Expeditionary Force piece's item id, a Conqueror piece's name;
// a piece ticked before its update, "Contingent Mail", becomes its item id)
// and your Faintly Glowing Crystals
{const j=objOr(state.jello),cnt=(o,ids)=>Object.fromEntries(Object.entries(numMap(o)).filter(([k,v])=>ids.includes(+k)&&v>=0).map(([k,v])=>[k,Math.round(v)]).filter(([,v])=>v>0)),
  stones=JELLO.map(x=>x.stone[0]),c=objOr(j.craft);
  state.jello={frag:cnt(j.frag,JELLO.map(x=>x.frag[0])),stone:cnt(j.stone,stones),want:[...new Set((Array.isArray(j.want)?j.want:[]).map(k=>/^\d+$/.test(k)?+k:(EXPEDITIONARY.find(x=>x.was===k)||{id:k}).id))].filter(k=>MEM_LADDER.some(x=>x.key===k)),
    crystals:Number.isFinite(+j.crystals)&&+j.crystals>0?Math.round(+j.crystals):0,...(stones.includes(+c.id)&&Number.isFinite(+c.due)?{craft:{id:+c.id,due:+c.due}}:{})}}
// the Star tab (star.js): certificates you have by ★ weapon id (whole counts above 0) and your weapon's refine (0 to 20); saves from
// before the rename keep them in state.stellar
{const t=objOr(state.star!=null?state.star:state.stellar),r=Math.round(+t.refine);delete state.stellar;
  state.star={have:Object.fromEntries(Object.entries(numMap(t.have)).filter(([k,v])=>/^\d+$/.test(k)&&v>=1).map(([k,v])=>[k,Math.round(v)])),refine:Number.isFinite(r)?Math.min(20,Math.max(0,r)):0}}
// the Daily quests tab's filters (dailies.js): hide the ones done today, hide the ones with no level, and the range of daily levels to show (from and to: whole
// numbers from 1, or null for no bound; from is never above to). dailyMine (only the ones your level allows) is gone
delete state.dailyMine;state.dailyHideDone=state.dailyHideDone===true;state.dailyHideNoLv=state.dailyHideNoLv===true;
{const t=objOr(state.dailyLv),b=v=>{const x=Math.round(+v);return v!==""&&v!=null&&Number.isFinite(x)&&x>=1?x:null};let f=b(t.from),to=b(t.to);
  if(f!=null&&to!=null&&f>to)[f,to]=[to,f];state.dailyLv={from:f,to}}
// the Refine calculator (refinecalc.js): the gear slot it started from, the type (armor or a weapon level), from (+0 to +19) and to (+1 to
// +20, above from), the ore plan, the ore picked per try (by the refine it takes it to; "b" after it: with Blacksmith Blessings), the prices
// typed by ore name, a replacement item's price, bought at From (null: none typed; the old Blessing switch, bless, now the plan's "+ Blessings"), kp (ores
// bought with KP or not, by name), kpx (KP prices typed) and have (items you have at From, 1 to 9999)
{const t=objOr(state.refcalc),T=["armor","weapon_lv1","weapon_lv2","weapon_lv3","weapon_lv4"],int=(v,lo,hi,d)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:d,
  zeny=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?Math.round(v):null,from=int(t.from,0,19,0);
  state.refcalc={slot:typeof t.slot==="string"&&/^[a-zA-Z0-9]{1,12}$/.test(t.slot)?t.slot:"",type:T.includes(t.type)?t.type:"armor",from,to:Math.max(from+1,int(t.to,1,20,7)),
    plan:(p=>t.bless===true&&(p==="n"||p==="e")?p+"b":p==="best"?"safe":p==="nh"?"h":p)(["n","nb","e","eb","h","hb","nh","eh","best","safe","custom"].includes(t.plan)?t.plan:"n"),
    steps:Object.fromEntries(Object.entries(objOr(t.steps)).filter(([k,v])=>/^([1-9]|1[0-9]|20)$/.test(k)&&["n","e","h","nb","eb","hb"].includes(v))),
    px:Object.fromEntries(Object.entries(objOr(t.px)).filter(([k,v])=>k.length<=40&&zeny(v)!=null).map(([k,v])=>[k,zeny(v)])),base:zeny(t.base),
    kp:Object.fromEntries(Object.entries(objOr(t.kp)).filter(([k,v])=>k.length<=40&&typeof v==="boolean")),
    kpx:Object.fromEntries(Object.entries(objOr(t.kpx)).filter(([k,v])=>k.length<=40&&zeny(v)!=null).map(([k,v])=>[k,zeny(v)])),have:int(t.have,1,9999,1)}}
// the Monster skills tab's filters (mskills.js): the text typed, the monster picked (its id, or null for every monster), the kind
// ("" for every kind) and Hide monsters with no open map (on unless you turn it off)
{const t=objOr(state.msk);state.msk={q:typeof t.q==="string"?t.q.slice(0,100):"",mob:Number.isInteger(t.mob)&&t.mob>0?t.mob:null,kind:typeof t.kind==="string"&&/^[a-z]{2,4}$/.test(t.kind)?t.kind:"",open:t.open!==false}}
// the Recipes tab's Brewing and Cooking simulators (craftsim.js): the numbers you typed over your character's (whole numbers in range),
// the recipe picked to roll (id) and how many tries (n); cooking's kit is the level it cooks at (11 to 13)
{const t=objOr(state.craftSim),keep=(o,keys)=>Object.fromEntries(Object.entries(numMap(o)).filter(([k])=>keys[k]).map(([k,v])=>[k,Math.min(keys[k][1],Math.max(keys[k][0],Math.round(v)))]));
  state.craftSim={brew:keep(t.brew,{jobLv:[1,70],int:[1,999],dex:[1,999],luk:[1,999],pp:[0,10],pr:[0,10],hom:[0,5],id:[0,1e6],n:[1,10000]}),
    cook:keep(t.cook,{baseLv:[1,99],dex:[1,999],luk:[1,999],mastery:[0,1999],kit:[11,13],id:[0,1e6],n:[1,10000]})}}
delete state.flyPrice;
// per account: how the character looks in the equipment window (Build from gear): gender m/f, hair style number, hair colour number
// (0 the default), clothes dye number (0 undyed) and whether a 2nd job wears its transcendent look
state.look={sex:state.look&&state.look.sex==="f"?"f":"m",hair:Math.max(1,Math.round(+(state.look&&state.look.hair))||1),
  color:Math.max(0,Math.round(+(state.look&&state.look.color))||0),dye:Math.max(0,Math.round(+(state.look&&state.look.dye))||0),trans:!!(state.look&&state.look.trans)};
// per account: the gear storage (storage.js), for every character. Pieces {id, refine, cards, opts, optsText (typed affixes the lists
// don't read), note, t: when stored} and whole gear sets {name, note, job: the job it was stored from, gear, stones, special, t},
// at most STORE_MAX of each
const STORE_MAX={items:300,sets:50},STORE_NOTE_MAX=60;
{const t=objOr(state.storage),txt=(v,n)=>typeof v==="string"&&v.trim()?v.trim().slice(0,n):"",pos=v=>Number.isInteger(+v)&&+v>0,
    when=x=>Number.isFinite(+x.t)?+x.t:0,words=(x,k,n)=>txt(x[k],n)?{[k]:txt(x[k],n)}:{};
  state.storage={items:(Array.isArray(t.items)?t.items:[]).filter(x=>x&&typeof x==="object"&&pos(x.id)).slice(0,STORE_MAX.items).map(x=>({id:+x.id,
      refine:Math.max(0,Math.min(20,Math.round(+x.refine)||0)),cards:(Array.isArray(x.cards)?x.cards:[]).slice(0,4).map(v=>pos(v)?+v:null),
      opts:(Array.isArray(x.opts)?x.opts:[]).filter(o=>o&&typeof o.k==="string").slice(0,6).map(o=>({k:o.k,v:o.v===""||!Number.isFinite(+o.v)?"":+o.v})),
      ...words(x,"optsText",200),...words(x,"note",STORE_NOTE_MAX),t:when(x)})),
    sets:(Array.isArray(t.sets)?t.sets:[]).filter(x=>x&&typeof x==="object"&&x.gear&&typeof x.gear==="object"&&!Array.isArray(x.gear)).slice(0,STORE_MAX.sets).map(x=>({
      ...words(x,"name",SET_NAME_MAX),...words(x,"note",STORE_NOTE_MAX),...(typeof x.job==="string"&&JOBS[x.job]?{job:x.job}:{}),gear:x.gear,stones:objOr(x.stones),special:objOr(x.special),t:when(x)}))}}
// whether Storage floats over the page, whether that window is closed (shut), and where it was dragged (px from the window's top left; null: the bottom right corner)
// the slot the gear editor shows (one of each Equipped Items tab: a gear row, a costume / ring / shadow shield / special piece), and
// whether its From storage list is open
{const t=objOr(state.gearSel),ok=v=>typeof v==="string"&&/^[a-z][a-zA-Z0-9]{0,11}$/.test(v);state.gearSel={normal:ok(t.normal)?t.normal:"weapon",special:ok(t.special)?t.special:"upper",storeOpen:t.storeOpen===true}}
// Your numbers (js/numbers.js): floating or pinned beside the cards, where it was dragged, and which of its sections are open
{const t=objOr(state.numWin),px=v=>v!=null&&v!==""&&Number.isFinite(+v)?Math.round(+v):null,o=objOr(t.secs),d={abil:true,cond:true,off:false,farm:true};
  state.numWin={on:t.on===true,x:px(t.x),y:px(t.y),secs:Object.fromEntries(Object.keys(d).map(k=>[k,typeof o[k]==="boolean"?o[k]:d[k]]))}}
// Compare gear and Skill damage (js/ref.js): floating over the page or in their place, and where they were dragged (null: Compare gear's
// bottom right corner, Skill damage's bottom left)
{const px=v=>v!=null&&v!==""&&Number.isFinite(+v)?Math.round(+v):null;["cmpWin","skfWin"].forEach(k=>{const t=objOr(state[k]);state[k]={on:t.on===true,x:px(t.x),y:px(t.y)}})}
{const t=objOr(state.storeFloat),px=v=>v!=null&&v!==""&&Number.isFinite(+v)?Math.round(+v):null;state.storeFloat={on:t.on===true,shut:t.shut===true,x:px(t.x),y:px(t.y)}}
// the Stylist tab (stylist.js): the job, gender, hair style, hair colour, clothes colour, transcendent look, riding the Halter Lead's mount (ride: true) or a Peco Peco ("peco"),
// headgear and costumes being tried (a job it
// has no look for falls back when drawn)
{const t=objOr(state.stylist),n=(v,lo)=>Math.max(lo,Math.round(+v)||lo);
  state.stylist={job:typeof t.job==="string"?t.job:"",sex:t.sex==="f"?"f":"m",hair:n(t.hair,1),color:n(t.color,0),dye:n(t.dye,0),trans:!!t.trans,ride:t.ride==="peco"?"peco":!!t.ride,
    // the costumes and normal headgear worn, by slot: item ids
    ...Object.fromEntries(["cos","gear"].map(w=>[w,Object.fromEntries(Object.entries(objOr(t[w])).filter(([k,v])=>["upper","middle","lower","garment",...w==="gear"?["weapon","shield"]:[]].includes(k)&&Number.isInteger(+v)&&+v>0).map(([k,v])=>[k,+v]))]))}}
["teleSec"].forEach(k=>{if(state[k]!=null&&!(Number.isFinite(+state[k])&&+state[k]>=0))delete state[k]});
["tripEarly","tripMin","tripSound","tripNotify"].forEach(k=>delete state[k]);// the old sell timer's settings
if(!state.current||!state.sessions.some(s=>s.id===state.current))state.current=state.sessions.length?(state.sessions.find(s=>!s.archived)||state.sessions[0]).id:null;
// Element / Race / Size / Boss dropdowns: the Monsters card's (mobF) and Monster info's (infoF), {key: value}
["mobF","infoF"].forEach(k=>{if(state[k]!=null)state[k]=Object.fromEntries(Object.entries(objOr(state[k])).filter(([,x])=>typeof x==="string"))});
// the Monsters card's old Level range: a range set there becomes its Lv column filter
if(state.minLv!=null||state.maxLv!=null){const lo=Math.round(+state.minLv)||1,hi=Math.round(+state.maxLv)||99,f=state.filters=objOr(state.filters);
  if((lo>1||hi<99)&&!f.lv)f.lv=`${lo}-${hi}`;delete state.minLv;delete state.maxLv}
// Job EXP bonus % is gone: the Base EXP % box counts for job EXP too. The shop's death item (5% instead of 10%) is Death penalty 50%.
// Base EXP % and Drop rate % can't go under 100%, so a bonus saved below 0 counts as 0
delete state.jobBonus;if(state.deathRate==null&&state.dieItem)state.deathRate=50;delete state.dieItem;
// Death penalty 50% was the Account Death Penalty Buff: it's ticked in Buffs now, on the server's 100%
if(+state.deathRate===50&&!state.deathBuffMoved){state.acctBuffs=state.acctBuffs&&typeof state.acctBuffs==="object"?state.acctBuffs:{};
  state.acctBuffs["Account Death Penalty Buff"]=true;state.deathRate=100}state.deathBuffMoved=true;
["bonus","dropBonus"].forEach(k=>{if(state[k]!=null&&!(+state[k]>0))state[k]=0});
const D={bonus:0,dropBonus:0,deathRate:100,hideClosed:true,filters:{},mobF:{boss:"noboss"},infoF:{},sort:"epm",dir:-1,regions:{},closed:[],maxSec:60};
for(const k in D)if(state[k]==null)state[k]=JSON.parse(JSON.stringify(D[k]));
// GEN counts the saves: a card drawn since the last one is up to date (redraw in render.js)
let GEN=0;
const save=()=>{GEN++;store.set(state)};
// a session picked from another account in the Session dropdown: the reload opens it
if(VIEW&&VIEW.sess&&state.current!==VIEW.sess&&state.sessions.some(s=>s.id===VIEW.sess)){state.current=VIEW.sess;state.calcMobId=null;save()}
// a character made now starts in Build from gear (NEW_CHAR_MODE; the tests start theirs in status-window mode). One saved with no mode
// types its status window, as every character did before, so the mode is left out of charDefault and share links
let NEW_CHAR_MODE="build";
// the character the model works on (js/calc.js): the one put in its context, else your saved one for the job
const C=()=>{if(MX.char)return MX.char;const job=JOB(),chars=SET().chars;return charFill(chars[job]||(chars[job]={...charDefault(job),mode:NEW_CHAR_MODE}),job)};
// fields a character doesn't have yet, from its preset and the job's defaults
function charFill(c,job){
  {const p=c.preset>=0&&JOBS[job]&&JOBS[job].p[c.preset];if(p&&c.a){if(p.zeny!=null&&c.a.zeny==null)c.a.zeny=p.zeny;if(p.cart!=null&&c.a.cart==null)c.a.cart=p.cart;if(p.consumes&&c.a.consumes==null)c.a.consumes=p.consumes;if(p.arrows!=null&&c.a.arrows==null)c.a.arrows=p.arrows;if(p.blvBug&&c.a.blvBug==null)c.a.blvBug=p.blvBug;if(p.shw&&c.a.shw==null)c.a.shw=p.shw}}const d=charDefault(job);for(const k in d)if(c[k]==null)c[k]=d[k];if(!c.a)c.a={...d.a};return c}
// with no session yet, reading one gets an empty stand-in (not saved); logging EXP, Farm here and the like start a real one (sessNow)
const NO_SESS=Object.freeze({id:"",name:"No session",mobIds:Object.freeze([]),entries:Object.freeze([])});
const cur=()=>{const s=SET();return s.sessions.find(x=>x.id===s.current)||s.sessions[0]||NO_SESS};
const newSess=()=>{const s={id:"s"+Date.now(),name:"New session",mobIds:[],entries:[]};state.sessions.push(s);state.current=s.id;return s};
const sessNow=()=>cur()===NO_SESS?newSess():cur();

// skills v2: presets now come from the data; reset each saved job to its first preset
(function weaponsV2(){if(state.weaponsV2)return;state.weaponsV2=true;for(const j in state.chars){const c=state.chars[j];if(c&&WREN[c.weapon])c.weapon=WREN[c.weapon]}save()})();
(function sfV2(){if(state.sfV2)return;state.sfV2=true;const c=state.chars&&state.chars.Sage;if(c&&c.preset>=0&&c.preset<3){c.a={...JOBS.Sage.p[c.preset]}}save()})();
(function sfV3(){if(state.sfV3)return;state.sfV3=true;const c=state.chars&&state.chars.Sage;if(c){c.preset=0;c.a={...JOBS.Sage.p[0]}}save()})();
(function skillsV3(){if(state.skillsV3)return;state.skillsV3=true;for(const j in state.chars){if(!JOBS[j])continue;const c=state.chars[j];if(c.preset==null||c.preset>=0){c.preset=Math.min(c.preset||0,JOBS[j].p.length-1);c.a={...JOBS[j].p[c.preset]}}}save()})();
(function skillsV2(){if(state.skillsV2)return;state.skillsV2=true;for(const j in state.chars){if(!JOBS[j]){delete state.chars[j];continue}const c=state.chars[j];if(c.preset==null||c.preset>=0){c.preset=0;c.a={...JOBS[j].p[0]}}}save()})();
// Vitata, Hunter Fly and Side Winder moved from Sage options (c.sage, where Vitata defaulted on) to c.cards, for every job
(function cardsV1(){if(state.cardsV1)return;state.cardsV1=true;for(const j in state.chars){const c=state.chars[j],s=c&&c.sage;if(!s||typeof s!=="object")continue;
  if(j==="Sage"&&!c.cards){c.cards={};for(const k in CARD_D)c.cards[k]=s[k]!=null?s[k]:k==="vitata"?true:CARD_D[k]}for(const k in CARD_D)delete s[k]}save()})();
// Energy Coat and "SP items at x% SP" moved from Sage options (c.sage, where Energy Coat defaulted on) to c.ec, for Mages and Wizards too
(function ecV1(){if(state.ecV1)return;state.ecV1=true;for(const j in state.chars){const c=state.chars[j],s=c&&c.sage;if(!s||typeof s!=="object")continue;
  if(j==="Sage"&&!c.ec)c.ec={on:s.ecOn!=null?!!s.ecOn:true,spPct:s.autoSpPct!=null?s.autoSpPct:EC_D.spPct};delete s.ecOn;delete s.autoSpPct}save()})();
// ---- helpers ----
// a short message at the bottom of the screen
let TOAST_T=0;
function showToast(msg,ms=4000){const el=$("toast");if(!el)return;el.textContent=msg;el.hidden=false;clearTimeout(TOAST_T);TOAST_T=setTimeout(()=>{el.hidden=true},ms)}
const sumStat=v=>String(v??"").split("+").reduce((a,x)=>a+(parseFloat(x)||0),0);
const fmtN=n=>isFinite(n)?Math.round(n).toLocaleString("en-GB"):"–";
function fmtP(v){return Number.isInteger(v)?String(v):v.toFixed(1)}
const fmtT=t=>new Date(t).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
const fmtD=t=>new Date(t).toLocaleDateString("en-GB",{day:"numeric",month:"short"});
const dayKey=t=>new Date(t).toDateString();
// entries sorted by time that run over more than one calendar day show their date as well as the time
const multiDay=es=>es.length>1&&dayKey(es[0].t)!==dayKey(es[es.length-1].t);
const pct=(n,d=2)=>isFinite(n)?n.toFixed(d)+"%":"–";
function fmtDur(h){if(!isFinite(h)||h<0)return "–";const m=Math.round(h*60),hh=Math.floor(m/60),mm=m%60;if(hh>=24){const d=Math.floor(hh/24);return `~${d}d ${hh%24}h ${mm}m\n~${hh}h ${mm}m`}return hh?`~${hh}h ${mm}m`:`~${mm}m`}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
const num=(v,d=0)=>{const x=+v;return isFinite(x)?x:d};
// the base EXP table in use at time t (an entry's time): the first one in EXP_TABLE_LOG still in use then, else the current one, so
// entries logged before an update keep their rates. No t: the current table
const expTableAt=t=>(t!=null&&EXP_TABLE_LOG.find(x=>t<x.until)||{table:EXP_TABLE}).table;
// EXP to the next level, at time t (see expTableAt)
const lvExp=(lv,t)=>expTableAt(t)[lv]||null;
// the server's base level cap: raise it when a patch does. At it base EXP no longer counts, so the EXP Hunter ranks by zeny
// (80 from the 12 November 2026 patch)
const MAX_BASE_LV=80;
// the highest base level a goal can be worked out to: one past the EXP table's last level, at most the cap
const GOAL_TOP_LV=Math.min(MAX_BASE_LV,Math.max(...Object.keys(EXP_TABLE).map(Number))+1);
// a base level goal saved at Lv 70, the cap before the 12 November 2026 patch, goes back to the default (the cap, Lv 80) once;
// goalLv80 marks it done, so a Lv 70 goal picked after that stays
if(!state.goalLv80){if(+state.goalLv===70)state.goalLv=null;state.goalLv80=1}
const atMaxLv=()=>num(C().baseLv)>=MAX_BASE_LV;
// Even Share: a kill gives the party 100% + 10% per member beyond the first, up to 130% from 4 members on, split evenly
// (110% for 2, 120% for 3, 130% for 4 to 12), for base and job EXP alike. Players' tests in game gave 130-132% for every party of 4 to 12;
// the odd 131-132% is the damage-dealt rounding below. Checked in game with +20% EXP: Boulder Dwarf Captain (32,822) → 15,753 each for 3 members, 12,800 for 4;
// Squad Leader (33,361) → 22,017 for 2. The game shares EXP by damage dealt, so a kill can come out 1 EXP off
const partyN=(s=cur())=>Math.min(12,Math.max(1,Math.round(num(s&&s.partyN,1))));
const partyBonus=(s=cur())=>10*Math.min(3,partyN(s)-1);
const partyPct=(s=cur())=>Math.floor((100+partyBonus(s))/partyN(s));  // each member's whole % of a kill, for display

