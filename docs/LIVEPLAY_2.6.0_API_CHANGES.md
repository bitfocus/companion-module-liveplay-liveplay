# LivePlay 2.6.0 API changes, for Companion module 1.2.0

What changed in LivePlay's external control surface between **2.5.3** and **2.6.0**, and what module 1.2.0 needs to do about each change.

|                   |                                                                                                                                                                                                                                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LivePlay baseline | `main` @ `6398339`, version 2.5.3                                                                                                                                                                                                                                                                   |
| LivePlay 2.6.0    | `2.6.0-dev` release candidate @ `e1cb0a6`, version 2.6.0                                                                                                                                                                                                                                            |
| Module            | `main` @ `100cc1b`, version **1.1.1** (this branch: `1.2.0`)                                                                                                                                                                                                                                        |
| Method            | Route, WebSocket command and `doc_patch` lists extracted from both refs' source and diffed. Every handler diff in `server/src/net/control_server.cpp` was read. The cart, tab and selection behaviour below was checked against a running 2.6.0 RC server (`probe-carts.js` in the LivePlay audit). |

LivePlay file:line references are to the RC (`e1cb0a6`). Module references are to `100cc1b`.

---

## 1. Summary

**Nothing the module calls today was removed or renamed, and no response the module parses changed shape.** Module 1.1.1 connects to a 2.6.0 server and every action still runs. Four **behavioral** changes do affect it. Each one shows up as soon as a show uses a 2.6 feature:

| #   | Change                                                                                                                                                                                                  | Class      | Module 1.1.1 symptom                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Cart pages: `POST /api/transport/cart/<n>/play` now means "position _n_ on the **first page in tab order**". `summary.cart[].slot` is a raw slot number (`page.slotBase + position`, 0–6399).           | Behavioral | After the operator reorders or deletes cart pages, **Cart 1 shows one cue and fires another**. Carts on pages other than the slot-0 page get no variables or feedbacks.                        |
| B2  | A cart can be bound to a whole playlist tab (`itemUuid: "tab:<tabId>"`).                                                                                                                                | Behavioral | The pad shows its slot number instead of the tab's name, and **never lights as playing**.                                                                                                      |
| B3  | Playlist tabs: `POST /api/selection {delta}` walks every tab, but LivePlay's own arrow keys and MIDI stay on the visible tab, and LivePlay never switches tab to follow a selection.                    | Behavioral | **Select ▲/▼ from Companion can move the selection onto a tab the operator can't see**.                                                                                                        |
| B4  | Stop All twice, or once within the double-tap window, is a **panic**, from any client. That window is the fade plus 0.5 s, or 0.5 s after an instant Stop All. A panic cuts and also kills every event. | Behavioral | A double press of **Stop all**, or Stop All pressed while the operator's own Stop All is still fading, becomes a hard cut. **Panic** (sends `stop_all` with `fade_ms: 0`) doesn't kill events. |

Everything else is **additive**: 15 new HTTP route registrations (17 method/path combinations), 1 new WebSocket command, and 4 new broadcast `doc_patch` ops plus 1 direct reply. One `doc_patch` op was removed (`custom_action_http`); the module never handled it.

### Every external surface, diffed

