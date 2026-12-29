window.PrismPhases[28] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 88, y: 295, nozzleOffset: 38 };
  const mirror = { x: 236, y: 295, halfLength: 38, angle: 0, min: -28, max: 28 };
  const RX_RADIUS = 23;
  const ARC_DIST = 285;

  const receivers = [
    { id: "RX-1", name: "CYAN", color: "#3ea9ba", beamAngle: -36, mirrorAngle: -18, x: Math.round(mirror.x + ARC_DIST * Math.cos(-36 * L.DEG)), y: Math.round(mirror.y + ARC_DIST * Math.sin(-36 * L.DEG)), locked: false },
    { id: "RX-2", name: "VIOLET", color: "#8b6fd9", beamAngle: -12, mirrorAngle: -6, x: Math.round(mirror.x + ARC_DIST * Math.cos(-12 * L.DEG)), y: Math.round(mirror.y + ARC_DIST * Math.sin(-12 * L.DEG)), locked: false },
    { id: "RX-3", name: "AMBER", color: "#e59a3a", beamAngle: 12, mirrorAngle: 6, x: Math.round(mirror.x + ARC_DIST * Math.cos(12 * L.DEG)), y: Math.round(mirror.y + ARC_DIST * Math.sin(12 * L.DEG)), locked: false },
    { id: "RX-4", name: "LIME", color: "#7db33f", beamAngle: 36, mirrorAngle: 18, x: Math.round(mirror.x + ARC_DIST * Math.cos(36 * L.DEG)), y: Math.round(mirror.y + ARC_DIST * Math.sin(36 * L.DEG)), locked: false }
  ];

  // Required sequence: RX-2 → RX-4 → RX-1 → RX-3
  const SEQUENCE = [1, 3, 0, 2];

  // Moving obstacles sweeping vertically across the mid-corridor
  const obstacles = [
    { id: "OBS-1", x: 375, baseY: 225, amp: 70, halfW: 11, halfH: 34, y: 225, phase: 0 },
    { id: "OBS-2", x: 435, baseY: 365, amp: 70, halfW: 11, halfH: 34, y: 365, phase: Math.PI }
  ];

  // Rotating optical gate at x = 325, y = 295 (slot opens twice per revolution)
  const gate = { x: 325, y: 295, radius: 52, angle: 0, speed: 1.35 };

  let shell = null;
  let angleInput = null;
  let angleOutput = null;
  let stepEl = null;
  let gateEl = null;
  let chips = [];
  let rxButtons = [];

  let simTime = 0;
  let stepIndex = 0;
  let completed = false;
  let pulse = 0;
  let draggingMirror = false;
  let hoverTarget = null;
  let activeBeam = null;

  function updateDynamics() {
    obstacles.forEach((o) => {
      o.y = o.baseY + o.amp * Math.sin(simTime * 1.1 + o.phase);
    });
    gate.angle = (simTime * gate.speed) % (Math.PI * 2);
  }

  function isGateOpen() {
    // Gate slot is aligned horizontally when |sin(gate.angle)| < 0.42
    return Math.abs(Math.sin(gate.angle)) < 0.42;
  }

  function rayObsHit(origin, dir, obs) {
    const minX = obs.x - obs.halfW;
    const maxX = obs.x + obs.halfW;
    const minY = obs.y - obs.halfH;
    const maxY = obs.y + obs.halfH;
    let best = null;
    [
      [{ x: minX, y: minY }, { x: minX, y: maxY }],
      [{ x: maxX, y: minY }, { x: maxX, y: maxY }]
    ].forEach(([p1, p2]) => {
      const h = L.raySegmentHit(origin, dir, p1, p2);
      if (h && (!best || h.t < best.t)) best = { type: "obs", id: obs.id, t: h.t, point: h.point };
    });
    return best;
  }

  function traceBeam() {
    const src = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    const origin = { x: mirror.x, y: mirror.y };
    const dir = L.reflectDir({ x: 1, y: 0 }, mirror.angle);
    let best = null;

    if (!isGateOpen()) {
      const gh = L.rayCircleHit(origin, dir, gate, 14);
      if (gh) best = { type: "gate", t: gh.t, point: { x: origin.x + dir.x * gh.t, y: origin.y + dir.y * gh.t } };
    }

    obstacles.forEach((o) => {
      const oh = rayObsHit(origin, dir, o);
      if (oh && (!best || oh.t < best.t)) best = oh;
    });

    receivers.forEach((rx, idx) => {
      const rh = L.rayCircleHit(origin, dir, rx, RX_RADIUS);
      if (rh && (!best || rh.t < best.t)) {
        best = { type: "rx", index: idx, t: rh.t, point: { x: rx.x, y: rx.y } };
      }
    });

    if (best) return { src, origin, end: best.point, hit: best };
    const t = Math.min(L.rayBoundsHit(origin, dir), 340);
    return { src, origin, end: { x: origin.x + dir.x * t, y: origin.y + dir.y * t }, hit: null };
  }

  function updateUI() {
    if (!stepEl) return;
    angleOutput.textContent = L.formatAngle(mirror.angle);
    stepEl.textContent = `${stepIndex} / ${SEQUENCE.length}`;
    const open = isGateOpen();
    gateEl.textContent = open ? "GATE OPEN" : "GATE CLOSED";
    gateEl.className = open ? "ready" : "blocked";

    chips.forEach((c, i) => {
      c.classList.toggle("done", i < stepIndex);
      c.classList.toggle("next", i === stepIndex && !completed);
    });
    rxButtons.forEach((btn, idx) => {
      btn.classList.toggle("active", receivers[idx].locked);
      btn.disabled = completed;
    });
  }

  function triggerShot(trace) {
    if (completed) return;
    if (!trace.hit || trace.hit.type === "gate" || trace.hit.type === "obs") {
      const reason = trace.hit && trace.hit.type === "gate"
        ? "Blocked by rotating optical gate! Wait for GATE OPEN."
        : trace.hit && trace.hit.type === "obs"
          ? `Blocked by moving obstacle ${trace.hit.id}!`
          : "Beam missed all receivers.";
      activeBeam = { end: trace.end, color: "#ff9e62", ok: false, rxIdx: -1, progress: 0, evaluated: true };
      shell.setHint(reason);
      return;
    }

    const rxIdx = trace.hit.index;
    const rx = receivers[rxIdx];
    const ok = rxIdx === SEQUENCE[stepIndex];
    activeBeam = { end: trace.end, color: ok ? rx.color : "#d96d68", ok, rxIdx, progress: 0, evaluated: false };
    shell.hideHint();
  }

  function evaluateBeam() {
    if (!activeBeam || activeBeam.evaluated) return;
    activeBeam.evaluated = true;
    const rx = receivers[activeBeam.rxIdx];

    if (activeBeam.ok) {
      rx.locked = true;
      stepIndex += 1;
      if (stepIndex >= SEQUENCE.length) {
        completed = true;
        shell.scheduleTimer(() => {
          shell.showSuccess("Four receivers synchronised", "NEXT: PHASE 29");
        }, 280);
      } else {
        const next = receivers[SEQUENCE[stepIndex]];
        shell.setHint(`${rx.id} locked! Next: ${next.id} (${next.name}) when gate & obstacles clear.`);
      }
    } else {
      stepIndex = 0;
      receivers.forEach((r) => { r.locked = false; });
      const first = receivers[SEQUENCE[0]];
      shell.setHint(`Wrong sequence (${rx.id})! Resetting — start with ${first.id} (${first.name}).`);
    }
    updateUI();
  }

  function aimAndFire(idx) {
    if (completed) return;
    mirror.angle = receivers[idx].mirrorAngle;
    if (angleInput) angleInput.value = String(mirror.angle);
    updateUI();
    triggerShot(traceBeam());
  }

  function fire() {
    if (completed) return;
    triggerShot(traceBeam());
  }

  function reset() {
    shell.clearTimers();
    mirror.angle = 0;
    if (angleInput) angleInput.value = "0";
    stepIndex = 0;
    completed = false;
    activeBeam = null;
    receivers.forEach((r) => { r.locked = false; });
    shell.hideSuccess();
    const first = receivers[SEQUENCE[0]];
    shell.setHint(`Synchronise RX-2 → RX-4 → RX-1 → RX-3 past moving obstacles & rotating gate. Start: ${first.id}.`);
    updateUI();
  }

  function findTarget(point) {
    if (Math.hypot(point.x - mirror.x, point.y - mirror.y) <= mirror.halfLength + 12) return { type: "mirror" };
    for (let i = 0; i < receivers.length; i++) {
      if (Math.hypot(point.x - receivers[i].x, point.y - receivers[i].y) <= RX_RADIUS + 10) return { type: "rx", index: i };
    }
    return null;
  }

  return {
    id: 28,
    level: 3,
    title: "Prism Lab — Level 3 Phase 28",
    eyebrow: "LEVEL 3 · PHASE 28 / FOUR RECEIVER SYNCHRONISATION",
    heading: "Synchronise 4 receivers past gates",
    objective: "Activate RX-2 → RX-4 → RX-1 → RX-3 in sequence while timing moving obstacles and the rotating optical gate.",
    nextPhase: 29,
    mount(api) {
      shell = api;
      const seqHtml = SEQUENCE.map((idx, i) => {
        const rx = receivers[idx];
        const arrow = i < SEQUENCE.length - 1 ? "<i>→</i>" : "";
        return `<span class="lock-chip" id="s28c${i}" style="--chip-color:${rx.color}"><b></b>${rx.id}</span>${arrow}`;
      }).join("");

      shell.statusOverlay.innerHTML = `
        <div class="lock-strip" aria-label="Four receiver sync status">
          <p>SYNC SEQUENCE <b id="s28Step">0 / 4</b></p>
          <div class="lock-seq">${seqHtml}</div>
          <div class="split-meta">
            <span>ROTATING GATE</span>
            <b id="s28Gate">GATE OPEN</b>
          </div>
        </div>`;

      shell.controlsBar.className = "controls lock-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle">
          <label for="s28Angle">M-01</label>
          <input id="s28Angle" type="range" min="-28" max="28" step="1" value="0" />
          <output id="s28AngleVal" for="s28Angle">0°</output>
        </div>
        <div class="switch-btn-group">
          ${receivers.map((rx, idx) => `<button class="switch-btn" data-rx="${idx}" type="button" style="--sw-color:${rx.color}"><i></i>${rx.id}</button>`).join("")}
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button"><span class="fire-dot"></span>FIRE BEAM</button>`;

      angleInput = document.getElementById("s28Angle");
      angleOutput = document.getElementById("s28AngleVal");
      stepEl = document.getElementById("s28Step");
      gateEl = document.getElementById("s28Gate");
      chips = SEQUENCE.map((_, i) => document.getElementById(`s28c${i}`));
      rxButtons = [...shell.controlsBar.querySelectorAll(".switch-btn")];

      angleInput.addEventListener("input", () => {
        mirror.angle = Number(angleInput.value);
        updateUI();
      });
      rxButtons.forEach((btn) => btn.addEventListener("click", () => aimAndFire(Number(btn.dataset.rx))));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (!completed) simTime += dt;
      updateDynamics();
      updateUI();
      if (activeBeam && activeBeam.progress < 1) {
        activeBeam.progress = Math.min(1, activeBeam.progress + dt * 3.5);
        if (activeBeam.progress >= 1) evaluateBeam();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / FOUR-RECEIVER SYNCHRONISATION");
      L.drawBench(ctx, "TIME MOVING OBSTACLES & ROTATING GATE · CLICK RECEIVER OR PRESS SPACE", "LEVEL 3 · PHASE 28 OF 30");

      // Rotating optical gate
      const open = isGateOpen();
      ctx.save();
      ctx.translate(gate.x, gate.y);
      ctx.rotate(gate.angle);
      ctx.strokeStyle = open ? "#84a91f" : "#d96d68";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, gate.radius, 0.35, Math.PI - 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, gate.radius, Math.PI + 0.35, Math.PI * 2 - 0.35);
      ctx.stroke();
      ctx.restore();

      // Moving obstacles
      obstacles.forEach((o) => {
        ctx.save();
        ctx.fillStyle = "#2b3733";
        L.roundedRect(ctx, o.x - o.halfW, o.y - o.halfH, o.halfW * 2, o.halfH * 2, 3);
        ctx.fill();
        ctx.strokeStyle = "#18211f";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirror.x, mirror.y + 26, "#3ea9ba");

      const trace = traceBeam();
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      ctx.strokeStyle = trace.hit && trace.hit.type === "rx" ? receivers[trace.hit.index].color : "#98a49c";
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trace.src.x, trace.src.y);
      ctx.lineTo(trace.origin.x, trace.origin.y);
      ctx.lineTo(trace.end.x, trace.end.y);
      ctx.stroke();
      ctx.restore();

      if (activeBeam) {
        const p1 = Math.min(1, activeBeam.progress * 2);
        const p2 = Math.max(0, Math.min(1, (activeBeam.progress - 0.3) / 0.7));
        L.drawLaserSegment(ctx, trace.src, trace.origin, "#edf6cf", p1, pulse, 0, true);
        if (p2 > 0) L.drawLaserSegment(ctx, trace.origin, activeBeam.end, activeBeam.color, p2, pulse, 1, activeBeam.rxIdx !== -1);
      }

      L.drawEmitter(ctx, emitter, "SYNC / 4-CH", "#edf6cf");
      L.drawMirrorSurface(ctx, mirror, { active: true, hovered: Boolean(hoverTarget && hoverTarget.type === "mirror") || draggingMirror, moving: false });

      receivers.forEach((rx, idx) => {
        const hovered = hoverTarget && hoverTarget.type === "rx" && hoverTarget.index === idx;
        ctx.save();
        ctx.translate(rx.x, rx.y);
        ctx.fillStyle = rx.locked ? "#eef4df" : "#dce2d6";
        ctx.strokeStyle = rx.locked || hovered ? rx.color : "#7e8a82";
        ctx.lineWidth = rx.locked || hovered ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, RX_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = rx.color;
        ctx.globalAlpha = rx.locked ? 1 : 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, rx.locked ? 10 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (rx.locked) {
          ctx.fillStyle = "#fff";
          ctx.font = '700 11px "Manrope", sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("✓", 0, 0.5);
        }
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#27322f";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(rx.id, 0, -RX_RADIUS - 7);
        ctx.restore();
      });
    },
    onPointerDown(point) {
      const t = findTarget(point);
      if (!t) return false;
      if (t.type === "rx") { aimAndFire(t.index); return true; }
      draggingMirror = true;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingMirror) {
        const ang = Math.atan2(point.y - mirror.y, point.x - mirror.x) / L.DEG;
        mirror.angle = L.clamp(Math.round(ang / 2), mirror.min, mirror.max);
        if (angleInput) angleInput.value = String(mirror.angle);
        updateUI();
        return;
      }
      hoverTarget = findTarget(point);
      shell.canvas.classList.toggle("can-grab", Boolean(hoverTarget));
    },
    onPointerUp() {
      draggingMirror = false;
      shell.canvas.classList.remove("is-dragging");
    },
    fire,
    reset
  };
})();
