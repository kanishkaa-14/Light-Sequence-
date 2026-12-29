window.PrismPhases[26] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 92, y: 295, nozzleOffset: 38 };
  const mirror = { x: 242, y: 295, halfLength: 38, angle: 0, min: -28, max: 28 };
  const RX_RADIUS = 24;
  const ARC_DIST = 220;

  // Environmental symbols link primary receivers (left arc) to hidden slave receivers (right bank)
  const primaries = [
    {
      id: "RX-1",
      symbol: "◈",
      symName: "DIAMOND",
      color: "#3ea9ba",
      beamAngle: -30,
      mirrorAngle: -15,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(-30 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(-30 * L.DEG)),
      linkedTo: 1, // LN-2
      active: false
    },
    {
      id: "RX-2",
      symbol: "⬡",
      symName: "HEX",
      color: "#8b6fd9",
      beamAngle: 0,
      mirrorAngle: 0,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(0)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(0)),
      linkedTo: 0, // LN-1
      active: false
    },
    {
      id: "RX-3",
      symbol: "△",
      symName: "TRIANGLE",
      color: "#e59a3a",
      beamAngle: 30,
      mirrorAngle: 15,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(30 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(30 * L.DEG)),
      linkedTo: 2, // LN-3
      active: false
    }
  ];

  const slaves = [
    { id: "LN-1", symbol: "⬡", color: "#8b6fd9", x: 740, y: 185, active: false },
    { id: "LN-2", symbol: "◈", color: "#3ea9ba", x: 740, y: 295, active: false },
    { id: "LN-3", symbol: "△", color: "#e59a3a", x: 740, y: 405, active: false }
  ];

  // Required environmental symbol order: ◈ (RX-1) → △ (RX-3) → ⬡ (RX-2)
  const REQUIRED_ORDER = [0, 2, 1];

  let shell = null;
  let angleInput = null;
  let angleOutput = null;
  let stepEl = null;
  let chips = [];
  let rxButtons = [];

  let stepIndex = 0;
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

    primaries.forEach((rx, idx) => {
      const h = L.rayCircleHit(origin, dir, rx, RX_RADIUS);
      if (h && (!best || h.t < best.t)) {
        best = { index: idx, t: h.t, point: { x: rx.x, y: rx.y } };
      }
    });

    if (best) return { src, origin, end: best.point, rxIndex: best.index };
    const t = Math.min(L.rayBoundsHit(origin, dir), 280);
    return { src, origin, end: { x: origin.x + dir.x * t, y: origin.y + dir.y * t }, rxIndex: -1 };
  }

  function updateUI() {
    if (!stepEl) return;
    angleOutput.textContent = L.formatAngle(mirror.angle);
    stepEl.textContent = `${stepIndex} / ${REQUIRED_ORDER.length}`;

    chips.forEach((chip, i) => {
      chip.classList.toggle("done", i < stepIndex);
      chip.classList.toggle("next", i === stepIndex && !completed);
    });

    rxButtons.forEach((btn, idx) => {
      btn.classList.toggle("active", primaries[idx].active);
      btn.disabled = completed;
    });
  }

  function resetLinks() {
    stepIndex = 0;
    completed = false;
    primaries.forEach((p) => {
      p.active = false;
    });
    slaves.forEach((s) => {
      s.active = false;
    });
    activeBeam = null;
    shell.hideSuccess();
  }

  function triggerPrimary(idx) {
    if (completed) return;
    const rx = primaries[idx];
    const ok = idx === REQUIRED_ORDER[stepIndex];
    activeBeam = {
      rxIdx: idx,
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

    const rx = primaries[activeBeam.rxIdx];
    if (activeBeam.ok) {
      rx.active = true;
      slaves[rx.linkedTo].active = true;
      stepIndex += 1;

      if (stepIndex >= REQUIRED_ORDER.length) {
        completed = true;
        shell.scheduleTimer(() => {
          shell.showSuccess("All invisible connections linked", "NEXT: PHASE 27");
        }, 300);
      } else {
        const next = primaries[REQUIRED_ORDER[stepIndex]];
        shell.setHint(`${rx.symbol} linked ${slaves[rx.linkedTo].id}! Next symbol: ${next.symbol} (${next.id}).`);
      }
    } else {
      resetLinks();
      const first = primaries[REQUIRED_ORDER[0]];
      shell.setHint(`Symbol mismatch (${rx.symbol})! Links reset. Follow floor legend: ${first.symbol} → △ → ⬡.`);
    }
    updateUI();
  }

  function aimAndFire(idx) {
    if (completed) return;
    mirror.angle = primaries[idx].mirrorAngle;
    if (angleInput) angleInput.value = String(mirror.angle);
    updateUI();
    triggerPrimary(idx);
  }

  function fire() {
    if (completed) return;
    const trace = traceBeam();
    if (trace.rxIndex === -1) {
      activeBeam = { rxIdx: -1, end: trace.end, color: "#ff9e62", ok: false, progress: 0, evaluated: true };
      shell.setHint("Beam missed all receivers. Aim M-01 at ◈, △, or ⬡.");
      return;
    }
    triggerPrimary(trace.rxIndex);
  }

  function reset() {
    shell.clearTimers();
    mirror.angle = 0;
    if (angleInput) angleInput.value = "0";
    resetLinks();
    shell.setHint("Use the environmental symbol legend (◈ → △ → ⬡) to trigger hidden receiver links.");
    updateUI();
  }

  function findTarget(point) {
    if (Math.hypot(point.x - mirror.x, point.y - mirror.y) <= mirror.halfLength + 12) {
      return { type: "mirror", index: 0 };
    }
    for (let i = 0; i < primaries.length; i++) {
      if (Math.hypot(point.x - primaries[i].x, point.y - primaries[i].y) <= RX_RADIUS + 10) {
        return { type: "rx", index: i };
      }
    }
    return null;
  }

  return {
    id: 26,
    level: 3,
    title: "Prism Lab — Level 3 Phase 26",
    eyebrow: "LEVEL 3 · PHASE 26 / INVISIBLE CONNECTIONS",
    heading: "Trace hidden optical links",
    objective: "Identify which hidden receivers share environmental symbols (◈, △, ⬡) and activate them in the blueprint order.",
    nextPhase: 27,
    mount(api) {
      shell = api;
      const seqHtml = REQUIRED_ORDER.map((idx, i) => {
        const rx = primaries[idx];
        const arrow = i < REQUIRED_ORDER.length - 1 ? "<i>→</i>" : "";
        return `<span class="lock-chip" id="icChip${i}" style="--chip-color:${rx.color}"><b></b>${rx.symbol}</span>${arrow}`;
      }).join("");

      shell.statusOverlay.innerHTML = `
        <div class="lock-strip" aria-label="Invisible connections status">
          <p>SYMBOL SEQUENCE <b id="icStep">0 / 3</b></p>
          <div class="lock-seq">${seqHtml}</div>
          <div class="split-meta">
            <span>HIDDEN LINKS</span>
            <b>◈ · △ · ⬡</b>
          </div>
        </div>`;

      shell.controlsBar.className = "controls quantum-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle">
          <label for="icAngle">M-01</label>
          <input id="icAngle" type="range" min="-28" max="28" step="1" value="0" />
          <output id="icAngleVal" for="icAngle">0°</output>
        </div>
        <div class="switch-btn-group" style="grid-column: span 3; grid-template-columns: repeat(3, 1fr);">
          ${primaries
            .map(
              (rx, idx) =>
                `<button class="switch-btn" data-rx="${idx}" type="button" style="--sw-color:${rx.color}"><i></i>${rx.id} ${rx.symbol}</button>`
            )
            .join("")}
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      angleInput = document.getElementById("icAngle");
      angleOutput = document.getElementById("icAngleVal");
      stepEl = document.getElementById("icStep");
      chips = REQUIRED_ORDER.map((_, i) => document.getElementById(`icChip${i}`));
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
      if (activeBeam && activeBeam.progress < 1) {
        activeBeam.progress = Math.min(1, activeBeam.progress + dt * 3.4);
        if (activeBeam.progress >= 1) evaluateBeam();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / INVISIBLE CONNECTION MATRIX");
      L.drawBench(
        ctx,
        "MATCH ENVIRONMENTAL SYMBOLS (◈ → △ → ⬡) TO LINK HIDDEN RECEIVERS",
        "LEVEL 3 · PHASE 26 OF 30"
      );

      // Environmental floor blueprint legend
      ctx.save();
      ctx.fillStyle = "rgba(218, 224, 213, 0.48)";
      ctx.strokeStyle = "rgba(155, 166, 152, 0.55)";
      ctx.lineWidth = 1;
      L.roundedRect(ctx, 520, 120, 290, 350, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#6c7972";
      ctx.font = '500 8px "DM Mono", monospace';
      ctx.textAlign = "left";
      ctx.fillText("HIDDEN RECEIVER BANK · SYMBOL LINKED", 534, 138);

      // Floor stencil showing environmental order
      ctx.fillStyle = "rgba(62, 169, 186, 0.12)";
      L.roundedRect(ctx, 540, 428, 250, 28, 4);
      ctx.fill();
      ctx.fillStyle = "#4d5953";
      ctx.font = '600 10px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("BLUEPRINT:  ◈  →  △  →  ⬡", 665, 446);
      ctx.restore();

      // Draw revealed quantum link lines ONLY once a pair is activated
      primaries.forEach((rx) => {
        if (!rx.active) return;
        const sl = slaves[rx.linkedTo];
        ctx.save();
        ctx.strokeStyle = rx.color;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -(pulse * 10);
        ctx.beginPath();
        ctx.moveTo(rx.x + RX_RADIUS, rx.y);
        ctx.lineTo(sl.x - 32, sl.y);
        ctx.stroke();
        ctx.restore();
      });

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirror.x, mirror.y + 26, "#3ea9ba");

      const trace = traceBeam();
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      ctx.strokeStyle = trace.rxIndex !== -1 ? primaries[trace.rxIndex].color : "#98a49c";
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
        if (p2 > 0) {
          L.drawLaserSegment(ctx, trace.origin, activeBeam.end, activeBeam.color, p2, pulse, 1, activeBeam.rxIdx !== -1);
        }
      }

      L.drawEmitter(ctx, emitter, "PULSE / LINK", "#edf6cf");
      L.drawMirrorSurface(ctx, mirror, {
        active: trace.rxIndex !== -1,
        hovered: Boolean(hoverTarget && hoverTarget.type === "mirror") || draggingMirror,
        moving: false
      });

      primaries.forEach((rx, idx) => {
        const hovered = hoverTarget && hoverTarget.type === "rx" && hoverTarget.index === idx;
        ctx.save();
        ctx.translate(rx.x, rx.y);
        ctx.fillStyle = rx.active ? "#eef4df" : "#dce2d6";
        ctx.strokeStyle = rx.active || hovered ? rx.color : "#7e8a82";
        ctx.lineWidth = rx.active || hovered ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, RX_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = rx.active ? rx.color : "#4d5953";
        ctx.font = '700 15px "Manrope", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(rx.symbol, 0, 1);

        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#27322f";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.fillText(rx.id, 0, -RX_RADIUS - 7);
        ctx.restore();
      });

      slaves.forEach((sl) => {
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.fillStyle = sl.active ? "#eef4df" : "#dde3d7";
        ctx.strokeStyle = sl.active ? sl.color : "#b5bfb3";
        ctx.lineWidth = sl.active ? 2.5 : 1.2;
        L.roundedRect(ctx, -30, -24, 60, 48, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = sl.active ? sl.color : "#6c7871";
        ctx.font = '700 16px "Manrope", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sl.symbol, 0, 0);

        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#5c6861";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "left";
        ctx.fillText(sl.id, 38, -2);
        ctx.fillStyle = sl.active ? sl.color : "#8a968f";
        ctx.font = '500 7.5px "DM Mono", monospace';
        ctx.fillText(sl.active ? "LINKED" : "HIDDEN", 38, 10);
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
