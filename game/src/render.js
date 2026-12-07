// Lapangan Senja — everything the eye sees: the dusk stadium, the striped pitch,
// the two goals, the two kits, the ball with its shadow, the crowd, the HUD and
// the screens (title, play, paused, full-time, penalties). It only reads state;
// world.js owns every rule.
import { BALL, FIELD, FONT, GOAL, MATCH, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth; const h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    ctx.setTransform(scale, 0, 0, scale,
      (canvas.width - FIELD.width * scale) / 2, (canvas.height - FIELD.height * scale) / 2);
  }
  fit();
  window.addEventListener('resize', fit);

  function drawStands(state) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // The stands ring the pitch: rows of seats that jump in a wave when the crowd roars.
    ctx.fillStyle = PALETTE.stands;
    ctx.fillRect(0, 0, FIELD.width, PITCH.y - 14);
    ctx.fillRect(0, PITCH.y + PITCH.height + 14, FIELD.width, FIELD.height - PITCH.y - PITCH.height - 14);
    ctx.fillRect(0, PITCH.y - 14, PITCH.x - 14, PITCH.height + 28);
    ctx.fillRect(PITCH.x + PITCH.width + 14, PITCH.y - 14, FIELD.width - PITCH.x - PITCH.width - 14, PITCH.height + 28);
    const wave = state.crowdWave;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 46; col += 1) {
        const x = 24 + col * 27;
        const yTop = 18 + row * 18;
        const yBottom = FIELD.height - 22 - row * 18;
        const jump = wave > 0 ? Math.max(0, Math.sin(col * 0.9 - state.time * 14 + row) * 7 * wave) : 0;
        const home = (col + row) % 3 === 0;
        ctx.fillStyle = home ? PALETTE.standSeatA : PALETTE.standSeatB;
        ctx.beginPath(); ctx.arc(x, yTop - jump, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x, yBottom - jump, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Floodlight glow in the dusk sky.
    ctx.fillStyle = 'rgba(255, 209, 102, 0.10)';
    ctx.beginPath(); ctx.arc(150, 30, 90, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1130, 30, 90, 0, Math.PI * 2); ctx.fill();
  }

  function drawPitch() {
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.pitchLine; ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = PALETTE.pitchLine;
    ctx.beginPath(); ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2); ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const left of [true, false]) {
      const bx = left ? PITCH.x : PITCH.x + PITCH.width - 150;
      ctx.strokeRect(bx, PITCH.y + PITCH.height / 2 - 130, 150, 260);
      const sx = left ? PITCH.x : PITCH.x + PITCH.width - 62;
      ctx.strokeRect(sx, PITCH.y + PITCH.height / 2 - 72, 62, 144);
      const px = left ? PITCH.x + 108 : PITCH.x + PITCH.width - 108;
      ctx.beginPath(); ctx.arc(px, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Corner arcs.
    for (const [cx, cy] of [
      [PITCH.x, PITCH.y], [PITCH.x + PITCH.width, PITCH.y],
      [PITCH.x, PITCH.y + PITCH.height], [PITCH.x + PITCH.width, PITCH.y + PITCH.height],
    ]) {
      ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawGoal(x, isLeft) {
    const cy = PITCH.y + PITCH.height / 2;
    const gx = isLeft ? x - GOAL.depth : x;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.16)';
    ctx.fillRect(gx, cy - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    ctx.strokeStyle = PALETTE.goalNet; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const gy = cy - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 4;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + GOAL.depth, gy); ctx.stroke();
    }
    for (let i = 0; i <= 2; i += 1) {
      const nx = gx + (i * GOAL.depth) / 2;
      ctx.beginPath(); ctx.moveTo(nx, cy - GOAL.halfHeight); ctx.lineTo(nx, cy + GOAL.halfHeight); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, cy - GOAL.halfHeight); ctx.lineTo(x, cy + GOAL.halfHeight); ctx.stroke();
    for (const gy of [cy - GOAL.halfHeight, cy + GOAL.halfHeight]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, gy, GOAL.postRadius, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawPlayer(p, isControlled, isPassTarget, time) {
    const team = TEAMS[p.team];
    const bob = p.dive > 0 ? 0 : Math.sin(time * 10 + p.index * 2) * (Math.hypot(p.vx, p.vy) > 40 ? 1.5 : 0);
    const x = p.x; const y = p.y + bob * 0.3;
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath(); ctx.ellipse(x, p.y + PLAYER.radius * 0.9, PLAYER.radius * 0.9, PLAYER.radius * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, PLAYER.radius + 7, 0, Math.PI * 2); ctx.stroke();
    }
    if (isPassTarget) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(x, y, PLAYER.radius + 11, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Kit: a circle with the trim ring and the shirt number.
    ctx.fillStyle = team.kit;
    ctx.beginPath(); ctx.arc(x, y, PLAYER.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, PLAYER.radius - 1, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), x, y + 0.5);
    if (p.role === 'GK') {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 9px ${FONT}`;
      ctx.fillText('GK', x, y - PLAYER.radius - 9);
    }
    if (p.stamina < 30 && p.role !== 'GK') {
      ctx.fillStyle = '#ffcf3d';
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText('…', x, y - PLAYER.radius - 8);
    }
  }

  function drawBall(ball, time) {
    const lift = ball.z || 0;
    const scale = 1 + lift / 160;
    const shadowScale = Math.max(0.35, 1 - lift / 120);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath(); ctx.ellipse(ball.x, ball.y + BALL.radius, BALL.radius * shadowScale, BALL.radius * 0.5 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();
    const x = ball.x; const y = ball.y - lift;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath(); ctx.arc(x, y, BALL.radius * scale, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, BALL.radius * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(x, y, 3 * scale, 0, Math.PI * 2); ctx.fill();
    const spin = time * 2;
    for (let i = 0; i < 3; i += 1) {
      const a = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 5.5 * scale, y + Math.sin(a) * 5.5 * scale, 1.4 * scale, 0, Math.PI * 2); ctx.fill();
    }
    // A curling shot leaves a short trail.
    if (Math.abs(ball.curl || 0) > 40 && Math.hypot(ball.vx, ball.vy) > 300) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - ball.vx * 0.05, y - ball.vy * 0.05); ctx.lineTo(x, y); ctx.stroke();
    }
  }

  function drawScoreboard(state) {
    const w = 420; const h = 54; const x = (FIELD.width - w) / 2; const y = 8;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 10); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('SEN', x + 52, y + h / 2);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillText('BUL', x + w - 52, y + h / 2);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${state.score.home} – ${state.score.away}`, x + w / 2, y + h / 2 - 2);
    const halfLabel = state.half === 'ET' ? 'ET' : `H${state.half}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`${fmtClock(state.clock)}  ·  ${halfLabel}`, x + w / 2, y + h - 12);
    // Half dots.
    ctx.fillStyle = state.half === 1 || state.half === 'ET' ? PALETTE.gold : PALETTE.muted;
    ctx.beginPath(); ctx.arc(x + 14, y + h / 2, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = state.half === 2 || state.half === 'ET' ? PALETTE.gold : PALETTE.muted;
    ctx.beginPath(); ctx.arc(x + w - 14, y + h / 2, 4, 0, Math.PI * 2); ctx.fill();
  }

  function drawHud(state, controlled) {
    const x = 24; const y = FIELD.height - 92;
    ctx.fillStyle = 'rgba(23, 18, 51, 0.85)';
    roundRect(ctx, x, y, 300, 76, 10); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, 300, 76, 10); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text; ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(controlled ? `You — #${controlled.number} ${TEAMS.home.name}` : 'Senja FC', x + 12, y + 16);
    // Stamina bar.
    const stam = controlled ? controlled.stamina : 100;
    ctx.fillStyle = '#3a2f5e'; roundRect(ctx, x + 12, y + 30, 200, 12, 6); ctx.fill();
    ctx.fillStyle = stam < 30 ? '#ef4444' : stam < 60 ? '#f59e0b' : '#22c55e';
    roundRect(ctx, x + 12, y + 30, Math.max(4, 200 * (stam / 100)), 12, 6); ctx.fill();
    ctx.fillStyle = PALETTE.muted; ctx.font = `12px ${FONT}`;
    ctx.fillText('STAMINA  (Shift = sprint)', x + 12, y + 58);
    // Charge meter, shown while a shot is being charged: centred under the scoreboard.
    if (state.charging || state.charge > 0) {
      const bw = 280; const bx = (FIELD.width - bw) / 2; const by = 76;
      ctx.fillStyle = 'rgba(23, 18, 51, 0.88)';
      roundRect(ctx, bx - 10, by - 8, bw + 20, 34, 10); ctx.fill();
      ctx.fillStyle = '#3a2f5e'; roundRect(ctx, bx, by, bw, 10, 5); ctx.fill();
      ctx.fillStyle = state.charge > 0.75 ? '#ef4444' : PALETTE.banner;
      roundRect(ctx, bx, by, Math.max(4, bw * state.charge), 10, 5); ctx.fill();
      ctx.fillStyle = PALETTE.text; ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('SHOT POWER — release Space!', FIELD.width / 2, by + 20);
      ctx.textAlign = 'right';
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted; ctx.font = `12px ${FONT}`;
    ctx.fillText('WASD move · Space shoot · X pass · Shift sprint · P pause', FIELD.width - 24, FIELD.height - 18);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTimer);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillText(state.banner, FIELD.width / 2 + 3, FIELD.height / 2 - 60 + 3);
    ctx.fillStyle = PALETTE.banner;
    ctx.fillText(state.banner, FIELD.width / 2, FIELD.height / 2 - 60);
    if (state.banner.startsWith('GOOOL') || state.banner.includes('GOLDEN')) {
      ctx.font = `20px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText('The crowd is on its feet!', FIELD.width / 2, FIELD.height / 2 - 8);
    }
    ctx.restore();
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(16, 10, 36, 0.58)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('LAPANGAN SENJA', FIELD.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `24px ${FONT}`;
    ctx.fillText('5-a-side arcade soccer under the dusk lights', FIELD.width / 2, 245);
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillStyle = TEAMS.home.kit;
    ctx.fillText('SENJA FC', FIELD.width / 2 - 150, 320);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('vs', FIELD.width / 2, 320);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillText('BULAN FC', FIELD.width / 2 + 150, 320);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Charged curl shots · Stamina · Passing triangles · 2 × 60 s halves', FIELD.width / 2, 375);
    ctx.fillText('Golden-goal extra time, then penalties if still level', FIELD.width / 2, 402);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('WASD / arrows — move      Space — hold to charge, release to shoot', FIELD.width / 2, 460);
    ctx.fillText('X — pass      Shift — sprint (drains stamina)      P — pause', FIELD.width / 2, 490);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) ctx.fillText('Press Enter or click to kick off', FIELD.width / 2, 560);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(16, 10, 36, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('FULL-TIME', FIELD.width / 2, 180);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(`${TEAMS.home.name}  ${state.score.home} – ${state.score.away}  ${TEAMS.away.name}`, FIELD.width / 2, 260);
    const winner = state.winner ? TEAMS[state.winner] : null;
    ctx.font = `26px ${FONT}`;
    ctx.fillStyle = winner ? winner.kit : PALETTE.muted;
    ctx.fillText(winner ? `${winner.name} win the match!` : 'A draw under the Senja lights.', FIELD.width / 2, 320);
    if (state.penalties) {
      ctx.fillStyle = PALETTE.muted; ctx.font = `18px ${FONT}`;
      ctx.fillText(`Penalties: ${state.penalties.homeMade} – ${state.penalties.awayMade}`, FIELD.width / 2, 360);
    }
    ctx.fillStyle = PALETTE.text; ctx.font = `18px ${FONT}`;
    ctx.fillText(`Goals in the match: ${state.goalCount}`, FIELD.width / 2, 400);
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = PALETTE.gold; ctx.font = `bold 22px ${FONT}`;
      ctx.fillText('Press Enter to play again', FIELD.width / 2, 480);
    }
  }

  function drawPenalties(state) {
    const pen = state.penalties;
    if (!pen) return;
    // The strip sits below the scoreboard (y 8–62), in the stands band above
    // the pitch (y 108), so the scoreboard stays readable during the shootout.
    ctx.fillStyle = 'rgba(16, 10, 36, 0.55)';
    ctx.fillRect(0, 66, FIELD.width, 42);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.banner; ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('PENALTY SHOOTOUT', FIELD.width / 2, 80);
    ctx.fillStyle = PALETTE.text; ctx.font = `16px ${FONT}`;
    ctx.fillText(`SEN ${pen.homeMade} (${pen.homeTaken})  —  BUL ${pen.awayMade} (${pen.awayTaken})   ·   Round ${pen.round} of ${MATCH.penaltiesRounds}`, FIELD.width / 2, 100);
    if (pen.kick && pen.kick.team === 'home' && pen.kick.state === 'aim') {
      const cy = PITCH.y + PITCH.height / 2;
      const gx = PITCH.x + PITCH.width;
      const ay = cy + pen.kick.aim * GOAL.halfHeight * 0.85;
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(state.ball.x, state.ball.y); ctx.lineTo(gx - 8, ay); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(gx - 8, ay, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.text; ctx.font = `bold 18px ${FONT}`;
      ctx.fillText('Aim with ← →, hold Space for power, release to shoot!', FIELD.width / 2, FIELD.height - 40);
    }
    if (pen.result) {
      ctx.fillStyle = pen.result === 'GOAL!' ? PALETTE.banner : PALETTE.text;
      ctx.font = `bold 48px ${FONT}`;
      ctx.fillText(pen.result, FIELD.width / 2, FIELD.height / 2 - 60);
    }
  }

  function draw(state, screen, controlled) {
    drawStands(state);
    drawPitch();
    drawGoal(PITCH.x, true);
    drawGoal(PITCH.x + PITCH.width, false);
    const passTarget = state.passTarget && state.passFlash > 0 ? state.passTarget : null;
    for (const p of state.players) {
      drawPlayer(p, p === controlled, p === passTarget, state.time);
    }
    drawBall(state.ball, state.time);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, controlled);
    if (state.phase === 'penalties' && screen !== SCREEN_OVER) drawPenalties(state);
    if (screen !== SCREEN_OVER) drawBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    if (screen === SCREEN_OVER) drawFullTime(state);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(16, 10, 36, 0.66)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.text; ctx.font = `bold 48px ${FONT}`;
      ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
      ctx.fillStyle = PALETTE.muted; ctx.font = `20px ${FONT}`;
      ctx.fillText('Press P to resume', FIELD.width / 2, FIELD.height / 2 + 30);
    }
  }

  return { draw, fit };
}
