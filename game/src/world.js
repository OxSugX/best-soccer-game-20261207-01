// Lapangan Senja — the match itself: players, ball physics, the clock, goals,
// halves, golden-goal extra time and the penalty shootout. No drawing here;
// render.js paints whatever this state holds. Deterministic for a fixed seed.
import { BALL, FORMATION, GOAL, MATCH, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_HALF = 2;
export const EVENT_OVER = 4;
export const EVENT_KICK = 8;
export const EVENT_PASS = 16;
export const EVENT_SAVE = 32;
export const EVENT_WHISTLE = 64;
export const EVENT_PENALTY_GOAL = 128;

/** A tiny seeded generator (mulberry32) so ?seed=N replays the same match. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) { return min + this.next() * (max - min); },
    pick(list) { return list[Math.floor(this.next() * list.length)]; },
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

/** Where a formation slot stands, given which way its team attacks (+1 right, -1 left). */
function slotPosition(slot, attackDir) {
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const fx = attackDir > 0 ? slot.x : 1 - slot.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + slot.y * PITCH.height, cx, cy };
}

function makePlayer(teamKey, index, attackDir, rnd) {
  const slot = FORMATION[index];
  const pos = slotPosition(slot, attackDir);
  return {
    team: teamKey, index, role: slot.role, number: index + 1,
    x: pos.x, y: pos.y, vx: 0, vy: 0,
    homeX: pos.x, homeY: pos.y,
    stamina: PLAYER.staminaMax, sprinting: false,
    controlX: 0, controlY: 0, ai: true, stealCooldown: 0,
    dive: 0, diveX: 0, diveY: 0,
  };
}

