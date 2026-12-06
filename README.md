# Brewin Bikes

A bicycle workshop for Obsidian. Parts are notes; the notes are fitted to a clickable drawing of a
bike; wear is counted in kilometres actually ridden.

The vault is the source of truth. The plugin keeps no database — every render re-reads the notes,
so the diagram can never show something the notes no longer say.

The folders and tags below are the defaults; every one of them can be changed in settings.

## The three note kinds

> [!important] The two tags are **siblings**, never parent and child
> `Cycling/Bike` and `Cycling/Part` sit side by side under one namespace, the same shape Brewin LAN
> uses for `Network/Device` and `Network/VLAN`. This is not cosmetic. Tag matching counts nested
> tags, so a part tag *under* the bike tag makes every component read as a bicycle — fourteen
> parts became fourteen bikes, in this plugin's list and in any Dataview `FROM #Bike` alike.
> `#Cycling` still rolls both up if you want everything.

### Bikes — `Bicycles/Bikes`, tag `Cycling/Bike`

```yaml
---
up: "[[Bicycles]]"
tags: [Cycling/Bike]
status: active          # active | project | loaned | retired
type: geared            # geared | fixed | singlespeed
make: Genesis
model: Arkose
year: 2019
size: M
wheel_size: 650b
odometer_base_km: 1580  # distance ridden BEFORE any ride note named this bike
---
```

The live odometer is `odometer_base_km` plus every ride that names this bike. Set the baseline
once and leave it alone.

### Drivetrain type

`type:` decides **which slots exist and how the drivetrain is drawn**. It is not cosmetic —
offering a rear mech on a fixed wheel would invite a build describing a bicycle that does not
exist.

| Type | Loses | Gains |
|---|---|---|
| `geared` (default) | — | cassette, both mechs, shifters |
| `fixed` | cassette, front and rear derailleur, shifters | **rear cog** |
| `singlespeed` | same as fixed | **rear cog** |

Geared bikes get 22 slots; fixed and singlespeed get 19. The drawing loses the rear mech hanging
off the dropout and swaps the cassette for a small cog with a taut chain.

`fixed`, `fixed wheel`, `fixed-gear`, `fixie` and `track` all parse as `fixed`. A note with no
`type:` is geared, so nothing written before this existed breaks.

**Both brake slots stay available on a fixed wheel.** The drivetrain is itself a rear brake, but
plenty of fixies run a caliper too — that is the rider's call, not the plugin's.

Changing a bike's type never deletes anything. A cassette left on a bike that has just become
fixed-wheel is listed as an **off-type part** with a note saying either the part or the type is
wrong, because the plugin cannot know which.

### Parts — `Bicycles/Parts`, tag `Cycling/Part`

```yaml
---
up: "[[Bicycles]]"
tags: [Cycling/Part]
slot: chain
make: Shimano
model: CN-HG601
spec: 11-speed, 116 links
status: fitted            # fitted | spare | worn | retired
fitted_to: "[[Arkose]]"
fitted_on: 2026-03-14
fitted_at_km: 1240        # the bike's odometer when it went on — the zero point for wear
service_interval_km: 3000
service_interval_months: 12
last_service: 2026-06-01
quantity: 1               # shelf stock only
price: 24.99              # optional; goes into the bike's costs
---

## Service log

- 2026-06-01 — cleaned and lubed · £4.50
```

