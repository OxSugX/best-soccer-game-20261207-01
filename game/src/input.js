// Lapangan Senja — keyboard and mouse, read as one input snapshot per frame.
// WASD / arrows move, Space shoots (hold to charge, release to strike), X passes,
// Shift sprints, P pauses, Enter starts. Mouse click also starts / confirms.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

export function createInput(target) {
  const keys = new Set();
  const pressed = new Set();
  let mousePressed = false;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  }
  function onKeyUp(event) { keys.delete(event.code); }
  function onMouseDown() { mousePressed = true; }
  function onMouseUp() {}
  function onBlur() { keys.clear(); }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('mousedown', onMouseDown);
  target.addEventListener('mouseup', onMouseUp);
  target.addEventListener('blur', onBlur);

  return {
    /** The movement + action snapshot the world steps on. Consumes one-frame presses. */
    read() {
      const mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const snap = {
        mx, my,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        shootHeld: keys.has('Space'),
        shootPressed: pressed.has('Space'),
        passPressed: pressed.has('KeyX'),
        confirm: pressed.has('Enter') || pressed.has('NumpadEnter') || mousePressed,
        pause: pressed.has('KeyP') || pressed.has('Escape'),
      };
      // A release is a key that was held last frame and is not held now.
      snap.shootReleased = this._wasShooting && !keys.has('Space');
      this._wasShooting = keys.has('Space');
      pressed.clear();
      mousePressed = false;
      return snap;
    },
    _wasShooting: false,
    destroy() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('mousedown', onMouseDown);
      target.removeEventListener('mouseup', onMouseUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
