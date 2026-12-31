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
passes four requests through to open_health: the summary, the heart-rate slots, sync and
the live heart reading. Nothing else is forwarded, and it listens on this computer only.

- Scroll over the wave, or use the arrow keys, to move through the nights.
- Night shows the hours around sleep. 24 hours shows noon to noon, with daytime in grey
  and gaps where the ring took no reading.
- Sleeps shorter than three hours are naps. They don't get a line of their own, but the
  24-hour view colours them by sleep stage and the night's figures list them.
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
