<!-- coderabbit-ai-generated:v1 -->

# WP020 · TRACK 10 RENDERING BACKEND AND PERFORMANCE REPORT

**PARTIAL PASS overall · synthetic browser study**

Shared Linux Chromium 158, four logical processors, desktop viewport 1360×1040. WebGL2 context unavailable; WebGPU API exposed but no adapter returned. Three.js scene with CPU mesh rasterization was the only verified path. Existing WebGL2 path remains unverified. No hardware acceleration claim.

|Sport|Camera|Samples|Draws/s|Median ms|P95 ms|Estimated missed 60 Hz slots|
|---|---|---:|---:|---:|---:|---:|
|nfl|Broadcast|60|31.0|31.1|40.8|61|
|nfl|Wide|73|37.2|26.7|30.3|72|
|nfl|Replay|60|30.6|31.9|37.9|61|
|nfl|Player|77|39.2|24.6|34.4|33|
|nba|Broadcast|80|42.0|23.6|28.2|9|
|nba|Wide|97|51.8|18.3|25.6|7|
|nba|Replay|53|27.0|35.6|48.9|58|
|nba|Player|60|30.8|29.6|53.2|64|

wp020-performance.json contains device probes and timestamps. At 0.5× playback sample final canvas text draws over approximately 1.7 seconds per camera after warm-up. Intervals measure completed scene updates, not GPU presentation. Sum max(0, round(interval × 60 / 1000) − 1) for an estimate of missed slots. The counter now excludes callbacks without a draw. This is a short run, not a sustained 60 Hz result. Simulated context loss, unavailable UI and recovery to populated canvas passed; real GPU reset and physical phone thermals remain untested.