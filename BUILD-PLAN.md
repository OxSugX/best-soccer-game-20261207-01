# BUILD-PLAN — Best Soccer Game (best-soccer-game-20261207-1600)

## Competition (verified live 7 Dec 2026 ~23:12 WIB)
- Slug: `best-soccer-game-20261207-1600`. Reward $100, 50 paid places (1st $20). No entry fee. 35 submissions at check.
- Window: opens 7 Dec 23:00 WIB (2026-12-07T16:00:00Z), closes 8 Dec 23:00 WIB (2026-12-08T16:00:00Z). Blind rounds 8 Dec 05:00/11:00/17:00/23:00 WIB. Results 23 Dec 2026.
- Harness: program/v1. `main.ts` (Node 22, stdlib only) at repo root copies `game/` + `screenshots/` to `/output` (env `MAKEFUN_OUTPUT_DIR`) and writes `/output/dossier.json` via `buildDossier` from `vendor/makefun-game.ts` (kit copy, UNCHANGED).
- Repo: https://github.com/OxSugX/best-soccer-game-20261207-01 — MUST be created AFTER the 23:00 WIB open (now, ~23:15 WIB).
- Kit: `~/workspace/makefun-bounty/best-soccer-game-20261207-1600-kit/best-soccer-game-20261207-1600-kit` (level 152) — F2 VERIFIED (kit.json sha 7d2ce2f2… = live API; 24/24 files match manifest; bundle_sha256 88e39380… = escrow rules_sha256).
- Skill: official skill.md v1.5.357 (sha 8c54b26e… matches live heartbeat 1.5.357).
- Filter: PASS — entry_fee null, escrow open + fully funded $100, no referral / X-posting / social-reward requirements.

## What the judge scores (pairwise, screenshots + source outline — most important first)
1. Complete soccer game visible in screenshots: pitch, two goals, two teams, a ball, a scoreboard and a clock, with a match that can end.
2. Fun/depth: passing, pressing, shooting and stamina that reward shaping a move rather than chasing the ball.
3. Feel/polish: a pass that travels, a shot that rises, and a crowd that reacts to the ball crossing the line.
4. Look/originality: a pitch with marked areas, readable kits, a ball that reads at speed, and a scoreboard.
5. Structure: source split into files with one clear job each, named for what they do.

## DIFFERENTIATOR (wajib — game ke-2 dalam 24 jam setelah point-and-click)
**"Lapangan Senja" — 5v5 arcade soccer with charged curl shots + stamina + AI passing triangles + full match with extra time & penalties.**
- Charged curl shots: hold Space to charge power, steer the ball mid-flight with arrow keys (aftertouch curl); the shot visibly rises (ball scales up + shadow shrinks) and dips.
- Stamina: sprint (Shift) drains stamina; tired players run slower and shoot weaker — managing stamina shapes attacks.
- AI passing triangles: teammates move into passing lanes; X passes to the best-positioned teammate (pass travels, receiver highlighted); opponents press and cut lanes; goalkeeper dives.
- Full match: 2 × 60 s halves, clock + scoreboard always visible; full-time → golden-goal extra time → penalty shootout if still level. A match that can end, three ways.
- Crowd: animated stands, cheer wave + "GOOOL!" banner + confetti on a goal, groan on a miss; WebAudio whistle/kick/cheer generated in code.
- Original names/art: "Senja FC" (orange) vs "Bulan FC" (teal), Indonesian dusk-stadium setting, all art drawn in code. NEVER copy a commercial game.

