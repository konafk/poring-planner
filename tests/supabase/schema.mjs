// Runs supabase/schema.sql in PGlite (Postgres in Node) with a stand-in for Supabase's auth schema and roles, then checks the rules
// as each kind of user: anyone, a player, a banned player, an admin. It needs PGlite, so it isn't a *.test.mjs file:
//   npm i --no-save @electric-sql/pglite && node tests/supabase/schema.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "fs";
import assert from "assert/strict";

const db = new PGlite();
const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);
await db.exec(schema);
await db.exec(schema); // running it twice is safe
const U = n => `00000000-0000-0000-0000-00000000000${n}`;
for (let i = 1; i <= 6; i++) await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [U(i), { full_name: "p" + i }]);
// as a role: anon, or authenticated as user n
const as = async (n, sql, params = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${n ? U(n) : ""}', false); set role ${n ? "authenticated" : "anon"};`);
  try { return (await db.query(sql, params)).rows } finally { await db.exec("reset role") }
};
const fails = async (n, sql, params, re) => { await assert.rejects(as(n, sql, params), re) };
const ins = (n, item, price, refine = 0, opts = "[]", srv = "skadi") =>
  as(n, `insert into public.reports (server, item_id, refine, opts, price) values ($1, $2, $3, $4::jsonb, $5) returning id, user_id, opts, opts_key`, [srv, item, refine, opts, price]);
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log("ok", name) };