The plugin writes these too: `removed_from:` when a part comes off (so the bike's history keeps it)
and `planner_task:` while a Brewin Planner task for it is open. A service log line is a date, what
was done and, optionally, a cost at the end.

Field names are matched loosely: `interval_km`, `intervalKm` and `service_interval_km` all work,
as do `bike:` and `fitted_to:`. A part with a `fitted_to:` and no `status:` is taken as fitted.

### Pairs

`slot:` accepts a pair alias, and the note then occupies **both** sides:

| Write | Fills |
|---|---|
| `slot: tyres` (or `tires`, `tyre pair`, `both tyres`) | front-tyre + rear-tyre |
| `slot: wheelset` (or `wheels`, `both wheels`) | front-wheel + rear-wheel |
| `slot: hubs` (or `hub set`, `both hubs`) | front-hub + rear-hub |
| `slot: brakes` (or `pads`, `brake pads`, `rotors`) | front-brake + rear-brake |

A pair is **one note, one fitting date, one odometer stamp, one clock**. That is the point: a set
of tyres is one purchase and one job, and being made to record it twice is how a maintenance log
stops being kept.

When one side wears out first — which for tyres is always the rear — **“keep front only”** breaks
the pair. The surviving side keeps its fitting date and its accumulated mileage, and the freed
slot is ready for a new single tyre. Without that, splitting would mean retiring the pair note and
re-entering the good tyre by hand, losing its history.

### Wheelsets: wheels, hubs, tyres, and how they hold air

A wheelset can be recorded as coarsely or as finely as you care to. **＋ New wheelset** (on the
wheels page, or the ＋ menu) creates wheels, hubs and tyres in one go — each as one note for both
sides or a note per side, any of them switched off — fits them, and offers to take off whatever
they replace (only what they replace: a tyres-only wheelset leaves the wheels alone).

**Hubs are optional.** Record them when their bearings are serviced on their own clock, or when they
will outlive the rims they are laced into. An empty hub slot on a side whose wheel is recorded is
treated as covered by the wheel — "not tracked separately" on the wheels page, and not counted as a
gap in the slots-filled figure.

**`setup:` says how a tyre holds its air** — `tubeless` or `tubes` (also read: `inner tubes`,
`tubed`, `TLR`, `tubeless-ready`, or a bare `tubeless: true/false`). It lives on the tyre note, or
on the wheel note when no tyre is recorded. The wheels page shows it once ("Tubeless · both
wheels") or per side, and "Mixed setup" when the notes on one side disagree — never guessed. Set
it on an existing tyre or wheel from its card's ⋯ menu.

### Rides — existing garmin-sync activity notes

Read only, with one exception: the plugin writes `bike: "[[Arkose]]"` onto a ride to claim it.
garmin-sync writes a fixed set of keys and never touches `bike:`, so a re-sync cannot undo a claim.

## Two clocks

Every fitted part runs a distance clock and a calendar clock, and **whichever is further along
wins**. That matters both ways round: a chain on a bike ridden 40 km a month dies of rust long
before mileage, and a bike that lives outside needs its headset greased on a calendar whatever the
odometer says.

A part with `service_interval_km` but no `fitted_at_km` gets **no distance clock at all** — it
says "start date needed" rather than assuming it went on at zero, because that assumption would
invent thousands of kilometres of wear and send you out for a chain you don't need. Instead it
asks: **When did it go on?** (on the part, on the Service tab, or one button for every waiting
part on a bike). The odometer that morning is worked out from the rides on record — everything
before tracking plus the rides before that date — and stays editable, for a bike ridden before
its rides were logged.

**Distance is counted by date.** A part fitted on a known date after tracking began counts the
rides dated on or after it, not "today's odometer minus the odometer at fitting". The stamped
odometer went stale the moment an older ride was claimed — that ride raised today's reading and
counted as wear on a part that was not on the bike yet — and catching up on last month's rides
after fitting something is exactly how claiming happens. A part fitted before tracking began, or on
an unknown date, still uses its stamp; it is all there is.

A part with no interval at all (a frame, a stem) is **steady**: grey, listed once under "No service
schedule", not counted as a problem.

Levels: `fresh` → `worn` (70%) → `due` (90%) → `overdue` (100%).

## Tabs

- **Bike** — the drawing, and under it (beside it in a wide pane) a list of every slot, grouped as
  the drawing is, each row with what is fitted and its wear. Tap a row — or its pin — and it opens
  in place: fit a replacement, log a service, or, from the ⋯ menu, put it on the shelf or retire
  it, both with **Undo** (taking a part off clears its fitting odometer, so a slip used to lose its
  clock). The list is the dependable way in on a phone, where pins are a few pixels apart.
  - **Wheels, hubs & tyres are one row** and open the wheels page, front and rear side by side,
    with the bike's tubes/tubeless setup at the top. All six wheel pins highlight together.
    Anything fitted as a pair is drawn spanning both columns.
- **Parts** — everything on the selected bike, grouped by area of the bike; a table on desktop,
  one card per part on a phone.
- **Service** — what's due across *every* bike, worst first; then, per bike, the parts waiting for
  a start date (with "Set them all"), and a quiet line of parts with no schedule — since an empty
  due list means nothing if half the bike isn't measured.
- **Shelf** — consumables, how many spares there are, and which bikes are waiting on each. A kind
  with zero spares and a bike that needs one sorts to the top: that's the shopping list.

- The Bike tab also has, all switchable in the settings:
  - **History & costs** under the drawing: every part fitted or taken off and every service, newest
    first, with the total spent on parts and service and the cost per km over the odometer.
  - **Pre-ride check** by the odometer: tyres (with the pressures, when known), sealant for tubeless,
    wheels, brakes, chain (tension on a fixed wheel or single-speed), cockpit, headset, kit, any part
    that's due, and your own checks (`checks:` on the bike note, a list). **Ready to ride** dates it
    in `last_check:`.
  - **Compatibility hints**: speeds that don't agree across chain, cassette, derailleur and shifters;
    a tyre and wheel for different rim sizes; disc and rim brake parts mixed; a rotor over the
    frame's or fork's stated maximum; rear axle spacing; bottom-bracket standard. Only what the
    parts' titles and specs say is compared: a spec that doesn't mention speeds is unknown, not a clash.
  - **Where the kilometres come from**: when garmin-sync last ran (amber after two weeks), how many
    rides count toward this bike, and what makes a ride count.
  - **How?** on each part's card explains its wear meter: which clock it runs on, how far along, and
    what starts it again (the distance clock only a new part; the month clock a logged service).
- **Tyre pressure**, on the wheels page: a starting pressure per wheel from Frank Berto's 15% tyre
  drop (the fit `P = 600·L/W² + 0.75·W − 25`, psi, pounds on the wheel, mm), 40% of the weight on
  the front. Your weight is kept in the plugin's settings on this device; the bike's is `weight_kg:`
  on its note (10 kg assumed until then). Tyres wider than his chart (about 37 mm) are marked rough;
  tubeless gets "a ceiling to work down from" and the hookless 5 bar limit.
- **Brewin Planner tasks**: a due part's card on the Service tab has **→ Planner task** (or, with
  "Make them by themselves" on, the task appears when the part falls due). Logging a service or
  taking the part off ticks the task done.
- **Tap an empty pin** (they show a +) and **＋ New pedals** (or whatever the slot is) opens with the
  slot and the bike filled in.
- **On a phone** the pins are bigger and a tap goes to the nearest one; pinch, or double-tap empty
  space, to zoom (one finger pans once zoomed; **Fit drawing** zooms out). Ctrl/⌘ + scroll zooms on
  a computer.
- **Undo** (the toolbar's ↶, the notice after a service or a part coming off, or the command) puts
  back the last change: a swap, a service, a price, rides assigned. A note edited by hand since is
  left alone.

## Settings

General: **Notes** (tags, folders, hub note, retired) and **Money** (currency). Features, each a page
with its switch on top: **Rides**, **Shelf**, **Wheelsets** (off: each wheel, hub and tyre is its own
slot), **History and costs**, **Tyre pressure**, **Pre-ride check**, **Compatibility hints** and
**Planner tasks**. Switching a feature off hides it; nothing in the notes changes.

## Commands

| Command | |
|---|---|
| Open bikes | |
| What needs doing | Notice with the due count, then opens the view |
| Assign rides to a bike | The claim dialog, with bulk select. Each ride shows its Garmin title, start time, distance, duration, speed and climb — what tells a track session from a commute |
| Mark this note as a part | Adds the part tag to the note you're looking at |
| Mark this note as a bike | Same, for bikes |
| Undo the last change | Puts back the plugin's last change |

## Why pins rather than clickable tubes

A seatpost is eight pixels wide and a chain is three; clicking either reliably is miserable. A pin
also has somewhere to put a colour, which is what turns the drawing from a picture into a status
display.

## Vault access

A bike or a part can live anywhere, found by its tag as well as by its folder, so Brewin Bikes reads
the frontmatter of every note (from Obsidian's metadata cache) to find them, plus the ride notes in
the activities folder, and reads a bike's part notes for their service logs. It writes to bike and
part notes; to a ride note only the `bike:` you assign; and, with Brewin Planner, makes a task note
through the Planner and marks it done when the part is serviced. Nothing leaves your device.

## Installing

In Obsidian, open *Settings → Community plugins → Browse* and search for **Brewin Bikes**. Until it
is listed there, install it from this repository with [BRAT](https://github.com/TfTHacker/obsidian42-brat),
or copy `main.js`, `manifest.json` and `styles.css` from the latest release into
`<vault>/.obsidian/plugins/brewin-bikes/` and enable it.

## Development

```
npm install
npm test          # 31 tests over the pure modules
npm run build     # typecheck + bundle to main.js
npm run dev       # watch
```

`types.ts`, `slots.ts`, `parse.ts`, `wear.ts`, `garage.ts` and `settingsData.ts` import nothing from
Obsidian, which is what keeps them testable.
