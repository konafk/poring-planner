# Shared prices and cloud backup

[← Back to README](../README.md)

Players log in with Discord to share the market prices they typed, to keep a backup of every account online, to send a problem report, and to log MVP kills on the MVP tracker's online timers. All four run on a free [Supabase](https://supabase.com) project that the site owner sets up once. Until `js/shared.js` has the project's address and key, the page hides them and works as before.

## How it keeps junk out

- **Anyone can read, only logged-in players can post.** Every report is stamped by the database with the poster's Discord account and the time, whatever the page sends.
- **Each copy has its own price.** Refine, cards (in any order), the slot 4 enchant, a Taming Ring's egg and affixes all count, so a +7 Katar with two Hydra Cards never mixes with an empty one.
- **One player counts once.** A player can post the same item many times (several shops, refines, options), but their reports for one copy become their own median first. The shared price is the median of those, one per player.
- **Outliers are left out.** Once 3 or more players reported a copy, a player whose price is over 3× or under ⅓ of its median doesn't count, so a fake 999m Jellopy changes nothing. With 1 or 2 players there's no telling who's off, so both count; the list shows the player count and the lowest price beside the median.
- **Every item shows, even with one player.** The Market lists everyone's items, so one player's post shows too, with how many players and reports it comes from and how old the newest one is.
- **Reports count for 30 days.** When 3 or more players reported a copy in the last 7 days, only those days count, so the price follows the market.
- **Limits:** 10 reports per player, per item, per server a day, and 200 a day in all. A repeat of the same copy at the same price within an hour counts once. Past a limit the extra reports are skipped.
- **Bans:** a banned account can't post, and its reports leave every median at once.
- Players see and delete only their own reports, and nobody can edit one.

All of these are rules in the database (`supabase/schema.sql`), so changing the page or calling the API directly doesn't get around them. The numbers are in the `settings` table, so you can change them without touching the site.

**Buyers can DM sellers (optional, per item):** a player who ticks **DM** on a price (or on a refined / optioned copy) and posts it shows up under that item on the Market as a seller: the copy, price and when, with a **DM** link to their Discord profile. No names show, and the database hands out only the Discord id the link needs. Unticking it takes that listing back at once. The id comes from the Discord login itself, never from the page. These reports still count in the shared price like any other.

**Cloud backup:** one per Discord account, only that player's to read, write or delete. It's the Copy backup text (every account), compressed, up to 2 MB. Load from cloud puts it in the backup box, and Restore from text (twice) uses it, as with a pasted backup. While a player is logged in it syncs on its own: a browser with no character takes the cloud copy, changes go up every 30 seconds, and when both the browser and the cloud changed the player chooses which to keep.

**MVP tracker online:** one board per game server (`mvp_kills`). Anyone can read the board (`mvp_board`, and `mvp_history` for one timer's kills), only logged-in players log, and each row is stamped with the player's account and the time. A kill within `mvp_same_minutes` (10) of one logged for the same timer is skipped, a time to come or older than `mvp_max_age_hours` (48) is refused, `mvp_per_day` (120) kills a player a day, and a banned account can't log and its kills leave the board. Who logged a kill goes only to players logged in, never to the public key. Players fix (time and spot only) or delete their own kills; admins delete any. **Guild boards** (`mvp_guilds`): a logged-in player makes one (`mvp_guilds_per_day`, 5) with a random code; `mvp_guild(code)` gives its name to whoever has the code, and nobody can list the boards (a player sees only the ones they made). A kill's `guild` puts it on that board, apart from the public one. On a guild board a kill can carry a `nick` and needs no login (only those with the code reach the board): such a kill has no account, up to `mvp_guild_nick_per_day` (300) of them per board a day, and the board's maker (or an admin) deletes any kill on it. The nickname shows as who logged it, to anyone with the code. The public board shows no names at all (`by_name` is null there, and a nickname sent with a public kill isn't kept); `mine` still marks the caller's own kills. The maker renames the board and deletes it (with its kills). Until `schema.sql` is run again with these tables, the tracker's Online mode says the online timers aren't set up yet.

