# Credits

Aimpath is a fork of **omnisens** by zxpeng2007,
https://github.com/zxpeng2007/omnisens, imported unchanged at commit
`a3dad3488a8f4b4d491b3681eff736b70167ec6b` (see the first import commit in this
repository) under the MIT licence in [LICENSE](LICENSE).

## From omnisens (used as is or lightly edited)

* The flick task (`web/js/aim-task.js`), raw-input capture, game sensitivity
  maths and schedules.
* The primary-submovement segmentation and the robust directional fit with its
  evidence gate, replication check, shrinkage, bootstrap and caps
  (`web/js/analysis.js`).
* The USB adapter firmware (`firmware/`), the WebHID protocol, the desktop app
  (`desktop/`) and the Raw Accel integration. These keep the omnisens name:
  the adapter identifies itself as omnisens on USB.
* The web app's structure, views, charts and most of its text.

## Added in Aimpath

* Hidden-target (probe) flicks: live onset detection, blanking and first-stop
  end (`aim-task.js`), probe scheduling (`schedule.js`) and probe analysis
  (`analysis.js`).
* Comparison with the perfect path: chord heading, early heading, curvature and
  missed-click readout per flick; the gated grip-angle rotation (`fitRotation`,
  `rotationConfirmed`); the per-direction probe/visible cross-check; path
  diagnostics.
* The results path view (`web/js/path-view.js`), the new look and the icon
  (`web/assets/icon.svg`).
* The simulated player and tests in `web/test/sim.mjs`, `path.test.mjs`,
  `path-view.test.mjs` and `probe-task.test.mjs`.
* The design reviews in [council/](council/).

## Inspiration

* Corsair PureVector (the idea of a flick-calibrated per-direction profile).
* Meyer, Abrams, Kornblum, Wright & Smith (1988); Elliott et al. (2010) on the
  two-component model of goal-directed aiming; Roberts, Burkitt & Elliott
  (2024); and the use of hidden targets in motor-control experiments.
* Raw Accel, hid-remapper, Pico-PIO-USB and TinyUSB, via omnisens.
