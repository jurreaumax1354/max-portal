<!-- coderabbit-ai-generated:v1 -->

# MAX World playable slice

The Marketplace now exposes an opt-in directory at `/world`, with `/world/chess` and `/world/signal-garden` as independent district addresses. The existing category routes and `/max-chess` remain available. The initial directory loads before the 3D plaza module; the user may enter a district from the directory without WebGL.

The plaza has a Three.js scene with clickable district objects, orbit and directional controls. The `WorldExperience` shell owns the route and retains the camera position and orbit target while navigating among world routes. When a district closes, it restores the previous viewpoint and returns focus to its directory button. Browser Back uses the same shell. A direct district link starts from the default plaza position when returning. Motion between viewpoints is immediate; the existing chess scene honors the reduced-motion preference.

`districts.ts` declares public, bundled destination identities and labels. Chess uses the existing chess.js local game, animated board, and accessible 2D fallback. In the world district the optional staff HUD sharing control is hidden. Signal Garden has its own renderer, geometry, three viewpoints and three beacon actions. Scene picking and the DOM buttons update the same beacon state. Garden actions are synthetic and local to the mounted world shell.

Plaza and garden mount on demand and dispose of their geometry, materials, textures, event handlers and renderers when unloaded. WebGL initialization failure or context loss leaves the destination list or garden controls available and provides a retry. The shell, chess and garden do not use a destination ID as an authorization token. Marketplace Worker identity, catalog, checkout, settlement and delivery are unchanged.

## Local verification

From the repository root, run `npm run build:marketplace`, `npm test -w @max/marketplace`, and `npm run test:e2e:marketplace`. For the native acceptance case, use a WebGL2-capable browser and run `REQUIRE_WEBGL2=1 npm run test:e2e:marketplace -- tests/playwright/marketplace/immersive-native.spec.ts`. The acceptance test requires a working WebGL2 context and checks canvas hotspots, a chess move and animation, plaza pose restoration, and the garden beacon. It intentionally fails when the required context cannot be allocated. The normal suite skips this separately gated case unless the environment variable is set.

The shared cloud Chromium in the current sandbox could not allocate WebGL2. The implementation and fallback paths have been exercised locally, but the real GPU journey, device performance, manual screen-reader review and native acceptance remain outstanding. See the task's founder acceptance report for the observed checks and targets.
