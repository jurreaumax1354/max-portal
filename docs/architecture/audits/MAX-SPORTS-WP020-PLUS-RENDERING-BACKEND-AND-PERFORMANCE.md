<!-- coderabbit-ai-generated:v1 -->

# WP020 · PLUS RENDERING BACKEND AND PERFORMANCE

**Measured CPU fallback; Unreal and GPU execution BLOCKED here.**

Preflight Ubuntu 26.04.1: 8.2 GiB memory, 59 GiB available disk, no /dev/dri or NVIDIA device. Searches for UnrealEditor, UnrealBuildTool, local engine files/installers, .uproject and cached packages found no usable engine or installer. Blender absent too. There is no authorized offline installation path in this checkout. No Epic download, terms acceptance, Unreal launch, Pixel Streaming or Unreal performance result. These are environment findings, not general minimum specifications.

Three.js scene projection plus CPU depth rasterization ran in the shared Linux Chromium 158. WebGL2 creation and WebGPU adapter probe both failed. No GPU evidence. Alternative actually demonstrated: local authenticated byte-range VP8 WebM playback for previously recorded scenes; no GPU needed for scene interaction on the CPU fallback. A future remote renderer would require separately authorized infrastructure, codecs and measured end-to-end latency. Recorded playback cannot supply arbitrary camera changes.

|Sport|Seconds|Draws|Draws/s|Median ms|P95 ms|Longest ms|Estimated missed slots|
|---|---:|---:|---:|---:|---:|---:|---:|
|nfl|22.07|713|32.27|30.8|35.0|115.9|731|
|nba|22.11|830|37.49|25.1|35.4|130.6|470|

1360×1040 desktop, half-speed single-shot Broadcast segments. Timestamp the final scene label draw. Sum max(0, round(interval_ms × .06) − 1) against 60 Hz. Estimated missed opportunities are not observed display drops. Raw timestamps in plus-sustained.json; short multi-camera results in plus-performance.json. Simulated context loss and recovery and 390×844 emulation passed. No hardware reset, long soak or physical-device verification.