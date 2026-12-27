<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS WP011 · Premium experience completion

**Status:** Requirements recorded. The current candidate is partial; commercial release remains **NO-GO**. This is part of WP011. The [Phase 2 evidence register](MAX-CHESS-PHASE-2.md) and its native, hosted, data and independent acceptance gates remain in force. The [analysis contract](MAX-CHESS-ANALYSIS.md) still governs positions and analytical claims.

## P1 · Tournament boards and collections

Ship a premium 2D board and an interactive native 3D board. The 2D board is a first-class choice and the accessible option if 3D is unavailable. Both show the same position, side to move and applicable legal destinations. The software 3D option must identify its renderer. Fallback must keep the current position, move list and working controls in the upgraded Arena.

- Provide six original MAX piece collections: **Classic Staunton, Tournament, Luxury Wood, Marble, Modern and Artistic**. Each needs clear silhouettes for all six piece types, distinction between sides, stable proportions and readable pieces from each supported camera angle. A material change alone does not demonstrate a separate collection. Reuse and refine the existing MAX geometry and materials where they meet the brief.
- Provide **tournament wood, walnut, marble, slate and configurable finishes**. Players can choose boards and pieces independently, adjust supported colours, change or hide coordinates and reset to a readable default. Check contrast and piece recognition across offered combinations and in both views. Keep asset and recipe provenance with the release. Treat Lichess and the supplied set references as quality references; create original MAX artwork and assets.
- Qualify geometry, materials, shadows, lighting and move animation. Rotation, board flip, zoom, perspective, camera reset, full-screen entry and exit must work with the relevant pointer, touch and keyboard controls. Selection, legal targets, last move and check need readable cues beyond colour. Test reduced motion and keyboard focus, including after exiting full screen.
- Demonstrate legal moves and illegal move rejection, captures, castling, en passant and underpromotion in the applicable 2D and native 3D cases. Animation must settle to the recorded position after fast stepping, undo in local practice, or a renderer interruption. Record successful fallback and recovery separately from native rendering quality.

## P2 · Three presentations, one match

Use the established game and replay paths. Match identity, initial position, ordered moves, side to move and result have one source of truth for the active match. Where available, the match authority also owns clock state and time control. A view switch must preserve match identity, position, history and clocks. An offline game keeps its documented recovery boundary. Hosted matches require the authorized match service and its reconnect rules.

| Mode | Required experience | Acceptance journey |
| --- | --- | --- |
| **Tournament** | Premium board and pieces, clocks and increment, player panels, authoritative ratings where available, side to move, time control, event and round information, result and match record. | Play and recover a timed match, including flag fall, move ordering and result. Verify that UI refresh and view switches do not pause or reset a live clock. Check the bracket or standings against the recorded result. Label an unverified or unavailable identity or rating. |
| **Analysis** | Interactive 3D and 2D inspection, legal variations, engine lines, evaluations and explanations. Show the position, source and engine settings. Distinguish Stockfish, MAX-QGA research and heuristic commentary. | Open the same match at a recorded ply, inspect it, branch into a legal variation and return to the match. Compare replayed moves and FENs with the record. A stale analysis response or failed provider must not replace the current result or match state. |
| **Cinematic** | Replay timeline, play, pause, seek and replay speed; composed camera paths, lighting and piece motion for capture and video production. | Play and seek through the same match, including a special move. Verify that the rendered position, move caption and camera cut agree at each recorded ply. Camera cuts, replay speeds and video capture cannot write moves, results or clock changes to the live match. |

Verify all three modes from the dedicated Arena and its Globe entry. Marketplace must link to the unified experience and describe the actual delivery environment. Do not expose a legacy board or unsupported mode as the fallback. Treat analyses and replay branches as read-only relative to the live match.

## P3 · Calibrated playing spectrum

These are training and playing tiers. They confer no official rating, title or player identity.

| Tier | Instruction and training | Assessment focus |
| --- | --- | --- |
| **Beginner** | Rules, guided play, legal moves and basic tactics | Finish guided games with decreasing assistance; recognize basic threats and mates. |
| **Novice** | Opening principles, development and simple combinations | Demonstrate safe development, basic tactics and simple conversions in unfamiliar positions. |
| **Intermediate** | Strategy, positional play, calculation and planning | Choose and explain plausible plans; calculate relevant replies under a time budget. |
| **Advanced** | Deep combinations, positional evaluation and endgames | Compare lines accurately and convert or defend technical endgames. |
| **Expert** | Complex analysis, competitive preparation and training | Show consistent decisions across unfamiliar positions, time controls and opponent styles. |
| **Master** | Opening preparation, precision and tournament play | Validate opening preparation and accurate play in recorded competitive exercises. |
| **Grandmaster** | Elite preparation, deep analysis and professional competition | Test advanced preparation and decisions on independently reviewed elite material. |
| **World-class** | Top-level engine-supported research, elite opposition and preparation | Reproduce research lines and evaluate decisions against a qualified elite benchmark. |

