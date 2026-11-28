# LivePlay 2.6.0 API changes, for Companion module 1.2.0

What changed in LivePlay's external control surface between **2.5.3** and **2.6.0**, and what module 1.2.0 needs to do about each change.

|                   |                                                                                                                                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LivePlay baseline | `main` @ `6398339`, version 2.5.3                                                                                                                                                                                                                                                         |
| LivePlay 2.6.0    | `2.6.0-dev` release candidate 2 @ **`985a0fa`** (PR #93 head), version 2.6.0                                                                                                                                                                                                              |
| RC2 fix round     | `aspinwalld/liveplay` `2.6.0-dev` @ `2d604cf` (5 commits over `985a0fa`, the RC2 audit's fixes; not yet in upstream). Where it changes what the module sees, this edition says so: B1, B5 and the token limits in §3.                                                                     |
| Previous edition  | This file's first version (commit `c6a652f`) described RC1 @ `e1cb0a6`. RC2 reversed several of its cart and selection findings; §8 lists what changed.                                                                                                                                   |
| Module            | `main` @ `100cc1b`, version **1.1.1** (this branch: `1.2.0`)                                                                                                                                                                                                                              |
| Method            | Route, WebSocket command and `doc_patch` lists diffed across all three refs. The cart, selection, Stop Current, GO and credential behaviour below was measured against a running RC2 server, and the baseline cases against a running 2.5.3 server (probe scripts in the LivePlay audit). |

LivePlay file:line references are to RC2 (`985a0fa`). Module references are to `100cc1b` (the `src/` on this branch is unchanged).

---

## 1. Summary

**Module 1.1.1 works on 2.6.0.** Nothing it calls was removed or renamed, and no response it parses lost a field. RC2 restored the 2.5.3 meaning of `cart/<n>/play`, so cart buttons and cart feedbacks agree again on every page order.

Five **behavioral** changes still reach the module:

| #   | Change                                                                                                                                                                                                                 | Module 1.1.1 symptom                                                                                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Carts live on **pages**. `cart/<n>/play` takes the raw slot (as in 2.5.3), but a slot that no page shows now answers **404**, and `summary.cart` leaves it out. A show without pages has one page of **16**.           | On RC2, cart buttons 17–64 do nothing on a show that never added pages. With the fix round, a 2.5 show's API-bound carts past 16 get a page that shows them. Carts on pages 2+ (raw slots 64+) can't be reached.      |
| B2  | A cart can be bound to a whole playlist tab (`itemUuid: "tab:<tabId>"`). The summary now gives it the tab's `name` and `color` and `playing: true` while the tab plays.                                                | The name and colour now show, but the pad **never lights and its gauge stays empty**: 1.1.1 takes "active" from its own per-cue map, not from `cart[].playing`.                                                       |
| B3  | Select ▲/▼ (`POST /api/selection {delta}`, WS `select_step`) **keeps to one playlist tab and stops at its edge**, unless the request says `scope: "show"`.                                                             | In a show with tabs, Select ▲/▼ stops at the end of the tab instead of moving on. With nothing selected and nothing playing it lands on the first cue of the **first** tab, whichever tab the operator is looking at. |
| B4  | A second Stop All inside the first one's fade window, **from any client**, is a **panic**. With "Stop All uses each cue's fade" the window can be as long as the longest cue fade. `POST /api/transport/panic` exists. | A Companion Stop All pressed while the operator's own Stop All is fading becomes a hard cut that also kills events. **Panic** (sends `stop_all {fade_ms:0}`) doesn't kill events.                                     |
| B5  | RC2: GO and `summary.next` follow the **cue fired last** when two or more cues are on air. With the fix round: the **cue fired first** (as in 2.5.3) unless the show setting `goContinuesFrom` is `"latest"`.          | RC2 only: with two cues on air, Companion GO fires a different cue from the operator's Space bar. With the fix round, GO, `summary.next` and the desktop follow the same setting.                                     |

Everything else is **additive**: 19 new HTTP route registrations, 2 new WebSocket commands, and 6 new `doc_patch` ops (5 broadcast, 1 direct reply). One `doc_patch` op was removed (`custom_action_http`); the module never handled it.

### Every external surface, diffed

| Surface                                                          |                    2.5.3 |     2.6.0 | Added                                                                                                                                          | Removed                                        | Changed behaviour                                                                                                                                                                         |
| ---------------------------------------------------------------- | -----------------------: | --------: | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP routes (`CROW_ROUTE` registrations in `control_server.cpp`) |                      115 |       134 | 19, in §3                                                                                                                                      | none                                           | `cart/<n>/play` (B1), `selection` (B3), `stop_all` (B4), `go` (B5), `upload`/`copy_to_media` (415 for unsupported formats), `preview` (`startSeconds`), `project/cart` (400 out of range) |
| WebSocket client commands                                        |                       20 |        22 | `set_view`, `stop_current`                                                                                                                     | none                                           | `select_step` takes `scope` and `tabId` (B3)                                                                                                                                              |
| WebSocket server frame types                                     |                        6 |         6 | none                                                                                                                                           | none                                           | none                                                                                                                                                                                      |
| `doc_patch` ops                                                  |                       28 |        33 | `tabs_changed`, `cart_keys_changed`, `client_views`, `client_view_id` (direct reply), `event_fired`, `event_connections_changed`               | `custom_action_http`                           | `cart_slot_set` / `cart_slot_cleared` can carry slots ≥ 64 and `tab:<id>` targets                                                                                                         |
| `GET /api/state/summary`                                         |                          |           | `cart[]`: `page`, `cart`, `address`, `pageId`, `pageName`, `type`, `tabId`                                                                     | none                                           | `cart[]` is sorted by page (tab order) then cart, omits slots no page shows, and names tab carts. `next` follows B5.                                                                      |
| `GET /api/project` (document)                                    |                          |           | `playlistTabs`, `cartPages`, `cartPinnedKeys`, `eventConnections`, `items[].tabId`, `items[].events`, `items[].volumeAutomation`, two settings | `customActions` (migrated to `events` on load) | `version` is `"2.6.0"`. `items` stays one flat list, so **index paths are unchanged**. Header values are masked (§3).                                                                     |
| OSC / TCP / UDP inbound                                          |       UDP discovery only | unchanged | none                                                                                                                                           | none                                           | The event system sends OSC/MIDI/HTTP **out** from cues. It isn't an inbound control surface.                                                                                              |
| Versioning                                                       | `summary.server.version` | unchanged |                                                                                                                                                |                                                | No capability flags; detect 2.6 by version (§5). RC1 also reports 2.6.0.                                                                                                                  |

---

## 2. Changes that affect the module today

### B1. Cart pages and cart addressing

**2.5.3.** One cart wall with slots 0–63; the UI shows 16. `POST /api/transport/cart/<slot>/play` fired `cartItems[].slot == <slot>`.

**2.6.0.** A show can have up to 100 pages of 4–64 carts (`server/include/liveplay/core/show_tabs.hpp:36-44`). Each page owns a block of 64 slot numbers from its `slotBase`; a cart's slot is `slotBase + position` (0–6399). Reordering pages never changes `slotBase`.

- `POST|GET /api/transport/cart/<slot>/play` takes the **raw slot**, the same number `summary.cart[].slot` reports (`control_server.cpp:3681-3694`, `project_state.cpp:8268-8274`).
- A slot that no page shows (position ≥ the page's `size`, or no page at that `slotBase`) answers `404 {"error":"cart slot is empty"}` and is left out of `summary.cart` (`show_tabs.hpp:273-281`). A show that has never had pages gets one implicit page `{id:"default", slotBase:0, size:16}` (`show_tabs.hpp:253-258`), so **slots 16–63 are hidden**. On RC2, `POST /api/project/cart` still accepts them (200), so a binding made over the API can't then be fired (LivePlay audit R2-10). With the fix round, a show from before 2.6 whose carts used later slots gets a first page big enough to show them, and `POST /api/project/cart` answers 400 "no cart page shows that slot".
- New: `POST /api/transport/cart/<slot>/stop` (POST only) → `{ok, slot, uuid, stopped}`.
- New: `POST|GET /api/transport/cart/<page>/<cart>/play` and `POST …/stop`. Both are 0-based, and **the page index is the position in tab order, so it changes when pages are reordered**. Don't store it in a button.
- New: `GET /api/cart/pages` → `{pages:[{page,id,name,size,color?,carts:[{cart,address,itemUuid,name}]}]}`. It has **no `slotBase`**.
- New: `GET|PUT /api/project/tabs` → `{playlistTabs, cartPages (with slotBase), limits}`. A PUT broadcasts `tabs_changed`, plus `cart_slot_cleared` for each cart of a removed page.

**Measured on RC2.** Page `p0` (slotBase 0, size 16) holds Alpha at 0 and a tab cart at 1. Page `p1` (slotBase 64, size 8) holds Charlie at 64 and Delta at 70. Slot 20 (position 20 on a 16-cart page) holds Delta too:

```text
POST cart/0/play  -> 200 Alpha        POST cart/64/play -> 200 Charlie     POST cart/70/play -> 200 Delta
POST cart/20/play -> 404 "cart slot is empty"   (bound, but no page shows it)
PUT /api/project/tabs  (p1 moved first)
POST cart/0/play  -> 200 Alpha        POST cart/64/play -> 200 Charlie      ← unchanged by the reorder
POST cart/0/0/play -> 200 Charlie     POST cart/1/0/play -> 200 Alpha       ← page index follows tab order
```

```json
"cart": [
  {"slot":64,"page":0,"cart":0,"address":"0,0","pageId":"p1","pageName":"Page base 64","type":"audio","itemUuid":"…","name":"Charlie","color":"#336699","playing":false},
  {"slot":70,"page":0,"cart":6,"address":"0,6","pageId":"p1","pageName":"Page base 64","type":"audio","itemUuid":"…","name":"Delta","color":"#336699","playing":false},
  {"slot":0, "page":1,"cart":0,"address":"1,0","pageId":"p0","pageName":"Page base 0","type":"audio","itemUuid":"…","name":"Alpha","color":"#336699","playing":false},
  {"slot":1, "page":1,"cart":1,"address":"1,1","pageId":"p0","pageName":"Page base 0","type":"tab","tabId":"tabB","itemUuid":"tab:tabB","name":"Act 2","color":"","playing":false}
]
```

**Companion impact**

| Where                                                        | Today                                                            | On 2.6                                                                                                                                                                                        |
| ------------------------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/actions.ts:267-283` `cart_play` → `cart/${slot-1}/play` | Raw slot 0–63                                                    | **Correct.** Fires position _n_ of the show's original page whatever the page order, and agrees with the feedbacks. Positions beyond that page's size get 404 (log it as info, not an error). |
| `src/state.ts:174-181` `cart` map keyed by `c.slot`          | Raw-slot map                                                     | Correct. The new fields are ignored; the sort order doesn't matter to a Map; omitted slots read as empty, which matches the 404.                                                              |
| `src/liveplay.ts:123` `StateSummary.cart`                    | `{slot,itemUuid,name?,color?,playing}`                           | Add the new fields.                                                                                                                                                                           |
| `src/variables.ts:7-8`, `src/presets.ts:207-221`             | 16 pads, raw 0–15                                                | Correct for the original page, which defaults to 16. Other pages can't be reached.                                                                                                            |
| `src/main.ts:709-715`, `:725-727`                            | `cart_slot_set/cleared` refresh the summary; unknown ops ignored | A removed page is covered (the server sends `cart_slot_cleared`). **A page made smaller sends only `tabs_changed`**, so carts that are now hidden stay on the surface until the next refresh. |

**Proposed for 1.2.0**

- **Keep `slot` meaning raw slot `n−1`.** Saved 1.1.x buttons keep working, with no upgrade script.
- **Optional `page` option** on `cart_play`, `cart_stop` and the cart feedbacks: a dropdown keyed by **page id**, default `''` ("Original page"). Resolve `raw = slotBase(pageId) + slot − 1` and call `cart/<raw>/play`, which survives reordering. Take `slotBase` from `cartPages` in the `GET /api/project` document the module already fetches (`src/main.ts:522-550`) or from `/api/project/tabs`; `/api/cart/pages` doesn't carry it. Look feedbacks up in the existing raw-slot map with the same `raw`.
- **New action `cart_stop`** (2.6 only): `POST /api/transport/cart/<raw>/stop`.
- **Handle `tabs_changed`:** refresh the summary and the page map, then re-publish the page dropdowns and presets.
- **Per-page presets:** one "Cart page: <name>" group per page, one pad per cart up to its `size`, re-published on `tabs_changed`.
- HELP: "Cart n is position n on the show's original cart page". Say that a position beyond that page's size does nothing.

### B2. Carts bound to a playlist tab

**2.6.0.** A cart's `itemUuid` can be `"tab:<tabId>"`. Firing it starts that tab's run; stopping it ends the whole run, including a following tab it continued into and a pending "wait before next" (`project_state.cpp:4266-4299`). The summary entry has `type:"tab"`, `tabId`, the tab's name and colour, and `playing` while any cue of the run plays. Measured on RC2:

```text
POST cart/1/play  -> 200 {"ok":true,"slot":1,"uuid":"tab:tabB"}
summary.cart[slot 1] -> {"type":"tab","tabId":"tabB","name":"Act 2","playing":true,…}     summary.playing -> ["Bravo"]
POST cart/1/stop  -> 200 {"ok":true,"slot":1,"stopped":true,"uuid":"tab:tabB"}            summary.playing -> []
```

**Companion impact.** Name and colour now arrive through the summary. `isCartSlotActive()` (`src/state.ts:396-400`), `cartGauge()` (`src/feedbacks.ts:72-75`), `cart_active` (`:135-144`) and the cart variables (`src/variables.ts:218-221`) decide "active" with `isAudible(itemUuid)`, and `tab:<id>` is never in the transport map, so the pad never lights.

**Proposed for 1.2.0.** For `type === "tab"`, use the summary's `playing`. To keep it live between summary refreshes, mark the cart active when an on-air item's root `tabId` (record it per top-level item in `collectProjectItems()`, `src/liveplay.ts:224-244`) is that tab. Show progress as a full bar while it plays, or the on-air cue's progress.

### B3. Selection steps keep to one tab

**2.5.3.** A step walked the whole flattened playlist and stopped at its ends.

**2.6.0** (`project_state.cpp:4518-4600`; REST `control_server.cpp:3515-3539`; WS `:2068-2083`):

- In a show with tabs, a step keeps to one tab and **stops at its edge** (it clamps, as 2.5.3 did at the ends of the show).
- Which tab, in order: a valid `tabId` in the request; else the selected cue's tab; else the tab of the furthest-down playing cue; else **the first tab**.
- `scope: "show"` gives the 2.5.3 walk across every tab.
- REST answers **400** to a `scope` other than `"tab"` or `"show"`, and 404 "playlist is empty" when the chosen tab is empty. WS treats anything but `"show"` as tab.
- A show without tabs behaves exactly as in 2.5.3. LivePlay's own arrow keys and MIDI use the same server rule.

Measured on RC2 (Act 1 = Alpha, Alpha2; Act 2 = Bravo):

```text
select Alpha2, {delta:+1}                -> Alpha2   (edge of Act 1)
select Alpha2, {delta:+1, scope:"show"}  -> Bravo
nothing selected, {delta:+1}             -> Alpha    (first tab)
nothing selected, {delta:+1, tabId:"tabB"} -> Bravo
{delta:+1, scope:42}                     -> 400 "scope must be \"tab\" or \"show\""
```

**Companion impact.** `select_step` (`src/actions.ts:393-413`) and the Select ▲/▼ presets. HELP.md:37 and :59 ("walks the flattened playlist") are wrong in tabbed shows.

**Proposed for 1.2.0.** Add a `scope` option: "Selection's tab" (the default; send nothing) or "Whole show" (`scope:"show"`). Optionally add a `tabId` dropdown from `playlistTabs`. Send either only to a 2.6 server. Don't walk tabs in the module; the server owns the rule. Log the 404 "playlist is empty" as info. No upgrade script.

### B4. Stop All double-tap is a panic; a real panic route exists

**2.6.0** (`project_state.cpp:4362-4410`):

- A Stop All that arrives inside the previous one's window, **from any client**, is a panic: it cuts at 0 ms, cancels pending advances, kills every scheduled event and event fade, and fires no end events.
- The window is the resolved fade plus 0.5 s. With `settings.stopAllUsesItemFade` and no `fade_ms`, it is the **longest per-cue stop fade on air** plus 0.5 s, which can be many seconds.
- The stopped cues fire their "On end" events only if `settings.stopAllFiresEvents` is true (the default is false).
- New: `POST /api/transport/panic` → `200 {"ok":true}` (`control_server.cpp:3440-3446`).

**Companion impact.** `panic` (`src/actions.ts:260-266`) sends `stop_all {fade_ms:0}`, which cuts audio but leaves events running; only a second press within 0.5 s is a real panic. `stop_all` (`src/actions.ts:239-259`, preset `src/presets.ts:77`) becomes a hard cut when pressed during any Stop All fade.

**Proposed for 1.2.0.** On ≥ 2.6.0, `panic` calls `POST /api/transport/panic` (same id, no upgrade script). Describe the double-tap rule in HELP.md and on the Stop All preset. Leave the blank-fade default, so `stopAllUsesItemFade` is honoured.

### B5. GO and Up Next with several cues on air

**2.6.0.** With no armed Up Next and two or more cues on air, `POST /api/transport/go` and `summary.next` continue from the cue **fired most recently** (`project_state.cpp:5011-5063`, `:4856-4866`). 2.5.3 continued from the earlier one, and so does the LivePlay desktop's own Up Next and Space bar (`client/app/composables/useAudioEngine.ts:396-426`).

Measured: cues n1…n6, each "end = next". Play n1, then n5:

```text
2.5.3:  summary.next = n2    POST /api/transport/go -> plays n2
RC2:    summary.next = n6    POST /api/transport/go -> plays n6      (the desktop's Up Next still shows n2)
```

With one cue on air, or with an armed Up Next, nothing changed.

**Fix round.** The rule is the show setting `goContinuesFrom`: `"earliest"` (absent; the cue fired first, as in 2.5.3) or `"latest"`. The server's GO and `summary.next` and the desktop's Up Next and Space all follow it, and re-pressing a playing cue doesn't change the firing order.

**Companion impact.** `go` (`src/actions.ts:114-121`) and the `next_*` variables follow the server. On RC2 they disagree with the desktop whenever two cues overlap; with the fix round they agree. Nothing to change in the module; HELP.md can say "With two cues playing, GO continues from the one the show's _GO with several cues playing_ setting names."

---

## 3. Additive changes

| Endpoint / message                                                                                        | 2.6.0                                                                                                                                                                                                                 | Module use                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/transport/stop_current`, WS `stop_current`                                                     | Optional `{fade_ms}`. Stops the cue fired last that isn't stopped (paused cues and a cue already in its stop fade count). REST returns `{ok,uuid}`, or **404 "nothing is playing"** (`control_server.cpp:3422-3436`). | New action `stop_current` (2.6 only). A second press during the first one's fade cuts that same cue rather than stopping the one before it. |
| `POST /api/transport/cart/<slot>/stop`                                                                    | B1                                                                                                                                                                                                                    | New `cart_stop`                                                                                                                             |
| `POST\|GET /api/transport/cart/<page>/<cart>/play`, `POST …/stop`                                         | B1; the page index moves with reordering                                                                                                                                                                              | Not for stored buttons                                                                                                                      |
| `POST /api/transport/panic`                                                                               | `{"ok":true}`                                                                                                                                                                                                         | B4                                                                                                                                          |
| `GET /api/cart/pages`                                                                                     | B1 (no `slotBase`)                                                                                                                                                                                                    | Optional                                                                                                                                    |
| `GET\|PUT /api/project/tabs`                                                                              | `{playlistTabs, cartPages, limits}`                                                                                                                                                                                   | Read only. **Don't PUT from Companion**: it replaces both lists for every client.                                                           |
| `GET\|PUT /api/project/cart-keys`                                                                         | `{cartSlotKeys, cartPinnedKeys}`; PUT broadcasts `cart_keys_changed`                                                                                                                                                  | Ignore                                                                                                                                      |
| `GET /api/media/missing`                                                                                  | `{missing:[{uuid,displayName,mediaFileName,mediaPath}]}`                                                                                                                                                              | Optional `missing_media_count` variable. Poll on connect and on `project_changed`/`item_*` only.                                            |
| `POST /api/media/locate`                                                                                  | Refused to API tokens (403)                                                                                                                                                                                           | Not for Companion                                                                                                                           |
| Token limits (fix round)                                                                                  | An API token gets 403 for `PUT /api/project/document` of another show, `POST /api/project/load` with a `document`, and adding or changing a cue's `events`                                                            | None: the module never sends documents or edits events. A token can still open a show file.                                                 |
| `/api/events/plugins`, `GET\|PUT /api/events/connections`, `/test`, `/options`, `/discover`, `/jobs/<id>` | Event system (#84). Tokens may read connections but get 403 on `PUT` and on draft tests and options.                                                                                                                  | Not needed. Possible later: "Fire event" through `/api/events/test` with a saved `connectionId`.                                            |
| `POST /api/preview`                                                                                       | Optional `startSeconds`                                                                                                                                                                                               | Optional `start` on `preview_start` (`src/actions.ts:338-347`)                                                                              |
| WS `set_view {playlistTab, cartPage}`                                                                     | Direct reply `client_view_id`; everyone then gets `client_views`                                                                                                                                                      | **Never send it**: the module would appear as an operator window others can follow.                                                         |
| `doc_patch` `tabs_changed`                                                                                | `{playlistTabs, cartPages}`                                                                                                                                                                                           | **Handle it** (B1)                                                                                                                          |
| `doc_patch` `event_fired`                                                                                 | `{itemUuid,eventId,trigger,plugin,action,ok,error?,auth?,connectionId?}`                                                                                                                                              | Optional `last_event_error` variable; optional "device needs sign-in" feedback from `auth`                                                  |
| `doc_patch` `cart_keys_changed`, `client_views`, `event_connections_changed`                              |                                                                                                                                                                                                                       | Ignore                                                                                                                                      |
| Connections `auth: "missing" \| "rejected"`                                                               | The connection's credentials must be entered again                                                                                                                                                                    | Optional feedback                                                                                                                           |
| Document: header values                                                                                   | Credential header values are masked (`••••••`) for every client; **every** header value is masked for an API token                                                                                                    | No change. Still never log or persist the document body.                                                                                    |

## 4. Removed

| Removed                          | 2.5.3                                                                 | 2.6.0                                                                                        | Module                    |
| -------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------- |
| `doc_patch` `custom_action_http` | The server asked a connected client to run a cue's custom HTTP action | `customActions` are migrated into `items[].events` on load, and the server sends HTTP itself | Never handled. No change. |

---

## 5. Version handling: one module for 2.5.3 and 2.6.0

- Keep `MIN_SERVER_VERSION = '2.5.0'` (`src/liveplay.ts:7-8`, check at `src/main.ts:333-340`).
- After the summary is applied, set `this.state.v26 = versionAtLeast(serverVersion, '2.6.0')`. The version is the only signal. **Don't feature-probe with a 404**: with login on, an unknown path answers 401 before routing.
- **RC1 (`e1cb0a6`) also reports 2.6.0** but has the old cart and selection meanings. Support 2.6.0 final (RC2 or later) only, and say so in HELP.md.
- Gate on `v26`: `cart_stop`, `stop_current`, `panic` → `/api/transport/panic`, the `scope`/`tabId` options, the page map and `tabs_changed` handling. On 2.5, keep a single implicit page of 16 and no tabs.
- On reconnect the version can change; re-publish actions, feedbacks and presets when `v26` flips (as the module already does on bus-set changes, `src/main.ts:571-581`).

## 6. Upgrade scripts

**None needed.** No action or feedback id changes, and every new option has a default that keeps 1.1.x's meaning (`page: ''` = original page, raw numbering; no `scope` = the server's default). `src/upgrades.ts` stays empty.

## 7. Checklist

**`companion/HELP.md`**

- [ ] :7: "LivePlay server 2.5.0 or later; 2.6.0 (final) adds cart pages, playlist tabs, Stop Current and a real Panic".
- [ ] :31, :55, :103: cart n is position n on the show's original page; positions beyond that page's size (16 unless the show resized it) do nothing; the `page` option.
- [ ] Tab-bound carts light while their tab plays.
- [ ] :37, :59: Select ▲/▼ stays (:37 also: LivePlay doesn't switch the operator's tab to follow a `scope:"show"` step) on the selected cue's tab and stops at its edge; the `scope` option.
- [ ] :53-54: Stop All double-tap is a panic, from any client, and the window can be long; Panic on 2.6 also stops every event.
- [ ] GO with two cues playing follows the show's `goContinuesFrom` setting (B5).
- [ ] :29: index paths are unchanged by tabs; they count across all tabs in tab order, as LivePlay's row numbers do.

**Version bumps**

- [ ] `package.json` `"version": "1.2.0"` (now `1.1.1`).
- [ ] `companion/manifest.json` stays `"version": "0.0.0"`; the build fills it.

**Suggested order of work**

1. `liveplay.ts`/`state.ts`: the new `StateSummary.cart` fields, `ProjectDoc.playlistTabs/cartPages`, `tabId` per catalog item, the `v26` flag, `tabs_changed` handling. No user-visible change yet.
2. B2: tab-cart active state and gauges.
3. B4: `panic` → `/api/transport/panic` on 2.6.
4. New actions: `cart_stop`, `stop_current`.
5. B3: the `scope` (and optional `tabId`) option on `select_step`.
6. B1: the optional `page` option and per-page presets.
7. HELP.md, `package.json` 1.2.0. Test against a 2.5.3 server and a 2.6.0 RC2+ server with: reordered pages, a page of 8, a tab-bound cart, two tabs, two overlapping cues, and Stop All with item fades.

## 8. What changed since the first edition (RC1 → RC2)

| First edition (RC1)                                                                                                              | RC2                                                                         | This edition                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| B1: `cart/<n>/play` = position n on the first page in tab order; add `page` defaulting to `first`; upgrade script `page:'first'` | Raw slot again, as in 2.5.3; unshown slots 404                              | 1.1.1 is already right. `page` is optional, keyed by page id, resolved to a raw slot. **No upgrade script.** |
| B2: the module must name tab carts and track their playing state itself                                                          | The summary names them and reports `playing`                                | Use `type`/`playing` from the summary.                                                                       |
| B3: selection crosses tabs; add a module-side `scope:'tab'` walk                                                                 | The server keeps to one tab by default; `scope:"show"` for the old walk     | Expose the server's `scope`; never walk tabs in the module.                                                  |
| B4: `panic` → `/api/transport/panic`                                                                                             | Unchanged, but the double-tap window can be as long as the longest cue fade | Same, plus the longer window in HELP.                                                                        |
| Caution: API tokens could read per-event HTTP headers (LivePlay F-01)                                                            | Every header value is masked for tokens                                     | Fixed.                                                                                                       |
| —                                                                                                                                | New: `stop_current`, `cart/<slot>/stop`, `cart-keys`, B5                    | Added above.                                                                                                 |