**Problem reports:** **Report a problem** at the bottom of the sidebar sends a player's text, and the page's technical details if they leave them ticked (the tab, section, build, browser, window size, job and Character tab mode; never anything they saved), to the `problems` table. Only logged-in players can send, each report is stamped by the database with their Discord account and the time, a banned account can't send, and a player can send 5 a day (`problems_per_day` in `settings`). Players can't read reports back, not even their own. Admins read them on the site in **Settings → Problem reports**, which shows only for an account in `admins` (the database answers `is_admin()` for the logged-in account and hands the list, `problem_reports()`, only to admins). Admins can mark a report done or delete it, but nobody can change its text, details, sender or time. The page code is in the public repo, and that's fine: the rules are in the database, so reading the code or calling the API directly gives nobody else the reports. Until `schema.sql` has been run with the `problems` table, the form says reports aren't switched on yet.

**The keys:** the page uses the project's **public** key (anon / publishable). Anyone can read it in the page, and that's how Supabase is meant to work: the rules above decide what it can do. The **service_role** (secret) key skips every rule: never put it in the page, the repo or a chat.

The login is kept in its own browser storage, apart from the accounts, so backups and share links never carry it.

## Setting it up

1. **Make a Supabase project** at [supabase.com](https://supabase.com) (the free plan is enough). In **Settings → Billing**, keep the **spend cap** on, so abuse can never cost money.
2. **Make the tables:** open **SQL Editor**, paste all of [`supabase/schema.sql`](../supabase/schema.sql) and run it. Running it again later (after an update) is safe.
3. **Make a Discord app** at the [Discord Developer Portal](https://discord.com/developers/applications): **New Application**, then **OAuth2**. Copy its **Client ID** and **Client Secret**. Under **Redirects**, add the callback URL that Supabase shows in the next step (`https://<project>.supabase.co/auth/v1/callback`).
4. **Turn on Discord in Supabase:** **Authentication → Sign In / Providers → Discord**: switch it on, paste the Client ID and Client Secret, save.
5. **Allow only this site:** **Authentication → URL Configuration**: set **Site URL** to the site (`https://konafk.github.io/poring-planner/`) and add it under **Redirect URLs** too (add `http://localhost:8765/` as well to try it locally).
6. **Point the page at the project:** in **Settings → API**, copy the **Project URL** and the **anon / publishable** key into `SHARED` at the top of `js/shared.js`:

   ```js
   const SHARED={url:"https://<project>.supabase.co",key:"<anon or publishable key>"};
   ```

7. **Make yourself an admin:** log in on the site once with Discord, then in **Authentication → Users** copy your user id, and in **Table Editor → admins** insert a row with it.

## Moderating

- **Who looks like a troll:** in the SQL Editor, `select * from public.flagged_accounts;` lists accounts with reports left out as outliers, with their Discord name.
- **Ban:** insert their user id into **Table Editor → banned** (with a reason if you like), or in the SQL Editor: `insert into public.banned (user_id, reason) values ('<user id>', 'fake prices');`. Delete the row to unban.
- **Change a limit:** edit the value in **Table Editor → settings** (each row says what it does).
- **Problem reports:** read them on the site in **Settings → Problem reports** (logged in as an admin), or in **Table Editor → problems**. Clear old done ones with `delete from public.problems where done and created_at < now() - interval '90 days';`
- **Public MVP board on or off:** `update public.settings set value = 1 where key = 'mvp_public';` turns the public board on, `0` off (it starts off). Off, nobody logs on it, `mvp_board` and `mvp_history` give nothing for it, and the page leaves it out: only guild boards and Offline. Its kills stay, and come back when it's on again. The page asks (`mvp_public`) when it loads and every 10 minutes.
- **Fake MVP kills:** `select k.*, u.raw_user_meta_data->>'full_name' from public.mvp_kills k left join auth.users u on u.id = k.user_id order by k.created_at desc limit 100;` shows the latest with who logged them; ban the account as above and its kills leave the board.
- **Clear old reports** (they stop counting after 30 days, but stay in the table): `delete from public.reports where created_at < now() - interval '90 days';`

## Testing the rules

`tests/supabase/schema.mjs` runs `supabase/schema.sql` in [PGlite](https://pglite.dev) (Postgres in Node) with a stand-in for Supabase's login, and checks each rule as anyone, a player, a banned player and an admin:

```sh
npm i --no-save @electric-sql/pglite && node tests/supabase/schema.mjs
```
