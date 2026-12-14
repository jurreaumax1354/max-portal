<!-- coderabbit-ai-generated:v1 -->

# WP019 · TRACK 10 RENDERING ARCHITECTURE

Three.js scene hierarchy: hip/knee, arm/elbow, torso/head, raised digits, sport-specific gear and ball meshes. Perspective camera and ray-mapped ground, projected goal structures and procedural spectator tiers. WebGL2 with MeshStandardMaterial and hemisphere/directional lighting is preferred. Shared Chromium returned no WebGL2 context. Tested fallback projects the same indexed geometry into a depth buffer and interpolates directional vertex lighting; Canvas composites that layer with the cached venue, contact-shadow approximations and optional paths. This is not physically based stadium illumination.

## Visual acceptance against the supplied broadcast-style description

No image or reference footage was supplied. Assessment is qualitative against the written standard.

|Criterion|Evidence and result|
|---|---|
|1 NFL|Running 22-slot scene, wp019-nfl.png|
|2 NBA|Running ten-slot court, wp019-nba.png|
|3 Lifelike anatomy|PARTIAL: player closeups show articulated but stylized models, simplified faces, hands and gait|
|4 Venue, materials, lighting|PARTIAL: marked turf and hardwood, goals, spectators and shadows; flat stands, no realistic indirect light, cloth physics or full occlusion|
|5 Animation and tactics|Both WebMs show running poses, trails, dashes and illustrative zones|
|6 Cameras|Broadcast, sideline, player, end zone/baseline and overhead in recordings|
|7 Inspection|Home slot 3 selected in both player PNGs; slot, not real player tracking|
|8 Replay|Simulation videos and reconstructed historical mobile seek screenshots|
|9 Responsive|1360×1040 and 390×844 viewports; no physical phone test|
|10 Performance and recovery|Short 60 callbacks/s readings in both initial scenes, not sustained GPU performance. Context-loss event injected, Recover remounted nonempty canvas. No hardware reset tested.|
|11 Actual captures|14 screenshots and two 1152×624 VP8 canvas recordings. NFL 7.881 s / 186 distinct decoded frames; NBA 8.097 s / 187. Recordings capture the scene, not surrounding controls or real video.|
|12 Comparison|Substantial improvement over markers; visible geometry and camera function meet prototype requirements. Not comparable to lifelike broadcast assets. **PARTIAL PASS**.|

Next: original detailed skinned anatomy, motion blending, ground contact, arena depth and shadows, then measured frame pacing on GPU/mobile targets and visual review against an approved shot list.