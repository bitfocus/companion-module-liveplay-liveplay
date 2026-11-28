# LivePlay

Controls LivePlay audio playout software over its REST + WebSocket external-control API.

## Requirements

- LivePlay server **v2.5.0 or later**. An older server is reported in the connection status and not used. LivePlay **2.6.0** (the final release, not its first release candidate) adds cart pages, playlist tabs, Stop Current and a real Panic; the actions and options for those say _LivePlay 2.6_ and do nothing on 2.5, apart from logging why.
- Companion **v5.0 or later**.

## Configuration

| Setting                | Description                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Server IP / hostname   | The machine running the LivePlay server.                                                     |
| Port                   | The LivePlay REST/WebSocket port. Default `4480`.                                            |
| API token              | Only needed when LivePlay requires a login. Paste an API token (starts with `lpk1_`) here.   |
| Per-cue name variables | Off by default. Adds two name variables for every cue in the open project (see _Variables_). |

### Authentication

LivePlay can optionally require a login. When it does, have an administrator issue an **API token** from LivePlay's Users settings and paste it into **API token**. Use a token, not a user account: tokens don't expire, and revoking one only disconnects Companion. If the token is missing, wrong or revoked, the connection status says so.

When LivePlay's login is off, its API is open to anyone on the network — only run it that way on a trusted network.

## Addressing items: UUID vs index path

Most item-level actions take the item's **UUID** from the LivePlay project. UUIDs are stable across playlist edits, so prefer them for fixed buttons.

Actions that take an **index path** use comma-separated, 0-based child indices descending into groups — `1,11` means the 2nd top-level item's 12th child, matching what the LivePlay client shows. Index paths shift when the playlist is edited; they suit "play position 1"-style workflows. Playlist tabs don't change them: they count across every tab in tab order, as LivePlay's row numbers do.

### Cart pages and cart numbers

Carts are numbered **1–64** here, matching the LivePlay UI. Every cart action and feedback has a **Cart page** option:

- **Original page** (the default, and what every button made before module 1.2.0 uses): cart _n_ is position _n_ on the show's original cart page, the one LivePlay 2.5 had. That page shows 16 carts unless the show resized it.
- **A named page** (LivePlay 2.6): cart _n_ is position _n_ on that page. The button follows the page by its id, so it keeps firing the same cart when the operator reorders pages.

A position beyond the page's size does nothing (LivePlay answers _cart slot is empty_, logged as info). The 16 carts of the original page get ready-made presets and `cart_<n>_*` variables; on LivePlay 2.6 every page also gets its own preset groups.

A cart can be bound to a whole **playlist tab**. Its pad shows the tab's name and color and lights while any cue of that tab plays, with a full bar rather than a progress bar, since a tab has no single length. **Stop cart slot** on it ends the whole run it started.

## Running a show from Companion

The module mirrors LivePlay's own operator state, so a Stream Deck can drive a whole show without touching the screen:

1. **Select ▲ / ▼** move the selection in the LivePlay playlist itself — the highlight moves on screen, and the selected item's name and color appear on the surface. In a show with playlist tabs (LivePlay 2.6), they keep to the selected cue's tab and stop at its edge; set **Scope** to _Whole show_ to step across tabs. LivePlay doesn't switch the operator's tab to follow such a step.
2. **Set As Next** arms the selected item for GO.
3. **GO** fires it. The GO button carries the armed item's own color, so you can see what is about to go to air before you press it.
4. The **now-playing** button shows the most recently triggered cue in its color, counting down, flashing yellow at 30 s, orange at 10 s and red at 5 s — the same thresholds and blink rates as the on-screen cue card.

Selection and Show Mode are held by the **server**, not by each client, so Companion, a touch tablet and the operator's laptop always agree.

## Actions

**Transport**