await t("anon can't post, read reports or backups", async () => {
  await fails(0, `insert into public.reports (server, item_id, price) values ('skadi', 909, 10)`, [], /permission denied|row-level security|Log in/);
  assert.equal((await as(0, `select * from public.reports`)).length, 0);
  await fails(0, `select * from public.backups`, [], /permission denied/);
  await fails(0, `select * from public.flagged_accounts`, [], /permission denied/);
});
await t("a report is stamped with the poster, whatever user_id the page sends; options sorted", async () => {
  const r = await as(1, `insert into public.reports (user_id, server, item_id, refine, opts, price) values ($1, 'skadi', 28028, 7, '[{"k":"hit","v":5},{"k":"atk","v":20}]', 3000000) returning user_id, opts, opts_key`, [U(2)]);
  assert.equal(r[0].user_id, U(1));
  assert.deepEqual(r[0].opts, [{ k: "atk", v: 20 }, { k: "hit", v: 5 }]);
  assert.equal(r[0].opts_key, "atk=20;hit=5");
});
await t("bad options, prices and servers are refused", async () => {
  await fails(1, `insert into public.reports (server, item_id, opts, price) values ('skadi', 1, '{"k":1}', 5)`, [], /Bad random options/);
  await fails(1, `insert into public.reports (server, item_id, opts, price) values ('skadi', 1, '[{"v":1}]', 5)`, [], /Bad random options/);
  await fails(1, `insert into public.reports (server, item_id, opts, price) values ('skadi', 1, '[{"k":"atk","v":"<b>"}]', 5)`, [], /Bad random options/);
  await fails(1, `insert into public.reports (server, item_id, price) values ('mars', 1, 5)`, [], /check constraint/);
  await fails(1, `insert into public.reports (server, item_id, price) values ('skadi', 1, 0)`, [], /check constraint/);
});
await t("a repeat within the hour is skipped; a player can post the same item several times", async () => {
  assert.equal((await ins(1, 909, 30)).length, 1);
  assert.equal((await ins(1, 909, 30)).length, 0);   // same copy, same price: skipped
  assert.equal((await ins(1, 909, 32)).length, 1);   // another shop
  assert.equal((await as(1, `insert into public.reports (server, item_id, price, selling) values ('skadi', 909, 30, true) returning id`)).length, 1); // now selling it: not a repeat
  assert.equal((await ins(1, 909, 30, 0, "[]", "odin")).length, 1);
});
await t("players see only their own reports and can't edit them", async () => {
  await ins(2, 909, 40);
  assert.ok((await as(2, `select user_id from public.reports`)).every(r => r.user_id === U(2)));
  await as(2, `update public.reports set price = 1`).catch(() => {});
  assert.ok((await as(2, `select price from public.reports`)).every(r => r.price !== "1" && r.price !== 1));
  await as(2, `delete from public.reports where user_id <> $1`, [U(2)]);
  assert.ok((await as(1, `select count(*)::int c from public.reports`))[0].c >= 3); // player 1's still there
});
await t("per item per day cap skips the rest", async () => {
  for (let i = 0; i < 12; i++) await ins(3, 4001, 100000 + i);
  assert.equal((await as(3, `select count(*)::int c from public.reports where item_id = 4001`))[0].c, 10);
});
await t("shared price: median of each player's own median, the lowest report, one player's item shows, outliers left out from 3 players", async () => {
  // item 1201: p4 posts 10 cheap reports, p5 one, p6 a troll price
  for (let i = 0; i < 8; i++) await ins(4, 1201, 1000 + i);
  await ins(5, 1201, 2000);
  let s = await as(0, `select * from public.shared_prices('skadi') where item_id = 1201`);
  assert.equal(s.length, 1);
  assert.equal(s[0].players, 2);
  assert.equal(s[0].reports, 9);
  assert.equal(Number(s[0].price), 1502);            // median of 1003.5 and 2000 = 1501.75
  assert.equal(Number(s[0].low), 1000);
  await ins(6, 1201, 999999999);
  s = await as(0, `select * from public.shared_prices('skadi') where item_id = 1201`);
  assert.equal(s[0].players, 2);                     // the troll is left out
  assert.equal((await as(0, `select players from public.shared_prices('skadi') where item_id = 28028`))[0].players, 1); // one player's item shows
  assert.equal((await as(0, `select * from public.shared_prices('odin') where item_id = 1201`)).length, 0);
});
await t("refined / optioned copies are their own price", async () => {
  await ins(4, 28028, 2800000, 7, '[{"k":"atk","v":20},{"k":"hit","v":5}]');
  const s = await as(0, `select refine, opts, price, players from public.shared_prices('skadi') where item_id = 28028`);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].opts, [{ k: "atk", v: 20 }, { k: "hit", v: 5 }]);
  assert.equal(Number(s[0].price), 2900000);
});
await t("slots: cards (any order), enchant and egg make their own copy; bad cards are refused", async () => {
  const put = (n, cards, enchant, egg, price) => as(n, `insert into public.reports (server, item_id, refine, cards, enchant, egg, price) values ('skadi', 1250, 7, $1, $2, $3, $4) returning cards, slots_key`, [cards, enchant, egg, price]);
  const r = await put(1, [4035, 4001], null, null, 9000000);
  assert.deepEqual(r[0].cards, [4001, 4035]);
  assert.equal(r[0].slots_key, "4001,4035||");
  await put(2, [4035, 4001], null, null, 9500000);
  const empty = await put(3, [], null, null, 300000);                                // empty slots: another copy, keyed as before slots
  assert.equal(empty[0].slots_key, "");
  const s = await as(0, `select refine, cards, price, low, players from public.shared_prices('skadi') where item_id = 1250 order by price`);
  assert.deepEqual(s.map(x => [x.cards, Number(x.price), Number(x.low), x.players]), [[[], 300000, 300000, 1], [[4001, 4035], 9250000, 9000000, 2]]);
  await fails(1, `insert into public.reports (server, item_id, cards, price) values ('skadi', 1250, '{1,2,3,4,5}', 5)`, [], /Bad cards/);
  await fails(1, `insert into public.reports (server, item_id, cards, price) values ('skadi', 1250, '{-1}', 5)`, [], /Bad cards/);
  const e = await as(4, `insert into public.reports (server, item_id, enchant, egg, price, selling) values ('skadi', 24966, ' ', 313582, 500000, true) returning enchant, slots_key`);
  assert.deepEqual([e[0].enchant, e[0].slots_key], [null, "||313582"]);
  const sl = await as(0, `select egg, price from public.sellers('skadi', 24966)`);
  assert.deepEqual(sl.map(x => [x.egg, Number(x.price)]), [[313582, 500000]]);
});
await t("old reports expire; fresh ones win when enough players reported lately", async () => {
  await db.exec(`update public.reports set created_at = now() - interval '40 days' where item_id = 909`);
  assert.equal((await as(0, `select * from public.shared_prices('skadi') where item_id = 909`)).length, 0);
  // item 2301: 3 players 20 days ago at 100, then 3 players this week at 200
  for (const p of [1, 2, 3]) await ins(p, 2301, 100);
  await db.exec(`update public.reports set created_at = now() - interval '20 days' where item_id = 2301`);
  let s = await as(0, `select price, players from public.shared_prices('skadi') where item_id = 2301`);
  assert.equal(Number(s[0].price), 100);
  for (const p of [4, 5]) await ins(p, 2301, 200);
  s = await as(0, `select price, players from public.shared_prices('skadi') where item_id = 2301`);
  assert.equal(s[0].players, 5);                     // only 2 recent: still the whole 30 days
  await ins(6, 2301, 200);
  s = await as(0, `select price, players from public.shared_prices('skadi') where item_id = 2301`);
  assert.equal(s[0].players, 3);
  assert.equal(Number(s[0].price), 200);
});
await t("banned: can't post, and their reports leave the median; only admins ban", async () => {
  await fails(4, `insert into public.banned (user_id) values ($1)`, [U(5)], /row-level security/);
  await db.query(`insert into public.admins values ($1)`, [U(1)]);
  await as(1, `insert into public.banned (user_id, reason) values ($1, 'test')`, [U(5)]);
  await fails(5, `insert into public.reports (server, item_id, price) values ('skadi', 1, 5)`, [], /can't share/);
  const s = await as(0, `select * from public.shared_prices('skadi') where item_id = 1201`);
  assert.deepEqual([s[0].players, Number(s[0].low)], [2, 1000]); // p5 gone: p4 and the troll, too few to tell who's off; the lowest is p4's
  assert.ok((await as(1, `select count(*)::int c from public.reports where user_id = $1`, [U(4)]))[0].c > 0); // admins see all
});
await t("flagged accounts list the troll", async () => {
  for (const p of [1, 2, 3]) await ins(p, 5005, 50000);
  await ins(6, 5005, 9e9);
  const f = await db.query(`select user_id, outliers from public.flagged_accounts`);
  assert.ok(f.rows.some(r => r.user_id === U(6) && r.outliers >= 1));
});
await t("backups: one each, only your own, upsert", async () => {
  await as(1, `insert into public.backups (data) values ('abc') on conflict (user_id) do update set data = excluded.data`);
  await as(1, `insert into public.backups (data) values ('def') on conflict (user_id) do update set data = excluded.data`);
  await as(2, `insert into public.backups (user_id, data) values ($1, 'evil') on conflict (user_id) do update set data = excluded.data`, [U(1)]);
  assert.deepEqual((await as(1, `select data from public.backups`)).map(r => r.data), ["def"]);
  assert.deepEqual((await as(2, `select data from public.backups`)).map(r => r.data), ["evil"]); // written as player 2's own
  await as(2, `delete from public.backups`);
  assert.equal((await as(1, `select count(*)::int c from public.backups`))[0].c, 1);
});
await t("sellers: only reports marked selling, with the Discord id from the poster's login and no names; deleting them takes the seller off", async () => {
  await db.query(`update auth.users set raw_user_meta_data = $2 where id = $1`, [U(2), { full_name: "seller2", name: "seller2", provider_id: "11112222", custom_claims: { global_name: "Seller Two" } }]);
  await as(4, `insert into public.reports (server, item_id, price) values ('skadi', 7001, 1000)`);               // just saw it
  assert.equal((await as(0, `select * from public.sellers('skadi', 7001)`)).length, 0);
  await as(2, `insert into public.reports (server, item_id, price, selling) values ('skadi', 7001, 900, true)`);
  const s = await as(0, `select * from public.sellers('skadi', 7001)`);
  assert.deepEqual(s.map(x => [x.discord_id, Number(x.price)]), [["11112222", 900]]);
  assert.ok(!("discord_name" in s[0]) && !("username" in s[0]));
  assert.equal((await as(0, `select * from public.sellers('odin', 7001)`)).length, 0);
  await as(3, `insert into public.reports (server, item_id, price, selling) values ('skadi', 7001, 950, true)`);
  const sp = await as(0, `select sellers, players from public.shared_prices('skadi') where item_id = 7001`);
  assert.equal(sp[0].sellers, 2);
  await as(2, `delete from public.reports where item_id = 7001 and selling`);
  assert.deepEqual((await as(0, `select * from public.sellers('skadi', 7001)`)).map(x => Number(x.price)), [950]);
});
await t("problem reports: players send, stamped as themselves; only admins read them, with the Discord name, and only change done", async () => {
  // the page sends with return=minimal: a player can't read reports back, not even their own
  const send = (n, body, details = "{}") => as(n, `insert into public.problems (user_id, body, details, done) values ($1, $2, $3::jsonb, true)`, [U(3), body, details]);
  await fails(0, `insert into public.problems (body) values ('hi')`, [], /permission denied|row-level security|Log in/);
  await send(2, "  The Market tab is blank  ", '{"page":"Market","window":"390x800"}');
  await fails(2, `insert into public.problems (body) values ('hi') returning id`, [], /row-level security/);
  const r = (await db.query(`select user_id, body, done from public.problems`)).rows;
  assert.deepEqual([r[0].user_id, r[0].body, r[0].done], [U(2), "The Market tab is blank", false]);   // its own account, trimmed, not done
  await fails(2, `insert into public.problems (body) values ('   ')`, [], /check constraint/);
  await fails(2, `insert into public.problems (body) values ($1)`, ["x".repeat(2001)], /check constraint/);
  await fails(2, `insert into public.problems (body, details) values ('hi', '[1]')`, [], /check constraint/);
  await fails(2, `insert into public.problems (body, details) values ('hi', $1::jsonb)`, [JSON.stringify({ a: "x".repeat(2000) })], /check constraint/);
  await fails(5, `insert into public.problems (body) values ('hi')`, [], /can't send/);                 // banned (above)
  for (let i = 0; i < 5; i++) await send(3, "report " + i);       // 5 a day
  await fails(3, `insert into public.problems (body) values ('one too many')`, [], /reports today/);
  assert.equal((await as(2, `select * from public.problems`)).length, 0);                              // not even their own
  assert.equal((await as(0, `select * from public.problem_reports()`).catch(() => [])).length, 0);
  assert.equal((await as(2, `select * from public.problem_reports()`)).length, 0);
  await as(2, `update public.problems set done = true`).catch(() => {});
  await as(2, `delete from public.problems`);
  const list = await as(1, `select * from public.problem_reports()`);                                  // player 1 is an admin (above)
  assert.equal(list.length, 6);
  const mine = list.find(x => x.body === "The Market tab is blank");
  assert.deepEqual([mine.discord_name, mine.discord_id, mine.done, mine.details.page], ["Seller Two", "11112222", false, "Market"]);
  await as(1, `update public.problems set done = true where id = $1`, [mine.id]);
  assert.equal((await as(1, `select done from public.problems where id = $1`, [mine.id]))[0].done, true);
  await fails(1, `update public.problems set body = 'changed' where id = $1`, [mine.id], /permission denied/);
  await as(1, `delete from public.problems where id = $1`, [mine.id]);
  assert.equal((await as(1, `select * from public.problem_reports()`)).length, 5);
});
await t("MVP kills: logged in only, stamped as the player; repeats skipped, limits and times checked; names only for the logged in", async () => {
  const kill = (n, mvp, ago, extra = {}) => as(n, `insert into public.mvp_kills (user_id, server, mvp, killed_at, x, y) values ($1, $2, $3, now() - make_interval(mins => $4), $5, $6) returning id, user_id`,
    [U(3), extra.srv || "skadi", mvp, ago, extra.x ?? null, extra.y ?? null]);
  // the public board starts off: nobody logs on it, and its board and history come back empty (its kills stay)
  assert.equal((await as(0, `select public.mvp_public() as on`))[0].on, false);
  await fails(3, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_prt_d04', now())`, [], /public MVP board is off/);
  const sw = on => db.query(`update public.settings set value = $1 where key = 'mvp_public'`, [on ? 1 : 0]);
  await sw(true); await db.query(`insert into public.mvp_kills (user_id, server, mvp, killed_at) values ($1, 'skadi', 'b_an_d02_z', now())`, [U(3)]); await sw(false);
  assert.equal((await as(3, `select * from public.mvp_board('skadi')`)).length, 0);
  assert.equal((await as(3, `select * from public.mvp_history('skadi', 'b_an_d02_z')`)).length, 0);
  await sw(true);
  assert.equal((await as(0, `select public.mvp_public() as on`))[0].on, true);
  assert.equal((await as(3, `select * from public.mvp_history('skadi', 'b_an_d02_z')`)).length, 1);
  await db.query(`delete from public.mvp_kills where mvp = 'b_an_d02_z'`);
  await fails(0, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_prt_d04', now())`, [], /permission denied|row-level security|Log in/);
  const k = await kill(4, "b_prt_d04", 30, { x: 100, y: 90 });
  assert.equal(k[0].user_id, U(4));                                                                    // its own account, whatever the page sent
  assert.equal((await kill(2, "b_prt_d04", 25)).length, 0);                                           // the same kill, from a guildmate: skipped
  assert.equal((await kill(2, "b_prt_d04_z", 25)).length, 1);                                         // the PvP room's own timer
  assert.equal((await kill(2, "b_prt_d04", 30, { srv: "odin" })).length, 1);                          // another server
  await fails(2, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_an_d02', now() + interval '10 minutes')`, [], /still to come/);
  await fails(2, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_an_d02', now() - interval '3 days')`, [], /hours old/);
  await fails(2, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'prontera', now())`, [], /check constraint/);
  await fails(2, `insert into public.mvp_kills (server, mvp, killed_at, x) values ('skadi', 'b_an_d02', now(), 5)`, [], /check constraint/);
  await fails(5, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_an_d02', now())`, [], /can't log/);  // banned
  // the board: each timer's latest, for anyone; no names on the public board, even logged in, but mine for your own
  await kill(3, "b_prt_d04", 200);
  const pub = await as(0, `select * from public.mvp_board('skadi') order by mvp`);
  assert.deepEqual(pub.map(r => [r.mvp, r.kills, r.by_name, r.mine]), [["b_prt_d04", 2, null, false], ["b_prt_d04_z", 1, null, false]]);
  assert.deepEqual([pub[0].x, pub[0].y], [100, 90]);
  const four = await as(4, `select * from public.mvp_board('skadi') order by mvp`);
  assert.deepEqual([four[0].by_name, four[0].mine, four[1].mine], [null, true, false]);
  assert.equal((await as(0, `select * from public.mvp_history('skadi', 'b_prt_d04')`)).length, 2);
  // a player fixes their own kill's time and spot, not its timer or anyone else's; a fix onto another kill's time is refused
  await as(4, `update public.mvp_kills set killed_at = now() - interval '35 minutes', x = 101, y = 91 where id = $1`, [k[0].id]);
  assert.equal((await as(0, `select x from public.mvp_board('skadi') where mvp = 'b_prt_d04'`))[0].x, 101);
  await fails(4, `update public.mvp_kills set mvp = 'b_an_d02' where id = $1`, [k[0].id], /permission denied/);
  await as(2, `update public.mvp_kills set x = 1, y = 1 where id = $1`, [k[0].id]);                    // not theirs: nothing changes
  assert.equal((await as(0, `select x from public.mvp_board('skadi') where mvp = 'b_prt_d04'`))[0].x, 101);
  await fails(4, `update public.mvp_kills set killed_at = now() - interval '198 minutes' where id = $1`, [k[0].id], /logged already/);
  // deletes: your own, or an admin's (player 1); someone else's stays
  await as(2, `delete from public.mvp_kills where id = $1`, [k[0].id]);
  assert.equal((await as(0, `select * from public.mvp_history('skadi', 'b_prt_d04')`)).length, 2);
  await as(1, `delete from public.mvp_kills where id = $1`, [k[0].id]);
  assert.equal((await as(0, `select * from public.mvp_history('skadi', 'b_prt_d04')`)).length, 1);
  await as(1, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_an_d02', now() - interval '5 minutes')`);
  assert.deepEqual((await as(0, `select kills from public.mvp_board('skadi') where mvp = 'b_an_d02'`)).map(r => r.kills), [1]);
  // the daily limit, then a ban takes a player's kills off the board
  await db.query(`update public.settings set value = 3 where key = 'mvp_per_day'`);                  // player 2 logged 3 today
  await as(2, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_pay_d04', now() - interval '2 hours')`);
  await fails(2, `insert into public.mvp_kills (server, mvp, killed_at) values ('skadi', 'b_moc_f17', now())`, [], /MVP kills today/);
  await db.query(`update public.settings set value = 120 where key = 'mvp_per_day'`);
  await db.query(`insert into public.banned (user_id, reason) values ($1, 'fake kills')`, [U(2)]);
  assert.deepEqual((await as(0, `select mvp from public.mvp_board('skadi') order by mvp`)).map(r => r.mvp), ["b_an_d02", "b_prt_d04"]);  // player 2's are gone
  await db.query(`delete from public.banned where user_id = $1`, [U(2)]);
  await fails(0, `select * from public.mvp_kills`, [], /permission denied/);                            // the public key reads only the board
  assert.deepEqual([...new Set((await as(3, `select user_id from public.mvp_kills`)).map(r => r.user_id))], [U(3)]);  // a player, only their own rows
});
await t("MVP guild boards: made by a player logged in, seen only with the code, kills apart from the public board", async () => {
  const code = "abcdefghijkl0123";
  await fails(0, `insert into public.mvp_guilds (code, name) values ($1, 'G')`, [code], /permission denied|row-level security|Log in/);
  await fails(3, `insert into public.mvp_guilds (code, name) values ('short', 'G')`, [], /check constraint/);
  await as(3, `insert into public.mvp_guilds (code, name, owner) values ($1, '  Night Watch  ', $2)`, [code, U(4)]);
  assert.deepEqual(await as(0, `select * from public.mvp_guild($1)`, [code]), [{ name: "Night Watch", mine: false }]);   // trimmed
  assert.deepEqual((await as(3, `select * from public.mvp_guild($1)`, [code]))[0].mine, true);                           // made by player 3, whatever was sent
  assert.equal((await as(0, `select * from public.mvp_guild('nosuchboard00')`)).length, 0);
  await fails(0, `select * from public.mvp_guilds`, [], /permission denied/);
  // a kill on the guild board doesn't show on the public one, and one on the public board doesn't stop it (nor the other way round)
  const g = (n, mvp, ago, guild) => as(n, `insert into public.mvp_kills (server, mvp, killed_at, guild) values ('loki', $1, now() - make_interval(mins => $2), $3) returning id`, [mvp, ago, guild]);
  assert.equal((await g(3, "b_gef_d02", 20, code)).length, 1);
  assert.equal((await g(4, "b_gef_d02", 19, code)).length, 0);                           // a guildmate's repeat: skipped
  assert.equal((await g(4, "b_gef_d02", 19, null)).length, 1);                           // the public board's own
  assert.equal((await as(0, `select * from public.mvp_board('loki', $1)`, [code])).length, 1);
  assert.equal((await as(4, `select * from public.mvp_guilds`)).length, 0);                               // only the boards they made
  assert.equal((await as(3, `select * from public.mvp_guilds`)).length, 1);
  assert.equal((await as(0, `select * from public.mvp_board('loki')`)).length, 1);
  assert.equal((await as(0, `select * from public.mvp_history('loki', 'b_gef_d02', $1)`, [code])).length, 1);
  assert.equal((await as(0, `select * from public.mvp_board('loki', 'nosuchboard00')`)).length, 0);
  await fails(3, `insert into public.mvp_kills (server, mvp, killed_at, guild) values ('loki', 'b_an_d02', now(), 'nosuchboard00')`, [], /foreign key/);
  // with the code and a nickname, no login needed on a guild board; never on the public board, never without a name, never up
  const anon = (sql, params) => as(0, sql, params);
  await anon(`insert into public.mvp_kills (server, mvp, killed_at, guild, nick) values ('loki', 'b_pay_d04', now() - interval '3 minutes', $1, '  Momo  ')`, [code]);
  const nb = await as(0, `select by_name, mine from public.mvp_board('loki', $1) where mvp = 'b_pay_d04'`, [code]);
  assert.deepEqual(nb, [{ by_name: "Momo", mine: false }]);                                             // the nickname, trimmed, for anyone with the code
  await fails(0, `insert into public.mvp_kills (server, mvp, killed_at, guild) values ('loki', 'b_maz_d03', now(), $1)`, [code], /Set your name/);
  await fails(0, `insert into public.mvp_kills (server, mvp, killed_at, nick) values ('loki', 'b_maz_d03', now(), 'Momo')`, [], /Log in/);
  await fails(0, `update public.mvp_kills set nick = 'Momo' where guild = $1`, [code], /permission denied/);   // and can't fix a kill
  await fails(0, `insert into public.mvp_kills (user_id, server, mvp, killed_at, guild, nick) values ($2, 'loki', 'b_maz_d03', now(), $1, 'Momo')`, [code, U(4)], /permission denied/);  // can't pose as a player
  await fails(0, `delete from public.mvp_kills where guild = $1`, [code], /permission denied/);
  // a player's nickname on a guild board shows instead of their Discord name; the public board shows no names, nickname or not
  await as(4, `insert into public.mvp_kills (server, mvp, killed_at, guild, nick) values ('loki', 'b_maz_d03', now() - interval '1 minute', $1, 'Kaze')`, [code]);
  assert.equal((await as(0, `select by_name from public.mvp_board('loki', $1) where mvp = 'b_maz_d03'`, [code]))[0].by_name, "Kaze");
  await as(4, `insert into public.mvp_kills (server, mvp, killed_at, nick) values ('loki', 'b_maz_d03', now() - interval '1 minute', 'Kaze')`);
  assert.equal((await as(3, `select by_name from public.mvp_board('loki') where mvp = 'b_maz_d03'`))[0].by_name, null);
  assert.deepEqual(await as(4, `select by_name, mine from public.mvp_board('loki') where mvp = 'b_maz_d03'`), [{ by_name: null, mine: true }]);   // still yours
  assert.equal((await db.query(`select nick from public.mvp_kills where guild is null and mvp = 'b_maz_d03' and server = 'loki'`)).rows[0].nick, null);  // not kept
  // on a guild board without a nickname: the Discord name, to players logged in only
  await as(4, `insert into public.mvp_kills (server, mvp, killed_at, guild) values ('loki', 'b_gef_f03_z', now(), $1)`, [code]);
  assert.equal((await as(0, `select by_name from public.mvp_board('loki', $1) where mvp = 'b_gef_f03_z'`, [code]))[0].by_name, null);
  assert.equal((await as(3, `select by_name from public.mvp_board('loki', $1) where mvp = 'b_gef_f03_z'`, [code]))[0].by_name, "p4");
  // the board's maker deletes a kill logged with only a nickname; a guildmate can't
  await as(4, `delete from public.mvp_kills where guild = $1 and nick = 'Momo'`, [code]);
  assert.equal((await as(0, `select * from public.mvp_board('loki', $1) where mvp = 'b_pay_d04'`, [code])).length, 1);
  await as(3, `delete from public.mvp_kills where guild = $1 and nick = 'Momo'`, [code]);
  assert.equal((await as(0, `select * from public.mvp_board('loki', $1) where mvp = 'b_pay_d04'`, [code])).length, 0);
  // a day's limit on kills logged without a login, per board
  await db.query(`update public.settings set value = 1 where key = 'mvp_guild_nick_per_day'`);
  await anon(`insert into public.mvp_kills (server, mvp, killed_at, guild, nick) values ('loki', 'b_pry_d04', now(), $1, 'Momo')`, [code]);
  await fails(0, `insert into public.mvp_kills (server, mvp, killed_at, guild, nick) values ('loki', 'b_pry_d06', now(), $1, 'Momo')`, [code], /without a login today/);
  await db.query(`update public.settings set value = 300 where key = 'mvp_guild_nick_per_day'`);
  // the owner renames it (only the name) and deletes it, which deletes its kills; nobody else can
  await as(4, `update public.mvp_guilds set name = 'Taken' where code = $1`, [code]);
  assert.equal((await as(0, `select name from public.mvp_guild($1)`, [code]))[0].name, "Night Watch");
  await as(3, `update public.mvp_guilds set name = 'Day Watch' where code = $1`, [code]);
  assert.equal((await as(0, `select name from public.mvp_guild($1)`, [code]))[0].name, "Day Watch");
  await as(4, `delete from public.mvp_guilds where code = $1`, [code]);
  assert.equal((await as(0, `select * from public.mvp_guild($1)`, [code])).length, 1);
  await as(3, `delete from public.mvp_guilds where code = $1`, [code]);
  assert.equal((await as(0, `select * from public.mvp_guild($1)`, [code])).length, 0);
  assert.equal((await db.query(`select count(*)::int c from public.mvp_kills where guild = $1`, [code])).rows[0].c, 0);
  // a day's limit on new boards
  await db.query(`update public.settings set value = 1 where key = 'mvp_guilds_per_day'`);
  await as(3, `insert into public.mvp_guilds (code, name) values ('yyyyyyyyyyyy1', 'Second')`);
  await fails(3, `insert into public.mvp_guilds (code, name) values ('zzzzzzzzzzzz9', 'Third')`, [], /guild boards today/);
  await db.query(`update public.settings set value = 5 where key = 'mvp_guilds_per_day'`);
});
console.log(n, "tests passed");
