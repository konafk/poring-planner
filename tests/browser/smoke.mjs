// Opens the real page in Chromium and clicks through it: every tab, the search and details popup, the theme button, and a phone-width
// layout. Fails on any script error. Not a tests/*.test.mjs file, since it needs Playwright:
//   npm i --no-save playwright && npx playwright install chromium && node tests/browser/smoke.mjs
// (where Playwright is installed globally instead: NODE_PATH="$(npm root -g)" node tests/browser/smoke.mjs)
import { createRequire } from "module";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import assert from "assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const page_url = new URL("../../index.html", import.meta.url).href;
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

const browser = await chromium.launch();
// a fresh page; errs collects uncaught errors and console errors (a font or image that can't load offline isn't one)
async function open(opts = {}) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 }, ...opts }), errs = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR_/.test(m.text())) errs.push(m.text()); });
  await page.goto(page_url);
  await page.waitForSelector('[data-tabbtn="home"][aria-selected="true"]');
  return { page, errs };
}
const tabs = page => page.$$eval("[data-tabbtn]", bs => bs.map(b => b.dataset.tabbtn));
// a tab, as a player opens it: in the top bar (full width off) its group's menu first, when the tab isn't showing
async function goTab(page, tab) {
  const b = page.locator(`[data-tabbtn="${tab}"]`);
  if (!(await b.isVisible())) await page.click(`.navSec:has([data-tabbtn="${tab}"]) > .navGrp`);
  await b.click();
}

// in the page: after an edit on one tab, the tabs whose cards aren't what they'd be drawn from scratch (a card missing from render.js TAB_CARDS)
const staleTabs = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), stale = [];
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; for (const n of ["input", "change"]) e.dispatchEvent(new Event(n, { bubbles: true })); };
  // Where to farm is drawn just after Home and Farming open (farmLater)
  const go = async k => { showTab(k); if (k === "home" || k === "track") await wait(400); };
  const text = k => [...document.querySelectorAll("[data-tab]")].filter(e => e.dataset.tab.split(" ").includes(k)).map(e => e.textContent
    + [...e.querySelectorAll("input:not([type=time]),select,textarea")].map(i => `|${i.type === "checkbox" ? i.checked : i.value}`).join("") + [...e.querySelectorAll("[hidden]")].map(x => "~" + x.id).join("")).join("").replace(/\d\d:\d\d(:\d\d)?/g, "T");
  const edits = [["char", () => { set("st_dex", "55"); set("baseLv", "66"); }], ["char", () => set("job", "Knight"), true], ["track", () => { cur().entries.push({ t: Date.now(), lv: 66, pct: 50 }); save(); renderAll(); }, true]];
  for (const [at, edit, back] of edits) {
    await go(at); edit();
    const ks = [...new Set([...document.querySelectorAll("[data-tabbtn]")].map(b => b.dataset.tabbtn))].filter(k => k !== "mvp" && k !== "daily"), shown = {};   // those two have clocks
    if (back) ks.reverse();                                          // Reference before Character: they share a card
    for (const k of ks) { await go(k); shown[k] = text(k); }
    // from scratch: every card, whatever tabs TAB_CARDS gives it. After all the tabs were read, as it brings the other tabs' cards up to date too
    for (const k of ks) { await go(k); TAB_CARDS.forEach(x => x.at = null); renderAll(); drawCards(null); if (text(k) !== shown[k]) stale.push(`${k} after an edit on ${at}`); }
  }
  return stale;
};

