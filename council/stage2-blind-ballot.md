## Background (neutral)

omnisens (MIT; code at /home/user/Aimpathcomp/_src/omnisens, read-only) gives a mouse a per-direction sensitivity table. A browser calibration tool runs a 3D flick task (centre target -> peripheral target -> centre ...) at the player's game sensitivity, measures how much each flick over/undershoots in each direction, fits a smooth robust Fourier bias curve (with evidence and replication gates, shrinkage, 70% strength, ±15% cap, geometric mean preserved) and turns it into gains applied by a USB adapter, Raw Accel or a Linux engine, for competitive games.

Today's measurement (web/js/analysis.js analyzeTrial): each trial is recorded from target spawn until a click lands on the target (missed clicks don't end it) or 3 s timeout. The path is resampled at 1 kHz, filtered (zero-phase 10 Hz), onset at 5% peak speed, and the end of the primary submovement is the first persisting velocity-reversal / re-acceleration / jerk / stop event after peak deceleration. ratio = primary displacement along the target axis / distance. Click position is not used for the bias; everything after the detected primary end is excluded.

Known defect: when a corrective movement starts >=60 ms before the primary ends, the two merge into one velocity profile and the detector cannot separate them: a 15% undershoot reads ~6%, a 15% overshoot ~9%. Merge frequency may vary by direction, producing direction-dependent bias — the worst error for a directional gain table. The 82 unit tests use simulated minimum-jerk flicks (the same shape the detector assumes). No real-player validation exists. Missed-click positions/times are currently unused except as a count. Lateral error is computed but unused.

## Fixes common to both proposals (NOT part of the choice)
Raw-trace export and per-direction merge/rejection-rate logging; enforce raw input / detect OS acceleration; score the HUD and A/B test on path-based first-flick 2D error, acquisition time and correction count rather than clicks; harsher simulator (direction-dependent merges, non-minimum-jerk corrections); real-mouse known-gain recovery test; record lateral error; optional cap on vertical correction to protect recoil control.

## Proposal X
**Path-based correction identification and exclusion**

Problem: a player's aim result is contaminated by the fixes they make after missing. If the system measures where the player finally ends up (or where they click), corrections made after a miss hide the error that the directional profile is supposed to correct.

Solution: measure the path the mouse takes, not the click, and explicitly identify which parts of the path are corrections so they never enter the results. The task stays as it is: normal visible targets, flick, correct, click.

- Treat each trial's trajectory as a sequence of movements. The original aiming movement is the first one; every movement that exists to fix a miss is a correction.
- Identify corrections from the path itself: a new movement that starts while or after the first one decelerates, and that heads toward the remaining error (back toward the target after an overshoot, or onward after an undershoot); a sharp change of direction or speed partway through the flick; and any movement that follows a missed click (a click away from the target marks the moment the player believed they had arrived, so the cursor position at that click is a direct readout of the original movement's endpoint, and everything after it is a correction).
- Where a correction overlaps the original movement, locate its start in the trajectory (the point where velocity or direction departs from the original movement's course) and cut there.
- Measure the over/undershoot from the original movement only. Trials where the correction cannot be told apart from the original movement are left out of the results instead of being guessed at.
- The directional profile is fitted from these correction-free measurements with the existing model, gates, shrinkage and caps.

Acceptance: in simulation with corrections overlapping the original movement by 0-150 ms, per-direction bias is recovered within 2% and undershoots and overshoots are measured symmetrically; on real hardware, an injected known gain error is recovered within its confidence interval.

## Proposal Y
**Occluded probe trials as the measuring instrument, visible trials as the cross-check**

Problem: when a corrective submovement starts before the primary flick ends, the two merge into one smooth velocity profile. Any after-the-fact attempt to split the trace (event detection or curve fitting) under-reads the primary's error, and under-reads undershoots more than overshoots. Merge rate varies by direction, so the result is a direction-dependent bias.

Solution: remove the cause rather than model it. Randomly interleave occluded "probe" trials among normal ones (about one in three). The target is visible through the reaction period; at movement onset, detected live with a causal filter on raw counts, the target and all position-informative scenery are blanked. Because visual feedback needs roughly 100 ms to steer a movement, blanking within ~20 ms of onset leaves nothing for a correction to act on. Blank latency is logged; trials blanked more than 40 ms after onset are rejected. The trial ends when speed stays below the stop threshold for 80 ms; the measurement is along-axis displacement at that stop divided by the required distance. Probes give no endpoint feedback, so they cause no within-session adaptation.

The directional profile is fitted from probes only with the existing robust Fourier model, gates, shrinkage and caps; overall open-loop undershoot cancels under geometric-mean normalisation.

Visible trials preserve game-like behaviour and serve as a safeguard: their path-based primary ratios are fitted with the same model and compared per direction. Their bias should be smaller but have the same sign; where the two curves disagree in sign beyond their confidence intervals, that direction is reported as unreliable and left uncorrected.

Acceptance: in simulation with direction-dependent overlap of 0-150 ms, per-direction bias is recovered within 2%; on real hardware, an injected known gain error is recovered within its confidence interval.
