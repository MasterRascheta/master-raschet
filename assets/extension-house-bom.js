// Полная ведомость материалов на пристрой или дом.
(function () {
  "use strict";

  const PACK_VOLUME = 0.36; // м³ в пачке минваты.
  const BLOCK_LENGTH = 0.6; // м, длина газобетонного блока.
  const BLOCK_HEIGHT = 0.25; // м, высота газобетонного блока.
  const BLOCK_RESERVE = 1.05; // запас 5 % на подрезку блока и арматуры.
  const GLUE_PER_VOLUME = 1.1; // м³ кладки на один мешок клея 25 кг.
  const REBAR_ROD = 6; // м, стандартный пруток арматуры.
  const REBAR_EVERY_ROW = 3; // армирование каждого 3-го ряда.
  const U_BLOCK_LENGTH = 0.6; // м, длина перемычки / U-блока.
  const OPENING_AVG_HEIGHT = 1.5; // м, средняя высота проёма для оценки подоконной зоны.

  // Виды плитного утеплителя: размер листа (м) и объём пачки (м³).
  const insulationMaterials = {
    wool: { name: "Минвата", sheetW: 0.6, sheetH: 1.0, packVolume: PACK_VOLUME },
    eps: { name: "Пенополистирол ЭПС", sheetW: 0.58, sheetH: 1.18, packVolume: 0.3 }
  };
  const FILM_ROLL = 70; // м² в рулоне плёнки.
  const FILM_RESERVE = 1.15; // запас 15 % на нахлёсты.
  const FILM_ROLL_WIDTH = 1.5; // м, ширина рулона плёнки для оценки стыков.
  const TAPE_ROLL = 25; // м в ролике скотча.
  const MESH_ROLL = 15; // м² в рулоне оцинкованной сетки (1 × 15 м).
  const MESH_RESERVE = 1.1; // нахлёст 10 %.
  const VENT_STEP = 0.6; // м, шаг обрешётки вентзазора.
  const CROSS_PIECE = 0.6; // м, длина перемычки.
  const CROSS_AREA = 1.2; // м² пола или потолка на одну перемычку.
  const SCREW_KG = 0.05; // кг, масса одного конструкционного самореза.
  const HEADER_PIECES = 2; // доски на один хедер.
  const HEADER_LENGTH = 1.2; // м, длина хедера над проёмом.
  const OPENING_STEP = 3; // м стены на один проём (оценка для хедеров).

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3
  });
  const oneFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  // Направления участков свободного контура: кратны 45°, координаты — в метрах, ось Y вниз.
  const DIR_OPTIONS = [
    { deg: 0, label: "0° — вправо" },
    { deg: 45, label: "45° — вправо-вниз" },
    { deg: 90, label: "90° — вниз" },
    { deg: 135, label: "135° — влево-вниз" },
    { deg: 180, label: "180° — влево" },
    { deg: 225, label: "225° — влево-вверх" },
    { deg: 270, label: "270° — вверх" },
    { deg: 315, label: "315° — вправо-вверх" }
  ];
  const SHAPE_NAMES = {
    rect: "Прямоугольник",
    l: "Г-образная",
    p: "П-образная",
    polygon: "Свободный многоугольник"
  };
  const SHAPE_SEGMENT_DIRS = {
    rect: [0, 90, 180, 270],
    l: [0, 90, 180, 90, 180, 270],
    p: [0, 90, 0, 270, 0, 90, 180, 270]
  };

  const modeOptions = Array.from(document.querySelectorAll("[data-mode-option]"));
  const techOptions = Array.from(document.querySelectorAll("[data-tech-option]"));
  const shapeOptions = Array.from(document.querySelectorAll("[data-shape-option]"));
  const jointBlock = document.getElementById("joint-block");
  const jointBlock2 = document.getElementById("joint-block-2");
  const frameTechField = document.getElementById("frame-tech-field");
  const lCutLengthField = document.getElementById("l-cut-length-field");
  const lCutWidthField = document.getElementById("l-cut-width-field");
  const pNotchWidthField = document.getElementById("p-notch-width-field");
  const pNotchDepthField = document.getElementById("p-notch-depth-field");
  const polygonField = document.getElementById("polygon-field");
  const polygonRows = document.getElementById("polygon-rows");
  const polygonAddButton = document.getElementById("polygon-add");
  const attachSideField = document.getElementById("attach-side-field");
  const attachSideSelect = document.getElementById("attach-side");

  const inputs = {
    length: document.getElementById("building-length"),
    width: document.getElementById("building-width"),
    height: document.getElementById("wall-height"),
    joint: document.getElementById("joint-length"),
    dampSeam: document.getElementById("damp-seam"),
    lCutLength: document.getElementById("l-cut-length"),
    lCutWidth: document.getElementById("l-cut-width"),
    pNotchWidth: document.getElementById("p-notch-width"),
    pNotchDepth: document.getElementById("p-notch-depth"),
    stick: document.getElementById("stick-length"),
    sillWaste: document.getElementById("sill-waste"),
    joistWaste: document.getElementById("joist-waste"),
    wallWaste: document.getElementById("wall-waste"),
    beamWaste: document.getElementById("beam-waste"),
    crossWaste: document.getElementById("cross-waste"),
    sillTh: document.getElementById("sill-th"),
    sillW: document.getElementById("sill-w"),
    joistTh: document.getElementById("joist-th"),
    joistW: document.getElementById("joist-w"),
    joistStep: document.getElementById("joist-step"),
    wallTh: document.getElementById("wall-th"),
    wallW: document.getElementById("wall-w"),
    studStep: document.getElementById("stud-step"),
    beamTh: document.getElementById("beam-th"),
    beamW: document.getElementById("beam-w"),
    beamStep: document.getElementById("beam-step"),
    crossTh: document.getElementById("cross-th"),
    crossW: document.getElementById("cross-w"),
    insFloor: document.getElementById("ins-floor-th"),
    insWall: document.getElementById("ins-wall-th"),
    insCeiling: document.getElementById("ins-ceiling-th"),
    blockWidth: document.getElementById("block-width"),
    openings: document.getElementById("openings-area"),
    insFloorType: document.getElementById("ins-floor-type"),
    insFloorSheet: document.getElementById("ins-floor-sheet"),
    insWallType: document.getElementById("ins-wall-type"),
    insWallSheet: document.getElementById("ins-wall-sheet"),
    insCeilingType: document.getElementById("ins-ceiling-type"),
    insCeilingSheet: document.getElementById("ins-ceiling-sheet")
  };

  const materialSelect = document.getElementById("wall-material");
  const blockWidthField = document.getElementById("block-width-field");
  const openingsField = document.getElementById("openings-field");
  const wallThField = document.getElementById("wall-th-field");
  const wallWField = document.getElementById("wall-w-field");
  const wallWasteField = document.getElementById("wall-waste-field");
  const studStepField = document.getElementById("stud-step-field");

  const totalLumberOutput = document.getElementById("total-lumber");
  const totalSticksOutput = document.getElementById("total-sticks");
  const insulationTotalOutput = document.getElementById("insulation-total");
  const insulationPacksOutput = document.getElementById("insulation-packs");
  const vaporTotalOutput = document.getElementById("vapor-total");
  const membraneTotalOutput = document.getElementById("membrane-total");
  const meshTotalOutput = document.getElementById("mesh-total");
  const fastenersTotalOutput = document.getElementById("fasteners-total");
  const recommendationOutput = document.getElementById("bom-recommendation");

  const tableBody = document.getElementById("bom-body");
  const tableTotal = document.getElementById("bom-foot-total");

  const schemeTabs = Array.from(document.querySelectorAll("[data-scheme-tab]"));
  const schemePanels = {
    plan: document.getElementById("scheme-panel-plan"),
    pie: document.getElementById("scheme-panel-pie")
  };
  const planSvg = document.getElementById("bom-plan-svg");
  const planCaption = document.getElementById("bom-plan-caption");
  const pieSvg = document.getElementById("bom-pie-svg");
  const pieCaption = document.getElementById("bom-pie-caption");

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

  function getMode() {
    const checked = document.querySelector('input[name="build-mode"]:checked');
    return checked && checked.value === "extension" ? "extension" : "house";
  }

  function getFrameTech() {
    const checked = document.querySelector('input[name="frame-tech"]:checked');
    return checked && checked.value === "canadian" ? "canadian" : "finnish";
  }

  function getShape() {
    const checked = document.querySelector('input[name="box-shape"]:checked');
    return checked && SHAPE_NAMES[checked.value] ? checked.value : "rect";
  }

  // ---------- Геометрия коробки: контур, углы, площадь ----------

  // Создаёт строку участка свободного контура: направление, длина, отметка примыкания.
  function createPolygonRow(deg, length, attach) {
    const row = document.createElement("div");
    row.className = "field polygon-row";
    row.style.gridColumn = "1 / -1";
    row.style.flexDirection = "row";
    row.style.alignItems = "center";
    row.style.gap = "8px";

    const select = document.createElement("select");
    select.className = "polygon-dir";
    select.setAttribute("aria-label", "Направление участка");
    DIR_OPTIONS.forEach((option) => {
      const item = document.createElement("option");
      item.value = String(option.deg);
      item.textContent = option.label;
      select.appendChild(item);
    });
    select.value = String(deg);
    select.style.flex = "1 1 45%";
    select.style.minWidth = "0";

    const lengthInput = document.createElement("input");
    lengthInput.className = "polygon-length";
    lengthInput.type = "number";
    lengthInput.min = "0.2";
    lengthInput.max = "30";
    lengthInput.step = "0.1";
    lengthInput.value = String(length);
    lengthInput.inputMode = "decimal";
    lengthInput.setAttribute("aria-label", "Длина участка, м");
    lengthInput.style.flex = "0 0 84px";
    lengthInput.style.minWidth = "0";

    const attachLabel = document.createElement("label");
    attachLabel.className = "polygon-attach-label";
    attachLabel.style.display = "flex";
    attachLabel.style.alignItems = "center";
    attachLabel.style.gap = "6px";
    attachLabel.style.fontSize = "0.8rem";
    attachLabel.style.color = "var(--ink-soft)";
    attachLabel.style.whiteSpace = "nowrap";
    attachLabel.style.flex = "0 0 auto";
    const attachInput = document.createElement("input");
    attachInput.className = "polygon-attach";
    attachInput.type = "checkbox";
    attachInput.checked = Boolean(attach);
    attachInput.style.width = "auto";
    attachInput.style.minHeight = "auto";
    attachLabel.appendChild(attachInput);
    attachLabel.appendChild(document.createTextNode("К дому"));

    const removeButton = document.createElement("button");
    removeButton.className = "btn polygon-remove";
    removeButton.type = "button";
    removeButton.textContent = "✕";
    removeButton.setAttribute("aria-label", "Удалить участок");
    removeButton.style.flex = "0 0 auto";

    row.appendChild(select);
    row.appendChild(lengthInput);
    row.appendChild(attachLabel);
    row.appendChild(removeButton);
    return row;
  }

  function polygonRowsData() {
    if (!polygonRows) {
      return [];
    }
    return Array.from(polygonRows.children).map((row) => ({
      deg: toNumber(row.querySelector(".polygon-dir").value, 90),
      length: clamp(toNumber(row.querySelector(".polygon-length").value, 2), 0.2, 30),
      attach: row.querySelector(".polygon-attach").checked
    }));
  }

  // Строит контур коробки: точки, участки, углы, площадь и стену примыкания.
  function buildContour() {
    const shape = getShape();
    const mode = getMode();
    const length = readClamped(inputs.length, 1, 30, 6);
    const width = readClamped(inputs.width, 1, 30, 4);
    const isExtension = mode === "extension";

    let points = [];
    let attachFlags = [];
    let autoClosed = false;

    if (shape === "l") {
      const cutL = clamp(readClamped(inputs.lCutLength, 0.5, 29, 2), 0.5, length - 0.5);
      const cutW = clamp(readClamped(inputs.lCutWidth, 0.5, 29, 2), 0.5, width - 0.5);
      points = [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width - cutW },
        { x: length - cutL, y: width - cutW },
        { x: length - cutL, y: width },
        { x: 0, y: width }
      ];
    } else if (shape === "p") {
      const notchW = clamp(readClamped(inputs.pNotchWidth, 0.5, 29, 2), 0.5, length - 0.5);
      const notchD = clamp(readClamped(inputs.pNotchDepth, 0.5, 29, 2), 0.5, width - 0.5);
      const x1 = (length - notchW) / 2;
      const x2 = (length + notchW) / 2;
      points = [
        { x: 0, y: 0 },
        { x: x1, y: 0 },
        { x: x1, y: notchD },
        { x: x2, y: notchD },
        { x: x2, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width },
        { x: 0, y: width }
      ];
    } else if (shape === "polygon") {
      const rows = polygonRowsData();
      points = [{ x: 0, y: 0 }];
      let cursor = points[0];
      rows.forEach((row) => {
        const rad = row.deg * Math.PI / 180;
        cursor = {
          x: cursor.x + row.length * Math.cos(rad),
          y: cursor.y + row.length * Math.sin(rad)
        };
        points.push(cursor);
        attachFlags.push(row.attach ? 1 : 0);
      });
      if (points.length > 1) {
        const dist = Math.hypot(points[0].x - cursor.x, points[0].y - cursor.y);
        if (dist > 0.05) {
          // Контур не замкнут: добавляем замыкающий участок.
          points.push({ x: points[0].x, y: points[0].y });
          attachFlags.push(0);
          autoClosed = true;
        } else {
          // Замыкаем точно в стартовую точку, сохраняя дубликат для обхода.
          points[points.length - 1] = { x: points[0].x, y: points[0].y };
        }
      }
    } else {
      points = [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width },
        { x: 0, y: width }
      ];
    }

    // Замыкаем контур для фиксированных форм и приводим список участков.
    if (shape !== "polygon" && points.length > 1) {
      points.push({ x: points[0].x, y: points[0].y });
      attachFlags = points.map(() => 0);
    }

    const segments = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      segments.push({
        a,
        b,
        dx,
        dy,
        length: Math.hypot(dx, dy),
        attach: isExtension && attachFlags[i] === 1
      });
    }

    // Стена примыкания для фиксированных форм выбирается списком.
    if (isExtension && shape !== "polygon" && attachSideSelect) {
      const sideIndex = parseInt(attachSideSelect.value, 10);
      if (Number.isFinite(sideIndex) && segments[sideIndex]) {
        segments[sideIndex].attach = true;
      } else if (segments.length > 0) {
        segments[0].attach = true;
      }
    }

    // Площадь по формуле Гаусса.
    let twiceArea = 0;
    for (let i = 0; i < points.length - 1; i += 1) {
      twiceArea += points[i].x * points[i + 1].y - points[i + 1].x * points[i].y;
    }
    const area = Math.abs(twiceArea) / 2;
    const orientation = twiceArea >= 0 ? 1 : -1;

    // Углы коробок: наружные 90°, внутренние 270° и тупые от участков 45°.
    const vertexCount = Math.max(0, points.length - 1);
    const angles = { outer: 0, inner: 0, obtuse: 0, list: [] };
    for (let i = 0; i < vertexCount; i += 1) {
      const prev = i === 0 ? points[vertexCount - 1] : points[i - 1];
      const current = points[i];
      const next = points[i + 1];
      const v1x = current.x - prev.x;
      const v1y = current.y - prev.y;
      const v2x = next.x - current.x;
      const v2y = next.y - current.y;
      const cross = v1x * v2y - v1y * v2x;
      const dot = v1x * v2x + v1y * v2y;
      const turn = Math.atan2(Math.abs(cross), dot) * 180 / Math.PI;
      const convex = cross * orientation > 0;
      const interior = convex ? 180 - turn : 180 + turn;
      let kind = "obtuse";
      if (Math.abs(interior - 90) <= 5) {
        kind = "outer";
      } else if (Math.abs(interior - 270) <= 5) {
        kind = "inner";
      }
      angles[kind] += 1;
      angles.list.push({ x: points[i].x, y: points[i].y, kind, interior });
    }

    const perimeterTotal = segments.reduce((sum, segment) => sum + segment.length, 0);
    const attachmentLength = segments.reduce(
      (sum, segment) => sum + (segment.attach ? segment.length : 0),
      0
    );
    const minX = Math.min.apply(null, points.map((point) => point.x));
    const maxX = Math.max.apply(null, points.map((point) => point.x));
    const minY = Math.min.apply(null, points.map((point) => point.y));
    const maxY = Math.max.apply(null, points.map((point) => point.y));

    return {
      shape,
      points,
      segments,
      area,
      perimeterTotal,
      attachmentLength,
      perimeter: Math.max(0, perimeterTotal - attachmentLength),
      angles,
      has45: angles.obtuse > 0,
      cornerStuds: angles.outer + angles.inner + angles.obtuse,
      autoClosed,
      bbox: { minX, minY, maxX, maxY, w: Math.max(maxX - minX, 0.1), h: Math.max(maxY - minY, 0.1) }
    };
  }

  function syncAttachSideOptions(shape) {
    if (!attachSideSelect) {
      return;
    }
    const dirs = SHAPE_SEGMENT_DIRS[shape] || SHAPE_SEGMENT_DIRS.rect;
    const previous = attachSideSelect.value;
    attachSideSelect.innerHTML = "";
    dirs.forEach((deg, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      const dir = DIR_OPTIONS.find((item) => item.deg === deg);
      option.textContent = "Участок " + (index + 1) + " — " + (dir ? dir.label : deg + "°");
      attachSideSelect.appendChild(option);
    });
    const prevIndex = parseInt(previous, 10);
    if (Number.isFinite(prevIndex) && prevIndex >= 0 && prevIndex < dirs.length) {
      attachSideSelect.value = String(prevIndex);
    }
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();
    const material = materialSelect.value;
    const isFrame = material === "frame";
    const isBlock = material === "block";
    const shape = getShape();

    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    shapeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    if (lCutLengthField) {
      lCutLengthField.hidden = shape !== "l";
    }
    if (lCutWidthField) {
      lCutWidthField.hidden = shape !== "l";
    }
    if (pNotchWidthField) {
      pNotchWidthField.hidden = shape !== "p";
    }
    if (pNotchDepthField) {
      pNotchDepthField.hidden = shape !== "p";
    }
    if (polygonField) {
      polygonField.hidden = shape !== "polygon";
    }

    // Выбор стороны примыкания нужен только для фиксированных форм в режиме пристроя.
    if (attachSideField && attachSideSelect) {
      const showAttach = mode === "extension" && shape !== "polygon";
      attachSideField.hidden = !showAttach;
      if (showAttach) {
        syncAttachSideOptions(shape);
      }
    }

    jointBlock.hidden = mode !== "extension";
    if (jointBlock2) {
      jointBlock2.hidden = mode !== "extension";
    }

    if (frameTechField) {
      frameTechField.hidden = !isFrame;
    }

    // Для газобетона деревянный каркас стен не считается: скрываем его поля и показываем блок.
    [wallThField, wallWField, wallWasteField, studStepField].forEach((field) => {
      if (field) {
        field.hidden = isBlock;
      }
    });
    if (blockWidthField) {
      blockWidthField.hidden = !isBlock;
    }
    if (openingsField) {
      openingsField.hidden = !isBlock;
    }

    techOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  // Сечение из двух полей (толщина × ширина в мм) в м².
  function sectionArea(thMm, wMm) {
    return thMm * wMm / 1000000;
  }

  function ceil(value) {
    return safeCeil(value);
  }

  function collectTimber() {
    const mode = getMode();
    const material = materialSelect.value;
    const tech = getFrameTech();
    const height = readClamped(inputs.height, 1.8, 6, 2.5);
    const stick = readClamped(inputs.stick, 2, 12, 6);
    const dampSeam = mode === "extension" ? readClamped(inputs.dampSeam, 1, 30, 4) : 0;

    const isExtension = mode === "extension";
    const contour = buildContour();
    const shape = contour.shape;
    const has45 = contour.has45;
    // Габариты коробки по контуру: для прямоугольника совпадают с длиной и шириной.
    const length = contour.bbox.w;
    const width = contour.bbox.h;
    const jointLength = isExtension ? contour.attachmentLength : 0;
    if (inputs.joint) {
      inputs.joint.value = String(Math.round(jointLength * 100) / 100);
    }

    // Стена примыкания исключена из периметра возводимых стен, но входит в узел стыка.
    const perimeter = contour.perimeter;
    const perimeterTotal = contour.perimeterTotal;

    const floorArea = contour.area;
    const ceilingArea = contour.area;
    const wallArea = perimeter * height;
    // При углах 45° запас на подрезку стен и утеплителя стен увеличивается на 5 %.
    const angleReserve = has45 ? 1.05 : 1;
    const wallInsArea = wallArea * angleReserve;

    const joistStep = readClamped(inputs.joistStep, 300, 1200, 590) / 1000;
    const beamStep = readClamped(inputs.beamStep, 300, 1200, 590) / 1000;
    const studStep = readClamped(inputs.studStep, 300, 1200, 600) / 1000;

    const joistCount = ceil(length / joistStep) + 1;
    const joistLength = joistCount * width;
    const beamCount = ceil(length / beamStep) + 1;
    const beamLength = beamCount * width;

    const sillTh = readClamped(inputs.sillTh, 25, 300, 150);
    const sillW = readClamped(inputs.sillW, 25, 300, 150);
    const joistTh = readClamped(inputs.joistTh, 25, 300, 50);
    const joistW = readClamped(inputs.joistW, 50, 300, 200);
    const wallTh = readClamped(inputs.wallTh, 25, 400, 50);
    const wallW = readClamped(inputs.wallW, 50, 400, 150);
    const isBlock = material === "block";
    const blockThickness = isBlock
      ? clamp(parseInt(inputs.blockWidth ? inputs.blockWidth.value : "200", 10) || 200, 200, 400)
      : 0;
    const openingsArea = isBlock
      ? clamp(readClamped(inputs.openings, 0, 200, 0), 0, wallArea)
      : 0;
    const beamTh = readClamped(inputs.beamTh, 25, 300, 50);
    const beamW = readClamped(inputs.beamW, 50, 300, 200);
    const crossTh = readClamped(inputs.crossTh, 20, 100, 45);
    const crossW = readClamped(inputs.crossW, 20, 100, 45);

    // Каркас: стойки плюс обвязки стен.
    // Финская: одинарная верхняя обвязка + врезной ригель во всю стену (2 линии по периметру).
    // Канадская: двойная верхняя обвязка + нижняя (3 линии по периметру) + хедеры над проёмами.
    // Угловые стойки каркаса: по одной на каждый угол контура (наружный, внутренний, тупой).
    const cornerStuds = material === "frame" ? contour.cornerStuds : 0;
    const studsCount = material === "frame"
      ? ceil(perimeterTotal / studStep) + 1 + cornerStuds
      : 0;
    const topLines = material === "frame" ? (tech === "canadian" ? 3 : 2) : 0;
    const wallFrameLength = studsCount * height + topLines * perimeterTotal;
    // Хедеры над проёмами: один проём на каждые 3 м стены, по 2 доски × 1,2 м.
    const openingCount = material === "frame" ? ceil(perimeterTotal / OPENING_STEP) : 0;
    const headerLength = material === "frame" && tech === "canadian"
      ? openingCount * HEADER_PIECES * HEADER_LENGTH
      : 0;

    // Брус: количество рядов по высоте венца (большая сторона сечения).
    // Газобетон: ряды по высоте блока 250 мм, деревянный каркас стен не считается.
    const rowHeight = Math.max(wallTh, wallW) / 1000;
    const rows = isBlock ? ceil(height / BLOCK_HEIGHT) : ceil(height / rowHeight);
    const wallRowsLength = isBlock ? 0 : perimeterTotal * rows;

    const wallLength = material === "frame" ? wallFrameLength + headerLength : wallRowsLength;

    // Брусок 45×45: обрешётка вентзазора (только для каркаса и бруса) и перекрёстные перемычки.
    // Для газобетона остаётся только дерево пола и потолка.
    const ventRows = ceil(height / VENT_STEP);
    const ventLength = isBlock ? 0 : perimeterTotal * ventRows;
    const crossLength = (floorArea + ceilingArea) / CROSS_AREA * CROSS_PIECE;
    const crossTotalLength = ventLength + crossLength;

    // Газобетон / блок: блоки, клей, арматура и перемычки/U-блоки.
    const blockFace = BLOCK_LENGTH * BLOCK_HEIGHT; // м², площадь грани блока.
    const blockUnitVolume = blockFace * (blockThickness / 1000); // м³ одного блока.
    const netWallArea = Math.max(0, wallArea - openingsArea);
    const blockPieces = isBlock ? ceil((netWallArea / blockFace) * BLOCK_RESERVE) : 0;
    const blockVolume = blockPieces * blockUnitVolume;
    const glueBags = isBlock ? ceil(blockVolume / GLUE_PER_VOLUME) : 0;
    const blockRows = isBlock ? ceil(height / BLOCK_HEIGHT) : 0;
    const rebarRows = isBlock ? ceil(blockRows / REBAR_EVERY_ROW) : 0;
    const openingWidth = isBlock && openingsArea > 0 ? openingsArea / OPENING_AVG_HEIGHT : 0;
    const rebarLength = isBlock
      ? (rebarRows * perimeter + openingWidth) * BLOCK_RESERVE
      : 0;
    const rebarRods = ceil(rebarLength / REBAR_ROD);
    const blockOpeningCount = isBlock && openingsArea > 0
      ? Math.max(1, ceil(openingsArea / 2.5))
      : 0;
    const lintelLength = blockOpeningCount > 0
      ? openingWidth + 0.5 * blockOpeningCount
      : 0;
    const uBlocks = ceil(lintelLength / U_BLOCK_LENGTH);

    const blockItems = isBlock
      ? [
          {
            name: "Газобетонные блоки 600×250×" + intFormat.format(blockThickness),
            note: "Площадь стен " + oneFormat.format(wallArea) + " м² − проёмы " +
              oneFormat.format(openingsArea) + " м² = " + oneFormat.format(netWallArea) +
              " м², запас 5 %",
            value: intFormat.format(blockPieces) + " шт. / " +
              decimalFormat.format(blockVolume) + " м³"
          },
          {
            name: "Клей для газобетона, мешки 25 кг",
            note: "≈ 1 мешок на 1,1 м³ кладки (" + decimalFormat.format(blockVolume) + " м³)",
            value: intFormat.format(glueBags) + " мешков"
          },
          {
            name: "Арматура Ø8 мм",
            note: "Каждый 3-й ряд (" + intFormat.format(rebarRows) + " из " +
              intFormat.format(blockRows) + " рядов) + подоконные зоны " +
              oneFormat.format(openingWidth) + " м, запас 5 %",
            value: oneFormat.format(rebarLength) + " м / " +
              intFormat.format(rebarRods) + " прутков 6 м"
          },
          {
            name: "Перемычки / U-блоки над проёмами",
            note: blockOpeningCount > 0
              ? "Проёмов " + intFormat.format(blockOpeningCount) + ", длина с опиранием " +
                oneFormat.format(lintelLength) + " м, элемент 600 мм"
              : "Проёмы не заданы — перемычки не требуются",
            value: intFormat.format(uBlocks) + " шт."
          }
        ]
      : [];

    // Запас на подрезку задаётся отдельно для каждого узла.
    const sillWaste = readClamped(inputs.sillWaste, 0, 50, 10) / 100;
    const joistWaste = readClamped(inputs.joistWaste, 0, 50, 10) / 100;
    const wallWaste = readClamped(inputs.wallWaste, 0, 50, 10) / 100;
    const beamWaste = readClamped(inputs.beamWaste, 0, 50, 10) / 100;
    const crossWaste = readClamped(inputs.crossWaste, 0, 50, 10) / 100;

    const items = [
      {
        name: "Обвязка фундамента",
        note: "Сечение " + intFormat.format(sillTh) + "×" + intFormat.format(sillW) +
          " мм, периметр " + oneFormat.format(perimeterTotal) + " м",
        length: perimeterTotal,
        volume: perimeterTotal * sectionArea(sillTh, sillW),
        waste: sillWaste
      },
      {
        name: "Лаги пола",
        note: "Сечение " + intFormat.format(joistTh) + "×" + intFormat.format(joistW) +
          " мм, " + intFormat.format(joistCount) + " шт. × " + oneFormat.format(width) +
          " м, шаг " + intFormat.format(joistStep * 1000) + " мм",
        length: joistLength,
        volume: joistLength * sectionArea(joistTh, joistW),
        waste: joistWaste
      }
    ];

    // Деревянные стойки, обвязки и ригели стен — только для каркаса и бруса.
    // Для газобетона они полностью исключены: дерево остаётся только пола и потолка.
    if (!isBlock) {
      items.push({
        name: material === "frame"
          ? (tech === "canadian" ? "Стойки, двойная обвязка и хедеры стен" : "Стойки, обвязки и ригели стен")
          : "Ряды стен",
        note: material === "frame"
          ? "Сечение " + intFormat.format(wallTh) + "×" + intFormat.format(wallW) +
            " мм, " + intFormat.format(studsCount) + " стоек × " + oneFormat.format(height) +
            " м" + (cornerStuds ? " (в т.ч. угловых " + intFormat.format(cornerStuds) + ")" : "") +
            " + " + topLines + " обвязки по " + oneFormat.format(perimeterTotal) + " м" +
            (headerLength ? " + хедеры " + oneFormat.format(headerLength) + " м (" + openingCount + " проёмов)" : "") +
            (has45 ? ", запас +5 % на углы 45°" : "")
          : "Сечение " + intFormat.format(wallTh) + "×" + intFormat.format(wallW) +
            " мм, " + intFormat.format(rows) + " рядов × " + oneFormat.format(perimeterTotal) + " м" +
            (has45 ? ", запас +5 % на углы 45°" : ""),
        length: wallLength,
        volume: wallLength * sectionArea(wallTh, wallW),
        waste: Math.min(0.6, wallWaste + (has45 ? 0.05 : 0))
      });
    }

    items.push(
      {
        name: "Балки потолочного перекрытия",
        note: "Сечение " + intFormat.format(beamTh) + "×" + intFormat.format(beamW) +
          " мм, " + intFormat.format(beamCount) + " шт. × " + oneFormat.format(width) +
          " м, шаг " + intFormat.format(beamStep * 1000) + " мм",
        length: beamLength,
        volume: beamLength * sectionArea(beamTh, beamW),
        waste: beamWaste
      },
      {
        name: "Контрбрусок перекрёстного утепления и вентзазора",
        note: "Сечение " + intFormat.format(crossTh) + "×" + intFormat.format(crossW) +
          " мм, " + (isBlock
            ? "перемычки пола и потолка " + oneFormat.format(crossLength) + " м"
            : "вентзазор " + oneFormat.format(ventLength) + " м + перемычки " +
              oneFormat.format(crossLength) + " м"),
        length: crossTotalLength,
        volume: crossTotalLength * sectionArea(crossTh, crossW),
        waste: crossWaste
      }
    );

    // Доска крепления пристроя к дому с демпферным швом (для газобетона — не деревянная стена).
    if (isExtension && dampSeam > 0 && !isBlock) {
      items.push({
        name: "Доска крепления к дому (демпферный шов)",
        note: "Сечение " + intFormat.format(wallTh) + "×" + intFormat.format(wallW) +
          " мм, длина по линии примыкания " + oneFormat.format(dampSeam) + " м",
        length: dampSeam,
        volume: dampSeam * sectionArea(wallTh, wallW),
        waste: wallWaste
      });
    }

    items.forEach((item) => {
      const itemWaste = Number.isFinite(item.waste) ? item.waste : 0.1;
      const withWaste = item.length * (1 + itemWaste);
      item.withWaste = withWaste;
      item.volumeWithWaste = item.volume * (1 + itemWaste);
      item.sticks = ceil(withWaste / stick);
      item.unit = "шт. по " + oneFormat.format(stick) + " м";
    });

    return {
      mode,
      material,
      tech,
      shape,
      contour,
      length,
      width,
      height,
      stick,
      jointLength,
      dampSeam,
      has45,
      cornerStuds,
      angleReserve,
      wallInsArea,
      openingCount,
      headerLength,
      isExtension,
      isBlock,
      perimeter,
      perimeterTotal,
      floorArea,
      ceilingArea,
      wallArea,
      joistCount,
      beamCount,
      studsCount,
      rows,
      ventLength,
      crossLength,
      sillTh,
      sillW,
      joistTh,
      joistW,
      wallTh,
      wallW,
      beamTh,
      beamW,
      crossTh,
      crossW,
      blockThickness,
      blockRows,
      openingsArea,
      netWallArea,
      blockPieces,
      blockVolume,
      glueBags,
      rebarRows,
      rebarLength,
      rebarRods,
      uBlocks,
      lintelLength,
      blockItems,
      items
    };
  }

  // Один элемент утепления: материал, толщина листа, слои под общую толщину.
  function collectInsulationRow(name, area, thicknessInput, typeInput, sheetInput, fallbackTh, noteExtra) {
    const totalThickness = readClamped(thicknessInput, 50, 500, fallbackTh);
    const materialKey = typeInput && typeInput.value === "eps" ? "eps" : "wool";
    const material = insulationMaterials[materialKey];
    const sheetThickness = clamp(
      parseInt(sheetInput ? sheetInput.value : "50", 10) || 50,
      20,
      100
    );
    const sheetArea = material.sheetW * material.sheetH;
    const layers = ceil(totalThickness / sheetThickness);
    const sheetsPerLayer = ceil(area / sheetArea);
    const sheets = sheetsPerLayer * layers;
    const volume = area * totalThickness / 1000;
    const packs = ceil(volume / material.packVolume);

    return {
      name,
      note: material.name + " " + Math.round(material.sheetW * 1000) + "×" +
        Math.round(material.sheetH * 1000) + " мм, лист " + intFormat.format(sheetThickness) +
        " мм, слоёв " + intFormat.format(layers) + " под " + intFormat.format(totalThickness) +
        " мм, площадь " + oneFormat.format(area) + " м²" + (noteExtra || ""),
      area,
      volume,
      packs,
      sheets,
      layers,
      sheetThickness,
      materialKey,
      materialName: material.name
    };
  }

  function collectInsulation(data) {
    const floorThickness = readClamped(inputs.insFloor, 50, 400, 200);
    const wallThickness = readClamped(inputs.insWall, 50, 400, 150);
    const ceilingThickness = readClamped(inputs.insCeiling, 50, 500, 200);

    const rows = [
      collectInsulationRow(
        "Утеплитель пола", data.floorArea,
        inputs.insFloor, inputs.insFloorType, inputs.insFloorSheet, 200
      ),
      collectInsulationRow(
        "Утеплитель стен", data.wallInsArea,
        inputs.insWall, inputs.insWallType, inputs.insWallSheet, 150,
        data.has45 ? ", +5 % на подрезку под углы 45°" : ""
      )
    ];

    const volume = rows.reduce((sum, row) => sum + row.volume, 0);
    const packs = rows.reduce((sum, row) => sum + row.packs, 0);
    const sheets = rows.reduce((sum, row) => sum + row.sheets, 0);

    return { rows, volume, packs, sheets, floorThickness, wallThickness, ceilingThickness };
  }

  function collectFilms(data) {
    const vaporArea = (data.wallArea + data.ceilingArea) * FILM_RESERVE;
    const membraneArea = data.wallArea * FILM_RESERVE;
    const vaporRolls = ceil(vaporArea / FILM_ROLL);
    const membraneRolls = ceil(membraneArea / FILM_ROLL);
    const tapeLength = (vaporArea + membraneArea) / FILM_ROLL_WIDTH;
    const tapeRolls = ceil(tapeLength / TAPE_ROLL);
    const meshArea = data.floorArea * MESH_RESERVE;
    const meshRolls = ceil(meshArea / MESH_ROLL);

    return {
      vaporArea,
      vaporRolls,
      membraneArea,
      membraneRolls,
      tapeLength,
      tapeRolls,
      meshArea,
      meshRolls
    };
  }

  function collectFasteners(data) {
    const supports = 2 * (data.joistCount + data.beamCount);
    const jointNodes = data.isExtension && data.jointLength > 0
      ? ceil(data.jointLength / VENT_STEP) + 1
      : 0;
    const headerAngles = data.material === "frame" && data.tech === "canadian"
      ? 2 * data.openingCount
      : 0;
    const corners = 2 * ceil(data.perimeterTotal / VENT_STEP) +
      (data.material === "frame" ? 2 * data.studsCount : 0) +
      headerAngles +
      2 * jointNodes;
    const nails120 = (data.material === "frame" ? 8 * data.studsCount : 0) +
      8 * data.joistCount + 8 * data.beamCount +
      (data.material === "frame" && data.tech === "canadian" ? 8 * data.openingCount : 0) +
      (data.isExtension ? 8 * jointNodes : 0);
    const nails90 = ceil((data.ventLength + data.crossLength) / VENT_STEP) * 4;
    // Саморезы: узлы примыкания пристроя к дому и хедеры канадского каркаса.
    const screws = (data.isExtension ? 4 * jointNodes : 0) + headerAngles * 2;
    const anchors = data.isExtension ? 2 * jointNodes : 0;
    const nailsKg = (nails90 + nails120) * 0.005; // кг, ~5 г на гвоздь.
    const screwsKg = screws * SCREW_KG;

    return { supports, corners, nails90, nails120, screws, anchors, jointNodes, nailsKg, screwsKg };
  }

  // ---------- 2D-схемы: план коробки и пирог утепления ----------

  function wallLayerName(material) {
    if (material === "frame") {
      return "Стойка";
    }
    return material === "timber" ? "Брус" : "Блок";
  }

  // План коробки: контур любой формы, размеры участков, углы и стена примыкания.
  function buildPlanScheme(data) {
    const W = 640;
    const H = 420;
    const padL = 78;
    const padR = 48;
    const padT = 64;
    const padB = 72;
    const contour = data.contour;
    const bbox = contour.bbox;
    const availW = W - padL - padR;
    const availH = H - padT - padB;
    const scale = Math.min(availW / bbox.w, availH / bbox.h);
    const drawW = bbox.w * scale;
    const drawH = bbox.h * scale;
    const originX = padL + (availW - drawW) / 2;
    const originY = padT + (availH - drawH) / 2;

    const toSvg = (point) => ({
      x: originX + (point.x - bbox.minX) * scale,
      y: originY + (point.y - bbox.minY) * scale
    });

    const svgPoints = contour.points.map(toSvg);
    const fmt = (value) => value.toFixed(1);

    // Ориентация контура для внешней нормали (координаты SVG, ось Y вниз).
    let twiceArea = 0;
    for (let i = 0; i < contour.points.length - 1; i += 1) {
      twiceArea += contour.points[i].x * contour.points[i + 1].y -
        contour.points[i + 1].x * contour.points[i].y;
    }
    const orientation = twiceArea >= 0 ? 1 : -1;

    const parts = [];
    parts.push(
      "<defs>" +
        '<pattern id="schemeHouseHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
          '<line x1="0" y1="0" x2="0" y2="8" class="scheme-house-hatch"/>' +
        "</pattern>" +
      "</defs>"
    );

    // Пятно постройки по фактическому контуру.
    parts.push('<polygon points="' + svgPoints.map((p) => fmt(p.x) + "," + fmt(p.y)).join(" ") +
      '" class="scheme-plot"/>');

    const houseBand = 54;
    contour.segments.forEach((segment) => {
      const a = toSvg(segment.a);
      const b = toSvg(segment.b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (orientation >= 0 ? dy : -dy) / len;
      const ny = (orientation >= 0 ? -dx : dx) / len;

      if (segment.attach) {
        parts.push('<line x1="' + fmt(a.x) + '" y1="' + fmt(a.y) + '" x2="' + fmt(b.x) +
          '" y2="' + fmt(b.y) + '" class="scheme-attach"/>');

        if (data.isExtension) {
          const a2 = { x: a.x + nx * houseBand, y: a.y + ny * houseBand };
          const b2 = { x: b.x + nx * houseBand, y: b.y + ny * houseBand };
          parts.push('<polygon points="' +
            [a, b, b2, a2].map((p) => fmt(p.x) + "," + fmt(p.y)).join(" ") +
            '" class="scheme-house"/>');
          parts.push('<text x="' + fmt((a2.x + b2.x) / 2) + '" y="' +
            fmt((a2.y + b2.y) / 2 + 4) + '" text-anchor="middle" class="scheme-text">Существующий дом</text>');
        }
      } else {
        parts.push('<line x1="' + fmt(a.x) + '" y1="' + fmt(a.y) + '" x2="' + fmt(b.x) +
          '" y2="' + fmt(b.y) + '" class="scheme-wall-line"/>');
      }
    });

    // Размеры участков и отметка углов 45°.
    contour.segments.forEach((segment, index) => {
      const a = toSvg(segment.a);
      const b = toSvg(segment.b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (orientation >= 0 ? dy : -dy) / len;
      const ny = (orientation >= 0 ? -dx : dx) / len;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const offset = segment.attach && data.isExtension ? -18 : 17;
      const deg = ((Math.round(Math.atan2(segment.dy, segment.dx) * 180 / Math.PI / 45) * 45) % 360 + 360) % 360;
      const isOblique = deg % 90 !== 0;
      const label = oneFormat.format(segment.length) + " м" + (isOblique ? " · " + deg + "°" : "");
      parts.push('<text x="' + fmt(mid.x + nx * offset) + '" y="' + fmt(mid.y + ny * offset + 4) +
        '" text-anchor="middle" class="scheme-text' + (segment.attach ? " scheme-text--attach" : " scheme-text--soft") +
        '">' + (segment.attach ? "Примыкание " : "") + label + "</text>");
      if (segment.attach && data.isExtension) {
        parts.push('<text x="' + fmt(mid.x - nx * 16) + '" y="' + fmt(mid.y - ny * 16 + 4) +
          '" text-anchor="middle" class="scheme-text--soft">участок ' + (index + 1) + "</text>");
      }
    });

    // Общие габаритные размеры контура.
    const dimTopY = originY - 24;
    parts.push('<line x1="' + fmt(originX) + '" y1="' + fmt(dimTopY) + '" x2="' + fmt(originX + drawW) +
      '" y2="' + fmt(dimTopY) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + fmt(originX) + '" y1="' + fmt(dimTopY - 5) + '" x2="' + fmt(originX) +
      '" y2="' + fmt(dimTopY + 5) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + fmt(originX + drawW) + '" y1="' + fmt(dimTopY - 5) + '" x2="' +
      fmt(originX + drawW) + '" y2="' + fmt(dimTopY + 5) + '" class="scheme-dim"/>');
    parts.push('<text x="' + fmt(originX + drawW / 2) + '" y="' + fmt(dimTopY - 8) +
      '" text-anchor="middle" class="scheme-text">Габарит ' + oneFormat.format(data.length) + " м</text>");

    const dimLeftX = originX - 30;
    const midY = originY + drawH / 2;
    parts.push('<line x1="' + fmt(dimLeftX) + '" y1="' + fmt(originY) + '" x2="' + fmt(dimLeftX) +
      '" y2="' + fmt(originY + drawH) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + fmt(dimLeftX - 5) + '" y1="' + fmt(originY) + '" x2="' + fmt(dimLeftX + 5) +
      '" y2="' + fmt(originY) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + fmt(dimLeftX - 5) + '" y1="' + fmt(originY + drawH) + '" x2="' +
      fmt(dimLeftX + 5) + '" y2="' + fmt(originY + drawH) + '" class="scheme-dim"/>');
    parts.push('<text x="' + fmt(dimLeftX - 8) + '" y="' + fmt(midY) +
      '" text-anchor="middle" transform="rotate(-90 ' + fmt(dimLeftX - 8) + " " + fmt(midY) +
      ')" class="scheme-text">Ширина ' + oneFormat.format(data.width) + " м</text>");

    // Итоги по углам и периметру.
    const angles = contour.angles;
    const angleText = "Углы: наружных 90° — " + angles.outer +
      " · внутренних 270° — " + angles.inner +
      " · тупых (45°) — " + angles.obtuse +
      (contour.has45 ? " · запас стен и утеплителя +5 %" : "");
    parts.push('<text x="' + padL + '" y="' + (H - 34) + '" class="scheme-text scheme-text--muted">' +
      SHAPE_NAMES[data.shape] + " · " + angleText + "</text>");
    parts.push('<text x="' + padL + '" y="' + (H - 16) + '" class="scheme-text scheme-text--muted">' +
      wallLayerName(data.material) + " " + intFormat.format(data.wallTh) + "×" +
      intFormat.format(data.wallW) + " мм · " +
      (data.isExtension ? "стена примыкания вычтена из периметра стен" : "замкнутый контур стен") +
      " · периметр " + oneFormat.format(data.perimeterTotal) + " м" +
      (contour.autoClosed ? " · контур замкнут автоматически" : "") + "</text>");

    return parts.join("");
  }

  // Пирог утепления: разрез стены и низа перекрытия с подписями слоёв из расчёта.
  function buildPieScheme(data, insulation) {
    const W = 640;
    const H = 460;
    const wallTop = 60;
    const wallBottom = 280;
    const studLeft = 150;
    const studW = 42;
    const wallTh = clamp(data.wallTh, 25, 400);
    const wallW = clamp(data.wallW, 50, 400);
    const insTh = clamp(insulation.wallThickness, 50, 400);
    // Толщина утеплителя в рисунке масштабируется от 50 до 130 px.
    const insW = Math.round(50 + (insTh - 50) / 350 * 80);
    const insLeft = studLeft + studW;
    const insRight = insLeft + insW;
    const battenW = 16;
    const battenLeft = insRight + 12;
    const labelX = 380;

    const parts = [];

    parts.push('<text x="16" y="' + (wallTop - 14) + '" class="scheme-text">Внутри</text>');
    parts.push('<text x="624" y="' + (wallTop - 14) + '" text-anchor="end" class="scheme-text">Снаружи</text>');

    // Стойка или брус, утеплитель, пароизоляция, ветрозащита и контрбрусок.
    parts.push('<rect x="' + studLeft + '" y="' + wallTop + '" width="' + studW +
      '" height="' + (wallBottom - wallTop) + '" class="scheme-stud"/>');
    parts.push('<rect x="' + insLeft + '" y="' + wallTop + '" width="' + insW +
      '" height="' + (wallBottom - wallTop) + '" class="scheme-ins"/>');
    for (let y = wallTop + 12; y < wallBottom - 8; y += 26) {
      parts.push('<line x1="' + (insLeft + 4) + '" y1="' + y + '" x2="' + (insRight - 4) +
        '" y2="' + (y + 12) + '" class="scheme-ins-line"/>');
    }
    parts.push('<line x1="' + (studLeft - 5) + '" y1="' + (wallTop - 6) + '" x2="' + (studLeft - 5) +
      '" y2="' + (wallBottom + 6) + '" class="scheme-vapor"/>');
    parts.push('<line x1="' + (insRight + 5) + '" y1="' + (wallTop - 6) + '" x2="' + (insRight + 5) +
      '" y2="' + (wallBottom + 6) + '" class="scheme-wind"/>');
    parts.push('<rect x="' + battenLeft + '" y="' + wallTop + '" width="' + battenW +
      '" height="' + (wallBottom - wallTop) + '" class="scheme-batten"/>');

    // Подпись стойки или бруса.
    parts.push('<text x="' + (studLeft + studW / 2) + '" y="' + (wallTop - 14) +
      '" text-anchor="middle" class="scheme-text">' + wallLayerName(data.material) + " " +
      intFormat.format(wallTh) + "×" + intFormat.format(wallW) + " мм</text>");

    // Пароизоляция изнутри.
    parts.push('<text x="118" y="146" text-anchor="end" class="scheme-text">Пароизоляция</text>');
    parts.push('<text x="118" y="162" text-anchor="end" class="scheme-text--soft">изнутри</text>');
    parts.push('<line x1="124" y1="142" x2="' + (studLeft - 5) + '" y2="150" class="scheme-leader"/>');

    // Ветрозащита снаружи.
    parts.push('<text x="' + labelX + '" y="150" class="scheme-text">Ветрозащита</text>');
    parts.push('<text x="' + labelX + '" y="166" class="scheme-text--soft">снаружи</text>');
    parts.push('<line x1="' + (labelX - 6) + '" y1="146" x2="' + (insRight + 5) +
      '" y2="150" class="scheme-leader"/>');

    // Контрбрусок перекрёстного утепления и вентзазора.
    parts.push('<text x="' + labelX + '" y="220" class="scheme-text">Контрбрусок ' +
      intFormat.format(data.crossTh) + "×" + intFormat.format(data.crossW) + " мм</text>");
    parts.push('<line x1="' + (labelX - 6) + '" y1="216" x2="' + (battenLeft + battenW) +
      '" y2="220" class="scheme-leader"/>');

    // Размер утеплителя стен под разрезом.
    const dimY = wallBottom + 26;
    parts.push('<line x1="' + insLeft + '" y1="' + dimY + '" x2="' + insRight + '" y2="' + dimY + '" class="scheme-dim"/>');
    parts.push('<line x1="' + insLeft + '" y1="' + (dimY - 5) + '" x2="' + insLeft + '" y2="' + (dimY + 5) + '" class="scheme-dim"/>');
    parts.push('<line x1="' + insRight + '" y1="' + (dimY - 5) + '" x2="' + insRight + '" y2="' + (dimY + 5) + '" class="scheme-dim"/>');
    parts.push('<text x="' + ((insLeft + insRight) / 2) + '" y="' + (dimY + 20) +
      '" text-anchor="middle" class="scheme-text">Утеплитель ' + intFormat.format(insTh) + " мм</text>");

    // Низ перекрытия: лага, утеплитель пола, плёнки и сетка от грызунов.
    const floorLeft = 120;
    const floorRight = 430;
    const floorTop = 364;
    const floorBottom = 412;
    const floorJoistW = 60;
    const floorInsRight = floorRight - floorJoistW;

    parts.push('<text x="' + floorLeft + '" y="348" class="scheme-text scheme-text--soft">Пол по лагам (разрез)</text>');
    parts.push('<line x1="' + (floorLeft - 6) + '" y1="' + (floorTop - 4) + '" x2="' + (floorRight + 6) +
      '" y2="' + (floorTop - 4) + '" class="scheme-vapor"/>');
    parts.push('<rect x="' + floorLeft + '" y="' + floorTop + '" width="' + (floorInsRight - floorLeft) +
      '" height="' + (floorBottom - floorTop) + '" class="scheme-ins"/>');
    parts.push('<rect x="' + floorInsRight + '" y="' + floorTop + '" width="' + floorJoistW +
      '" height="' + (floorBottom - floorTop) + '" class="scheme-stud"/>');
    for (let x = floorLeft + 10; x < floorInsRight - 14; x += 26) {
      parts.push('<line x1="' + x + '" y1="' + (floorTop + 4) + '" x2="' + (x + 12) +
        '" y2="' + (floorBottom - 4) + '" class="scheme-ins-line"/>');
    }
    parts.push('<line x1="' + (floorLeft - 6) + '" y1="' + (floorBottom + 6) + '" x2="' + (floorRight + 6) +
      '" y2="' + (floorBottom + 6) + '" class="scheme-wind"/>');
    parts.push('<line x1="' + floorLeft + '" y1="430" x2="' + floorRight + '" y2="430" class="scheme-mesh"/>');
    for (let x = floorLeft; x < floorRight; x += 12) {
      parts.push('<line x1="' + x + '" y1="426" x2="' + (x + 8) + '" y2="434" class="scheme-mesh"/>');
    }

    parts.push('<text x="' + ((floorLeft + floorInsRight) / 2) + '" y="' +
      ((floorTop + floorBottom) / 2 + 4) + '" text-anchor="middle" class="scheme-text">Утеплитель пола ' +
      intFormat.format(insulation.floorThickness) + " мм</text>");

    parts.push('<text x="104" y="' + (floorTop - 10) + '" text-anchor="end" class="scheme-text">Пароизоляция</text>');
    parts.push('<text x="104" y="' + (floorTop + 6) + '" text-anchor="end" class="scheme-text--soft">изнутри</text>');
    parts.push('<line x1="110" y1="' + (floorTop - 14) + '" x2="' + (floorLeft - 6) +
      '" y2="' + (floorTop - 4) + '" class="scheme-leader"/>');

    parts.push('<text x="104" y="' + (floorBottom - 4) + '" text-anchor="end" class="scheme-text">Ветрозащита</text>');
    parts.push('<text x="104" y="' + (floorBottom + 12) + '" text-anchor="end" class="scheme-text--soft">снизу</text>');
    parts.push('<line x1="110" y1="' + (floorBottom - 8) + '" x2="' + (floorLeft - 6) +
      '" y2="' + (floorBottom + 6) + '" class="scheme-leader"/>');

    parts.push('<text x="450" y="386" class="scheme-text">Лага ' + intFormat.format(data.joistTh) +
      "×" + intFormat.format(data.joistW) + " мм</text>");
    parts.push('<line x1="444" y1="382" x2="' + floorRight + '" y2="386" class="scheme-leader"/>');

    parts.push('<text x="450" y="424" class="scheme-text">Сетка от грызунов 6×6 мм</text>');
    parts.push('<text x="450" y="440" class="scheme-text--soft">по низу перекрытия</text>');
    parts.push('<line x1="444" y1="420" x2="' + floorRight + '" y2="430" class="scheme-leader"/>');

    return parts.join("");
  }

  function renderSchemes(data, insulation) {
    if (planSvg) {
      planSvg.innerHTML = buildPlanScheme(data);
    }
    if (planCaption) {
      const angles = data.contour.angles;
      const angleText = "Углы: наружных 90° — " + angles.outer +
        ", внутренних 270° — " + angles.inner +
        ", тупых (45°) — " + angles.obtuse + ".";
      planCaption.textContent = SHAPE_NAMES[data.shape] + ": габарит " +
        oneFormat.format(data.length) + " × " + oneFormat.format(data.width) + " м, " + angleText +
        (data.isExtension
          ? " Пристрой: стена примыкания " + oneFormat.format(data.jointLength) +
            " м вычтена из периметра стен, демпферный шов " + oneFormat.format(data.dampSeam) +
            " м, периметр с узлом стыка " + oneFormat.format(data.perimeterTotal) + " м."
          : " Замкнутый контур, периметр " + oneFormat.format(data.perimeterTotal) + " м.") +
        (data.has45 ? " Запас стен и утеплителя увеличен на 5 % из-за углов 45°." : "") +
        (data.contour.autoClosed ? " Контур не был замкнут — добавлен замыкающий участок." : "");
    }

    if (pieSvg) {
      pieSvg.innerHTML = buildPieScheme(data, insulation);
    }
    if (pieCaption) {
      pieCaption.textContent = wallLayerName(data.material) + " " + intFormat.format(data.wallTh) +
        "×" + intFormat.format(data.wallW) + " мм, утеплитель стен " +
        intFormat.format(insulation.wallThickness) + " мм, пароизоляция изнутри, ветрозащита снаружи, " +
        "контрбрусок " + intFormat.format(data.crossTh) + "×" + intFormat.format(data.crossW) +
        " мм, утеплитель пола " + intFormat.format(insulation.floorThickness) +
        " мм, сетка от грызунов по низу перекрытия.";
    }
  }

  function setSchemeTab(tab) {
    schemeTabs.forEach((button) => {
      const active = button.dataset.schemeTab === tab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });

    Object.keys(schemePanels).forEach((key) => {
      if (schemePanels[key]) {
        schemePanels[key].hidden = key !== tab;
      }
    });
  }

  function groupRow(title) {
    return '<tr class="bom-group"><td colspan="3">' + title + "</td></tr>";
  }

  function dataRow(name, note, value, strong) {
    return "<tr>" +
      "<td>" + name + "</td>" +
      '<td class="fasteners-note">' + note + "</td>" +
      '<td class="fasteners-num' + (strong ? " fasteners-num--strong" : "") + '">' + value + "</td>" +
      "</tr>";
  }

  function buildTableRows(data, insulation, films, fasteners) {
    const rows = [];

    rows.push(groupRow("Пиломатериал"));
    data.items.forEach((item) => {
      rows.push(dataRow(
        item.name,
        item.note + ", с запасом " + oneFormat.format(item.withWaste) + " м",
        intFormat.format(item.sticks) + " " + item.unit + " / " +
          decimalFormat.format(item.volumeWithWaste) + " м³",
        true
      ));
    });

    const lumberVolume = data.items.reduce((sum, item) => sum + item.volumeWithWaste, 0);
    const lumberSticks = data.items.reduce((sum, item) => sum + item.sticks, 0);
    rows.push(dataRow(
      "Итого пиломатериал",
      "Все типоразмеры с индивидуальным запасом на каждый узел",
      intFormat.format(lumberSticks) + " шт. / " + decimalFormat.format(lumberVolume) + " м³",
      true
    ));

    rows.push(groupRow("Утеплитель"));
    insulation.rows.forEach((row) => {
      rows.push(dataRow(
        row.name,
        row.note,
        oneFormat.format(row.area) + " м² / " + decimalFormat.format(row.volume) +
          " м³ / " + intFormat.format(row.packs) + " пачек"
      ));
    });
    rows.push(dataRow(
      "Итого утеплитель",
      "Пачка 0,36 м³",
      decimalFormat.format(insulation.volume) + " м³ / " + intFormat.format(insulation.packs) + " пачек",
      true
    ));

    rows.push(groupRow("Плёнки, сетка и скотч"));
    rows.push(dataRow(
      "Пароизоляция",
      "Стены и потолок, запас 15 % на нахлёсты, рулон 70 м²",
      oneFormat.format(films.vaporArea) + " м² / " + intFormat.format(films.vaporRolls) + " рулонов"
    ));
    rows.push(dataRow(
      "Ветро-влагозащитная мембрана",
      "Стены, запас 15 % на нахлёсты, рулон 70 м²",
      oneFormat.format(films.membraneArea) + " м² / " + intFormat.format(films.membraneRolls) + " рулонов"
    ));
    rows.push(dataRow(
      "Скотч для проклейки стыков",
      "Стыки по ширине рулона 1,5 м, ролик 25 м",
      intFormat.format(Math.ceil(films.tapeLength)) + " м / " + intFormat.format(films.tapeRolls) + " роликов"
    ));
    rows.push(dataRow(
      "Сетка от грызунов 6×6 мм",
      "Цокольное перекрытие с нахлёстом 10 %, оцинкованная сварная, рулон 1 × 15 м",
      oneFormat.format(films.meshArea) + " м² / " + intFormat.format(films.meshRolls) + " рулонов"
    ));

    rows.push(groupRow("Крепёж и металл"));
    rows.push(dataRow(
      "Опоры бруса",
      "По 2 шт. на каждую лагу пола и балку потолка",
      intFormat.format(fasteners.supports) + " шт."
    ));
    rows.push(dataRow(
      "Уголки металлические усиленные",
      "Узлы обвязки и стоек" + (data.isExtension ? " + узел примыкания пристроя" : ""),
      intFormat.format(fasteners.corners) + " шт."
    ));
    rows.push(dataRow(
      "Гвозди 90 мм",
      "Обрешётка вентзазора и перекрёстные перемычки, 4 шт. на 0,6 м",
      intFormat.format(fasteners.nails90) + " шт. / " + decimalFormat.format(fasteners.nails90 * 0.005) + " кг"
    ));
    rows.push(dataRow(
      "Гвозди 120 мм",
      "Стойки, лаги, балки и хедеры, 8 шт. на элемент",
      intFormat.format(fasteners.nails120) + " шт. / " + decimalFormat.format(fasteners.nails120 * 0.005) + " кг"
    ));
    rows.push(dataRow(
      "Конструкционные саморезы",
      "Узлы примыкания и хедеры, ≈ 0,05 кг на саморез",
      intFormat.format(fasteners.screws) + " шт. / " + decimalFormat.format(fasteners.screwsKg) + " кг"
    ));

    if (data.isExtension) {
      rows.push(dataRow(
        "Анкеры крепёжные",
        "Крепление доски примыкания к основному дому, 2 шт. на узел",
        intFormat.format(fasteners.anchors) + " шт."
      ));
    }

    return { rows, lumberVolume, lumberSticks };
  }

  function calculate() {
    const data = collectTimber();
    const insulation = collectInsulation(data);
    const films = collectFilms(data);
    const fasteners = collectFasteners(data);
    const table = buildTableRows(data, insulation, films, fasteners);

    renderSchemes(data, insulation);

    tableBody.innerHTML = table.rows.join("");
    tableTotal.textContent = decimalFormat.format(table.lumberVolume) + " м³";

    totalLumberOutput.textContent = decimalFormat.format(table.lumberVolume) + " м³";
    totalSticksOutput.textContent = intFormat.format(table.lumberSticks) + " шт.";
    insulationTotalOutput.textContent = decimalFormat.format(insulation.volume) + " м³";
    insulationPacksOutput.textContent = intFormat.format(insulation.packs) + " шт.";
    vaporTotalOutput.textContent = intFormat.format(Math.ceil(films.vaporArea)) + " м²";
    membraneTotalOutput.textContent = intFormat.format(Math.ceil(films.membraneArea)) + " м²";
    meshTotalOutput.textContent = intFormat.format(Math.ceil(films.meshArea)) + " м²";
    fastenersTotalOutput.textContent =
      intFormat.format(fasteners.screws) + " саморезов (" + decimalFormat.format(fasteners.screwsKg) + " кг), " +
      intFormat.format(fasteners.corners) + " уголков" +
      (data.isExtension ? ", " + intFormat.format(fasteners.anchors) + " анкеров" : "");

    const angles = data.contour.angles;
    const angleText = "углы: наружных 90° — " + angles.outer +
      ", внутренних 270° — " + angles.inner +
      ", тупых (45°) — " + angles.obtuse +
      (data.has45 ? " (запас стен и утеплителя +5 %)" : "");
    const modeText = data.isExtension
      ? "Пристрой, форма «" + SHAPE_NAMES[data.shape].toLowerCase() + "»: стена примыкания " +
        oneFormat.format(data.jointLength) + " м вычтена из периметра, периметр стен " +
        oneFormat.format(data.perimeter) + " м, узел стыка " + oneFormat.format(data.jointLength) +
        " м, демпферный шов " + oneFormat.format(data.dampSeam) + " м; " + angleText
      : "Отдельный дом, форма «" + SHAPE_NAMES[data.shape].toLowerCase() + "»: периметр " +
        oneFormat.format(data.perimeter) + " м; " + angleText;
    const materialText = data.material === "frame"
      ? "каркасные стойки " + intFormat.format(data.studsCount) + " шт. (включая угловые " +
        intFormat.format(data.cornerStuds) + " шт., " +
        (data.tech === "canadian" ? "канадская схема: двойная обвязка + хедеры" : "финская схема: одинарная обвязка + врезной ригель") + ")"
      : data.material === "timber"
        ? intFormat.format(data.rows) + " рядов бруса"
        : intFormat.format(data.rows) + " рядов блоков";

    const recommendation = modeText + ". " + materialText +
      ". Пиломатериал с запасом по каждому узлу — " +
      decimalFormat.format(table.lumberVolume) + " м³ (" + intFormat.format(table.lumberSticks) +
      " хлыстов). Утеплитель — " + decimalFormat.format(insulation.volume) + " м³, " +
      intFormat.format(insulation.packs) + " пачек. Плёнки: " +
      intFormat.format(films.vaporRolls) + " и " + intFormat.format(films.membraneRolls) +
      " рулонов, сетка — " + intFormat.format(films.meshRolls) + " рулонов. " +
      "Крепёж: " + decimalFormat.format(fasteners.nailsKg + fasteners.screwsKg) + " кг гвоздей и саморезов.";
    recommendationOutput.textContent = recommendation;

    lastResult = {
      data,
      insulation,
      films,
      fasteners,
      lumberVolume: table.lumberVolume,
      lumberSticks: table.lumberSticks,
      recommendation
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

  function buildEstimateText(result) {
    const data = result.data;
    const insulation = result.insulation;
    const films = result.films;
    const fasteners = result.fasteners;
    const lines = [];

    lines.push("МастерРасчёт — ведомость материалов");
    lines.push(data.isExtension
      ? "Режим: пристрой к дому (3 стены + узел стыка)"
      : "Режим: отдельный дом (4 стены)");
    lines.push("Материал стен: " + (data.material === "frame"
      ? "каркас (" + (data.tech === "canadian"
        ? "канадская схема: двойная верхняя обвязка + хедеры"
        : "финская схема: одинарная верхняя обвязка + врезной ригель") + ")"
      : data.material === "timber" ? "брус" : "газобетон / блок"));
    lines.push("Форма коробки: " + SHAPE_NAMES[data.shape]);
    lines.push("Углы: наружных 90° — " + data.contour.angles.outer +
      ", внутренних 270° — " + data.contour.angles.inner +
      ", тупых (45°) — " + data.contour.angles.obtuse +
      (data.has45 ? " (запас стен и утеплителя +5 %)" : ""));
    lines.push("Габариты: " + oneFormat.format(data.length) + " × " + oneFormat.format(data.width) +
      " м, высота стен " + oneFormat.format(data.height) + " м");
    lines.push("Площадь пола: " + oneFormat.format(data.floorArea) + " м²");
    lines.push("Периметр стен: " + oneFormat.format(data.perimeter) +
      " м, полный контур: " + oneFormat.format(data.perimeterTotal) + " м");
    if (data.isExtension) {
      lines.push("Узел стыка: " + oneFormat.format(data.jointLength) +
        " м, демпферный шов: " + oneFormat.format(data.dampSeam) + " м");
    }
    lines.push("Хлыст: " + oneFormat.format(data.stick) + " м, запас на подрезку — по каждому узлу отдельно");
    lines.push("");
    lines.push("Пиломатериал:");

    data.items.forEach((item) => {
      lines.push("- " + item.name + ": " + intFormat.format(item.sticks) + " " + item.unit +
        ", " + decimalFormat.format(item.volumeWithWaste) + " м³");
    });

    lines.push("Итого пиломатериал: " + decimalFormat.format(result.lumberVolume) + " м³, " +
      intFormat.format(result.lumberSticks) + " шт.");
    lines.push("");
    lines.push("Утеплитель:");
    insulation.rows.forEach((row) => {
      lines.push("- " + row.name + ": " + oneFormat.format(row.area) + " м², " +
        decimalFormat.format(row.volume) + " м³, " + intFormat.format(row.packs) + " пачек");
    });
    lines.push("Итого утеплитель: " + decimalFormat.format(insulation.volume) + " м³, " +
      intFormat.format(insulation.packs) + " пачек");
    lines.push("");
    lines.push("Пароизоляция: " + oneFormat.format(films.vaporArea) + " м², " +
      intFormat.format(films.vaporRolls) + " рулонов");
    lines.push("Мембрана: " + oneFormat.format(films.membraneArea) + " м², " +
      intFormat.format(films.membraneRolls) + " рулонов");
    lines.push("Скотч: " + intFormat.format(Math.ceil(films.tapeLength)) + " м, " +
      intFormat.format(films.tapeRolls) + " роликов");
    lines.push("Сетка от грызунов: " + oneFormat.format(films.meshArea) + " м², " +
      intFormat.format(films.meshRolls) + " рулонов");
    lines.push("");
    lines.push("Крепёж:");
    lines.push("- Опоры бруса: " + intFormat.format(fasteners.supports) + " шт.");
    lines.push("- Уголки усиленные: " + intFormat.format(fasteners.corners) + " шт.");
    lines.push("- Гвозди 90 мм: " + intFormat.format(fasteners.nails90) + " шт. / " +
      decimalFormat.format(fasteners.nails90 * 0.005) + " кг");
    lines.push("- Гвозди 120 мм: " + intFormat.format(fasteners.nails120) + " шт. / " +
      decimalFormat.format(fasteners.nails120 * 0.005) + " кг");
    lines.push("- Саморезы конструкционные: " + intFormat.format(fasteners.screws) + " шт. / " +
      decimalFormat.format(fasteners.screwsKg) + " кг");
    if (data.isExtension) {
      lines.push("- Анкеры: " + intFormat.format(fasteners.anchors) + " шт.");
    }
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Сечения, шаг и крепёж проверяйте по нагрузке и проекту.");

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

    document.addEventListener("input", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) {
        syncMode(false);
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

    // Участки свободного контура: по умолчанию прямоугольник 6 × 4 м.
    if (polygonRows) {
      if (!polygonRows.children.length) {
        [[0, 6, true], [90, 4, false], [180, 6, false], [270, 4, false]].forEach((row) => {
          polygonRows.appendChild(createPolygonRow(row[0], row[1], row[2]));
        });
      }
      if (polygonAddButton) {
        polygonAddButton.addEventListener("click", () => {
          polygonRows.appendChild(createPolygonRow(90, 2, false));
          calculate();
        });
      }
      polygonRows.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
          return;
        }
        const removeButton = target.closest(".polygon-remove");
        if (!removeButton) {
          return;
        }
        if (polygonRows.children.length <= 3) {
          showToast("Минимум 3 участка контура");
          return;
        }
        removeButton.parentElement.remove();
        calculate();
      });
    }

    copyButton.addEventListener("click", copyEstimate);

    // Переключение вкладок схемы: значения полей не изменяются.
    schemeTabs.forEach((button) => {
      button.addEventListener("click", () => {
        setSchemeTab(button.dataset.schemeTab);
      });
    });

    syncMode(false);
    calculate();
  }

  initialize();
})();
