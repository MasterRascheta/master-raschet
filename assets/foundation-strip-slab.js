(function () {
  "use strict";

  var STORAGE_KEY = "masterraschet:foundation-strip-slab:v1";
  var EPS = 1e-7;
  var REBAR_KG = { "12": 0.888, "14": 1.208, "8": 0.395 };
  var EPS_SHEETS = {
    "580x1180": { w: 0.58, h: 1.18, area: 0.6844, label: "580×1180 мм" },
    "600x1200": { w: 0.6, h: 1.2, area: 0.72, label: "600×1200 мм" }
  };
  var EPS_COLORS = ["#6baed6", "#41ae76", "#fdae6b", "#9e9ac8", "#e6550d", "#74c476"];
  var TYPE_LABELS = { mzlf: "МЗЛФ", deep: "Заглублённая лента", slab: "Монолитная плита / УШП" };
  var MODE_LABELS = { house: "Отдельный дом", extension: "Пристрой" };
  var SHAPE_LABELS = { rect: "Прямоугольник", l: "Г-образная", u: "П-образная", free: "Свободный контур" };
  var DIRECTIONS = [
    { value: "R", label: "Вправо →", dx: 1, dy: 0, diagonal: false },
    { value: "D", label: "Вниз ↓", dx: 0, dy: 1, diagonal: false },
    { value: "L", label: "Влево ←", dx: -1, dy: 0, diagonal: false },
    { value: "U", label: "Вверх ↑", dx: 0, dy: -1, diagonal: false },
    { value: "RD", label: "Вправо-вниз ↘ 45°", dx: 1 / Math.SQRT2, dy: 1 / Math.SQRT2, diagonal: true },
    { value: "LD", label: "Влево-вниз ↙ 45°", dx: -1 / Math.SQRT2, dy: 1 / Math.SQRT2, diagonal: true },
    { value: "LU", label: "Влево-вверх ↖ 45°", dx: -1 / Math.SQRT2, dy: -1 / Math.SQRT2, diagonal: true },
    { value: "RU", label: "Вправо-вверх ↗ 45°", dx: 1 / Math.SQRT2, dy: -1 / Math.SQRT2, diagonal: true }
  ];
  var DIRECTION_MAP = {};
  var i;
  for (i = 0; i < DIRECTIONS.length; i += 1) {
    DIRECTION_MAP[DIRECTIONS[i].value] = DIRECTIONS[i];
  }

  var DEFAULTS = {
    foundationType: "mzlf",
    foundationMode: "house",
    foundationShape: "rect",
    geoA: 10,
    geoB: 8,
    geoC: 5,
    geoD: 4,
    segments: [
      { direction: "R", length: 10 },
      { direction: "D", length: 8 },
      { direction: "L", length: 10 },
      { direction: "U", length: 8 }
    ],
    concreteGrade: "M250",
    stripWidth: 0.4,
    stripHeight: 0.6,
    cushionThickness: 0.3,
    baseOverhang: 0.1,
    rebarDiameter: "12",
    stockLength: "11.7",
    longBars: 4,
    clampSpacing: 0.3,
    slabMeshes: "1",
    meshSpacing: 0.2,
    cover: 0.04,
    epsSheetThickness: "50",
    epsSheetSize: "600x1200",
    adhesiveRate: 0.35,
    dowelRate: 5,
    epsBaseEnabled: true,
    epsBaseThickness: 100,
    epsPlinthEnabled: true,
    epsPlinthThickness: 50,
    epsApronEnabled: true,
    epsApronThickness: 50,
    apronWidth: 1
  };

  var SIMPLE_IDS = [
    "geoA", "geoB", "geoC", "geoD", "concreteGrade", "stripWidth", "stripHeight",
    "cushionThickness", "baseOverhang", "rebarDiameter", "stockLength", "longBars",
    "clampSpacing", "slabMeshes", "meshSpacing", "cover", "epsSheetThickness",
    "epsSheetSize", "adhesiveRate", "dowelRate", "epsBaseThickness",
    "epsPlinthThickness", "epsApronThickness", "apronWidth"
  ];
  var CHECK_IDS = ["epsBaseEnabled", "epsPlinthEnabled", "epsApronEnabled"];
  var RESULT_TEXT_IDS = [
    "resultConcrete", "resultConcreteNote", "resultCushion", "resultCushionNote",
    "resultFormwork", "resultFormworkNote", "resultRebarMain", "resultRebarMainNote",
    "resultRebarSecondary", "resultRebarSecondaryNote", "resultWire", "resultWireNote",
    "resultEpsSheets", "resultEpsNote", "resultAdhesive", "resultAdhesiveNote",
    "resultDowels", "resultDowelsNote", "epsBaseArea", "epsPlinthArea", "epsApronArea"
  ];

  var els = {};
  var calcMain = null;
  var toastTimer = null;
  var lastState = null;
  var lastGeo = null;
  var lastResult = null;

  function byId(id) {
    if (!els[id]) {
      els[id] = document.getElementById(id);
    }
    return els[id];
  }

  function esc(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseNumber(value) {
    if (value === null || value === undefined) {
      return NaN;
    }
    var text = String(value).trim().replace(",", ".");
    if (text === "") {
      return NaN;
    }
    var number = parseFloat(text);
    return isFinite(number) ? number : NaN;
  }

  function safeCeil(value) {
    return Math.ceil(Number(value.toPrecision(12)));
  }

  function clamp(value, min, max) {
    if (!isFinite(value)) {
      return min;
    }
    if (value < min) {
      return min;
    }
    if (value > max) {
      return max;
    }
    return value;
  }

  function formatNumber(value, digits) {
    if (!isFinite(value)) {
      return "—";
    }
    var number = Number(value);
    try {
      return number.toLocaleString("ru-RU", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      });
    } catch (error) {
      return number.toFixed(digits).replace(".", ",");
    }
  }

  function ceilCount(value) {
    return safeCeil(value);
  }

  function formatStock(value) {
    var rounded = Math.round(value * 10) / 10;
    return formatNumber(rounded, rounded % 1 === 0 ? 0 : 1);
  }

  function stateNumber(state, key, min, max, fallback) {
    var value = parseNumber(state[key]);
    if (!isFinite(value)) {
      value = fallback;
    }
    return clamp(value, min, max);
  }

  function getRadio(name) {
    var inputs = document.getElementsByName(name);
    var fallback = name === "foundationType" ? DEFAULTS.foundationType :
      (name === "foundationMode" ? DEFAULTS.foundationMode : DEFAULTS.foundationShape);
    for (var i = 0; i < inputs.length; i += 1) {
      if (inputs[i].checked) {
        return inputs[i].value;
      }
    }
    return fallback;
  }

  function setRadio(name, value) {
    var inputs = document.getElementsByName(name);
    for (var i = 0; i < inputs.length; i += 1) {
      inputs[i].checked = inputs[i].value === value;
    }
  }

  function matches(element, selector) {
    if (!element || element.nodeType !== 1) {
      return false;
    }
    var matcher = element.matches || element.msMatchesSelector || element.webkitMatchesSelector;
    return matcher ? matcher.call(element, selector) : false;
  }

  function closestMatch(element, selector) {
    var current = element;
    while (current && current !== document) {
      if (matches(current, selector)) {
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }

  function showToast(message) {
    var toast = byId("toast");
    if (!toast) {
      return;
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2400);
  }

  function createSegmentRow(segment, index) {
    var row = document.createElement("tr");
    row.className = "segment-row";

    var indexCell = document.createElement("td");
    indexCell.className = "segments-col-index";
    var indexText = document.createElement("span");
    indexText.className = "segment-index";
    indexText.textContent = String(index + 1);
    indexCell.appendChild(indexText);

    var directionCell = document.createElement("td");
    var select = document.createElement("select");
    select.className = "segment-direction";
    for (var i = 0; i < DIRECTIONS.length; i += 1) {
      var option = document.createElement("option");
      option.value = DIRECTIONS[i].value;
      option.textContent = DIRECTIONS[i].label;
      select.appendChild(option);
    }
    select.value = DIRECTION_MAP[segment.direction] ? segment.direction : "R";
    directionCell.appendChild(select);

    var lengthCell = document.createElement("td");
    var suffix = document.createElement("div");
    suffix.className = "input-suffix";
    var input = document.createElement("input");
    input.className = "segment-length";
    input.type = "number";
    input.min = "0.05";
    input.max = "200";
    input.step = "0.01";
    input.value = String(segment.length === undefined ? 1 : segment.length);
    input.setAttribute("data-min", "0.05");
    input.setAttribute("data-max", "200");
    input.setAttribute("data-default", "1");
    input.setAttribute("data-round", "0.01");
    suffix.appendChild(input);
    var suffixText = document.createElement("span");
    suffixText.textContent = "м";
    suffix.appendChild(suffixText);
    lengthCell.appendChild(suffix);

    var actionCell = document.createElement("td");
    actionCell.className = "segments-col-action";
    var removeButton = document.createElement("button");
    removeButton.className = "btn-remove";
    removeButton.type = "button";
    removeButton.setAttribute("data-remove-segment", String(index + 1));
    removeButton.textContent = "×";
    actionCell.appendChild(removeButton);

    row.appendChild(indexCell);
    row.appendChild(directionCell);
    row.appendChild(lengthCell);
    row.appendChild(actionCell);
    return row;
  }

  function renumberSegments() {
    var rows = byId("segmentsBody").querySelectorAll("tr");
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i];
      var indexText = row.querySelector(".segment-index");
      var select = row.querySelector(".segment-direction");
      var input = row.querySelector(".segment-length");
      var removeButton = row.querySelector("[data-remove-segment]");
      if (indexText) {
        indexText.textContent = String(i + 1);
      }
      if (select) {
        select.setAttribute("aria-label", "Направление участка " + (i + 1));
      }
      if (input) {
        input.setAttribute("aria-label", "Длина участка " + (i + 1));
      }
      if (removeButton) {
        removeButton.setAttribute("data-remove-segment", String(i + 1));
        removeButton.setAttribute("aria-label", "Удалить участок " + (i + 1));
        removeButton.disabled = rows.length <= 3;
      }
    }
  }

  function renderSegments(segments) {
    var body = byId("segmentsBody");
    body.innerHTML = "";
    if (!segments || !segments.length) {
      segments = DEFAULTS.segments;
    }
    for (var i = 0; i < segments.length; i += 1) {
      body.appendChild(createSegmentRow(segments[i] || {}, i));
    }
    renumberSegments();
  }

  function readSegments() {
    var rows = byId("segmentsBody").querySelectorAll("tr");
    var segments = [];
    for (var i = 0; i < rows.length; i += 1) {
      var select = rows[i].querySelector(".segment-direction");
      var input = rows[i].querySelector(".segment-length");
      segments.push({
        direction: select ? select.value : "R",
        length: input ? input.value : "1"
      });
    }
    return segments;
  }

  function collectState() {
    var state = {
      foundationType: getRadio("foundationType"),
      foundationMode: getRadio("foundationMode"),
      foundationShape: getRadio("foundationShape"),
      segments: readSegments()
    };
    for (var i = 0; i < SIMPLE_IDS.length; i += 1) {
      var el = byId(SIMPLE_IDS[i]);
      if (el) {
        state[SIMPLE_IDS[i]] = el.value;
      }
    }
    for (var j = 0; j < CHECK_IDS.length; j += 1) {
      var check = byId(CHECK_IDS[j]);
      if (check) {
        state[CHECK_IDS[j]] = !!check.checked;
      }
    }
    return state;
  }

  function applyState(state) {
    if (!state || typeof state !== "object") {
      state = DEFAULTS;
    }
    setRadio("foundationType", state.foundationType || DEFAULTS.foundationType);
    setRadio("foundationMode", state.foundationMode || DEFAULTS.foundationMode);
    setRadio("foundationShape", state.foundationShape || DEFAULTS.foundationShape);

    for (var i = 0; i < SIMPLE_IDS.length; i += 1) {
      var id = SIMPLE_IDS[i];
      var el = byId(id);
      if (el && state[id] !== undefined && state[id] !== null) {
        el.value = String(state[id]);
      }
    }
    for (var j = 0; j < CHECK_IDS.length; j += 1) {
      var check = byId(CHECK_IDS[j]);
      if (check && state[CHECK_IDS[j]] !== undefined) {
        check.checked = !!state[CHECK_IDS[j]];
      }
    }
    renderSegments(state.segments && state.segments.length ? state.segments : DEFAULTS.segments);
    syncUI();
    update();
  }

  function normalizeField(el) {
    if (!el || el.type !== "number") {
      return;
    }
    var id = el.id;
    var min = parseNumber(el.getAttribute("data-min"));
    var max = parseNumber(el.getAttribute("data-max"));
    var fallback = parseNumber(el.getAttribute("data-default"));
    var round = parseNumber(el.getAttribute("data-round"));
    if (!isFinite(min)) {
      min = 0;
    }
    if (!isFinite(max)) {
      max = 100000;
    }
    if (!isFinite(fallback)) {
      fallback = min;
    }
    if (!isFinite(round) || round <= 0) {
      round = 0.01;
    }

    if (id === "geoC" || id === "geoD") {
      var geoA = clamp(parseNumber(byId("geoA").value), 0.5, 200);
      var geoB = clamp(parseNumber(byId("geoB").value), 0.5, 200);
      var limit = (id === "geoC" ? geoA : geoB) - 0.1;
      max = Math.max(0.1, limit);
    }
    if (id === "epsBaseThickness" || id === "epsPlinthThickness" || id === "epsApronThickness") {
      min = clamp(parseNumber(byId("epsSheetThickness").value), 20, 100);
      if (!isFinite(min) || min <= 0) {
        min = 50;
      }
    }

    var raw = parseNumber(el.value);
    var value = isFinite(raw) ? raw : fallback;
    value = clamp(value, min, max);
    value = Math.round(value / round) * round;
    var decimals = round >= 1 ? 0 : (round >= 0.01 ? 2 : 3);
    el.value = String(Number(value.toFixed(decimals)));
  }

  function syncUI() {
    var type = getRadio("foundationType");
    var mode = getRadio("foundationMode");
    var shape = getRadio("foundationShape");
    var isSlab = type === "slab";
    var options = calcMain.querySelectorAll(".mode-switch__option");
    for (var i = 0; i < options.length; i += 1) {
      var input = options[i].querySelector("input");
      if (input) {
        options[i].classList.toggle("is-active", !!input.checked);
      }
    }

    if (isSlab) {
      byId("typeHint").textContent = "Монолитная плита / УШП: считаем площадь и объём плиты, её наружный периметр, опалубку по торцу и одну или две арматурные сетки.";
      byId("stripHeightLabel").textContent = "Толщина плиты, м";
      byId("stripWidthField").hidden = true;
      byId("longBarsField").hidden = true;
      byId("clampSpacingField").hidden = true;
      byId("slabMeshesField").hidden = false;
      byId("meshSpacingField").hidden = false;
      byId("epsBaseName").textContent = "Под плитой / УШП";
      byId("epsBaseNote").textContent = "Горизонтальный слой под плитой по всей площади с выступом за периметр.";
      byId("epsPlinthNote").textContent = "Торец плиты по наружному периметру; только эта зона крепится дюбелями.";
    } else {
      byId("typeHint").textContent = type === "deep"
        ? "Заглублённая лента: увеличенное сечение и глубина заложения. Считаются длина ленты, высота сечения, опалубка с двух сторон, продольная арматура и хомуты."
        : "МЗЛФ: малозаглублённая лента под ростверк или цоколь. Для неё считаются длина ленты, высота сечения, опалубка с двух сторон и продольная арматура с хомутами.";
      byId("stripHeightLabel").textContent = "Высота ленты, м";
      byId("stripWidthField").hidden = false;
      byId("longBarsField").hidden = false;
      byId("clampSpacingField").hidden = false;
      byId("slabMeshesField").hidden = true;
      byId("meshSpacingField").hidden = true;
      byId("epsBaseName").textContent = "Под подошвой ленты";
      byId("epsBaseNote").textContent = "Горизонтальный слой под бетоном по всей площади подошвы.";
      byId("epsPlinthNote").textContent = "Вертикальные грани по наружному периметру; только эта зона крепится дюбелями.";
    }

    byId("modeHint").textContent = mode === "extension"
      ? "Пристрой: замыкающая сторона считается линией примыкания к существующему дому, исключается из длины ленты и наружного периметра плиты, а по ней показывается деформационный шов."
      : "Отдельный дом: контур замкнут по всему периметру. Свободный контур замыкается автоматически от последней точки к первой.";

    var showCutout = shape === "l" || shape === "u";
    byId("geoFieldA").hidden = shape === "free";
    byId("geoFieldB").hidden = shape === "free";
    byId("geoFieldC").hidden = !showCutout;
    byId("geoFieldD").hidden = !showCutout;
    byId("segmentsBlock").hidden = shape !== "free";

    if (shape === "rect") {
      byId("geoALabel").textContent = "Длина, м";
      byId("geoBLabel").textContent = "Ширина, м";
      byId("geoHint").textContent = "Прямоугольник: задайте длину и ширину по наружным граням фундамента.";
    } else if (shape === "l") {
      byId("geoALabel").textContent = "Общая длина A, м";
      byId("geoBLabel").textContent = "Общая ширина B, м";
      byId("geoCLabel").textContent = "Вырез по длине C, м";
      byId("geoDLabel").textContent = "Вырез по ширине D, м";
      byId("geoHint").textContent = "Г-образный контур: A×B — общий габарит, C×D — вырез в правом верхнем углу. Должно выполняться C < A и D < B.";
    } else if (shape === "u") {
      byId("geoALabel").textContent = "Общая длина A, м";
      byId("geoBLabel").textContent = "Общая ширина B, м";
      byId("geoCLabel").textContent = "Ширина ниши C, м";
      byId("geoDLabel").textContent = "Глубина ниши D, м";
      byId("geoHint").textContent = "П-образный контур: A×B — общий габарит, ниша шириной C и глубиной D расположена сверху по центру. Должно выполняться C < A и D < B.";
    } else {
      byId("geoHint").textContent = "Свободный контур: участки задаются по порядку. Для дома последняя точка автоматически соединяется с первой; для пристроя вводите только наружные участки.";
    }

    if (shape === "l" || shape === "u") {
      var geoA = clamp(parseNumber(byId("geoA").value), 0.5, 200);
      var geoB = clamp(parseNumber(byId("geoB").value), 0.5, 200);
      byId("geoC").max = String(Math.max(0.1, geoA - 0.1).toFixed(2));
      byId("geoD").max = String(Math.max(0.1, geoB - 0.1).toFixed(2));
    } else {
      byId("geoC").max = "199.9";
      byId("geoD").max = "199.9";
    }

    var sheetThickness = clamp(parseNumber(byId("epsSheetThickness").value), 20, 100);
    var thicknessIds = ["epsBaseThickness", "epsPlinthThickness", "epsApronThickness"];
    for (var j = 0; j < thicknessIds.length; j += 1) {
      byId(thicknessIds[j]).min = String(sheetThickness);
    }
    byId("epsBaseThickness").disabled = !byId("epsBaseEnabled").checked;
    byId("epsPlinthThickness").disabled = !byId("epsPlinthEnabled").checked;
    byId("epsApronThickness").disabled = !byId("epsApronEnabled").checked;
  }

  function signedArea2(points) {
    var sum = 0;
    for (var i = 0; i < points.length; i += 1) {
      var p = points[i];
      var q = points[(i + 1) % points.length];
      sum += p.x * q.y - q.x * p.y;
    }
    return sum;
  }

  function edgeLength(a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function buildEdges(points, closed) {
    var edges = [];
    var last = closed ? points.length : points.length - 1;
    for (var i = 0; i < last; i += 1) {
      var a = points[i];
      var b = points[(i + 1) % points.length];
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      edges.push({ a: a, b: b, dx: dx, dy: dy, len: Math.sqrt(dx * dx + dy * dy), index: i });
    }
    return edges;
  }

  function sumEdges(edges) {
    var sum = 0;
    for (var i = 0; i < edges.length; i += 1) {
      sum += edges[i].len;
    }
    return sum;
  }

  function orient(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }

  function onSegment(a, b, p) {
    return Math.min(a.x, b.x) - EPS <= p.x && p.x <= Math.max(a.x, b.x) + EPS &&
      Math.min(a.y, b.y) - EPS <= p.y && p.y <= Math.max(a.y, b.y) + EPS;
  }

  function segmentsIntersect(a, b, c, d) {
    var o1 = orient(a, b, c);
    var o2 = orient(a, b, d);
    var o3 = orient(c, d, a);
    var o4 = orient(c, d, b);
    if (((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
      ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))) {
      return true;
    }
    if (Math.abs(o1) <= EPS && onSegment(a, b, c)) {
      return true;
    }
    if (Math.abs(o2) <= EPS && onSegment(a, b, d)) {
      return true;
    }
    if (Math.abs(o3) <= EPS && onSegment(c, d, a)) {
      return true;
    }
    if (Math.abs(o4) <= EPS && onSegment(c, d, b)) {
      return true;
    }
    return false;
  }

  function selfIntersects(edges, closed) {
    for (var i = 0; i < edges.length; i += 1) {
      for (var j = i + 1; j < edges.length; j += 1) {
        if (j === i + 1) {
          continue;
        }
        if (closed && i === 0 && j === edges.length - 1) {
          continue;
        }
        if (segmentsIntersect(edges[i].a, edges[i].b, edges[j].a, edges[j].b)) {
          return true;
        }
      }
    }
    return false;
  }

  function cornerSums(points) {
    var count = points.length;
    var area2 = signedArea2(points);
    var sign = area2 >= 0 ? 1 : -1;
    var all = 0;
    var open = 0;

    function turnCoefficient(prev, current, next) {
      var e1x = current.x - prev.x;
      var e1y = current.y - prev.y;
      var e2x = next.x - current.x;
      var e2y = next.y - current.y;
      var len1 = Math.sqrt(e1x * e1x + e1y * e1y);
      var len2 = Math.sqrt(e2x * e2x + e2y * e2y);
      if (len1 < EPS || len2 < EPS) {
        return 0;
      }
      var turn = Math.atan2(e1x * e2y - e1y * e2x, e1x * e2x + e1y * e2y);
      return sign * Math.tan(turn / 2);
    }

    for (var i = 0; i < count; i += 1) {
      all += turnCoefficient(points[(i - 1 + count) % count], points[i], points[(i + 1) % count]);
    }
    for (var j = 1; j < count - 1; j += 1) {
      open += turnCoefficient(points[j - 1], points[j], points[j + 1]);
    }
    return { all: all, open: open };
  }

  function buildGeometry(state) {
    var type = state.foundationType;
    var mode = state.foundationMode;
    var shape = state.foundationShape;
    var errors = [];
    var warnings = [];
    var points = [];
    var autoClosingLength = 0;

    var geoA = stateNumber(state, "geoA", 0.5, 200, 10);
    var geoB = stateNumber(state, "geoB", 0.5, 200, 8);
    var geoC = clamp(stateNumber(state, "geoC", 0.1, Math.max(0.1, geoA - 0.1), 5), 0.1, Math.max(0.1, geoA - 0.1));
    var geoD = clamp(stateNumber(state, "geoD", 0.1, Math.max(0.1, geoB - 0.1), 4), 0.1, Math.max(0.1, geoB - 0.1));

    if (shape === "rect") {
      points = [
        { x: 0, y: 0 },
        { x: geoA, y: 0 },
        { x: geoA, y: geoB },
        { x: 0, y: geoB }
      ];
    } else if (shape === "l") {
      points = [
        { x: 0, y: 0 },
        { x: geoA, y: 0 },
        { x: geoA, y: geoB - geoD },
        { x: geoA - geoC, y: geoB - geoD },
        { x: geoA - geoC, y: geoB },
        { x: 0, y: geoB }
      ];
    } else if (shape === "u") {
      points = [
        { x: 0, y: 0 },
        { x: geoA, y: 0 },
        { x: geoA, y: geoB },
        { x: (geoA + geoC) / 2, y: geoB },
        { x: (geoA + geoC) / 2, y: geoB - geoD },
        { x: (geoA - geoC) / 2, y: geoB - geoD },
        { x: (geoA - geoC) / 2, y: geoB },
        { x: 0, y: geoB }
      ];
    } else {
      var segments = state.segments || [];
      if (segments.length < 3) {
        errors.push("Для свободного контура задайте минимум 3 участка.");
      }
      points.push({ x: 0, y: 0 });
      var invalidSegment = false;
      for (var i = 0; i < segments.length; i += 1) {
        var segment = segments[i] || {};
        var direction = DIRECTION_MAP[segment.direction] || DIRECTION_MAP.R;
        var length = parseNumber(segment.length);
        if (!isFinite(length) || length < 0.05) {
          invalidSegment = true;
          length = 1;
        }
        length = clamp(length, 0.05, 200);
        var last = points[points.length - 1];
        points.push({ x: last.x + direction.dx * length, y: last.y + direction.dy * length });
      }
      if (invalidSegment) {
        errors.push("Длина каждого участка свободного контура должна быть не менее 0,05 м.");
      }
      if (mode !== "extension" && points.length > 1) {
        var first = points[0];
        var lastPoint = points[points.length - 1];
        autoClosingLength = edgeLength(first, lastPoint);
        if (autoClosingLength < 0.01 && points.length > 2) {
          points.pop();
        } else if (autoClosingLength >= 0.01) {
          warnings.push("Свободный контур замкнут автоматически: добавлен замыкающий участок " + formatNumber(autoClosingLength, 2) + " м.");
        }
      }
    }

    var edgesAll = buildEdges(points, true);
    var edgesOpen = edgesAll.slice(0, Math.max(0, edgesAll.length - 1));
    var stripOpen = type !== "slab" && mode === "extension";
    var activeEdges = stripOpen ? edgesOpen : edgesAll;
    var outerEdges = mode === "extension" ? edgesOpen : edgesAll;
    var jointEdge = mode === "extension" ? edgesAll[edgesAll.length - 1] : null;
    var jointLength = jointEdge ? jointEdge.len : 0;
    var area2 = signedArea2(points);
    var area = Math.abs(area2) / 2;
    var corners = cornerSums(points);
    var perimeterAll = sumEdges(edgesAll);
    var perimeterOpen = sumEdges(edgesOpen);
    var activeLength = stripOpen ? perimeterOpen : perimeterAll;
    var outerPerimeter = sumEdges(outerEdges);
    var bbox = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    for (var p = 0; p < points.length; p += 1) {
      if (p === 0) {
        bbox = { minX: points[p].x, maxX: points[p].x, minY: points[p].y, maxY: points[p].y };
      } else {
        bbox.minX = Math.min(bbox.minX, points[p].x);
        bbox.maxX = Math.max(bbox.maxX, points[p].x);
        bbox.minY = Math.min(bbox.minY, points[p].y);
        bbox.maxY = Math.max(bbox.maxY, points[p].y);
      }
    }

    var hasDiagonal = false;
    var diagonalEdges = type === "slab" ? edgesAll : activeEdges;
    for (var d = 0; d < diagonalEdges.length; d += 1) {
      if (Math.abs(diagonalEdges[d].dx) > 0.01 && Math.abs(diagonalEdges[d].dy) > 0.01) {
        hasDiagonal = true;
        break;
      }
    }
    if (hasDiagonal) {
      warnings.push("В контуре есть диагональные участки 45°: запас листов ЭППС увеличен до 10%.");
    }
    if (mode === "extension") {
      warnings.push("Пристрой: сторона примыкания " + formatNumber(jointLength, 2) + " м исключена из длины и наружного периметра; по ней показан деформационный шов.");
    }

    if (mode === "extension" && jointLength < 0.05) {
      errors.push("Для пристроя контур должен быть незамкнутым: уберите замыкающий участок или задайте наружные участки без возврата в первую точку.");
    }
    if (errors.length === 0) {
      if (stripOpen) {
        if (activeLength < 1) {
          errors.push("Длина разомкнутого контура слишком мала: задайте участки общей длиной не менее 1 м.");
        }
        if (selfIntersects(edgesOpen, false)) {
          errors.push("Контур самопересекается — проверьте направления и длины участков.");
        } else if (jointLength >= 0.05 && edgesOpen.length > 2) {
          var jointIntersects = false;
          for (var e = 1; e < edgesOpen.length - 1; e += 1) {
            if (segmentsIntersect(jointEdge.a, jointEdge.b, edgesOpen[e].a, edgesOpen[e].b)) {
              jointIntersects = true;
              break;
            }
          }
          if (jointIntersects) {
            errors.push("Контур пересекает линию примыкания к дому — проверьте свободный контур.");
          }
        }
      } else {
        if (area < (type === "slab" ? 1 : 0.5)) {
          errors.push(type === "slab" ? "Площадь плиты слишком мала: задайте габариты не менее 1 м²." : "Площадь контура слишком мала: проверьте размеры.");
        }
        if (selfIntersects(edgesAll, true)) {
          errors.push("Контур самопересекается — проверьте направления и длины участков.");
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      warnings: warnings,
      type: type,
      mode: mode,
      shape: shape,
      stripOpen: stripOpen,
      poly: points,
      edgesAll: edgesAll,
      edgesOpen: edgesOpen,
      activeEdges: activeEdges,
      outerEdges: outerEdges,
      jointEdge: jointEdge,
      jointLength: jointLength,
      perimeterAll: perimeterAll,
      perimeterOpen: perimeterOpen,
      activeLength: activeLength,
      outerPerimeter: outerPerimeter,
      area: area,
      bbox: bbox,
      cornerAll: corners.all,
      cornerOpen: corners.open,
      outerCornerSum: mode === "extension" ? corners.open : corners.all,
      hasDiagonal: hasDiagonal,
      autoClosingLength: autoClosingLength
    };
  }

  function getZone(result, key) {
    for (var i = 0; i < result.zones.length; i += 1) {
      if (result.zones[i].key === key) {
        return result.zones[i];
      }
    }
    return null;
  }

  function zoneName(key, isSlab) {
    if (key === "base") {
      return isSlab ? "Под плитой / УШП" : "Под подошвой ленты";
    }
    if (key === "plinth") {
      return isSlab ? "Наружный торец плиты" : "Наружный цоколь ленты";
    }
    return "Утеплённая отмостка";
  }

  function calculate(state, geo) {
    var isSlab = state.foundationType === "slab";
    var stripWidth = isSlab ? 0 : stateNumber(state, "stripWidth", 0.2, 2, 0.4);
    var height = stateNumber(state, "stripHeight", 0.1, 3, isSlab ? 0.25 : 0.6);
    var cushionThickness = stateNumber(state, "cushionThickness", 0.05, 1.5, 0.3);
    var overhang = stateNumber(state, "baseOverhang", 0, 1, 0.1);
    var concreteVolume = isSlab ? geo.area * height : geo.activeLength * stripWidth * height;
    var concreteOrder = concreteVolume * 1.05;
    var formworkArea = isSlab ? geo.outerPerimeter * height : 2 * geo.activeLength * height;
    var formworkBoards = ceilCount(formworkArea * 1.1 / (0.15 * 6));
    var cushionArea = isSlab
      ? geo.area + geo.outerPerimeter * overhang + overhang * overhang * geo.outerCornerSum
      : geo.activeLength * (stripWidth + 2 * overhang);
    var cushionVolume = Math.max(0, cushionArea * cushionThickness);
    var sandVolume = cushionVolume * 0.5;
    var gravelVolume = cushionVolume * 0.5;
    var sandTons = sandVolume * 1.6;
    var gravelTons = gravelVolume * 1.4;

    var stockLength = String(state.stockLength) === "6" ? 6 : 11.7;
    var diameter = String(state.rebarDiameter) === "14" ? "14" : "12";
    var mainKgPerM = REBAR_KG[diameter];
    var cover = stateNumber(state, "cover", 0.02, 0.15, 0.04);
    var mainRequired = 0;
    var mainRods = 0;
    var mainBought = 0;
    var mainWeight = 0;
    var clampCount = 0;
    var clampSpacing = 0;
    var clampPerim = 0;
    var clampRequired = 0;
    var clampRods = 0;
    var clampBought = 0;
    var clampWeight = 0;
    var meshCount = 0;
    var meshSpacing = 0;
    var wireTies = 0;
    var wireM = 0;
    var wireKg = 0;

    if (isSlab) {
      meshCount = String(state.slabMeshes) === "2" ? 2 : 1;
      meshSpacing = stateNumber(state, "meshSpacing", 0.1, 0.5, 0.2);
      mainRequired = 2 * geo.area / meshSpacing * meshCount * 1.05;
      mainRods = ceilCount(mainRequired / stockLength);
      mainBought = mainRods * stockLength;
      mainWeight = mainBought * mainKgPerM;
      var intersections = ceilCount(geo.area / (meshSpacing * meshSpacing)) * meshCount;
      wireTies = ceilCount(intersections * 1.1);
      wireM = wireTies * 0.3;
      wireKg = wireM * 0.0089;
    } else {
      var longBars = Math.round(stateNumber(state, "longBars", 2, 12, 4));
      mainRequired = geo.activeLength * longBars * 1.05;
      mainRods = ceilCount(mainRequired / stockLength);
      mainBought = mainRods * stockLength;
      mainWeight = mainBought * mainKgPerM;
      clampSpacing = stateNumber(state, "clampSpacing", 0.1, 1, 0.3);
      clampCount = ceilCount(geo.activeLength / clampSpacing) + (geo.stripOpen ? 1 : 0);
      clampPerim = 2 * Math.max(0.1, stripWidth - 2 * cover) + 2 * Math.max(0.1, height - 2 * cover) + 0.15;
      clampRequired = clampCount * clampPerim * 1.05;
      clampRods = ceilCount(clampRequired / stockLength);
      clampBought = clampRods * stockLength;
      clampWeight = clampBought * REBAR_KG["8"];
      wireTies = clampCount * longBars;
      wireM = wireTies * 0.3;
      wireKg = wireM * 0.0089;
    }

    var sheetThicknessRaw = parseNumber(state.epsSheetThickness);
    var sheetThicknessMm = isFinite(sheetThicknessRaw) ? clamp(sheetThicknessRaw, 20, 100) : 50;
    var sheet = EPS_SHEETS[state.epsSheetSize] || EPS_SHEETS["600x1200"];
    var adhesiveRate = stateNumber(state, "adhesiveRate", 0.1, 1.5, 0.35);
    var dowelRate = stateNumber(state, "dowelRate", 1, 12, 5);
    var reservePercent = geo.hasDiagonal ? 10 : 5;
    var reserveFactor = 1 + reservePercent / 100;
    var apronWidth = stateNumber(state, "apronWidth", 0.2, 3, 1);

    var baseArea = isSlab
      ? geo.area + geo.outerPerimeter * overhang + overhang * overhang * geo.outerCornerSum
      : geo.activeLength * (stripWidth + 2 * overhang);
    var plinthArea = isSlab ? geo.outerPerimeter * height : geo.activeLength * height;
    var apronArea = geo.outerPerimeter * apronWidth + apronWidth * apronWidth * geo.outerCornerSum;

    var zoneInputs = [
      { key: "base", enabled: !!state.epsBaseEnabled, thickness: stateNumber(state, "epsBaseThickness", sheetThicknessMm, 600, 100), area: baseArea, usesDowels: false },
      { key: "plinth", enabled: !!state.epsPlinthEnabled, thickness: stateNumber(state, "epsPlinthThickness", sheetThicknessMm, 600, 50), area: plinthArea, usesDowels: true },
      { key: "apron", enabled: !!state.epsApronEnabled, thickness: stateNumber(state, "epsApronThickness", sheetThicknessMm, 600, 50), area: apronArea, usesDowels: false }
    ];
    var zones = [];
    var epsSheets = 0;
    var epsVolume = 0;
    var epsAreaLayers = 0;
    var epsAreaBase = 0;
    var epsLayers = 0;
    var adhesiveKg = 0;
    var dowels = 0;
    var warnings = geo.warnings.slice();

    for (var z = 0; z < zoneInputs.length; z += 1) {
      var input = zoneInputs[z];
      var zone = {
        key: input.key,
        enabled: input.enabled,
        requestedThicknessMm: input.thickness,
        thicknessMm: sheetThicknessMm,
        layers: 0,
        actualThicknessMm: 0,
        area: input.area,
        areaLayers: 0,
        sheets: 0,
        volume: 0,
        adhesiveKg: 0,
        dowels: 0
      };
      if (zone.enabled && zone.area > 0) {
        zone.layers = Math.max(1, ceilCount(zone.requestedThicknessMm / zone.thicknessMm));
        zone.actualThicknessMm = zone.layers * zone.thicknessMm;
        zone.areaLayers = zone.area * zone.layers;
        zone.sheets = ceilCount(zone.areaLayers * reserveFactor / sheet.area);
        zone.volume = zone.sheets * sheet.area * (zone.thicknessMm / 1000);
        zone.adhesiveKg = zone.areaLayers * adhesiveRate * 1.05;
        zone.dowels = input.usesDowels ? ceilCount(zone.area * 1.05 * dowelRate) : 0;
        if (zone.actualThicknessMm > zone.requestedThicknessMm) {
          warnings.push("Толщина ЭППС в зоне «" + zoneName(zone.key, isSlab) + "» округлена с " + formatNumber(zone.requestedThicknessMm, 0) + " мм до " + formatNumber(zone.actualThicknessMm, 0) + " мм (" + zone.layers + " × " + zone.thicknessMm + " мм).");
        }
        epsSheets += zone.sheets;
        epsVolume += zone.volume;
        epsAreaLayers += zone.areaLayers;
        epsAreaBase += zone.area;
        epsLayers += zone.layers;
        adhesiveKg += zone.adhesiveKg;
        dowels += zone.dowels;
      }
      zones.push(zone);
    }
    if (epsSheets === 0) {
      warnings.push("Все зоны утепления ЭППС выключены: листы, клей-пена и дюбели не учитываются.");
    }

    return {
      valid: true,
      isSlab: isSlab,
      type: state.foundationType,
      mode: state.foundationMode,
      stripWidth: stripWidth,
      height: height,
      cushionThickness: cushionThickness,
      overhang: overhang,
      concreteVolume: concreteVolume,
      concreteOrder: concreteOrder,
      formworkArea: formworkArea,
      formworkBoards: formworkBoards,
      cushionArea: cushionArea,
      cushionVolume: cushionVolume,
      sandVolume: sandVolume,
      gravelVolume: gravelVolume,
      sandTons: sandTons,
      gravelTons: gravelTons,
      stockLength: stockLength,
      diameter: diameter,
      cover: cover,
      mainRequired: mainRequired,
      mainRods: mainRods,
      mainBought: mainBought,
      mainWeight: mainWeight,
      clampCount: clampCount,
      clampSpacing: clampSpacing,
      clampPerim: clampPerim,
      clampRequired: clampRequired,
      clampRods: clampRods,
      clampBought: clampBought,
      clampWeight: clampWeight,
      meshCount: meshCount,
      meshSpacing: meshSpacing,
      wireTies: wireTies,
      wireM: wireM,
      wireKg: wireKg,
      rebarWeight: mainWeight + clampWeight,
      sheetThicknessMm: sheetThicknessMm,
      sheet: sheet,
      adhesiveRate: adhesiveRate,
      dowelRate: dowelRate,
      reservePercent: reservePercent,
      reserveFactor: reserveFactor,
      apronWidth: apronWidth,
      baseArea: baseArea,
      plinthArea: plinthArea,
      apronArea: apronArea,
      zones: zones,
      epsSheets: epsSheets,
      epsVolume: epsVolume,
      epsAreaLayers: epsAreaLayers,
      epsAreaBase: epsAreaBase,
      epsLayers: epsLayers,
      adhesiveKg: adhesiveKg,
      adhesiveCylinders: ceilCount(adhesiveKg / 0.75),
      dowels: dowels,
      warnings: warnings
    };
  }

  function clearResults() {
    for (var i = 0; i < RESULT_TEXT_IDS.length; i += 1) {
      var el = byId(RESULT_TEXT_IDS[i]);
      if (el) {
        el.textContent = RESULT_TEXT_IDS[i].indexOf("Note") !== -1 ? "" : "—";
      }
    }
  }

  function setStatus(messages, isError) {
    var status = byId("calcStatus");
    if (!status) {
      return;
    }
    status.textContent = messages && messages.length ? messages.join(" ") : "";
    status.className = "status" + (isError ? " status--error" : (messages && messages.length ? " status--warn" : ""));
  }

  function renderResults(state, geo, result) {
    var stockLabel = formatStock(result.stockLength);
    byId("concreteGradeLabel").textContent = state.concreteGrade;
    byId("resultConcrete").textContent = formatNumber(result.concreteOrder, 2) + " м³";
    byId("resultConcreteNote").textContent = "без запаса: " + formatNumber(result.concreteVolume, 2) + " м³";
    byId("resultCushion").textContent = formatNumber(result.cushionVolume, 2) + " м³";
    byId("resultCushionNote").textContent = "песок " + formatNumber(result.sandVolume, 2) + " м³ / щебень " + formatNumber(result.gravelVolume, 2) + " м³";
    byId("resultFormwork").textContent = formatNumber(result.formworkArea, 2) + " м²";
    byId("resultFormworkNote").textContent = "доска 25×150×6000: " + result.formworkBoards + " шт";

    byId("resultRebarMainLabel").textContent = (result.isSlab ? "Арматура сеток Ø" : "Продольная арматура Ø") + result.diameter;
    byId("resultRebarMain").textContent = formatNumber(result.mainBought, 2) + " м";
    byId("resultRebarMainNote").textContent = result.mainRods + " хл. × " + stockLabel + " м · " + formatNumber(result.mainWeight, 1) + " кг";

    if (result.isSlab) {
      byId("resultRebarSecondaryLabel").textContent = "Сетка: слоёв / шаг";
      byId("resultRebarSecondary").textContent = result.meshCount + " × " + formatNumber(result.meshSpacing, 2) + " м";
      byId("resultRebarSecondaryNote").textContent = "расчётная длина " + formatNumber(result.mainRequired, 1) + " м";
    } else {
      byId("resultRebarSecondaryLabel").textContent = "Хомуты Ø8";
      byId("resultRebarSecondary").textContent = result.clampCount + " шт · " + formatNumber(result.clampBought, 2) + " м";
      byId("resultRebarSecondaryNote").textContent = result.clampRods + " хл. × " + stockLabel + " м · " + formatNumber(result.clampWeight, 1) + " кг";
    }

    byId("resultWire").textContent = formatNumber(result.wireKg, 2) + " кг";
    byId("resultWireNote").textContent = "Ø1,2 мм · " + formatNumber(result.wireM, 1) + " м · " + result.wireTies + " вязок";

    byId("resultEpsSheets").textContent = result.epsSheets + " шт";
    byId("resultEpsNote").textContent = result.epsSheets > 0
      ? formatNumber(result.epsVolume, 3) + " м³ · запас " + result.reservePercent + "%"
      : "зоны утепления выключены";
    byId("resultAdhesive").textContent = formatNumber(result.adhesiveKg, 2) + " кг";
    byId("resultAdhesiveNote").textContent = result.adhesiveKg > 0 ? result.adhesiveCylinders + " балл. × 750 мл" : "—";
    byId("resultDowels").textContent = result.dowels + " шт";
    byId("resultDowelsNote").textContent = result.dowels > 0 ? "цоколь/торец · " + formatNumber(result.dowelRate, 1) + " шт/м²" : "зона цоколя выключена";

    byId("epsBaseArea").textContent = formatNumber(result.zones[0].area, 2) + " м²";
    byId("epsPlinthArea").textContent = formatNumber(result.zones[1].area, 2) + " м²";
    byId("epsApronArea").textContent = formatNumber(result.zones[2].area, 2) + " м²";
  }

  function renderEstimate(state, geo, result) {
    var rows = [];
    function group(title) {
      rows.push('<tr class="bom-group"><td colspan="4">' + esc(title) + "</td></tr>");
    }
    function row(position, params, quantity, note) {
      rows.push('<tr><td class="estimate-pos">' + position + "</td><td>" + params + "</td><td class=\"estimate-qty\">" + quantity + "</td><td class=\"estimate-note\">" + note + "</td></tr>");
    }

    byId("estimateMeta").textContent = TYPE_LABELS[state.foundationType] + " · " + MODE_LABELS[state.foundationMode] + " · " + SHAPE_LABELS[state.foundationShape];

    group("Контур, бетон и основание");
    if (result.isSlab) {
      row("Площадь плиты", "Замкнутый контур; наружный периметр " + formatNumber(geo.outerPerimeter, 2) + " м" + (geo.mode === "extension" ? " без стороны примыкания" : ""), formatNumber(geo.area, 2) + " м²", "Габарит " + formatNumber(geo.bbox.maxX - geo.bbox.minX, 2) + " × " + formatNumber(geo.bbox.maxY - geo.bbox.minY, 2) + " м");
    } else {
      row("Длина ленты по оси", "Контур: " + esc(SHAPE_LABELS[state.foundationShape]) + "; " + (geo.stripOpen ? "разомкнут у примыкания" : "замкнутый"), formatNumber(geo.activeLength, 2) + " м", "Ширина " + formatNumber(result.stripWidth, 2) + " м");
    }
    row("Бетон " + esc(state.concreteGrade), (result.isSlab ? "S × H × 1,05" : "L × B × H × 1,05") + "; H = " + formatNumber(result.height, 2) + " м" + (result.isSlab ? "" : "; B = " + formatNumber(result.stripWidth, 2) + " м"), formatNumber(result.concreteOrder, 2) + " м³", "Без запаса: " + formatNumber(result.concreteVolume, 2) + " м³");
    row("Опалубка", result.isSlab ? "Наружный периметр × H" : "2 стороны × L × H", formatNumber(result.formworkArea, 2) + " м²", "Доска 25×150×6000: " + result.formworkBoards + " шт (запас 10%)");
    row("Подушка ПГС", "Толщина " + formatNumber(result.cushionThickness, 2) + " м; выступ " + formatNumber(result.overhang, 2) + " м; площадь " + formatNumber(result.cushionArea, 2) + " м²", formatNumber(result.cushionVolume, 2) + " м³", "Песок " + formatNumber(result.sandVolume, 2) + " м³ (" + formatNumber(result.sandTons, 2) + " т); щебень " + formatNumber(result.gravelVolume, 2) + " м³ (" + formatNumber(result.gravelTons, 2) + " т)");

    group("Арматура");
    var stockLabel = formatStock(result.stockLength);
    if (result.isSlab) {
      row("Сетка Ø" + result.diameter, result.meshCount + " слоя; шаг " + formatNumber(result.meshSpacing, 2) + " м; 2·S/шаг × слоёв × 1,05", formatNumber(result.mainBought, 2) + " м; " + formatNumber(result.mainWeight, 1) + " кг", result.mainRods + " хл. × " + stockLabel + " м; расчётная длина " + formatNumber(result.mainRequired, 1) + " м");
    } else {
      row("Продольная арматура Ø" + result.diameter, "Стержней: " + Math.round(stateNumber(state, "longBars", 2, 12, 4)) + "; L × n × 1,05", formatNumber(result.mainBought, 2) + " м; " + formatNumber(result.mainWeight, 1) + " кг", result.mainRods + " хл. × " + stockLabel + " м; расчётная длина " + formatNumber(result.mainRequired, 1) + " м");
      row("Хомуты Ø8", "Шаг " + formatNumber(result.clampSpacing, 2) + " м; " + result.clampCount + " шт; периметр хомута " + formatNumber(result.clampPerim, 2) + " м", formatNumber(result.clampBought, 2) + " м; " + formatNumber(result.clampWeight, 1) + " кг", result.clampRods + " хл. × " + stockLabel + " м; запас 5%");
    }
    row("Проволока вязальная Ø1,2", result.wireTies + " вязок × 0,30 м", formatNumber(result.wireKg, 2) + " кг", formatNumber(result.wireM, 1) + " м");

    group("Утепление ЭППС");
    row("Лист ЭППС", "Толщина " + result.sheetThicknessMm + " мм; размер " + esc(result.sheet.label) + "; площадь листа " + formatNumber(result.sheet.area, 4) + " м²", "—", "Запас " + result.reservePercent + "%" + (geo.hasDiagonal ? " (есть участки 45°)" : ""));
    var hasZones = false;
    for (var i = 0; i < result.zones.length; i += 1) {
      var zone = result.zones[i];
      if (!zone.enabled) {
        continue;
      }
      hasZones = true;
      row(zoneName(zone.key, result.isSlab), zone.layers + " сл. × " + zone.thicknessMm + " мм = " + zone.actualThicknessMm + " мм; площадь зоны " + formatNumber(zone.area, 2) + " м² × " + zone.layers + " = " + formatNumber(zone.areaLayers, 2) + " м²", zone.sheets + " лист.; " + formatNumber(zone.volume, 3) + " м³", "Клей " + formatNumber(zone.adhesiveKg, 2) + " кг" + (zone.dowels > 0 ? " · дюбели " + zone.dowels + " шт" : ""));
    }
    if (!hasZones) {
      row("Утепление ЭППС", "Все зоны выключены", "0 лист.", "—");
    }
    row("Итого ЭППС", result.epsLayers + " слоёв; площадь по слоям " + formatNumber(result.epsAreaLayers, 2) + " м²", result.epsSheets + " лист.; " + formatNumber(result.epsVolume, 3) + " м³", "Клей-пена " + formatNumber(result.adhesiveKg, 2) + " кг (" + result.adhesiveCylinders + " балл.); дюбели " + result.dowels + " шт");

    byId("estimateBody").innerHTML = rows.join("");
  }

  function renderInvalidEstimate(geo) {
    byId("estimateMeta").textContent = "—";
    byId("estimateBody").innerHTML = '<tr><td colspan="4" class="estimate-error">' + esc(geo.errors.join(" ")) + "</td></tr>";
  }

  function svgRect(x, y, width, height, fill, stroke, strokeWidth, extra) {
    return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(0, width).toFixed(1) + '" height="' + Math.max(0, height).toFixed(1) + '" fill="' + fill + '" stroke="' + (stroke || "none") + '" stroke-width="' + (strokeWidth || 0) + '"' + (extra || "") + "/>";
  }

  function renderInvalidSchemes() {
    var message = '<p class="scheme-empty">Исправьте контур — схема и смета будут пересчитаны.</p>';
    byId("planScheme").innerHTML = message;
    byId("sectionScheme").innerHTML = message;
    byId("planLegend").textContent = "—";
    byId("sectionLegend").textContent = "—";
  }

  function renderPlan(state, geo, result) {
    var width = 640;
    var height = 420;
    var padX = 92;
    var padTop = 52;
    var padBottom = 62;
    var spanX = Math.max(geo.bbox.maxX - geo.bbox.minX, 0.5);
    var spanY = Math.max(geo.bbox.maxY - geo.bbox.minY, 0.5);
    var scale = Math.min((width - 2 * padX) / spanX, (height - padTop - padBottom) / spanY);
    if (!isFinite(scale) || scale <= 0) {
      scale = 1;
    }
    var originX = (width - spanX * scale) / 2 - geo.bbox.minX * scale;
    var originY = padTop + (height - padTop - padBottom - spanY * scale) / 2 - geo.bbox.minY * scale;

    function toPoint(point) {
      return { x: originX + point.x * scale, y: originY + point.y * scale };
    }
    function pathFrom(points, closed) {
      var d = "";
      for (var i = 0; i < points.length; i += 1) {
        var p = toPoint(points[i]);
        d += (i === 0 ? "M " : " L ") + p.x.toFixed(1) + " " + p.y.toFixed(1);
      }
      return closed ? d + " Z" : d;
    }

    var points = geo.poly;
    var isSlab = result.isSlab;
    var stripPath = geo.stripOpen ? pathFrom(points, false) : pathFrom(points, true);
    var closedPath = pathFrom(points, true);
    var stripPx = Math.max(5, Math.min(24, result.stripWidth * scale));
    var sign = signedArea2(points) >= 0 ? 1 : -1;
    var svg = '<svg class="foundation-svg__canvas" viewBox="0 0 640 420" role="img" aria-label="План контура фундамента">';
    svg += '<defs><pattern id="foundationSlabHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="12" stroke="#9bbcd4" stroke-width="1.2"/></pattern></defs>';

    if (isSlab) {
      svg += '<path d="' + closedPath + '" fill="#dbe9f4" stroke="none"/>';
      svg += '<path d="' + closedPath + '" fill="url(#foundationSlabHatch)" stroke="none" opacity="0.55"/>';
      svg += '<path d="' + closedPath + '" fill="none" stroke="#145d8a" stroke-width="2.4" stroke-linejoin="miter"/>';
    } else {
      svg += '<path d="' + stripPath + '" fill="none" stroke="#145d8a" stroke-width="' + (stripPx + 3).toFixed(1) + '" stroke-linejoin="miter" stroke-linecap="butt"/>';
      svg += '<path d="' + stripPath + '" fill="none" stroke="#d7e6f2" stroke-width="' + stripPx.toFixed(1) + '" stroke-linejoin="miter" stroke-linecap="butt"/>';
      svg += '<path d="' + stripPath + '" fill="none" stroke="#5d8fae" stroke-width="1" stroke-dasharray="6 4" stroke-linejoin="miter" stroke-linecap="butt"/>';
    }

    if (state.foundationMode === "extension" && geo.jointEdge && geo.jointEdge.len >= 0.05) {
      var jointA = toPoint(geo.jointEdge.a);
      var jointB = toPoint(geo.jointEdge.b);
      svg += '<line x1="' + jointA.x.toFixed(1) + '" y1="' + jointA.y.toFixed(1) + '" x2="' + jointB.x.toFixed(1) + '" y2="' + jointB.y.toFixed(1) + '" stroke="#b45309" stroke-width="2.6" stroke-dasharray="9 5" stroke-linecap="butt"/>';
    }

    for (var v = 0; v < points.length; v += 1) {
      var pv = toPoint(points[v]);
      svg += '<circle cx="' + pv.x.toFixed(1) + '" cy="' + pv.y.toFixed(1) + '" r="3.2" fill="#ffffff" stroke="#145d8a" stroke-width="1.6"/>';
    }

    var labelOffset = isSlab ? 22 : stripPx / 2 + 18;
    for (var e = 0; e < geo.edgesAll.length; e += 1) {
      var edge = geo.edgesAll[e];
      if (edge.len < 0.01) {
        continue;
      }
      var a = toPoint(edge.a);
      var b = toPoint(edge.b);
      var isJoint = state.foundationMode === "extension" && e === geo.edgesAll.length - 1;
      var midX = (a.x + b.x) / 2;
      var midY = (a.y + b.y) / 2;
      var normalX = sign * edge.dy / edge.len;
      var normalY = -sign * edge.dx / edge.len;
      var offset = labelOffset + (isJoint ? 5 : 0);
      var labelX = midX + normalX * offset;
      var labelY = midY + normalY * offset;
      var anchor = normalX > 0.35 ? "start" : (normalX < -0.35 ? "end" : "middle");
      if (anchor === "end" && labelX < 58) {
        anchor = "start";
      }
      if (anchor === "start" && labelX > 582) {
        anchor = "end";
      }
      var text = (isJoint ? "шов " : "") + formatNumber(edge.len, 2) + " м";
      if (Math.abs(edge.dx) > 0.01 && Math.abs(edge.dy) > 0.01) {
        text += " · 45°";
      }
      svg += '<text x="' + labelX.toFixed(1) + '" y="' + labelY.toFixed(1) + '" text-anchor="' + anchor + '" class="plan-label' + (isJoint ? " plan-label--joint" : "") + '">' + esc(text) + "</text>";
    }
    svg += "</svg>";
    byId("planScheme").innerHTML = svg;

    var legend = [];
    legend.push('<span><i class="legend-swatch legend-swatch--foundation"></i>' + (isSlab ? "Плита" : "Лента") + "</span>");
    legend.push('<span><i class="legend-swatch legend-swatch--axis"></i>' + (isSlab ? "Тело плиты" : "Ось ленты") + "</span>");
    if (state.foundationMode === "extension") {
      legend.push('<span><i class="legend-swatch legend-swatch--joint"></i>Шов примыкания</span>');
    }
    legend.push("<span>Размеры участков — в метрах</span>");
    byId("planLegend").innerHTML = legend.join("");
  }

  function renderSection(state, geo, result) {
    var width = 640;
    var baseBottomY = 345;
    var centerX = 320;
    var isSlab = result.isSlab;
    var sheetM = result.sheetThicknessMm / 1000;
    var baseZone = getZone(result, "base");
    var plinthZone = getZone(result, "plinth");
    var apronZone = getZone(result, "apron");
    var foundationWidth = isSlab ? Math.max(0.8, geo.bbox.maxX - geo.bbox.minX) : result.stripWidth;
    var visibleApronWidth = apronZone.enabled ? result.apronWidth : 0;
    var scaleX = Math.min(150, 440 / Math.max(1, foundationWidth + 2 * visibleApronWidth));
    var verticalDepth = result.height + result.cushionThickness + (baseZone.enabled ? baseZone.layers * sheetM : 0) + 0.08;
    var scaleY = Math.min(210, 185 / Math.max(0.3, verticalDepth));

    var cushionHeight = result.cushionThickness * scaleY;
    var baseEpsHeight = baseZone.enabled ? baseZone.layers * sheetM * scaleY : 0;
    var concreteHeight = result.height * scaleY;
    var cushionTopY = baseBottomY - cushionHeight;
    var baseEpsTopY = cushionTopY - baseEpsHeight;
    var concreteBottomY = baseEpsTopY;
    var concreteTopY = concreteBottomY - concreteHeight;
    var groundFrac = isSlab ? 0.08 : (state.foundationType === "deep" ? 0.14 : 0.5);
    var groundY = concreteTopY + groundFrac * concreteHeight;
    var concreteWidth = foundationWidth * scaleX;
    var concreteLeft = centerX - concreteWidth / 2;
    var concreteRight = centerX + concreteWidth / 2;
    var overhangPx = result.overhang * scaleX;
    var jointSideNoOverhang = isSlab && state.foundationMode === "extension";

    var svg = '<svg class="foundation-svg__canvas" viewBox="0 0 640 420" role="img" aria-label="Поперечный разрез фундамента">';
    svg += '<defs><pattern id="foundationSoilHatch" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="18" stroke="#d9cfbc" stroke-width="1.2"/></pattern><pattern id="foundationCushionHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="#cdb88f" stroke-width="1"/></pattern></defs>';
    svg += svgRect(0, groundY, width, 410 - groundY, "#f4f0e7", "none", 0);
    svg += svgRect(0, groundY, width, 410 - groundY, "url(#foundationSoilHatch)", "none", 0);
    svg += '<line x1="20" y1="' + groundY.toFixed(1) + '" x2="620" y2="' + groundY.toFixed(1) + '" stroke="#7b8b99" stroke-width="1.5" stroke-dasharray="8 5"/>';
    svg += '<text x="24" y="' + (groundY - 8).toFixed(1) + '" class="section-label section-label--muted">Уровень земли</text>';

    var cushionLeft = concreteLeft - overhangPx;
    var cushionRight = concreteRight + (jointSideNoOverhang ? 0 : overhangPx);
    svg += svgRect(cushionLeft, cushionTopY, cushionRight - cushionLeft, cushionHeight, "#eadfc9", "#b9a37e", 1.2);
    svg += svgRect(cushionLeft, cushionTopY, cushionRight - cushionLeft, cushionHeight, "url(#foundationCushionHatch)", "none", 0);

    if (baseZone.enabled) {
      var baseLeft = concreteLeft - overhangPx;
      var baseRight = concreteRight + (jointSideNoOverhang ? 0 : overhangPx);
      var baseLayerHeight = sheetM * scaleY;
      for (var b = 0; b < baseZone.layers; b += 1) {
        var baseY = cushionTopY - (b + 1) * baseLayerHeight;
        svg += svgRect(baseLeft, baseY, baseRight - baseLeft, baseLayerHeight, EPS_COLORS[b % EPS_COLORS.length], "#ffffff", 0.8);
      }
    }

    svg += svgRect(concreteLeft, concreteTopY, concreteWidth, concreteHeight, "#d5e3ef", "#145d8a", 2);

    var coverPx = clamp(result.cover * scaleY, 3, concreteHeight / 3);
    if (isSlab) {
      for (var m = 0; m < result.meshCount; m += 1) {
        var meshY = m === 0 ? concreteBottomY - coverPx : concreteTopY + coverPx;
        svg += '<line x1="' + (concreteLeft + 6).toFixed(1) + '" y1="' + meshY.toFixed(1) + '" x2="' + (concreteRight - 6).toFixed(1) + '" y2="' + meshY.toFixed(1) + '" stroke="#0d4668" stroke-width="2.2"/>';
        for (var x = concreteLeft + 12; x < concreteRight - 4; x += Math.max(16, concreteWidth / 12)) {
          svg += '<circle cx="' + x.toFixed(1) + '" cy="' + meshY.toFixed(1) + '" r="2" fill="#0d4668"/>';
        }
      }
    } else {
      var clampInsetX = Math.min(coverPx * 0.8, concreteWidth / 4);
      var clampInsetY = Math.min(coverPx * 0.8, concreteHeight / 4);
      svg += svgRect(concreteLeft + clampInsetX, concreteTopY + clampInsetY, concreteWidth - 2 * clampInsetX, concreteHeight - 2 * clampInsetY, "none", "#b45309", 1.4, ' rx="4"');
      var barYTop = concreteTopY + coverPx;
      var barYBottom = concreteBottomY - coverPx;
      var barXLeft = concreteLeft + Math.min(concreteWidth * 0.28, concreteWidth - 8);
      var barXRight = concreteRight - Math.min(concreteWidth * 0.28, concreteWidth - 8);
      if (barXRight < barXLeft) {
        barXLeft = concreteLeft + 8;
        barXRight = concreteRight - 8;
      }
      svg += '<circle cx="' + barXLeft.toFixed(1) + '" cy="' + barYTop.toFixed(1) + '" r="2.8" fill="#0d4668"/>';
      svg += '<circle cx="' + barXRight.toFixed(1) + '" cy="' + barYTop.toFixed(1) + '" r="2.8" fill="#0d4668"/>';
      svg += '<circle cx="' + barXLeft.toFixed(1) + '" cy="' + barYBottom.toFixed(1) + '" r="2.8" fill="#0d4668"/>';
      svg += '<circle cx="' + barXRight.toFixed(1) + '" cy="' + barYBottom.toFixed(1) + '" r="2.8" fill="#0d4668"/>';
    }

    var plinthLayerWidth = Math.max(5, Math.min(14, sheetM * scaleX * 1.8));
    var plinthTotalWidth = plinthZone.enabled ? plinthZone.layers * plinthLayerWidth : 0;
    if (plinthZone.enabled) {
      for (var p = 0; p < plinthZone.layers; p += 1) {
        svg += svgRect(concreteLeft - (p + 1) * plinthLayerWidth, concreteTopY, plinthLayerWidth, concreteHeight, EPS_COLORS[p % EPS_COLORS.length], "#ffffff", 0.8);
        if (isSlab && state.foundationMode === "house") {
          svg += svgRect(concreteRight + p * plinthLayerWidth, concreteTopY, plinthLayerWidth, concreteHeight, EPS_COLORS[p % EPS_COLORS.length], "#ffffff", 0.8);
        }
      }
    }

    var apronLayerHeight = Math.max(5, sheetM * scaleY);
    if (apronZone.enabled) {
      var apronTotalHeight = apronZone.layers * apronLayerHeight;
      var apronTopY = groundY - apronTotalHeight / 2;
      var apronRightX = concreteLeft - plinthTotalWidth;
      var apronLeftX = apronRightX - result.apronWidth * scaleX;
      for (var a = 0; a < apronZone.layers; a += 1) {
        var apronY = apronTopY + a * apronLayerHeight;
        svg += svgRect(apronLeftX, apronY, apronRightX - apronLeftX, apronLayerHeight, EPS_COLORS[a % EPS_COLORS.length], "#ffffff", 0.8);
      }
      svg += '<line x1="' + apronLeftX.toFixed(1) + '" y1="' + (apronTopY - 3).toFixed(1) + '" x2="' + apronRightX.toFixed(1) + '" y2="' + (apronTopY - 3).toFixed(1) + '" stroke="#9aa8b5" stroke-width="3" stroke-linecap="round"/>';
      if (isSlab && state.foundationMode === "house") {
        var apronRightOuterX = concreteRight + plinthTotalWidth;
        var apronRightEndX = apronRightOuterX + result.apronWidth * scaleX;
        for (var ar = 0; ar < apronZone.layers; ar += 1) {
          var apronRightY = apronTopY + ar * apronLayerHeight;
          svg += svgRect(apronRightOuterX, apronRightY, apronRightEndX - apronRightOuterX, apronLayerHeight, EPS_COLORS[ar % EPS_COLORS.length], "#ffffff", 0.8);
        }
        svg += '<line x1="' + apronRightOuterX.toFixed(1) + '" y1="' + (apronTopY - 3).toFixed(1) + '" x2="' + apronRightEndX.toFixed(1) + '" y2="' + (apronTopY - 3).toFixed(1) + '" stroke="#9aa8b5" stroke-width="3" stroke-linecap="round"/>';
      }
    }

    function sectionLabel(x, y, text, anchor, modifier) {
      return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + anchor + '" class="section-label' + (modifier ? " " + modifier : "") + '">' + esc(text) + "</text>";
    }

    var concreteLabelY = Math.max(34, concreteTopY - 26);
    svg += sectionLabel(centerX, concreteLabelY, (isSlab ? "Плита " : "Лента ") + formatNumber(foundationWidth, 2) + " × " + formatNumber(result.height, 2) + " м", "middle", "section-label--accent");
    svg += sectionLabel(centerX, concreteLabelY + 16, isSlab
      ? "Арматура: сетка Ø" + result.diameter + ", " + result.meshCount + " слоя, шаг " + formatNumber(result.meshSpacing, 2) + " м"
      : "Арматура: Ø" + result.diameter + ", " + Math.round(stateNumber(state, "longBars", 2, 12, 4)) + " стержня + хомуты Ø8", "middle", "section-label--muted");

    if (baseZone.enabled) {
      svg += sectionLabel(620, cushionTopY - baseEpsHeight / 2 + 4, (isSlab ? "ЭППС под плитой: " : "ЭППС под подошвой: ") + baseZone.layers + " × " + result.sheetThicknessMm + " мм", "end");
    } else {
      svg += sectionLabel(620, cushionTopY - 8, (isSlab ? "ЭППС под плитой: выкл." : "ЭППС под подошвой: выкл."), "end", "section-label--muted");
    }
    svg += sectionLabel(620, cushionTopY + cushionHeight / 2 + 4, "Подушка: " + formatNumber(result.cushionThickness, 2) + " м", "end", "section-label--muted");

    if (plinthZone.enabled) {
      var plinthLabelX = concreteLeft - plinthTotalWidth - 10;
      if (plinthLabelX < 150) {
        svg += sectionLabel(18, concreteTopY + Math.min(20, concreteHeight / 2), "Цоколь/торец: " + plinthZone.layers + " × " + result.sheetThicknessMm + " мм", "start");
      } else {
        svg += sectionLabel(plinthLabelX, concreteTopY + Math.min(20, concreteHeight / 2), "Цоколь/торец: " + plinthZone.layers + " × " + result.sheetThicknessMm + " мм", "end");
      }
    }
    if (apronZone.enabled) {
      var apronLabelX = Math.max(20, concreteLeft - plinthTotalWidth - result.apronWidth * scaleX);
      var apronLabelY = Math.max(24, groundY - (apronZone.layers * Math.max(5, sheetM * scaleY)) / 2 - 12);
      svg += sectionLabel(apronLabelX, apronLabelY, "Отмостка: " + apronZone.layers + " × " + result.sheetThicknessMm + " мм", "start");
    }

    if (isSlab && state.foundationMode === "extension") {
      svg += '<line x1="' + concreteRight.toFixed(1) + '" y1="' + (concreteTopY - 10).toFixed(1) + '" x2="' + concreteRight.toFixed(1) + '" y2="' + (concreteBottomY + 10).toFixed(1) + '" stroke="#b45309" stroke-width="2.6" stroke-dasharray="7 4"/>';
      var jointLabelX = concreteRight > 500 ? concreteRight - 8 : concreteRight + 8;
      var jointAnchor = concreteRight > 500 ? "end" : "start";
      svg += sectionLabel(jointLabelX, concreteTopY - 16, "деф. шов / примыкание", jointAnchor, "section-label--joint");
    } else if (!isSlab) {
      var innerLabelX = concreteRight > 500 ? concreteRight - 8 : concreteRight + 8;
      var innerAnchor = concreteRight > 500 ? "end" : "start";
      svg += sectionLabel(innerLabelX, concreteTopY + concreteHeight / 2 + 4, "внутренняя сторона", innerAnchor, "section-label--muted");
    }
    svg += "</svg>";
    byId("sectionScheme").innerHTML = svg;

    var legend = [];
    function legendItem(color, text) {
      legend.push('<span><i class="legend-swatch" style="background-color:' + color + '"></i>' + esc(text) + "</span>");
    }
    legendItem(EPS_COLORS[0], (isSlab ? "Под плитой / УШП: " : "Под подошвой: ") + (baseZone.enabled ? baseZone.layers + " × " + result.sheetThicknessMm + " мм" : "выкл."));
    legendItem(EPS_COLORS[1], plinthZone.enabled ? "Цоколь/торец: " + plinthZone.layers + " × " + result.sheetThicknessMm + " мм" : "Цоколь/торец: выкл.");
    legendItem(EPS_COLORS[2], apronZone.enabled ? "Отмостка: " + apronZone.layers + " × " + result.sheetThicknessMm + " мм" : "Отмостка: выкл.");
    legendItem("#d5e3ef", "Бетон " + esc(state.concreteGrade));
    legendItem("#eadfc9", "Подушка ПГС");
    byId("sectionLegend").innerHTML = legend.join("");
  }

  function update() {
    var state = collectState();
    var geo = buildGeometry(state);
    lastState = state;
    lastGeo = geo;
    if (!geo.valid) {
      lastResult = null;
      clearResults();
      setStatus(geo.errors, true);
      renderInvalidEstimate(geo);
      renderInvalidSchemes();
      return;
    }
    var result = calculate(state, geo);
    lastResult = result;
    renderResults(state, geo, result);
    renderEstimate(state, geo, result);
    renderPlan(state, geo, result);
    renderSection(state, geo, result);
    setStatus(result.warnings, false);
  }

  function buildEstimateText(state, geo, result) {
    var stockLabel = formatStock(result.stockLength);
    var lines = [];
    lines.push("Смета: ленточный / плитный фундамент + утепление ЭППС");
    lines.push("Тип: " + TYPE_LABELS[state.foundationType] + "; режим: " + MODE_LABELS[state.foundationMode] + "; форма: " + SHAPE_LABELS[state.foundationShape]);
    if (result.isSlab) {
      lines.push("Геометрия: площадь плиты " + formatNumber(geo.area, 2) + " м²; наружный периметр " + formatNumber(geo.outerPerimeter, 2) + " м; толщина " + formatNumber(result.height, 2) + " м");
    } else {
      lines.push("Геометрия: длина ленты по оси " + formatNumber(geo.activeLength, 2) + " м; ширина " + formatNumber(result.stripWidth, 2) + " м; высота " + formatNumber(result.height, 2) + " м");
    }
    lines.push("");
    lines.push("БЕТОН, ПОДУШКА И ОПАЛУБКА");
    lines.push("- Бетон " + state.concreteGrade + " (с запасом 5%): " + formatNumber(result.concreteOrder, 2) + " м³ (без запаса " + formatNumber(result.concreteVolume, 2) + " м³)");
    lines.push("- Подушка ПГС: " + formatNumber(result.cushionVolume, 2) + " м³; песок " + formatNumber(result.sandVolume, 2) + " м³ (" + formatNumber(result.sandTons, 2) + " т), щебень " + formatNumber(result.gravelVolume, 2) + " м³ (" + formatNumber(result.gravelTons, 2) + " т)");
    lines.push("- Опалубка: " + formatNumber(result.formworkArea, 2) + " м²; доска 25×150×6000 — " + result.formworkBoards + " шт (запас 10%)");
    lines.push("");
    lines.push("АРМАТУРА");
    lines.push("- " + (result.isSlab ? "Сетка Ø" + result.diameter + ", " + result.meshCount + " слоя, шаг " + formatNumber(result.meshSpacing, 2) + " м" : "Продольная арматура Ø" + result.diameter) + ": " + formatNumber(result.mainBought, 2) + " м (" + result.mainRods + " хл. × " + stockLabel + " м), " + formatNumber(result.mainWeight, 1) + " кг");
    if (!result.isSlab) {
      lines.push("- Хомуты Ø8: " + result.clampCount + " шт; " + formatNumber(result.clampBought, 2) + " м (" + result.clampRods + " хл. × " + stockLabel + " м), " + formatNumber(result.clampWeight, 1) + " кг");
    }
    lines.push("- Проволока вязальная Ø1,2: " + formatNumber(result.wireKg, 2) + " кг (" + formatNumber(result.wireM, 1) + " м, " + result.wireTies + " вязок)");
    lines.push("");
    lines.push("УТЕПЛЕНИЕ ЭППС");
    lines.push("Лист: " + result.sheetThicknessMm + " мм, " + result.sheet.label + "; запас " + result.reservePercent + "%" + (geo.hasDiagonal ? " (есть участки 45°)" : ""));
    var hasZones = false;
    for (var i = 0; i < result.zones.length; i += 1) {
      var zone = result.zones[i];
      if (!zone.enabled) {
        continue;
      }
      hasZones = true;
      lines.push("- " + zoneName(zone.key, result.isSlab) + ": " + zone.layers + " сл. × " + zone.thicknessMm + " мм = " + zone.actualThicknessMm + " мм; площадь по слоям " + formatNumber(zone.areaLayers, 2) + " м²; " + zone.sheets + " лист.; " + formatNumber(zone.volume, 3) + " м³; клей " + formatNumber(zone.adhesiveKg, 2) + " кг" + (zone.dowels > 0 ? "; дюбели " + zone.dowels + " шт" : ""));
    }
    if (!hasZones) {
      lines.push("- Все зоны выключены");
    }
    lines.push("Итого ЭППС: " + result.epsSheets + " лист.; " + formatNumber(result.epsVolume, 3) + " м³; клей-пена " + formatNumber(result.adhesiveKg, 2) + " кг (" + result.adhesiveCylinders + " балл. × 750 мл); дюбели-грибки " + result.dowels + " шт");
    lines.push("");
    lines.push("Расчёт справочный. МастерРасчёт · " + new Date().toLocaleDateString("ru-RU"));
    return lines.join("\n");
  }

  function fallbackCopy(text) {
    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    var copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(textarea);
    return copied;
  }

  function copyEstimate() {
    if (!lastState || !lastGeo || !lastResult || !lastGeo.valid) {
      showToast("Сначала исправьте параметры контура");
      return;
    }
    var text = buildEstimateText(lastState, lastGeo, lastResult);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        showToast("Смета скопирована");
      }).catch(function () {
        showToast(fallbackCopy(text) ? "Смета скопирована" : "Не удалось скопировать смету");
      });
      return;
    }
    showToast(fallbackCopy(text) ? "Смета скопирована" : "Не удалось скопировать смету");
  }

  function saveCalc() {
    var state = collectState();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        state: state
      }));
      showToast("Расчёт сохранён");
    } catch (error) {
      showToast("Не удалось сохранить расчёт");
    }
  }

  function loadCalc() {
    var loaded = loadFromStorage(false);
    if (loaded) {
      showToast("Расчёт загружен");
    } else {
      showToast("Сохранённый расчёт не найден");
    }
  }

  function loadFromStorage(silent) {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return false;
      }
      var data = JSON.parse(raw);
      var state = data && data.state ? data.state : data;
      if (!state || typeof state !== "object") {
        return false;
      }
      applyState(state);
      return true;
    } catch (error) {
      if (!silent) {
        showToast("Не удалось загрузить сохранённый расчёт");
      }
      return false;
    }
  }

  function resetCalc() {
    if (!window.confirm("Сбросить все параметры к исходным значениям?")) {
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // localStorage может быть недоступен при открытии файла напрямую.
    }
    applyState(DEFAULTS);
    showToast("Параметры сброшены");
  }

  function handleMainEvent(event) {
    var target = event.target;
    if (!target || target.nodeType !== 1) {
      return;
    }
    if (matches(target, 'input[type="number"]')) {
      update();
      return;
    }
    if (matches(target, 'input[type="radio"], input[type="checkbox"], select')) {
      syncUI();
      update();
    }
  }

  function handleBlur(event) {
    var target = event.target;
    if (matches(target, 'input[type="number"]')) {
      if (target.id === "geoA" || target.id === "geoB") {
        var shape = getRadio("foundationShape");
        if (shape === "l" || shape === "u") {
          normalizeField(byId("geoC"));
          normalizeField(byId("geoD"));
        }
      }
      normalizeField(target);
      syncUI();
      update();
    }
  }

  function handleMainClick(event) {
    var removeButton = closestMatch(event.target, "[data-remove-segment]");
    if (removeButton) {
      var rows = byId("segmentsBody").querySelectorAll("tr");
      if (rows.length <= 3) {
        showToast("Для свободного контура нужно минимум 3 участка");
        return;
      }
      var row = closestMatch(removeButton, "tr");
      if (row && row.parentNode) {
        row.parentNode.removeChild(row);
        renumberSegments();
        update();
      }
      return;
    }
    if (matches(event.target, "#addSegment")) {
      var rowsCount = byId("segmentsBody").querySelectorAll("tr").length;
      if (rowsCount >= 40) {
        showToast("Максимум 40 участков в свободном контуре");
        return;
      }
      var selects = byId("segmentsBody").querySelectorAll(".segment-direction");
      var lastValue = selects.length ? selects[selects.length - 1].value : "R";
      var nextValue = "R";
      if (lastValue === "R") {
        nextValue = "D";
      } else if (lastValue === "D") {
        nextValue = "L";
      } else if (lastValue === "L") {
        nextValue = "U";
      }
      byId("segmentsBody").appendChild(createSegmentRow({ direction: nextValue, length: 1 }, rowsCount));
      renumberSegments();
      update();
      var inputs = byId("segmentsBody").querySelectorAll(".segment-length");
      if (inputs.length) {
        inputs[inputs.length - 1].focus();
      }
    }
  }

  function bindEvents() {
    calcMain.addEventListener("input", handleMainEvent);
    calcMain.addEventListener("change", handleMainEvent);
    calcMain.addEventListener("click", handleMainClick);
    calcMain.addEventListener("blur", handleBlur, true);
    byId("copyEstimate").addEventListener("click", copyEstimate);
    byId("saveCalc").addEventListener("click", saveCalc);
    byId("loadCalc").addEventListener("click", loadCalc);
    byId("resetCalc").addEventListener("click", resetCalc);
  }

  function init() {
    calcMain = document.querySelector(".calc-main");
    byId("footer-year").textContent = String(new Date().getFullYear());
    renderSegments(DEFAULTS.segments);
    bindEvents();
    syncUI();
    update();
    if (loadFromStorage(true)) {
      showToast("Загружен сохранённый расчёт");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();