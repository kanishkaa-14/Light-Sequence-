window.PrismPhases[13] = (() => {
  const L = window.PrismLab;
  const emitter = { x: 96, y: 205, nozzleOffset: 40 };
  const receiver = { x: 840, y: 262, label: "RX-13", color: "#84a91f", beamColor: "#ff9e62", hitRadius: 26 };

  // Mirror angles (degrees): solution = (+45°, +45°, -15°)
  const INITIAL_ANGLES = [30, 60, 0];
  const OMEGA = 0.90; // Full oscillation ~7.0s; sync aligns every ~3.5s
  const SYNC_WINDOW = 0.19;

  const mirrors = [
    {
      id: "M-01",
      axis: "y",
      baseX: 290,
      baseY: 205,
      amp: 72,
      sign: 1,
      x: 290,
      y: 205,
      halfLength: 42,
      angle: INITIAL_ANGLES[0],
      min: -75,
      max: 75
    },
    {
      id: "M-02",
      axis: "x",
      baseX: 290,
      baseY: 395,
      amp: 76,
      sign: -1,
      x: 290,
      y: 395,
      halfLength: 42,
      angle: INITIAL_ANGLES[1],
      min: -75,
      max: 75
    },
    {
      id: "M-03",
      axis: "y",
      baseX: 610,
      baseY: 395,
      amp: 65,
      sign: 1,
      x: 610,
      y: 395,
      halfLength: 42,
      angle: INITIAL_ANGLES[2],
      min: -75,
      max: 75
    }
  ];

  let shell = null;
  let mirrorInputs = [];
  let mirrorOutputs = [];
  let syncBarFill = null;
  let syncDot = null;
  let syncStateEl = null;
  let bounceCountEl = null;
  let attemptsEl = null;

  let simTime = 0.7;
  let pulse = 0;
  let attempts = 0;
  let completed = false;
  let draggingIndex = -1;
  let hoverIndex = -1;

  // Snapshot of the fired laser pulse (freezes reflection path at fire moment for clarity)
  let activeShot = null;

  function updateMirrorPositions() {
    const wave = Math.sin(simTime * OMEGA);
    mirrors.forEach((m) => {
      if (m.axis === "y") {
        m.x = m.baseX;
        m.y = m.baseY + m.amp * m.sign * wave;
      } else {
        m.x = m.baseX + m.amp * m.sign * wave;
        m.y = m.baseY;
      }
    });
    return wave;
  }

  function traceOpticalPath() {
    const segments = [];
    const origin = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    let curOrigin = origin;
    let curDir = { x: 1, y: 0 };
    let lastMirror = -1;
    let hitReceiver = false;
    const hitMirrors = [];

    for (let step = 0; step < 5; step++) {
      let best = null;

      mirrors.forEach((m, idx) => {
        if (idx === lastMirror) return;
        const { p1, p2 } = L.mirrorEndpoints(m);
        const hit = L.raySegmentHit(curOrigin, curDir, p1, p2);
        if (hit && (!best || hit.t < best.t)) {
          best = { type: "mirror", index: idx, t: hit.t, point: hit.point };
        }
      });

      const rxHit = L.rayCircleHit(curOrigin, curDir, receiver, receiver.hitRadius);
      if (rxHit && (!best || rxHit.t < best.t)) {
        best = {
          type: "receiver",
          t: rxHit.t,
          point: { x: receiver.x - 10, y: receiver.y }
        };
      }

      if (!best) {
        const t = L.rayBoundsHit(curOrigin, curDir);
        const end = { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t };
        segments.push({ start: curOrigin, end, hit: false, stage: step });
        break;
      }

      segments.push({ start: curOrigin, end: best.point, hit: true, stage: step, hitType: best.type });
      if (best.type === "receiver") {
        hitReceiver = true;
        break;
      }

      lastMirror = best.index;
      hitMirrors.push(best.index);
      curOrigin = best.point;
      curDir = L.reflectDir(curDir, mirrors[best.index].angle);
    }

    return { segments, hitMirrors, hitReceiver };
  }

  function updateUI(wave, trace) {
    if (!syncDot) return;
    // Map sin(ωt) ∈ [-1, 1] onto meter 0..100%
    const pct = (wave + 1) * 50;
    syncDot.style.left = `${pct}%`;

    const inWindow = Math.abs(wave) <= SYNC_WINDOW;
    syncBarFill.classList.toggle("aligned", inWindow);
    syncDot.classList.toggle("aligned", inWindow);

    if (trace.hitReceiver) {
      syncStateEl.textContent = "LOCK READY";
      syncStateEl.className = "ready";
    } else if (inWindow) {
      syncStateEl.textContent = "SYNC WINDOW";
      syncStateEl.className = "window";
    } else {
      syncStateEl.textContent = "TRACKING";
      syncStateEl.className = "";
    }

    bounceCountEl.textContent = `${trace.hitMirrors.length} / 3`;
    attemptsEl.textContent = String(attempts);
  }

  function onAngleChange() {
    mirrors.forEach((m, i) => {
      m.angle = Number(mirrorInputs[i].value);
      mirrorOutputs[i].textContent = L.formatAngle(m.angle);
    });
    if (!completed) {
      activeShot = null;
      shell.hideSuccess();
    }
  }

  function fire() {
    if (completed) return;
    attempts += 1;
    shell.clearTimers();

    const wave = updateMirrorPositions();
    const trace = traceOpticalPath();
    activeShot = {
      trace,
      progress: 0,
      evaluated: false,
      inWindow: Math.abs(wave) <= SYNC_WINDOW
    };
    shell.hideHint();
    updateUI(wave, trace);
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = INITIAL_ANGLES[i];
      mirrorInputs[i].value = String(INITIAL_ANGLES[i]);
      mirrorOutputs[i].textContent = L.formatAngle(INITIAL_ANGLES[i]);
    });
    activeShot = null;
    attempts = 0;
    completed = false;
    simTime = 0.7;
    shell.hideSuccess();
    shell.setHint("Aim M-01, M-02 & M-03, then press FIRE BEAM (or Space) inside the sync window.");
  }

  function evaluateShot() {
    if (!activeShot || activeShot.evaluated) return;
    activeShot.evaluated = true;
    const t = activeShot.trace;

    if (t.hitReceiver) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("Moving reflector sequence locked", "NEXT: PHASE 14");
      }, 280);
    } else if (t.hitMirrors.length === 0) {
      shell.setHint("Missed M-01. Wait until M-01 crosses the center alignment tick before firing.");
    } else if (t.hitMirrors.length === 1) {
      shell.setHint("Bounced off M-01, missed M-02. Set M-01 near +45° and time the sync window.");
    } else if (t.hitMirrors.length === 2) {
      shell.setHint("Reached M-02, missed M-03. Set M-02 near +45° to send the beam straight right.");
    } else {
      shell.setHint("All 3 mirrors hit, beam missed RX-13. Tilt M-03 gently (~-15°) toward the receiver.");
    }
  }

  function drawRail(ctx, m) {
    ctx.save();
    ctx.strokeStyle = "#bcc5b9";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (m.axis === "y") {
      ctx.moveTo(m.baseX, m.baseY - m.amp - 12);
      ctx.lineTo(m.baseX, m.baseY + m.amp + 12);
    } else {
      ctx.moveTo(m.baseX - m.amp - 12, m.baseY);
      ctx.lineTo(m.baseX + m.amp + 12, m.baseY);
    }
    ctx.stroke();

    // Inner track groove
    ctx.strokeStyle = "#8f9b92";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Sync target bracket centered on the rail's optical intersection
    const distFromCenter = m.axis === "y" ? Math.abs(m.y - m.baseY) : Math.abs(m.x - m.baseX);
    const aligned = distFromCenter <= m.amp * SYNC_WINDOW;
    ctx.strokeStyle = aligned ? "#84a91f" : "rgba(132, 169, 31, 0.45)";
    ctx.lineWidth = aligned ? 2.5 : 1.5;
    if (m.axis === "y") {
      ctx.beginPath();
      ctx.moveTo(m.baseX - 18, m.baseY);
      ctx.lineTo(m.baseX - 7, m.baseY);
      ctx.moveTo(m.baseX + 7, m.baseY);
      ctx.lineTo(m.baseX + 18, m.baseY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(m.baseX, m.baseY - 18);
      ctx.lineTo(m.baseX, m.baseY - 7);
      ctx.moveTo(m.baseX, m.baseY + 7);
      ctx.lineTo(m.baseX, m.baseY + 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawReceiver(ctx, locked) {
    ctx.save();
    ctx.translate(receiver.x, receiver.y);

    ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = locked ? "#84a91f" : "#c0c8bc";
    ctx.lineWidth = locked ? 2.5 : 1;
    L.roundedRect(ctx, -38, -28, 76, 56, 5);
    ctx.fill();
    ctx.stroke();

    if (locked) {
      ctx.shadowColor = "#b9e45b";
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = locked ? "#84a91f" : "#6f7b74";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-10, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = locked ? "#b9e45b" : "#98a49c";
    ctx.beginPath();
    ctx.arc(-10, 0, locked ? 8.5 + Math.sin(pulse * 2) * 1.3 : 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = locked ? "#18211f" : "#6f7b74";
    ctx.font = '500 9px "DM Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(locked ? "OK" : "--", 12, 3);

    ctx.fillStyle = "#5c6861";
    ctx.textAlign = "center";
    ctx.fillText(`${receiver.label} / TIMED`, 0, -38);
    ctx.restore();
  }

  function findMirrorAt(point) {
    for (let i = 0; i < mirrors.length; i++) {
      if (Math.hypot(point.x - mirrors[i].x, point.y - mirrors[i].y) <= mirrors[i].halfLength + 12) {
        return i;
      }
    }
    return -1;
  }

  return {
    id: 13,
    title: "Prism Lab — Level 2 Phase 13",
    eyebrow: "PHASE 13 / MOVING REFLECTORS",
    heading: "Time the oscillating mirrors",
    objective: "Plan mirror angles around continuously sliding tracks and fire precisely when all three reflectors cross alignment.",
    nextPhase: 14,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="timing-strip" aria-label="Timing synchronization monitor">
          <p>SYNC MONITOR <b id="syncState">TRACKING</b></p>
          <div class="sync-track">
            <div class="sync-zone" id="syncZone"></div>
            <div class="sync-dot" id="syncDot"></div>
          </div>
          <div class="split-meta">
            <span>BOUNCES <b id="bounceCount">0 / 3</b></span>
            <span>SHOTS <b id="shotAttempts">0</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls split-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle">
          <label for="m1Angle">M-01</label>
          <input id="m1Angle" type="range" min="-75" max="75" step="1" value="${INITIAL_ANGLES[0]}" />
          <output id="m1Value" for="m1Angle">${L.formatAngle(INITIAL_ANGLES[0])}</output>
        </div>
        <div class="mini-angle">
          <label for="m2Angle">M-02</label>
          <input id="m2Angle" type="range" min="-75" max="75" step="1" value="${INITIAL_ANGLES[1]}" />
          <output id="m2Value" for="m2Angle">${L.formatAngle(INITIAL_ANGLES[1])}</output>
        </div>
        <div class="mini-angle">
          <label for="m3Angle">M-03</label>
          <input id="m3Angle" type="range" min="-75" max="75" step="1" value="${INITIAL_ANGLES[2]}" />
          <output id="m3Value" for="m3Angle">${L.formatAngle(INITIAL_ANGLES[2])}</output>
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      mirrorInputs = [1, 2, 3].map((n) => document.getElementById(`m${n}Angle`));
      mirrorOutputs = [1, 2, 3].map((n) => document.getElementById(`m${n}Value`));
      syncBarFill = document.getElementById("syncZone");
      syncDot = document.getElementById("syncDot");
      syncStateEl = document.getElementById("syncState");
      bounceCountEl = document.getElementById("bounceCount");
      attemptsEl = document.getElementById("shotAttempts");

      mirrorInputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      mirrors.forEach((m, i) => {
        m.angle = INITIAL_ANGLES[i];
      });
      simTime = 0.7;
      attempts = 0;
      completed = false;
      activeShot = null;
      const wave = updateMirrorPositions();
      updateUI(wave, traceOpticalPath());
      shell.hideSuccess();
      shell.setHint("Aim M-01, M-02 & M-03, then press FIRE BEAM (or Space) inside the sync window.");
    },
    update(dt) {
      pulse += dt * 3.0;
      if (!completed) {
        simTime += dt;
      }
      const wave = updateMirrorPositions();
      const liveTrace = traceOpticalPath();
      updateUI(wave, activeShot ? activeShot.trace : liveTrace);

      if (activeShot && activeShot.progress < 1) {
        activeShot.progress = Math.min(1, activeShot.progress + dt * 2.1);
        if (activeShot.progress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / HARMONIC MOVING REFLECTOR ARRAY");
      L.drawBench(
        ctx,
        "DRAG OR ADJUST SLIDERS · PRESS SPACE TO FIRE AT SYNC CROSSING",
        "PERIOD 7.0s · SYNC WINDOW ±0.21s"
      );

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, receiver.x, receiver.y + 28, completed ? "#84a91f" : "#9ea99e");

      // Draw fixed rails first
      mirrors.forEach((m) => drawRail(ctx, m));

      // Subtle dashed guide lines showing the nominal sync center geometry
      ctx.save();
      ctx.strokeStyle = "rgba(132, 169, 31, 0.16)";
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(emitter.x + emitter.nozzleOffset, emitter.y);
      ctx.lineTo(290, 205);
      ctx.lineTo(290, 395);
      ctx.lineTo(610, 395);
      ctx.lineTo(receiver.x - 10, receiver.y);
      ctx.stroke();
      ctx.restore();

      // Live dashed alignment preview ray
      const liveTrace = traceOpticalPath();
      if (!activeShot || !completed) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        ctx.strokeStyle = liveTrace.hitReceiver ? "#84a91f" : "#ff9e62";
        ctx.globalAlpha = liveTrace.hitReceiver ? 0.65 : 0.4;
        ctx.lineWidth = liveTrace.hitReceiver ? 2.4 : 1.75;
        liveTrace.segments.forEach((seg) => {
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Active fired beam
      if (activeShot) {
        const count = activeShot.trace.segments.length;
        activeShot.trace.segments.forEach((seg, idx) => {
          const segStart = idx / count;
          const segEnd = (idx + 1) / count;
          if (activeShot.progress <= segStart) return;
          const local = Math.min(1, (activeShot.progress - segStart) / (segEnd - segStart));
          L.drawLaserSegment(
            ctx,
            seg.start,
            seg.end,
            activeShot.trace.hitReceiver ? "#b9e45b" : "#ff9e62",
            local,
            pulse,
            idx,
            seg.hit
          );
        });
      }

      L.drawEmitter(ctx, emitter, "PULSE / 580nm", "#ffe2b8");

      mirrors.forEach((m, idx) => {
        L.drawMirrorSurface(ctx, m, {
          active: liveTrace.hitMirrors.includes(idx),
          hovered: hoverIndex === idx || draggingIndex === idx,
          moving: true
        });
        ctx.save();
        ctx.fillStyle = "rgba(237, 240, 233, 0.88)";
        const ly = m.axis === "y" ? m.y - 46 : m.y + 42;
        L.roundedRect(ctx, m.x - 40, ly - 10, 80, 18, 3);
        ctx.fill();
        ctx.fillStyle = "#27322f";
        ctx.font = '500 9px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 2);
        ctx.restore();
      });

      drawReceiver(ctx, Boolean(activeShot && activeShot.progress >= 1 && activeShot.trace.hitReceiver));
    },
    onPointerDown(point) {
      const idx = findMirrorAt(point);
      if (idx === -1) return false;
      draggingIndex = idx;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingIndex !== -1) {
        const m = mirrors[draggingIndex];
        const raw = Math.atan2(point.y - m.y, point.x - m.x) / L.DEG;
        let normalized = raw;
        while (normalized > 90) normalized -= 180;
        while (normalized < -90) normalized += 180;
        const clamped = L.clamp(Math.round(normalized), m.min, m.max);
        mirrorInputs[draggingIndex].value = String(clamped);
        onAngleChange();
        return;
      }
      hoverIndex = findMirrorAt(point);
      shell.canvas.classList.toggle("can-grab", hoverIndex !== -1);
    },
    onPointerUp() {
      draggingIndex = -1;
      shell.canvas.classList.remove("is-dragging");
    },
    fire,
    reset
  };
})();
