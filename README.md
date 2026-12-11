# Brewin Bikes

A bicycle workshop in Obsidian. Fit parts to a drawing of your bike, and see what's wearing out by the
kilometres you've actually ridden. Bikes and parts are ordinary notes.

---

## At a glance

- [**The drawing**](#the-drawing): tap any part of the bike to see it, swap it or log a service.
- [**Wear**](#wear) by distance and by date, whichever is further along.
- [**What's due**](#whats-due) across every bike, worst first.
- [**The shelf**](#the-shelf): spares, and what to buy.
- [**Rides**](#rides) counted from your activity notes.
- [**Wheelsets**](#wheelsets): wheels, hubs and tyres, tubes or tubeless.
- [**Tyre pressure**](#tyre-pressure) to start from.
- [**A pre-ride check**](#the-pre-ride-check) and [**compatibility hints**](#compatibility-hints).
- [**History and costs**](#history-and-costs), down to the cost per km.
- [**Planner tasks**](#brewin-planner-tasks) for parts that fall due.
- **Undo** for the last change.

## Installing

In Obsidian, go to *Settings → Community plugins → Browse*, search for **Brewin Bikes**, then install
and enable it.

To install by hand, copy `main.js`, `manifest.json` and `styles.css` from the latest release into
`<vault>/.obsidian/plugins/brewin-bikes/`.

## Getting started

1. Open it from the bicycle icon in the ribbon.
2. Add a bike with ＋, and choose geared, fixed or single-speed.
3. Tap an empty pin on the drawing to add the part that goes there.
4. Say when each part went on, so its wear can be counted.
5. Run **Assign rides to a bike** if your rides are in your vault.

---

## Features in more detail

Each section says what the feature is for. Open **More** for the details.

### The drawing

Each pin is a part, coloured by its wear. Under the drawing is a list of every part, which is easier to tap
on a phone.

<details><summary>More</summary>

- Tap a pin or a row to fit a replacement, log a service, put the part on the shelf or retire it. **How?**
  explains its wear.
- A geared bike has 22 slots. Fixed and single-speed have 19: a rear cog in place of the cassette, mechs and
  shifters. Both brake slots stay.
- Changing a bike's type deletes nothing. Parts that no longer belong are listed as off-type.
- On a phone, pinch or double-tap to zoom, and **Fit drawing** to zoom out. On a computer, Ctrl/⌘ + scroll.

</details>

### Wear

Each part has a distance clock, a calendar clock or both. Whichever is further along counts.

<details><summary>More</summary>

- Levels: fresh, worn (70%), due (90%), overdue (100%).
- Distance counts the rides dated on or after the day the part was fitted.
- A part with a distance interval and no start isn't guessed at. It asks *When did it go on?* and works out
  the odometer for that day, which you can change.
- A logged service restarts the calendar clock. Only a new part restarts the distance clock.
- A part with no interval, such as a frame, is grey and never counts as due.

</details>

### What's due

The **Service** tab lists what's due on every bike, then the parts that still need a start date, then those
with no schedule.

### The shelf

Consumables, how many spares you have, and which bikes are waiting on each. Anything you need and don't have
comes first.

### Rides

Rides come from activity notes in your vault, such as ones a Garmin sync script writes. **Assign rides to a
bike** says which bike each was on, in bulk.

<details><summary>More</summary>

- Assigning writes `bike: "[[Arkose]]"` to the ride note, and nothing else.
- The Bike tab says when rides last synced (amber after two weeks), how many count towards this bike, and
  what makes a ride count.

</details>

### Wheelsets

**＋ New wheelset** makes wheels, hubs and tyres in one go and fits them. Record as much or as little as you
like.

<details><summary>More</summary>

- A pair, such as two tyres, can be one note. When one wears out first, **keep front only** (or rear) splits
  it, and the survivor keeps its history.
- Hubs are optional. An empty hub slot counts as covered by its wheel.
- It only takes off what it replaces.
- `setup: tubeless` or `setup: tubes`, on the tyre or the wheel, says how it holds air.

</details>

### Tyre pressure

A starting pressure for each wheel, on the wheels page, from your weight, the bike's and the tyre width.

<details><summary>More</summary>

- It uses Frank Berto's 15% tyre drop: `P = 600·L/W² + 0.75·W − 25` (psi, pounds on the wheel, mm), with
  40% of the weight on the front.
- Your weight is in the plugin's settings. The bike's is `weight_kg:` in its note, or 10 kg.
- Tyres over about 37 mm are past his chart and marked rough. Tubeless is given as a ceiling, with the 5 bar
  limit for hookless rims.

</details>

### The pre-ride check

Tyres, brakes, chain, headset and anything that's due, then **Ready to ride**.

<details><summary>More</summary>

Add your own with a `checks:` list in the bike's note. Finishing dates it in `last_check:`.

</details>

### Compatibility hints

Warns when parts on a bike don't seem to go together.

<details><summary>More</summary>

It compares speeds across the drivetrain, tyre and rim size, disc and rim brake parts, rotor size against
the frame and fork, rear axle spacing, and bottom-bracket standard. Only what your notes say is compared.
Anything missing is left alone.

</details>

### History and costs

Every part fitted, removed and serviced, newest first, with the total spent and the cost per km.

### Brewin Planner tasks

With [Brewin Planner](https://github.com/lepusgriseo/brewin-tasks) installed, **→ Planner task** turns a due
part into a task. Logging the service ticks it off. Tasks can also be made by themselves.

---

## Settings

- **General:** notes (tags, folders, hub note, retired bikes) and money (the currency symbol).
- **Features**, each with a switch: rides, shelf, wheelsets, history and costs, tyre pressure, pre-ride
  check, compatibility hints, Planner tasks. Switching one off hides it and changes no notes.

---

## Reference

### What's in a bike note

Tagged `Cycling/Bike`, in `Bicycles/Bikes` by default.

<details><summary>More</summary>

```yaml
---
tags: [Cycling/Bike]
status: active          # active | project | loaned | retired
type: geared            # geared | fixed | singlespeed (geared if left out)
make: Genesis
model: Arkose
year: 2019
size: M
wheel_size: 650b
weight_kg: 10.5         # optional, for tyre pressure
odometer_base_km: 1580  # ridden before any ride note named this bike; set it once
---
```

The odometer is `odometer_base_km` plus every ride that names the bike.

</details>

### What's in a part note

Tagged `Cycling/Part`, in `Bicycles/Parts` by default.

<details><summary>More</summary>

```yaml
---
tags: [Cycling/Part]
slot: chain
make: Shimano
model: CN-HG601
spec: 11-speed, 116 links
status: fitted            # fitted | spare | worn | retired
fitted_to: "[[Arkose]]"
fitted_on: 2026-03-14
fitted_at_km: 1240        # the bike's odometer when it went on
service_interval_km: 3000
service_interval_months: 12
last_service: 2026-06-01
quantity: 1               # spares only
price: 24.99
---

## Service log

- 2026-06-01 — cleaned and lubed · £4.50
```

- **Pairs:** `slot:` also takes `tyres`, `wheelset`, `hubs` or `brakes`, and fills front and rear.
- **Other names** are understood: `interval_km` for `service_interval_km`, `bike:` for `fitted_to:`.
- **Written by the plugin:** `removed_from:` when a part comes off, and `planner_task:` while a task is open.
- **If you change the tags,** keep the two side by side. A part tag nested under the bike tag makes every
  part read as a bike.

</details>

### Commands

Open bikes · What needs doing · Assign rides to a bike · Mark this note as a bike · Mark this note as a part ·
Undo the last change

### Network use

None.

### Vault access

Bikes and parts are found by tag anywhere in the vault, so it reads every note's properties from Obsidian's
cache, and the ride notes in the activities folder. It writes to bike and part notes, and to a ride only the
bike you assign. Tasks are made through Brewin Planner.

### Building

```bash
npm install
npm test
npm run build     # type-check, then bundle
npm run dev       # rebuild on every change
```

MIT licensed.
