// Lapangan Senja — the screenshot scenes behind ?shot=start|play|goal|end.
// Each one plays the real rules forward from a fresh world for a fixed number
// of steps, steered by a simple autopilot (chase the ball, pass when pressed,
// shoot when close), so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { PITCH, STEP } from './config.js';
import { EVENT_GOAL, EVENT_PASS } from './world.js';
import { runAi } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 40;
const SIM_LIMIT_SECONDS = 900;

/** The autopilot's input for one step: chase, pass, or charge a shot. */
function autopilotInput(world, charge) {
  const s = world.state;
  const ball = s.ball;
  const ctrl = world.controlledPlayer();
  const input = { mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, passPressed: false };
  if (!ctrl || s.phase !== 'play') return input;
  const goal = world.goalmouth('home');
  const dx = ball.x - ctrl.x; const dy = ball.y - ctrl.y;
  const dBall = Math.hypot(dx, dy);
  const dGoal = Math.hypot(goal.x - ctrl.x, goal.y - ctrl.y);
  if (ball.owner === ctrl) {
    // Carry it upfield; pass when a marker closes in, shoot when in range.
    const pressed = s.players.some((q) => q.team !== 'home' && Math.hypot(q.x - ctrl.x, q.y - ctrl.y) < 52);
    if (pressed && dGoal > 260) { input.passPressed = true; return input; }
    if (dGoal < 290) {
      if (charge.t < 0.55) { input.shootHeld = true; charge.t += STEP; return input; }
      input.shootReleased = true; charge.t = 0; return input;
    }
    input.mx = (goal.x - ctrl.x) / (dGoal || 1);
    input.my = (goal.y - ctrl.y) / (dGoal || 1);
    input.sprint = dGoal > 300;
    return input;
  }
  // Chase the ball.
  input.mx = dx / (dBall || 1);
  input.my = dy / (dBall || 1);
  input.sprint = dBall > 120;
  return input;
}

/** One autopilot step: human input, then the AI's carriers act (play only:
 * a penalty kick is the shooter's own, not the AI's to take). Returns events. */
function autopilotStep(world, charge) {
  const input = autopilotInput(world, charge);
  let events = world.step(STEP, input, false);
  if (world.state.phase === 'play') events |= world.aiAct(runAi(world));
  return events;
}

/** One penalty step for the shootout: the home taker aims, charges, shoots. */
function penaltyStep(world, counter) {
  const pen = world.state.penalties;
  if (!pen || pen.decided || !pen.kick) return world.step(STEP, { mx: 0, my: 0 }, false);
  const kick = pen.kick;
  if (kick.team === 'home' && kick.state === 'aim') {
    if (counter.n < 24) {
      counter.n += 1;
      return world.step(STEP, { mx: 0.3, my: 0, sprint: false, shootHeld: true, shootReleased: false, passPressed: false }, false);
    }
    counter.n = 0;
    return world.step(STEP, { mx: 0.3, my: 0, sprint: false, shootHeld: false, shootReleased: true, passPressed: false }, false);
  }
  return world.step(STEP, { mx: 0, my: 0 }, false);
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    // The cover: live kick-off play, not the title screen — the match has
    // started, both teams in formation, the ball at the centre spot, 0–0
    // and the clock on 01:00. The transient KICK-OFF! banner is cleared for
    // the still (it would cover the ball); the title screen itself still
    // shows when the game loads without ?shot.
    world.startMatch();
    world.state.banner = '';
    world.state.bannerTimer = 0;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'play') {
    world.startMatch();
    // Play until a pass travels, then freeze almost at once so the frame
    // catches the ball just released, the receiver ringed, the stamina bar up.
    const charge = { t: 0 };
    let afterPass = -1;
    const minSteps = Math.floor(2 / STEP); // Let the kick-off settle first —
    // and the 1.4 s KICK-OFF! banner fade out, so no ghost text crosses the frame.
    // Only freeze on a pass played out of the goalmouths: a pass inside one
    // leaves the frame a goalmouth scrum, every player stacked on the ball.
    const clearOfGoal = () => {
      const bx = world.state.ball.x;
      return bx > PITCH.x + 300 && bx < PITCH.x + PITCH.width - 300;
    };
    for (let i = 0; i < Math.floor(PLAY_SECONDS / STEP); i += 1) {
      const events = autopilotStep(world, charge);
      if ((events & EVENT_PASS) && i > minSteps && clearOfGoal()) afterPass = 0;
      if (afterPass >= 0) {
        afterPass += 1;
        if (afterPass >= 2) break; // ~0.03 s after the pass: ball just left
        // the passer's foot, the receiver still en route — the frame catches
        // the pass mid-flight before the players converge on the goalmouth.
      }
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    world.startMatch();
    // Play for a real goal; if none comes, roll a slow ball over the line
    // (too slow for the keeper to dive at) so the goal is still the rules'.
    let seen = 0;
    const charge = { t: 0 };
    const penCounter = { n: 0 };
    for (let i = 0; i < Math.floor(SIM_LIMIT_SECONDS / STEP); i += 1) {
      if (world.state.phase === 'penalties') seen |= penaltyStep(world, penCounter);
      else seen |= autopilotStep(world, charge);
      if (seen & EVENT_GOAL) break;
      if (world.state.phase === 'fulltime') break;
    }
    if (!(seen & EVENT_GOAL)) {
      world.reset();
      world.startMatch();
      // Roll the ball over the line from just inside the mouth: slow enough
      // that the keeper never dives, fast enough to cross before friction
      // stops it — the goal is still the rules', not a pose.
      const b = world.state.ball;
      const cy = PITCH.y + PITCH.height / 2;
      b.x = PITCH.x + PITCH.width + 8; b.y = cy + 10;
      b.vx = 220; b.vy = 0; b.owner = null; b.loose = true; b.lastTouch = 'home';
      for (let i = 0; i < 120; i += 1) {
        const events = world.step(STEP, { mx: 0, my: 0 }, false);
        if (events & EVENT_GOAL) break;
      }
    }
    return { screen: SCREEN_PLAY };
  }
  // end: play the whole match out — halves, extra time, penalties if needed —
  // until the full-time screen stands.
  world.startMatch();
  const charge = { t: 0 };
  const penCounter = { n: 0 };
  for (let i = 0; i < Math.floor(SIM_LIMIT_SECONDS / STEP); i += 1) {
    if (world.state.phase === 'penalties') penaltyStep(world, penCounter);
    else autopilotStep(world, charge);
    if (world.state.phase === 'fulltime') break;
  }
  return { screen: SCREEN_OVER };
}
