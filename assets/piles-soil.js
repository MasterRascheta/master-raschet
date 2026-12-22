// Калькулятор свайного фундамента по грунту и лаг пола.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:piles-soil:v1";
  const STICK = 6; // м, стандартная длина хлыста.
  const SELF_WEIGHT = 100; // кг/м² на этаж, собственная масса каркаса.
  const CANTILEVER = 0.3; // м, консольный вынос лаги за последнюю сваю.
  const EXTENSION_OFFSET = 0.5; // м, отступ первого ряда свай от фундамента дома.
  const CONCRETE_RESERVE = 1.05; // запас 5 % на пескобетон.

  // Несущая способность грунта (относительный множитель к базовой свае).
  const soils = {
    clay: { mult: 1.0, cap: 1.0 },
    loam: { mult: 1.21, cap: 1.2 },
    sand: { mult: 1.29, cap: 1.5 },
    peat: { mult: 1.0, cap: 0.6 }
  };

  // Базовая несущая способность сваи (т) и диаметр ствола (м) для винтовых.
  const piles = {
    screw89: { base: 1.5, d: 0.089, screw: true },
    screw108: { base: 2.0, d: 0.108, screw: true },
    screw133: { base: 3.0, d: 0.133, screw: true },
    zb150: { base: 2.0, d: 0, screw: false },
    zb200: { base: 3.5, d: 0, screw: false },
    tise: { base: 4.0, d: 0, screw: false }
  };

  // Сечения лаг: толщина, ширина (мм) и норма пролёта при 150 кг/м² (м).
  const joistSections = {
    "45x150": { th: 45, w: 150, span: 2.4 },
    "45x195": { th: 45, w: 195, span: 2.8 },
    "45x245": { th: 45, w: 245, span: 3.2 },
    "50x200": { th: 50, w: 200, span: 3.0 },
    "50x250": { th: 50, w: 250, span: 3.6 }
  };

  // Сечения обвязки: площадь поперечного сечения (м²).
  const sillSections = {
    pack45: { area: 3 * 0.045 * 0.195 },
    pack50: { area: 3 * 0.05 * 0.2 },
    beam150: { area: 0.15 * 0.15 },
    beam200: { area: 0.15 * 0.2 }
  };

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3
  });
  const oneFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const inputs = {
    region: document.getElementById("region-select"),
    frostDepth: document.getElementById("frost-depth"),
    snowLoad: document.getElementById("snow-load"),
    soil: document.getElementById("soil-type"),
    weakLayer: document.getElementById("weak-layer-th"),
    plinth: document.getElementById("plinth-height"),
    embed: document.getElementById("embed-reserve"),
    length: document.getElementById("house-length"),
    width: document.getElementById("house-width"),
    floors: document.getElementById("house-floors"),
    liveLoad: document.getElementById("live-load"),
    pileType: document.getElementById("pile-type"),
    pileStep: document.getElementById("pile-step"),
    sill: document.getElementById("sill-section"),
    joist: document.getElementById("joist-section"),
    direction: document.getElementById("joist-direction"),
    gap: document.getElementById("insulation-gap"),
    bridgeStep: document.getElementById("bridge-step")
  };

  const weakLayerField = document.getElementById("weak-layer-field");
  const joistSupportField = document.getElementById("joist-support-field");
  const shapeSelect = document.getElementById("base-shape");
  const wingLengthField = document.getElementById("wing-length-field");
  const wingLengthInput = document.getElementById("wing-length");
  const freeContourField = document.getElementById("free-contour-field");
  const segmentAngle = document.getElementById("segment-angle");
  const segmentLength = document.getElementById("segment-length");
  const addSegmentButton = document.getElementById("add-segment");
  const segmentList = document.getElementById("segment-list");
  const attachWallField = document.getElementById("attach-wall-field");
  const attachWallInput = document.getElementById("attach-wall");

  // Свободный контур: массив участков { angle: 90|45, length: м }.
  let contourSegments = [];
  const modeOptions = Array.from(document.querySelectorAll("[data-mode-option]"));
  const supportOptions = Array.from(document.querySelectorAll("[data-support-option]"));

  const totalLoadOutput = document.getElementById("total-load");
  const pileCapacityOutput = document.getElementById("pile-capacity");
  const pileGridOutput = document.getElementById("pile-grid");
  const pileCountOutput = document.getElementById("pile-count");
  const pileLengthOutput = document.getElementById("pile-length");
  const concreteOutput = document.getElementById("concrete-volume");
  const lumberSticksOutput = document.getElementById("lumber-sticks");
  const lumberVolumeOutput = document.getElementById("lumber-volume");
  const recommendationOutput = document.getElementById("piles-recommendation");

  const gridWarningBox = document.getElementById("grid-warning-box");
  const gridWarningText = document.getElementById("grid-warning-text");
  const pilesSvg = document.getElementById("piles-svg");
  const pilesSchemeCaption = document.getElementById("piles-scheme-caption");
  const tableBody = document.getElementById("piles-body");
  const tableTotal = document.getElementById("piles-foot-total");

  const copyButton = document.getElementById("copy-estimate");
  const toast = document.getElementById("toast");

  let toastTimer = null;
  let lastResult = null;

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

  function ceil(value) {
    return safeCeil(value);
  }

  function getMode() {
    const checked = document.querySelector('input[name="pile-mode"]:checked');
    return checked && checked.value === "extension" ? "extension" : "house";
  }

  function getJoistSupport() {
    const checked = document.querySelector('input[name="joist-support"]:checked');
    return checked && checked.value === "cantilever" ? "cantilever" : "sill";
  }

  function getShape() {
    return shapeSelect && shapeSelect.value ? shapeSelect.value : "rect";
  }

  // Точки контура основания в метрах (x — вдоль длины, y — вдоль ширины).
  function shapePoints(shape, length, width, wing) {
    if (shape === "l") {
      return [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width + wing },
        { x: length - wing, y: width + wing },
        { x: length - wing, y: width },
        { x: 0, y: width }
      ];
    }
    if (shape === "u") {
      return [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width + wing },
        { x: length - wing, y: width + wing },
        { x: length - wing, y: width },
        { x: wing, y: width },
        { x: wing, y: width + wing },
        { x: 0, y: width + wing }
      ];
    }
    if (shape === "free" && contourSegments.length === 0) {
      // Пустой контур — расчёт по габаритному прямоугольнику.
      return [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width },
        { x: 0, y: width }
      ];
    }
    if (shape === "free") {
      return contourPolygon();
    }
    return [
      { x: 0, y: 0 },
      { x: length, y: 0 },
      { x: length, y: width },
      { x: 0, y: width }
    ];
  }

  // Полигон свободного контура: участки идут под 90°/45°, контур замыкается автоматически.
  function contourPolygon() {
    const points = [{ x: 0, y: 0 }];
    let angle = 0;
    contourSegments.forEach((segment) => {
      const rad = (angle * Math.PI) / 180;
      const last = points[points.length - 1];
      points.push({
        x: last.x + segment.length * Math.cos(rad),
        y: last.y + segment.length * Math.sin(rad)
      });
      angle += segment.angle;
    });
    // Замыкание: последний участок возвращается к началу автоматически.
    return points;
  }

  function polygonArea(points) {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      sum += a.x * b.y - b.x * a.y;
    }
    return Math.abs(sum) / 2;
  }

  function polygonPerimeter(points) {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      sum += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return sum;
  }

  function pointsBBox(points) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    points.forEach((p) => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  function pointInPolygon(x, y, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const xi = points[i].x;
      const yi = points[i].y;
      const xj = points[j].x;
      const yj = points[j].y;
      const intersects = (yi > y) !== (yj > y) &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersects) {
        inside = !inside;
      }
    }
    return inside;
  }

  function renderSegmentList() {
    if (!segmentList) {
      return;
    }
    segmentList.innerHTML = "";
    contourSegments.forEach((segment, index) => {
      const item = document.createElement("li");
      const text = document.createElement("span");
      text.textContent = "Участок " + (index + 1) + ": " + segment.angle + "°, " +
        oneFormat.format(segment.length) + " м";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "segment-list__remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Удалить участок " + (index + 1));
      remove.addEventListener("click", () => {
        contourSegments.splice(index, 1);
        saveSegments();
        renderSegmentList();
        calculate();
      });
      item.appendChild(text);
      item.appendChild(remove);
      segmentList.appendChild(item);
    });
  }

  function saveSegments() {
    try {
      window.localStorage.setItem(
        "masterraschet:piles-soil:segments:v1",
        JSON.stringify(contourSegments)
      );
    } catch (error) {
      // Хранилище может быть недоступно — расчёт продолжает работать.
    }
  }

  function loadSegments() {
    try {
      const parsed = JSON.parse(
        window.localStorage.getItem("masterraschet:piles-soil:segments:v1") || "[]"
      );
      if (Array.isArray(parsed)) {
        contourSegments = parsed
          .filter((s) => s && (s.angle === 90 || s.angle === 45) && Number.isFinite(s.length) && s.length > 0)
          .slice(0, 100);
      }
    } catch (error) {
      contourSegments = [];
    }
  }

  function syncVisibility() {
    const mode = getMode();
    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });
    joistSupportField.hidden = mode !== "extension";

    supportOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    weakLayerField.hidden = inputs.soil.value !== "peat";

    const shape = getShape();
    if (wingLengthField) {
      wingLengthField.hidden = shape !== "l" && shape !== "u";
    }
    if (freeContourField) {
      freeContourField.hidden = shape !== "free";
    }
    if (attachWallField) {
      attachWallField.hidden = mode !== "extension";
    }
  }

  // Подстановка глубины промерзания и снега — только по событию change у select.
  function applyRegion() {
    const option = inputs.region.selectedOptions[0];
    if (!option || option.value === "custom") {
      return false;
    }

    const depth = option.dataset.depth;
    const snow = option.dataset.snow;

    if (depth) {
      inputs.frostDepth.value = depth;
    }
    if (snow) {
      inputs.snowLoad.value = snow;
    }
    return true;
  }

  function collect() {
    const mode = getMode();
    const support = getJoistSupport();
    const soil = soils[inputs.soil.value] || soils.clay;
    const pile = piles[inputs.pileType.value] || piles.screw89;
    const joist = joistSections[inputs.joist.value] || joistSections["45x195"];

    const length = readClamped(inputs.length, 2, 30, 9);
    const width = readClamped(inputs.width, 2, 30, 6);
    const floors = clamp(parseInt(inputs.floors.value, 10) || 1, 1, 3);
    const liveLoad = readClamped(inputs.liveLoad, 50, 500, 150);
    const snowLoad = readClamped(inputs.snowLoad, 80, 320, 180);
    const frostDepth = readClamped(inputs.frostDepth, 0.5, 3, 1.35);
    const plinth = readClamped(inputs.plinth, 0.2, 2, 0.5);
    const embed = readClamped(inputs.embed, 0.1, 1, 0.25);
    const weakLayer = inputs.soil.value === "peat"
      ? readClamped(inputs.weakLayer, 0.5, 5, 1.5)
      : 0;

    // Контур основания: прямоугольник, Г-, П-образная или свободный контур.
    const shape = getShape();
    const wing = shape === "l" || shape === "u"
      ? clamp(readClamped(wingLengthInput, 1, 15, 3), 1, length / 2)
      : 0;
    const points = shapePoints(shape, length, width, wing);
    const area = polygonArea(points);
    const bbox = pointsBBox(points);
    const permanent = (liveLoad + SELF_WEIGHT) * area * floors;
    const snow = snowLoad * area;
    const totalKg = permanent + snow;
    const totalTons = totalKg / 1000;

    // Глубина сваи: промерзания с множителем, запас, слабый слой и цоколь.
    const frostDesign = frostDepth * soil.mult;
    const embedDepth = frostDesign + embed + weakLayer;
    const pileRaw = embedDepth + plinth;
    const pileLength = Math.ceil(pileRaw * 2) / 2; // округление вверх до 0,5 м.

    const capacity = pile.base * soil.cap;
    const byLoad = ceil(totalTons / capacity);

    const step = readClamped(inputs.pileStep, 1, 3.5, 2.2);
    const rows = ceil(length / step) + 1;
    const perRow = ceil(width / step) + 1;
    const gridCount = rows * perRow;
    const needDensify = byLoad > gridCount;
    const count = Math.max(gridCount, byLoad);

    const concrete = pile.screw
      ? Math.PI * pile.d * pile.d / 4 * pileLength * count * CONCRETE_RESERVE
      : 0;

    // Пиломатериал.
    const isExtension = mode === "extension";
    const attachWall = isExtension && Boolean(attachWallInput && attachWallInput.checked);
    let perimeter = polygonPerimeter(points);
    if (isExtension) {
      // Стена примыкания к дому (рёбра у существующего дома) обвязкой не перекрывается.
      const eps = 1e-6;
      let attachEdge = 0;
      for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if (Math.abs(a.y - bbox.minY) < eps && Math.abs(b.y - bbox.minY) < eps) {
          attachEdge += Math.hypot(b.x - a.x, b.y - a.y);
        }
      }
      perimeter = Math.max(0, perimeter - attachEdge);
    }
    const cantilever = isExtension && support === "cantilever" ? CANTILEVER : 0;

    const sill = sillSections[inputs.sill.value] || sillSections.pack45;
    const sillVolume = perimeter * sill.area;
    const sillSticks = ceil(perimeter / STICK);

    const span = inputs.direction.value === "length" ? length : width;
    const joistAxis = inputs.direction.value === "length" ? width : length;
    const joistStepM = (readClamped(inputs.gap, 300, 700, 590) + joist.w) / 1000;
    const joistCount = ceil(joistAxis / joistStepM) + 1;
    const joistLength = span + cantilever;
    const joistArea = joist.th * joist.w / 1000000;
    const joistVolume = joistCount * joistLength * joistArea;
    const joistSticks = ceil(joistCount * joistLength / STICK);

    const facingVolume = 2 * perimeter * joistArea;
    const facingSticks = ceil(2 * perimeter / STICK);

    const bridgeRows = Math.max(0, ceil(span / readClamped(inputs.bridgeStep, 1, 4, 2.2)) - 1);
    const bridgePieces = bridgeRows * Math.max(0, joistCount - 1);
    const bridgeLength = bridgePieces * joistStepM;
    const bridgeVolume = bridgeLength * joistArea;
    const bridgeSticks = ceil(bridgeLength / STICK);

    const spanNorm = joist.span;
    const spanExceeded = span > spanNorm;

    const items = [
      {
        name: "Обвязка (ростверк)",
        note: (isExtension ? "Периметр пристроя " : "Периметр ") + oneFormat.format(perimeter) + " м",
        sticks: sillSticks,
        volume: sillVolume
      },
      {
        name: "Лаги пола",
        note: intFormat.format(joist.th) + "×" + intFormat.format(joist.w) + " мм, " +
          intFormat.format(joistCount) + " шт. × " + oneFormat.format(joistLength) + " м, шаг " +
          intFormat.format(joistStepM * 1000) + " мм" + (cantilever ? ", консоль 0,3 м" : ""),
        sticks: joistSticks,
        volume: joistVolume
      },
      {
        name: "Лобовые доски",
        note: "2 ряда × периметр " + oneFormat.format(perimeter) + " м, сечение как у лаг",
        sticks: facingSticks,
        volume: facingVolume
      },
      {
        name: "Бриджинги",
        note: bridgeRows + " рядов × " + intFormat.format(Math.max(0, joistCount - 1)) +
          " перемычек, длина " + intFormat.format(joistStepM * 1000) + " мм",
        sticks: bridgeSticks,
        volume: bridgeVolume
      }
    ];

    return {
      mode,
      support,
      isExtension,
      attachWall,
      shape,
      wing,
      points,
      bbox,
      cantilever,
      length,
      width,
      area,
      floors,
      liveLoad,
      snowLoad,
      frostDepth,
      soilKey: inputs.soil.value,
      soil,
      pileKey: inputs.pileType.value,
      pile,
      plinth,
      embed,
      weakLayer,
      frostDesign,
      embedDepth,
      pileLength,
      capacity,
      totalKg,
      totalTons,
      rows,
      perRow,
      gridCount,
      byLoad,
      needDensify,
      count,
      concrete,
      perimeter,
      items,
      sticksTotal: sillSticks + joistSticks + facingSticks + bridgeSticks,
      volumeTotal: sillVolume + joistVolume + facingVolume + bridgeVolume,
      span,
      spanNorm,
      spanExceeded,
      joistStepM,
      joistCount,
      joistLength,
      joistSection: joist,
      joistDirection: inputs.direction.value,
      bridgeStepM: readClamped(inputs.bridgeStep, 1, 4, 2.2)
    };
  }

  function buildTableRows(data) {
    const rows = [];

    data.items.forEach((item) => {
      rows.push(
        "<tr>" +
          "<td>" + item.name + "</td>" +
          '<td class="fasteners-note">' + item.note + "</td>" +
          '<td class="fasteners-num fasteners-num--strong">' +
            intFormat.format(item.sticks) + " шт. 6 м / " + decimalFormat.format(item.volume) + " м³" +
          "</td>" +
        "</tr>"
      );
    });

    return rows;
  }

  function buildPilesScheme(data) {
    const W = 640;
    const H = 440;
    const padL = 78;
    const padR = 34;
    const padT = 58;
    const padB = 58;
    const isExtension = data.isExtension;
    const houseDepth = isExtension ? 2.2 : 0;
    const bbox = data.bbox;
    const totalW = Math.max(0.1, bbox.w);
    const totalH = Math.max(0.1, bbox.h) + houseDepth;
    const availW = W - padL - padR;
    const availH = H - padT - padB;
    const scale = Math.min(availW / totalW, availH / totalH);
    const drawW = totalW * scale;
    const drawH = totalH * scale;
    const originX = padL + (availW - drawW) / 2;
    const originY = padT + (availH - drawH) / 2;
    const houseH = houseDepth * scale;
    const fieldTop = originY + houseH;
    const fieldBottom = fieldTop + bbox.h * scale;
    const fieldRight = originX + drawW;
    const xOf = (m) => originX + (m - bbox.minX) * scale;
    const yOf = (m) => fieldTop + (m - bbox.minY) * scale;

    const parts = [];
    parts.push(
      "<defs>" +
        '<pattern id="schemeHouseHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
          '<line x1="0" y1="0" x2="0" y2="8" class="scheme-house-hatch"/>' +
        "</pattern>" +
        '<clipPath id="schemeShapeClip">' +
          '<polygon points="' + data.points.map((p) =>
            xOf(p.x).toFixed(1) + "," + yOf(p.y).toFixed(1)).join(" ") + '"/>' +
        "</clipPath>" +
      "</defs>"
    );

    // Контур основания выбранной формы (заливка пятна).
    const outlinePoints = data.points.map((p) =>
      xOf(p.x).toFixed(1) + "," + yOf(p.y).toFixed(1)).join(" ");
    parts.push('<polygon points="' + outlinePoints + '" class="scheme-plot"/>');

    // Лаги: при направлении «поперёк» — вертикальные линии поперёк ширины
    // вдоль всей длины, строго по рассчитанному шагу; обрезка по контуру через clipPath.
    const joistStep = Math.max(0.1, data.joistStepM || 0.635);
    const joistGroup = [];
    if (data.joistDirection === "length") {
      const count = Math.min(200, Math.max(2, ceil(data.bbox.h / joistStep) + 1));
      for (let i = 0; i < count; i += 1) {
        const m = count > 1 ? bbox.minY + (i * bbox.h) / (count - 1) : bbox.minY + bbox.h / 2;
        const y = yOf(m);
        joistGroup.push('<line x1="' + originX.toFixed(1) + '" y1="' + y.toFixed(1) +
          '" x2="' + fieldRight.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="scheme-joist"/>');
      }
    } else {
      const count = Math.min(200, Math.max(2, ceil(data.bbox.w / joistStep) + 1));
      for (let i = 0; i < count; i += 1) {
        const m = count > 1 ? bbox.minX + (i * bbox.w) / (count - 1) : bbox.minX + bbox.w / 2;
        const x = xOf(m);
        joistGroup.push('<line x1="' + x.toFixed(1) + '" y1="' + fieldTop.toFixed(1) +
          '" x2="' + x.toFixed(1) + '" y2="' + fieldBottom.toFixed(1) + '" class="scheme-joist"/>');
      }
    }

    // Бриджинги: тонкий пунктир поперёк лаг с шагом бриджингов.
    const bridgeStepM = Math.max(0.5, data.bridgeStepM);
    if (data.joistDirection === "length") {
      const rows = Math.max(1, ceil(data.bbox.w / bridgeStepM));
      for (let i = 1; i < rows; i += 1) {
        const m = bbox.minX + (i * bbox.w) / rows;
        const x = xOf(m);
        joistGroup.push('<line x1="' + x.toFixed(1) + '" y1="' + fieldTop.toFixed(1) +
          '" x2="' + x.toFixed(1) + '" y2="' + fieldBottom.toFixed(1) +
          '" class="scheme-joist" stroke-dasharray="4 4" stroke-width="1"/>');
      }
    } else {
      const rows = Math.max(1, ceil(data.bbox.h / bridgeStepM));
      for (let i = 1; i < rows; i += 1) {
        const m = bbox.minY + (i * bbox.h) / rows;
        const y = yOf(m);
        joistGroup.push('<line x1="' + originX.toFixed(1) + '" y1="' + y.toFixed(1) +
          '" x2="' + fieldRight.toFixed(1) + '" y2="' + y.toFixed(1) +
          '" class="scheme-joist" stroke-dasharray="4 4" stroke-width="1"/>');
      }
    }
    parts.push('<g clip-path="url(#schemeShapeClip)">' + joistGroup.join("") + "</g>");

    // Обвязка (ростверк) по контуру основания.
    parts.push('<polygon points="' + outlinePoints + '" class="scheme-sill"/>');

    // В режиме пристроя — контур существующего дома и отступ первого ряда свай 0,5 м.
    if (isExtension) {
      parts.push('<rect x="' + originX.toFixed(1) + '" y="' + originY.toFixed(1) +
        '" width="' + drawW.toFixed(1) + '" height="' + houseH.toFixed(1) +
        '" class="scheme-house"/>');
      parts.push('<text x="' + (originX + drawW / 2).toFixed(1) + '" y="' +
        (originY + houseH / 2 + 4).toFixed(1) + '" text-anchor="middle" class="scheme-text">Существующий дом</text>');

      const gapM = Math.min(EXTENSION_OFFSET, bbox.h);
      const gapY = yOf(bbox.minY + gapM);
      const gapX = fieldRight - 20;
      parts.push('<line x1="' + gapX.toFixed(1) + '" y1="' + fieldTop.toFixed(1) +
        '" x2="' + gapX.toFixed(1) + '" y2="' + gapY.toFixed(1) + '" class="scheme-gap-mark"/>');
      parts.push('<line x1="' + (gapX - 5).toFixed(1) + '" y1="' + fieldTop.toFixed(1) +
        '" x2="' + (gapX + 5).toFixed(1) + '" y2="' + fieldTop.toFixed(1) + '" class="scheme-gap-mark"/>');
      parts.push('<line x1="' + (gapX - 5).toFixed(1) + '" y1="' + gapY.toFixed(1) +
        '" x2="' + (gapX + 5).toFixed(1) + '" y2="' + gapY.toFixed(1) + '" class="scheme-gap-mark"/>');
      parts.push('<text x="' + (gapX - 8).toFixed(1) + '" y="' + ((fieldTop + gapY) / 2 + 4).toFixed(1) +
        '" text-anchor="end" class="scheme-text scheme-text--muted">отступ 0,5 м</text>');

      // Отметка стены примыкания: рёбра контура у дома подсвечиваются.
      if (data.attachWall) {
        const eps = 1e-6;
        const attachSegments = [];
        for (let i = 0; i < data.points.length; i += 1) {
          const a = data.points[i];
          const b = data.points[(i + 1) % data.points.length];
          if (Math.abs(a.y - bbox.minY) < eps && Math.abs(b.y - bbox.minY) < eps) {
            attachSegments.push('<line x1="' + xOf(a.x).toFixed(1) + '" y1="' + yOf(a.y).toFixed(1) +
              '" x2="' + xOf(b.x).toFixed(1) + '" y2="' + yOf(b.y).toFixed(1) +
              '" class="scheme-sill" stroke-width="5"/>');
          }
        }
        parts.push(attachSegments.join(""));
        parts.push('<text x="' + (originX + drawW / 2).toFixed(1) + '" y="' + (fieldTop - 6).toFixed(1) +
          '" text-anchor="middle" class="scheme-text scheme-text--muted">Стена примыкания</text>');
      }
    }

    // Сетка свай: кружки с перекрестиями, только внутри контура основания.
    const rowCount = Math.max(1, data.rows);
    const perRow = Math.max(1, data.perRow);
    const pileRadius = Math.max(4.5, Math.min(8, scale * 0.15));
    const rowPos = (i) => bbox.minX + (rowCount > 1 ? (i * bbox.w) / (rowCount - 1) : bbox.w / 2);
    const colPos = (j) => {
      if (isExtension) {
        const offset = Math.min(EXTENSION_OFFSET, bbox.h / 2);
        if (perRow > 1) {
          return bbox.minY + offset + (j * (bbox.h - offset)) / (perRow - 1);
        }
        return bbox.minY + offset;
      }
      return bbox.minY + (perRow > 1 ? (j * bbox.h) / (perRow - 1) : bbox.h / 2);
    };

    for (let i = 0; i < rowCount; i += 1) {
      for (let j = 0; j < perRow; j += 1) {
        const mx = rowPos(i);
        const my = colPos(j);
        if (!pointInPolygon(mx, my, data.points)) {
          continue;
        }
        const cx = xOf(mx);
        const cy = yOf(my);
        const arm = pileRadius * 0.7;
        parts.push('<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) +
          '" r="' + pileRadius.toFixed(1) + '" class="scheme-pile"/>');
        parts.push('<line x1="' + (cx - arm).toFixed(1) + '" y1="' + cy.toFixed(1) +
          '" x2="' + (cx + arm).toFixed(1) + '" y2="' + cy.toFixed(1) + '" class="scheme-pile-cross"/>');
        parts.push('<line x1="' + cx.toFixed(1) + '" y1="' + (cy - arm).toFixed(1) +
          '" x2="' + cx.toFixed(1) + '" y2="' + (cy + arm).toFixed(1) + '" class="scheme-pile-cross"/>');
      }
    }

    // Размерные линии: длина сверху, ширина слева.
    const dimTopY = originY - 22;
    parts.push('<line x1="' + originX.toFixed(1) + '" y1="' + dimTopY.toFixed(1) +
      '" x2="' + fieldRight.toFixed(1) + '" y2="' + dimTopY.toFixed(1) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + originX.toFixed(1) + '" y1="' + (dimTopY - 5).toFixed(1) +
      '" x2="' + originX.toFixed(1) + '" y2="' + (dimTopY + 5).toFixed(1) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + fieldRight.toFixed(1) + '" y1="' + (dimTopY - 5).toFixed(1) +
      '" x2="' + fieldRight.toFixed(1) + '" y2="' + (dimTopY + 5).toFixed(1) + '" class="scheme-dim"/>');
    parts.push('<text x="' + ((originX + fieldRight) / 2).toFixed(1) + '" y="' + (dimTopY - 8).toFixed(1) +
      '" text-anchor="middle" class="scheme-text">Длина ' + oneFormat.format(bbox.w) + ' м</text>');

    const dimLeftX = originX - 30;
    const midY = (fieldTop + fieldBottom) / 2;
    parts.push('<line x1="' + dimLeftX.toFixed(1) + '" y1="' + fieldTop.toFixed(1) +
      '" x2="' + dimLeftX.toFixed(1) + '" y2="' + fieldBottom.toFixed(1) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + (dimLeftX - 5).toFixed(1) + '" y1="' + fieldTop.toFixed(1) +
      '" x2="' + (dimLeftX + 5).toFixed(1) + '" y2="' + fieldTop.toFixed(1) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + (dimLeftX - 5).toFixed(1) + '" y1="' + fieldBottom.toFixed(1) +
      '" x2="' + (dimLeftX + 5).toFixed(1) + '" y2="' + fieldBottom.toFixed(1) + '" class="scheme-dim"/>');
    parts.push('<text x="' + (dimLeftX - 8).toFixed(1) + '" y="' + midY.toFixed(1) +
      '" text-anchor="middle" transform="rotate(-90 ' + (dimLeftX - 8).toFixed(1) + " " + midY.toFixed(1) +
      ')" class="scheme-text">Ширина ' + oneFormat.format(bbox.h) + " м</text>");

    // Фактический шаг свай по осям.
    const actualPileStep = rowCount > 1 ? bbox.w / (rowCount - 1) : bbox.w;

    // Подпись внизу: параметры сетки, шаг лаг, просвет под утеплитель.
    parts.push('<text x="' + padL + '" y="' + (H - 16) + '" class="scheme-text scheme-text--muted">' +
      "Сетка свай: " + data.rows + " × " + data.perRow + " (" + intFormat.format(data.gridCount) +
      " шт.)" + (data.needDensify ? ", уплотнена до " + intFormat.format(data.count) + " свай" : "") +
      " · шаг свай " + oneFormat.format(actualPileStep) + " м" +
      " · лаги: шаг " + intFormat.format(joistStep * 1000) + " мм, " +
      intFormat.format(data.joistCount) + " шт." +
      " · просвет под утеплитель " + intFormat.format(readClamped(inputs.gap, 300, 700, 590)) + " мм" +
      (isExtension ? " · первый ряд свай в 0,5 м от дома" : "") + "</text>");

    return parts.join("");
  }

  function calculate() {
    if (!tableBody) {
      return null;
    }

    const data = collect();

    if (pilesSvg) {
      pilesSvg.innerHTML = buildPilesScheme(data);
    }
    if (pilesSchemeCaption) {
      const shapeCaption = {
        rect: "прямоугольник",
        l: "Г-образная форма",
        u: "П-образная форма",
        free: "свободный контур по участкам"
      }[data.shape] || "прямоугольник";
      pilesSchemeCaption.textContent = data.isExtension
        ? "Пристрой (" + shapeCaption + "): контур дома, отступ первого ряда свай 0,5 м, площадь " +
          oneFormat.format(data.area) + " м², периметр " + oneFormat.format(data.perimeter) +
          " м, сетка " + data.rows + " × " + data.perRow + ", обвязка и раскладка лаг."
        : "Отдельный дом (" + shapeCaption + "): контур " + oneFormat.format(data.length) + " × " +
          oneFormat.format(data.width) + " м, площадь " + oneFormat.format(data.area) +
          " м², периметр " + oneFormat.format(data.perimeter) + " м, сетка свай " +
          data.rows + " × " + data.perRow + ", обвязка и лаги пола.";
    }

    tableBody.innerHTML = buildTableRows(data).join("");
    tableTotal.textContent = decimalFormat.format(data.volumeTotal) + " м³";

    totalLoadOutput.textContent = oneFormat.format(data.totalTons) + " т";
    pileCapacityOutput.textContent = oneFormat.format(data.capacity) + " т";
    pileGridOutput.textContent = data.rows + " × " + data.perRow;
    pileCountOutput.textContent = intFormat.format(data.count) + " шт.";
    pileLengthOutput.textContent = oneFormat.format(data.pileLength) + " м";
    concreteOutput.textContent = data.pile.screw
      ? decimalFormat.format(data.concrete) + " м³"
      : "не требуется";
    lumberSticksOutput.textContent = intFormat.format(data.sticksTotal) + " шт.";
    lumberVolumeOutput.textContent = decimalFormat.format(data.volumeTotal) + " м³";

    if (data.needDensify) {
      gridWarningBox.hidden = false;
      gridWarningText.textContent =
        "Сетка по шагу " + data.rows + " × " + data.perRow + " (" + data.gridCount +
        " свай) не удерживает нагрузку " + oneFormat.format(data.totalTons) +
        " т: требуется минимум " + data.byLoad + " свай. Уменьшите шаг или усильте сваи.";
    } else {
      gridWarningBox.hidden = true;
    }

    const soilNames = {
      clay: "глина / суглинок",
      loam: "супесь / мелкий песок",
      sand: "крупный / средний песок",
      peat: "торфяник"
    };
    const pileNames = {
      screw89: "винтовая Ø89",
      screw108: "винтовая Ø108",
      screw133: "винтовая Ø133",
      zb150: "ЖБ 150×150",
      zb200: "ЖБ 200×200",
      tise: "буронабивная ТИСЭ"
    };

    const modeText = data.isExtension
      ? "Пристрой: отступ первого ряда 0,5 м, " +
        (data.support === "cantilever" ? "консольный вынос лаг 0,3 м" : "опора лаг на доску стены дома")
      : "Отдельный дом";

    const recommendation =
      modeText + ". Грунт: " + soilNames[data.soilKey] + ", множитель промерзания " +
      oneFormat.format(data.soil.mult) + ". Свая: " + pileNames[data.pileKey] +
      ", несущая способность " + oneFormat.format(data.capacity) + " т. " +
      "Сетка " + data.rows + " × " + data.perRow + ", итого " + intFormat.format(data.count) +
      " свай по " + oneFormat.format(data.pileLength) + " м. " +
      (data.pile.screw
        ? "Пескобетон М300 — " + decimalFormat.format(data.concrete) + " м³. "
        : "") +
      "Пиломатериал: " + intFormat.format(data.sticksTotal) + " хлыстов 6 м, " +
      decimalFormat.format(data.volumeTotal) + " м³. " +
      (data.spanExceeded
        ? "ВНИМАНИЕ: пролёт лаг " + oneFormat.format(data.span) + " м превышает норму " +
          oneFormat.format(data.spanNorm) + " м для сечения — увеличьте сечение или поставьте доборные сваи."
        : "Пролёт лаг " + oneFormat.format(data.span) + " м в пределах нормы " +
          oneFormat.format(data.spanNorm) + " м.");

    recommendationOutput.textContent = recommendation;

    lastResult = { data, recommendation };
    return lastResult;
  }

  function saveState() {
    try {
      const state = {};
      document.querySelectorAll("#calc-form input, #calc-form select").forEach((element) => {
        if (element.type === "radio") {
          if (element.checked) {
            state["radio:" + element.name] = element.value;
          }
          return;
        }
        if (element.type === "checkbox") {
          if (element.id) {
            state["check:" + element.id] = element.checked;
          }
          return;
        }
        if (element.id) {
          state[element.id] = element.value;
        }
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Хранилище может быть недоступно — расчёт продолжает работать.
    }
  }

  function loadState() {
    let state = null;

    try {
      state = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    } catch (error) {
      state = null;
    }

    if (!state || typeof state !== "object") {
      return;
    }

    document.querySelectorAll("#calc-form input, #calc-form select").forEach((element) => {
      if (element.type === "radio") {
        const saved = state["radio:" + element.name];
        if (saved === element.value) {
          element.checked = true;
        }
        return;
      }
      if (element.type === "checkbox") {
        if (element.id && typeof state["check:" + element.id] === "boolean") {
          element.checked = state["check:" + element.id];
        }
        return;
      }
      if (element.id && typeof state[element.id] === "string") {
        element.value = state[element.id];
      }
    });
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

  function buildEstimateText(result) {
    const data = result.data;
    const lines = [];

    lines.push("МастерРасчёт — свайный фундамент по грунту и лаги пола");
    lines.push(data.isExtension
      ? "Режим: пристрой к дому (отступ 0,5 м, " +
        (data.support === "cantilever" ? "консольный вынос лаг 0,3 м" : "опора на доску стены дома") + ")"
      : "Режим: отдельный дом");
    lines.push("Габариты: " + oneFormat.format(data.length) + " × " + oneFormat.format(data.width) +
      " м, этажность " + data.floors + ", полезная нагрузка " + intFormat.format(data.liveLoad) + " кг/м²");

    const shapeNames = {
      rect: "прямоугольник",
      l: "Г-образная",
      u: "П-образная",
      free: "свободный контур по участкам"
    };
    lines.push("Форма основания: " + shapeNames[data.shape] + ", площадь " +
      oneFormat.format(data.area) + " м², периметр " + oneFormat.format(data.perimeter) + " м");

    const regionOption = inputs.region.selectedOptions[0];
    lines.push("Город: " + (regionOption ? regionOption.textContent.trim() : "свой вариант") +
      ", промерзание " + oneFormat.format(data.frostDepth) + " м, снег " +
      intFormat.format(data.snowLoad) + " кг/м²");

    const soilNames = {
      clay: "глина / тугопластичный суглинок",
      loam: "супесь / мелкий песок",
      sand: "крупный / средний песок",
      peat: "торфяник / слабый грунт"
    };
    lines.push("Грунт: " + soilNames[data.soilKey] + ", множитель промерзания " +
      oneFormat.format(data.soil.mult) +
      (data.weakLayer ? ", слабый слой " + oneFormat.format(data.weakLayer) + " м" : ""));

    const pileNames = {
      screw89: "винтовая свая Ø89 мм",
      screw108: "винтовая свая Ø108 мм",
      screw133: "винтовая свая Ø133 мм",
      zb150: "забивная ЖБ 150×150 мм",
      zb200: "забивная ЖБ 200×200 мм",
      tise: "буронабивная ТИСЭ"
    };
    lines.push("Свая: " + pileNames[data.pileKey] + ", несущая способность " +
      oneFormat.format(data.capacity) + " т");
    lines.push("Нагрузка: " + oneFormat.format(data.totalTons) + " т (снегом " +
      oneFormat.format(data.snowLoad * data.area / 1000) + " т)");
    lines.push("Сетка свай: " + data.rows + " × " + data.perRow +
      (data.needDensify ? ", уплотнена до " + data.byLoad + " свай по нагрузке" : ""));
    lines.push("Итого свай: " + intFormat.format(data.count) + " шт.");
    lines.push("Длина ствола: " + oneFormat.format(data.pileLength) + " м (заглубление " +
      oneFormat.format(data.embedDepth) + " м + цоколь " + oneFormat.format(data.plinth) + " м)");

    if (data.pile.screw) {
      lines.push("Пескобетон М300: " + decimalFormat.format(data.concrete) + " м³ (заполнение винтовых свай, запас 5 %)");
    }

    lines.push("");
    lines.push("Пиломатериал (хлысты 6 м):");
    data.items.forEach((item) => {
      lines.push("- " + item.name + ": " + intFormat.format(item.sticks) + " шт., " +
        decimalFormat.format(item.volume) + " м³");
    });
    lines.push("Всего: " + intFormat.format(data.sticksTotal) + " шт., " +
      decimalFormat.format(data.volumeTotal) + " м³");

    if (data.spanExceeded) {
      lines.push("");
      lines.push("ВНИМАНИЕ: пролёт лаг " + oneFormat.format(data.span) + " м превышает норму " +
        oneFormat.format(data.spanNorm) + " м для выбранного сечения.");
    }

    lines.push("");
    lines.push("Расчёт ориентировочный. Перед закупкой выполните пробное завинчивание свай или закажите геологию участка.");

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
    if (!result) {
      return;
    }

    const text = buildEstimateText(result);

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("Смета скопирована"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Смета скопирована" : "Не удалось скопировать смету");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Смета скопирована" : "Не удалось скопировать смету");
  }

  function initialize() {
    if (!tableBody) {
      return;
    }

    loadState();

    // Событие input: только пересчёт, значения полей не изменяются.
    document.addEventListener("input", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number") {
        syncVisibility();
        calculate();
        saveState();
      }
    });

    // Событие change у select: подстановка пресетов региона и пересчёт.
    document.addEventListener("change", (event) => {
      const target = event.target;
      if (target === inputs.region) {
        applyRegion();
      }
      if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) {
        syncVisibility();
        calculate();
        saveState();
      }
    });

    // Нормализация min/max только по blur.
    document.addEventListener("focusout", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") {
        return;
      }
      clampInputToRange(input);
      calculate();
      saveState();
    });

    copyButton.addEventListener("click", copyEstimate);

    if (addSegmentButton) {
      addSegmentButton.addEventListener("click", () => {
        const angle = segmentAngle.value === "45" ? 45 : 90;
        const length = clamp(readClamped(segmentLength, 0.5, 30, 2), 0.5, 30);
        if (contourSegments.length >= 100) {
          showToast("Максимум 100 участков контура");
          return;
        }
        contourSegments.push({ angle, length });
        saveSegments();
        renderSegmentList();
        calculate();
      });
    }

    loadSegments();
    renderSegmentList();
    syncVisibility();
    calculate();
  }

  initialize();
})();