| Surface                                                          |                    2.5.3 |     2.6.0 | Added                                                                                                                                          | Removed                                        | Changed behaviour                                                                                                                                                                |
| ---------------------------------------------------------------- | -----------------------: | --------: | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP routes (`CROW_ROUTE` registrations in `control_server.cpp`) |                      115 |       130 | 15 registrations / 17 method+path, in §3                                                                                                       | none                                           | `cart/<n>/play`, `upload`, `copy_to_media`, `project` and `project/header` for tokens, `preview`, `stop_all`, `selection` in tabbed shows, `go` and auto-advance in tabbed shows |
| WebSocket client commands                                        |                       20 |        21 | `set_view`                                                                                                                                     | none                                           | none                                                                                                                                                                             |
| WebSocket server frame types                                     |                        6 |         6 | none                                                                                                                                           | none                                           | none (`playback_snapshot`, `meters`, `cue_state` builders are unchanged)                                                                                                         |
| `doc_patch` ops                                                  |                       28 |        32 | `tabs_changed`, `client_views`, `client_view_id` (direct reply), `event_fired`, `event_connections_changed`                                    | `custom_action_http`                           | `cart_slot_set` / `cart_slot_cleared` slots can now be ≥ 64, and `itemUuid` can be `tab:<id>`                                                                                    |
| `GET /api/state/summary`                                         |                          |           | none                                                                                                                                           | none                                           | Same builder and same fields. `cart[].slot` range and `tab:` targets as above.                                                                                                   |
| `GET /api/project` (document)                                    |                          |           | `playlistTabs`, `cartPages`, `cartPinnedKeys`, `eventConnections`, `items[].tabId`, `items[].events`, `items[].volumeAutomation`, two settings | `customActions` (migrated to `events` on load) | `items` stays one flat list, so **index paths are unchanged**                                                                                                                    |
| OSC / TCP / UDP inbound                                          |       UDP discovery only | unchanged | none                                                                                                                                           | none                                           | The new event system sends OSC/MIDI/HTTP **out** from cues. It isn't an inbound control surface.                                                                                 |
| Auth                                                             |                          |           |                                                                                                                                                |                                                | `/api/media/locate` refused to API tokens. Event-connection header values hidden from tokens. Draft HTTP "Test" refused to tokens (403).                                         |
| Versioning                                                       | `summary.server.version` | unchanged |                                                                                                                                                |                                                | No capability flags; detect 2.6 by version (§5)                                                                                                                                  |

---

## 2. Changes that affect the module today

### B1. Cart pages and cart addressing (behavioral)

**2.5.3.** One cart wall with slots 0–63; the UI shows 16. `POST /api/transport/cart/<slot>/play` fired `cartItems[].slot == <slot>`. `summary.cart[].slot` used the same numbers.

**2.6.0.** A show can have up to 100 cart pages of 4–64 carts each (`server/include/liveplay/core/show_tabs.hpp:36-44`). Each page reserves a block of 64 slot numbers starting at its `slotBase`. A cart's stored slot is `slotBase + position`, so slots run 0–6399. Reordering pages never changes `slotBase`, so stored bindings don't move. Routes:

- `POST|GET /api/transport/cart/<n>/play` is now "position _n_ on the first page **in tab order**" (`control_server.cpp:3556-3558`, `project_state.cpp:7631-7639`).
- New: `POST|GET /api/transport/cart/<page>/<cart>/play` and `POST /api/transport/cart/<page>/<cart>/stop`, with page and cart both zero-based and the page index in tab order (`control_server.cpp:3567-3591`).
- New: `GET /api/cart/pages` lists every page in tab order with its bound carts (`control_server.cpp:3593-3594`, `project_state.cpp:7661-7703`). It doesn't include `slotBase`.
- New: `GET|PUT /api/project/tabs` returns `{playlistTabs, cartPages (with slotBase), limits}`. A PUT broadcasts `tabs_changed` (`control_server.cpp:3598-3618`). The desktop client saves tab and page edits through this route (`client/app/composables/useLiveplayServer.ts:1103-1105`).
- `summary.cart[]` is **unchanged in shape** but carries raw slot numbers. It says nothing about pages.

**Measured on the RC.** Pages `p0` (slotBase 0, holds Alpha) and `p1` (slotBase 64, holds Charlie) were reordered so `p1` comes first:

```text
summary.cart = [{"slot":0,"name":"Alpha",…},{"slot":64,"name":"Charlie",…}]   ← unchanged by the reorder
POST /api/transport/cart/0/play -> 200 {"ok":true,"slot":0,"uuid":"<Charlie>"}  ← fires the slot-64 cart
```

**Example payloads (2.6.0)**

