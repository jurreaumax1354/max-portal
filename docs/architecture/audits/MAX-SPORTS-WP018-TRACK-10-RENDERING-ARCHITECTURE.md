<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 10 RENDERING ARCHITECTURE

Existing Pages Three.js 0.187.0 PerspectiveCamera and Vector3 project world coordinates to normalized device coordinates; Canvas2D rasterizes paths and shaded entities without GPU dependency. Positive y points up. NFL field 120 × 53.33 yards with end zones, lines, uprights and 11 slots per side. NBA hardwood 94 × 50 feet with lanes, baskets, arcs and 5 slots per side. Surfaces include depth faces; actors are sorted by camera view, with ground shadows, raised heads, limbs and ball elevation.

requestAnimationFrame advances a clamped relative clock. Cosine interpolation between adjacent states and an illustrative ball arc drive movement. Camera selection changes the projection independently of fingerprints. Native range seeking pauses, Play at the end restarts. Context failure displays unavailable. Stylized software graphics can overlap; no occlusion inference, photorealism, video decoding or camera calibration.