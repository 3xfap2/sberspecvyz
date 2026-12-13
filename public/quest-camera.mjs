export function cameraRelativeDirection(side, forward, yaw) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { x: -side * cos - forward * sin, z: side * sin - forward * cos };
}

export function createQuestCamera({ B, camera, canvas, viewPicker, mouseLock, level, signal }) {
  const focus = new B.Vector3(level.start.x, 0, level.start.z);
  const target = new B.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  let yaw = 0;
  let pitch = level.adventure ? .27 : .29;
  let snap = true;
  let pointer = null;
  let suppressPick = false;
  viewPicker.value = 'follow';

  function turn(dx, dy) {
    yaw = (yaw + dx * .006) % (2 * Math.PI);
    pitch = clamp(pitch + dy * .004, .13, .68);
  }

  function syncMouseLock() {
    const locked = document.pointerLockElement === canvas;
    mouseLock.textContent = locked ? 'Отпустить мышь' : 'Захватить мышь';
    mouseLock.setAttribute('aria-pressed', String(locked));
  }
  mouseLock.hidden = typeof canvas.requestPointerLock !== 'function' || matchMedia('(pointer: coarse)').matches;
  mouseLock.addEventListener('click', async () => {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
      return;
    }
    if (viewPicker.value === 'map') {
      viewPicker.value = 'follow';
      viewPicker.dispatchEvent(new Event('change'));
    }
    try { await canvas.requestPointerLock(); }
    catch { mouseLock.textContent = 'Для обзора перетащи сцену'; }
  }, { signal });
  document.addEventListener('pointerlockchange', syncMouseLock, { signal });
  document.addEventListener('pointerlockerror', () => {
    mouseLock.textContent = 'Для обзора перетащи сцену';
  }, { signal });
  document.addEventListener('mousemove', event => {
    if (document.pointerLockElement === canvas) turn(event.movementX, event.movementY);
  }, { signal });
  signal.addEventListener('abort', () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    mouseLock.setAttribute('aria-pressed', 'false');
    mouseLock.textContent = 'Захватить мышь';
  }, { once: true });

  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || !event.isPrimary || document.pointerLockElement === canvas) return;
    suppressPick = false;
    if (viewPicker.value === 'map') return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!suppressPick && Math.hypot(dx, dy) < 6) return;
    if (!suppressPick) {
      suppressPick = true;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('is-looking');
    }
    turn(dx, dy);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  }, { signal });
  function endDrag(event) {
    if (pointer?.id !== event.pointerId) return;
    pointer = null;
    canvas.classList.remove('is-looking');
  }
  window.addEventListener('pointerup', endDrag, { signal });
  window.addEventListener('pointercancel', endDrag, { signal });
  canvas.addEventListener('lostpointercapture', endDrag, { signal });
  signal.addEventListener('abort', () => canvas.classList.remove('is-looking'), { once: true });

  window.addEventListener('keydown', event => {
    if (viewPicker.value === 'map' || /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)) return;
    if (event.code === 'KeyQ' || event.code === 'KeyE') turn(event.code === 'KeyQ' ? -22 : 22, 0);
  }, { signal });
  viewPicker.addEventListener('change', () => {
    if (viewPicker.value === 'map' && document.pointerLockElement === canvas) document.exitPointerLock();
    snap = true;
    suppressPick = false;
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = null;
    canvas.classList.remove('is-looking');
  }, { signal });

  function followDistance(point, dx, dz, distance) {
    let clear = distance;
    for (const obstacle of level.obstacles) {
      const ox = obstacle.x - point.x;
      const oz = obstacle.z - point.z;
      const along = ox * dx + oz * dz;
      if (along <= 0 || along >= clear || along * Math.tan(pitch) + .98 > 2.55) continue;
      if (Math.hypot(ox - along * dx, oz - along * dz) < obstacle.radius + .21) {
        clear = Math.max(1.7, along - obstacle.radius - .25);
      }
    }
    if (level.adventure) {
      if (dz < 0 && point.z + dz * clear < -28.65) clear = Math.max(.45,(point.z+28.65)/-dz);
      if (Math.abs(point.z)<8 && point.x < -5) clear = Math.min(clear, 3.4);
      if (Math.abs(point.z) < 5 && point.x < -7 && Math.abs(dx) > .05) {
        clear = Math.min(clear,Math.max(.5,(Math.sign(dx)*1.8-10-point.x)/dx));
      }
    }
    return clear;
  }

  return {
    get yaw() { return viewPicker.value === 'map' ? 0 : yaw; },
    get firstPerson() { return viewPicker.value === 'first'; },
    get dragging() { return suppressPick; },
    direction: (side, forward) => cameraRelativeDirection(side, forward, viewPicker.value === 'map' ? 0 : yaw),
    update(state, dt, aspect) {
      if (viewPicker.value === 'map') {
        camera.mode = B.Camera.ORTHOGRAPHIC_CAMERA;
        const half = Math.max(9.4, 11.6 / aspect) * (level.scale || 1);
        camera.orthoLeft = -half * aspect;
        camera.orthoRight = half * aspect;
        camera.orthoBottom = -half;
        camera.orthoTop = half;
        camera.position.set(0, 20 * (level.scale || 1), 19 * (level.scale || 1));
        camera.setTarget(target.set(0, 0, 0));
        snap = true;
        return;
      }

      camera.mode = B.Camera.PERSPECTIVE_CAMERA;
      camera.fov = aspect < 1 ? 1.18 : 1.01;
      const reset = Math.hypot(state.x - focus.x, state.z - focus.z) > 3;
      const step = snap || reduced || reset ? 1 : 1 - Math.exp(-13 * dt);
      focus.x += (state.x - focus.x) * step;
      focus.z += (state.z - focus.z) * step;
      snap = false;
      const dx = Math.sin(yaw);
      const dz = Math.cos(yaw);
      if (viewPicker.value === 'first') {
        camera.position.set(focus.x, 1.18, focus.z);
        target.set(focus.x - dx, 1.18 - Math.tan(pitch - .29), focus.z - dz);
      } else {
        const distance = followDistance(focus, dx, dz, level.adventure ? 6.4 : aspect < 1 ? 5.25 : 5.8);
        camera.position.set(focus.x + dx * distance, 1.15 + Math.tan(pitch) * distance, focus.z + dz * distance);
        target.set(focus.x - dx * .88, 1.1, focus.z - dz * .88);
      }
      camera.setTarget(target);
    },
  };
}
