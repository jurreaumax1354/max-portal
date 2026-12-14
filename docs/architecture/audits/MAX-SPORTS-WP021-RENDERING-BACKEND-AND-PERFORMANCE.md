<!-- coderabbit-ai-generated:v1 -->

# WP021 · Rendering Backend And Performance

| League | WP020-PLUS draws/s | WP021 draws/s | Frames / seconds | Median ms | p95 ms | Max ms | Estimated missed 60 Hz slots |
|---|---:|---:|---|---:|---:|---:|---:|
| NFL | 32.27 | 27.63 | 611 / 22.08 | 35.0 | 48.3 | 122.6 | 694 |
| NBA | 37.49 | 35.80 | 791 / 22.07 | 26.5 | 37.1 | 129.7 | 701 |

Shared Linux Chromium 158, CPU mesh backend at 1152×624, half-speed play, 1360×1040 desktop viewport; 390×844 mobile emulation verified separately. The room browser test samples the completed canvas text composite. Cadence counts intervals between draws; estimated delays relative to a 60 Hz reference are not hardware counters. Both final runs were slower than PLUS. This is a comparison across sessions, not an isolated causal performance test. Large tail delays remain. Raw samples in wp021-sustained.json, four camera probes per sport in wp021-cameras.json. Simulated context loss and recovery passed. No physical mobile or hardware-accelerated verification.

Separate offline pass: 144 frames in 40.23 s including build, mesh extraction, tracing and encoding. 24 fps encoded playback is not generation speed. See engine investigation.
