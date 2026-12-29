const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const angleInput = document.getElementById("angle");
const angleValue = document.getElementById("angleValue");
const fireButton = document.getElementById("fireButton");
const resetButton = document.getElementById("resetButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");

const source = { x: 170, y: 350 };
const mirror = { x: 500, y: 350 };
const receiver = { x: 500, y: 130 };
const targetAngle = -45;

let angle = 0;
let beamVisible = false;
let beamProgress = 0;
let completed = false;
let pulse = 0;
let animationFrame = null;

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
  ctx.lineTo(mirror.x, mirror.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mirror.x, mirror.y);
  ctx.lineTo(receiver.x, receiver.y);
  ctx.stroke();
  ctx.restore();
}

function drawBench() {
  ctx.save();
  ctx.fillStyle = "#dfe5da";
  roundedRect(0, 500, 1000, 120, 0);
  ctx.fill();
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

function drawMirror() {
  ctx.save();
  ctx.translate(mirror.x, mirror.y);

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
  ctx.fillText("M-01", mirror.x, mirror.y + 125);
  ctx.restore();
}

function drawReceiver() {
  const lit = completed;
  ctx.save();
  ctx.translate(receiver.x, receiver.y);

  ctx.fillStyle = "#d8ded3";
  roundedRect(-40, -30, 80, 60, 5);
  ctx.fill();

  ctx.strokeStyle = lit ? "#84a91f" : "#6f7b74";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = lit ? "#b9e45b" : "#87938d";
  ctx.beginPath();
  ctx.arc(0, 0, 9 + (lit ? Math.sin(pulse) * 2 : 0), 0, Math.PI * 2);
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
  ctx.fillText(lit ? "RECEIVER / ACTIVE" : "RECEIVER", 0, -54);
  ctx.restore();
}

function reflectDirection() {
  const rad = angle * Math.PI / 180;
  const tangent = { x: Math.cos(rad), y: Math.sin(rad) };
  const normal = { x: -tangent.y, y: tangent.x };
  const incoming = { x: 1, y: 0 };
  const dot = incoming.x * normal.x + incoming.y * normal.y;
  return {
    x: incoming.x - 2 * dot * normal.x,
    y: incoming.y - 2 * dot * normal.y
  };
}

function segmentCircleHit(origin, direction, endT, circle, radius) {
  const ocx = circle.x - origin.x;
  const ocy = circle.y - origin.y;
  const projection = ocx * direction.x + ocy * direction.y;
  if (projection < 0 || projection > endT) return false;
  const closestX = origin.x + direction.x * projection;
  const closestY = origin.y + direction.y * projection;
  return Math.hypot(circle.x - closestX, circle.y - closestY) <= radius;
}

function drawBeam() {
  if (!beamVisible) return;

  const reflected = reflectDirection();
  const firstLength = Math.max(0, mirror.x - source.x);
  const fullSecondLength = 320;
  const secondLength = fullSecondLength * beamProgress;

  const drawGlow = (points) => {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "#b9e45b";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "rgba(185, 228, 91, 0.72)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    ctx.lineTo(points[1].x, points[1].y);
    ctx.lineTo(points[2].x, points[2].y);
    ctx.stroke();

    ctx.shadowBlur = 4;
    ctx.strokeStyle = "#f3ffd2";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };

  const incomingEnd = {
    x: source.x + firstLength * beamProgress,
    y: source.y
  };
  const firstVisible = beamProgress > 0;

  if (firstVisible) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.shadowColor = "#b9e45b";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "rgba(224, 252, 158, 0.95)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(source.x + 38, source.y);
    ctx.lineTo(incomingEnd.x, incomingEnd.y);
    ctx.stroke();
    ctx.restore();
  }

  if (beamProgress > firstLength / (firstLength + fullSecondLength)) {
    const reflectionProgress = Math.min(
      1,
      (beamProgress - firstLength / (firstLength + fullSecondLength)) /
      (fullSecondLength / (firstLength + fullSecondLength))
    );
    const secondEnd = {
      x: mirror.x + reflected.x * 320 * reflectionProgress,
      y: mirror.y + reflected.y * 320 * reflectionProgress
    };
    ctx.save();
    ctx.lineCap = "round";
    ctx.shadowColor = "#b9e45b";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "rgba(224, 252, 158, 0.95)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mirror.x, mirror.y);
    ctx.lineTo(secondEnd.x, secondEnd.y);
    ctx.stroke();
    ctx.restore();
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  drawEmitter();
  drawMirror();
  drawReceiver();
  drawBeam();
}

function animate() {
  pulse += 0.08;

  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + 0.018);
  }

  render();
  animationFrame = requestAnimationFrame(animate);
}

function updateAngle() {
  angle = Number(angleInput.value);
  angleValue.textContent = `${angle > 0 ? "+" : ""}${angle}°`;
  beamVisible = false;
  beamProgress = 0;
  completed = false;
  successPanel.classList.remove("visible");
  hint.classList.remove("hidden");
  render();
}

function fireBeam() {
  if (completed) return;

  beamVisible = true;
  beamProgress = 0;
  hint.classList.add("hidden");

  const aligned = Math.abs(angle - targetAngle) <= 2;

  window.setTimeout(() => {
    if (aligned) {
      completed = true;
      successPanel.classList.add("visible");
    } else {
      hint.querySelector("span:last-child").textContent =
        "Beam missed the receiver. Try an angle near −45°.";
      hint.classList.remove("hidden");
    }
  }, aligned ? 1400 : 1000);
}

function resetLab() {
  angleInput.value = "0";
  completed = false;
  beamVisible = false;
  beamProgress = 0;
  hint.querySelector("span:last-child").textContent =
    "Adjust the mirror angle, then fire the beam.";
  hint.classList.remove("hidden");
  successPanel.classList.remove("visible");
  updateAngle();
}

angleInput.addEventListener("input", updateAngle);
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
animationFrame = requestAnimationFrame(animate);