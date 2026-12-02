## The project

omnisens (MIT, cloned read-only at /home/user/Aimpathcomp/_src/omnisens) is per-direction mouse sensitivity for any mouse, an open take on Corsair's PureVector. A browser calibration tool (web/js/) runs a SpiderShot-style 3D flick task at the player's real game sensitivity, measures how much they over/undershoot when flicking in each direction, fits a smooth directional-bias curve, and turns it into a gain table (8-16 directions). The table is applied by a USB adapter (RP2040 firmware), by Raw Accel on Windows, or by a Linux input engine. Status per README: core logic unit-tested against simulated players; nobody has validated it with a real mouse in a real game yet.

## The user's complaint and proposed solution (verbatim intent)

"The issue with this software is that it tracks clicks, not the path the mouse takes. I want it to focus on the path instead, so it bypasses corrections made by the user after missing. I'd also like it to identify when a movement is a correction and not add that into the results."

## What the code actually does today (verified by reading it)

- Recording (web/js/aim-task.js): each trial records raw counts with timestamps from target spawn until the target is hit (click inside the target) or a 3000 ms timeout. Missed clicks do not end the trial; they only increment `clicks`.
- Measurement (web/js/analysis.js, analyzeTrial): already path-based. Resample to 1 kHz, zero-phase 10 Hz Butterworth, onset at 5% of the primary peak speed (primary peak = first local speed max >= 50% of trial max). The end of the primary submovement is the first persisting event after peak deceleration: velocity reversal (40 ms), re-acceleration (12 ms), jerk sign change (12 ms), or stop (40 ms) — Meyer 1988 / Roberts 2024. ratio = primary displacement along the onset->target axis / remaining distance at onset. Everything after the primary end (i.e. corrective submovements) is excluded from the ratio. Click position is never used for the bias.
- Rejections: reaction time <100 or >1000 ms, initial direction >30 deg off, primary <40 or >600 ms, ratio outside 0.5-2.0, mouse lifted mid-flick, already moving at spawn.
- Fit: robust M-estimate (Huber->Tukey) of ln(ratio) = mu + beta*ln(D/Dbar) + gamma*[return flick] + Fourier harmonics {1,2,3}; robust BIC; Wald/Hotelling evidence gate (p<0.01) + split-half replication gate; James-Stein shrinkage; 70% strength; +-15% cap per calibration; geometric mean preserved; 200 bootstrap CIs.
- KNOWN WEAKNESS documented by the authors: when the correction starts >=60 ms before the primary ends, the two submovements merge into one velocity profile and the event detector cannot split them. A 15% undershoot then reads as ~6% and a 15% overshoot as ~9% — compressed and asymmetric (undershoots more compressed than overshoots), so directions where the user undershoots are systematically under-corrected. "Refine" passes are relied on to converge.
- The lateral (perpendicular) error of the primary is computed but unused; the firmware supports a rotation term the tool never fits.
- Blind A/B verify (web/js/ab-test.js): "first-flick accuracy" = along-axis primary error within target radius (ignores lateral error); plus click-based "time to hit" and "click accuracy" (hits/shots).
- Per-round HUD feedback shows hit rate and click accuracy only.
- 82 node unit tests pass, using simulated minimum-jerk flicks with configurable correction overlap.

## The question for the council

1. Evaluate the user's proposed solution in light of what the code actually does. What, concretely, should "focus on the path and exclude corrections" mean for this codebase?
2. Propose your own solution to the underlying problem (measuring true directional over/undershoot without corrections contaminating it) — it may build on, replace, or reframe the user's.
3. Propose a few OTHER fixes or improvements worth making to this software (accuracy of measurement, robustness, UX, validation, anything).

Stakes: the output is a sensitivity profile players apply in competitive games. A wrong profile degrades aim; a measurement method that is biased in a direction-dependent way produces exactly the wrong kind of correction. Changes should be implementable in this JS codebase and testable with its simulation harness.

You may skim the code under /home/user/Aimpathcomp/_src/omnisens (web/js/analysis.js, aim-task.js, ab-test.js, docs/ALGORITHM.md) if useful, but keep it brief and do NOT modify any files.
