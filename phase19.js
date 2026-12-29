window.PrismPhases[19] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 92, y: 295, nozzleOffset: 38 };
  const mirror = { x: 256, y: 295, halfLength: 38, angle: 0, min: -28, max: 28 };
  const RX_RADIUS = 24;
  const ARC_DIST = 265;
  const TIME_LIMIT = 12.0;
  const FAULT_PENALTY = 2.0;

  // Four receivers around an arc from M-01; beam angle = 2 * mirror.angle
  const receivers = [
    {
      id: "RC-1",
      name: "AMBER",
      color: "#e59a3a",
      beamAngle: -36,
      mirrorAngle: -18,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(-36 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(-36 * L.DEG)),
      locked: false,
      fault: 0
    },
    {
      id: "RC-2",
      name: "CYAN",
      color: "#4f86b8",
      beamAngle: -12,
      mirrorAngle: -6,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(-12 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(-12 * L.DEG)),
      locked: false,
      fault: 0
    },
    {
      id: "RC-3",
      name: "LIME",
      color: "#7db33f",
      beamAngle: 12,
      mirrorAngle: 6,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(12 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(12 * L.DEG)),
      locked: false,
      fault: 0
    },
    {
      id: "RC-4",
      name: "ROSE",
      color: "#d96d68",
      beamAngle: 36,
      mirrorAngle: 18,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(36 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(36 * L.DEG)),
      locked: false,
      fault: 0
    }
  ];

  // Required timed sequence: RC-2 → RC-4 → RC-1 → RC-3
  const SEQUENCE = [1, 3, 0, 2];

  let shell = null;
  let angleInput = null;
  let angleOutput = null;
  let timerEl = null;
  let timerFillEl = null;
  let stepEl = null;
  let seqChips = [];
  let rxButtons = [];

  let stepIndex = 0;
  let timeLeft = TIME_LIMIT;
  let timerRunning = false;
  let completed = false;
  let pulse = 0;
  let draggingMirror = false;
  let hoverTarget = null;
  let activeBeam = null;

  function traceBeam() {
    const src = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    const origin = { x: mirror.x, y: mirror.y };
    const dir = L.reflectDir({ x: 1, y: 0 }, mirror.angle);
    let best = null;

    receivers.forEach((rx, idx) => {
      const h = L.rayCircleHit(origin, dir, rx, RX_RADIUS);
      if (h && (!best || h.t < best.t)) {
        best = { index: idx, t: h.t, point: { x: rx.x, y: rx.y } };
      }
    });

    if (best) {
      return { src, origin, end: best.point, rxIndex: best.index };
    }
    const t = Math.min(L.rayBoundsHit(origin, dir), 330);
    return { src, origin, end: { x: origin.x + dir.x * t, y: origin.y + dir.y * t }, rxIndex: -1 };
  }

  function updateUI() {
    if (!timerEl) return;
    angleOutput.textContent = L.formatAngle(mirror.angle);
    timerEl.textContent = `${timeLeft.toFixed(1)}s`;
    timerEl.className = !timerRunning ? "" : timeLeft <= 3.5 ? "urgent" : "running";
    timerFillEl.style.width = `${L.clamp((timeLeft / TIME_LIMIT) * 100, 0, 100)}%`;
    timerFillEl.classList.toggle("urgent", timerRunning && timeLeft <= 3.5);
    stepEl.textContent = `${stepIndex} / ${SEQUENCE.length}`;

    seqChips.forEach((chip, i) => {
      chip.classList.toggle("done", i < stepIndex);
      chip.classList.toggle("next", i === stepIndex && !completed);
    });

    rxButtons.forEach((btn, idx) => {
      btn.classList.toggle("active", receivers[idx].locked);
      btn.disabled = completed;
    });
  }

  function resetCircuit(reason) {
    stepIndex = 0;
    timeLeft = TIME_LIMIT;
    timerRunning = false;
    completed = false;
    receivers.forEach((rx) => {
      rx.locked = false;
      rx.fault = 0;
    });
    activeBeam = null;
    shell.hideSuccess();
    const first = receivers[SEQUENCE[0]];
    shell.setHint(
      reason || `Sequence starts with ${first.id} (${first.name}). Timer begins on your first lock.`
    );
    updateUI();
  }

  function triggerReceiver(rxIdx) {
    if (completed) return;
    const rx = receivers[rxIdx];
    const expected = SEQUENCE[stepIndex];
    const ok = rxIdx === expected;

    activeBeam = {
      rxIdx,
      end: { x: rx.x, y: rx.y },
      color: ok ? rx.color : "#d96d68",
      ok,
      progress: 0,
      evaluated: false
    };
    shell.hideHint();
  }

  function evaluateBeam() {
    if (!activeBeam || activeBeam.evaluated) return;
    activeBeam.evaluated = true;

    const rx = receivers[activeBeam.rxIdx];
    if (activeBeam.ok) {
      if (!timerRunning) timerRunning = true;
      rx.locked = true;
      stepIndex += 1;

      if (stepIndex >= SEQUENCE.length) {
        completed = true;
        timerRunning = false;
        shell.scheduleTimer(() => {
          shell.showSuccess(`Circuit locked with ${timeLeft.toFixed(1)}s left`, "NEXT: PHASE 20");
        }, 280);
      } else {
        const next = receivers[SEQUENCE[stepIndex]];
        shell.setHint(`${rx.id} locked! Next: ${next.id} (${next.name}) — ${timeLeft.toFixed(1)}s left.`);
      }
    } else if (rx.locked) {
      shell.setHint(`${rx.id} already locked. Target ${receivers[SEQUENCE[stepIndex]].id}.`);
    } else {
      rx.fault = 1;
      if (timerRunning) {
        timeLeft = Math.max(0, timeLeft - FAULT_PENALTY);
      }
      const next = receivers[SEQUENCE[stepIndex]];
      if (timerRunning && timeLeft <= 0) {
        resetCircuit("Circuit reset! Time depleted after sequence fault.");
        return;
      }
      shell.setHint(
        timerRunning
          ? `Wrong receiver (${rx.id})! -${FAULT_PENALTY.toFixed(0)}s penalty. Next: ${next.id} (${next.name}).`
          : `Out of order (${rx.id}). Start the circuit with ${next.id} (${next.name}).`
      );
    }
    updateUI();
  }

  function aimAndFire(rxIdx) {
    if (completed) return;
    mirror.angle = receivers[rxIdx].mirrorAngle;
    if (angleInput) angleInput.value = String(mirror.angle);
    updateUI();
    triggerReceiver(rxIdx);
  }

  function fire() {
    if (completed) return;
    const trace = traceBeam();
    if (trace.rxIndex === -1) {
      activeBeam = {
        rxIdx: -1,
        end: trace.end,
        color: "#ff9e62",
        ok: false,
        progress: 0,
        evaluated: true
      };
      shell.setHint("Beam missed all receivers. Aim M-01 at a receiver or click one directly.");
      return;
    }
    triggerReceiver(trace.rxIndex);
  }

  function reset() {
    shell.clearTimers();
    mirror.angle = 0;
    if (angleInput) angleInput.value = "0";
    resetCircuit();
  }

  function findTarget(point) {
    if (Math.hypot(point.x - mirror.x, point.y - mirror.y) <= mirror.halfLength + 12) {
      return { type: "mirror", index: 0 };
    }
    for (let i = 0; i < receivers.length; i++) {
      if (Math.hypot(point.x - receivers[i].x, point.y - receivers[i].y) <= RX_RADIUS + 10) {
        return { type: "rx", index: i };
      }
    }
    return null;
  }

  return {
    id: 19,
    title: "Prism Lab — Level 2 Phase 19",
    eyebrow: "PHASE 19 / TIMED OPTICAL CIRCUIT",
    heading: "Complete the circuit before reset",
    objective: "Lock all four receivers in the exact sequence before the 12.0s optical circuit timer drains to zero.",
    nextPhase: 20,
    mount(api) {
      shell = api;
      const seqHtml = SEQUENCE.map((idx, i) => {
        const rx = receivers[idx];
        const arrow = i < SEQUENCE.length - 1 ? "<i>→</i>" : "";
        return `<span class="lock-chip" id="tcChip${i}" style="--chip-color:${rx.color}"><b></b>${rx.id}</span>${arrow}`;
      }).join("");

      shell.statusOverlay.innerHTML = `
        <div class="lock-strip" aria-label="Timed circuit monitor">
          <p>CIRCUIT TIMER <b id="tcTimer">12.0s</b></p>
          <div class="energy-bar" style="margin-bottom:8px">
            <div class="energy-fill" id="tcFill" style="width:100%"></div>
          </div>
          <div class="lock-seq">${seqHtml}</div>
          <div class="split-meta">
            <span>LOCKED <b id="tcStep">0 / 4</b></span>
            <span>FAULT <b>-2.0s</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls lock-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle">
          <label for="tcAngle">M-01</label>
          <input id="tcAngle" type="range" min="-28" max="28" step="1" value="0" />
          <output id="tcAngleVal" for="tcAngle">0°</output>
        </div>
        <div class="switch-btn-group">
          ${receivers
            .map(
              (rx, idx) =>
                `<button class="switch-btn" data-rx="${idx}" type="button" style="--sw-color:${rx.color}"><i></i>${rx.id}</button>`
            )
            .join("")}
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      angleInput = document.getElementById("tcAngle");
      angleOutput = document.getElementById("tcAngleVal");
      timerEl = document.getElementById("tcTimer");
      timerFillEl = document.getElementById("tcFill");
      stepEl = document.getElementById("tcStep");
      seqChips = SEQUENCE.map((_, i) => document.getElementById(`tcChip${i}`));
      rxButtons = [...shell.controlsBar.querySelectorAll(".switch-btn")];

      angleInput.addEventListener("input", () => {
        mirror.angle = Number(angleInput.value);
        updateUI();
      });
      rxButtons.forEach((btn) => {
        btn.addEventListener("click", () => aimAndFire(Number(btn.dataset.rx)));
      });
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (timerRunning && !completed) {
        timeLeft = Math.max(0, timeLeft - dt);
        if (timeLeft <= 0) {
          resetCircuit("Circuit reset! Time expired — try the sequence again.");
          return;
        }
        updateUI();
      }

      if (activeBeam && activeBeam.progress < 1) {
        activeBeam.progress = Math.min(1, activeBeam.progress + dt * 3.6);
        if (activeBeam.progress >= 1) evaluateBeam();
      }

      receivers.forEach((rx) => {
        if (rx.fault > 0) rx.fault = Math.max(0, rx.fault - dt * 2.2);
      });
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / TIMED MULTI-RECEIVER OPTICAL CIRCUIT");
      L.drawBench(
        ctx,
        "CLICK ANY RECEIVER OR AIM M-01 + SPACE · OUT-OF-ORDER HIT: -2.0s",
        "12.0s CIRCUIT RESET WINDOW"
      );

      // Interconnecting circuit bus arc
      ctx.save();
      ctx.strokeStyle = completed ? "#84a91f" : timerRunning && timeLeft <= 3.5 ? "#d96d68" : "rgba(120, 134, 126, 0.25)";
      ctx.lineWidth = completed ? 3 : 2;
      ctx.beginPath();
      ctx.arc(mirror.x, mirror.y, ARC_DIST, -42 * L.DEG, 42 * L.DEG);
      ctx.stroke();
      ctx.restore();

      // Central radial countdown ring positioned in the right open bay
      ctx.save();
      const cx = 755;
      const cy = 295;
      ctx.strokeStyle = "rgba(155, 166, 152, 0.35)";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.stroke();

      const frac = timeLeft / TIME_LIMIT;
      ctx.strokeStyle = completed ? "#84a91f" : timeLeft <= 3.5 && timerRunning ? "#d96d68" : "#9dc93b";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();

      ctx.fillStyle = "#27322f";
      ctx.font = '700 22px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${timeLeft.toFixed(1)}s`, cx, cy - 4);
      ctx.fillStyle = "#7a867e";
      ctx.font = '500 8px "DM Mono", monospace';
      ctx.fillText(completed ? "CIRCUIT LOCKED" : timerRunning ? "RESET IN" : "READY", cx, cy + 20);
      ctx.restore();

      // Subtle dashed lines connecting receivers to the countdown hub
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 1.25;
      receivers.forEach((rx) => {
        ctx.strokeStyle = rx.locked ? rx.color : "rgba(130, 144, 136, 0.22)";
        ctx.beginPath();
        ctx.moveTo(rx.x + RX_RADIUS, rx.y);
        ctx.lineTo(cx - 58, cy);
        ctx.stroke();
      });
      ctx.restore();

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirror.x, mirror.y + 26, "#84a91f");

      // Preview ray
      const trace = traceBeam();
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      ctx.strokeStyle = trace.rxIndex !== -1 ? receivers[trace.rxIndex].color : "#98a49c";
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trace.src.x, trace.src.y);
      ctx.lineTo(trace.origin.x, trace.origin.y);
      ctx.lineTo(trace.end.x, trace.end.y);
      ctx.stroke();
      ctx.restore();

      // Active beam
      if (activeBeam) {
        const p1 = Math.min(1, activeBeam.progress * 2);
        const p2 = Math.max(0, Math.min(1, (activeBeam.progress - 0.3) / 0.7));
        L.drawLaserSegment(ctx, trace.src, trace.origin, "#edf6cf", p1, pulse, 0, true);
        if (p2 > 0) {
          L.drawLaserSegment(ctx, trace.origin, activeBeam.end, activeBeam.color, p2, pulse, 1, activeBeam.rxIdx !== -1);
        }
      }

      L.drawEmitter(ctx, emitter, "PULSE / CLOCK", "#edf6cf");
      L.drawMirrorSurface(ctx, mirror, {
        active: trace.rxIndex !== -1,
        hovered: Boolean(hoverTarget && hoverTarget.type === "mirror") || draggingMirror,
        moving: false
      });

      ctx.save();
      ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
      L.roundedRect(ctx, mirror.x - 38, mirror.y + 38, 76, 17, 3);
      ctx.fill();
      ctx.fillStyle = "#27322f";
      ctx.font = '500 8.5px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`M-01 · ${L.formatAngle(mirror.angle)}`, mirror.x, mirror.y + 49.5);
      ctx.restore();

      // Draw receivers
      receivers.forEach((rx, idx) => {
        const hovered = hoverTarget && hoverTarget.type === "rx" && hoverTarget.index === idx;
        const isNext = !completed && SEQUENCE[stepIndex] === idx;
        ctx.save();
        ctx.translate(rx.x, rx.y);

        if (rx.locked || isNext || hovered) {
          ctx.strokeStyle = rx.fault > 0 ? "#d96d68" : rx.color;
          ctx.lineWidth = hovered ? 2.5 : 1.5;
          ctx.globalAlpha = rx.locked ? 0.75 : isNext ? 0.45 + Math.sin(pulse * 2.5) * 0.25 : 0.45;
          ctx.beginPath();
          ctx.arc(0, 0, RX_RADIUS + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = rx.locked ? "#eef4df" : rx.fault > 0 ? "#fae8e7" : "#dce2d6";
        ctx.strokeStyle = rx.fault > 0 ? "#d96d68" : rx.locked || hovered ? rx.color : "#7e8a82";
        ctx.lineWidth = rx.locked || hovered ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, RX_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = rx.fault > 0 ? "#d96d68" : rx.color;
        ctx.globalAlpha = rx.locked ? 1 : isNext ? 0.65 : 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, rx.locked ? 10 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (rx.locked) {
          ctx.fillStyle = "#ffffff";
          ctx.font = '700 11px "Manrope", sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("✓", 0, 0.5);
        }

        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#27322f";
        ctx.font = '500 9px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(rx.id, 0, -RX_RADIUS - 8);
        ctx.fillStyle = rx.color;
        ctx.font = '500 7.5px "DM Mono", monospace';
        ctx.fillText(rx.name, 0, RX_RADIUS + 13);
        ctx.restore();
      });
    },
    onPointerDown(point) {
      const target = findTarget(point);
      if (!target) return false;
      if (target.type === "rx") {
        aimAndFire(target.index);
        return true;
      }
      draggingMirror = true;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingMirror) {
        const beamAngle = Math.atan2(point.y - mirror.y, point.x - mirror.x) / L.DEG;
        const clamped = L.clamp(Math.round(beamAngle / 2), mirror.min, mirror.max);
        mirror.angle = clamped;
        if (angleInput) angleInput.value = String(clamped);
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
