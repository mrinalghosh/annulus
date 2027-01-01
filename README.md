# annulus

A personal dashboard for Oura ring data, built around a wavetable of nights: each line is
one night, its height is heart rate and its colour is the sleep stage.

It reads from [open_health](https://github.com/Th0rgal/open_health) running on the same
computer. No ring key and no health data belong in this repository; `.gitignore` blocks
the usual files.

## Running it

Start the open_health dashboard (port 8090 by default), then:

    python3 serve.py

and open http://127.0.0.1:8091. `serve.py` needs only Python 3. It serves `web/` and
passes five requests through to open_health: the summary, the heart-rate slots, sync,
sync with progress, and the live heart reading. Nothing else is forwarded, and it listens on this computer only.

- The nights form a surface seen in perspective: the night you are on is the front
  line, earlier nights recede behind it, and a mesh joins them. Scroll over it, or use
  the arrow keys, to move along it; when you stop it locks onto the nearest night.
- Between two nights the surface is coloured by how their sleep stages compare at each
  time: the earlier night's stage colour bleeds into the later night's. Where one of them
  was awake for the day, the colour fades out.
- Night shows the hours around sleep, widened to take in that day's naps. 24 hours shows
  noon to noon with daytime in grey, stretched where a sleep runs past noon so that it
  is shown whole.
- The heart-rate line is unbroken. Stretches the ring did not record are joined by a
  straight line, and hovering over one reads "no reading". Only a stretch longer than
  six hours is left open.
- Sleeps shorter than three hours are naps. They don't get a line of their own, but both
  views colour them by sleep stage and the night's figures list them.
- Everything fits on one screen with no scrolling when the window is at least 1000 by
  620 pixels. In a smaller window the page stacks and scrolls.
- While a sync runs, the header shows how it is going: finding the ring and which
  attempt, then the events read and how much is still on the ring, with a bar under the
  header. This needs an open_health that has `POST /api/sync-stream`; with one that does
  not, the header shows only that a sync is running and for how long.
- The live heart is off until started, and stops after two minutes.
- Nothing syncs in the background. If the data is more than half an hour old when the
  page opens, it reads the ring straight away, and the header always shows when the ring
  was last read.

What is planned next is in `TODO.md`.

## Designs

The page began as design explorations with invented sample data, kept here as artboards
for a Claude Design canvas.

### Layout

- `project/` holds the canvas: `canvas.json` is the index, and each `*.dc.html` is one artboard.
- `build/` generates the three desktop artboards (`Desk*.dc.html`), which share one script.
  - `logic.js` is the shared script: sample nights, the wavetable geometry, scrubbing and the live-heart timer.
  - `build.py` holds the markup for each layout and writes the artboards into `project/`.

### Rebuilding the desktop artboards

    python3 build/build.py

The phone and web artboards are written by hand and are not generated.