```http
GET /api/cart/pages
200 {"pages":[
  {"page":0,"id":"p1","name":"Page base 64","size":16,"carts":[{"cart":0,"address":"0,0","itemUuid":"<Charlie>","name":"Charlie"}]},
  {"page":1,"id":"p0","name":"Page base 0","size":16,"carts":[{"cart":0,"address":"1,0","itemUuid":"<Alpha>","name":"Alpha"},
                                                                 {"cart":1,"address":"1,1","itemUuid":"tab:tabB","name":"Act 2"}]}]}

GET /api/project/tabs
200 {"playlistTabs":[{"id":"tabA","name":"Act 1","atEnd":"wrap"},{"id":"tabB","name":"Act 2","atEnd":"wrap"}],
     "cartPages":[{"id":"p1","name":"Page base 64","size":16,"slotBase":64},{"id":"p0","name":"Page base 0","size":16,"slotBase":0}],
     "limits":{"maxPlaylistTabs":100,"maxCartPages":100,"minCartsPerPage":4,"maxCartsPerPage":64,"defaultCartsPerPage":16,"cartSlotsPerPage":64}}

POST /api/transport/cart/1/0/play
200 {"ok":true,"page":1,"cart":0,"uuid":"<Alpha>"}
404 {"error":"cart is empty or doesn't exist"}

WS doc_patch (after PUT /api/project/tabs)
{"type":"doc_patch","op":"tabs_changed","playlistTabs":[…],"cartPages":[…]}
```

A show that has never had pages reports one page, `{"id":"default","name":"","size":16,"slotBase":0}`, from `/api/cart/pages`. Its document has no `cartPages` key, and `/api/project/tabs` returns `cartPages: []`.

**Companion impact: existing code that changes**

| Where                                                      | Today                                                                                | Problem on 2.6                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `src/actions.ts:267-283` `cart_play` (URL built at `:281`) | `cart/${slot-1}/play`                                                                | Fires the first page in tab order, which is not necessarily the slot-0 page the feedbacks read      |
| `src/state.ts:80-81`, `:174-181`                           | `cart` map keyed by raw `summary.cart[].slot`                                        | Raw slots ≥ 64 belong to other pages                                                                |
| `src/variables.ts:7-8`, `:162-169`, `:207-222`             | `cart_<n>_*` read raw slot `n-1`                                                     | Shows the slot-0 page, even when `cart_play` fires a different page                                 |
| `src/feedbacks.ts:61-75`, `:135-144`, `:305-332`           | `cart_active`, `cart_progress/color_rgb/text_rgb/name` read raw slot `slot-1` (1–64) | Same mismatch; pages 2+ unreachable                                                                 |
| `src/presets.ts:207-221`, `:473-475`                       | 16 cart pads, "Cart slots 1-16"                                                      | One page only                                                                                       |
| `src/main.ts:709-715`, `:725-727`                          | `cart_slot_set/cleared` refresh the summary; unknown ops ignored                     | `tabs_changed` (page reordered, resized, renamed or deleted) is ignored, so the page map goes stale |

**Proposed for 1.2.0**

- **Page map.** Read `playlistTabs` and `cartPages` from the `GET /api/project` document the module already fetches (`src/main.ts:522-550`; add the keys to `ProjectDoc` in `src/liveplay.ts:218-222`). If `cartPages` is absent, use the single default page `{id:'default', slotBase:0, size:16}`. On `tabs_changed`, apply the payload directly (it carries both lists), then call `onBusSetChanged()`-style re-publishing for the page dropdowns and presets.
- **Option `page` on `cart_play` and on every cart feedback.** Make it a dropdown with `first` ("First page, as in LivePlay 2.5", the default) plus one entry per page, keyed by **page id** rather than index, because the index changes when pages are reordered. Allow custom values. Keep `slot` as the **position on that page**, 1-based, max 64.
- **Resolve at press time.** Turn page id → current index (from the page map) → `POST /api/transport/cart/<index>/<slot-1>/play` on 2.6. On 2.5, and for `first`, keep `POST /api/transport/cart/<slot-1>/play`.
- **Feedbacks and variables resolve the same way.** Raw slot = `page.slotBase + (slot-1)`, looked up in the existing raw-slot `cart` map. **`cart_<n>_*` follows the first page in tab order**, which fixes the mismatch without new variables.
- **New action `cart_stop` (2.6 only).** Options `{page, slot}`, calling `POST /api/transport/cart/<index>/<slot-1>/stop`. Hide it, or log "needs LivePlay 2.6", on 2.5.
- **New presets.** One "Cart page: <name>" preset group per page, with one pad per cart up to that page's `size`. Generate it like the bus presets and re-publish it on `tabs_changed`.
- **New variables, optional.** `cart_page_count`, and `cart_page_<k>_name` for k = 1…pages.