try {
  await t("every tab opens its own panel, with no script errors", async () => {
    const { page, errs } = await open();
    for (const tab of await tabs(page)) {
      await goTab(page, tab);
      const shown = await page.$$eval("[data-tab]", els => els.filter(el => !el.hidden).map(el => el.dataset.tab.split(" ")));
      assert.ok(shown.length && shown.every(ts => ts.includes(tab)), `tab ${tab}`);   // a tab can have several panels, and a panel several tabs: only its own show
      assert.equal(await page.getAttribute(`[data-tabbtn="${tab}"]`, "aria-selected"), "true");
    }
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("a tab opened after an edit on another one shows what it would drawn from scratch", async () => {
    const { page, errs } = await open(), bk = JSON.parse(readFileSync(fileURLToPath(new URL("../fixtures/backup-2-accounts.json", import.meta.url)), "utf8"));
    await page.evaluate(bk => {
      STALE = true;                                                    // the page writes nothing more until it reloads
      localStorage.setItem(ACCT_KEY, JSON.stringify({ list: bk.accounts.map(a => ({ id: a.id, name: a.name })), active: bk.active }));
      bk.accounts.forEach(a => localStorage.setItem(acctKey(a.id), JSON.stringify(a.data)));
    }, bk);
    await page.reload();
    await page.waitForFunction("DREW_ALL&&state.sessions.length>0");
    assert.deepEqual(await page.evaluate(staleTabs), []);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Ctrl+K finds a monster and Enter opens its details popup", async () => {
    const { page, errs } = await open();
    await page.keyboard.press("Control+k");
    await page.waitForSelector("#jump[open]");
    await page.fill("#jumpInput", "Poring");
    await page.waitForSelector('#jumpList [aria-selected="true"]');
    await page.keyboard.press("Enter");
    await page.waitForSelector("#infoDlg[open]");
    assert.match(await page.textContent("#infoDlgTitle"), /Poring/);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("a details link (#item/909) opens its popup, and closing it puts the tab's link back", async () => {
    const page = await browser.newPage(), errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.goto(page_url + "#item/909");
    await page.waitForSelector("#infoDlg[open]");
    assert.equal(await page.textContent("#infoDlgTitle"), "Jellopy");
    assert.match(await page.getAttribute("#infoShare", "href"), /#item\/909$/);
    await page.click("#infoDlgClose");
    await page.waitForFunction(() => location.hash === "#home");
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("the Farming tab: its own link and its old name's (#session, #track) open it, and the address becomes #farming", async () => {
    for (const h of ["#farming", "#session", "#track"]) {
      const page = await browser.newPage();
      await page.goto(page_url + h);
      await page.waitForSelector('[data-tabbtn="track"][aria-selected="true"]');
      assert.equal(await page.textContent("#heroTitle"), "Farming");
      await page.waitForFunction(() => location.hash === "#farming");
      await page.close();
    }
  });

  await t("Settings: the theme cycles auto → light → dark, the sidebar follows, and the menu stays open", async () => {
    const { page, errs } = await open({ colorScheme: "light" });
    // the sidebar's background brightness, 0 (black) to 255 (white)
    const sideLum = () => page.$eval(".side", el => {
      const [r, g, b] = getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    });
    assert.ok(await sideLum() > 200, "auto on a light device: light sidebar");
    assert.ok(!await page.isVisible("#themeBtn"), "theme is in the closed Settings menu");
    await page.click("#setBtn");
    await page.click("#themeBtn");
    assert.equal(await page.getAttribute("html", "data-theme"), "light");
    assert.ok(await sideLum() > 200, "light: light sidebar");
    await page.click("#themeBtn");
    assert.equal(await page.getAttribute("html", "data-theme"), "dark");
    assert.ok(await sideLum() < 40, "dark: dark sidebar");
    await page.click("#themeBtn");
    assert.equal(await page.getAttribute("html", "data-theme"), null);
    assert.ok(await page.isVisible("#setMenu"), "picking a setting keeps the menu open");
    await page.keyboard.press("Escape");
    assert.ok(!await page.isVisible("#setMenu"), "Esc closes it");
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("the account picker is on the Character tab, the session picker on the Farming tab, each with a + New button", async () => {
    const { page, errs } = await open();
    await goTab(page, "char");                          // a new player starts on Home
    assert.ok(await page.isVisible("#acctSel") && await page.isVisible("#newAcct"));
    assert.ok(!await page.isVisible("#sessionSel") && !await page.isVisible("#bonus"));
    await goTab(page, "track");
    assert.ok(await page.isVisible("#sessionSel") && !await page.isVisible("#acctSel"));
    assert.ok(await page.isVisible("#bonus") && await page.isVisible("#dropBonus") && await page.isVisible("#deathRate"));   // the server's rates, under the session picker
    assert.equal(await page.textContent("#sessionSel"), "No session yet");     // a new player has no session until they start one
    assert.ok(await page.isDisabled("#editSession"));
    await page.click("#farmCard h2");                                  // fold Where to farm: + New session unfolds it
    assert.ok(await page.evaluate("$('farmCard').classList.contains('collapsed')"));
    await page.click("#newSession");                                   // a new session, then down to the Farming tab's monster picker
    assert.equal(await page.evaluate("state.sessions.length"), 1);
    assert.equal(await page.textContent("#sessionSel"), "New session");
    assert.equal(await page.getAttribute('[data-tabbtn="track"]', "aria-selected"), "true");
    assert.ok(await page.isVisible("#farmCard"));
    assert.ok(!await page.evaluate("$('farmCard').classList.contains('collapsed')"));
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Archive in the session's ⋯ menu hides it from the picker (Show archived lists it under Archived), keeps its entries, and Unarchive puts it back", async () => {
    const { page, errs } = await open();
    await page.evaluate("state.sessions.push({id:'sA',name:'Alpha',mobIds:[],entries:[{t:1,lv:50,pct:10}]},{id:'sB',name:'Beta',mobIds:[],entries:[]});state.current='sA';save();renderAll()");
    await goTab(page, "track");
    const groups = () => page.$$eval("#sessionSel > *", els => els.map(e => e.tagName === "OPTGROUP" ? e.label + ":" + [...e.children].map(o => o.textContent).join(",") : e.textContent));
    assert.deepEqual(await groups(), ["Alpha", "Beta"]);
    await page.click('[aria-controls="sessMenu"]');
    assert.ok(!await page.isVisible("#showArch"));                           // nothing archived: no Show archived
    await page.click("#archSession");
    assert.equal(await page.evaluate("state.current"), "sB");                 // opens the next session that isn't archived
    assert.deepEqual(await groups(), ["Beta"]);                               // Show archived is off by default
    await page.click('[aria-controls="sessMenu"]');
    assert.equal(await page.textContent("#showArch"), "Show archived: off");
    await page.click("#showArch");
    assert.ok(await page.isVisible("#sessMenu"));                             // the menu stays open
    assert.equal(await page.getAttribute("#showArch", "aria-pressed"), "true");
    assert.deepEqual(await groups(), ["Beta", "Archived:Alpha"]);
    assert.equal(await page.evaluate("localStorage.getItem('rozero-farm-planner-showarch')"), "1");
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate("state.sessions.find(s=>s.id==='sA').entries.length"), 1);
    assert.equal(await page.getAttribute("#bkCopyLive", "hidden"), null);     // Backup: a second copy, without archived sessions
    await page.evaluate("$('bkCopyLive').click()");
    const live = JSON.parse(await page.inputValue("#bkText")).accounts[0].data;
    assert.deepEqual([live.sessions.map(s => s.id), live.current], [["sB"], "sB"]);
    await page.evaluate("$('bkCopy').click()");                              // the full backup keeps it
    assert.deepEqual(JSON.parse(await page.inputValue("#bkText")).accounts[0].data.sessions.map(s => s.id), ["sA", "sB"]);
    await page.selectOption("#sessionSel", "sA");                            // still opens from the picker, and Unarchive puts it back
    await page.click('[aria-controls="sessMenu"]');
    assert.equal(await page.textContent("#archSession"), "Unarchive");
    await page.click("#archSession");
    assert.deepEqual(await groups(), ["Alpha", "Beta"]);
    assert.equal(await page.evaluate("state.current"), "sA");
    assert.equal(await page.getAttribute("#bkCopyLive", "hidden"), "");       // nothing archived: just the one Copy backup
    await page.evaluate("state.sessions.find(s=>s.id==='sA').archived=true;renderAll()");
    await page.click('[aria-controls="sessMenu"]');
    await page.click("#showArch");                                           // off again: only the current archived session stays
    assert.deepEqual(await groups(), ["Beta", "Archived:Alpha"]);
    await page.selectOption("#sessionSel", "sB");
    assert.deepEqual(await groups(), ["Beta"]);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Monsters & maps isn't tied to the session: no session controls, and neither changes the other's map", async () => {
    const { page, errs } = await open();
    await page.evaluate("C().mode='build';buildOf(C()).base.str=30;newSess();farmMap('nrd_dun01')");
    await goTab(page, "maps");
    assert.notEqual(await page.inputValue("#mapInput"), "nrd_dun01");          // no map picked here yet: not the session's
    assert.equal(await page.$$eval("#mapCard [data-sessmob], #mapCard [data-farm], #mapCard tr.sel, #mobTable tr.sel", x => x.length), 0);
    assert.ok(!/session/i.test(await page.innerText("#mapCard")));
    await page.fill("#mapInput", "gef_dun01");
    await page.press("#mapInput", "Enter");
    assert.equal(await page.evaluate("sessMap(cur())"), "nrd_dun01");          // looking a map up doesn't change what you farm
    await goTab(page, "track");
    await page.click("#newSession");
    assert.equal(await page.evaluate("sessMap(cur())"), null);
    await goTab(page, "maps");
    assert.equal(await page.inputValue("#mapInput"), "gef_dun01");             // and a new session doesn't change the map looked up
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Where to farm: best spots by EXP and zeny, Farm here sets the session's map, one ranking at a time", async () => {
    const { page, errs } = await open();
    await page.evaluate("C().mode='build';buildOf(C()).base.str=30");                           // the spots show once there's a character
    await goTab(page, "track");                         // Where to farm is on the Farming tab
    await page.click("#newSession");                                   // a session first: its first Farm here would re-rank the spots
    assert.equal(await page.$$eval("#spots .spot", s => s.length), 6);              // top 3 by EXP, top 3 by zeny
    // the ranking under them lists every rank from #1, the spots' maps too. Best maps folds both
    const ranks = id => page.$$eval(`#${id} tbody tr`, rs => rs.map(r => r.cells[0].textContent).join());
    assert.equal(await ranks("bestTable"), "1,2,3,4,5,6,7,8,9,10");
    assert.equal(await ranks("huntTable"), "1,2,3,4,5,6,7,8,9,10");
    await page.click("#rankMore > summary");
    await page.waitForFunction("!!(state.collapsed || {})['Where to farm: ranking']");   // the toggle event comes after the click
    assert.ok(!await page.isVisible("#spots") && !await page.isVisible("#bestTable"));
    assert.match(await page.textContent("#rankSum"), /^EXP: .+ · zeny: .+ · ranked by EXP · top 10$/);
    await page.click("#rankMore > summary");
    const mp = await page.getAttribute("#spots .spot [data-farm]", "data-farm");
    await page.click("#spots .spot [data-farm]");
    assert.equal(await page.evaluate("sessMap(cur())"), mp);
    assert.ok(await page.isVisible("#toast"));
    assert.match(await page.textContent("#spots .spot"), /✓ farming/);
    // Your numbers on the Character tab: the map's kill time, damage per second, EXP and zeny, then the time per attack, ASPD and SP
    await goTab(page, "char");
    const keys = await page.$$eval("#charTiles .tile .k", ks => ks.map(k => k.textContent));
    assert.deepEqual(keys.slice(1), ["Damage / s", "EXP / min", "Zeny / hr", "Time per attack", "ASPD", "SP use vs regen"]);
    // Show the working: the map's EXP / min opens its steps, which end on the number the tile shows
    await page.$eval('#charTiles [data-wk="mexp"]', b => b.click());   // the first-visit tour offer can sit over it, and a later test needs the offer
    assert.ok(await page.isVisible("#wkDlg"));
    const tileV = await page.$eval('#charTiles [data-wk="mexp"]', b => b.closest(".tile").querySelector(".v").textContent);
    const lastV = await page.$eval("#wkDlg .wkSteps li:last-child b", b => b.textContent);
    assert.equal(Math.round(+lastV.replace(/,/g, "")).toLocaleString("en-GB"), tileV);
    await page.keyboard.press("Escape");
    assert.ok(!await page.isVisible("#wkDlg"));
    assert.match(await page.getAttribute("#charTiles .tile", "title"), /walk/);
    await goTab(page, "track");
    assert.ok(await page.isVisible("#bestTable") && !await page.isVisible("#huntTable"));
    await page.click('[data-farmby="zeny"]');
    assert.ok(!await page.isVisible("#bestTable") && await page.isVisible("#huntTable"));
    assert.ok(!await page.isVisible("#teleSec"), "options are folded");
    await page.click("#farmMore summary");
    assert.ok(await page.isVisible("#teleSec") && !await page.isVisible("#calOn"), "zeny options only");
    // Farm here on a row doesn't also open the row in the map planner
    const row = await page.getAttribute("#huntTable tbody [data-farm]", "data-farm");
    await page.click("#huntTable tbody [data-farm]");
    assert.equal(await page.evaluate("sessMap(cur())"), row);
    // the session's map lists all its monsters: − Session takes one out, + Session puts it back
    const on = await page.evaluate("sessMap(cur())");
    assert.equal(await page.$$eval("#sessMobTable tbody tr", r => r.length), await page.evaluate(`MAPMOBS[${JSON.stringify(on)}].length`));
    const id = +(await page.getAttribute('#sessMobTable [data-sessmob]:text("− Session")', "data-sessmob"));
    await page.click(`#sessMobTable [data-sessmob="${id}"]`);
    assert.ok(await page.evaluate(`!cur().mobIds.includes(${id})`));
    await page.click(`#sessMobTable [data-sessmob="${id}"]`);
    assert.ok(await page.evaluate(`cur().mobIds.includes(${id})`));
    // the world map farms the box clicked, the ranking's maps numbered on it
    const wm = await page.getAttribute('#farmWorld .wmBox[data-rank="1"]', "data-wm");
    await page.click('#farmWorld .wmBox[data-rank="1"]');
    assert.ok(wm.split(",").includes(await page.evaluate("sessMap(cur())")));
    // Farming on lists every other open map too: picking one farms it with its monsters
    const other = await page.$eval("#sessMapSel optgroup option", o => o.value);
    await page.selectOption("#sessMapSel", other);
    assert.equal(await page.evaluate("sessMap(cur())"), other);
    assert.equal(await page.inputValue("#sessMapSel"), other);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("main nav: a desktop sidebar with the open tab's sections, other groups unfolding in place; menus along the top on a phone", async () => {
    const { page, errs } = await open();
    // a desktop window: Monsters & maps' group is listed, with its sections under it, and not again on the page
    await goTab(page, "maps");
    assert.deepEqual(await page.$$eval(".navSubs a", as => as.map(a => a.textContent)), ["Map", "Monsters"]);
    assert.equal(await page.isVisible("#pageNav"), false);
    // another group: folded to its heading, which unfolds it in the sidebar (not a menu)
    assert.equal(await page.isVisible('[data-tabbtn="news"]'), false);
    await page.click('.navSec:has([data-tabbtn="news"]) > .navGrp');
    assert.equal(await page.isVisible('[data-tabbtn="news"]'), true);
    assert.equal(await page.$eval('[data-tabbtn="news"]', b => getComputedStyle(b.parentNode).position), "static");
    assert.equal(await page.getAttribute('.navSec:has([data-tabbtn="news"]) > .navGrp', "aria-expanded"), "true");
    await page.click('[data-tabbtn="news"]');
    assert.equal(await page.getAttribute('[data-tabbtn="news"]', "aria-selected"), "true");
    assert.equal(await page.locator(".navSec.open").count(), 0);
    // a phone: Home and a menu for each group along the top, no sections in it
    await page.setViewportSize({ width: 390, height: 800 });
    assert.equal(await page.isVisible('.navSec:has([data-tabbtn="items"]) > .navGrp'), true);
    assert.equal(await page.isVisible('[data-tabbtn="items"]'), false);
    await page.click('.navSec:has([data-tabbtn="items"]) > .navGrp');
    // the menu is in the top layer, so the sideways-scrolling row can't clip it (iOS Safari did), and placed under its heading
    assert.equal(await page.$eval('.navSec:has([data-tabbtn="items"]) > .navItems', m => m.matches(":popover-open")), true);
    const [hd, mn] = await Promise.all(['.navSec:has([data-tabbtn="items"]) > .navGrp', '.navSec:has([data-tabbtn="items"]) > .navItems']
      .map(s => page.$eval(s, e => { const r = e.getBoundingClientRect(); return { bottom: r.bottom, top: r.top, h: r.height }; })));
    assert.ok(mn.top >= hd.bottom && mn.top - hd.bottom < 12 && mn.h > 100, JSON.stringify({ hd, mn }));
    await page.click('[data-tabbtn="items"]');
    assert.equal(await page.getAttribute('[data-tabbtn="items"]', "aria-selected"), "true");
    assert.equal(await page.locator("[popover]").count(), 0);
    assert.equal(await page.locator(".navSubs").count(), 0);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("main nav: a menu stays open and usable while the page scrolls or the address bar resizes it; a section link works with text selected or a slip of the mouse", async () => {
    const { page, errs } = await open({ viewport: { width: 390, height: 740 } });
    const grp = '.navSec:has([data-tabbtn="items"]) > .navGrp', menu = '.navSec:has([data-tabbtn="items"]) > .navItems';
    const gap = () => page.evaluate(([g, m]) => document.querySelector(m).getBoundingClientRect().top - document.querySelector(g).getBoundingClientRect().bottom, [grp, menu]);
    await goTab(page, "maps");
    await page.click(grp);
    await page.evaluate(async () => { for (let i = 0; i < 40; i++) { scrollBy(0, 6); await new Promise(r => setTimeout(r, 16)); } });
    assert.ok(await page.evaluate("scrollY") > 100);
    assert.equal(await page.isVisible(menu), true);
    await page.setViewportSize({ width: 390, height: 796 });
    await page.waitForTimeout(100);
    assert.equal(await page.isVisible(menu), true);
    assert.ok(Math.abs(await gap() - 6) < 2, `gap ${await gap()}`);
    await page.mouse.click(380, 780);
    assert.equal(await page.isVisible(menu), false);
    // a phone held sideways: the menu fits the screen, so its last tab can be scrolled to and clicked
    await page.setViewportSize({ width: 740, height: 340 });
    await page.click(grp);
    assert.ok(await page.$eval(menu, m => m.getBoundingClientRect().bottom <= innerHeight));
    await page.click('[data-tabbtn="star"]');
    assert.equal(await page.getAttribute('[data-tabbtn="star"]', "aria-selected"), "true");
    // the sidebar's section links
    await page.setViewportSize({ width: 1300, height: 850 });
    await goTab(page, "char");
    for (const [what, slip, sel] of [["text selected", 0, true], ["a slip", 6, false], ["both", 6, true]]) {
      await page.evaluate(sel => { scrollTo(0, 0); getSelection().removeAllRanges(); if (sel) getSelection().selectAllChildren(document.querySelector("#heroTitle")); }, sel);
      const b = await page.locator(".navSubs a").nth(3).boundingBox();
      await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 20 + slip, b.y + 11, { steps: 3 }); await page.mouse.up();
      await page.waitForFunction("scrollY>300", null, { timeout: 3000 }).catch(() => assert.fail(`section link did nothing: ${what}`));
    }
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Home's search bar: typing in it opens the search with what you typed; the sidebar's Search opens it empty", async () => {
    const { page, errs } = await open();
    await page.click("#searchBtn");
    assert.equal(await page.inputValue("#jumpInput"), "");
    await page.keyboard.press("Escape");
    await page.click("#homeSearch");
    assert.equal(await page.isVisible("#jump"), true);
    await page.keyboard.press("Escape");
    await page.focus("#homeSearch");
    await page.keyboard.type("poring");
    assert.equal(await page.inputValue("#jumpInput"), "poring");
    assert.match(await page.textContent("#jumpList"), /Poring/);
    assert.deepEqual(errs, []);
    await page.close();
  });

  // the site's database, faked: nothing leaves the machine. sent / patched collect what the page writes to the problem reports
  async function fakeDb(page, { admin = false } = {}) {
    const db = { sent: [], patched: [] }, cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
    await page.route(/\.supabase\.co\//, async route => {
      const req = route.request(), path = new URL(req.url()).pathname, ok = json => route.fulfill({ headers: cors, json });
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (path === "/rest/v1/rpc/is_admin") return ok(admin);
      if (path === "/rest/v1/rpc/problem_reports") return ok([{ id: 7, body: "Market is blank", details: { page: "Market", window: "390×800" }, done: false, created_at: new Date().toISOString(), discord_name: "Someone", discord_id: "123" }]);
      if (path === "/rest/v1/problems" && req.method() === "POST") { db.sent.push(JSON.parse(req.postData())); return route.fulfill({ status: 201, headers: cors, body: "" }); }
      if (path === "/rest/v1/problems" && req.method() === "PATCH") { db.patched.push([req.url(), JSON.parse(req.postData())]); return route.fulfill({ status: 204, headers: cors, body: "" }); }
      return ok([]);
    });
    return db;
  }
  const loggedIn = page => page.addInitScript(() => localStorage.setItem("rozero-farm-planner-auth", JSON.stringify({ access_token: "t", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "u1", name: "Tester" } })));

  await t("Report a problem: the dialog shows what goes with the text, sends only that, and an admin's Problem reports list marks one done", async () => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } }), errs = [];
    page.on("pageerror", e => errs.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR_/.test(m.text())) errs.push(m.text()); });
    const db = await fakeDb(page, { admin: true });
    await loggedIn(page);
    await page.goto(page_url);
    await page.waitForSelector('[data-tabbtn="home"][aria-selected="true"]');
    await page.evaluate("state.prices[909]=987654;C().mode='status';save()");          // saved data, which never goes with a report
    await goTab(page, "char");
    await page.click("#reportBtn");
    await page.waitForSelector("#reportDlg[open]");
    const pre = await page.textContent("#reportPre");
    assert.match(pre, /^Page: Character$/m);
    assert.match(pre, /^Job: \w/m);
    assert.match(pre, /^Character mode: Status window$/m);
    assert.match(pre, /^Browser: Chrome \d+ on \w+/m);
    assert.match(pre, /^Window: 1300×850/m);
    assert.match(await page.textContent("#reportWho"), /Sent as Tester/);
    assert.ok(await page.isDisabled("#reportBar [type=submit]"), "nothing typed: Send is off");
    await page.fill("#reportText", "  The gear table is empty  ");
    await page.click("#reportBar [type=submit]");
    await page.waitForFunction(() => !document.querySelector("#reportDlg").open);
    assert.equal(db.sent.length, 1);
    assert.deepEqual(Object.keys(db.sent[0]).sort(), ["body", "details"]);
    assert.equal(db.sent[0].body, "The gear table is empty");
    assert.equal(await page.evaluate(d => reportLines(d), db.sent[0].details), pre);  // exactly what the dialog showed
    assert.ok(!JSON.stringify(db.sent[0]).includes("987654"));
    // unticked: the text alone
    await page.click("#reportBtn");
    await page.uncheck("#reportTech");
    assert.equal(await page.textContent("#reportPre"), "Only your text.");
    await page.fill("#reportText", "Just text");
    await page.click("#reportBar [type=submit]");
    await page.waitForFunction(() => !document.querySelector("#reportDlg").open);
    assert.deepEqual(db.sent[1], { body: "Just text", details: {} });
    // the database says this player is an admin: Problem reports in Settings lists the open ones, Mark done moves one to Done
    await page.waitForSelector("#probsBtn:not([hidden])", { state: "attached" });
    await page.click("#setBtn");
    await page.click("#probsBtn");
    await page.waitForSelector("#probsDlg[open] .probItem");
    assert.match(await page.textContent("#probsList"), /Market is blank[\s\S]*Page: Market/);
    assert.equal(await page.textContent("#probsSub"), "1 open · 1 in all");
    await page.click("#probsList [data-probdone]");
    await page.waitForFunction(() => document.querySelector("#probsList").textContent.includes("No open reports."));
    assert.deepEqual(db.patched.map(([u, b]) => [new URL(u).search, b]), [["?id=eq.7", { done: true }]]);
    await page.click('[data-probsf="done"]');
    assert.match(await page.textContent("#probsList"), /Market is blank/);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Report a problem at phone width, logged out: the button is in the top bar and the dialog asks for a Discord login instead of sending", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 800 } }), errs = [];
    page.on("pageerror", e => errs.push(e.message));
    const db = await fakeDb(page);
    await page.goto(page_url);
    await page.waitForSelector('[data-tabbtn="home"][aria-selected="true"]');
    assert.ok(await page.isVisible("#reportBtn"));
    assert.ok(!await page.isVisible("#probsBtn"));
    await page.click("#reportBtn");
    await page.waitForSelector("#reportDlg[open]");
    assert.ok(await page.isVisible("#reportBar [data-reportlogin]"));
    assert.equal(await page.locator("#reportBar [type=submit]").count(), 0);
    await page.$eval("#reportDlg", d => Promise.all(d.getAnimations().map(a => a.finished)));   // the sheet rising from the bottom edge
    const box = await page.$eval("#reportDlg", d => { const r = d.getBoundingClientRect(); return [r.left, r.right, r.bottom]; });
    assert.ok(box[0] >= 0 && box[1] <= 390 && box[2] <= 800, `dialog at ${box}`);
    const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(sw <= w, `${sw}px wide in a ${w}px window`);
    await page.keyboard.press("Escape");
    assert.ok(!await page.isVisible("#reportDlg"));
    assert.equal(db.sent.length, 0);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("the tour: offered once on a first visit, keys move through it, Esc closes it where it started, and it saves nothing else", async () => {
    const { page, errs } = await open();
    const saved = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k !== "rozero-farm-planner-tour").sort().map(k => [k, localStorage.getItem(k)])));
    await page.waitForSelector(".tourOffer");                          // nothing saved yet: one offer, not the tour itself
    assert.ok(!await page.isVisible(".tourCard[role=dialog][aria-modal]"));
    const before = await saved();
    await page.click("#tourOfferGo");
    assert.equal(await page.textContent("#tourCount"), "1 of 7");
    assert.ok(!await page.isVisible(".tourOffer"));
    await page.keyboard.press("ArrowRight");                           // step 2 is on the Character tab
    assert.equal(await page.textContent("#tourCount"), "2 of 7");
    assert.equal(await page.getAttribute('[data-tabbtn="char"]', "aria-selected"), "true");
    assert.equal(await page.evaluate("location.hash"), "#home");        // the address keeps the tab it started on
    await page.keyboard.press("Enter");
    assert.equal(await page.textContent("#tourCount"), "3 of 7");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.textContent("#tourCount"), "2 of 7");
    await page.keyboard.press("Escape");
    assert.ok(!await page.isVisible(".tourCard"));
    assert.equal(await page.getAttribute('[data-tabbtn="home"]', "aria-selected"), "true");
    assert.deepEqual(await saved(), before);
    await page.reload();                                               // offered (and taken): not again
    await page.waitForSelector('[data-tabbtn="home"][aria-selected="true"]');
    await page.waitForTimeout(1200);
    assert.ok(!await page.isVisible(".tourOffer"));
    await page.click("#tourBtn");                                      // Home's button runs it to the end
    for (let i = 1; i < 7; i++) await page.keyboard.press("ArrowRight");
    assert.equal(await page.textContent("#tourCount"), "7 of 7");
    assert.equal(await page.textContent("#tourNext"), "Done");
    await page.keyboard.press("Enter");
    assert.ok(!await page.isVisible(".tourCard"));
    assert.equal(await page.getAttribute('[data-tabbtn="home"]', "aria-selected"), "true");
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("Update log: not on a first visit, pops up once on Home when there's a newer day, marks the new days, and Home's button opens it", async () => {
    const { page, errs } = await open();
    const KEY = "rozero-farm-planner-updseen", newest = await page.evaluate("SITE_UPDATES[0].date");
    await page.waitForTimeout(1200);
    assert.ok(!await page.isVisible("#updDlg"));                       // a first visit only records the newest day
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), newest);
    await page.evaluate(k => { localStorage.setItem(k, "2000-01-01"); localStorage.setItem("rozero-farm-planner-tour", "done") }, KEY);
    await page.reload();
    await page.waitForSelector("#updDlg[open]");
    assert.equal(await page.locator(".updDay.fresh").count(), await page.evaluate("SITE_UPDATES.length"));
    await page.keyboard.press("Escape");
    assert.ok(!await page.isVisible("#updDlg"));
    await page.waitForFunction(([k, n]) => localStorage.getItem(k) === n, [KEY, newest]);   // closing records the newest day
    await page.reload();                                               // seen: not again, nothing marked
    await page.waitForSelector('[data-tabbtn="home"][aria-selected="true"]');
    await page.waitForTimeout(1200);
    assert.ok(!await page.isVisible("#updDlg"));
    await page.click("#updBtn");
    assert.ok(await page.isVisible("#updDlg"));
    assert.equal(await page.locator(".updDay.fresh").count(), 0);
    await page.click("[data-updclose]");
    assert.ok(!await page.isVisible("#updDlg"));
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("phone width: the tour is a sheet along the bottom, every step lights up its part", async () => {
    const { page, errs } = await open({ viewport: { width: 390, height: 800 } });
    await page.click("#tourBtn");
    for (let i = 1; i <= 7; i++) {
      assert.equal(await page.textContent("#tourCount"), `${i} of 7`);
      const [card, hole] = await page.evaluate(() => [".tourCard[aria-modal]", ".tourHole"].map(s => document.querySelector(s).getBoundingClientRect().toJSON()));
      assert.ok(card.bottom > 780 && card.width > 360, `step ${i}: the card is a sheet`);
      assert.ok(hole.height > 20 && hole.top < card.top, `step ${i}: its part shows above the sheet`);
      await page.click("#tourNext");
    }
    assert.ok(!await page.isVisible(".tourCard"));
    assert.deepEqual(errs, []);
    await page.close();
  });

  await t("phone width: no tab scrolls sideways", async () => {
    const { page, errs } = await open({ viewport: { width: 390, height: 800 } });
    for (const tab of await tabs(page)) {
      await goTab(page, tab);
      const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(sw <= w, `tab ${tab} is ${sw}px wide in a ${w}px window`);
    }
    assert.deepEqual(errs, []);
    await page.close();
  });
} finally {
  await browser.close();
}
console.log(`${passed} tests passed`);
