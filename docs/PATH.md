# Aimpath: measuring the path

This document covers what Aimpath adds to the omnisens measurement
([ALGORITHM.md](ALGORITHM.md)). The fit, the evidence gate, the
shrinkage, the caps and the gain engine are unchanged.

## The problem

omnisens already measures the path, not the click. It finds where the first
(primary) movement of each flick ends and compares that with the target
distance. Corrective movements made after that point are excluded.

What it cannot handle is a correction that **starts before the primary has
finished**. The two then blend into one smooth speed curve with nothing to mark
the join. A 15% undershoot reads as about 6% and a 15% overshoot as about 9%.
Undershoots are compressed more than overshoots, and how often this happens can
differ by direction. That is the worst kind of error for a per-direction table.

## Hidden-target (probe) flicks

The fix removes the cause instead of trying to model it out afterwards.

* Every other outward target is a **probe** (`schedule.js`), balanced across
  directions and amplitudes. Return flicks to the centre stay visible.
* On a probe, the target and the grid vanish as soon as the hand has moved 2%
  of the distance (at least 0.25° of view) toward the target, within about 45° of
  its direction, so a twitch or drift does not trigger it (`aim-task.js`,
  `trackProbe`). A fixed frame and a short line on screen show that the target
  was hidden on purpose. If the flick never gets going, the trial ends 450 ms
  after the hand stops instead of leaving a blank screen. This is checked on raw counts in
  the input handler, so it happens within a few milliseconds. Vision needs about
  100 ms to steer a movement, so there is nothing left for a correction to act on.
* A target is hidden only if it was **fully on screen** when it appeared (5% inside
  every edge). In a short or narrow window the far up/down targets can start
  off-screen; those flicks stay visible, and the round summary says how many and
  suggests a bigger window or fullscreen.
* The trial ends at the **first stop**: no input for 80 ms, or speed below 8% of
  the flick's peak for 80 ms. The player does not click.
* `analyzeTrial` treats a probe's endpoint as the first stop or reversal. The
  re-acceleration and jerk events exist to cut off overlapping visual
  corrections; on a probe they would only cut a clean movement short.
  `blankMs` is logged, and a probe whose target vanished more than 60 ms after
  onset is rejected (`late-blank`).
* `fitProfile` fits the profile **from probes only** once there are at least 60
  of them (`source: 'auto'`). Below that it falls back to all flicks and says so.

Why half and not a third: in simulation, a third left too little data to
resolve the shape of the curve. With 96 probes the fit chose a single harmonic
and was *less* accurate than the compressed visible fit (0.050 vs 0.043 maximum
log error). Half gave 0.016 vs 0.045 (`path.test.mjs`).

### Cross-check

Visible flicks are fitted the same way and compared with the probe curve at
the 8 main directions. They should show the same pattern, somewhat smaller.
A direction is flagged when the two curves have opposite signs and both exceed
1.5% (in log units), or when the visible bias exceeds the probe bias by more than
4%. A flagged direction gets **no correction**. Over 30 simulated biased
sessions this falsely flagged a direction in 2. It never flagged one in 30
unbiased sessions.

## The perfect path

For every flick, the **ideal path** is the straight line from the aim at
movement onset to the target. It is measured in mouse counts, which are
proportional to view angle. Screen pixels are never used, because perspective
bends a straight hand stroke on screen.

Per flick (`analyzeTrial`):

* `ratio`: along-line distance of the primary endpoint / required distance (as before).
* `headingDeg`: angle between the ideal line and the **chord** from onset to the
  primary endpoint, counter-clockwise positive, in hand space (the adapter's
  rotation removed). An arc-shaped path that ends on the line reads 0, so wrist
  curvature does not count as a heading error.
* `earlyHeadingDeg`: the same angle from onset to peak speed. It contains about
  half of any arc, so it is **display only**.
* `curvature`: the largest sideways bulge of the path from its own chord, / chord length.
* `firstMissRatio`: the along-line position at the first missed click, a second
  readout of where the player thought they had arrived (visible flicks; display only).

### What can be corrected

The output stage scales movement per direction and can turn all movement by
**one global rotation**. A heading error that differs by direction therefore
cannot be corrected. Only its average can, and that average is most likely
the mouse sitting slightly turned in the hand.

`fitRotation` (probe flicks only):

* The estimate is the **mean of the per-direction medians** of `headingDeg`
  (8 bins), so uneven sampling cannot tilt it and opposite errors cancel.
* All of these must hold:
  * the 95% bootstrap interval of the residual twist excludes 0;
  * the twist is at least 1.5°;
  * both halves of the data agree in sign;
  * at least 75% of directions agree in sign.
* The change is 70% of the residual, capped at **3° per calibration** with its
  own clamp. The firmware's own limit, `ROTATION_LIMIT`, allows ±45°.
* Visuomotor rotation adapts quickly, and a grip change between sessions looks
  the same as a twist. So a rotation is **applied only when two calibrations
  agree** (`rotationConfirmed`: both pass, same sign, totals within 1°). The
  browser remembers recent estimates for this.
* Each direction's own heading around the average is shown in the results under
  "Path details by direction". It is never corrected.

## Tests

`web/test/path.test.mjs` (simulator in `web/test/sim.mjs`):

| Test | Expected |
|---|---|
| Probe flick with a 15% undershoot | reads 15 ± 2%; the same flick with a correction overlapping by 60-80 ms reads much less |
| A 0.1 arc | chord heading stays 0; early heading shows the arc |
| +4° twist plus a ±8% arc, with the 30° rejection on | recovers 4 ± 1° and passes the gate |
| Arc only, or opposite twists by direction | gate closed, no rotation; per-direction values reported |
| Sampling skewed about 3:1 across directions | estimate moves by less than 0.5° |
| Recorded with a 3° rotation applied, no twist in the hand | hand twist 0 ± 1°; the applied rotation is walked back |
| 10° twist | change capped at 3° and flagged |
| Probe fit vs visible fit under heavy overlap | probe fit recovers the bias within 0.035 log error and beats the visible fit |
| Probes and visible flicks that disagree | those directions are left uncorrected |

`web/test/probe-task.test.mjs` drives the real `AimTask` headlessly. It checks
that the target hides within 60 ms of onset, that the probe ends at the first
stop and analyses correctly, and that clicks cannot hit a hidden target.

## Known limits

* All of this is tested against simulated players built on the same
  minimum-jerk model the detector assumes. The first real check: record a
  session with a known rotation applied and confirm the fit recovers it.
  Then re-calibrate with the new profile on and confirm the residual shrinks
  rather than flips.
* Hidden-target flicks may not behave exactly like visible ones. Players may
  aim short on purpose when they cannot see the target. The overall level
  cancels out because the geometric mean is preserved, but a direction-dependent
  part would not. The cross-check is the guard against this.
* The new rotation is not fed back into the gain fit's direction bins. It is at
  most 3°, about a seventh of one 22.5° bin.
* The gain engine scales each USB report, so a very uneven table can turn a
  flick's chord slightly. This is not modelled.