For each tier, version the training material, opponent configuration, objective scoring rubric, promotion and reassessment criteria. Run an independent calibration against held-out, provenance-recorded positions and games spanning openings, tactics, strategy and endgames at representative time controls. Separate guided scores from unassisted performance. Report attempts and sample coverage, accuracy, time, difficulty ordering across adjacent tiers, uncertainty and cases where evidence is insufficient. Require evidence that training improvement transfers to unfamiliar positions. Avoid publishing Elo, official titles or claims of elite strength without a validated basis. MY GM JOURNEY must retain evidence for progress and present internal progress separately from any authorized external rating. The local MAX Practice depth selector and Stockfish analysis do not qualify the eight opponent levels or establish recovery of the original MAX competitive engine.

## P4 · Elite rendering and video benchmark

Qualify on an authorized, physical desktop and mobile device matrix with native WebGL2; record the device, operating system, browser, GPU, driver and resolution. Freeze the candidate revision, build, asset versions, camera and visual settings, exact PGN/FEN fixtures, interaction script and performance budgets before a scored run. Define numerical targets for each supported device class: active-motion frame time (including p95), dropped frames, input-to-visible response, time to interactive, peak memory and memory after repeated mounts. The qualification owner must approve those limits before results are scored. Averages alone cannot close the gate.

1. **Interactive path.** Record cold start, three consecutive opening and play runs per target, board and collection changes, camera controls and full screen, a sustained timed game with transitions, analysis line switching, then repeat replay and teardown. Log rendering timings and measure the app with and without capture. Test context loss, retry, restored play and reduced motion. Use the existing [native spatial](../../tests/playwright/marketplace/max-chess-spatial.spec.ts) and [visual system](../../tests/playwright/marketplace/max-chess-visual-system.spec.ts) tests as starting points. A skipped native case remains open.
2. **Visual review.** Retain labelled native stills of every required collection and finish at baseline and representative mixed combinations. Inspect recognition, contrast, perspective distortion, framing, surface roughness, shadows, marker legibility, highlights, camera jitter and piece motion. Have an independent reviewer compare the same framing and actions against a versioned professional 3D chess reference at equivalent viewport and playback settings. Record rubric scores and defects; references guide quality, not asset reuse.
3. **Video proof.** Deliver an uninterrupted native gameplay clip and a rendered Cinematic replay of the same known match with documented resolution, codec, output cadence and duration. Include board orientation, a move and capture, a special move, a camera change, pause/seek and return. Match video timestamps and SAN captions to a ply/FEN timeline. Retain frame counts, dropped or duplicated frames, representative stills and the exact reproduction steps. Report encoder output separately from interactive render speed. Use only authorized media and label recorded, synthetic and live material accurately; a demo clip is not evidence of live video.
4. **Evidence and decision.** Archive benchmark inputs, raw timing and recovery logs, captures, media provenance and reviewer decision tied to the candidate. Keep native WebGL2, software 3D, 2D and encoded video results separate. A software Preview can verify navigation and state but cannot close the native or independent visual gates.

## P5 · Complete product and service boundaries

Tournament, Analysis and Cinematic are presentations within the same MAX-CHESS product. Completion also requires reachable and tested journeys for human and computer opposition, tournaments, match records and replay, training, chess intelligence, research and MY GM JOURNEY.

- Verify match and tournament authority for clocks, records, brackets and standings. Check recovery using real, authorized account integration before advertising hosted access.
- Show which analyses and explanations are verified and which are research hypotheses. Qualify the original MAX opponent and authoritative MAX-QGA with provenance and independent tests. Stockfish and the reconstructed research workbook may be described within their verified scope. Archetypes, hidden logic and cognitive or behavioural interpretations need documented methodology and limitations; protect player data and distinguish observations from inference.
- Use existing governed links to BEEMAX, ICVs, MAX-SIM, MAX-SPORTS and Marketplace where qualified. Capture request, authorization, response and evidence for the claimed integration. Absent service authority or evidence leaves that claim open. Keep public Marketplace presentation and private Portal controls separate.

## Starting evidence and open decisions

| Gate | Candidate evidence | Required to close |
| --- | --- | --- |
| **P1 · Boards and collections** | Original presets, 2D/vector and software 3D play verified locally. Existing looks use five procedural collection recipes and three board finishes. | Design and hardware QA: inventory against every required collection and finish; qualify native visuals and accessibility, configurable appearances and full screen. |
| **P2 · Presentation modes** | Unified Arena, navigation, local matches, analysis and replay exercised separately; local Stockfish variation viewed without writing to the game. | Game owners and QA: demonstrate timed match authority, all three presentation journeys, state parity, match lifecycle and hosted recovery. |
| **P3 · Playing spectrum** | Local practice and learning surfaces. No qualifying calibration. | Chess qualification lead: prepare versioned training, opponent and assessment packages and independently validate them. |
| **P4 · Rendering and video** | Software 3D Preview and screenshots. Native WebGL2 blocked on the available runner. | Hardware QA and independent visual reviewer: freeze targets, run physical native matrix and benchmark, retain clip and performance evidence and sign off. |
| **P5 · Product and services** | Local Stockfish, local BEEMAX guide, reconstructed MAX-QGA workbook and Marketplace route. | Engine and research owners: supply original source and qualifying evidence. Service owners: verify hosted account and authorized integrations. Independent Marketplace review remains open. |

The last local WP011 qualification recorded 203 Marketplace tests, two passing builds and shared Preview on software 3D. Those results cover the previous candidate and tested paths. Closing the new gates requires the evidence above and an independent release decision.
