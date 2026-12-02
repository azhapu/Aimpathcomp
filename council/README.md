# omnisens council: path-based measurement and corrections

Target project: https://github.com/zxpeng2007/omnisens (cloned locally to `_src/omnisens`, not committed).

## Key finding
omnisens's calibration (`web/js/analysis.js`, `analyzeTrial`) already measures the mouse path, not clicks:
it isolates the primary ballistic submovement and drops everything after it. The real defect is that a
correction starting >=60 ms before the primary ends merges with it, compressing measured error
(15% undershoot reads ~6%, 15% overshoot ~9%), which can bias the profile by direction.

## Stage 1 (5 advisors -> anonymized peer review -> chairman)
Council solution: occluded "probe" trials (~1 in 3). Target and scenery blank at live-detected movement onset,
endpoint = first stop, profile fitted from probes only. Visible trials are a per-direction cross-check;
directions where they disagree are reported unreliable and left uncorrected.

Other fixes endorsed: show the path and score HUD/A-B on 2D first-flick error instead of clicks; raw-trace
export with per-direction merge and rejection rates; harsher simulator plus a real-mouse known-gain recovery
test; fit lateral error (rotation); detect OS acceleration; optional vertical-correction cap for recoil control.
Suggested first step: raw-trace export, per-direction diagnostics, and a simulator case with
direction-dependent merges.

## Stage 2 (blind vote: user's solution vs council's, source hidden, order swapped between voters)
Result: 5-0 for the probe-trial solution. Every voter recommended borrowing the user's idea of using the
cursor position at a missed click as an extra endpoint check on visible trials. Two also wanted its
undershoot/overshoot symmetry acceptance test.
In `stage2-blind-ballot.md`, Proposal X is the user's solution and Proposal Y is the council's
(half the voters saw the reverse order).

Files: `stage1-question.md`, `stage1-advisor-responses.md` (A=Executor, B=Outsider, C=Contrarian,
D=Expansionist, E=First Principles), `stage1-peer-reviews.md`, `stage2-blind-ballot.md`.
