const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const angleAInput = document.getElementById("angleA");
const angleBInput = document.getElementById("angleB");
const angleAValue = document.getElementById("angleAValue");
const angleBValue = document.getElementById("angleBValue");
const fireButton = document.getElementById("fireButton");
const resetButton = document.getElementById("resetButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");

const source = { x: 150, y: 380 };
const mirrorA = { x: 430, y: 380 };
const mirrorB = { x: 430, y: 170 };
const receiver = { x: 790, y: 170 };
const targetAngle = -45;

let angleA = 0;
let angleB = 0;
let beamVisible = false;
let beamProgress = 0;
let completed = false;
let pulse = 0;

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawGrid() {
  ctx.save();
  ctx.strokeStyle = "rgba(109, 125, 112, 0.11)";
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

  ctx.strokeStyle = "rgba(109, 125, 112, 0.19)";
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(source.x, source.y);
  ctx.lineTo(mirrorA.x, mirrorA.y);
  ctx.lineTo(mirrorB.x, mirrorB.y);
  ctx.lineTo(receiver.x, receiver.y);
  ctx.stroke();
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
  ctx.fillStyle = "#cfd7c9";
  ctx.fillRect(0, 518, 1000, 3);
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
  ctx.fillStyle = "#b9e45b";
  ctx.beginPath();
  ctx.arc(38, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#66736d";
  ctx.fillRect(-4, 25, 8, 32);
  ctx.fillStyle = "#27322f";
  roundedRect(-22, 54, 44, 8, 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("L-01", 0, 78);
  ctx.restore();
}

function drawMirror(position, angle, label) {
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.fillStyle = "#75817b";
  ctx.fillRect(-5, 35, 10, 58);
  ctx.fillStyle = "#27322f";
  roundedRect(-24, 88, 48, 9, 2);
  ctx.fill();
  ctx.rotate(angle * Math.PI / 180);
  ctx.strokeStyle = "#4e5a55";
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-70, 0);
  ctx.lineTo(70, 0);
  ctx.stroke();
  ctx.strokeStyle = "#eef6dc";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-67, -4);
  ctx.lineTo(67, -4);
  ctx.stroke();
  ctx.fillStyle = "#27322f";
  ctx.beginPath();
  ctx.arc(-70, 0, 8, 0, Math.PI * 2);
  ctx.arc(70, 0, 8, 0, Math.PI * 2);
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
  ctx.fillStyle = "#27322f";
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.lineTo(12, -30);
  ctx.lineTo(19, -42);
  ctx.lineTo(-19, -42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(completed ? "RECEIVER / ACTIVE" : "RECEIVER", 0, -54);
  ctx.restore();
}

function reflect(incoming, mirrorAngle) {
  const radians = mirrorAngle * Math.PI / 180;
  const tangent = { x: Math.cos(radians), y: Math.sin(radians) };
  const dot = incoming.x * tangent.x + incoming.y * tangent.y;
  return {
    x: 2 * dot * tangent.x - incoming.x,
    y: 2 * dot * tangent.y - incoming.y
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

function pointOnSegment(start, end, progress) {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress
  };
}

function drawBeam() {
  if (!beamVisible) return;

  const secondDirection = reflect({ x: 1, y: 0 }, angleA);
  const secondEnd = secondDirection.y < 0
    ? { x: mirrorA.x, y: mirrorA.y - 210 }
    : pointOnSegment(mirrorA, mirrorB, 1);

  const thirdDirection = reflect(secondDirection, angleB);
  const thirdEnd = {
    x: mirrorB.x + thirdDirection.x * 500,
    y: mirrorB.y + thirdDirection.y * 500
  };

  const segments = [
    { start: { x: source.x + 38, y: source.y }, end: mirrorA },
    { start: mirrorA, end: mirrorB },
    { start: mirrorB, end: thirdDirection.x >= 0 ? receiver : thirdEnd }
  ];

  const segmentLengths = segments.map((segment) =>
    Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y)
  );
  const totalLength = segmentLengths.reduce((sum, length) => sum + length, 0);
  const traveled = totalLength * beamProgress;

  let remaining = traveled;
  segments.forEach((segment, index) => {
    const length = segmentLengths[index];
    if (remaining <= 0) return;
    const visibleProgress = Math.min(1, remaining / length);
    drawBeamSegment(segment.start, pointOnSegment(segment.start, segment.end, visibleProgress));
    remaining -= length;
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  drawEmitter();
  drawMirror(mirrorA, angleA, "M-01");
  drawMirror(mirrorB, angleB, "M-02");
  drawReceiver();
  drawBeam();
}

function animate() {
  pulse += 0.08;
  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + 0.012);
  }
  render();
  requestAnimationFrame(animate);
}

function formatAngle(angle) {
  return `${angle > 0 ? "+" : ""}${angle}°`;
}

function updateAngles() {
  angleA = Number(angleAInput.value);
  angleB = Number(angleBInput.value);
  angleAValue.textContent = formatAngle(angleA);
  angleBValue.textContent = formatAngle(angleB);
  beamVisible = false;
  beamProgress = 0;
  completed = false;
  successPanel.classList.remove("visible");
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Rotate both mirrors, then fire the beam.";
  render();
}

function fireBeam() {
  if (completed) return;
  beamVisible = true;
  beamProgress = 0;
  hint.classList.add("hidden");

  const aligned =
    Math.abs(angleA - targetAngle) <= 2 &&
    Math.abs(angleB - targetAngle) <= 2;

  window.setTimeout(() => {
    if (aligned) {
      completed = true;
      successPanel.classList.add("visible");
    } else {
      hint.querySelector("span:last-child").textContent =
        "Beam lost in the laboratory. Align both mirrors near −45°.";
      hint.classList.remove("hidden");
    }
  }, 2400);
}

function resetLab() {
  angleAInput.value = "0";
  angleBInput.value = "0";
  updateAngles();
}

angleAInput.addEventListener("input", updateAngles);
angleBInput.addEventListener("input", updateAngles);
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
