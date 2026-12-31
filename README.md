# halo-dash

Design explorations for a personal dashboard for Oura ring data: desktop, phone and web
directions, drawn as artboards for a Claude Design canvas.

Everything here uses invented sample data. No ring key and no real health data belong in
this repository; `.gitignore` blocks the usual files.

## Layout

- `project/` holds the canvas: `canvas.json` is the index, and each `*.dc.html` is one artboard.
- `build/` generates the three desktop artboards (`Desk*.dc.html`), which share one script.
  - `logic.js` is the shared script: sample nights, the wavetable geometry, scrubbing and the live-heart timer.
  - `build.py` holds the markup for each layout and writes the artboards into `project/`.

## Rebuilding the desktop artboards

    python3 build/build.py

The phone and web artboards are written by hand and are not generated.

## The wavetable

Each line is one night. Its height is heart rate and its colour is the sleep stage.
Scrolling over it moves through the nights. The `span` tweak switches between the night
(22:00 to 09:00) and 24 hours from noon to noon.