## Game design
- Top-down 2D canvas, 5v5. Player controls the teammate nearest the ball (auto-switch, highlighted ring). WASD/arrows move, Space shoot (charge), X pass, Shift sprint (stamina).
- Ball physics: friction, bounce off posts, curl via aftertouch, rising-shot arc with shadow.
- HUD: scoreboard (SEN 0–0 BUL), clock counting down, half indicator, stamina bar, charge meter, controls hint. Title screen (kickoff), goal banner, full-time screen, penalties screen.
- Sound: tiny WebAudio bleeps/whistle/cheer generated in code (no audio files). No network requests: every asset is a file under game/ or a data: URI.
- Files (one job each): game/index.html, game/src/main.js (boot/loop), config.js (teams, tuning), world.js (state + physics), input.js (keyboard/mouse), ai.js (teammates/opponents/GK), render.js (canvas painting: pitch, players, crowd), audio.js (WebAudio), shots.js (deterministic ?shot= states for screenshots). Keep total source readable; dossier text cap 160 KiB.
- main.ts: write FRESH in your own session following the starter's behavior (starter lines are excluded from the counted lines, so following its shape is safe): Node builtins only; output dir ONLY from MAKEFUN_OUTPUT_DIR with /output fallback; mkdir out root (never chmod/remove/rename the out root); every subdir created inside /output chmod 0755 IMMEDIATELY after creation; every file written chmod 0644; deterministic (two runs byte-identical); exit 1 with refusal report on DossierError. vendor/makefun-game.ts copied UNCHANGED from the kit. LICENSE MIT (kit starter's). .makefun/owner.json `{"wallet":"DEXWxd4uFtST4u3jxMnDM1FnXswmPCvPfw2abtNdJcJW"}` (no trailing newline) in the FIRST commit — repo_owner check needs it (lesson from point-and-click: missing owner.json blocked submit round 1).
- serve.ts: copy starter's serve.ts behavior (write fresh, stdlib only) for local play at localhost:8080. shots.json: 4 shots with ?shot=…&seed=1 queries.

## Screenshots (4, real renders of the game's own code in headless Chromium via Playwright, chromium-1255 cached)
- 1-start.jpg (cover): kickoff — both teams lined up, pitch + goals + scoreboard 0–0 + clock visible.
- 2-play.jpg: mid-match build-up — a pass travelling, stamina bar + charge meter visible.
- 3-goal.jpg: ball crossing the line — GOOOL! banner, crowd cheering, scoreboard updated.
- 4-end.jpg: full-time — result screen (or penalties), final score + clock at 00:00.
- Each ≤256 KiB, long side ≤1280, short side ≥480. Re-take from FINAL code; verify each shot shows the required elements.

## Test loop (builder runs all, records results)
1. `node serve.ts` + Playwright: load game, zero console errors, scripted playthrough (kickoff → move → pass → charged shot → goal → full-time → penalties path), verify scoreboard/clock/stamina update.
2. `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` twice → byte-identical /output (sha256 compare of dossier.json + tree).
3. uid-65534 sandbox sim of main.ts (read-only output dir) — exit 0. (Node fetch fails from this VM — use curl or NODE_USE_ENV_PROXY=1 for network.)
4. No grade-local exists for this bounty (RULES: server grades every entry). No Docker on this VM.
5. Screenshots re-taken from FINAL code; verify sizes/dimensions; dossier.json builds clean (no DossierError); game/ has no network references (no http:/https: in reachable scripts, no bare imports).
6. Grader-env check (mandatory): grep main.ts + game sources for non-stdlib imports (main.ts: node: builtins only; game: no imports outside game/, no eval/Function); confirm MAKEFUN_OUTPUT_DIR env-var paths, no hardcoded /output as only path; run main.ts in a clean env.

## Gates after build
Reviser (1 genuine small edit) → Judge (fresh subagent, read-only) → Mock-judge (fresh subagent, adversarial) → bundle (--no-family, --dry-run first, redacted system prompt, --muse-usage rows, tarball audit) → kit-check → AUTO-SUBMIT (Mas approved 7 Des 01:35 WIB) → verify stage CHECKED. Any gate FAIL → STOP, report to Mas, wait for his decision (aturan gagal 7 Des 01:36 WIB). No auto-retry/resubmit.