export function createWorld(random) {
  const state = {
    players: [], ball: null, score: { home: 0, away: 0 },
    clock: MATCH.halfSeconds, half: 1, phase: 'title',
    banner: '', bannerTimer: 0, crowd: 0.25, crowdWave: 0,
    charge: 0, charging: false, passTarget: null, passFlash: 0,
    message: '', kickoffTeam: 'home', goalScorer: null,
    penalties: null, winner: null, best: 0,
    attackDir: { home: 1, away: -1 },
    time: 0, goalCount: 0,
  };

  function resetPositions(kickoffTeam) {
    state.players = [];
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('home', i, state.attackDir.home, random));
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('away', i, state.attackDir.away, random));
    const cx = PITCH.x + PITCH.width / 2;
    const cy = PITCH.y + PITCH.height / 2;
    const kickoff = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    state.ball = {
      x: cx, y: cy, z: 0, vz: 0, vx: 0, vy: 0,
      owner: kickoff, curl: 0, lastTouch: kickoffTeam, loose: false,
      passTarget: null, spin: 0,
    };
    if (kickoff) { kickoff.x = cx - (kickoffTeam === 'home' ? 26 : -26); kickoff.y = cy; }
    state.passTarget = null;
    state.charge = 0; state.charging = false;
  }

  function reset() {
    state.score = { home: 0, away: 0 };
    state.clock = MATCH.halfSeconds; state.half = 1; state.phase = 'title';
    state.banner = ''; state.bannerTimer = 0; state.crowd = 0.25; state.crowdWave = 0;
    state.message = ''; state.goalScorer = null; state.winner = null;
    state.penalties = null; state.kickoffTeam = 'home'; state.goalCount = 0; state.time = 0;
    state.attackDir = { home: 1, away: -1 };
    resetPositions('home');
  }

  /** The player the human controls: the home outfielder nearest the ball. */
  function controlledPlayer() {
    let best = null; let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function nearestTeammate(from, team, exclude) {
    let best = null; let bestScore = -Infinity;
    for (const p of state.players) {
      if (p.team !== team || p === exclude || p.role === 'GK') continue;
      const d = dist(p.x, p.y, from.x, from.y);
      // Prefer a teammate ahead of the ball, in space, up the pitch.
      const ahead = (p.x - from.x) * state.attackDir[team];
      const score = ahead * 1.4 - d * 0.4 + (p.role === 'FW' ? 30 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  function goalmouth(team) {
    // The goal the team attacks: home attacks right, away attacks left.
    return state.attackDir[team] > 0
      ? { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 }
      : { x: PITCH.x, y: PITCH.y + PITCH.height / 2 };
  }

  function shootBall(shooter, power) {
    const goal = goalmouth(shooter.team);
    const aimY = goal.y + random.range(-GOAL.halfHeight * 0.8, GOAL.halfHeight * 0.8);
    const dx = goal.x - state.ball.x; const dy = aimY - state.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const tired = shooter.stamina < 30 ? PLAYER.tiredShot : 1;
    const speed = (PLAYER.kickPower * (0.45 + 0.55 * power)) * tired;
    const ball = state.ball;
    ball.vx = (dx / len) * speed; ball.vy = (dy / len) * speed;
    ball.vz = BALL.shotRise * (0.5 + power); ball.z = 1;
    ball.curl = 0; ball.owner = null; ball.loose = true; ball.lastTouch = shooter.team;
    ball.passTarget = null;
    state.charge = 0; state.charging = false;
    return EVENT_KICK;
  }

  function passBall(passer) {
    const target = nearestTeammate(passer, passer.team, passer);
    if (!target) return EVENT_NONE;
    const ball = state.ball;
    const dx = target.x - ball.x; const dy = target.y - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const lead = 0.35;
    const tx = target.x + target.vx * lead; const ty = target.y + target.vy * lead;
    const tdx = tx - ball.x; const tdy = ty - ball.y; const tlen = Math.hypot(tdx, tdy) || 1;
    ball.vx = (tdx / tlen) * PLAYER.passPower; ball.vy = (tdy / tlen) * PLAYER.passPower;
    ball.vz = 0; ball.z = 0; ball.curl = 0;
    ball.owner = null; ball.loose = true; ball.lastTouch = passer.team; ball.passTarget = target;
    state.passTarget = target; state.passFlash = 0.6;
    return EVENT_PASS;
  }

  function awardGoal(team) {
    state.score[team] += 1;
    state.goalCount += 1;
    state.goalScorer = team;
    state.crowd = 1; state.crowdWave = 1;
    state.banner = 'GOOOL!'; state.bannerTimer = 2.2;
    state.phase = 'goal';
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    if (state.half === 'ET') {
      // Golden goal: the match ends right here.
      state.winner = team;
      state.phase = 'fulltime';
      state.banner = 'GOLDEN GOAL!';
      return EVENT_GOAL | EVENT_OVER;
    }
    return EVENT_GOAL;
  }

  function checkGoalLine() {
    const b = state.ball;
    const cy = PITCH.y + PITCH.height / 2;
    if (b.z > 26) return EVENT_NONE; // A ball sailing over the bar is no goal.
    if (b.x < PITCH.x - GOAL.depth && Math.abs(b.y - cy) < GOAL.halfHeight) return awardGoal('away');
    if (b.x > PITCH.x + PITCH.width + GOAL.depth && Math.abs(b.y - cy) < GOAL.halfHeight) return awardGoal('home');
    return EVENT_NONE;
  }

  function bounceWalls() {
    const b = state.ball;
    const cy = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(b.y - cy) < GOAL.halfHeight;
    if (b.x < PITCH.x + BALL.radius && !(inMouth && b.x < PITCH.x)) {
      b.x = PITCH.x + BALL.radius; b.vx = Math.abs(b.vx) * 0.62;
      if (inMouth && Math.abs(b.y - cy) > GOAL.halfHeight - 8) b.vy *= -0.6;
    }
    if (b.x > PITCH.x + PITCH.width - BALL.radius && !(inMouth && b.x > PITCH.x + PITCH.width)) {
      b.x = PITCH.x + PITCH.width - BALL.radius; b.vx = -Math.abs(b.vx) * 0.62;
    }
    if (b.y < PITCH.y + BALL.radius) { b.y = PITCH.y + BALL.radius; b.vy = Math.abs(b.vy) * 0.62; }
    if (b.y > PITCH.y + PITCH.height - BALL.radius) { b.y = PITCH.y + PITCH.height - BALL.radius; b.vy = -Math.abs(b.vy) * 0.62; }
    // Posts: a ball hitting a post bounces back into play.
    for (const gy of [cy - GOAL.halfHeight, cy + GOAL.halfHeight]) {
      for (const gx of [PITCH.x, PITCH.x + PITCH.width]) {
        const d = dist(b.x, b.y, gx, gy);
        if (d < BALL.radius + GOAL.postRadius && d > 0.01) {
          const nx = (b.x - gx) / d; const ny = (b.y - gy) / d;
          b.x = gx + nx * (BALL.radius + GOAL.postRadius);
          b.y = gy + ny * (BALL.radius + GOAL.postRadius);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; b.vx *= 0.7; b.vy *= 0.7; }
        }
      }
    }
  }

  function movePlayer(p, dt) {
    const tired = p.stamina < 30;
    const top = (p.sprinting && !tired ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (tired ? PLAYER.tiredSpeed : 1);
    const tx = clamp(p.controlX, -1, 1); const ty = clamp(p.controlY, -1, 1);
    const len = Math.hypot(tx, ty) || 1;
    const wantX = (Math.abs(tx) > 0.05 ? tx / len : 0) * top;
    const wantY = (Math.abs(ty) > 0.05 ? ty / len : 0) * top;
    p.vx += clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.vy += clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.x = clamp(p.x + p.vx * dt, PITCH.x + 8, PITCH.x + PITCH.width - 8);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + 8, PITCH.y + PITCH.height - 8);
    if (p.sprinting && (Math.abs(tx) > 0.05 || Math.abs(ty) > 0.05)) {
      p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    } else {
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    }
    if (p.stealCooldown > 0) p.stealCooldown -= dt;
    if (p.dive > 0) { p.dive -= dt; p.x += p.diveX * dt; p.y += p.diveY * dt; }
  }

  function trapAndSteal() {
    const b = state.ball;
    if (b.owner || b.z > 18) return EVENT_NONE;
    let event = EVENT_NONE;
    for (const p of state.players) {
      const d = dist(p.x, p.y, b.x, b.y);
      const speed = Math.hypot(b.vx, b.vy);
      // A shot flying at speed cannot be trapped by an outfielder — only the
      // keeper's dive stops it. A pass is trapped by its target; a slow loose
      // ball is won by whoever gets there first.
      const isShot = speed > 320 && b.passTarget !== p;
      if (isShot) continue;
      if (d < PLAYER.radius + BALL.radius + 6 && speed < 620) {
        // A pass arriving at its target is trapped cleanly; a loose ball is won by whoever gets there.
        if (b.passTarget === p || b.lastTouch !== p.team || speed < 240) {
          b.owner = p; b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.passTarget = null; b.loose = false;
          b.lastTouch = p.team;
          if (p.team === 'home' && state.passTarget) state.passTarget = null;
          return event;
        }
        if (p.stealCooldown <= 0 && b.lastTouch !== p.team) {
          // A tackle: the defender wins a slow loose ball.
          b.owner = p; b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.passTarget = null; b.loose = false;
          b.lastTouch = p.team; p.stealCooldown = 0.8;
          return event;
        }
      }
    }
    return event;
  }

  function goalkeeperDive(gk) {
    const b = state.ball;
    const goalX = gk.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
    const headingToGoal = (gk.team === 'home' && b.vx < -260) || (gk.team === 'away' && b.vx > 260);
    if (!headingToGoal || b.owner || b.z > 30) return EVENT_NONE;
    const cy = PITCH.y + PITCH.height / 2;
    const timeToLine = Math.abs((goalX - b.x) / (b.vx || 1));
    if (timeToLine < 0.55 && Math.abs(b.y - cy) < GOAL.halfHeight + 30 && gk.dive <= 0) {
      gk.dive = 0.7;
      gk.diveY = (b.y > gk.y ? 1 : -1) * 260;
      gk.diveX = (goalX - gk.x) * 0.4;
      // A dive has a real chance to parry the shot away from goal.
      if (random.next() < 0.45) {
        b.vx = -b.vx * 0.45; b.vy = (random.next() - 0.5) * 320; b.vz = 30; b.z = 2;
        b.lastTouch = gk.team;
        return EVENT_SAVE;
      }
    }
    return EVENT_NONE;
  }

  function endHalf() {
    if (state.half === 1) {
      state.half = 2; state.clock = MATCH.halfSeconds;
      state.attackDir = { home: -1, away: 1 };
      state.phase = 'halftime'; state.banner = 'HALF-TIME'; state.bannerTimer = 2.0;
      resetPositions('away');
      return EVENT_HALF | EVENT_WHISTLE;
    }
    if (state.half === 2) {
      if (state.score.home !== state.score.away) {
        state.winner = state.score.home > state.score.away ? 'home' : 'away';
        state.phase = 'fulltime'; state.banner = 'FULL-TIME'; state.bannerTimer = 3;
        return EVENT_OVER | EVENT_WHISTLE;
      }
      state.half = 'ET'; state.clock = MATCH.extraTimeSeconds;
      state.phase = 'halftime'; state.banner = 'EXTRA TIME — GOLDEN GOAL'; state.bannerTimer = 2.4;
      resetPositions('home');
      return EVENT_HALF | EVENT_WHISTLE;
    }
    // Extra time ended level: penalties decide it.
    state.phase = 'penalties';
    state.penalties = {
      round: 1, turn: 'home', homeMade: 0, awayMade: 0,
      homeTaken: 0, awayTaken: 0, kick: null, result: '', resultTimer: 0, decided: false,
    };
    startPenaltyKick();
    return EVENT_HALF | EVENT_WHISTLE;
  }

  function startPenaltyKick() {
    const pen = state.penalties;
    const team = pen.turn;
    const cx = PITCH.x + PITCH.width / 2; const cy = PITCH.y + PITCH.height / 2;
    const spotX = team === 'home' ? cx - 190 : cx + 190;
    resetPositions(team);
    // Look the taker and the keeper up AFTER the reset: resetPositions rebuilds
    // state.players, so players found before it are discarded objects and the
    // spot/line positions set on them never reach the pitch.
    const shooter = state.players.find((p) => p.team === team && p.role === 'FW');
    const gk = state.players.find((p) => p.team !== team && p.role === 'GK');
    shooter.x = spotX; shooter.y = cy;
    const goalX = team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
    gk.x = goalX + (team === 'home' ? -26 : 26); gk.y = cy;
    state.ball.x = spotX + (team === 'home' ? 16 : -16); state.ball.y = cy;
    state.ball.owner = shooter; state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.vz = 0;
    pen.kick = { team, shooter, gk, aim: 0, power: 0, state: 'aim', timer: 0 };
    pen.result = ''; pen.resultTimer = 0;
  }

  function resolvePenaltyKick() {
    const pen = state.penalties; const kick = pen.kick;
    const team = kick.team;
    const scored = random.next() > 0.42 - Math.abs(kick.aim) * 0.12;
    if (team === 'home') { pen.homeTaken += 1; if (scored) pen.homeMade += 1; }
    else { pen.awayTaken += 1; if (scored) pen.awayMade += 1; }
    pen.result = scored ? 'GOAL!' : 'SAVED!';
    pen.resultTimer = 1.6;
    state.crowd = scored ? 1 : 0.45;
    state.banner = scored ? 'PENALTY — GOAL!' : 'PENALTY — SAVED!'; state.bannerTimer = 1.6;
    kick.state = 'done';
    return scored ? EVENT_PENALTY_GOAL : EVENT_SAVE;
  }

  function advancePenalties() {
    const pen = state.penalties;
    const homeLeft = MATCH.penaltiesRounds - pen.homeTaken;
    const awayLeft = MATCH.penaltiesRounds - pen.awayTaken;
    if (pen.homeMade > pen.awayMade + awayLeft) { finishPenalties('home'); return; }
    if (pen.awayMade > pen.homeMade + homeLeft) { finishPenalties('away'); return; }
    if (pen.homeTaken >= MATCH.penaltiesRounds && pen.awayTaken >= MATCH.penaltiesRounds) {
      if (pen.homeMade !== pen.awayMade) { finishPenalties(pen.homeMade > pen.awayMade ? 'home' : 'away'); return; }
      // Sudden death: keep going one kick each.
    }
    pen.turn = pen.turn === 'home' ? 'away' : 'home';
    if (pen.turn === 'home' && pen.homeTaken === pen.awayTaken) pen.round += 1;
    startPenaltyKick();
  }

  function finishPenalties(team) {
    state.penalties.decided = true;
    state.winner = team;
    state.phase = 'fulltime';
    state.banner = `${TEAMS[team].name.toUpperCase()} WIN ON PENALTIES!`;
    state.bannerTimer = 4;
  }

  function stepPenalty(dt, input) {
    const pen = state.penalties;
    if (!pen || pen.decided) return EVENT_NONE;
    const kick = pen.kick;
    if (pen.resultTimer > 0) {
      pen.resultTimer -= dt;
      if (pen.resultTimer <= 0) advancePenalties();
      return EVENT_NONE;
    }
    if (kick.state === 'aim') {
      if (kick.team === 'home') {
        kick.aim = clamp(kick.aim + (input.mx || 0) * dt * 2.2, -1, 1);
        kick.power = clamp(kick.power + (input.shootHeld ? dt * 1.4 : 0), 0, 1);
        if (input.shootReleased) {
          const gk = kick.gk;
          gk.dive = 0.7; gk.diveY = (random.next() < 0.5 ? -1 : 1) * 300; gk.diveX = 0;
          const cy = PITCH.y + PITCH.height / 2;
          const goalX = PITCH.x + PITCH.width;
          state.ball.vx = 720; state.ball.vy = kick.aim * 260; state.ball.vz = 26; state.ball.z = 1;
          state.ball.owner = null; state.ball.loose = true;
          kick.state = 'flying'; kick.timer = 0.5;
          return EVENT_KICK;
        }
      } else {
        // The away taker picks a corner and shoots on its own.
        kick.timer -= dt;
        if (kick.timer <= -0.6) {
          kick.aim = random.range(-1, 1);
          const gk = kick.gk;
          gk.dive = 0.7; gk.diveY = (random.next() < 0.5 ? -1 : 1) * 300; gk.diveX = 0;
          state.ball.vx = -720; state.ball.vy = kick.aim * 260; state.ball.vz = 26; state.ball.z = 1;
          state.ball.owner = null; state.ball.loose = true;
          kick.state = 'flying'; kick.timer = 0.5;
          return EVENT_KICK;
        }
      }
    } else if (kick.state === 'flying') {
      const b = state.ball;
      b.x += b.vx * dt; b.y += b.vy * dt;
      kick.timer -= dt;
      if (kick.timer <= 0) return resolvePenaltyKick();
    }
    return EVENT_NONE;
  }

  function step(dt, input, autopilot) {
    state.time += dt;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.passFlash > 0) state.passFlash -= dt;
    state.crowd = Math.max(0.2, state.crowd - dt * 0.12);
    state.crowdWave = Math.max(0, state.crowdWave - dt * 0.5);
    let event = EVENT_NONE;

    if (state.phase === 'penalties') return stepPenalty(dt, input || {});
    if (state.phase === 'goal' || state.phase === 'halftime') {
      if (state.phase === 'goal' && state.bannerTimer <= 0) {
        if (state.winner) { state.phase = 'fulltime'; return EVENT_OVER; }
        state.kickoffTeam = state.goalScorer === 'home' ? 'away' : 'home';
        resetPositions(state.kickoffTeam);
        state.phase = 'play';
      } else if (state.phase === 'halftime' && state.bannerTimer <= 0) {
        state.phase = 'play';
      }
      return EVENT_NONE;
    }
    if (state.phase !== 'play') return EVENT_NONE;

    // The clock runs only while the ball is in play.
    state.clock -= dt;
    if (state.clock <= 0) { state.clock = 0; return endHalf(); }

    const ctrl = controlledPlayer();
    for (const p of state.players) {
      p.ai = p !== ctrl;
      if (p === ctrl) {
        p.controlX = input.mx || 0; p.controlY = input.my || 0;
        p.sprinting = !!input.sprint;
      }
    }

    // The human's shot: hold Space to charge, release to strike, steer it in flight.
    if (ctrl && state.ball.owner === ctrl) {
      if (input.shootHeld) { state.charging = true; state.charge = Math.min(1, state.charge + dt * 1.3); }
      if (input.shootReleased) event |= shootBall(ctrl, Math.max(0.25, state.charge));
      if (input.passPressed) event |= passBall(ctrl);
    } else if (state.ball.owner === null && state.ball.z > 0 && ctrl) {
      // Aftertouch: steer a rising shot while it flies.
      state.ball.curl = clamp((input.mx || 0) * BALL.curlRate, -BALL.curlRate, BALL.curlRate);
    }

    for (const p of state.players) movePlayer(p, dt);

    // Dribbling: the ball rides just ahead of its owner.
    const b = state.ball;
    if (b.owner) {
      const o = b.owner;
      const moving = Math.hypot(o.vx, o.vy) > 30;
      const dx = moving ? o.vx / Math.hypot(o.vx, o.vy) : (state.attackDir[o.team]);
      const dy = moving ? o.vy / Math.hypot(o.vx, o.vy) : 0;
      b.x = o.x + dx * (PLAYER.radius + BALL.radius + 2);
      b.y = o.y + dy * (PLAYER.radius + BALL.radius + 2);
      b.z = 0; b.vz = 0;
    } else {
      b.vx += b.curl * dt; b.vy += 0;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const drag = Math.pow(BALL.friction, dt * 60);
      b.vx *= drag; b.vy *= drag;
      if (Math.hypot(b.vx, b.vy) < BALL.stopSpeed) { b.vx = 0; b.vy = 0; }
      if (b.z > 0 || b.vz !== 0) {
        b.vz -= 520 * dt; b.z += b.vz * dt;
        if (b.z <= 0) { b.z = 0; b.vz = 0; b.curl = 0; }
      }
      bounceWalls();
      event |= checkGoalLine();
      if (event & EVENT_GOAL) return event;
      event |= trapAndSteal();
    }

    // Goalkeepers dive at shots heading for their goal.
    for (const p of state.players) if (p.role === 'GK') event |= goalkeeperDive(p);
    return event;
  }

  reset();
  return {
    state, reset, step, controlledPlayer, goalmouth,
    /** Apply an AI shoot/pass decision from ai.js (only when an AI player has the ball). */
    aiAct(action) {
      if (!action) return EVENT_NONE;
      const owner = state.ball.owner;
      if (!owner || !owner.ai) return EVENT_NONE;
      if (action.shoot) return shootBall(owner, action.power ?? 0.7);
      if (action.pass) return passBall(owner);
      return EVENT_NONE;
    },
    startMatch() { state.phase = 'play'; state.banner = 'KICK-OFF!'; state.bannerTimer = 1.4; return EVENT_WHISTLE; },
  };
}
