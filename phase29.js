window.PrismPhases[29] = (() => {
  const L = window.PrismLab;

  const MAX_ENERGY = 120;
  const ROTATE_COST = 5;
  const FIRE_COST = 15;
  const STEP_DEG = 15;

  const emitter = { x: 86, y: 290, nozzleOffset: 36 };
  const prism = { id: "P-1", x: 215, y: 290, radius: 34, angle: 0, halfSpread: 24 };

  // Moving mirror M-2 (upper) & static mirror M-3 (lower)
  const INITIAL_ANGLES = [-30, 30];
  const mirrors = [
    { id: "M-2", x: 420, y: 195, baseY: 195, amp: 45, halfLength: 36, angle: INITIAL_ANGLES[0], min: -45, max: 45, moving: true },
    { id: "M-3", x: 420, y: 385, halfLength: 36, angle: INITIAL_ANGLES[1], min: -45, max: 45, moving: false }
  ];

  // Timed gates in front of receivers
  const gates = [
    { x: 590, y: 195, halfH: 26, open: true },
    { x: 590, y: 385, halfH: 26, open: true }
  ];

  const receivers = [
    { id: "RX-R", name: "RED", color: "#e05a52", x: 760, y: 195, hitRadius: 24, locked: false },
    { id: "RX-B", name: "BLUE", color: "#4d86cf", x: 760, y: 385, hitRadius: 24, locked: false }
  ];

  let shell = null;
  let energyEl = null;
  let energyFillEl = null;
  let gateEl = null;
  let outputs = [];
  let rotateButtons = [];

  let simTime = 0;
  let pulse = 0;
  let energyLeft = MAX_ENERGY;
  let completed = false;
  let activeShot = null;

  function updateDynamics() {
    mirrors[0].y = mirrors[0].baseY + mirrors[0].amp * Math.sin(simTime * 0.9);
    const gateOpen = Math.sin(simTime * 1.4) > -0.25;
    gates[0].open = gateOpen;
    gates[1].open = gateOpen;
  }

  function traceDual() {
    const segments = [];
    const hitRx = [false, false];
    segments.push({ start: { x: emitter.x + emitter.nozzleOffset, y: emitter.y }, end: { x: prism.x, y: prism.y }, color: "#f2f8d8", stage: 0 });

    // Upper Red branch → M-2 → Gate 0 → RX-R
    const upDir = { x: Math.cos(-prism.halfSpread * L.DEG), y: Math.sin(-prism.halfSpread * L.DEG) };
    const { p1: m2p1, p2: m2p2 } = L.mirrorEndpoints(mirrors[0]);
    const h2 = L.raySegmentHit(prism, upDir, m2p1, m2p2);
    if (h2) {
      segments.push({ start: prism, end: h2.point, color: "#e05a52", stage: 1 });
      const rDir = L.reflectDir(upDir, mirrors[0].angle);
      if (!gates[0].open) {
        const gh = L.raySegmentHit(h2.point, rDir, { x: gates[0].x, y: gates[0].y - 30 }, { x: gates[0].x, y: gates[0].y + 30 });
        segments.push({ start: h2.point, end: gh ? gh.point : { x: gates[0].x, y: h2.point.y }, color: "#ff9e62", stage: 2 });
      } else {
        const rh = L.rayCircleHit(h2.point, rDir, receivers[0], receivers[0].hitRadius);
        if (rh) {
          hitRx[0] = true;
          segments.push({ start: h2.point, end: { x: receivers[0].x, y: receivers[0].y }, color: "#e05a52", stage: 2 });
        } else {
          const t = L.rayBoundsHit(h2.point, rDir);
          segments.push({ start: h2.point, end: { x: h2.point.x + rDir.x * t, y: h2.point.y + rDir.y * t }, color: "#e05a52", stage: 2 });
        }
      }
    }

    // Lower Blue branch → M-3 → Gate 1 → RX-B
    const dnDir = { x: Math.cos(prism.halfSpread * L.DEG), y: Math.sin(prism.halfSpread * L.DEG) };
    const { p1: m3p1, p2: m3p2 } = L.mirrorEndpoints(mirrors[1]);
    const h3 = L.raySegmentHit(prism, dnDir, m3p1, m3p2);
    if (h3) {
      segments.push({ start: prism, end: h3.point, color: "#4d86cf", stage: 1 });
      const rDir = L.reflectDir(dnDir, mirrors[1].angle);
      if (!gates[1].open) {
        const gh = L.raySegmentHit(h3.point, rDir, { x: gates[1].x, y: gates[1].y - 30 }, { x: gates[1].x, y: gates[1].y + 30 });
        segments.push({ start: h3.point, end: gh ? gh.point : { x: gates[1].x, y: h3.point.y }, color: "#ff9e62", stage: 2 });
      } else {
        const rh = L.rayCircleHit(h3.point, rDir, receivers[1], receivers[1].hitRadius);
        if (rh) {
          hitRx[1] = true;
          segments.push({ start: h3.point, end: { x: receivers[1].x, y: receivers[1].y }, color: "#4d86cf", stage: 2 });
        } else {
          const t = L.rayBoundsHit(h3.point, rDir);
          segments.push({ start: h3.point, end: { x: h3.point.x + rDir.x * t, y: h3.point.y + rDir.y * t }, color: "#4d86cf", stage: 2 });
        }
      }
    }

    return { segments, hitRx };
  }

  function updateUI() {
    if (!energyEl) return;
    energyEl.textContent = `${energyLeft} / ${MAX_ENERGY} E`;
    energyFillEl.style.width = `${L.clamp((energyLeft / MAX_ENERGY) * 100, 0, 100)}%`;
    energyFillEl.classList.toggle("low", energyLeft <= 30);
    gateEl.textContent = gates[0].open ? "GATES OPEN" : "GATES CLOSED";
    gateEl.className = gates[0].open ? "ready" : "blocked";
    mirrors.forEach((m, i) => { outputs[i].textContent = L.formatAngle(m.angle); });
    rotateButtons.forEach((btn) => {
      const idx = Number(btn.dataset.mirror);
      const dir = Number(btn.dataset.dir);
      const next = mirrors[idx].angle + dir * STEP_DEG;
      btn.disabled = completed || energyLeft < ROTATE_COST || next < mirrors[idx].min || next > mirrors[idx].max;
    });
  }

  function rotateMirror(idx, dir) {
    if (completed || energyLeft < ROTATE_COST) return;
    const next = mirrors[idx].angle + dir * STEP_DEG;
    if (next < mirrors[idx].min || next > mirrors[idx].max) return;
    mirrors[idx].angle = next;
    energyLeft -= ROTATE_COST;
    updateUI();
  }

  function fire() {
    if (completed) return;
    if (energyLeft < FIRE_COST) {
      shell.setHint("Energy depleted (< 15 E). Press RESET to recharge.");
      return;
    }
    energyLeft -= FIRE_COST;
    updateDynamics();
    activeShot = { trace: traceDual(), progress: 0, evaluated: false };
    shell.hideHint();
    updateUI();
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m, i) => { m.angle = INITIAL_ANGLES[i]; });
    receivers.forEach((r) => { r.locked = false; });
    energyLeft = MAX_ENERGY;
    completed = false;
    activeShot = null;
    simTime = 0;
    shell.hideSuccess();
    shell.setHint("Set M-2 (-15° / 0°) & M-3 (+15° / 0°) within 120 E, then fire when M-2 aligns & gates open.");
    updateDynamics();
    updateUI();
  }

  function evaluateShot() {
    if (!activeShot || activeShot.evaluated) return;
    activeShot.evaluated = true;
    const [r0, r1] = activeShot.trace.hitRx;
    if (r0) receivers[0].locked = true;
    if (r1) receivers[1].locked = true;

    if (receivers[0].locked && receivers[1].locked) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess(`Ultimate Prism solved (${energyLeft} E left)`, "NEXT: PHASE 30");
      }, 300);
    } else {
      shell.setHint(`RX-R: ${receivers[0].locked ? "OK" : "OPEN"} · RX-B: ${receivers[1].locked ? "OK" : "OPEN"}. Time M-2 & open gates.`);
    }
  }

  return {
    id: 29,
    level: 3,
    title: "Prism Lab — Level 3 Phase 29",
    eyebrow: "LEVEL 3 · PHASE 29 / ULTIMATE PRISM CHALLENGE",
    heading: "Master all optical mechanics",
    objective: "Combine prism splitting, colour matching, moving mirror M-2, timed gates, and a 120 E budget to lock both receivers.",
    nextPhase: 30,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="overload-strip" aria-label="Ultimate prism status">
          <p>CAPACITOR <b id="p29E">120 / 120 E</b></p>
          <div class="energy-bar" style="margin-bottom:8px">
            <div class="energy-fill" id="p29Fill" style="width:100%"></div>
          </div>
          <div class="split-meta">
            <span>TIMED GATES</span>
            <b id="p29Gate">GATES OPEN</b>
          </div>
        </div>`;

      shell.controlsBar.className = "controls sync22-controls";
      shell.controlsBar.innerHTML =
        mirrors.map((m, idx) => `
          <div class="step-control">
            <span class="step-id${m.moving ? " moving-tag" : ""}">${m.id}</span>
            <button class="mirror-step-btn" data-mirror="${idx}" data-dir="-1" type="button">↺</button>
            <output id="p29m${idx}">${L.formatAngle(m.angle)}</output>
            <button class="mirror-step-btn" data-mirror="${idx}" data-dir="1" type="button">↻</button>
          </div>`).join("") +
        `<button class="reset-button" id="resetButton" type="button">RESET</button>
         <button class="fire-button" id="fireButton" type="button"><span class="fire-dot"></span>FIRE BEAM</button>`;

      energyEl = document.getElementById("p29E");
      energyFillEl = document.getElementById("p29Fill");
      gateEl = document.getElementById("p29Gate");
      outputs = mirrors.map((_, i) => document.getElementById(`p29m${i}`));
      rotateButtons = [...shell.controlsBar.querySelectorAll(".mirror-step-btn")];
      rotateButtons.forEach((btn) => btn.addEventListener("click", () => rotateMirror(Number(btn.dataset.mirror), Number(btn.dataset.dir))));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);
      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (!completed) simTime += dt;
      updateDynamics();
      updateUI();
      if (activeShot && activeShot.progress < 1) {
        activeShot.progress = Math.min(1, activeShot.progress + dt * 1.4);
        if (activeShot.progress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / ULTIMATE PRISM CHALLENGE");
      L.drawBench(ctx, "ROTATE ±15° (-5E) · FIRE (-15E) · M-2 MOVES ON RAIL", "LEVEL 3 · PHASE 29 OF 30");

      // Gates
      gates.forEach((g) => {
        ctx.save();
        ctx.strokeStyle = g.open ? "rgba(132, 169, 31, 0.45)" : "#d96d68";
        ctx.lineWidth = g.open ? 2 : 6;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - g.halfH);
        ctx.lineTo(g.x, g.y + g.halfH);
        ctx.stroke();
        ctx.restore();
      });

      const live = traceDual();
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      live.segments.forEach((s) => {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.start.x, s.start.y);
        ctx.lineTo(s.end.x, s.end.y);
        ctx.stroke();
      });
      ctx.restore();

      if (activeShot) {
        activeShot.trace.segments.forEach((s, idx) => {
          const st = s.stage / 3;
          const en = (s.stage + 1) / 3;
          if (activeShot.progress <= st) return;
          const loc = Math.min(1, (activeShot.progress - st) / (en - st));
          L.drawLaserSegment(ctx, s.start, s.end, s.color, loc, pulse, idx * 0.3, true);
        });
      }

      L.drawEmitter(ctx, emitter, "WHITE / 120E", "#f2f8d8");

      // Draw Prism P-1
      ctx.save();
      ctx.translate(prism.x, prism.y);
      ctx.fillStyle = "rgba(218, 240, 242, 0.72)";
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(24, -28);
      ctx.lineTo(24, 28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#3a6973";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      mirrors.forEach((m, i) => {
        L.drawMirrorSurface(ctx, m, { active: true, moving: m.moving });
        ctx.save();
        ctx.fillStyle = "#27322f";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, i === 0 ? m.y - 42 : m.y + 44);
        ctx.restore();
      });

      receivers.forEach((rx) => {
        ctx.save();
        ctx.translate(rx.x, rx.y);
        ctx.fillStyle = rx.locked ? "#eef4df" : "#dce2d6";
        ctx.strokeStyle = rx.locked ? rx.color : "#b5bfb3";
        ctx.lineWidth = rx.locked ? 2.5 : 1.2;
        L.roundedRect(ctx, -26, -24, 52, 48, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = rx.color;
        ctx.globalAlpha = rx.locked ? 1 : 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, rx.locked ? 9 : 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#5c6861";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "left";
        ctx.fillText(`${rx.id} / ${rx.name}`, 34, 3);
        ctx.restore();
      });
    },
    onPointerDown() { return false; },
    onPointerMove() {},
    onPointerUp() {},
    fire,
    reset
  };
})();
