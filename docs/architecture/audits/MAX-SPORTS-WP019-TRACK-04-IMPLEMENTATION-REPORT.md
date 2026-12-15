<!-- coderabbit-ai-generated:v1 -->

# WP019 · TRACK 04 IMPLEMENTATION REPORT

## Simulation · PARTIAL PASS

Local synthetic implementation only. No real-data or operational acceptance.

Code: `qualification/trajectory.ts → twins/blocks.ts`. Local services are in apps/worker/src, research modules in services/sports-data, and Broadcast in apps/pages/src/pages/sports.

opponent-pairs-v1 uses the first pair of the 256 seeded whole-game draws. At each period, one source supplies points and concessions together. Alternate sources, optionally flipping at P3. Retain unit, rival, cluster, event, offset, packet and run digest. Seed 42 NFL changes from 10:10 to 17:27 when the order flips.

**Acceptance basis.** Branch preserves first two steps, changes P3 and replays identically. Removing the only documented home unit leaves insufficient support.

**Limit.** A paired period is not a full drive simulator. No observed replacement unit exists. Do not infer substitution effects; obtain comparable reserve units and validate transition timing.