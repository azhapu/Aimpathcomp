<p align="center"><img src="web/assets/icon.svg" width="96" alt="Aimpath icon: a crosshair whose fourth arm is the path to a target"></p>

# Aimpath

**Directional mouse sensitivity, measured from the path you flick, not your clicks.**

Aimpath draws the perfect straight path from your aim to every target and
compares it with the path your mouse actually took. It finds where your first
movement lands *before* you correct, in each direction, and turns that into a
per-direction sensitivity profile for any mouse.

> **Built on [omnisens](https://github.com/zxpeng2007/omnisens)** by zxpeng2007
> (MIT). The flick task, the robust directional fit, the USB adapter firmware,
> the desktop app and the Raw Accel integration are omnisens. Aimpath changes
> how flicks are measured and shown. The original README is kept at
> [docs/omnisens-README.md](docs/omnisens-README.md).

## What Aimpath adds

| | omnisens | Aimpath |
|---|---|---|
| What is measured | where the first movement ends, from the mouse path | the same, plus **hidden-target flicks** where no correction can happen |
| Corrections that start before the first movement ends | blend into it and under-read the miss (a 15% undershoot reads about 6%) | cannot happen on hidden-target flicks, which the profile is fitted from |
| Direction errors | measured, not used | compared with the **perfect path**; a constant lean (grip angle) is corrected once two calibrations agree |
| Trust check | evidence gate + split-half replication | the same, plus a **per-direction cross-check**: directions where hidden-target and visible flicks disagree are left uncorrected |
| Missed clicks | counted | position logged, as an extra check on where you thought you had arrived |
| Results | values and polar charts | plus **your path vs the perfect path** for every flick, and path details by direction |

Details: [docs/PATH.md](docs/PATH.md).

## How a calibration works

1. Set your game, sensitivity and DPI, so targets move exactly as in your game.
2. Flick for five to eight minutes: centre, target, centre. **Every other target
   vanishes as soon as you start moving.** Finish the flick to where it was and
   stop; the next target appears by itself. With nothing to correct toward, the
   place you stop is your true aim.
3. Get your directional values, see every flick against the perfect path, and
   apply them with the omnisens adapter or app, or export them (Raw Accel and more).

Run it locally: serve `web/` with any static server (for example
`python3 -m http.server -d web`) and open it in Chrome or Edge.

## Tests

```
node --test "web/test/*.test.mjs"
```

`web/test/path.test.mjs` holds the acceptance tests for the new measurement
(probe flicks, grip angle, cross-check). `web/test/sim.mjs` is the simulated
player they use. The firmware and desktop tests are unchanged from omnisens
(see [docs/BUILDING.md](docs/BUILDING.md)).

**Status: early.** Everything is tested against simulated players only. Nobody
has used it with a real mouse yet, and simulations only recover what they
model. Use the blind A/B test (Verify) to check whether a profile helps you.

## How the design was chosen

The measurement design came out of three structured reviews ("councils"),
recorded in [council/](council/). The second picked hidden-target flicks over
cleaning up the visible path after the fact (5-0 in a blind vote). The third
tested the "compare with the perfect path" idea and settled what it can and
cannot correct.

## Credits and inspiration

* **[omnisens](https://github.com/zxpeng2007/omnisens)** by zxpeng2007. Aimpath
  is a fork. See [CREDITS.md](CREDITS.md) for what comes from where.
* **Corsair PureVector**, the idea of a per-direction sensitivity profile
  calibrated by flicking. Aimpath and omnisens are not affiliated with or
  endorsed by Corsair or Aimlabs.
* Motor-control research on primary and corrective submovements (Meyer et al.
  1988; Elliott et al. 2010; Roberts et al. 2024), and experiments that hide the
  target during a movement.
* [Raw Accel](https://github.com/RawAccelOfficial/rawaccel),
  [hid-remapper](https://github.com/jfedor2/hid-remapper),
  [Pico-PIO-USB](https://github.com/sekigon-gonnoc/Pico-PIO-USB) and
  [TinyUSB](https://github.com/hathach/tinyusb), which omnisens builds on.

## Fair play

Everything in omnisens's fair-play section applies unchanged
([docs/omnisens-README.md](docs/omnisens-README.md#fair-play)). The adapter and
the app change mouse input; check the rules of every game, league and
anti-cheat before using them.

## License

MIT, see [LICENSE](LICENSE) (omnisens's licence, kept as is). Third-party
notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
