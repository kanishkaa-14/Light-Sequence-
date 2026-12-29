window.PrismPhases[21] = (() => {
  const L = window.PrismLab;

  // Level 3: Quantum Light Core — Interconnected Optical Chambers (α → β → γ)
  // Both sources must pass through matching aperture ports, cross inside the
  // central Quantum Core node in Chamber β, and lock both receivers in Chamber γ.
  const sources = [
    { id: "Q-A", key: "cyan", name: "CYAN", color: "#3ea9ba", x: 88, y: 180, nozzleOffset: 36 },
    { id: "Q-B", key: "violet", name: "VIOLET", color: "#8b6fd9", x: 88, y: 410, nozzleOffset: 36 }
  ];

  // Solution: M-A1 = +15°, M-B1 = -15°, M-A2 = +15°, M-B2 = -15°
  const INITIAL_ANGLES = [0, 0, -5, 5];
  const mirrors = [
    { id: "M-A1", group: "cyan", x: 200, y: 180, halfLength: 34, angle: INITIAL_ANGLES[0], min: -40, max: 40 },
    { id: "M-B1", group: "violet", x: 200, y: 410, halfLength: 34, angle: INITIAL_ANGLES[1], min: -40, max: 40 },
    { id: "M-A2", group: "cyan", x: 460, y: 330, halfLength: 34, angle: INITIAL_ANGLES[2], min: -40, max: 40 },
    { id: "M-B2", group: "violet", x: 460, y: 260, halfLength: 34, angle: INITIAL_ANGLES[3], min: -40, max: 40 }
  ];

  // Partition walls between chambers with narrow optical aperture ports
  const walls = [
    {
      id: "W-1",
      x: 330,
      yTop: 62,
      yBot: 492,
      ports: [
        { id: "AP-1A", y: 255, halfGap: 22 },
        { id: "AP-1B", y: 335, halfGap: 22 }
      ]
    },
    {
      id: "W-2",
      x: 635,
      yTop: 62,
      yBot: 492,
      ports: [
        { id: "AP-2B", y: 260, halfGap: 22 },
        { id: "AP-2A", y: 330, halfGap: 22 }
      ]
    }
  ];

  const coreNode = { x: 395, y: 295, radius: 22 };

  const receivers = [
    { id: "RX-B", key: "violet", name: "VIOLET", color: "#8b6fd9", x: 790, y: 260, hitRadius: 22 },
    { id: "RX-A", key: "cyan", name: "CYAN", color: "#3ea9ba", x: 790, y: 330, hitRadius: 22 }
  ];

  function buildWallSegments() {
    const segs = [];
    walls.forEach((w) => {
      const sorted = [...w.ports].sort((a, b) => a.y - b.y);
      let cursor = w.yTop;
      sorted.forEach((p) => {
        segs.push({ x: w.x, y1: cursor, y2: p.y - p.halfGap });
        cursor = p.y + p.halfGap;
      });
      segs.push({ x: w.x, y1: cursor, y2: w.yBot });
    });
    return segs;
  }
  const wallSegments = buildWallSegments();

  let shell = null;
  let inputs = [];
  let outputs = [];
  let chipA = null;
  let chipB = null;
  let chipCore = null;
  let statusEl = null;

  let traceResult = null;
  let beamActive = false;
  let beamProgress = 0;
  let beamEvaluated = false;
  let completed = false;
  let pulse = 0;
  let draggingIndex = -1;
  let hoverIndex = -1;

  function traceSource(src) {
    const segments = [];
    let curOrigin = { x: src.x + src.nozzleOffset, y: src.y };
    let curDir = { x: 1, y: 0 };
    let lastMirror = -1;
    let lockedRx = -1;
    let hitWall = false;
    let passedCore = false;
    const hitMirrors = [];

    for (let step = 0; step < 5; step++) {
      let best = null;

      mirrors.forEach((m, idx) => {
        if (idx === lastMirror) return;
        const { p1, p2 } = L.mirrorEndpoints(m);
        const h = L.raySegmentHit(curOrigin, curDir, p1, p2);
        if (h && (!best || h.t < best.t)) {
          best = { type: "mirror", index: idx, t: h.t, point: h.point };
        }
      });

      wallSegments.forEach((ws) => {
        const h = L.raySegmentHit(curOrigin, curDir, { x: ws.x, y: ws.y1 }, { x: ws.x, y: ws.y2 });
        if (h && (!best || h.t < best.t)) {
          best = { type: "wall", t: h.t, point: h.point };
        }
      });

      receivers.forEach((rx, idx) => {
        const h = L.rayCircleHit(curOrigin, curDir, rx, rx.hitRadius);
        if (h && (!best || h.t < best.t)) {
          best = { type: "receiver", index: idx, t: h.t, point: { x: rx.x, y: rx.y } };
        }
      });

      const endPt = best
        ? best.point
        : (() => {
            const t = L.rayBoundsHit(curOrigin, curDir);
            return { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t };
          })();
      const maxT = best ? best.t : Infinity;

      const coreHit = L.rayCircleHit(curOrigin, curDir, coreNode, coreNode.radius);
      if (coreHit && coreHit.t < maxT) {
        passedCore = true;
      }

      segments.push({ start: curOrigin, end: endPt, color: src.color, hit: Boolean(best), stage: step });

      if (!best) break;
      if (best.type === "wall") {
        hitWall = true;
        break;
      }
      if (best.type === "receiver") {
        if (receivers[best.index].key === src.key) {
          lockedRx = best.index;
        }
        break;
      }

      lastMirror = best.index;
      hitMirrors.push(best.index);
      curOrigin = best.point;
      curDir = L.reflectDir(curDir, mirrors[best.index].angle);
    }

    return { segments, hitMirrors, lockedRx, hitWall, passedCore };
  }

  function computeTrace() {
    const cyan = traceSource(sources[0]);
    const violet = traceSource(sources[1]);
    const coreSynced = cyan.passedCore && violet.passedCore;
    const lockedCount = (cyan.lockedRx !== -1 ? 1 : 0) + (violet.lockedRx !== -1 ? 1 : 0);
    return { cyan, violet, coreSynced, lockedCount };
  }

  function updateUI(showLocks) {
    if (!statusEl) return;
    mirrors.forEach((m, i) => {
      outputs[i].textContent = L.formatAngle(m.angle);
    });

    const cyanOk = showLocks && traceResult.cyan.lockedRx !== -1;
    const violetOk = showLocks && traceResult.violet.lockedRx !== -1;
    const coreOk = traceResult.coreSynced;

    chipA.classList.toggle("locked", cyanOk);
    chipB.classList.toggle("locked", violetOk);
    chipCore.classList.toggle("locked", coreOk);

    statusEl.textContent = completed
      ? "ALIGNED"
      : `${traceResult.lockedCount} / 2 LOCKED`;
    statusEl.className = completed || traceResult.lockedCount === 2 ? "ready" : "";
  }

  function onAngleChange() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = Number(inputs[i].value);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    shell.hideSuccess();
    traceResult = computeTrace();
    updateUI(false);
  }

  function fire() {
    if (completed) return;
    shell.clearTimers();
    traceResult = computeTrace();
    beamActive = true;
    beamProgress = 0;
    beamEvaluated = false;
    shell.hideHint();
    updateUI(false);
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = INITIAL_ANGLES[i];
      if (inputs[i]) inputs[i].value = String(INITIAL_ANGLES[i]);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    traceResult = computeTrace();
    shell.hideSuccess();
    shell.setHint("Cross both quantum beams through Chamber β's core and align them into Chamber γ.");
    updateUI(false);
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;
    updateUI(true);

    if (traceResult.lockedCount === 2 && traceResult.coreSynced) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("Quantum chambers aligned", "PHASE 21 CLEARED");
      }, 320);
    } else if (!traceResult.coreSynced) {
      shell.setHint("Align M-A1 (+15°) and M-B1 (-15°) so both beams cross through the Chamber β core.");
    } else if (traceResult.cyan.lockedRx === -1) {
      shell.setHint("Violet locked! Tilt M-A2 (+15°) to send Cyan level through AP-2A into RX-A.");
    } else {
      shell.setHint("Cyan locked! Tilt M-B2 (-15°) to send Violet level through AP-2B into RX-B.");
    }
  }

  function drawChambers(ctx) {
    // Subtle chamber bay tints
    ctx.save();
    ctx.fillStyle = "rgba(62, 169, 186, 0.04)";
    ctx.fillRect(36, 62, 294, 430);
    ctx.fillStyle = "rgba(139, 111, 217, 0.05)";
    ctx.fillRect(330, 62, 305, 430);
    ctx.fillStyle = "rgba(132, 169, 31, 0.04)";
    ctx.fillRect(635, 62, 325, 430);

    // Outer frame border
    ctx.strokeStyle = "rgba(120, 134, 126, 0.35)";
    ctx.lineWidth = 1.25;
    ctx.strokeRect(36, 62, 924, 430);

    // Chamber floor blueprint labels
    ctx.fillStyle = "#6c7972";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("CHAMBER α · SOURCE ARRAY", 183, 478);
    ctx.fillText("CHAMBER β · QUANTUM CORE", 482, 478);
    ctx.fillText("CHAMBER γ · RECEIVER BAY", 798, 478);
    ctx.restore();

    // Partition walls
    wallSegments.forEach((ws) => {
      ctx.save();
      ctx.fillStyle = "#2f3d39";
      ctx.fillRect(ws.x - 6, ws.y1, 12, ws.y2 - ws.y1);
      ctx.strokeStyle = "#18211f";
      ctx.lineWidth = 1;
      ctx.strokeRect(ws.x - 6, ws.y1, 12, ws.y2 - ws.y1);
      ctx.restore();
    });

    // Aperture port rims
    walls.forEach((w) => {
      w.ports.forEach((p) => {
        ctx.save();
        ctx.strokeStyle = "rgba(62, 169, 186, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w.x - 9, p.y - p.halfGap);
        ctx.lineTo(w.x + 9, p.y - p.halfGap);
        ctx.moveTo(w.x - 9, p.y + p.halfGap);
        ctx.lineTo(w.x + 9, p.y + p.halfGap);
        ctx.stroke();

        ctx.fillStyle = "#7a867e";
        ctx.font = '500 7px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(p.id, w.x, p.y - p.halfGap - 5);
        ctx.restore();
      });
    });

    // Quantum entanglement core node at crossing center
    const synced = traceResult && traceResult.coreSynced;
    ctx.save();
    ctx.translate(coreNode.x, coreNode.y);
    if (synced) {
      ctx.shadowColor = "#3ea9ba";
      ctx.shadowBlur = 18;
    }
    ctx.strokeStyle = synced ? "#3ea9ba" : "rgba(130, 144, 136, 0.45)";
    ctx.lineWidth = synced ? 2.5 : 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, coreNode.radius + Math.sin(pulse * 2) * (synced ? 2 : 0.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = synced ? "rgba(139, 111, 217, 0.25)" : "rgba(210, 218, 212, 0.35)";
    ctx.beginPath();
    ctx.arc(0, 0, coreNode.radius - 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = synced ? "#27322f" : "#7c8880";
    ctx.font = '500 7px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("CORE", 0, 2.5);
    ctx.restore();
  }

  function drawSource(ctx, src) {
    ctx.save();
    ctx.translate(src.x, src.y);
    ctx.fillStyle = "#242f2c";
    L.roundedRect(ctx, -38, -22, 74, 44, 5);
    ctx.fill();
    ctx.fillStyle = "#4d5953";
    ctx.fillRect(-30, -14, 14, 28);
    ctx.fillStyle = "#141b19";
    ctx.beginPath();
    ctx.arc(34, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = src.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = src.color;
    ctx.beginPath();
    ctx.arc(34, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#69756f";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(src.id, -2, 35);
    ctx.restore();
  }

  function drawReceiver(ctx, rx, locked) {
    ctx.save();
    ctx.translate(rx.x, rx.y);
    ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = locked ? rx.color : "#b5bfb3";
    ctx.lineWidth = locked ? 2.5 : 1.2;
    L.roundedRect(ctx, -28, -24, 56, 48, 5);
    ctx.fill();
    ctx.stroke();

    if (locked) {
      ctx.shadowColor = rx.color;
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = locked ? rx.color : "#6f7b74";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = rx.color;
    ctx.globalAlpha = locked ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, locked ? 7.5 + Math.sin(pulse * 2) * 1.1 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#5c6861";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(`${rx.id} / ${rx.name}`, 36, -2);
    ctx.fillStyle = locked ? rx.color : "#8a968f";
    ctx.font = '500 7.5px "DM Mono", monospace';
    ctx.fillText(locked ? "LOCKED" : "AWAITING", 36, 9);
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
    id: 21,
    level: 3,
    title: "Prism Lab — Level 3 Phase 21",
    eyebrow: "LEVEL 3 · PHASE 21 / QUANTUM ALIGNMENT",
    heading: "Align interconnected optical chambers",
    objective: "Route both quantum light sources through Chambers α, β, and γ so they cross at the central core and lock both receivers.",
    nextPhase: null,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="quantum-strip" aria-label="Quantum alignment status">
          <p>QUANTUM CORE <b id="qStatus">0 / 2 LOCKED</b></p>
          <div class="rgb-targets">
            <span class="split-chip" id="qChipA" style="--chip-color:#3ea9ba"><i></i>RX-A</span>
            <span class="split-chip" id="qChipCore" style="--chip-color:#5a8f9a"><i></i>CORE</span>
            <span class="split-chip" id="qChipB" style="--chip-color:#8b6fd9"><i></i>RX-B</span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls quantum-controls";
      shell.controlsBar.innerHTML =
        mirrors
          .map(
            (m, idx) => `
          <div class="mini-angle compact-angle">
            <label for="qIn${idx}">${m.id}</label>
            <input id="qIn${idx}" type="range" min="-40" max="40" step="1" value="${INITIAL_ANGLES[idx]}" />
            <output id="qOut${idx}">${L.formatAngle(INITIAL_ANGLES[idx])}</output>
          </div>`
          )
          .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      inputs = [0, 1, 2, 3].map((i) => document.getElementById(`qIn${i}`));
      outputs = [0, 1, 2, 3].map((i) => document.getElementById(`qOut${i}`));
      chipA = document.getElementById("qChipA");
      chipB = document.getElementById("qChipB");
      chipCore = document.getElementById("qChipCore");
      statusEl = document.getElementById("qStatus");

      inputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 1.05);
        if (beamProgress >= 0.9) updateUI(true);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / INTERCONNECTED CHAMBERS α → β → γ");
      L.drawBench(
        ctx,
        "DRAG MIRRORS OR USE SLIDERS · CROSS Q-A & Q-B INSIDE THE CHAMBER β CORE",
        "LEVEL 3 · PHASE 21 OF 30"
      );

      drawChambers(ctx);

      // Dashed preview paths
      if (traceResult) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        [traceResult.cyan, traceResult.violet].forEach((branch) => {
          branch.segments.forEach((seg) => {
            ctx.strokeStyle = seg.color;
            ctx.globalAlpha = 0.36;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(seg.start.x, seg.start.y);
            ctx.lineTo(seg.end.x, seg.end.y);
            ctx.stroke();
          });
        });
        ctx.restore();
      }

      // Active dual quantum beams
      if (beamActive && traceResult) {
        [traceResult.cyan, traceResult.violet].forEach((branch, bIdx) => {
          const count = branch.segments.length;
          branch.segments.forEach((seg, idx) => {
            const segStart = idx / count;
            const segEnd = (idx + 1) / count;
            if (beamProgress <= segStart) return;
            const local = Math.min(1, (beamProgress - segStart) / (segEnd - segStart));
            L.drawLaserSegment(ctx, seg.start, seg.end, seg.color, local, pulse, bIdx * 0.5 + idx * 0.25, seg.hit);
          });
        });
      }

      sources.forEach((s) => drawSource(ctx, s));

      mirrors.forEach((m, i) => {
        const hitByBeam =
          traceResult &&
          (traceResult.cyan.hitMirrors.includes(i) || traceResult.violet.hitMirrors.includes(i));
        L.drawMirrorSurface(ctx, m, {
          active: hitByBeam,
          hovered: hoverIndex === i || draggingIndex === i,
          moving: false
        });
        ctx.save();
        const above = i === 0 || i === 3;
        const ly = above ? m.y - 40 : m.y + 40;
        ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
        L.roundedRect(ctx, m.x - 38, ly - 9, 76, 16, 3);
        ctx.fill();
        ctx.fillStyle = m.group === "cyan" ? "#2d7e8c" : "#654ab3";
        ctx.font = '500 8px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 2);
        ctx.restore();
      });

      const rxBLocked = beamActive && beamProgress >= 0.9 && traceResult.violet.lockedRx === 0;
      const rxALocked = beamActive && beamProgress >= 0.9 && traceResult.cyan.lockedRx === 1;
      drawReceiver(ctx, receivers[0], rxBLocked);
      drawReceiver(ctx, receivers[1], rxALocked);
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
        let raw = Math.atan2(point.y - m.y, point.x - m.x) / L.DEG;
        while (raw > 90) raw -= 180;
        while (raw < -90) raw += 180;
        inputs[draggingIndex].value = String(L.clamp(Math.round(raw), m.min, m.max));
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
