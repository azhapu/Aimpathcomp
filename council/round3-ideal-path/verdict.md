# Round 3 verdict: "draw a perfect path to the target and compare"

## Where the council agrees
- The engine decides what can be fixed: a scalar gain per direction plus ONE global rotation. Heading error that varies by direction cannot be corrected (Raw Accel has no per-direction rotation either); it is displayed, never fitted, and labelled "can't be corrected (your hand)".
- Natural arc curvature must never be "fixed"; measure in mouse-count space, never screen pixels.
- Rotation goes through the same kind of gates as gain (evidence, split-half, >= ~1.5°, small cap). Missed clicks: cross-check only. Probe trials for extent stay first; simulator recovery tests before features.

## Where it clashed
- Heading window: first 100-150 ms (Expansionist), onset-to-peak chord (Executor), 20-60% displacement band (Outsider), onset-to-first-stop chord on probes (Contrarian, First Principles). 4 of 5 reviewers backed the probe chord: early heading is mostly arc curvature. **Probe endpoint chord wins.**
- Fitting rotation now from visible early heading: rejected (curvature, truncated by the 30° rejection, noisy).
- Per-direction 2x2 gain: out of scope (engine/firmware work, no Raw Accel support).

## Blind spots caught in review
30° rejection truncates heading; fast visuomotor adaptation (apply rotation only between sessions); "play-it-safe" undershoot means first stop != intended endpoint; nobody verifies the fix after adaptation; known-rotation real-mouse check; ROTATION_LIMIT is ±45° so the ±3° cap needs its own clamp; per-report gain quantization; global mean = mean of per-direction means; grip changes look like rotation -> two sessions must agree.

## Recommendation / build order
1. Simulator tests. 2. Probe trials for extent. 3. Probe-chord heading (diagnostic). 4. One gated global rotation, applied only after two sessions agree. 5. Missed-click cross-check.
UI: per-flick replay of ideal line vs actual path as hero view; per-direction arrows greyed where uncorrectable plus a rotation tick; credit omnisens in footer and About; icon = crosshair with one longer arrow.