**Upgrade script needed.** Existing `cart_play` actions and `cart_*` feedbacks have no `page` option. Add an upgrade script that sets `page: 'first'` where it's missing, so saved buttons keep exactly their 1.1.x meaning. Don't change the action or feedback ids.

### B2. Carts bound to a playlist tab (behavioral)

**2.5.3.** A cart's `itemUuid` was always an item uuid.

**2.6.0.** It can be `"tab:<tabId>"`. Firing it plays the first cue of that tab (`project_state.cpp:4457-4465`), and stopping it stops whatever of that tab is on air (`project_state.cpp:3820-3832`). The summary resolves names and on-air state by item uuid only. A tab target therefore gets **no `name`, no `color`, and `playing:false` even while its tab plays**. Measured on the RC:

```text
POST /api/transport/cart/1/play -> 200 {"ok":true,"slot":1,"uuid":"tab:tabB"}
summary.cart  -> {"itemUuid":"tab:tabB","playing":false,"slot":1}     (no name, no color)
summary.playing -> ["Bravo"]                                          (the tab's first cue)
```

`GET /api/cart/pages` does name it: `{"cart":1,"address":"0,1","itemUuid":"tab:tabB","name":"Act 2"}`.

**Companion impact.** `src/state.ts:174-181` stores the bare `tab:` id. `itemName()` and `itemColor()` (`src/state.ts:280-306`) find nothing, so `cart_<n>_name` falls back to the slot number (`src/variables.ts:212`). `isCartSlotActive()` (`src/state.ts:396-400`) and the gauges are never true or filled.

**Proposed for 1.2.0.**

- When a cart's `itemUuid` starts with `tab:`, take the name and colour from the tab in `playlistTabs`.
- Treat the cart as playing when any on-air item's root tab is that tab. Record `tabId` per top-level item in `collectProjectItems()` (`src/liveplay.ts:224-244`). An item with no `tabId`, or one that names an unknown tab, is on the first tab.
- Progress isn't meaningful for a whole tab: show it as a full bar while it plays, or show the on-air cue's progress.
- **LivePlay-side follow-up** (listed in the LivePlay audit): the summary should name tab targets and report `playing` for them.

### B3. Selection stepping crosses tabs (behavioral)

**2.6.0.** `POST /api/selection {delta}` steps through `flat_item_uuids_locked()`, which is the whole show (`project_state.cpp:4032-4071`). The desktop's own Select ▲/▼, from the keyboard and from MIDI, steps only through the visible tab (commit `3e5506e`, `client/app/composables/useCartHotkeys.ts:219-224`). LivePlay deliberately never switches a window's tab when the selection moves (`client/app/components/PlaylistView.vue:299-310`). Measured on the RC: select the last cue of "Act 1", then `delta:+1`, and the selection is "Bravo" on "Act 2". The operator's window still shows Act 1, with nothing highlighted.

**Companion impact.** `select_step` (`src/actions.ts:393-413`) and the Select ▲/▼ presets (`src/presets.ts:122`, `:136`). HELP.md:37 says the highlight moves on screen, which isn't true across a tab boundary.

