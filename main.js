const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const gateAButton = document.getElementById("gateAButton");
const gateBButton = document.getElementById("gateBButton");
const gateAStatus = document.getElementById("gateAStatus");
const gateBStatus = document.getElementById("gateBStatus");
const resetButton = document.getElementById("resetButton");
const fireButton = document.getElementById("fireButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");

const source = { x: 150, y: 320 };
const gateA = { x: 430, y: 320 };
const gateB = { x: 610, y: 320 };
const receiver = { x: 820, y: 320 };

let gateAAngle = 30;
let gateBAngle = 210;
let gateALocked = false;
let gateBLocked = false;
let beamVisible = false;
let beamProgress = 0;
let completed = false;
let pulse = 0;
let lastTime = performance.now();

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawGrid() {
  ctx.save();
  ctx.strokeStyle = "rgba(109, 125, 112, 0.10)";
  ctx.lineWidth = 1;
  for (let x = 40; x < 1000; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 620);
    ctx.stroke();
  }
  for (let y = 20; y < 620; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1000, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBench() {
  ctx.save();
  ctx.fillStyle = "#dfe5da";
  ctx.fillRect(0, 500, 1000, 120);
  ctx.strokeStyle = "#c1c9bc";
  ctx.beginPath();
  ctx.moveTo(0, 500);
  ctx.lineTo(1000, 500);
  ctx.stroke();
  ctx.restore();
}

function drawEmitter() {
  ctx.save();
  ctx.translate(source.x, source.y);
  ctx.fillStyle = "#27322f";
  roundedRect(-42, -25, 82, 50, 5);
  ctx.fill();
  ctx.fillStyle = "#66736d";
  roundedRect(-34, -17, 18, 34, 3);
  ctx.fill();
  ctx.fillStyle = "#151c1a";
  ctx.beginPath();
  ctx.arc(38, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#edf6cf";
  ctx.beginPath();
  ctx.arc(38, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("L-08", 0, 78);
  ctx.restore();
}

function drawGate(position, angle, locked, label) {
  ctx.save();
  ctx.translate(position.x, position.y);

  ctx.fillStyle = "#75817b";
  ctx.fillRect(-5, 46, 10, 58);
  ctx.fillStyle = "#27322f";
  roundedRect(-24, 100, 48, 9, 2);
  ctx.fill();

  ctx.rotate(angle * Math.PI / 180);
  ctx.strokeStyle = locked ? "#84a91f" : "#4e5a55";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#eef6dc";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-64, 0);
  ctx.lineTo(64, 0);
  ctx.stroke();

  ctx.fillStyle = locked ? "#b9e45b" : "#27322f";
  ctx.beginPath();
  ctx.arc(-64, 0, 7, 0, Math.PI * 2);
  ctx.arc(64, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(label, position.x, position.y + 125);
  ctx.restore();
}

function drawReceiver() {
  ctx.save();
  ctx.translate(receiver.x, receiver.y);
  ctx.fillStyle = "#d8ded3";
  roundedRect(-40, -30, 80, 60, 5);
  ctx.fill();
  ctx.strokeStyle = completed ? "#84a91f" : "#6f7b74";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = completed ? "#b9e45b" : "#87938d";
  ctx.beginPath();
  ctx.arc(0, 0, 9 + (completed ? Math.sin(pulse) * 2 : 0), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(completed ? "RECEIVER / ACTIVE" : "RECEIVER", 0, -54);
  ctx.restore();
}

function pointOnSegment(start, end, progress) {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress
  };
}

function drawBeamSegment(start, end) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowColor = "#b9e45b";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = "rgba(224, 252, 158, 0.95)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.restore();
}

function drawBeam() {
  if (!beamVisible) return;

  const segments = [
    { start: { x: source.x + 38, y: source.y }, end: gateA },
    { start: gateA, end: gateB },
    { start: gateB, end: receiver }
  ];
  const lengths = segments.map((segment) =>
    Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y)
  );
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = total * beamProgress;

  segments.forEach((segment, index) => {
    if (remaining <= 0) return;
    const visible = Math.min(1, remaining / lengths[index]);
    drawBeamSegment(segment.start, pointOnSegment(segment.start, segment.end, visible));
    remaining -= lengths[index];
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  drawEmitter();
  drawGate(gateA, gateAAngle, gateALocked, "GATE A");
  drawGate(gateB, gateBAngle, gateBLocked, "GATE B");
  drawReceiver();
  drawBeam();
}

function normalizeAngle(angle) {
  return ((Math.round(angle) % 360) + 360) % 360;
}

function updateStatus() {
  const displayA = normalizeAngle(gateAAngle);
  const displayB = normalizeAngle(gateBAngle);
  gateAStatus.innerHTML = `GATE A <b>${displayA}°</b>`;
  gateBStatus.innerHTML = `GATE B <b>${displayB}°</b>`;
}

function animate(time) {
  const delta = (time - lastTime) / 1000;
  lastTime = time;
  pulse += 0.08;

  if (!gateALocked) gateAAngle = (gateAAngle + delta * 54) % 360;
  if (!gateBLocked) gateBAngle = (gateBAngle - delta * 42 + 360) % 360;
  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + delta * 0.38);
  }

  updateStatus();
  render();
  requestAnimationFrame(animate);
}

function toggleGate(button, gateLetter) {
  if (completed) return;

  if (gateLetter === "A") {
    gateALocked = !gateALocked;
    button.classList.toggle("locked", gateALocked);
    button.querySelector("b").textContent = gateALocked ? "LOCKED" : "LOCK";
  } else {
    gateBLocked = !gateBLocked;
    button.classList.toggle("locked", gateBLocked);
    button.querySelector("b").textContent = gateBLocked ? "LOCKED" : "LOCK";
  }
  beamVisible = false;
  beamProgress = 0;
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Lock both gates near 0° or 180°.";
}

function aligned(angle) {
  const normalized = normalizeAngle(angle);
  return normalized <= 12 || normalized >= 348 ||
    (normalized >= 168 && normalized <= 192);
}

function fireBeam() {
  if (completed) return;

  beamVisible = true;
  beamProgress = 0;
  hint.classList.add("hidden");
  const successful = gateALocked && gateBLocked && aligned(gateAAngle) && aligned(gateBAngle);

  window.setTimeout(() => {
    if (successful) {
      completed = true;
      successPanel.classList.add("visible");
    } else {
      hint.querySelector("span:last-child").textContent =
        "Gate window blocked. Unlock and capture both at 0°.";
      hint.classList.remove("hidden");
    }
  }, 1800);
}

function resetLab() {
  gateAAngle = 30;
  gateBAngle = 210;
  gateALocked = false;
  gateBLocked = false;
  beamVisible = false;
  beamProgress = 0;
  completed = false;
  successPanel.classList.remove("visible");
  [gateAButton, gateBButton].forEach((button) => {
    button.classList.remove("locked");
    button.querySelector("b").textContent = "LOCK";
  });
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Lock Gate A and Gate B in the open position.";
}

gateAButton.addEventListener("click", () => toggleGate(gateAButton, "A"));
gateBButton.addEventListener("click", () => toggleGate(gateBButton, "B"));
fireButton.addEventListener("click", fireBeam);
resetButton.addEventListener("click", resetLab);
nextButton.addEventListener("click", () => {
  nextButton.textContent = "UNLOCKED";
  nextButton.disabled = true;
});

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  ctx.setTransform(ratio * rect.width / 1000, 0, 0, ratio * rect.height / 620, 0, 0);
  render();
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
requestAnimationFrame(animate);
