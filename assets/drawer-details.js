// Калькулятор деталировки выдвижных ящиков.
(function () {
  "use strict";

  const GUIDES = {
    ball: {
      name: "Шариковые полного выдвижения",
      clearance: 12.7,
      minLength: 250,
      maxLength: 600,
      step: 50,
      hint: "Боковой зазор 12,7 мм на сторону (итого −25,4 мм), шаг длины 50 мм от 250 до 600 мм."
    },
    roller: {
      name: "Роликовые частичного выдвижения",
      clearance: 12.5,
      minLength: 250,
      maxLength: 600,
      step: 50,
      hint: "Боковой зазор 12,5 мм на сторону (итого −25 мм), шаг длины 50 мм от 250 до 600 мм."
    },
    hidden: {
      name: "Скрытого монтажа (Blum Tandem / Hettich Quadro)",
      clearance: 5,
      minLength: 250,
      maxLength: 600,
      step: 50,
      hint: "Зазор настраивается вручную: по умолчанию 5 мм на сторону для стенки 16 мм."
    }
  };

  const GROOVE_ALLOWANCE = 8; // мм на сторону для дна в паз
  const BACK_GAP = 10; // мм от направляющей до задней стенки
  const MIN_GUIDE = 250;
  const MAX_GUIDE = 600;
  const GUIDE_STEP = 50;

  const mmFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const meterFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const openingWidthInput = document.getElementById("opening-width");
  const openingHeightInput = document.getElementById("opening-height");
  const bodyDepthInput = document.getElementById("body-depth");
  const drawersCountInput = document.getElementById("drawers-count");
  const thicknessSelect = document.getElementById("wall-thickness");
  const customThicknessField = document.getElementById("field-custom-thickness");
  const customThicknessInput = document.getElementById("custom-thickness");
  const guideSelect = document.getElementById("guide-type");
  const guideHint = document.getElementById("guide-hint");
  const clearanceInput = document.getElementById("side-clearance");
  const clearanceHint = document.getElementById("clearance-hint");
  const heightGapInput = document.getElementById("height-gap");
  const bottomSelect = document.getElementById("bottom-type");
  const shelvesCountInput = document.getElementById("shelves-count");
  const frontGapInput = document.getElementById("front-gap");

  const guideLengthOutput = document.getElementById("guide-length");
  const guideNote = document.getElementById("guide-note");
  const drawerWidthOutput = document.getElementById("drawer-width");
  const drawerHeightOutput = document.getElementById("drawer-height");
  const heightNote = document.getElementById("height-note");
  const drawersTotalOutput = document.getElementById("drawers-total");
  const edgeTotalOutput = document.getElementById("edge-total");
  const calcStatus = document.getElementById("calc-status");

  const partsBody = document.getElementById("parts-body");
  const partsPerDrawer = document.getElementById("parts-per-drawer");
  const partsPerBatch = document.getElementById("parts-per-batch");
  const partsEdgeTotal = document.getElementById("parts-edge-total");

  const schemeGapLeft = document.getElementById("scheme-gap-left");
  const schemeGapRight = document.getElementById("scheme-gap-right");
  const schemeDrawer = document.getElementById("scheme-drawer");
  const schemeBottom = document.getElementById("scheme-bottom");
  const schemeOpeningLabel = document.getElementById("scheme-opening-label");
  const schemeDrawerLabel = document.getElementById("scheme-drawer-label");
  const schemeBottomLabel = document.getElementById("scheme-bottom-label");
  const schemeGapLeftLabel = document.getElementById("scheme-gap-left-label");
  const schemeGapRightLabel = document.getElementById("scheme-gap-right-label");
  const schemeWidthLabel = document.getElementById("scheme-width-label");
  const schemeDepthLabel = document.getElementById("scheme-depth-label");

  const bodyFrontSvg = document.getElementById("body-front-svg");
  const bodyFrontMeta = document.getElementById("body-front-meta");
  const bodySideSvg = document.getElementById("body-side-svg");
  const bodySideMeta = document.getElementById("body-side-meta");

  const copyButton = document.getElementById("copy-cutting");
  const toast = document.getElementById("toast");

  const SCHEME = {
    x: 70,
    y: 60,
    width: 580,
    height: 150
  };

  let toastTimer = null;

  function toNumber(value, fallback) {
    const cleaned = String(value).replace(/\s/g, "").replace(",", ".");
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function readClamped(input, min, max, fallback) {
    return clamp(toNumber(input.value, fallback), min, max);
  }

  // Приведение к диапазону min/max выполняется только по событию blur.
  // Во время ввода поле не изменяется, чтобы пользователь мог стирать число.
  function clampInputToRange(input) {
    const min = input.min !== "" ? parseFloat(input.min) : -Infinity;
    const max = input.max !== "" ? parseFloat(input.max) : Infinity;
    const value = toNumber(input.value, NaN);

    if (!Number.isFinite(value)) {
      input.value = min !== -Infinity ? String(min) : "";
      return;
    }

    input.value = String(clamp(value, min, max));
  }

  function getGuide() {
    return GUIDES[guideSelect.value] || GUIDES.ball;
  }

  function getThickness() {
    if (thicknessSelect.value === "custom") {
      return readClamped(customThicknessInput, 8, 40, 16);
    }
    return readClamped(thicknessSelect, 8, 40, 16);
  }

  function syncGuideFields() {
    const guide = getGuide();
    const isHidden = guideSelect.value === "hidden";

    guideHint.textContent = guide.hint;
    clearanceInput.readOnly = !isHidden;
    clearanceInput.value = String(guide.clearance);
    clearanceHint.textContent = isHidden
      ? "Можно изменить под свою систему."
      : "Для этого типа зазор фиксированный.";
  }

  function calculate() {
    const openingWidth = readClamped(openingWidthInput, 100, 5000, 800);
    const openingHeight = readClamped(openingHeightInput, 50, 3000, 200);
    const bodyDepth = readClamped(bodyDepthInput, 100, 1500, 500);
    const drawersCount = Math.floor(readClamped(drawersCountInput, 1, 20, 1));
    const thickness = getThickness();
    const guide = getGuide();
    const clearance = clamp(readClamped(clearanceInput, 0, 30, guide.clearance), 0, 30);
    const heightGap = readClamped(heightGapInput, 0, 200, 30);
    const bottomInGroove = bottomSelect.value === "groove";
    const shelvesCount = Math.floor(readClamped(shelvesCountInput, 0, 10, 1));
    const frontGap = clamp(readClamped(frontGapInput, 0, 6, 2.5), 0, 6);

    const warnings = [];

    // Рекомендуемая длина направляющих: вниз до шага 50 мм, с зазором 10 мм до задней стенки.
    const usableDepth = bodyDepth - BACK_GAP;
    let guideLength = Math.floor(usableDepth / GUIDE_STEP) * GUIDE_STEP;

    if (guideLength < MIN_GUIDE) {
      guideLength = MIN_GUIDE;
      warnings.push("Глубина корпуса мала: принята минимальная длина направляющих 250 мм.");
    } else if (guideLength > MAX_GUIDE) {
      guideLength = MAX_GUIDE;
      warnings.push("Глубина корпуса большая: принята максимальная длина направляющих 600 мм.");
    }

    const drawerWidth = openingWidth - 2 * clearance;
    const drawerHeight = Math.floor((openingHeight - heightGap) / drawersCount);
    const innerWidth = drawerWidth - 2 * thickness;

    let bottomWidth = 0;
    let bottomLength = 0;

    if (bottomInGroove) {
      bottomWidth = innerWidth + 2 * GROOVE_ALLOWANCE;
      bottomLength = guideLength - 2 * thickness + 2 * GROOVE_ALLOWANCE;
    } else {
      bottomWidth = drawerWidth;
      bottomLength = guideLength;
    }

    if (drawerWidth <= 0) {
      warnings.push("Ширина проёма меньше суммы зазоров направляющих — ящик не поместится.");
    } else if (innerWidth <= 0) {
      warnings.push("Стенки не помещаются по ширине: уменьшите толщину материала или зазор.");
    }

    if (drawerHeight <= 0) {
      warnings.push("Высота проёма слишком мала для выбранного количества ящиков и зазора.");
    }

    const frontsTotal = drawersCount * Math.max(drawerHeight, 0) + (drawersCount + 1) * frontGap;
    if (drawerHeight > 0 && frontsTotal > openingHeight) {
      warnings.push("Сумма высот фасадов и зазоров больше высоты проёма — уменьшите зазор фасадов или количество ящиков.");
    }

    const safe = drawerWidth > 0 && innerWidth > 0 && drawerHeight > 0 && bottomWidth > 0 && bottomLength > 0;

    const edgePerDrawer = safe ? (2 * drawerHeight + 2 * innerWidth) : 0;
    const edgePerBatch = edgePerDrawer * drawersCount;
    const partsPerDrawerCount = 5;

    guideLengthOutput.textContent = mmFormat.format(guideLength) + " мм";
    guideNote.textContent = "шаг 50 мм · диапазон 250–600 мм";
    drawerWidthOutput.textContent = safe ? mmFormat.format(drawerWidth) + " мм" : "—";
    drawerHeightOutput.textContent = safe ? mmFormat.format(drawerHeight) + " мм" : "—";
    heightNote.textContent = "зазор " + mmFormat.format(heightGap) + " мм на всю высоту";
    drawersTotalOutput.textContent = intFormat.format(drawersCount) + " шт.";
    edgeTotalOutput.textContent = meterFormat.format(edgePerBatch / 1000) + " м";

    calcStatus.textContent = warnings.join(" ");
    calcStatus.classList.toggle("status--warn", warnings.length > 0);

    partsPerDrawer.textContent = intFormat.format(partsPerDrawerCount) + " шт.";
    partsPerBatch.textContent = intFormat.format(partsPerDrawerCount * drawersCount) + " шт.";
    partsEdgeTotal.textContent = meterFormat.format(edgePerBatch / 1000) + " м кромки";

    renderParts({
      safe,
      guideLength,
      drawerHeight,
      innerWidth,
      drawerWidth,
      bottomWidth,
      bottomLength,
      drawersCount,
      thickness,
      bottomInGroove
    });

    updateScheme({
      openingWidth,
      bodyDepth,
      guideLength,
      drawerWidth,
      clearance,
      thickness,
      bottomWidth,
      bottomLength,
      bottomInGroove
    });

    renderBody2D({
      safe,
      openingWidth,
      openingHeight,
      bodyDepth,
      drawersCount,
      drawerHeight,
      guideLength,
      thickness,
      clearance,
      frontGap,
      shelvesCount,
      frontGapTotal: frontsTotal
    });

    return {
      shelvesCount,
      frontGap,
      openingWidth,
      openingHeight,
      bodyDepth,
      drawersCount,
      thickness,
      guide,
      clearance,
      heightGap,
      bottomInGroove,
      guideLength,
      drawerWidth,
      drawerHeight,
      innerWidth,
      bottomWidth,
      bottomLength,
      edgePerDrawer,
      edgePerBatch,
      warnings,
      safe
    };
  }

  function renderParts(data) {
    if (!data.safe) {
      partsBody.innerHTML =
        '<tr><td colspan="5">Проверьте размеры проёма, толщину стенок и зазоры — деталировка пока невозможна.</td></tr>';
      return;
    }

    const batch = data.drawersCount;
    const rows = [
      {
        name: "Боковина ящика",
        size: mmFormat.format(data.guideLength) + " × " + mmFormat.format(data.drawerHeight),
        per: "2 шт.",
        total: intFormat.format(2 * batch) + " шт.",
        edge: '<span class="edge-tag">Передний торец</span> 2 × ' + mmFormat.format(data.drawerHeight) + " мм"
      },
      {
        name: "Передняя стенка",
        size: mmFormat.format(data.innerWidth) + " × " + mmFormat.format(data.drawerHeight),
        per: "1 шт.",
        total: intFormat.format(batch) + " шт.",
        edge: '<span class="edge-tag">Верхний торец</span> ' + mmFormat.format(data.innerWidth) + " мм"
      },
      {
        name: "Задняя стенка",
        size: mmFormat.format(data.innerWidth) + " × " + mmFormat.format(data.drawerHeight),
        per: "1 шт.",
        total: intFormat.format(batch) + " шт.",
        edge: '<span class="edge-tag">Верхний торец</span> ' + mmFormat.format(data.innerWidth) + " мм"
      },
      {
        name: "Дно (ДВП/ХДФ 4 мм)",
        size: mmFormat.format(data.bottomWidth) + " × " + mmFormat.format(data.bottomLength),
        per: "1 шт.",
        total: intFormat.format(batch) + " шт.",
        edge: '<span class="edge-tag edge-tag--none">Без кромки</span>'
      }
    ];

    partsBody.innerHTML = rows.map((row) => (
      "<tr>" +
      '<td class="parts-cell-strong">' + row.name + "</td>" +
      '<td class="parts-cell-strong">' + row.size + "</td>" +
      "<td>" + row.per + "</td>" +
      "<td>" + row.total + "</td>" +
      "<td>" + row.edge + "</td>" +
      "</tr>"
    )).join("");
  }

  function updateScheme(data) {
    const opening = SCHEME;
    const widthScale = opening.width / Math.max(data.openingWidth, 1);
    const depthScale = opening.height / Math.max(data.bodyDepth, 1);

    const gapPx = Math.max(2, data.clearance * widthScale);
    const drawerX = opening.x + gapPx;
    const drawerW = Math.max(10, opening.width - 2 * gapPx);
    const drawerH = Math.max(16, Math.min(opening.height, data.guideLength * depthScale));

    const bottomInsetX = data.bottomInGroove ? Math.max(2, data.thickness * widthScale) : 0;
    const bottomInsetY = data.bottomInGroove ? Math.max(2, data.thickness * depthScale) : 0;

    schemeGapLeft.setAttribute("x", opening.x);
    schemeGapLeft.setAttribute("y", opening.y);
    schemeGapLeft.setAttribute("width", gapPx);
    schemeGapLeft.setAttribute("height", opening.height);

    schemeGapRight.setAttribute("x", opening.x + opening.width - gapPx);
    schemeGapRight.setAttribute("y", opening.y);
    schemeGapRight.setAttribute("width", gapPx);
    schemeGapRight.setAttribute("height", opening.height);

    schemeDrawer.setAttribute("x", drawerX);
    schemeDrawer.setAttribute("y", opening.y);
    schemeDrawer.setAttribute("width", drawerW);
    schemeDrawer.setAttribute("height", drawerH);

    schemeBottom.setAttribute("x", drawerX + bottomInsetX);
    schemeBottom.setAttribute("y", opening.y + bottomInsetY);
    schemeBottom.setAttribute("width", Math.max(6, drawerW - 2 * bottomInsetX));
    schemeBottom.setAttribute("height", Math.max(6, drawerH - 2 * bottomInsetY));

    schemeOpeningLabel.textContent = "Проём " + mmFormat.format(data.openingWidth) + " мм";
    schemeWidthLabel.textContent = "проём " + mmFormat.format(data.openingWidth) + " мм";
    schemeDrawerLabel.textContent = "Ящик " + mmFormat.format(data.drawerWidth) + " мм";
    schemeBottomLabel.textContent =
      "дно " + mmFormat.format(data.bottomWidth) + " × " + mmFormat.format(data.bottomLength) + " мм";
    schemeGapLeftLabel.textContent = mmFormat.format(data.clearance);
    schemeGapRightLabel.textContent = mmFormat.format(data.clearance);
    schemeDepthLabel.textContent = "глубина " + mmFormat.format(data.bodyDepth) + " мм";

    const labelY = opening.y + Math.max(drawerH / 2, 16);
    schemeDrawerLabel.setAttribute("y", labelY - 4);
    schemeBottomLabel.setAttribute("y", labelY + 13);

    schemeDrawerLabel.style.display = drawerH > 34 ? "" : "none";
    schemeBottomLabel.style.display = drawerH > 54 ? "" : "none";
  }

  // ---------- 2D-визуализация корпуса ----------

  // Размерная линия по горизонтали с засечками и подписью.
  function dimH(x1, x2, y, label, fontSize) {
    const tick = 4;
    return '<line class="scheme-dim" x1="' + x1 + '" y1="' + (y - tick) + '" x2="' + x1 + '" y2="' + (y + tick) + '"></line>' +
      '<line class="scheme-dim" x1="' + x2 + '" y1="' + (y - tick) + '" x2="' + x2 + '" y2="' + (y + tick) + '"></line>' +
      '<line class="scheme-dim" x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '"></line>' +
      '<text class="scheme-text scheme-text--muted" x="' + ((x1 + x2) / 2) + '" y="' + (y - 5) +
      '" text-anchor="middle" font-size="' + fontSize + '">' + label + "</text>";
  }

  // Размерная линия по вертикали с засечками и подписью справа.
  function dimV(x, y1, y2, label, fontSize) {
    const tick = 4;
    return '<line class="scheme-dim" x1="' + (x - tick) + '" y1="' + y1 + '" x2="' + (x + tick) + '" y2="' + y1 + '"></line>' +
      '<line class="scheme-dim" x1="' + (x - tick) + '" y1="' + y2 + '" x2="' + (x + tick) + '" y2="' + y2 + '"></line>' +
      '<line class="scheme-dim" x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + y2 + '"></line>' +
      '<text class="scheme-text scheme-text--muted" x="' + (x + 6) + '" y="' + ((y1 + y2) / 2 + 4) +
      '" text-anchor="start" font-size="' + fontSize + '">' + label + "</text>";
  }

  // Крестик точки привязки фурнитуры (саморез, конфирмат, шкант).
  function screwMark(cx, cy, size) {
    return '<line class="scheme-screw" x1="' + (cx - size) + '" y1="' + cy + '" x2="' + (cx + size) + '" y2="' + cy + '"></line>' +
      '<line class="scheme-screw" x1="' + cx + '" y1="' + (cy - size) + '" x2="' + cx + '" y2="' + (cy + size) + '"></line>';
  }

  // Heights of the fronts measured from the inner bottom of the case (mm).
  function frontLayout(data) {
    const fh = data.drawerHeight;
    const fg = data.frontGap;
    const fronts = [];
    for (let i = 0; i < data.drawersCount; i += 1) {
      const bottom = fg + i * (fh + fg);
      fronts.push({ bottom: bottom, top: bottom + fh });
    }
    return { fronts: fronts, total: data.drawersCount * fh + (data.drawersCount + 1) * fg };
  }

  // Shelf center heights (mm from the inner bottom) in the space above the fronts.
  function shelfLayout(data, frontsTotal) {
    const t = data.thickness;
    const remaining = data.openingHeight - frontsTotal;
    const shelves = [];
    if (data.shelvesCount > 0 && remaining > data.shelvesCount * t) {
      for (let k = 1; k <= data.shelvesCount; k += 1) {
        shelves.push(frontsTotal + (remaining * k) / (data.shelvesCount + 1));
      }
    }
    return shelves;
  }

  function renderBody2D(data) {
    if (!bodyFrontSvg || !bodySideSvg) {
      return;
    }

    if (!data.safe) {
      bodyFrontSvg.innerHTML = '<p class="map-empty">Проверьте размеры проёма — визуализация недоступна.</p>';
      bodySideSvg.innerHTML = "";
      bodyFrontMeta.textContent = "";
      bodySideMeta.textContent = "";
      return;
    }

    const t = data.thickness;
    const W = data.openingWidth;
    const H = data.openingHeight;
    const Wout = W + 2 * t;
    const Hout = H + 2 * t;
    const fs = 13;

    const layout = frontLayout(data);
    const shelves = shelfLayout(data, layout.total);

    // ----- Вид спереди -----
    const areaW = 560;
    const areaH = 340;
    const s = Math.min(areaW / Wout, areaH / Hout);
    const ox = 64 + (areaW - Wout * s) / 2;
    const oy = 30 + (areaH - Hout * s) / 2;
    const innerX = ox + t * s;
    const innerW = W * s;
    const innerBottom = oy + Hout * s - t * s;

    let frontSvg = '<svg viewBox="0 0 720 440" role="img" aria-label="Корпус спереди: фасады, полки, габариты">' +
      '<rect class="scheme-box" x="' + ox + '" y="' + oy + '" width="' + (Wout * s) + '" height="' + (Hout * s) + '"></rect>' +
      '<rect x="' + innerX + '" y="' + (oy + t * s) + '" width="' + innerW + '" height="' + (H * s) + '" fill="#f7f9fb" stroke="none"></rect>';

    shelves.forEach((centerMm) => {
      const y = innerBottom - centerMm * s - (t * s) / 2;
      frontSvg += '<rect class="scheme-wall" x="' + innerX + '" y="' + y + '" width="' + innerW + '" height="' + (t * s) + '"></rect>';
    });

    const fgPx = data.frontGap * s;
    layout.fronts.forEach((front) => {
      const y = innerBottom - front.top * s;
      const h = (front.top - front.bottom) * s;
      const x = innerX + fgPx;
      const w = innerW - 2 * fgPx;
      frontSvg += '<rect class="scheme-front" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"></rect>';
      // Точки крепления фасада к коробке ящика — саморезы.
      frontSvg += screwMark(x + w * 0.25, y + h / 2, 3.5) + screwMark(x + w * 0.75, y + h / 2, 3.5);
    });

    // Габаритные размеры.
    frontSvg += dimH(ox, ox + Wout * s, oy + Hout * s + 28, intFormat.format(Wout) + " мм", fs);
    frontSvg += dimV(ox - 26, oy, oy + Hout * s, intFormat.format(Hout) + " мм", fs);

    // Высота фасада и зазор между фасадами — справа.
    const firstFront = layout.fronts[0];
    frontSvg += dimV(ox + Wout * s + 20, innerBottom - firstFront.top * s, innerBottom - firstFront.bottom * s,
      mmFormat.format(firstFront.top - firstFront.bottom) + " мм", fs);
    if (layout.fronts.length > 1) {
      const gapTop = innerBottom - layout.fronts[1].top * s;
      const gapBottom = innerBottom - firstFront.bottom * s;
      frontSvg += dimV(ox + Wout * s + 48, gapTop, gapBottom, mmFormat.format(data.frontGap) + " мм", fs);
    }

    frontSvg += "</svg>";
    bodyFrontSvg.innerHTML = frontSvg;
    bodyFrontMeta.textContent =
      "Габарит корпуса " + intFormat.format(Wout) + " × " + intFormat.format(Hout) +
      " мм · фасадов " + intFormat.format(data.drawersCount) + " шт. × " +
      mmFormat.format(data.drawerHeight) + " мм, зазор " + mmFormat.format(data.frontGap) +
      " мм · полок " + intFormat.format(data.shelvesCount) + " шт. · крестики — саморезы фасадов";

    // ----- Вид сбоку / разрез -----
    const D = data.bodyDepth;
    const s2 = Math.min(580 / D, 330 / Hout);
    const ox2 = 76;
    const oy2 = 40;
    const innerBottom2 = oy2 + Hout * s2 - t * s2;

    let sideSvg = '<svg viewBox="0 0 720 440" role="img" aria-label="Разрез корпуса: ящик, направляющие, задняя стенка">' +
      // Боковина, верх и низ.
      '<rect class="scheme-wall" x="' + ox2 + '" y="' + oy2 + '" width="' + (t * s2) + '" height="' + (Hout * s2) + '"></rect>' +
      '<rect class="scheme-wall" x="' + ox2 + '" y="' + oy2 + '" width="' + (D * s2) + '" height="' + (t * s2) + '"></rect>' +
      '<rect class="scheme-wall" x="' + ox2 + '" y="' + (oy2 + Hout * s2 - t * s2) + '" width="' + (D * s2) + '" height="' + (t * s2) + '"></rect>';

    // Задняя стенка ХДФ 4 мм.
    const backW = Math.max(3, 4 * s2);
    sideSvg += '<rect class="scheme-bottom" x="' + (ox2 + D * s2 - backW) + '" y="' + (oy2 + t * s2) +
      '" width="' + backW + '" height="' + ((Hout - 2 * t) * s2) + '"></rect>';

    // Полки и точки их крепления на боковине.
    shelves.forEach((centerMm) => {
      const y = innerBottom2 - centerMm * s2 - (t * s2) / 2;
      sideSvg += '<rect class="scheme-wall" x="' + (ox2 + t * s2) + '" y="' + y +
        '" width="' + Math.max(6, (D - t - 4) * s2) + '" height="' + (t * s2) + '"></rect>';
      sideSvg += screwMark(ox2 + t * s2 + 6, y + (t * s2) / 2, 3.5);
    });

    // Ящик нижнего уровня на направляющих.
    const drawerX = ox2 + t * s2;
    const drawerW = data.guideLength * s2;
    const drawerY = innerBottom2 - data.drawerHeight * s2;
    sideSvg += '<rect class="scheme-box" x="' + drawerX + '" y="' + drawerY +
      '" width="' + drawerW + '" height="' + (data.drawerHeight * s2) + '"></rect>';

    // Направляющие: зазор 12,7 мм на сторону (шариковые) показан полосой.
    const slideY = drawerY + (data.drawerHeight * s2) / 2;
    sideSvg += '<rect class="scheme-gap" x="' + drawerX + '" y="' + (slideY - 3) +
      '" width="' + drawerW + '" height="6"></rect>';
    // Точки привязки направляющих: передняя и задняя.
    sideSvg += screwMark(drawerX + 12, slideY, 3.5) + screwMark(drawerX + drawerW - 12, slideY, 3.5);

    sideSvg += '<text class="scheme-text scheme-text--muted" x="' + (drawerX + drawerW / 2) + '" y="' + (drawerY - 8) +
      '" text-anchor="middle" font-size="' + fs + '">ящик на направляющих ' + intFormat.format(data.guideLength) + " мм</text>";
    sideSvg += '<text class="scheme-text scheme-text--muted" x="' + (drawerX + drawerW / 2) + '" y="' + (slideY + 20) +
      '" text-anchor="middle" font-size="' + fs + '">зазор ' + mmFormat.format(data.clearance) + " мм на сторону</text>";
    sideSvg += '<text class="scheme-text scheme-text--muted" x="' + (ox2 + D * s2 - backW - 8) + '" y="' + (oy2 + t * s2 + 16) +
      '" text-anchor="end" font-size="' + fs + '">ХДФ 4 мм, паз 4×10 (16 мм от края)</text>';

    // Габаритные размеры разреза.
    sideSvg += dimH(ox2, ox2 + D * s2, oy2 + Hout * s2 + 28, intFormat.format(D) + " мм", fs);
    sideSvg += dimV(ox2 - 26, oy2, oy2 + Hout * s2, intFormat.format(Hout) + " мм", fs);
    sideSvg += dimV(ox2 + D * s2 + 20, drawerY, innerBottom2, mmFormat.format(data.drawerHeight) + " мм", fs);

    sideSvg += "</svg>";
    bodySideSvg.innerHTML = sideSvg;
    bodySideMeta.textContent =
      "Глубина корпуса " + intFormat.format(D) + " мм · ящик " + intFormat.format(data.guideLength) +
      " мм на направляющих (зазор " + mmFormat.format(data.clearance) + " мм на сторону) · крестики — точки привязки фурнитуры";
  }

  function buildCuttingText(result) {
    const lines = [];
    lines.push("МастерРасчёт — карта раскроя ящика");
    lines.push("Проём корпуса: " + mmFormat.format(result.openingWidth) + " × " +
      mmFormat.format(result.openingHeight) + " мм, глубина " + mmFormat.format(result.bodyDepth) + " мм");
    lines.push("Направляющие: " + result.guide.name + ", зазор " +
      mmFormat.format(result.clearance) + " мм на сторону");
    lines.push("Длина направляющих: " + mmFormat.format(result.guideLength) + " мм");
    lines.push("Ящиков: " + intFormat.format(result.drawersCount) + " шт.");
    lines.push("Толщина стенок: " + mmFormat.format(result.thickness) + " мм");
    lines.push("Дно: " + (result.bottomInGroove ? "в паз, ДВП/ХДФ 4 мм" : "накладное, ДВП/ХДФ 4 мм"));
    lines.push("Зазор по высоте: " + mmFormat.format(result.heightGap) + " мм суммарно");
    lines.push("Фасады: " + intFormat.format(result.drawersCount) + " шт., зазор " +
      mmFormat.format(result.frontGap) + " мм; полок: " + intFormat.format(result.shelvesCount) + " шт.");
    lines.push("");
    lines.push("Габариты ящика: " + mmFormat.format(result.drawerWidth) + " × " +
      mmFormat.format(result.drawerHeight) + " × " + mmFormat.format(result.guideLength) + " мм");

    if (!result.safe) {
      lines.push("");
      lines.push("ВНИМАНИЕ: " + result.warnings.join(" "));
      lines.push("Деталировка не рассчитана — проверьте исходные размеры.");
      return lines.join("\n");
    }

    lines.push("");
    lines.push("Детали на 1 ящик:");
    lines.push("1. Боковина — " + mmFormat.format(result.guideLength) + " × " +
      mmFormat.format(result.drawerHeight) + " мм — 2 шт. — кромка по переднему торцу");
    lines.push("2. Передняя стенка — " + mmFormat.format(result.innerWidth) + " × " +
      mmFormat.format(result.drawerHeight) + " мм — 1 шт. — кромка по верхнему торцу");
    lines.push("3. Задняя стенка — " + mmFormat.format(result.innerWidth) + " × " +
      mmFormat.format(result.drawerHeight) + " мм — 1 шт. — кромка по верхнему торцу");
    lines.push("4. Дно (ДВП/ХДФ 4 мм) — " + mmFormat.format(result.bottomWidth) + " × " +
      mmFormat.format(result.bottomLength) + " мм — 1 шт. — без кромки");

    lines.push("");
    lines.push("На партию (" + intFormat.format(result.drawersCount) + " шт.):");
    lines.push("Боковины — " + intFormat.format(2 * result.drawersCount) + " шт.");
    lines.push("Передние стенки — " + intFormat.format(result.drawersCount) + " шт.");
    lines.push("Задние стенки — " + intFormat.format(result.drawersCount) + " шт.");
    lines.push("Дно — " + intFormat.format(result.drawersCount) + " шт.");
    lines.push("Всего деталей — " + intFormat.format(5 * result.drawersCount) + " шт.");
    lines.push("Кромка на партию — " + meterFormat.format(result.edgePerBatch / 1000) + " м");

    lines.push("");
    lines.push("Расчёт справочный. Проверьте размеры на пробной детали перед раскроем.");

    return lines.join("\n");
  }

  function fallbackCopy(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }

    document.body.removeChild(textarea);
    return copied;
  }

  function showToast(message) {
    if (!toast) {
      return;
    }

    toast.textContent = message;
    toast.classList.add("is-visible");

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2800);
  }

  function copyCuttingMap() {
    const text = buildCuttingText(calculate());

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("Карта раскроя скопирована в буфер обмена"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Карта раскроя скопирована" : "Не удалось скопировать");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Карта раскроя скопирована" : "Не удалось скопировать");
  }

  function syncThicknessField() {
    const isCustom = thicknessSelect.value === "custom";
    customThicknessField.hidden = !isCustom;
    calculate();
  }

  function initialize() {
    if (!openingWidthInput || !partsBody) {
      return;
    }

    syncGuideFields();
    syncThicknessField();

    thicknessSelect.addEventListener("change", syncThicknessField);
    guideSelect.addEventListener("change", () => {
      syncGuideFields();
      calculate();
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target === bottomSelect) {
        calculate();
      }
    });

    document.addEventListener("focusout", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") {
        return;
      }
      clampInputToRange(input);
      calculate();
    });

    copyButton.addEventListener("click", copyCuttingMap);

    calculate();
  }

  initialize();
})();
