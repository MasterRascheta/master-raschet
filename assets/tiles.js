// Калькулятор плитки, клея и затирки.
(function () {
  "use strict";

  const LAYING = {
    straight: { name: "Прямая", reserve: 5 },
    diagonal: { name: "Диагональ", reserve: 15 }
  };

  const ADHESIVE_KG_PER_MM = 1.5; // кг/м² на 1 мм слоя
  const GROUT_DENSITY = 1.6; // г/см³
  const BAG_WEIGHT = 25; // кг

  const numberFormat0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modeRadios = document.querySelectorAll('input[name="area-mode"]');
  const modeOptions = document.querySelectorAll("[data-mode-option]");
  const areaBlock = document.getElementById("area-block");
  const dimsBlock = document.getElementById("dims-block");

  const areaInput = document.getElementById("surface-area");
  const surfaceTypeSelect = document.getElementById("surface-type");
  const lengthInput = document.getElementById("room-length");
  const widthInput = document.getElementById("room-width");
  const heightInput = document.getElementById("room-height");
  const deductInput = document.getElementById("deduct-area");

  const tileLengthInput = document.getElementById("tile-length");
  const tileWidthInput = document.getElementById("tile-width");
  const jointInput = document.getElementById("joint-width");
  const layerInput = document.getElementById("adhesive-layer");
  const tileThicknessInput = document.getElementById("tile-thickness");
  const layingSelect = document.getElementById("laying-method");
  const tileLayoutSelect = document.getElementById("tile-layout");
  const reserveInput = document.getElementById("reserve-percent");

  const packAreaInput = document.getElementById("pack-area");
  const packPriceInput = document.getElementById("pack-price");
  const adhesivePriceInput = document.getElementById("adhesive-price");
  const groutPriceInput = document.getElementById("grout-price");

  const tilesOutput = document.getElementById("tiles-count");
  const packsOutput = document.getElementById("packs-count");
  const packsNote = document.getElementById("packs-note");
  const adhesiveOutput = document.getElementById("adhesive-bags");
  const adhesiveNote = document.getElementById("adhesive-note");
  const groutOutput = document.getElementById("grout-weight");
  const tilesCostOutput = document.getElementById("tiles-cost");
  const adhesiveCostOutput = document.getElementById("adhesive-cost");
  const groutCostOutput = document.getElementById("grout-cost");
  const totalCostOutput = document.getElementById("total-cost");

  const copyButton = document.getElementById("copy-estimate");
  const toast = document.getElementById("toast");
  const tilePlanSvg = document.getElementById("tile-plan");

  let toastTimer = null;
  let planDebounceTimer = null;

  function toNumber(value, fallback) {
    const cleaned = String(value).replace(/\s/g, "").replace(",", ".");
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function safeCeil(value) {
    return Math.ceil(Number(value.toPrecision(12)));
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

  function getMode() {
    const checked = document.querySelector('input[name="area-mode"]:checked');
    return checked && checked.value === "dims" ? "dims" : "area";
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();

    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    areaBlock.hidden = mode !== "area";
    dimsBlock.hidden = mode !== "dims";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function syncSurfaceType() {
    const isWalls = surfaceTypeSelect.value === "walls";
    const heightField = document.getElementById("height-field");
    if (heightField) {
      heightField.hidden = !isWalls;
    }
  }

  function syncReserve() {
    const method = LAYING[layingSelect.value];
    if (method) {
      reserveInput.value = String(method.reserve);
    }
  }

  function getSurfaceArea() {
    if (getMode() === "area") {
      return readClamped(areaInput, 0, 100000, 0);
    }

    const length = readClamped(lengthInput, 0, 500, 0);
    const width = readClamped(widthInput, 0, 500, 0);
    const height = readClamped(heightInput, 0, 20, 2.7);
    const deduct = readClamped(deductInput, 0, 100000, 0);
    const isWalls = surfaceTypeSelect.value === "walls";

    const gross = isWalls ? 2 * (length + width) * height : length * width;
    return Math.max(gross - deduct, 0);
  }

  function drawTilePlan() {
    if (!tilePlanSvg) {
      return;
    }

    const viewBoxWidth = 600;
    const viewBoxHeight = 400;
    const padding = 40;

    tilePlanSvg.setAttribute("viewBox", "0 0 " + viewBoxWidth + " " + viewBoxHeight);
    tilePlanSvg.innerHTML = "";

    const roomLengthM = readClamped(lengthInput, 0, 500, 0);
    const roomWidthM = readClamped(widthInput, 0, 500, 0);
    const tileLengthCm = readClamped(tileLengthInput, 1, 200, 30);
    const tileWidthCm = readClamped(tileWidthInput, 1, 200, 30);
    const jointMm = readClamped(jointInput, 0, 20, 2);

    if (roomLengthM <= 0 || roomWidthM <= 0) {
      return;
    }

    const layout = tileLayoutSelect ? tileLayoutSelect.value : "straight";
    const isDiagonal = layout === "diagonal";

    const roomRatio = roomLengthM / roomWidthM;
    const availableWidth = viewBoxWidth - padding * 2;
    const availableHeight = viewBoxHeight - padding * 2;

    let roomW = availableWidth;
    let roomH = roomW / roomRatio;

    if (roomH > availableHeight) {
      roomH = availableHeight;
      roomW = roomH * roomRatio;
    }

    const roomX = (viewBoxWidth - roomW) / 2;
    const roomY = (viewBoxHeight - roomH) / 2;

    const tileWm = tileLengthCm / 100;
    const tileHm = tileWidthCm / 100;

    const scale = roomW / roomLengthM;
    const tileWpx = tileWm * scale;
    const tileHpx = tileHm * scale;
    const jointPx = (jointMm / 10) * scale;

    const ns = "http://www.w3.org/2000/svg";
    const roomRect = document.createElementNS(ns, "rect");
    roomRect.setAttribute("x", roomX);
    roomRect.setAttribute("y", roomY);
    roomRect.setAttribute("width", roomW);
    roomRect.setAttribute("height", roomH);
    roomRect.setAttribute("fill", "var(--surface-soft)");
    roomRect.setAttribute("stroke", "var(--line-strong)");
    roomRect.setAttribute("stroke-width", "2");
    tilePlanSvg.appendChild(roomRect);

    const clipId = "tile-plan-clip";
    const defs = document.createElementNS(ns, "defs");
    const clipPath = document.createElementNS(ns, "clipPath");
    clipPath.setAttribute("id", clipId);
    const clipRect = document.createElementNS(ns, "rect");
    clipRect.setAttribute("x", roomX);
    clipRect.setAttribute("y", roomY);
    clipRect.setAttribute("width", roomW);
    clipRect.setAttribute("height", roomH);
    clipPath.appendChild(clipRect);
    defs.appendChild(clipPath);
    tilePlanSvg.appendChild(defs);

    const tilesGroup = document.createElementNS(ns, "g");
    tilesGroup.setAttribute("clip-path", "url(#" + clipId + ")");

    if (isDiagonal) {
      drawDiagonalTiles(
        tilesGroup,
        ns,
        roomX,
        roomY,
        roomW,
        roomH,
        tileWpx,
        tileHpx,
        jointPx
      );
    } else {
      drawStraightTiles(
        tilesGroup,
        ns,
        roomX,
        roomY,
        roomW,
        roomH,
        tileWpx,
        tileHpx,
        jointPx,
        layout
      );
    }

    tilePlanSvg.appendChild(tilesGroup);
  }

  function drawStraightTiles(
    group,
    ns,
    roomX,
    roomY,
    roomW,
    roomH,
    tileWpx,
    tileHpx,
    jointPx,
    layout
  ) {
    const stepX = tileWpx + jointPx;
    const stepY = tileHpx + jointPx;

    if (stepX <= 0 || stepY <= 0) {
      return;
    }

    const cols = Math.ceil(roomW / stepX) + 2;
    const rows = Math.ceil(roomH / stepY) + 2;

    for (let row = 0; row < rows; row += 1) {
      let offsetX = 0;
      if (layout === "half-offset") {
        offsetX = (row % 2) * (stepX / 2);
      } else if (layout === "third-offset") {
        offsetX = (row % 3) * (stepX / 3);
      }

      for (let col = 0; col < cols; col += 1) {
        const x = roomX + col * stepX + offsetX;
        const y = roomY + row * stepY;

        if (x + tileWpx < roomX || x > roomX + roomW) {
          continue;
        }

        const isCut =
          x + tileWpx > roomX + roomW ||
          y + tileHpx > roomY + roomH;

        const rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", x);
        rect.setAttribute("y", y);
        rect.setAttribute("width", tileWpx);
        rect.setAttribute("height", tileHpx);
        rect.setAttribute("fill", isCut ? "var(--danger-soft)" : "var(--accent-soft)");
        rect.setAttribute("stroke", "var(--line-strong)");
        rect.setAttribute("stroke-width", "0.5");
        if (isCut) {
          rect.setAttribute("stroke-dasharray", "4 3");
        }
        group.appendChild(rect);
      }
    }
  }

  function drawDiagonalTiles(
    group,
    ns,
    roomX,
    roomY,
    roomW,
    roomH,
    tileWpx,
    tileHpx,
    jointPx
  ) {
    const centerX = roomX + roomW / 2;
    const centerY = roomY + roomH / 2;
    const diag = Math.sqrt(roomW * roomW + roomH * roomH);
    const step = Math.max(tileWpx + jointPx, 1);

    const g = document.createElementNS(ns, "g");
    g.setAttribute("transform", "rotate(45 " + centerX + " " + centerY + ")");

    const span = diag * 1.2;
    const cols = Math.ceil(span / step) + 2;
    const rows = Math.ceil(span / step) + 2;

    for (let row = -rows; row <= rows; row += 1) {
      for (let col = -cols; col <= cols; col += 1) {
        const x = centerX + col * step - tileWpx / 2;
        const y = centerY + row * step - tileHpx / 2;

        const rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", x);
        rect.setAttribute("y", y);
        rect.setAttribute("width", tileWpx);
        rect.setAttribute("height", tileHpx);
        rect.setAttribute("fill", "var(--accent-soft)");
        rect.setAttribute("stroke", "var(--line-strong)");
        rect.setAttribute("stroke-width", "0.5");
        g.appendChild(rect);
      }
    }

    group.appendChild(g);
  }

  function schedulePlanUpdate() {
    window.clearTimeout(planDebounceTimer);
    planDebounceTimer = window.setTimeout(drawTilePlan, 200);
  }

  function calculate() {
    const area = getSurfaceArea();
    const reserve = readClamped(reserveInput, 0, 100, 0);
    const areaReserve = area * (1 + reserve / 100);

    const tileLengthCm = readClamped(tileLengthInput, 1, 200, 30);
    const tileWidthCm = readClamped(tileWidthInput, 1, 200, 30);
    const joint = readClamped(jointInput, 0, 20, 2);
    const layer = readClamped(layerInput, 1, 30, 6);
    const tileThickness = readClamped(tileThicknessInput, 1, 30, 8);

    const tileAreaM2 = (tileLengthCm * tileWidthCm) / 10000;
    const tiles = tileAreaM2 > 0 ? safeCeil(areaReserve / tileAreaM2) : 0;

    const packArea = readClamped(packAreaInput, 0.1, 50, 1.44);
    const packs = packArea > 0 ? safeCeil(areaReserve / packArea) : 0;
    const packPrice = readClamped(packPriceInput, 0, 1000000, 0);
    const tilesCost = packs * packPrice;

    const adhesiveKg = area * layer * ADHESIVE_KG_PER_MM;
    const adhesiveBags = safeCeil(adhesiveKg / BAG_WEIGHT);
    const adhesivePrice = readClamped(adhesivePriceInput, 0, 1000000, 0);
    const adhesiveCost = adhesiveBags * adhesivePrice;

    // Расход затирки: ((A+B)/(A·B))·C·D·1,6, где A,B в см, C — шов мм, D — толщина мм.
    const groutPerM2 = tileLengthCm > 0 && tileWidthCm > 0
      ? ((tileLengthCm + tileWidthCm) / (tileLengthCm * tileWidthCm)) *
        joint * tileThickness * GROUT_DENSITY
      : 0;
    const groutKg = groutPerM2 * area;
    const groutPrice = readClamped(groutPriceInput, 0, 1000000, 0);
    const groutCost = groutKg * groutPrice;

    const totalCost = tilesCost + adhesiveCost + groutCost;

    tilesOutput.textContent = numberFormat0.format(tiles) + " шт.";
    packsOutput.textContent = numberFormat0.format(packs) + " шт.";
    packsNote.textContent = "упаковка " + numberFormat2.format(packArea) + " м² · площадь с запасом " +
      numberFormat2.format(areaReserve) + " м²";
    adhesiveOutput.textContent = numberFormat0.format(adhesiveBags) + " шт.";
    adhesiveNote.textContent = numberFormat2.format(adhesiveKg) + " кг · мешки по 25 кг";
    groutOutput.textContent = numberFormat2.format(groutKg) + " кг";
    tilesCostOutput.textContent = moneyFormat.format(Math.round(tilesCost)) + " ₽";
    adhesiveCostOutput.textContent = moneyFormat.format(Math.round(adhesiveCost)) + " ₽";
    groutCostOutput.textContent = moneyFormat.format(Math.round(groutCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    return {
      area,
      reserve,
      areaReserve,
      tileLengthCm,
      tileWidthCm,
      tileAreaM2,
      tiles,
      packArea,
      packs,
      packPrice,
      tilesCost,
      joint,
      layer,
      tileThickness,
      adhesiveKg,
      adhesiveBags,
      adhesiveCost,
      groutPerM2,
      groutKg,
      groutCost,
      totalCost,
      layingName: (LAYING[layingSelect.value] || LAYING.straight).name
    };
  }

  function showToast(message) {
    if (!toast) {
      return;
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }

  function buildEstimateText(result) {
    const lines = [];
    lines.push("МастерРасчёт — смета: плитка, клей и затирка");
    lines.push("Способ укладки: " + result.layingName + ", запас " +
      numberFormat0.format(result.reserve) + " %");
    lines.push("Плитка: " + numberFormat0.format(result.tileLengthCm) + " × " +
      numberFormat0.format(result.tileWidthCm) + " см, шов " +
      numberFormat0.format(result.joint) + " мм");
    lines.push("Слой клея: " + numberFormat0.format(result.layer) + " мм");
    lines.push("");
    lines.push("Итоги:");
    lines.push("Площадь укладки: " + numberFormat2.format(result.area) + " м²");
    lines.push("Площадь с запасом: " + numberFormat2.format(result.areaReserve) + " м²");
    lines.push("Плиток: " + numberFormat0.format(result.tiles) + " шт.");
    lines.push("Упаковок плитки: " + numberFormat0.format(result.packs) + " шт.");
    lines.push("Клей: " + numberFormat2.format(result.adhesiveKg) + " кг, мешков " +
      numberFormat0.format(result.adhesiveBags) + " шт.");
    lines.push("Затирка: " + numberFormat2.format(result.groutKg) + " кг");
    lines.push("Плитка: " + moneyFormat.format(Math.round(result.tilesCost)) + " ₽");
    lines.push("Клей: " + moneyFormat.format(Math.round(result.adhesiveCost)) + " ₽");
    lines.push("Затирка: " + moneyFormat.format(Math.round(result.groutCost)) + " ₽");
    lines.push("Итого: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте расход клея по инструкции производителя.");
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

  function copyEstimate() {
    const result = calculate();
    const text = buildEstimateText(result);

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("Смета скопирована"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Смета скопирована" : "Не удалось скопировать");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Смета скопирована" : "Не удалось скопировать");
  }

  function initialize() {
    if (!tilesOutput) {
      return;
    }

    modeRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncMode());
    });

    surfaceTypeSelect.addEventListener("change", () => {
      syncSurfaceType();
      calculate();
    });

    layingSelect.addEventListener("change", () => {
      syncReserve();
      calculate();
    });

    if (tileLayoutSelect) {
      tileLayoutSelect.addEventListener("change", schedulePlanUpdate);
    }

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
        schedulePlanUpdate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== surfaceTypeSelect && event.target !== layingSelect) {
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

    copyButton.addEventListener("click", copyEstimate);

    syncSurfaceType();
    syncReserve();
    syncMode(false);
    calculate();
    drawTilePlan();
  }

  initialize();
})();
