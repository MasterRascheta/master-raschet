// Калькулятор радиусных шкафов и гнутых фасадов.
(function () {
  "use strict";

  const EDGE_RESERVE = 10;

  const numberFormat0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const numberFormat1 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const formRadios = document.querySelectorAll('input[name="cabinet-form"]');
  const formOptions = document.querySelectorAll("[data-form-option]");
  const bulgeField = document.getElementById("bulge-field");
  const bulgeInput = document.getElementById("bulge");

  const chordInput = document.getElementById("chord-width");
  const depthLeftInput = document.getElementById("depth-left");
  const depthRightInput = document.getElementById("depth-right");
  const heightInput = document.getElementById("cabinet-height");
  const shelvesInput = document.getElementById("shelves-count");
  const layersSelect = document.getElementById("layers-count");
  const priceM2Input = document.getElementById("price-m2");
  const priceEdgeInput = document.getElementById("price-edge");

  const radiusOutput = document.getElementById("radius-value");
  const angleOutput = document.getElementById("angle-value");
  const arcOutput = document.getElementById("arc-length");
  const facadeAreaOutput = document.getElementById("facade-area");
  const facadeMaterialOutput = document.getElementById("facade-material");
  const blankSizeOutput = document.getElementById("blank-size");
  const blankAreaOutput = document.getElementById("blank-area");
  const edgeLengthOutput = document.getElementById("edge-length");
  const facadeCostOutput = document.getElementById("facade-cost");
  const edgeCostOutput = document.getElementById("edge-cost");
  const totalCostOutput = document.getElementById("total-cost");

  const svgOutput = document.getElementById("svg-output");
  const statusOutput = document.getElementById("calc-status");
  const copyButton = document.getElementById("copy-spec");
  const toast = document.getElementById("toast");

  let toastTimer = null;
  let lastResult = null;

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

  function getForm() {
    const checked = document.querySelector('input[name="cabinet-form"]:checked');
    return checked ? checked.value : "convex";
  }

  const FORM_NAMES = {
    convex: "Выпуклый (наружный радиус)",
    concave: "Вогнутый (внутренний радиус)",
    quarter: "Угловой радиусный сегмент (четверть круга)"
  };

  // Геометрия дуги в плане.
  // W — хорда (ширина по проёму), dL/dR — глубины по краям, h — прогиб в центре.
  function computeGeometry(form, W, dL, dR, bulge) {
    const dx = dR - dL;
    const chord = Math.sqrt(W * W + dx * dx);
    let radius;
    let angleRad;
    let sagitta;

    if (form === "quarter") {
      // Четверть круга: хорда = R·√2, центральный угол 90°.
      radius = chord / Math.SQRT2;
      angleRad = Math.PI / 2;
      sagitta = radius * (1 - Math.SQRT2 / 2);
    } else {
      sagitta = clamp(bulge, 1, chord / 2);
      radius = (chord * chord / 4 + sagitta * sagitta) / (2 * sagitta);
      angleRad = 2 * Math.asin(clamp(chord / (2 * radius), -1, 1));
    }

    const arcLength = radius * angleRad;
    const midY = (dL + dR) / 2;

    // Единичная нормаль к хорде, направленная в сторону увеличения глубины.
    const nx = -dx / chord;
    const ny = W / chord;

    const outward = form === "concave" ? -1 : 1;
    const arcMidX = W / 2 + nx * sagitta * outward;
    const arcMidY = midY + ny * sagitta * outward;

    const centerSign = form === "concave" ? 1 : -1;
    const centerX = W / 2 + nx * (radius - sagitta) * centerSign;
    const centerY = midY + ny * (radius - sagitta) * centerSign;

    const maxDepth = Math.max(dL, dR, arcMidY);
    const minDepth = Math.min(dL, dR, arcMidY);

    return {
      form: form,
      chord: chord,
      chordWidth: W,
      depthLeft: dL,
      depthRight: dR,
      radius: radius,
      angleDeg: (angleRad * 180) / Math.PI,
      angleRad: angleRad,
      sagitta: sagitta,
      arcLength: arcLength,
      arcMidX: arcMidX,
      arcMidY: arcMidY,
      centerX: centerX,
      centerY: centerY,
      maxDepth: maxDepth,
      minDepth: minDepth,
      bulgeClamped: form !== "quarter" && bulge > chord / 2
    };
  }

  function arcPoints(geo, steps) {
    const points = [];
    const a1 = Math.atan2(geo.depthLeft - geo.centerY, 0 - geo.centerX);
    const a2 = Math.atan2(geo.depthRight - geo.centerY, geo.chordWidth - geo.centerX);
    let delta = a2 - a1;
    while (delta > Math.PI) {
      delta -= 2 * Math.PI;
    }
    while (delta < -Math.PI) {
      delta += 2 * Math.PI;
    }

    for (let i = 0; i <= steps; i += 1) {
      const a = a1 + (delta * i) / steps;
      points.push({
        x: geo.centerX + geo.radius * Math.cos(a),
        y: geo.centerY + geo.radius * Math.sin(a)
      });
    }
    return points;
  }

  function buildSvg(geo) {
    const W = geo.chordWidth;
    const D = geo.maxDepth;
    const maxSide = Math.max(W, D);
    const padTop = maxSide * 0.12 + 30;
    const padBottom = maxSide * 0.2 + 50;
    const padSide = maxSide * 0.16 + 40;

    const minX = -padSide;
    const minY = -padTop;
    const vbW = W + padSide * 2;
    const vbH = D + padTop + padBottom;

    const fs = maxSide / 30;
    const fsSmall = fs * 0.82;
    const stroke = maxSide / 500;
    const dash = maxSide / 70;

    const points = arcPoints(geo, 64);
    const path = "M " + points.map((p) => p.x.toFixed(1) + " " + p.y.toFixed(1)).join(" L ");

    // Линия радиуса от середины дуги в сторону центра.
    const dirX = geo.centerX - geo.arcMidX;
    const dirY = geo.centerY - geo.arcMidY;
    const dirLen = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
    const radiusLen = Math.min(dirLen * 0.75, maxSide * 0.34);
    const rx2 = geo.arcMidX + (dirX / dirLen) * radiusLen;
    const ry2 = geo.arcMidY + (dirY / dirLen) * radiusLen;

    const dimBottomY = D + padBottom * 0.45;
    const dimLeftX = -padSide * 0.55;
    const dimRightX = W + padSide * 0.55;

    function tick(x1, y1, x2, y2) {
      return '<line class="radial-dim" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 +
        '" y2="' + y2 + '" stroke-width="' + stroke + '"></line>';
    }

    const dims = [
      // Ширина по хорде
      tick(0, dimBottomY, W, dimBottomY),
      tick(0, dimBottomY - fs * 0.5, 0, dimBottomY + fs * 0.5),
      tick(W, dimBottomY - fs * 0.5, W, dimBottomY + fs * 0.5),
      '<text class="radial-text" x="' + (W / 2) + '" y="' + (dimBottomY + fs * 1.5) +
        '" text-anchor="middle" font-size="' + fsSmall + '">хорда ' +
        numberFormat0.format(W) + " мм</text>",

      // Глубина слева
      tick(dimLeftX, 0, dimLeftX, geo.depthLeft),
      tick(dimLeftX - fs * 0.4, 0, dimLeftX + fs * 0.4, 0),
      tick(dimLeftX - fs * 0.4, geo.depthLeft, dimLeftX + fs * 0.4, geo.depthLeft),
      '<text class="radial-text" x="' + (dimLeftX - fs * 0.7) + '" y="' +
        (geo.depthLeft / 2) + '" text-anchor="middle" font-size="' + fsSmall +
        '" transform="rotate(-90 ' + (dimLeftX - fs * 0.7) + " " + (geo.depthLeft / 2) +
        ')">' + numberFormat0.format(geo.depthLeft) + "</text>",

      // Глубина справа
      tick(dimRightX, 0, dimRightX, geo.depthRight),
      tick(dimRightX - fs * 0.4, 0, dimRightX + fs * 0.4, 0),
      tick(dimRightX - fs * 0.4, geo.depthRight, dimRightX + fs * 0.4, geo.depthRight),
      '<text class="radial-text" x="' + (dimRightX + fs * 0.8) + '" y="' +
        (geo.depthRight / 2) + '" text-anchor="middle" font-size="' + fsSmall +
        '" transform="rotate(-90 ' + (dimRightX + fs * 0.8) + " " + (geo.depthRight / 2) +
        ')">' + numberFormat0.format(geo.depthRight) + "</text>",

      // Прогиб дуги в центре
      tick(W / 2, (geo.depthLeft + geo.depthRight) / 2, W / 2, geo.arcMidY),
      '<text class="radial-text" x="' + (W / 2 + fs * 0.6) + '" y="' +
        ((geo.depthLeft + geo.depthRight) / 2 + geo.arcMidY) / 2 +
        '" font-size="' + fsSmall + '">h ' + numberFormat0.format(geo.sagitta) + "</text>",

      // Радиус
      '<circle class="radial-point" cx="' + geo.arcMidX + '" cy="' + geo.arcMidY +
        '" r="' + stroke * 3 + '"></circle>',
      '<line class="radial-radius" x1="' + geo.arcMidX + '" y1="' + geo.arcMidY +
        '" x2="' + rx2 + '" y2="' + ry2 + '" stroke-width="' + stroke * 1.4 +
        '" stroke-dasharray="' + dash + " " + dash * 0.6 + '"></line>',
      '<text class="radial-text radial-text--accent" x="' + rx2 + '" y="' + (ry2 - fs * 0.5) +
        '" text-anchor="middle" font-size="' + fsSmall + '">R ' +
        numberFormat0.format(geo.radius) + " мм</text>"
    ].join("");

    return '<svg class="radial-svg" viewBox="' + minX + " " + minY + " " + vbW + " " + vbH +
      '" role="img" aria-label="Чертёж радиусного модуля, вид сверху">' +
      // Габаритный прямоугольник заготовки
      '<rect class="radial-blank" x="0" y="0" width="' + W + '" height="' + D +
      '" stroke-width="' + stroke + '" stroke-dasharray="' + dash + " " + dash * 0.8 + '"></rect>' +
      // Задняя стенка и боковины
      '<line class="radial-body" x1="0" y1="0" x2="' + W + '" y2="0" stroke-width="' + stroke * 2 + '"></line>' +
      '<line class="radial-body" x1="0" y1="0" x2="0" y2="' + geo.depthLeft + '" stroke-width="' + stroke * 2 + '"></line>' +
      '<line class="radial-body" x1="' + W + '" y1="0" x2="' + W + '" y2="' + geo.depthRight + '" stroke-width="' + stroke * 2 + '"></line>' +
      // Лицевая дуга
      '<path class="radial-arc" d="' + path + '" fill="none" stroke-width="' + stroke * 3.2 + '"></path>' +
      dims +
      "</svg>";
  }

  function calculate() {
    const form = getForm();
    const W = readClamped(chordInput, 100, 6000, 900);
    const dL = readClamped(depthLeftInput, 50, 2000, 400);
    const dR = readClamped(depthRightInput, 50, 2000, 400);
    const bulge = readClamped(bulgeInput, 1, 3000, 120);
    const height = readClamped(heightInput, 100, 4000, 2000);
    const shelves = Math.floor(readClamped(shelvesInput, 0, 30, 2));
    const layers = Math.floor(readClamped(layersSelect, 1, 3, 2));
    const priceM2 = readClamped(priceM2Input, 0, 1000000, 6500);
    const priceEdge = readClamped(priceEdgeInput, 0, 100000, 250);

    const geo = computeGeometry(form, W, dL, dR, bulge);

    const facadeArea = (geo.arcLength / 1000) * (height / 1000);
    const materialArea = facadeArea * layers;

    const blankCount = 2 + shelves;
    const blankWidth = W;
    const blankDepth = geo.maxDepth;
    const blankAreaOne = (blankWidth * blankDepth) / 1000000;
    const blankAreaTotal = blankAreaOne * blankCount;

    const edgeMeters = (geo.arcLength * blankCount * (1 + EDGE_RESERVE / 100)) / 1000;

    const facadeCost = materialArea * priceM2;
    const edgeCost = edgeMeters * priceEdge;
    const totalCost = facadeCost + edgeCost;

    radiusOutput.textContent = numberFormat0.format(geo.radius) + " мм";
    angleOutput.textContent = numberFormat1.format(geo.angleDeg) + "°";
    arcOutput.textContent = numberFormat0.format(geo.arcLength) + " мм";
    facadeAreaOutput.textContent = numberFormat2.format(facadeArea) + " м²";
    facadeMaterialOutput.textContent = numberFormat2.format(materialArea) + " м² · " +
      layers + " сл.";
    blankSizeOutput.textContent = numberFormat0.format(blankWidth) + " × " +
      numberFormat0.format(blankDepth) + " мм";
    blankAreaOutput.textContent = numberFormat2.format(blankAreaTotal) + " м² · " +
      blankCount + " шт.";
    edgeLengthOutput.textContent = numberFormat2.format(edgeMeters) + " м";
    facadeCostOutput.textContent = moneyFormat.format(Math.round(facadeCost)) + " ₽";
    edgeCostOutput.textContent = moneyFormat.format(Math.round(edgeCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    const warnings = [];
    if (geo.bulgeClamped) {
      warnings.push("Прогиб ограничен половиной хорды — дуга не может быть больше полукруга.");
    }
    if (geo.radius > 20000) {
      warnings.push("Радиус очень большой: дуга почти прямая, проверьте прогиб.");
    }

    if (warnings.length > 0) {
      statusOutput.className = "status status--warn";
      statusOutput.textContent = warnings.join(" ");
    } else {
      statusOutput.className = "status";
      statusOutput.textContent = "Модуль рассчитан: " + FORM_NAMES[form].toLowerCase() +
        ", " + numberFormat0.format(blankCount) + " радиусных заготовок.";
    }

    svgOutput.innerHTML = buildSvg(geo);

    lastResult = {
      form: form,
      W: W,
      dL: dL,
      dR: dR,
      height: height,
      shelves: shelves,
      layers: layers,
      priceM2: priceM2,
      priceEdge: priceEdge,
      geo: geo,
      facadeArea: facadeArea,
      materialArea: materialArea,
      blankCount: blankCount,
      blankWidth: blankWidth,
      blankDepth: blankDepth,
      blankAreaTotal: blankAreaTotal,
      edgeMeters: edgeMeters,
      facadeCost: facadeCost,
      edgeCost: edgeCost,
      totalCost: totalCost
    };

    return lastResult;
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

  function buildSpecText(result) {
    const g = result.geo;
    const lines = [];
    lines.push("МастерРасчёт — спецификация радиусного модуля");
    lines.push("Форма: " + FORM_NAMES[result.form]);
    lines.push("Ширина по проёму (хорда): " + numberFormat0.format(result.W) + " мм");
    lines.push("Глубина слева / справа: " + numberFormat0.format(result.dL) + " / " +
      numberFormat0.format(result.dR) + " мм");
    lines.push("Прогиб дуги в центре: " + numberFormat0.format(g.sagitta) + " мм");
    lines.push("Высота шкафа: " + numberFormat0.format(result.height) + " мм");
    lines.push("Радиусных полок: " + result.shelves + " шт.");
    lines.push("");
    lines.push("Геометрия:");
    lines.push("Радиус кривизны R: " + numberFormat0.format(g.radius) + " мм");
    lines.push("Центральный угол: " + numberFormat1.format(g.angleDeg) + "°");
    lines.push("Длина дуги фасада (развёртка): " + numberFormat0.format(g.arcLength) + " мм");
    lines.push("Площадь гнутого фасада: " + numberFormat2.format(result.facadeArea) + " м²");
    lines.push("Материал фасада с учётом слоёв: " +
      numberFormat2.format(result.materialArea) + " м² (" + result.layers + " сл.)");
    lines.push("");
    lines.push("Заготовки ЛДСП (дно, крышка, полки):");
    lines.push("Габарит: " + numberFormat0.format(result.blankWidth) + " × " +
      numberFormat0.format(result.blankDepth) + " мм, " + result.blankCount + " шт.");
    lines.push("Общая площадь заготовок: " + numberFormat2.format(result.blankAreaTotal) + " м²");
    lines.push("Кромка по криволинейным торцам (с запасом " + EDGE_RESERVE + " %): " +
      numberFormat2.format(result.edgeMeters) + " м");
    lines.push("");
    lines.push("Стоимость:");
    lines.push("Фасад: " + moneyFormat.format(Math.round(result.facadeCost)) + " ₽");
    lines.push("Кромка: " + moneyFormat.format(Math.round(result.edgeCost)) + " ₽");
    lines.push("Итого: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте радиус и развёртку на пробной детали.");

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

  function copySpec() {
    const result = calculate();
    const text = buildSpecText(result);

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("Спецификация скопирована"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Спецификация скопирована" : "Не удалось скопировать");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Спецификация скопирована" : "Не удалось скопировать");
  }

  function syncForm(shouldRecalculate) {
    const form = getForm();

    formOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    // Для четверти круга прогиб задаётся углом 90°, поле скрываем.
    bulgeField.hidden = form === "quarter";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function initialize() {
    if (!svgOutput) {
      return;
    }

    formRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncForm());
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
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

    copyButton.addEventListener("click", copySpec);

    syncForm(false);
    calculate();
  }

  initialize();
})();
