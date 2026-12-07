// Lapangan Senja — the brains off the ball: teammates drift into passing lanes,
// opponents press the ball carrier and cut lanes, goalkeepers hold their line.
// The human always controls the home outfielder nearest the ball (world.js picks
// that one); everyone else here is AI, steered by setting controlX / controlY.
import { GOAL, PITCH, PLAYER } from './config.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function steer(p, tx, ty, strength) {
  const dx = tx - p.x; const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const w = clamp(len / 120, 0.25, 1) * (strength ?? 1);
  p.controlX = (dx / len) * w;
  p.controlY = (dy / len) * w;
}
function holdSpot(p, hx, hy, ball) {
  // Drift back toward the formation anchor, shading a little toward the ball.
  const tx = hx + (ball.x - hx) * 0.18;
  const ty = hy + (ball.y - hy) * 0.18;
  steer(p, tx, ty, 0.8);
}

/** Give every AI player its orders for this frame. `world` is the createWorld return. */
export function runAi(world) {
  const s = world.state;
  const ball = s.ball;
  const dir = s.attackDir;
  const ctrl = world.controlledPlayer();

  for (const p of s.players) {
    if (!p.ai) continue;
    p.sprinting = false;
    const myGoal = p.team === 'home'
      ? { x: PITCH.x, y: PITCH.y + PITCH.height / 2 }
      : { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };
    const theirGoal = p.team === 'home'
      ? { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 }
      : { x: PITCH.x, y: PITCH.y + PITCH.height / 2 };
    const weHaveIt = ball.owner && ball.owner.team === p.team;
    const theyHaveIt = ball.owner && ball.owner.team !== p.team;

    if (p.role === 'GK') {
      // Hold the line between the ball and the goal mouth, a step off the line.
      const gx = myGoal.x + (p.team === 'home' ? 22 : -22);
      const gy = clamp(PITCH.y + PITCH.height / 2 + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.45,
        PITCH.y + PITCH.height / 2 - GOAL.halfHeight + 6,
        PITCH.y + PITCH.height / 2 + GOAL.halfHeight - 6);
      steer(p, gx, gy, 0.9);
      continue;
    }

    if (weHaveIt) {
      if (ball.owner === p) {
        // The carrier dribbles upfield, away from the nearest marker.
        let mx = 0; let my = 0;
        for (const q of s.players) {
          if (q.team === p.team) continue;
          const d = dist(p.x, p.y, q.x, q.y);
          if (d < 120 && d > 1) { mx += (p.x - q.x) / d; my += (p.y - q.y) / d; }
        }
        const tx = p.x + dir[p.team] * 140 + mx * 60;
        const ty = p.y + my * 60 + (PITCH.y + PITCH.height / 2 - p.y) * 0.15;
        steer(p, tx, ty, 0.85);
        p.sprinting = dist(p.x, p.y, theirGoal.x, theirGoal.y) < 320;
      } else {
        // Off the ball: push into a passing lane — ahead of the carrier, in space.
        const carrier = ball.owner;
        const ahead = carrier.x + dir[p.team] * 150;
        const laneY = clamp(carrier.y + (p.homeY - carrier.y) * 0.7,
          PITCH.y + 30, PITCH.y + PITCH.height - 30);
        let spaceX = ahead; let spaceY = laneY;
        for (const q of s.players) {
          if (q.team === p.team) continue;
          if (dist(ahead, laneY, q.x, q.y) < 90) { spaceX = ahead - dir[p.team] * 70; spaceY = laneY + (laneY > PITCH.y + PITCH.height / 2 ? -70 : 70); }
        }
        steer(p, spaceX, spaceY, 0.9);
      }
      continue;
    }

    if (theyHaveIt) {
      const carrier = ball.owner;
      const d = dist(p.x, p.y, carrier.x, carrier.y);
      const mates = s.players.filter((q) => q.team === p.team && q.role !== 'GK');
      const closest = mates.reduce((a, q) => (dist(q.x, q.y, carrier.x, carrier.y) < dist(a.x, a.y, carrier.x, carrier.y) ? q : a), mates[0]);
      if (p === closest) {
        // Press the carrier.
        steer(p, carrier.x, carrier.y, 1);
        p.sprinting = d > 60;
      } else {
        // Cut the passing lane: stand between the carrier and the nearest teammate.
        const mates2 = s.players.filter((q) => q.team !== p.team && q.role !== 'GK' && q !== carrier);
        let target = carrier;
        let bestD = Infinity;
        for (const q of mates2) {
          const dd = dist(carrier.x, carrier.y, q.x, q.y);
          if (dd < bestD) { bestD = dd; target = q; }
        }
        const mx = (carrier.x + target.x) / 2;
        const my = (carrier.y + target.y) / 2;
        steer(p, mx, my, 0.9);
      }
      continue;
    }

    // Loose ball: the nearest two chase it, the rest hold shape.
    const d = dist(p.x, p.y, ball.x, ball.y);
    const mates = s.players.filter((q) => q.team === p.team && q.role !== 'GK');
    const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (sorted[0] === p || sorted[1] === p) {
      steer(p, ball.x, ball.y, 1);
      p.sprinting = d > 80;
    } else {
      holdSpot(p, p.homeX, p.homeY, ball);
    }
  }

  // The AI shoots when it carries the ball close to goal; it passes when pressed.
  if (ball.owner && ball.owner.ai) {
    const carrier = ball.owner;
    const goal = carrier.team === 'home'
      ? { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 }
      : { x: PITCH.x, y: PITCH.y + PITCH.height / 2 };
    const dGoal = dist(carrier.x, carrier.y, goal.x, goal.y);
    const pressed = s.players.some((q) => q.team !== carrier.team && dist(q.x, q.y, carrier.x, carrier.y) < 46);
    if (dGoal < 260 && Math.abs(carrier.y - goal.y) < 200) return { shoot: true, power: 0.72 };
    if (pressed && dGoal > 200) return { pass: true };
  }
  return null;
}