**Proposed for 1.2.0.** Add an option `scope` to `select_step`: `show` (the default, today's behaviour) or `tab` ("stay on the selected cue's tab"). Implement `tab` in the module: build the flattened order of the selection's root tab from the catalog, using `tabId` from B2, and `POST /api/selection {itemUuid}`. No upgrade script is needed if the default is `show`. A missing option is read as `show`, but write an upgrade script anyway if you want saved buttons to show the option explicitly. Make the Select ▲/▼ presets use `tab`.

### B4. Stop All double-tap is a panic; a real panic route exists (behavioral and additive)

**2.5.3.** Every `POST /api/transport/stop_all` was the same Stop All.

**2.6.0** (`project_state.cpp:3894-3968`):

- A Stop All that arrives while the previous one is still fading, or within 0.5 s of an instant one, **from any client**, is a **panic**. A panic cuts at 0 ms, cancels pending auto-advances, kills every scheduled event and event fade, and fires no end events (`:3911-3945`).
- The stopped cues fire their end events only if `settings.stopAllFiresEvents` is true (the default is false).
- With `settings.stopAllUsesItemFade`, and **no** `fade_ms`, each cue fades over its own Stop fade instead. An explicit `fade_ms` still forces one fade (`:3965`).
- New: `POST /api/transport/panic` returns `200 {"ok":true}` (`control_server.cpp:3318-3324`).

**Companion impact.**

- `panic` (`src/actions.ts:260-266`) sends `stop_all {fade_ms:0}`. On 2.6, one press cuts audio but leaves event fades and queued events running. A second press within 0.5 s becomes a real panic.
- `stop_all` (`src/actions.ts:239-259`, preset `src/presets.ts:77`): a double press, or a Companion Stop All during the operator's own Stop All fade, becomes a hard cut.

**Proposed for 1.2.0.**

- On a server ≥ 2.6.0, `panic` should `POST /api/transport/panic` (keep the id, no upgrade script). On 2.5, keep `stop_all {fade_ms:0}`.
- Document the double-tap rule in HELP.md (Actions → Stop all) and on the Stop All preset.
- Leave the blank-fade default as it is, so `stopAllUsesItemFade` is honoured.

---

## 3. Additive changes (no module change needed; candidates for new features)

| Endpoint / message                                                                                                                                                           | 2.6.0                                                                                                                 | Notes and module use                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/cart/pages`                                                                                                                                                        | `{pages:[{page,id,name,size,color?,carts:[{cart,address,itemUuid,name}]}]}`                                           | B1. Optional, because the document already has `cartPages`.                                                                                                                                       |
| `GET /api/project/tabs`, `PUT /api/project/tabs`                                                                                                                             | `{playlistTabs, cartPages, limits}`. PUT accepts either list; `[]` returns to the default; broadcasts `tabs_changed`. | Read for B1/B2/B3. **Don't PUT from Companion**, because it replaces the lists for every client.                                                                                                  |
| `POST\|GET /api/transport/cart/<page>/<cart>/play`, `POST …/stop`                                                                                                            | B1                                                                                                                    | New `cart_play` resolution; new `cart_stop`                                                                                                                                                       |
| `POST /api/transport/panic`                                                                                                                                                  | `{"ok":true}`                                                                                                         | B4                                                                                                                                                                                                |
| `GET /api/media/missing`                                                                                                                                                     | `{missing:[{uuid,displayName,mediaFileName,mediaPath}]}`                                                              | Optional `missing_media_count` variable and a "Show has missing media" feedback. Poll only on connect and on `project_changed`/`item_*`.                                                          |
| `POST /api/media/locate`                                                                                                                                                     | `{relinked:[…], missing:[…]}`                                                                                         | **Refused to API tokens** (403). Not for Companion.                                                                                                                                               |
| `GET /api/events/plugins`, `GET\|PUT /api/events/connections`, `POST /api/events/test`, `POST /api/events/options`, `POST /api/events/discover`, `GET /api/events/jobs/<id>` | Event system (#84). Slow calls answer `{"pending":true,"jobId":…}`; collect with `GET /api/events/jobs/<id>`.         | Not needed. Possible later: a "Fire event" action via `/api/events/test` with a saved `connectionId`. Tokens may test saved connections; a draft HTTP connection is 403.                          |
| `POST /api/preview`                                                                                                                                                          | Optional `startSeconds` (source-file seconds)                                                                         | Optional `start` option on `preview_start` (`src/actions.ts:338-347`)                                                                                                                             |
| WS command `set_view {playlistTab, cartPage}`                                                                                                                                | The direct reply is `{"type":"doc_patch","op":"client_view_id","id":<n>}`; every client then gets `client_views`      | **Don't send it from Companion**: it registers the module as a window other operators can follow.                                                                                                 |
| `doc_patch` `client_views`                                                                                                                                                   | `{"views":[{"id":1,"label":"alice","playlistTab":"tabA","cartPage":"p0"}]}`                                           | Optional: a "follow window" mode so `select_step scope:tab` and cart pads follow what a named operator is looking at                                                                              |
| `doc_patch` `tabs_changed`                                                                                                                                                   | `{"playlistTabs":[…],"cartPages":[…]}`                                                                                | **Handle it** (B1): `src/main.ts:630-729`                                                                                                                                                         |
| `doc_patch` `event_fired`                                                                                                                                                    | `{"itemUuid","eventId","trigger","plugin","action","ok",["error"]}`, sent for every event run, ok or not              | Optional `last_event_error` variable and an "Event failed (last N s)" feedback                                                                                                                    |
| `doc_patch` `event_connections_changed`                                                                                                                                      | `{"connections":[…]}`, with header values hidden for tokens                                                           | Ignore                                                                                                                                                                                            |
| Document: `items[].tabId`, `playlistTabs`                                                                                                                                    | Top-level items only; absent = first tab                                                                              | B2/B3                                                                                                                                                                                             |
| Document: `items[].events`, `items[].volumeAutomation`, `eventConnections`, `cartPinnedKeys`                                                                                 |                                                                                                                       | Ignore. **Caution:** in the RC, `GET /api/project` returns per-event HTTP header values to API tokens unredacted (LivePlay audit F-01). The module should never log or persist the document body. |
| Settings: `stopAllFiresEvents` (default false), `stopAllUsesItemFade` (default false)                                                                                        | Through the settings registry, with `settings_patched` broadcasts                                                     | B4. HELP.md only.                                                                                                                                                                                 |

**Example: summary (2.6.0, unchanged shape)**

```json
{"server":{"version":"2.6.0","meterBroadcastHz":30,"masterChannels":32,"previewMasterL":30,"previewMasterR":31,"maxUploadBytes":268435456},
 "project":{"name":"Show","itemCount":2,"hasOpenProject":true,"audioLoading":false},
 "playing":[{"itemUuid":"…","cueId":"…","name":"Bravo","index":[1],"transport":"playing","paused":false,"playheadSec":1.2,"elapsedSec":1.2,"durationSec":30,"remainingSec":28.8,"triggerSeq":3}],
 "next":null,"selection":null,"ui":{"showMode":false,"locale":"en"},"master":{"gainDb":0,"limiterEnabled":true},
 "cart":[{"slot":0,"itemUuid":"…","name":"Alpha","color":"#336699","playing":false},{"slot":64,"itemUuid":"…","name":"Charlie","color":"#336699","playing":false},{"slot":1,"itemUuid":"tab:tabB","playing":false}],
 "buses":[…],"preview":{"active":false,"itemUuid":""}}
```

## 4. Removed

| Removed                          | 2.5.3                                                                 | 2.6.0                                                                                                                                                                                        | Module                    |
| -------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `doc_patch` `custom_action_http` | The server asked a connected client to run a cue's custom HTTP action | `customActions` are migrated into `items[].events` on load, and the server sends HTTP itself. The broadcaster that used to emit the op is now `event_fired` (`control_server.cpp:1054-1059`) | Never handled. No change. |

---

## 5. Version handling: one module for 2.5.3 and 2.6.0

Supporting both is feasible, because 2.6 only adds routes and the shapes the module parses are the same.

- Keep `MIN_SERVER_VERSION = '2.5.0'` (`src/liveplay.ts:7-8`, check at `src/main.ts:333-340`).
- After the summary is applied, set a capability flag: `this.state.v26 = versionAtLeast(serverVersion, '2.6.0')`. `versionAtLeast` already treats a pre-release suffix as that release (`src/liveplay.ts:15-27`). LivePlay has no capability flags, so the version is the only signal. **Don't feature-probe with a 404**: with login on, an unknown path answers 401 before routing (`control_server.cpp:959`, `AuthGuard::before_handle`; the comment above `AuthGuard` says "everything it does not name, including a path that matches no route at all, requires a valid token").
- Branch per feature on `state.v26`:
  - `cart_play`: `cart/<idx>/<n>/play` against `cart/<n>/play`.
  - `cart_stop`: 2.6 only. On 2.5, log and do nothing.
  - `panic`: `/api/transport/panic` against `stop_all {fade_ms:0}`.
  - Page and tab maps: from the document on 2.6; on 2.5, a single default page and no tabs.
- On reconnect the server version can change (a show computer upgraded mid-tour). Re-publish actions, feedbacks and presets when `v26` flips. The module already re-publishes on bus-set changes (`src/main.ts:571-581`).

## 6. Upgrade scripts

| Script                            | Why                                                                                                                                      | What it does                                                                                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v1.2.0: cart page option`        | `cart_play` (action) and `cart_active`, `cart_progress`, `cart_color_rgb`, `cart_text_rgb`, `cart_name` (feedbacks) gain a `page` option | For each of those ids, if `options.page` is undefined, set it to `'first'`. The ids stay. The `slot` value is unchanged and now means "position on that page". |
| `v1.2.0: select scope` (optional) | `select_step` gains `scope`                                                                                                              | Set `scope: 'show'` where it's missing, which is today's behaviour                                                                                             |

No action or feedback id is renamed or removed. `upgrades.ts` is currently empty (`src/upgrades.ts:4-15`). Append, and never reorder; Companion runs scripts by index.

## 7. Checklist

**`companion/HELP.md`**

- [ ] :7: "LivePlay server v2.5.0 or later; 2.6.0 adds cart pages, playlist tabs and a real Panic".
- [ ] :31 and :55: cart slots are a position **on a page**. Explain the `page` option and that "First page" follows the page order in LivePlay.
- [ ] :103, :123, :134: cart variables follow the first page.
- [ ] :54: Panic on 2.6 also stops every event. Describe the Stop All double-tap rule.
- [ ] :37 and :59: Select ▲/▼ `scope`. Across tabs, the selection can be on a tab the operator isn't looking at.
- [ ] :29: index paths are unchanged by tabs; they count across all tabs in tab order, as the LivePlay row numbers do.
- [ ] Carts bound to a whole playlist tab.

**Version bumps**

- [ ] `package.json` `"version": "1.2.0"` (now `1.1.1`).
- [ ] `companion/manifest.json` stays `"version": "0.0.0"`; the build fills it. Check that `companion-module-build` does that in this repo, as it did for 1.1.1.

**Suggested order of work**

1. `liveplay.ts`/`state.ts`: add `ProjectDoc.playlistTabs/cartPages`, record `tabId` per catalog item, add the page map, the `v26` flag, and `tabs_changed` handling in `main.ts`. There are no user-visible changes yet.
2. Fix B1 at its root: cart variables and feedbacks resolve through the page map; `cart_play` calls `cart/<idx>/<n>/play` on 2.6. Add the `page` option and upgrade script.
3. B2: tab-target cart names, colours and playing state.
4. B4: `panic` uses `/api/transport/panic` on 2.6; HELP text.
5. B3: `select_step scope`; switch the Select presets to `tab`.
6. New `cart_stop` action and per-page cart presets.
7. Optional extras: `missing_media_count`, `last_event_error`, `preview_start` `start` option.
8. HELP.md, then `package.json` 1.2.0, then test against both a 2.5.3 and a 2.6.0 server. Test a show with reordered pages, a deleted first page, a tab-bound cart and two tabs.
