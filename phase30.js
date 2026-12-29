window.PrismPhases[30] = (() => {
  const L = window.PrismLab;

  // Final Light Core: Dual Quantum Sources through Chambers α → β → γ
  // Activate all 4 receivers in sequence: RX-2 → RX-1 → RX-4 → RX-3
  const sources = [
    { id: "Q-A", color: "#3ea9ba", x: 86, y: 195, nozzleOffset: 36 },
    { id: "Q-B", color: "#e59a3a", x: 86, y: 395, nozzleOffset: 36 }
  ];

  const mirrors = [
    { id: "M-A", x: 240, y: 195, halfLength: 36, angle: 0, min: -25, max: 25 },
    { id: "M-B", x: 240, y: 395, halfLength: 36, angle: 0, min: -25, max: 25 }
  ];

  const receivers = [
    { id: "RX-1", color: "#3ea9ba", x: 750, y: 145, hitRadius: 22, mirrorIdx: 0, mirrorAngle: -6, locked: false },
    { id: "RX-2", color: "#8b6fd9", x: 750, y: 245, hitRadius: 22, mirrorIdx: 0, mirrorAngle: 6, locked: false },
    { id: "RX-3", color: "#7db33f", x: 750, y: 345, hitRadius: 22, mirrorIdx: 1, mirrorAngle: -6, locked: false },
    { id: "RX-4", color: "#e59a3a", x: 750, y: 445, hitRadius: 22, mirrorIdx: 1, mirrorAngle: 6, locked: false }
  ];

  const SEQUENCE = [1, 0, 3, 2]; // RX-2 → RX-1 → RX-4 → RX-3

  let shell = null;
  let stepEl = null;
  let chips = [];
  let outputs = [];
  let rxButtons = [];

  let stepIndex = 0;
  let completed = false;
  let pulse = 0;
  let activeBeam = null;

  function updateUI() {
    if (!stepEl) return;
    stepEl.textContent = `${stepIndex} / ${SEQUENCE.length}`;
    mirrors.forEach((m, i) => { outputs[i].textContent = L.formatAngle(m.angle); });
    chips.forEach((c, i) => {
      c.classList.toggle("done", i < stepIndex);
      c.classList.toggle("next", i === stepIndex && !completed);
    });
    rxButtons.forEach((btn, idx) => {
      btn.classList.toggle("active", receivers[idx].locked);
      btn.disabled = completed;
    });
  }

  function triggerReceiver(idx) {
    if (completed) return;
    const rx = receivers[idx];
    const m = mirrors[rx.mirrorIdx];
    m.angle = rx.mirrorAngle;
    const ok = idx === SEQUENCE[stepIndex];
    activeBeam = {
      src: sources[rx.mirrorIdx],
      mid: { x: m.x, y: m.y },
      end: { x: rx.x, y: rx.y },
      color: ok ? rx.color : "#d96d68",
      ok,
      rxIdx: idx,
      progress: 0,
      evaluated: false
    };
    shell.hideHint();
    updateUI();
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
          shell.showSuccess("FINAL VICTORY · ALL 30 PHASES CLEARED", "VICTORY UNLOCKED");
        }, 320);
      } else {
        const next = receivers[SEQUENCE[stepIndex]];
        shell.setHint(`${rx.id} locked! Next in Final Core sequence: ${next.id}.`);
      }
    } else {
      stepIndex = 0;
      receivers.forEach((r) => { r.locked = false; });
      const first = receivers[SEQUENCE[0]];
      shell.setHint(`Sequence fault on ${rx.id}! Core reset — begin with ${first.id}.`);
    }
    updateUI();
  }

  function fire() {
    if (completed) return;
    triggerReceiver(SEQUENCE[stepIndex]);
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m) => { m.angle = 0; });
    receivers.forEach((r) => { r.locked = false; });
    stepIndex = 0;
    completed = false;
    activeBeam = null;
    shell.hideSuccess();
    shell.setHint("Activate RX-2 → RX-1 → RX-4 → RX-3 in sequence to unlock the Final Victory Screen.");
    updateUI();
  }

  return {
    id: 30,
    level: 3,
    title: "Prism Lab — Final Light Core (Phase 30)",
    eyebrow: "LEVEL 3 FINALE · PHASE 30 / FINAL LIGHT CORE",
    heading: "Complete the Final Light Core",
    objective: "Direct both quantum beams through the interconnected chambers and activate RX-2 → RX-1 → RX-4 → RX-3 in sequence.",
    nextPhase: null,
    mount(api) {
      shell = api;
      const seqHtml = SEQUENCE.map((idx, i) => {
        const rx = receivers[idx];
        const arrow = i < SEQUENCE.length - 1 ? "<i>→</i>" : "";
        return `<span class="lock-chip" id="f30c${i}" style="--chip-color:${rx.color}"><b></b>${rx.id}</span>${arrow}`;
      }).join("");

      shell.statusOverlay.innerHTML = `
        <div class="lock-strip" aria-label="Final Light Core sequence">
          <p>FINAL SEQUENCE <b id="f30Step">0 / 4</b></p>
          <div class="lock-seq">${seqHtml}</div>
          <div class="split-meta">
            <span>CHAMBERS α → β → γ</span>
            <b>FINALE</b>
          </div>
        </div>`;

      shell.controlsBar.className = "controls lock-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle" style="gap:4px">
          <label>M-A / M-B</label>
          <output id="f30m0">0°</output>
          <output id="f30m1">0°</output>
        </div>
        <div class="switch-btn-group">
          ${receivers.map((rx, idx) => `<button class="switch-btn" data-rx="${idx}" type="button" style="--sw-color:${rx.color}"><i></i>${rx.id}</button>`).join("")}
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button"><span class="fire-dot"></span>FIRE NEXT</button>`;

      stepEl = document.getElementById("f30Step");
      chips = SEQUENCE.map((_, i) => document.getElementById(`f30c${i}`));
      outputs = [document.getElementById("f30m0"), document.getElementById("f30m1")];
      rxButtons = [...shell.controlsBar.querySelectorAll(".switch-btn")];

      rxButtons.forEach((btn) => btn.addEventListener("click", () => triggerReceiver(Number(btn.dataset.rx))));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);
      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (activeBeam && activeBeam.progress < 1) {
        activeBeam.progress = Math.min(1, activeBeam.progress + dt * 2.8);
        if (activeBeam.progress >= 1) evaluateBeam();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "FINAL LIGHT CORE / INTERCONNECTED CHAMBERS α → β → γ");
      L.drawBench(ctx, "CLICK RECEIVERS IN SEQUENCE (RX-2 → RX-1 → RX-4 → RX-3) TO UNLOCK VICTORY", "PHASE 30 · FINALE");

      // Chamber dividers
      ctx.save();
      ctx.strokeStyle = "rgba(62, 169, 186, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, 70, 924, 415);
      ctx.beginPath();
      ctx.moveTo(350, 70);
      ctx.lineTo(350, 485);
      ctx.moveTo(620, 70);
      ctx.lineTo(620, 485);
      ctx.stroke();
      ctx.restore();

      if (activeBeam) {
        const p1 = Math.min(1, activeBeam.progress * 2);
        const p2 = Math.max(0, Math.min(1, (activeBeam.progress - 0.3) / 0.7));
        L.drawLaserSegment(ctx, { x: activeBeam.src.x + activeBeam.src.nozzleOffset, y: activeBeam.src.y }, activeBeam.mid, activeBeam.src.color, p1, pulse, 0, true);
        if (p2 > 0) L.drawLaserSegment(ctx, activeBeam.mid, activeBeam.end, activeBeam.color, p2, pulse, 1, true);
      }

      sources.forEach((s) => L.drawEmitter(ctx, s, s.id, s.color));
      mirrors.forEach((m) => L.drawMirrorSurface(ctx, m, { active: true, moving: false }));

      receivers.forEach((rx) => {
        ctx.save();
        ctx.translate(rx.x, rx.y);
        ctx.fillStyle = rx.locked ? "#eef4df" : "#dce2d6";
        ctx.strokeStyle = rx.locked ? rx.color : "#7e8a82";
        ctx.lineWidth = rx.locked ? 2.5 : 1.5;
        L.roundedRect(ctx, -28, -22, 56, 44, 5);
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
        ctx.fillText(rx.id, 36, 3);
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
