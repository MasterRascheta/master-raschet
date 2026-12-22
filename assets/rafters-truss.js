// Калькулятор стропильной системы и пиломатериала на крышу.
(function () {
  "use strict";

  const RESERVE = 10; // запас на подрезку, %
  const WOOD_DENSITY = 500; // кг/м³, средняя плотность хвойной древесины.

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3
  });
  const oneFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });

  const slopeInput = document.getElementById("slope-length");
  const roofLengthInput = document.getElementById("roof-length");
  const rafterStepInput = document.getElementById("rafter-step");
  const rafterSectionSelect = document.getElementById("rafter-section");
  const obreshetkaStepInput = document.getElementById("obreshetka-step");
  const obreshetkaSectionSelect = document.getElementById("obreshetka-section");
  const counterSectionSelect = document.getElementById("counter-section");
  const ridgeHeightInput = document.getElementById("ridge-height");
  const schemeOptions = Array.from(document.querySelectorAll("[data-scheme-option]"));
  const roofTypeOptions = Array.from(document.querySelectorAll("[data-roof-type-option]"));
  const slopeField = document.querySelector('[data-roof-field="slope"]');
  const mansardFields = Array.from(document.querySelectorAll('[data-roof-fields="mansard"]'));
  const lowerSlopeInput = document.getElementById("lower-slope");
  const upperSlopeInput = document.getElementById("upper-slope");
  const mansardPostInput = document.getElementById("mansard-post-height");
  const mansardWidthInput = document.getElementById("mansard-room-width");
  const roofTypeResults = document.getElementById("roof-type-results");
  const mansardResults = Array.from(document.querySelectorAll('[data-roof-result="mansard"]'));
  const hipResults = Array.from(document.querySelectorAll('[data-roof-result="hip"]'));
  const lowerLegsOutput = document.getElementById("lower-legs-count");
  const upperLegsOutput = document.getElementById("upper-legs-count");
  const mansardFrameOutput = document.getElementById("mansard-frame-info");
  const bendGussetsOutput = document.getElementById("bend-gussets-count");

  const rafterCountOutput = document.getElementById("rafter-count");
  const rafterVolumeOutput = document.getElementById("rafter-volume");
  const obreshetkaVolumeOutput = document.getElementById("obreshetka-volume");
  const counterVolumeOutput = document.getElementById("counter-volume");
  const totalVolumeOutput = document.getElementById("total-volume");
  const boardsOutput = document.getElementById("boards-count");
  const weightOutput = document.getElementById("total-weight");
  const schemeLumberOutput = document.getElementById("scheme-lumber");
  const schemeConnectorsOutput = document.getElementById("scheme-connectors");
  const recommendationOutput = document.getElementById("rafters-recommendation");
  const diagram = document.getElementById("truss-diagram");
  const diagramInfoOutput = document.getElementById("truss-info-text");

  const tableBody = document.getElementById("material-body");
  const tableTotal = document.getElementById("material-foot-total");

  const copyButton = document.getElementById("copy-estimate");
  const toast = document.getElementById("toast");

  let toastTimer = null;
  let lastResult = null;
  let pinnedDiagramPart = null;
  let hoverDiagramPart = null;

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

  // Площадь сечения из строки вида "50x150" (мм) в м².
  function sectionArea(section) {
    const parts = String(section).split("x");
    const w = parseInt(parts[0], 10) || 0;
    const h = parseInt(parts[1], 10) || 0;
    return w * h / 1000000;
  }

  function getScheme() {
    const checked = document.querySelector('input[name="rafter-scheme"]:checked');
    return checked && checked.value === "finnish" ? "finnish" : "canadian";
  }

  function syncScheme() {
    schemeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });
  }

  function getRoofType() {
    const checked = document.querySelector('input[name="roof-type"]:checked');
    return checked ? checked.value : "gable";
  }

  function syncRoofType() {
    roofTypeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    const roofType = getRoofType();
    const isMansard = roofType === "mansard";

    if (slopeField) {
      slopeField.hidden = isMansard;
    }
    mansardFields.forEach((field) => {
      field.hidden = !isMansard;
    });
    if (roofTypeResults) {
      roofTypeResults.hidden = roofType !== "mansard" && roofType !== "hip";
    }
    mansardResults.forEach((result) => {
      result.hidden = !isMansard;
    });
    hipResults.forEach((result) => {
      result.hidden = roofType !== "hip";
    });
  }

  function ceil(value) {
    return safeCeil(value);
  }

  // Дополнительные материалы по выбранной схеме стропил.
  function collectScheme(scheme, rafterCount, roofLength, slopeLength, ridgeHeight) {
    const halfSpan = Math.sqrt(Math.max(0.01, slopeLength * slopeLength - ridgeHeight * ridgeHeight));
    const tieLength = 2 * halfSpan;
    const items = [];
    let plywoodSheets = 0;
    let gussetsCount = 0;

    if (scheme === "canadian") {
      const purlinArea = sectionArea("50x200");
      const postArea = sectionArea("100x100");
      const tieArea = sectionArea("50x150");
      const postsCount = ceil(roofLength / 2.5) + 1;

      items.push({
        name: "Коньковый прогон",
        note: "Брус 50×200 мм, длина крыши " + oneFormat.format(roofLength) + " м",
        volume: roofLength * purlinArea,
        area: purlinArea
      });
      items.push({
        name: "Подконьковые стойки",
        note: "Брус 100×100 мм, " + postsCount + " шт. × " + oneFormat.format(ridgeHeight) + " м",
        volume: postsCount * ridgeHeight * postArea,
        area: postArea
      });
      items.push({
        name: "Затяжки стропил",
        note: "Доска 50×150 мм, " + rafterCount + " шт. × " + oneFormat.format(tieLength) + " м",
        volume: rafterCount * tieLength * tieArea,
        area: tieArea
      });
    } else {
      const chordArea = sectionArea("50x150");
      gussetsCount = rafterCount * 4; // по 4 накладки на ферму.
      const gussetArea = gussetsCount * 0.3 * 0.3;
      plywoodSheets = ceil(gussetArea / 3.125); // лист ФСФ 1,25 × 2,5 м.

      items.push({
        name: "Нижний пояс фермы",
        note: "Доска 50×150 мм, " + rafterCount + " ферм × " + oneFormat.format(tieLength) + " м",
        volume: rafterCount * tieLength * chordArea,
        area: chordArea
      });
    }

    let volume = 0;
    let boards = 0;
    items.forEach((item) => {
      item.volume = item.volume * (1 + RESERVE / 100);
      item.boards = ceil(item.volume / (6 * item.area));
      volume += item.volume;
      boards += item.boards;
    });

    return {
      scheme,
      items,
      volume,
      boards,
      plywoodSheets,
      gussetsCount,
      tieLength
    };
  }

  function diagramPartOpen(part, label, info) {
    return '<g data-part="' + part + '" data-info="' + info + '" tabindex="0" role="button" aria-label="' +
      label + '" aria-pressed="false" cursor="pointer">';
  }

  function defaultDiagramInfo(scheme, roofType) {
    if (roofType === "mansard") {
      return "Наведите или нажмите на элемент схемы: нижний или верхний скат, стойку и ригель П-образной рамы, накладку узла излома.";
    }
    if (roofType === "shed") {
      return "Наведите или нажмите на элемент схемы: стропильную ногу или стену опоры.";
    }
    if (roofType === "hip") {
      return "Наведите или нажмите на элемент схемы: стропило, накосное (диагональное) стропило или конёк.";
    }
    return scheme === "finnish"
      ? "Наведите или нажмите на элемент схемы: пояс фермы, раскос, стойку или накладку."
      : "Наведите или нажмите на элемент схемы: коньковый прогон, стойку, затяжку или стропило.";
  }

  // Профиль мансардной ломаной крыши: пятиугольный контур + П-образная рама комнаты.
  function buildMansardDiagramSvg(result) {
    const data = result.mansardData;
    const lower = data.lowerSlope;
    const upper = data.upperSlope;
    const postHeight = data.postHeight;
    const roomWidth = data.roomWidth;

    // Нижние скаты крутые (~60°), верхние — пологие (~30°).
    const lowerAngle = Math.PI / 3;
    const upperAngle = Math.PI / 6;
    const projLower = lower * Math.cos(lowerAngle);
    const projUpper = upper * Math.cos(upperAngle);
    const span = projLower + projUpper;
    const rise = lower * Math.sin(lowerAngle) + upper * Math.sin(upperAngle);
    const lowerAngleDeg = Math.round(lowerAngle * 180 / Math.PI);
    const upperAngleDeg = Math.round(upperAngle * 180 / Math.PI);

    const cx = 330;
    const eaveY = 330;
    const scale = Math.min(500 / Math.max(0.1, span), 210 / Math.max(0.1, rise));
    const halfPx = span * scale / 2;
    const xL = cx - halfPx;
    const xR = cx + halfPx;
    const breakX = xL + projLower * scale;
    const breakY = eaveY - lower * Math.sin(lowerAngle) * scale;
    const ridgeY = eaveY - rise * scale;
    const breakXr = xR - projLower * scale;

    // Внутренний контур комнаты мансарды (П-образная рама).
    // Верхние углы рамы совпадают с точками излома стропильных ног.
    const leftPostX = breakX;
    const rightPostX = breakXr;
    const postTopY = breakY;

    const lowerText = oneFormat.format(lower);
    const upperText = oneFormat.format(upper);
    const postText = oneFormat.format(postHeight);
    const roomText = oneFormat.format(roomWidth);

    const labelAttrs = 'font-size="13.5" fill="#243746" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"';
    const smallLabelAttrs = 'font-size="13" fill="#243746" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"';

    const defs =
      '<defs>' +
        '<filter id="truss-glow" x="-40%" y="-40%" width="180%" height="180%">' +
          '<feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#e8590c" flood-opacity="0.85"></feDropShadow>' +
        '</filter>' +
      '</defs>';

    const base =
      '<title id="truss-svg-title">Схема стропильной системы: мансардная ломаная крыша</title>' +
      '<desc id="truss-svg-desc">Нижний скат ' + lowerText + ' м под углом ' + lowerAngleDeg +
        '°, верхний скат ' + upperText + ' м под углом ' + upperAngleDeg +
        '°, П-образная рама комнаты мансарды шириной ' + roomText + ' м.</desc>' +
      '<line x1="18" y1="' + eaveY + '" x2="682" y2="' + eaveY + '" stroke="#9fb3c8" stroke-width="1.5"></line>' +
      '<text x="18" y="' + (eaveY - 6) + '" font-size="11.5" fill="#6b7f92">уровень перекрытия</text>' +
      '<rect x="' + (xL - 9) + '" y="' + eaveY + '" width="18" height="16" rx="2" fill="#dbe7f0" stroke="#8aa0b4"></rect>' +
      '<rect x="' + (xR - 9) + '" y="' + eaveY + '" width="18" height="16" rx="2" fill="#dbe7f0" stroke="#8aa0b4"></rect>';

    // Пятиугольный ломаный контур крыши.
    const structure =
      diagramPartOpen("lower-slope", "Нижний (крутой) стропильный скат", "Длина " + lowerText +
        " м, угол " + lowerAngleDeg + "°. Нижних стропильных ног на оба ската — " +
        result.lowerLegsCount + " шт.") +
        '<line x1="' + xL + '" y1="' + eaveY + '" x2="' + breakX + '" y2="' + breakY + '" stroke="transparent" stroke-width="22"></line>' +
        '<line x1="' + xR + '" y1="' + eaveY + '" x2="' + breakXr + '" y2="' + breakY + '" stroke="transparent" stroke-width="22"></line>' +
        '<line x1="' + xL + '" y1="' + eaveY + '" x2="' + breakX + '" y2="' + breakY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round"></line>' +
        '<line x1="' + xR + '" y1="' + eaveY + '" x2="' + breakXr + '" y2="' + breakY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round"></line>' +
        '<text x="' + ((xL + breakX) / 2 - 10) + '" y="' + ((eaveY + breakY) / 2 - 10) + '" text-anchor="end" ' + labelAttrs + '>Нижний скат ' + lowerText + ' м</text>' +
      '</g>' +
      diagramPartOpen("upper-slope", "Верхний (пологий) стропильный скат", "Длина " + upperText +
        " м, угол " + upperAngleDeg + "°. Верхних стропильных ног на оба ската — " +
        result.upperLegsCount + " шт.") +
        '<line x1="' + breakX + '" y1="' + breakY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="transparent" stroke-width="22"></line>' +
        '<line x1="' + breakXr + '" y1="' + breakY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="transparent" stroke-width="22"></line>' +
        '<line x1="' + breakX + '" y1="' + breakY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round"></line>' +
        '<line x1="' + breakXr + '" y1="' + breakY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round"></line>' +
        '<text x="' + ((breakX + cx) / 2) + '" y="' + ((breakY + ridgeY) / 2 - 12) + '" text-anchor="middle" ' + labelAttrs + '>Верхний скат ' + upperText + ' м</text>' +
      '</g>' +
      diagramPartOpen("frame", "П-образная рама мансарды", "Стойки 100×100 мм высотой " + postText +
        " м (" + result.mansardFrame.postsCount + " шт.), потолочный ригель " + roomText +
        " м и два продольных прогона по длине крыши.") +
        '<rect x="' + (leftPostX - 5) + '" y="' + postTopY + '" width="10" height="' +
          Math.max(4, eaveY - postTopY) + '" rx="2" fill="#c98545" stroke="#8f4f1f" stroke-width="1.5"></rect>' +
        '<rect x="' + (rightPostX - 5) + '" y="' + postTopY + '" width="10" height="' +
          Math.max(4, eaveY - postTopY) + '" rx="2" fill="#c98545" stroke="#8f4f1f" stroke-width="1.5"></rect>' +
        '<line x1="' + leftPostX + '" y1="' + postTopY + '" x2="' + rightPostX + '" y2="' + postTopY + '" stroke="#b26a2f" stroke-width="10" stroke-linecap="round"></line>' +
        '<text x="' + cx + '" y="' + (postTopY + 20) + '" text-anchor="middle" ' + smallLabelAttrs + '>Ригель ' + roomText + ' м</text>' +
        '<text x="' + (leftPostX - 12) + '" y="' + ((eaveY + postTopY) / 2) + '" text-anchor="end" ' + smallLabelAttrs + '>Стойка ' + postText + ' м</text>' +
      '</g>' +
      diagramPartOpen("bend-gusset", "Накладки на узлы излома скатов", "Фанерные или перфорированные накладки в узлах излома: " +
        result.mansardFrame.gussetsCount + " шт. (2 узла × 2 стороны на каждую раму стропил).") +
        '<circle cx="' + breakX + '" cy="' + breakY + '" r="10" fill="#145d8a" fill-opacity="0.9" stroke="#ffffff" stroke-width="1.5"></circle>' +
        '<circle cx="' + breakXr + '" cy="' + breakY + '" r="10" fill="#145d8a" fill-opacity="0.9" stroke="#ffffff" stroke-width="1.5"></circle>' +
      '</g>';

    const badges =
      '<rect x="18" y="16" width="230" height="30" rx="15" fill="#eaf4fb" stroke="#b9d7ea"></rect>' +
      '<text x="32" y="36" font-size="14" font-weight="700" fill="#145d8a">Мансардная ломаная</text>' +
      '<text x="682" y="37" text-anchor="end" font-size="14" font-weight="700" fill="#145d8a">' +
        lowerAngleDeg + '° / ' + upperAngleDeg + '°</text>';

    return defs + base + structure + badges;
  }

  // Профиль односкатной крыши: одна наклонная стропильная нога между стенами.
  function buildShedDiagramSvg(result) {
    const slope = result.slopeLength;
    const angle = Math.PI / 9; // 20°.
    const span = slope * Math.cos(angle);
    const rise = slope * Math.sin(angle);

    const cx = 330;
    const eaveY = 330;
    const scale = Math.min(460 / Math.max(0.1, span), 200 / Math.max(0.1, rise));
    const halfPx = Math.max(80, span * scale / 2);
    const xL = cx - halfPx;
    const xR = cx + halfPx;
    const highY = eaveY - rise * scale;
    const angleDeg = Math.round(angle * 180 / Math.PI);
    const slopeText = oneFormat.format(slope);

    const labelAttrs = 'font-size="13.5" fill="#243746" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"';

    const defs =
      '<defs>' +
        '<filter id="truss-glow" x="-40%" y="-40%" width="180%" height="180%">' +
          '<feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#e8590c" flood-opacity="0.85"></feDropShadow>' +
        '</filter>' +
      '</defs>';

    const base =
      '<title id="truss-svg-title">Схема стропильной системы: односкатная крыша</title>' +
      '<desc id="truss-svg-desc">Длина ската ' + slopeText + ' м, уклон ' + angleDeg + '°.</desc>' +
      '<line x1="18" y1="' + eaveY + '" x2="682" y2="' + eaveY + '" stroke="#9fb3c8" stroke-width="1.5"></line>' +
      '<text x="18" y="' + (eaveY - 6) + '" font-size="11.5" fill="#6b7f92">уровень перекрытия</text>';

    const structure =
      diagramPartOpen("wall", "Стены опоры", "Высокая стена — " + oneFormat.format(rise) +
        " м, низкая стена — 0 м (опирание на мауэрлат).") +
        '<rect x="' + (xL - 9) + '" y="' + highY + '" width="18" height="' + (eaveY - highY) + '" fill="#dbe7f0" stroke="#8aa0b4"></rect>' +
        '<rect x="' + (xR - 9) + '" y="' + eaveY + '" width="18" height="16" rx="2" fill="#dbe7f0" stroke="#8aa0b4"></rect>' +
      '</g>' +
      diagramPartOpen("rafter", "Стропильная нога", "Длина ската " + slopeText + " м, уклон " +
        angleDeg + "°, шаг " + intFormat.format(result.rafterStep) + " мм. Стропил — " +
        result.rafterCount + " шт.") +
        '<line x1="' + xL + '" y1="' + highY + '" x2="' + xR + '" y2="' + eaveY + '" stroke="transparent" stroke-width="22"></line>' +
        '<line x1="' + xL + '" y1="' + highY + '" x2="' + xR + '" y2="' + eaveY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round"></line>' +
        '<text x="' + cx + '" y="' + ((highY + eaveY) / 2 - 14) + '" text-anchor="middle" ' + labelAttrs + '>Скат ' + slopeText + ' м</text>' +
      '</g>';

    const badges =
      '<rect x="18" y="16" width="170" height="30" rx="15" fill="#eaf4fb" stroke="#b9d7ea"></rect>' +
      '<text x="32" y="36" font-size="14" font-weight="700" fill="#145d8a">Односкатная</text>' +
      '<text x="682" y="37" text-anchor="end" font-size="14" font-weight="700" fill="#145d8a">Уклон ' +
        angleDeg + '°</text>';

    return defs + base + structure + badges;
  }

  // Интерактивная 2D-схема поперечного разреза стропильной системы.
  function buildDiagramSvg(result) {
    if (result.roofType === "mansard") {
      return buildMansardDiagramSvg(result);
    }
    if (result.roofType === "shed") {
      return buildShedDiagramSvg(result);
    }

    const scheme = result.scheme;
    const slope = result.slopeLength;
    const height = result.ridgeHeight;
    const halfSpan = Math.sqrt(Math.max(0.01, slope * slope - height * height));
    const span = halfSpan * 2;
    const angleDeg = Math.atan2(height, halfSpan) * 180 / Math.PI;
    const angleText = oneFormat.format(angleDeg);
    const spanText = oneFormat.format(span);
    const heightText = oneFormat.format(height);
    const slopeText = oneFormat.format(slope);
    const schemeTitle = scheme === "finnish" ? "Финская ферма" : "Канадская схема";

    const cx = 350;
    const eaveY = 320;
    const scale = Math.min(480 / span, 195 / height);
    const halfPx = Math.max(100, halfSpan * scale);
    const heightPx = Math.max(50, Math.min(195, height * scale));
    const leftX = cx - halfPx;
    const rightX = cx + halfPx;
    const ridgeY = eaveY - heightPx;
    const midY = (ridgeY + eaveY) / 2;
    const visualAngle = Math.atan2(heightPx, halfPx);
    const arcRadius = Math.min(38, halfPx * 0.35, heightPx * 0.6);
    const arcEndX = leftX + arcRadius * Math.cos(visualAngle);
    const arcEndY = eaveY - arcRadius * Math.sin(visualAngle);
    const xDim = 642;

    const labelAttrs = 'font-size="13.5" fill="#243746" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"';
    const smallLabelAttrs = 'font-size="13" fill="#243746" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"';

    const defs =
      '<defs>' +
        '<marker id="truss-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
          '<path d="M 0 0 L 10 5 L 0 10 Z" fill="#5b6f82"></path>' +
        '</marker>' +
        '<filter id="truss-glow" x="-40%" y="-40%" width="180%" height="180%">' +
          '<feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#e8590c" flood-opacity="0.85"></feDropShadow>' +
        '</filter>' +
      '</defs>';

    const base =
      '<title id="truss-svg-title">Схема стропильной системы: ' + schemeTitle + '</title>' +
      '<desc id="truss-svg-desc">Пролёт ' + spanText + ' м, высота конька ' + heightText +
        ' м, угол наклона скатов ' + angleText + '°. Нажмите на элемент схемы для пояснения.</desc>' +
      '<line x1="18" y1="' + eaveY + '" x2="682" y2="' + eaveY + '" stroke="#9fb3c8" stroke-width="1.5"></line>' +
      '<text x="18" y="' + (eaveY - 6) + '" font-size="11.5" fill="#6b7f92">уровень перекрытия</text>' +
      '<rect x="' + (leftX - 9) + '" y="' + eaveY + '" width="18" height="16" rx="2" fill="#dbe7f0" stroke="#8aa0b4"></rect>' +
      '<rect x="' + (rightX - 9) + '" y="' + eaveY + '" width="18" height="16" rx="2" fill="#dbe7f0" stroke="#8aa0b4"></rect>';

    const dims =
      '<g fill="none" stroke="#5b6f82" stroke-width="1.4">' +
        '<line x1="' + rightX + '" y1="' + eaveY + '" x2="' + (xDim + 8) + '" y2="' + eaveY + '" stroke-dasharray="4 4"></line>' +
        '<line x1="' + (cx + 20) + '" y1="' + ridgeY + '" x2="' + (xDim + 8) + '" y2="' + ridgeY + '" stroke-dasharray="4 4"></line>' +
        '<line x1="' + xDim + '" y1="' + ridgeY + '" x2="' + xDim + '" y2="' + eaveY + '" marker-start="url(#truss-arrow)" marker-end="url(#truss-arrow)"></line>' +
        '<line x1="' + leftX + '" y1="' + (eaveY + 16) + '" x2="' + leftX + '" y2="376"></line>' +
        '<line x1="' + rightX + '" y1="' + (eaveY + 16) + '" x2="' + rightX + '" y2="376"></line>' +
        '<line x1="' + leftX + '" y1="368" x2="' + rightX + '" y2="368" marker-start="url(#truss-arrow)" marker-end="url(#truss-arrow)"></line>' +
      '</g>' +
      '<text x="' + (xDim + 26) + '" y="' + midY + '" transform="rotate(-90 ' + (xDim + 26) + ' ' + midY +
        ')" text-anchor="middle" font-size="14.5" font-weight="700" fill="#243746">Высота ' + heightText + ' м</text>' +
      '<text x="' + cx + '" y="361" text-anchor="middle" font-size="15" font-weight="700" fill="#243746">Пролёт ' + spanText + ' м</text>' +
      '<path d="M ' + (leftX + arcRadius) + ' ' + eaveY + ' A ' + arcRadius + ' ' + arcRadius + ' 0 0 0 ' +
        arcEndX + ' ' + arcEndY + '" fill="none" stroke="#e8590c" stroke-width="2"></path>' +
      '<text x="' + (leftX + arcRadius + 6) + '" y="' +
        (eaveY - Math.max(9, arcRadius * Math.sin(visualAngle)) - 10) +
        '" font-size="13" font-weight="700" fill="#e8590c" stroke="#ffffff" stroke-width="3" paint-order="stroke">α</text>';

    const badges =
      '<rect x="18" y="16" width="180" height="30" rx="15" fill="#eaf4fb" stroke="#b9d7ea"></rect>' +
      '<text x="32" y="36" font-size="14" font-weight="700" fill="#145d8a">' + schemeTitle + '</text>' +
      '<text x="682" y="37" text-anchor="end" font-size="16" font-weight="700" fill="#145d8a">Угол ската α = ' +
        angleText + '°</text>';

    let structure = "";

    if (scheme === "canadian") {
      const postsCount = ceil(result.roofLength / 2.5) + 1;
      const rafterLabel = "Наслонное стропило " + result.rafterSection + " мм";
      const rafterInfo = "Длина ската " + slopeText + " м, угол наклона " + angleText +
        "°, шаг " + intFormat.format(result.rafterStep) +
        " мм. Пара стропил опирается на коньковый прогон и мауэрлат.";
      const ridgeInfo = "Несущий брус 50×200 мм по всей длине крыши — " + oneFormat.format(result.roofLength) +
        " м. Опирается на подконьковые стойки.";
      const postInfo = "Брус 100×100 мм, высота " + heightText + " м; стоек по длине крыши — " +
        postsCount + " шт. с шагом до 2,5 м.";
      const tieInfo = "Доска 50×150 мм, расчётная длина " + oneFormat.format(result.schemeData.tieLength) +
        " м; по одной затяжке на каждую пару стропил (" + result.rafterCount + " шт.).";
      const tieY = eaveY - Math.min(44, heightPx * 0.38);
      const tieHalf = halfPx * (tieY - ridgeY) / (eaveY - ridgeY);
      const tieLabelY = tieY + 18 <= eaveY - 8 ? tieY + 18 : tieY - 9;
      const rafterLabelX = leftX + halfPx * 0.5 - 16;
      const rafterLabelY = midY - 12;

      structure =
        diagramPartOpen("rafter", rafterLabel, rafterInfo) +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="transparent" stroke-width="22" fill="none"></line>' +
          '<line x1="' + rightX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="transparent" stroke-width="22" fill="none"></line>' +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round" fill="none"></line>' +
          '<line x1="' + rightX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round" fill="none"></line>' +
          '<text x="' + rafterLabelX + '" y="' + rafterLabelY + '" text-anchor="end" ' + labelAttrs + '>' + rafterLabel + '</text>' +
        '</g>' +
        diagramPartOpen("ridge", "Коньковый прогон 50×200 мм", ridgeInfo) +
          '<rect x="' + (cx - 26) + '" y="' + (ridgeY + 2) + '" width="52" height="14" rx="3" fill="#8f4f1f"></rect>' +
          '<text x="' + (cx + 34) + '" y="' + (ridgeY - 10) + '" ' + labelAttrs + '>Коньковый прогон 50×200</text>' +
        '</g>' +
        diagramPartOpen("post", "Подконьковая стойка 100×100 мм", postInfo) +
          '<rect x="' + (cx - 9) + '" y="' + (ridgeY + 14) + '" width="18" height="' +
            Math.max(4, eaveY - ridgeY - 14) + '" rx="2" fill="#c98545" stroke="#8f4f1f" stroke-width="1.5"></rect>' +
          '<text x="' + (cx - 16) + '" y="' + (midY - 4) + '" text-anchor="end" ' + smallLabelAttrs + '>Стойка 100×100</text>' +
        '</g>' +
        diagramPartOpen("tie", "Затяжка 50×150 мм", tieInfo) +
          '<line x1="' + (cx - tieHalf) + '" y1="' + tieY + '" x2="' + (cx + tieHalf) + '" y2="' + tieY + '" stroke="transparent" stroke-width="22"></line>' +
          '<line x1="' + (cx - tieHalf) + '" y1="' + tieY + '" x2="' + (cx + tieHalf) + '" y2="' + tieY + '" stroke="#b26a2f" stroke-width="10" stroke-linecap="round"></line>' +
          '<text x="' + (cx + 16) + '" y="' + tieLabelY + '" ' + smallLabelAttrs + '>Затяжка 50×150</text>' +
        '</g>';
    } else {
      const rafterLabel = "Верхний пояс фермы " + result.rafterSection + " мм";
      const rafterInfo = "Длина ската " + slopeText + " м, угол наклона " + angleText +
        "°, шаг ферм " + intFormat.format(result.rafterStep) + " мм. Ферм по длине крыши — " +
        result.rafterCount + " шт.";
      const chordInfo = "Работает на растяжение, расчётная длина " +
        oneFormat.format(result.schemeData.tieLength) + " м; ферм — " + result.rafterCount + " шт.";
      const braceInfo = "Поддерживают верхние пояса и уменьшают прогиб. Соединяются с поясами фанерными накладками или МЗП.";
      const kingInfo = "Вертикальный элемент от конька до нижнего пояса высотой " + heightText + " м.";
      const gussetInfo = "По 4 накладки 300×300 мм на ферму: " + result.schemeData.plywoodSheets +
        " листов ФСФ 12 мм или " + result.schemeData.gussetsCount + " МЗП.";
      const braceBottomLeft = cx - halfPx * 0.55;
      const braceBottomRight = cx + halfPx * 0.55;
      const braceTopLeft = cx - halfPx * 0.5;
      const braceTopRight = cx + halfPx * 0.5;
      const rafterLabelX = leftX + halfPx * 0.5 - 16;
      const rafterLabelY = midY - 12;

      structure =
        diagramPartOpen("chord", "Нижний пояс фермы 50×150 мм", chordInfo) +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + rightX + '" y2="' + eaveY + '" stroke="transparent" stroke-width="22"></line>' +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + rightX + '" y2="' + eaveY + '" stroke="#b26a2f" stroke-width="10" stroke-linecap="round"></line>' +
          '<text x="' + cx + '" y="' + (eaveY + 23) + '" text-anchor="middle" ' + smallLabelAttrs + '>Нижний пояс 50×150</text>' +
        '</g>' +
        diagramPartOpen("rafter", rafterLabel, rafterInfo) +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="transparent" stroke-width="22" fill="none"></line>' +
          '<line x1="' + rightX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="transparent" stroke-width="22" fill="none"></line>' +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round" fill="none"></line>' +
          '<line x1="' + rightX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#145d8a" stroke-width="9" stroke-linecap="round" fill="none"></line>' +
          '<text x="' + rafterLabelX + '" y="' + rafterLabelY + '" text-anchor="end" ' + labelAttrs + '>' + rafterLabel + '</text>' +
        '</g>' +
        diagramPartOpen("brace", "Раскосы фермы", braceInfo) +
          '<line x1="' + braceBottomLeft + '" y1="' + eaveY + '" x2="' + braceTopLeft + '" y2="' + midY + '" stroke="transparent" stroke-width="20"></line>' +
          '<line x1="' + braceBottomRight + '" y1="' + eaveY + '" x2="' + braceTopRight + '" y2="' + midY + '" stroke="transparent" stroke-width="20"></line>' +
          '<line x1="' + braceBottomLeft + '" y1="' + eaveY + '" x2="' + braceTopLeft + '" y2="' + midY + '" stroke="#c98545" stroke-width="7" stroke-linecap="round"></line>' +
          '<line x1="' + braceBottomRight + '" y1="' + eaveY + '" x2="' + braceTopRight + '" y2="' + midY + '" stroke="#c98545" stroke-width="7" stroke-linecap="round"></line>' +
          '<text x="' + (cx + 16) + '" y="' + (midY + 24) + '" ' + smallLabelAttrs + '>Раскосы</text>' +
        '</g>' +
        diagramPartOpen("king", "Стойка фермы", kingInfo) +
          '<rect x="' + (cx - 9) + '" y="' + (ridgeY + 12) + '" width="18" height="' +
            Math.max(4, eaveY - ridgeY - 12) + '" fill="transparent"></rect>' +
          '<rect x="' + (cx - 5) + '" y="' + (ridgeY + 12) + '" width="10" height="' +
            Math.max(4, eaveY - ridgeY - 12) + '" rx="2" fill="#c98545" stroke="#8f4f1f" stroke-width="1.5"></rect>' +
          '<text x="' + (cx + 16) + '" y="' + (midY - 8) + '" ' + smallLabelAttrs + '>Стойка фермы</text>' +
        '</g>' +
        diagramPartOpen("gusset", "Фанерные накладки / МЗП", gussetInfo) +
          '<path d="M ' + cx + ' ' + (ridgeY - 10) + ' L ' + (cx + 15) + ' ' + (ridgeY + 13) + ' L ' + cx + ' ' +
            (ridgeY + 27) + ' L ' + (cx - 15) + ' ' + (ridgeY + 13) + ' Z" fill="#145d8a" fill-opacity="0.9" stroke="#ffffff" stroke-width="1.5"></path>' +
          '<path d="M ' + (leftX - 12) + ' ' + (eaveY + 12) + ' L ' + (leftX + 28) + ' ' + (eaveY + 12) + ' L ' +
            (leftX + 18) + ' ' + (eaveY - 18) + ' L ' + (leftX - 8) + ' ' + (eaveY - 6) +
            ' Z" fill="#145d8a" fill-opacity="0.9" stroke="#ffffff" stroke-width="1.5"></path>' +
          '<path d="M ' + (rightX + 12) + ' ' + (eaveY + 12) + ' L ' + (rightX - 28) + ' ' + (eaveY + 12) + ' L ' +
            (rightX - 18) + ' ' + (eaveY - 18) + ' L ' + (rightX + 8) + ' ' + (eaveY - 6) +
            ' Z" fill="#145d8a" fill-opacity="0.9" stroke="#ffffff" stroke-width="1.5"></path>' +
          '<rect x="' + (cx - 18) + '" y="' + (eaveY - 13) + '" width="36" height="22" rx="3" fill="#145d8a" fill-opacity="0.9" stroke="#ffffff" stroke-width="1.5"></rect>' +
          '<text x="' + (cx + 34) + '" y="' + (ridgeY - 10) + '" ' + labelAttrs + '>Накладки / МЗП</text>' +
        '</g>';
    }

    if (result.roofType === "hip") {
      // Накосные (диагональные) стропила вальмовой крыши.
      structure +=
        diagramPartOpen("hip-rafter", "Накосное (диагональное) стропило", "4 накосных стропила от углов дома к коньку. Укороченные нарожники увеличивают объём стропил на 15 %.") +
          '<line x1="' + leftX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#e8590c" stroke-width="5" stroke-dasharray="10 6" stroke-linecap="round"></line>' +
          '<line x1="' + rightX + '" y1="' + eaveY + '" x2="' + cx + '" y2="' + ridgeY + '" stroke="#e8590c" stroke-width="5" stroke-dasharray="10 6" stroke-linecap="round"></line>' +
          '<text x="' + (cx + 16) + '" y="' + (ridgeY + 44) + '" ' + smallLabelAttrs + '>Накосные стропила (4 шт.)</text>' +
        '</g>';
      badges +=
        '<rect x="208" y="16" width="150" height="30" rx="15" fill="#fdeee3" stroke="#f3c4a3"></rect>' +
        '<text x="222" y="36" font-size="14" font-weight="700" fill="#c2410c">Вальмовая: +15 %</text>';
    }

    return defs + base + dims + structure + badges;
  }

  function renderDiagram(result) {
    if (!diagram) {
      return;
    }

    diagram.innerHTML = buildDiagramSvg(result);
    pinnedDiagramPart = null;
    hoverDiagramPart = null;

    if (diagramInfoOutput) {
      diagramInfoOutput.textContent = defaultDiagramInfo(result.scheme, result.roofType);
    }
  }

  function findDiagramPart(target) {
    return target && typeof target.closest === "function" ? target.closest("[data-part]") : null;
  }

  function refreshDiagramState() {
    if (!diagram) {
      return;
    }

    const activePart = hoverDiagramPart || pinnedDiagramPart;
    diagram.querySelectorAll("[data-part]").forEach((part) => {
      if (part === activePart) {
        part.setAttribute("filter", "url(#truss-glow)");
        part.setAttribute("aria-pressed", "true");
      } else {
        part.removeAttribute("filter");
        part.setAttribute("aria-pressed", "false");
      }
    });

    if (diagramInfoOutput) {
      diagramInfoOutput.textContent = activePart
        ? activePart.getAttribute("data-info")
        : defaultDiagramInfo(getScheme(), getRoofType());
    }
  }

  function calculate() {
    const slopeLength = readClamped(slopeInput, 1, 30, 6);
    const roofLength = readClamped(roofLengthInput, 1, 100, 10);
    const rafterStep = readClamped(rafterStepInput, 300, 1200, 600);
    const rafterSection = rafterSectionSelect.value;
    const obreshetkaStep = readClamped(obreshetkaStepInput, 200, 600, 350);
    const obreshetkaSection = obreshetkaSectionSelect.value;
    const counterSection = counterSectionSelect.value;
    const ridgeHeight = readClamped(ridgeHeightInput, 0.5, 6, 2);
    const scheme = getScheme();
    const roofType = getRoofType();

    // Параметры мансардной ломаной крыши.
    const mansardData = roofType === "mansard" ? {
      lowerSlope: readClamped(lowerSlopeInput, 1, 30, 3.2),
      upperSlope: readClamped(upperSlopeInput, 1, 30, 2.8),
      postHeight: readClamped(mansardPostInput, 1, 4, 2.2),
      roomWidth: readClamped(mansardWidthInput, 2, 12, 4)
    } : null;

    // Вальма: укороченные нарожники дают +15 % к объёму стропил.
    const hipFactor = roofType === "hip" ? 1.15 : 1;

    const rafterArea = sectionArea(rafterSection);
    const obreshetkaArea = sectionArea(obreshetkaSection);
    const counterArea = sectionArea(counterSection);

    // Количество стропил по длине крыши.
    const rafterCount = ceil(roofLength / (rafterStep / 1000)) + 1;

    // Суммарная длина скатов: для ломаной — нижний + верхний.
    const slopeTotal = mansardData
      ? mansardData.lowerSlope + mansardData.upperSlope
      : slopeLength;

    // Нижние и верхние стропильные ноги (шт. на оба ската) для мансарды.
    const lowerLegsCount = mansardData ? 2 * rafterCount : 0;
    const upperLegsCount = mansardData ? 2 * rafterCount : 0;

    let rafterVolume;
    let counterVolume;

    if (mansardData) {
      rafterVolume =
        lowerLegsCount * mansardData.lowerSlope * rafterArea +
        upperLegsCount * mansardData.upperSlope * rafterArea;
      counterVolume =
        lowerLegsCount * mansardData.lowerSlope * counterArea +
        upperLegsCount * mansardData.upperSlope * counterArea;
    } else {
      rafterVolume = rafterCount * slopeLength * rafterArea;
      counterVolume = rafterCount * slopeLength * counterArea;
    }

    rafterVolume *= hipFactor;

    // Обрешётка: ряды по сумме длин скатов, длина каждого — длина крыши.
    const obreshetkaRows = ceil(slopeTotal / (obreshetkaStep / 1000)) + 1;
    const obreshetkaVolume = obreshetkaRows * roofLength * obreshetkaArea;

    const schemeSlope = mansardData ? mansardData.lowerSlope : slopeLength;
    const schemeData = collectScheme(scheme, rafterCount, roofLength, schemeSlope, ridgeHeight);

    // П-образная рама мансарды: стойки, потолочный ригель, два продольных прогона.
    const mansardFrame = mansardData ? (function () {
      const postArea = sectionArea("100x100");
      const beamArea = sectionArea("50x150");
      const postsCount = 2 * rafterCount; // по две стойки на каждую раму стропил.
      const beamVolume = rafterCount * mansardData.roomWidth * beamArea;
      const postsVolume = postsCount * mansardData.postHeight * postArea;
      const purlinsVolume = 2 * roofLength * beamArea; // два продольных прогона.
      const gussetsCount = 4 * rafterCount; // 2 узла излома × 2 стороны × рамы.
      return {
        postsCount,
        postsVolume,
        beamVolume,
        purlinsVolume,
        gussetsCount,
        volume: postsVolume + beamVolume + purlinsVolume
      };
    })() : null;

    const totalVolume = rafterVolume + obreshetkaVolume + counterVolume + schemeData.volume;
    const totalWithReserve = totalVolume * (1 + RESERVE / 100);

    // Досок 6 м по объёму: считаем по суммарному объёму и средней доске 6 м.
    const board6 = 6;
    // Оценка через объём одной доски каждого сечения.
    const rafterBoardVol = board6 * rafterArea;
    const obreshetkaBoardVol = board6 * obreshetkaArea;
    const counterBoardVol = board6 * counterArea;
    const boards =
      safeCeil(rafterVolume * (1 + RESERVE / 100) / rafterBoardVol) +
      safeCeil(obreshetkaVolume * (1 + RESERVE / 100) / obreshetkaBoardVol) +
      safeCeil(counterVolume * (1 + RESERVE / 100) / counterBoardVol) +
      schemeData.boards;

    const weight = totalVolume * WOOD_DENSITY;

    const rafterNote = mansardData
      ? lowerLegsCount + " нижних × " + oneFormat.format(mansardData.lowerSlope) + " м + " +
        upperLegsCount + " верхних × " + oneFormat.format(mansardData.upperSlope) + " м, сечение " + rafterSection + " мм" +
        (roofType === "hip" ? ", +15 % нарожники" : "")
      : rafterCount + " шт. × " + oneFormat.format(slopeLength) + " м, сечение " + rafterSection + " мм" +
        (roofType === "hip" ? ", +15 % на укороченные нарожники, 4 накосных стропила" : "");

    const rows = [
      {
        name: "Стропила",
        note: rafterNote,
        value: decimalFormat.format(rafterVolume) + " м³"
      },
      {
        name: "Обрешётка",
        note: obreshetkaRows + " рядов × " + oneFormat.format(roofLength) + " м (сумма скатов " +
          oneFormat.format(slopeTotal) + " м), сечение " + obreshetkaSection + " мм",
        value: decimalFormat.format(obreshetkaVolume) + " м³"
      },
      {
        name: "Контробрешётка",
        note: (mansardData
          ? lowerLegsCount + " нижних × " + oneFormat.format(mansardData.lowerSlope) + " м + " +
            upperLegsCount + " верхних × " + oneFormat.format(mansardData.upperSlope) + " м"
          : rafterCount + " шт. × " + oneFormat.format(slopeLength) + " м") +
          ", сечение " + counterSection + " мм",
        value: decimalFormat.format(counterVolume) + " м³"
      }
    ];

    if (mansardFrame) {
      rows.push(
        {
          name: "Стойки П-образной рамы",
          note: "Брус 100×100 мм, " + mansardFrame.postsCount + " шт. × " +
            oneFormat.format(mansardData.postHeight) + " м",
          value: decimalFormat.format(mansardFrame.postsVolume) + " м³"
        },
        {
          name: "Потолочный ригель",
          note: "Доска 50×150 мм, " + rafterCount + " шт. × " + oneFormat.format(mansardData.roomWidth) + " м",
          value: decimalFormat.format(mansardFrame.beamVolume) + " м³"
        },
        {
          name: "Продольные прогоны",
          note: "Доска 50×150 мм, 2 прогона × " + oneFormat.format(roofLength) + " м",
          value: decimalFormat.format(mansardFrame.purlinsVolume) + " м³"
        },
        {
          name: "Накладки на узлы излома",
          note: "Фанера ФСФ 12 мм или перфорированные пластины: " + mansardFrame.gussetsCount +
            " шт. (2 узла × 2 стороны на каждую раму)",
          value: intFormat.format(mansardFrame.gussetsCount) + " шт."
        }
      );
    }

    if (roofType === "hip") {
      rows.push({
        name: "Накосные стропила",
        note: "Диагональные стропила вальмовой крыши, сечение " + rafterSection + " мм",
        value: "4 шт."
      });
    }

    schemeData.items.forEach((item) => {
      rows.push({
        name: item.name,
        note: item.note + ", с запасом 10 %",
        value: decimalFormat.format(item.volume) + " м³ / " + item.boards + " шт. 6 м"
      });
    });

    if (scheme === "finnish") {
      rows.push({
        name: "Фанерные накладки / МЗП",
        note: "По 4 накладки 300×300 мм на ферму: фанера ФСФ 12 мм, лист 1,25 × 2,5 м; альтернатива — МЗП",
        value: intFormat.format(schemeData.plywoodSheets) + " листов фанеры / " +
          intFormat.format(schemeData.gussetsCount) + " МЗП"
      });
    }

    rows.push(
      {
        name: "Итого объём",
        note: "Сумма по всем элементам",
        value: decimalFormat.format(totalVolume) + " м³"
      },
      {
        name: "С запасом 10 %",
        note: "На подрезку и отходы",
        value: decimalFormat.format(totalWithReserve) + " м³"
      },
      {
        name: "Досок 6 м",
        note: "Все сечения суммарно",
        value: intFormat.format(boards) + " шт."
      },
      {
        name: "Вес конструкции",
        note: "Плотность 500 кг/м³",
        value: intFormat.format(Math.round(weight)) + " кг"
      }
    );

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = decimalFormat.format(totalWithReserve) + " м³";

    rafterCountOutput.textContent = intFormat.format(rafterCount) + " шт.";
    rafterVolumeOutput.textContent = decimalFormat.format(rafterVolume) + " м³";
    obreshetkaVolumeOutput.textContent = decimalFormat.format(obreshetkaVolume) + " м³";
    counterVolumeOutput.textContent = decimalFormat.format(counterVolume) + " м³";
    totalVolumeOutput.textContent = decimalFormat.format(totalWithReserve) + " м³";
    boardsOutput.textContent = intFormat.format(boards) + " шт.";
    weightOutput.textContent = intFormat.format(Math.round(weight)) + " кг";
    schemeLumberOutput.textContent = decimalFormat.format(schemeData.volume) + " м³";
    schemeConnectorsOutput.textContent = scheme === "finnish"
      ? intFormat.format(schemeData.plywoodSheets) + " листов фанеры / " + intFormat.format(schemeData.gussetsCount) + " МЗП"
      : "не требуется";

    if (mansardFrame) {
      lowerLegsOutput.textContent = intFormat.format(lowerLegsCount) + " шт.";
      upperLegsOutput.textContent = intFormat.format(upperLegsCount) + " шт.";
      mansardFrameOutput.textContent = mansardFrame.postsCount + " стоек, " + rafterCount +
        " ригелей, 2 прогона";
      bendGussetsOutput.textContent = intFormat.format(mansardFrame.gussetsCount) + " шт.";
    }

    const roofTypeText = roofType === "mansard"
      ? "Мансардная ломаная крыша: " + lowerLegsCount + " нижних и " + upperLegsCount +
        " верхних стропильных ног, П-образная рама мансарды (" + decimalFormat.format(mansardFrame.volume) +
        " м³) и " + mansardFrame.gussetsCount + " накладок на узлы излома"
      : roofType === "hip"
        ? "Вальмовая крыша: 4 накосных стропила, объём стропил увеличен на 15 % на укороченные нарожники"
        : roofType === "shed"
          ? "Односкатная крыша"
          : "Двускатная классическая крыша";

    const schemeText = scheme === "canadian"
      ? "Канадская схема: коньковый прогон 50×200, подконьковые стойки 100×100, затяжки 50×150"
      : "Финская схема: " + rafterCount + " ферм на фанерных накладках (" +
        schemeData.plywoodSheets + " листов ФСФ 12 мм) или МЗП (" + schemeData.gussetsCount +
        " пластин), нижний пояс ферм 50×150";

    const recommendation = roofTypeText + ". Стропил: " + rafterCount + " шт. с шагом " +
      intFormat.format(rafterStep) + " мм. " + schemeText + " — дополнительно " +
      decimalFormat.format(schemeData.volume) + " м³ пиломатериала. Общий объём пиломатериала с запасом 10 % — " +
      decimalFormat.format(totalWithReserve) + " м³, вес около " + intFormat.format(Math.round(weight)) +
      " кг. Проверьте сечение и шаг по нагрузке и пролёту.";
    recommendationOutput.textContent = recommendation;

    lastResult = {
      slopeLength,
      roofLength,
      rafterStep,
      rafterSection,
      obreshetkaStep,
      obreshetkaSection,
      counterSection,
      ridgeHeight,
      scheme,
      roofType,
      mansardData,
      mansardFrame,
      slopeTotal,
      lowerLegsCount,
      upperLegsCount,
      schemeData,
      rafterCount,
      rafterVolume,
      obreshetkaVolume,
      counterVolume,
      totalVolume,
      totalWithReserve,
      boards,
      weight,
      recommendation
    };

    renderDiagram(lastResult);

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
    const lines = [];
    lines.push("МастерРасчёт — расчёт стропильной системы");
    lines.push("Тип крыши: " + (result.roofType === "mansard"
      ? "мансардная ломаная (с П-образной рамой)"
      : result.roofType === "shed"
        ? "односкатная"
        : result.roofType === "hip"
          ? "вальмовая (четырёхскатная)"
          : "двускатная классическая"));
    if (result.mansardData) {
      lines.push("Нижний (крутой) скат: " + oneFormat.format(result.mansardData.lowerSlope) + " м");
      lines.push("Верхний (пологий) скат: " + oneFormat.format(result.mansardData.upperSlope) + " м");
      lines.push("Высота боковой стойки мансарды: " + oneFormat.format(result.mansardData.postHeight) + " м");
      lines.push("Ширина комнаты мансарды (ригель): " + oneFormat.format(result.mansardData.roomWidth) + " м");
    } else {
      lines.push("Длина ската: " + oneFormat.format(result.slopeLength) + " м");
    }
    lines.push("Длина крыши по коньку: " + oneFormat.format(result.roofLength) + " м");
    lines.push("Шаг стропил: " + intFormat.format(result.rafterStep) + " мм, сечение " + result.rafterSection + " мм");
    lines.push("Шаг обрешётки: " + intFormat.format(result.obreshetkaStep) + " мм, сечение " + result.obreshetkaSection + " мм");
    lines.push("Контрбрус: " + result.counterSection + " мм");
    lines.push("Схема стропил: " + (result.scheme === "canadian"
      ? "канадская (коньковый прогон + стойки + наслонные стропила с затяжками)"
      : "финская (фермы на фанерных накладках / МЗП)"));
    lines.push("Высота подконьковой стойки / фермы: " + oneFormat.format(result.ridgeHeight) + " м");
    lines.push("");
    if (result.mansardData) {
      lines.push("Нижние стропильные ноги: " + result.lowerLegsCount + " шт.");
      lines.push("Верхние стропильные ноги: " + result.upperLegsCount + " шт.");
      lines.push("П-образная рама: " + result.mansardFrame.postsCount + " стоек, " +
        result.rafterCount + " ригелей, 2 продольных прогона, " +
        decimalFormat.format(result.mansardFrame.volume) + " м³");
      lines.push("Накладки на узлы излома: " + result.mansardFrame.gussetsCount + " шт.");
    } else {
      lines.push("Стропильные ноги: " + result.rafterCount + " шт.");
    }
    if (result.roofType === "hip") {
      lines.push("Накосные стропила: 4 шт., объём стропил с коэффициентом 1,15 (нарожники)");
    }
    lines.push("Объём стропил: " + decimalFormat.format(result.rafterVolume) + " м³");
    lines.push("Объём обрешётки: " + decimalFormat.format(result.obreshetkaVolume) + " м³");
    lines.push("Объём контробрешётки: " + decimalFormat.format(result.counterVolume) + " м³");
    result.schemeData.items.forEach((item) => {
      lines.push("- " + item.name + ": " + decimalFormat.format(item.volume) + " м³, " +
        item.boards + " шт. 6 м (" + item.note + ")");
    });
    if (result.scheme === "finnish") {
      lines.push("- Фанера ФСФ 12 мм: " + result.schemeData.plywoodSheets +
        " листов 1,25 × 2,5 м, либо МЗП: " + result.schemeData.gussetsCount + " шт.");
    }
    lines.push("Общий объём: " + decimalFormat.format(result.totalVolume) + " м³");
    lines.push("С запасом 10 %: " + decimalFormat.format(result.totalWithReserve) + " м³");
    lines.push("Досок 6 м: " + result.boards + " шт.");
    lines.push("Вес конструкции: " + intFormat.format(Math.round(result.weight)) + " кг");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Сечения и шаг проверяйте по нагрузке.");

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
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) {
        syncScheme();
        syncRoofType();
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

    if (diagram) {
      diagram.addEventListener("click", (event) => {
        const part = findDiagramPart(event.target);
        if (!part) {
          return;
        }
        pinnedDiagramPart = pinnedDiagramPart === part ? null : part;
        refreshDiagramState();
      });

      diagram.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") {
          return;
        }
        const part = findDiagramPart(event.target);
        if (!part) {
          return;
        }
        event.preventDefault();
        pinnedDiagramPart = pinnedDiagramPart === part ? null : part;
        refreshDiagramState();
      });

      diagram.addEventListener("mouseover", (event) => {
        const part = findDiagramPart(event.target);
        if (!part || part === hoverDiagramPart) {
          return;
        }
        hoverDiagramPart = part;
        refreshDiagramState();
      });

      diagram.addEventListener("mouseout", (event) => {
        const part = findDiagramPart(event.target);
        if (!part || part !== hoverDiagramPart) {
          return;
        }
        if (event.relatedTarget && part.contains(event.relatedTarget)) {
          return;
        }
        hoverDiagramPart = null;
        refreshDiagramState();
      });

      diagram.addEventListener("focusin", (event) => {
        const part = findDiagramPart(event.target);
        if (!part) {
          return;
        }
        hoverDiagramPart = part;
        refreshDiagramState();
      });

      diagram.addEventListener("focusout", (event) => {
        const part = findDiagramPart(event.target);
        if (!part || part !== hoverDiagramPart) {
          return;
        }
        hoverDiagramPart = null;
        refreshDiagramState();
      });
    }

    copyButton.addEventListener("click", copyEstimate);

    syncScheme();
    syncRoofType();
    calculate();
  }

  initialize();
})();
