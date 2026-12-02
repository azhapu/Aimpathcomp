## Background

omnisens (MIT; read-only copy at /home/user/Aimpathcomp/_src/omnisens) gives a mouse a per-direction sensitivity table, an open take on Corsair's PureVector. A browser calibration tool runs a 3D flick task (centre target -> peripheral -> centre ...) at the player's game sensitivity, measures per-direction over/undershoot, fits a robust Fourier bias curve (evidence + split-half replication gates, shrinkage, 70% strength, ±15% cap, geometric mean preserved), and produces a gain table applied by a USB adapter, Raw Accel or a Linux engine. The gain engine scales each report's motion vector by g(theta) — a scalar, so it changes how far, not which way — and optionally applies a single global rotation (rotationCdeg) that the calibration never fits. Raw Accel on Windows supports only 4 directions and has no per-direction rotation.

Today's measurement (web/js/analysis.js analyzeTrial): path-based. It draws the ideal straight line from the aim position at movement onset to the target (unit vector ux,uy), finds the end of the primary submovement by velocity events, and uses ratio = along-line displacement / distance. Lateral (perpendicular) displacement at the primary end is computed but discarded. Initial heading 100 ms after onset is used only to reject flicks >30° off. Clicks only end the recording; missed-click positions are unused.

Known defect: corrections starting >=60 ms before the primary ends merge with it, so the error is compressed (15% undershoot reads ~6%, overshoot ~9%), possibly differently per direction.

## Previous council decisions
1. Earlier council (5-0 in a blind vote): measure extent with occluded "probe" trials (~1 in 3; target and scenery blank at live-detected onset; endpoint = first stop; fit from probes; visible trials as a per-direction cross-check, unreliable directions left uncorrected). Borrow: missed-click cursor position as an extra endpoint check on visible trials.
2. Endorsed side fixes: path-based HUD/A-B scoring, raw-trace export, per-direction merge/rejection rates, harsher simulator, real-mouse known-gain test, OS-acceleration detection, optional vertical cap.

## New proposal to evaluate (from the project owner)
"Draw a perfect path from the user's mouse location to the target, then see how different the actual path is and what needs to be fixed."

Proposed integration (3-part plan):
 1. Probe trials for extent error (as decided).
 2. Ideal-path heading error: on every flick (probe or visible), compare the actual path to the ideal straight line over the first ~100-150 ms after onset — before any visually driven correction can begin — giving a correction-free per-direction angular error. Fit it per direction and drive a rotation correction.
 3. Missed-click endpoint as a cross-check on visible trials.
 On probe trials (no corrections at all), the full actual-vs-ideal path comparison is clean end to end (extent, heading, curvature).
 Caveats raised so far: a gain table cannot straighten curved (arc-shaped) hand paths, so natural curvature must be ignored, not "fixed"; whole-path comparison on visible trials still contains corrections.

## The question
1. Is the ideal-path comparison a sound addition? What exactly should be compared, over what window, and what can the output stage actually correct (the engine has scalar per-direction gain + one global rotation)?
2. Should the 3-part plan be built as stated, modified, or re-ordered? What is the right build order for a first implementation in this JS codebase, testable with its simulation harness (node --test)?
3. Any risks or additional fixes.
The owner also wants a new UI and a new icon for the fork (with credit to omnisens). Keep focus on the measurement question; brief UI suggestions are welcome.
