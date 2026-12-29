window.PrismLab = (() => {
  const LOGICAL_WIDTH = 1000;
  const LOGICAL_HEIGHT = 620;
  const BENCH_Y = 500;
  const DEG = Math.PI / 180;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatAngle(value) {
    const rounded = Math.round(value);
    return `${rounded > 0 ? "+" : ""}${rounded}°`;
  }

  function pointOnSegment(start, end, progress) {
    return {
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress
    };
  }

  function rayCircleHit(origin, dir, center, radius) {
    const ox = origin.x - center.x;
    const oy = origin.y - center.y;
    const proj = -(ox * dir.x + oy * dir.y);
    if (proj <= 0.001) return null;

    const closestX = origin.x + dir.x * proj;
    const closestY = origin.y + dir.y * proj;
    const dist = Math.hypot(closestX - center.x, closestY - center.y);
    if (dist > radius) return null;

    return { t: proj, dist };
  }

  function raySegmentHit(origin, dir, p1, p2) {
    const sx = p2.x - p1.x;
    const sy = p2.y - p1.y;
    const denom = dir.x * sy - dir.y * sx;
    if (Math.abs(denom) < 1e-6) return null;

    const qx = p1.x - origin.x;
    const qy = p1.y - origin.y;
    const t = (qx * sy - qy * sx) / denom;
    const u = (qx * dir.y - qy * dir.x) / denom;

    if (t <= 0.5 || u < -0.02 || u > 1.02) return null;
    return {
      t,
      u,
      point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t }
    };
  }

  function reflectDir(dir, mirrorAngleDeg) {
    const rad = mirrorAngleDeg * DEG;
    const nx = -Math.sin(rad);
    const ny = Math.cos(rad);
    const dot = dir.x * nx + dir.y * ny;
    return {
      x: dir.x - 2 * dot * nx,
      y: dir.y - 2 * dot * ny
    };
  }

  function mirrorEndpoints(mirror) {
    const rad = mirror.angle * DEG;
    const dx = Math.cos(rad) * mirror.halfLength;
    const dy = Math.sin(rad) * mirror.halfLength;
    return {
      p1: { x: mirror.x - dx, y: mirror.y - dy },
      p2: { x: mirror.x + dx, y: mirror.y + dy }
    };
  }

  function rayBoundsHit(origin, dir) {
    let maxT = 1400;
    if (dir.x > 0.0001) maxT = Math.min(maxT, (LOGICAL_WIDTH - 14 - origin.x) / dir.x);
    if (dir.x < -0.0001) maxT = Math.min(maxT, (14 - origin.x) / dir.x);
    if (dir.y > 0.0001) maxT = Math.min(maxT, (BENCH_Y - origin.y) / dir.y);
    if (dir.y < -0.0001) maxT = Math.min(maxT, (14 - origin.y) / dir.y);
    return Math.max(0, maxT);
  }

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawGrid(ctx, title) {
    ctx.save();
    ctx.strokeStyle = "rgba(109, 125, 112, 0.10)";
    ctx.lineWidth = 1;
    for (let x = 40; x < LOGICAL_WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BENCH_Y);
      ctx.stroke();
    }
    for (let y = 20; y < BENCH_Y; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }

    if (title) {
      ctx.fillStyle = "rgba(104, 115, 111, 0.58)";
      ctx.font = '500 9px "DM Mono", monospace';
      ctx.textAlign = "left";
      ctx.fillText(title, 24, 28);
    }
    ctx.restore();
  }

  function drawBench(ctx, leftNote, rightNote) {
    ctx.save();
    ctx.fillStyle = "#dfe5da";
    ctx.fillRect(0, BENCH_Y, LOGICAL_WIDTH, LOGICAL_HEIGHT - BENCH_Y);

    ctx.strokeStyle = "#b8c1b5";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, BENCH_Y);
    ctx.lineTo(LOGICAL_WIDTH, BENCH_Y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(104, 115, 111, 0.35)";
    ctx.lineWidth = 1;
    for (let x = 60; x <= 940; x += 20) {
      const major = x % 100 === 0;
      ctx.beginPath();
      ctx.moveTo(x, BENCH_Y);
      ctx.lineTo(x, BENCH_Y + (major ? 12 : 6));
      ctx.stroke();
      if (major) {
        ctx.fillStyle = "rgba(104, 115, 111, 0.55)";
        ctx.font = '500 8px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${x}mm`, x, BENCH_Y + 24);
      }
    }

    ctx.fillStyle = "#7a867e";
    ctx.font = '500 9px "DM Mono", monospace';
    ctx.textAlign = "left";
    if (leftNote) ctx.fillText(leftNote, 28, 578);
    ctx.textAlign = "right";
    if (rightNote) ctx.fillText(rightNote, 972, 578);
    ctx.restore();
  }

  function drawMountPost(ctx, x, topY, accent) {
    ctx.save();
    ctx.fillStyle = "rgba(125, 138, 128, 0.24)";
    ctx.fillRect(x - 3, topY, 6, Math.max(0, BENCH_Y - topY));
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x - 14, BENCH_Y - 4, 28, 4);
    ctx.restore();
  }

  function drawEmitter(ctx, emitter, subtitle, beamColor) {
    const color = beamColor || "#f2f8d8";
    ctx.save();
    ctx.translate(emitter.x, emitter.y);

    ctx.fillStyle = "#242f2c";
    roundedRect(ctx, -44, -26, 84, 52, 5);
    ctx.fill();

    ctx.fillStyle = "#5a6761";
    ctx.fillRect(-35, -18, 16, 36);
    ctx.fillStyle = "#3e4944";
    ctx.fillRect(-35, -10, 16, 3);
    ctx.fillRect(-35, -1, 16, 3);
    ctx.fillRect(-35, 8, 16, 3);

    ctx.fillStyle = "#141b19";
    ctx.beginPath();
    ctx.arc(emitter.nozzleOffset - 2, 0, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(emitter.nozzleOffset - 2, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#6c7872";
    ctx.font = '500 9px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("EMITTER", -2, 46);
    ctx.fillStyle = "#8a968f";
    ctx.fillText(subtitle || "WHITE / BROAD", -2, 58);
    ctx.restore();
  }

  function drawMirrorSurface(ctx, mirror, options) {
    const opts = options || {};
    const active = Boolean(opts.active);
    const hovered = Boolean(opts.hovered);
    const moving = Boolean(opts.moving);

    ctx.save();
    ctx.translate(mirror.x, mirror.y);

    if (active || hovered) {
      ctx.strokeStyle = hovered ? "rgba(132, 169, 31, 0.55)" : "rgba(132, 169, 31, 0.25)";
      ctx.lineWidth = hovered ? 1.8 : 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, mirror.halfLength + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    ctx.rotate(mirror.angle * DEG);

    // Backing frame
    ctx.strokeStyle = hovered ? "#6e9114" : moving ? "#283532" : "#44524d";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-mirror.halfLength, 0);
    ctx.lineTo(mirror.halfLength, 0);
    ctx.stroke();

    // Specular silver/lime reflective coating (both faces usable)
    ctx.strokeStyle = active ? "#eff8d8" : "#dce6dc";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-mirror.halfLength + 3, 0);
    ctx.lineTo(mirror.halfLength - 3, 0);
    ctx.stroke();

    ctx.restore();

    // Center pivot
    ctx.fillStyle = active ? "#b9e45b" : moving ? "#ff9e62" : "#9aa49d";
    ctx.beginPath();
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#18211f";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawLaserSegment(ctx, start, end, color, progress, pulse, stageOffset, isHit) {
    const endPt = pointOnSegment(start, end, progress);
    ctx.save();
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(endPt.x, endPt.y);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(endPt.x, endPt.y);
    ctx.stroke();

    if (progress >= 1) {
      const t = (pulse * 0.55 + stageOffset * 0.27) % 1;
      const photon = pointOnSegment(start, end, t);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(photon.x, photon.y, 2.8, 0, Math.PI * 2);
      ctx.fill();

      if (isHit) {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(end.x, end.y, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  return {
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT,
    BENCH_Y,
    DEG,
    clamp,
    formatAngle,
    pointOnSegment,
    rayCircleHit,
    raySegmentHit,
    reflectDir,
    mirrorEndpoints,
    rayBoundsHit,
    roundedRect,
    drawGrid,
    drawBench,
    drawMountPost,
    drawEmitter,
    drawMirrorSurface,
    drawLaserSegment
  };
})();

window.PrismPhases = window.PrismPhases || {};
