const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const angleAInput = document.getElementById("angleA");
const angleBInput = document.getElementById("angleB");
const angleCInput = document.getElementById("angleC");
const angleAValue = document.getElementById("angleAValue");
const angleBValue = document.getElementById("angleBValue");
const angleCValue = document.getElementById("angleCValue");
const fireButton = document.getElementById("fireButton");
const resetButton = document.getElementById("resetButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");

const source = { x: 150, y: 380 };
const mirrorA = { x: 400, y: 380 };
const mirrorB = { x: 400, y: 150 };
const mirrorC = { x: 720, y: 150 };
const receiver = { x: 720, y: 380 };

let angleA = 0;
let angleB = 0;
let angleC = 0;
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
  ctx.strokeStyle = "rgba(109, 125, 112, 0.09)";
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

  ctx.strokeStyle = "rgba(132, 169, 31, 0.16)";
  ctx.setLineDash([3, 9]);
  ctx.beginPath();
  ctx.moveTo(mirrorA.x - 150, mirrorA.y);
  ctx.lineTo(mirrorA.x + 150, mirrorA.y);
  ctx.moveTo(mirrorA.x, mirrorA.y - 150);
  ctx.lineTo(mirrorA.x, mirrorA.y + 150);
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
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("L-04", 0, 78);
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
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(completed ? "RECEIVER / ACTIVE" : "RECEIVER", 0, -54);
  ctx.restore();
}

function drawEnvironmentalIndicators() {
  ctx.save();
  ctx.fillStyle = "rgba(132, 169, 31, 0.18)";
  ctx.beginPath();
  ctx.arc(mirrorA.x - 118, mirrorA.y - 118, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#84a91f";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.fillText("↗", mirrorA.x - 121, mirrorA.y - 114);

  ctx.beginPath();
  ctx.arc(mirrorB.x + 118, mirrorB.y, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText("→", mirrorB.x + 115, mirrorB.y + 4);

  ctx.beginPath();
  ctx.arc(mirrorC.x + 118, mirrorC.y + 118, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText("↘", mirrorC.x + 115, mirrorC.y + 122);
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

function drawHiddenBeam() {
  if (!beamVisible) return;

  const segments = [
    { start: { x: source.x + 38, y: source.y }, end: mirrorA },
    { start: mirrorA, end: mirrorB },
    { start: mirrorB, end: mirrorC },
    { start: mirrorC, end: receiver }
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
  drawEnvironmentalIndicators();
  drawMirror(mirrorA, angleA, "M-01");
  drawMirror(mirrorB, angleB, "M-02");
  drawMirror(mirrorC, angleC, "M-03");
  drawReceiver();
  drawHiddenBeam();
}

function animate() {
  pulse += 0.08;
  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + 0.007);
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
  angleC = Number(angleCInput.value);
  angleAValue.textContent = formatAngle(angleA);
  angleBValue.textContent = formatAngle(angleB);
  angleCValue.textContent = formatAngle(angleC);
  beamVisible = false;
  beamProgress = 0;
  completed = false;
  successPanel.classList.remove("visible");
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Observe the clues, then arrange the mirrors.";
  render();
}

function fireBeam() {
  if (completed) return;
  beamVisible = true;
  beamProgress = 0;
  hint.classList.add("hidden");

  const aligned =
    Math.abs(angleA + 45) <= 2 &&
    Math.abs(angleB - 45) <= 2 &&
    Math.abs(angleC + 45) <= 2;

  window.setTimeout(() => {
    if (aligned) {
      completed = true;
      successPanel.classList.add("visible");
    } else {
      hint.querySelector("span:last-child").textContent =
        "The environment remains dark. Compare the three indicator directions.";
      hint.classList.remove("hidden");
    }
  }, 3800);
}

function resetLab() {
  angleAInput.value = "0";
  angleBInput.value = "0";
  angleCInput.value = "0";
  updateAngles();
}

angleAInput.addEventListener("input", updateAngles);
angleBInput.addEventListener("input", updateAngles);
angleCInput.addEventListener("input", updateAngles);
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
