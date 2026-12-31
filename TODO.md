# TODO

## Android application

Goal: annulus on a phone (Samsung S24+), sideloaded, for personal use.

- [ ] Decide the route. Two options:
  - Wrap this page in a WebView and bundle the data layer in the app.
  - Start from open_health's Android app (`apps/android`, Kotlin and Compose), which already
    syncs with the ring in the background, and replace its screens with annulus.
- [ ] Confirm open_health's Android build works as it is: Android SDK 36, NDK 28, JDK 21.
- [ ] Decide where the ring key lives on the phone. It must never be committed or bundled
      into the app; open_health's app takes it pasted into its Sync screen.
- [ ] Rebuild the phone designs in `project/Phone*.dc.html` as real screens: a home that
      changes with the time of day, and the live heart view.
- [ ] Make the wavetable work by touch: drag to move through the nights, and drag along a
      night to scrub it.
- [ ] Haptics: a tick when scrubbing crosses into a new sleep stage, and a pulse on each
      beat in the live heart view.
- [ ] Follow the phone's light or dark setting. The thermal palette only reads on dark, so
      the light theme needs its own stage colours.
- [ ] Check background sync and battery use over a few days.

## Integrate halo: streaming as OSC or JSON

Goal: annulus shows what halo streams (live heart rate and motion), and can pass it on to
other tools. halo is the separate bridge that reads the ring and sends OSC to TouchDesigner.

- [ ] Decide who owns the ring connection. Only one program can be connected at a time, so
      halo and open_health's live heart reading cannot run together.
- [ ] Add a JSON output to halo beside OSC: one line per message, or a WebSocket, so a
      browser can read it. Browsers cannot receive OSC over UDP directly.
- [ ] Show halo's stream in annulus: the live heart from `/oura/hr/bpm` and `/oura/hr/beat`,
      and motion from `/oura/acc/x`, `/oura/acc/y`, `/oura/acc/z`.
- [ ] Start and stop halo from annulus, with the same two-minute limit as the live heart,
      so the stream is never left running by accident.
- [ ] Optionally send stored data out as OSC or JSON as well, such as last night's stages
      and heart rate, so TouchDesigner can play a night back.
- [ ] Measure battery drain with heart rate and motion both streaming.
- [ ] Known halo gaps to close first: the pause when the ring's ten-minute motion limit
      expires, and two samples arriving together so receivers see about 25 Hz.

## The page itself

- [ ] Light theme.
- [ ] Clock times follow this computer's current time zone, so nights shift after travel.
      Find out whether open_health can report the zone each night was recorded in.
- [ ] Colour naps by stage in the 24-hour view. Only the main sleep is coloured now.
- [ ] The live heart is wired up but has not been tested against a ring. Sync has.
- [ ] Sync in the background on a schedule, so the page is current before it is opened.