- **GO** — plays the armed Up Next item, or the target derived from the playing item's end behavior (same as LivePlay's GO button). With two or more cues playing, GO continues from the one the show's _GO with several cues playing_ setting names (the cue fired first, unless the show says the latest), as LivePlay's own GO does.
- **Play / Stop / Pause / Resume / Toggle pause item** — by UUID. Stop takes an optional fade in ms; blank uses the cue's own Stop fade.
- **Pause / resume on-air items** — one button: resumes everything paused, otherwise pauses everything sounding.
- **Play item by index path**
- **Seek item** — jump to a position in seconds.
- **Stop all** — with an optional fade in ms (blank uses the project's Stop All fade). On LivePlay 2.6, a second Stop All while the first is still fading is a panic, whichever LivePlay client sends either one, and with _Stop All uses each cue's fade_ that window lasts as long as the longest fade on air.
- **Stop current cue** (LivePlay 2.6) — stops the cue fired most recently that is still sounding, with an optional fade (blank uses the cue's own Stop fade). Pressed again while that cue fades out, it stops the cue fired before it. With nothing playing it does nothing.
- **Panic** — stops every cue at once. On LivePlay 2.6 it also stops every scheduled event, as LivePlay's own panic does; on 2.5 it is an instant Stop All.
- **Trigger cart slot** / **Stop cart slot** (stop: LivePlay 2.6) — carts 1–64 on a cart page (see _Cart pages and cart numbers_).

**Selection & Show Mode**

- **Select next / previous item** — moves through groups and then their children, and stops at the end rather than wrapping. On LivePlay 2.6, in a show with playlist tabs, it keeps to one tab: **Scope** _Selection's tab_ (the default) or _Whole show_, and an optional **Tab** to keep to. LivePlay decides which tab that is when none is named: the selected cue's, else the playing cue's, else the first.
- **Select item by UUID / by index path**
- **Arm selected as Up Next**
- **Play selected item**
- **Preview selected item**
- **Show Mode** — toggle / on / off. Applies to every connected LivePlay client.

**Master & project**

- **Master gain: set / adjust** — absolute dB or relative step (applied server-side, race-free).
- **Master limiter** — toggle / on / off.
- **Arm Up Next** — arm an item by UUID (blank clears the override).
- **Preview item / Stop preview** — pre-listen without going to air.
- **Load / Close project** — the path is resolved on the server machine.

**Mixer**

- **Bus fader: set / adjust** — absolute level, or a ± step from where the fader sits.
- **Bus mute** / **Bus PFL** — toggle / on / off. PFL listens to a bus through the Preview bus.
- **Clear all PFL**
- **Preview mono audition** — sums the Preview bus to mono to check for phase problems.

Every bus picker lists the buses in the open show, plus **Master** and **Preview** entries that follow whichever bus holds that role. PFL and Preview mono are session-only and are not saved in the show.

## Feedbacks

**Boolean** (apply a style when true)

- **Connected to LivePlay**, **Project loaded**
- **Item is playing** (sounding) / **Item is paused**
- **Anything is playing**
- **Cart slot is playing**
- **Limiter enabled** / **Limiter engaged** (actively reducing gain)
- **Preview active**
- **Show Mode is on**
- **Item is selected** / **Item is armed as Up Next**
- **Bus is muted** / **Bus PFL is on** / **Preview mono audition is on**

**Values** (for layered buttons and gauges; see _Progress bars_ below)

LivePlay operators read cues by color first and name second, so these report the color authored in the project, with black or white text for whatever color that turns out to be. Point a button **local variable** at one and use `$(local:…)` in a gauge or text element.

- **Cue progress**, **Cue color**, **Cue text color**, **Cue name** — one cue's progress (`0`–`255`), color and legible text color as numbers, and its name. They take a UUID, an index path, or a variable such as `$(local:index)`.
- **Cue state** — `playing` while the cue sounds, `paused` while it is held, blank otherwise. Use it in an expression, e.g. a fill that turns green while the cue plays.
- **Cart slot progress**, **Cart slot color**, **Cart slot text color**, **Cart slot name** — the same for whatever is loaded into a cart (1–64, on the chosen cart page).

The Up Next, selected and now-playing items have module variables for the same purpose (`next_*`, `selected_*`, `current_*`), and `current_flash_rgb` carries the end-of-cue flash: yellow / orange / red at 30 s / 10 s / 5 s remaining, blinking at 2 s / 1 s / 0.5 s to match the client. Paused cues do not flash.

## Variables

| Variable                                             | Description                                       |
| ---------------------------------------------------- | ------------------------------------------------- |
| `project_name`, `item_count`                         | Open project info                                 |
| `current_item`, `current_item_uuid`, `current_color` | Most recently triggered on-air item               |
| `current_state`                                      | Its transport state, in LivePlay's language       |
| `elapsed`, `remaining`, `duration`                   | Current item times (`mm:ss`, updated 4 Hz)        |
| `warn_level`                                         | `yellow` / `orange` / `red`, blank when clear     |
| `next_name`, `next_uuid`, `next_color`, `next_index` | Effective Up Next (armed override or derived)     |
| `next_source`                                        | `override` or `auto`                              |
| `selected_*`                                         | Name, UUID, color and index of the selected item  |
| `show_mode`, `locale`                                | Shared operator UI state                          |
| `master_gain`, `limiter`                             | Master section state                              |
| `lufs_m`, `lufs_s`                                   | Master K-weighted momentary/short-term loudness   |
| `playing_count`, `server_version`                    | Misc status                                       |
| `cart_<n>_name`, `cart_<n>_uuid`, `cart_<n>_color`   | Carts 1–16 of the original cart page              |
| `<x>_progress`                                       | Playback progress, `0` (start) to `255` (end)     |
| `<x>_color_rgb`                                      | Item color as a number, for gauge color stops     |
| `<x>_text_rgb`                                       | Black or white, whichever reads over that color   |
| `current_flash_rgb`, `current_flash_text_rgb`        | Current item color with the end-of-cue flash      |
| `bus_<id>_name`, `_gain`, `_mute`, `_pfl`            | Every mixer bus in the open show                  |
| `preview_mono`                                       | Preview mono audition (On/Off)                    |
| `advance_in`                                         | Seconds until a waiting cue fires (blank if none) |
| `item_name_<uuid>`                                   | Name of a specific item, by UUID                  |
| `item_name_at_<index>`                               | Name of a specific item, by index path            |

For the gauge variables, `<x>` is `cart_<n>` (slots 1–16), `current` (Now Playing), `next` (Up Next) or `selected`. Progress is `0` whenever the item is not on air.

With **Per-cue name variables** switched on in the connection config, a pair of name variables is created for every item in the open project, so any button can show an item's name whether you address it by UUID or by position. They are off by default because a large show makes hundreds of them; the Trigger Cue presets and the **Cue name** value feedback do not need them. For example `$(liveplay:item_name_at_0)` is the name of the first top-level item, `$(liveplay:item_name_at_1_11)` the name at index path `1,11`, and `$(liveplay:item_name_e8eaa079-...)` the name of that specific item wherever it moves. These update automatically when the playlist is edited. (Cart-only items get a UUID variable but no index variable.)

## Trigger Cue presets

The **Trigger Cue** preset section lists one button per cue in the open project, grouped by top-level LivePlay group (`2,35` appears under _Group 2_). Each is the _by UUID_ button below with its `uuid` local variable already set: it fires its cue by UUID and shows the cue's live name over a progress bar (see below). The list refreshes as the playlist is edited; renaming a cue relabels buttons already on a page too.

The **Manual** group has two buttons you point at a cue yourself: _by index path_ and _by UUID_. Each keeps its target in a button **local variable** (`index` or `uuid`) that both the press action and the button's cue values read. Set that one value (e.g. `2,35`) and the button fires that cue, shows its name, color and progress. An index path that points at nothing shows the path itself on the button. An index button follows whatever currently sits at that position, so it retargets when the playlist is reordered.

## Transport and cart presets

The **Transport** group has GO, Pause/Resume, Stop All, **Stop Current Cue** (LivePlay 2.6) and Panic.

The **Cart** section has the 16 pads of the original cart page. On LivePlay 2.6 it also has two groups per cart page, **Cart page: _name_** and **Cart page: _name_ (stop)**, with one pad per cart up to the page's size. They are regenerated when pages are added, removed, renamed or resized. Each pad keeps its position in its `cart` local variable and its page in the action's and feedbacks' **Cart page** option.

## Progress bars

Every preset that fires or shows a cue — the cart pads, **GO**, **Up Next display**, **Now playing**, **Set As Next**, **Play selected**, **Selected item display** and every **Trigger Cue** button — is a Companion 5 layered button drawn the same way: the whole button is a gauge in the cue's own color, dimmed while the cue waits, with a full-color bar sweeping left to right as it plays, under the name. GO shows the Up Next item, so its bar stays empty until that item is itself on air. Now playing also flashes yellow / orange / red near the end of the cue, blended into the bar's color.

To build one yourself, add a **gauge** element (horizontal, full size) with:

- **Value** `$(liveplay:cart_<n>_progress)`, **Minimum** `0`, **Maximum** `255`
- one **color stop** at `0`, color set as an expression to `$(liveplay:cart_<n>_color_rgb)`
- **Track style** dimmed, amount `60`

then a **text** element on top with color `$(liveplay:cart_<n>_text_rgb)`. Swap `cart_<n>` for `current`, `next` or `selected`, or use the **Cue** / **Cart slot** value feedbacks through local variables for any other cue or slot. Use the `_color_rgb` variables for gauges, not `_color`: gauge colors must be numbers, and Companion 5.0.0 draws a `#RRGGBB` text value as black.

A cue that is a group shows no progress: LivePlay reports playback per audio cue, not per group.

## Button language

Preset button labels are written in whatever language LivePlay is currently displaying. The strings come from LivePlay's own translation files, so a Companion button and the on-screen control it mirrors are worded identically. Changing the language in LivePlay re-publishes the presets in the new language.

`GO`, `PANIC` and `LIMITER` stay in English deliberately — they are the terms operators look for, and they fit a button in a way the translated phrases do not.

Buttons you have already placed on a page keep the text you gave them; only the presets in the sidebar are relabelled. Re-drag a preset to pick up the new wording.

To regenerate the label table after LivePlay adds a locale:

```
python tools/gen-locale.py <path-to>/liveplay/client/locales
```

## Notes

- Playing an item may stop others — LivePlay's default ducking mode is _stop-all_. That is LivePlay behavior, not a module bug.
- Right after loading a project, cues may still be loading; play requests during that window fail with _item not loaded into engine_ and are logged as warnings.
- "Currently playing" means the **most recently triggered** cue, not the topmost one in the playlist. With a bed under a stinger, the button follows what you fired last.
