// Калькулятор ламината и подложки.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:laminate:v1";

  // Партнёрская кнопка: реальный партнёрский ID/ссылка вписывается вместо заглушки.
  const PARTNER_PARAM = "PARTNER_PLACEHOLDER=1";
  // Яндекс Метрика подключена в assets/export-estimate.js (счётчик 115211999).
  const METRIKA_COUNTER_ID = 115211999;
  const AFFILIATE_GOAL = "aff_laminate";

  // Схема разбежки швов: смещение соседних рядов и доля дополнительного расхода
  // на подрезку. extra применяется только к количеству досок/упаковок и НЕ влияет
  // на «площадь с запасом по способу укладки», подложку и её стоимость.
  const STAGGER = {
    half: { name: "1/2 (шахматка)", offset: 0.5, extra: 0 },
    third: { name: "1/3", offset: 1 / 3, extra: 0.01 },
    quarter: { name: "1/4", offset: 0.25, extra: 0.02 },
    random: { name: "случайная (10–90 см)", offset: null, extra: 0.02 }
  };
  const DEFAULT_STAGGER = "third";

  // Технологический зазор от стен: в расчёте площади не участвует,
  // используется только для чертежа схемы укладки.
  const WALL_GAP_MM = 10;

  const LAYING = {
    half: { name: "Прямая со смещением 1/2", reserve: 5 },
    deck: { name: "Прямая палубная / вразбежку", reserve: 7 },
    diagonal: { name: "По диагонали 45°", reserve: 15 },
    herringbone: { name: "Ёлочка", reserve: 15 },
    custom: { name: "Свой запас", reserve: null }
  };

  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modeRadios = document.querySelectorAll('input[name="area-mode"]');
  const modeOptions = document.querySelectorAll("[data-mode-option]");
  const dimsBlock = document.getElementById("dims-block");
  const areaBlock = document.getElementById("area-block");

  const roomLengthInput = document.getElementById("room-length");
  const roomWidthInput = document.getElementById("room-width");
  const roomAreaInput = document.getElementById("room-area");
  const deductInput = document.getElementById("deduct-area");

  const layingSelect = document.getElementById("laying-method");
  const reserveInput = document.getElementById("reserve-percent");

  const boardLengthInput = document.getElementById("board-length");
  const boardWidthInput = document.getElementById("board-width");
  const boardsPackInput = document.getElementById("boards-pack");
  const priceModeSelect = document.getElementById("price-mode");
  const priceInput = document.getElementById("price-value");
  const priceSuffix = document.getElementById("price-suffix");

  const underlayAreaInput = document.getElementById("underlay-area");
  const underlayPriceInput = document.getElementById("underlay-price");

  const staggerRadios = document.querySelectorAll('input[name="stagger"]');
  const staggerOptions = document.querySelectorAll("[data-stagger-option]");

  const layPlanSvg = document.getElementById("lay-plan-svg");
  const layPlanCaption = document.getElementById("lay-plan-caption");
  const printPlanButton = document.getElementById("print-plan");

  const netAreaOutput = document.getElementById("net-area");
  const areaReserveOutput = document.getElementById("area-reserve");
  const packsOutput = document.getElementById("packs-count");
  const packsNote = document.getElementById("packs-note");
  const boardsOutput = document.getElementById("boards-count");
  const underlayOutput = document.getElementById("underlay-count");
  const laminateCostOutput = document.getElementById("laminate-cost");
  const underlayCostOutput = document.getElementById("underlay-cost");
  const totalCostOutput = document.getElementById("total-cost");

  const affiliateBox = document.getElementById("affiliate-buy");
  const affiliateLink = document.getElementById("affiliate-buy-link");

  const copyButton = document.getElementById("copy-estimate");
  const saveButton = document.getElementById("save-estimate");
  const saveStatus = document.getElementById("save-status");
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
    const checked = document.querySelector('input[name="area-mode"]:checked');
    return checked && checked.value === "area" ? "area" : "dims";
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();

    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    dimsBlock.hidden = mode !== "dims";
    areaBlock.hidden = mode !== "area";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function syncReserve() {
    const method = LAYING[layingSelect.value];
    if (method && method.reserve !== null) {
      reserveInput.value = String(method.reserve);
    }
  }

  function getSchemeKey() {
    const checked = document.querySelector('input[name="stagger"]:checked');
    return checked && Object.prototype.hasOwnProperty.call(STAGGER, checked.value)
      ? checked.value
      : DEFAULT_STAGGER;
  }

  function getScheme() {
    return STAGGER[getSchemeKey()] || STAGGER[DEFAULT_STAGGER];
  }

  function syncStagger(shouldRecalculate) {
    const key = getSchemeKey();
    staggerOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function calculate() {
    const mode = getMode();
    let grossArea;

    if (mode === "area") {
      grossArea = readClamped(roomAreaInput, 0, 100000, 0);
    } else {
      const length = readClamped(roomLengthInput, 0, 500, 0);
      const width = readClamped(roomWidthInput, 0, 500, 0);
      grossArea = length * width;
    }

    const deduct = readClamped(deductInput, 0, 100000, 0);
    const netArea = Math.max(grossArea - deduct, 0);
    const reserve = readClamped(reserveInput, 0, 100, 0);
    const areaReserve = netArea * (1 + reserve / 100);

    const boardLength = readClamped(boardLengthInput, 100, 5000, 1380);
    const boardWidth = readClamped(boardWidthInput, 50, 1000, 193);
    const boardsPack = Math.floor(readClamped(boardsPackInput, 1, 100, 8));
    const price = readClamped(priceInput, 0, 1000000, 0);
    const priceMode = priceModeSelect.value;

    const boardArea = (boardLength * boardWidth) / 1000000;
    const packArea = boardArea * boardsPack;

    // Схема разбежки добавляет расход на подрезку: эффективная площадь пачки
    // уменьшается на extra, поэтому упаковок становится больше. Площадь с запасом,
    // подложка и их стоимости не изменяются.
    const scheme = getScheme();
    const effectivePackArea = packArea * (1 - scheme.extra);

    const packs = effectivePackArea > 0 ? safeCeil(areaReserve / effectivePackArea) : 0;
    const boardsTotal = packs * boardsPack;
    const purchasedArea = packs * packArea;

    const pricePerPack = priceMode === "m2" ? price * packArea : price;
    const laminateCost = packs * pricePerPack;

    const underlayArea = readClamped(underlayAreaInput, 0.5, 200, 10);
    const underlayPrice = readClamped(underlayPriceInput, 0, 1000000, 0);
    const underlayRolls = underlayArea > 0 ? safeCeil(areaReserve / underlayArea) : 0;
    const underlayCost = underlayRolls * underlayPrice;

    const totalCost = laminateCost + underlayCost;

    netAreaOutput.textContent = numberFormat2.format(netArea) + " м²";
    areaReserveOutput.textContent = numberFormat2.format(areaReserve) + " м²";
    packsOutput.textContent = intFormat.format(packs) + " шт.";
    packsNote.textContent = "пачка " + numberFormat2.format(packArea) + " м² · куплено " +
      numberFormat2.format(purchasedArea) + " м²";
    boardsOutput.textContent = intFormat.format(boardsTotal) + " шт.";
    underlayOutput.textContent = intFormat.format(underlayRolls) + " шт.";
    laminateCostOutput.textContent = moneyFormat.format(Math.round(laminateCost)) + " ₽";
    underlayCostOutput.textContent = moneyFormat.format(Math.round(underlayCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    lastResult = {
      mode,
      grossArea,
      deduct,
      netArea,
      reserve,
      areaReserve,
      boardLength,
      boardWidth,
      boardsPack,
      packArea,
      packs,
      boardsTotal,
      purchasedArea,
      price,
      priceMode,
      pricePerPack,
      laminateCost,
      underlayArea,
      underlayRolls,
      underlayCost,
      totalCost,
      schemeKey: getSchemeKey(),
      schemeExtra: scheme.extra
    };

    updateAffiliate(lastResult);
    renderLayPlan();

    return lastResult;
  }

  // Ссылка на партнёра строится прямо в браузере из параметров расчёта.
  function buildAffiliateUrl(result) {
    const query = "ламинат " + result.packs + " уп";
    return "https://market.yandex.ru/search?text=" + encodeURIComponent(query) +
      "&" + PARTNER_PARAM;
  }

  function trackAffiliateGoal() {
    const counter = window["yaCounter" + METRIKA_COUNTER_ID];
    if (counter && typeof counter.reachGoal === "function") {
      counter.reachGoal(AFFILIATE_GOAL);
      return;
    }
    if (typeof window.ym === "function") {
      window.ym(METRIKA_COUNTER_ID, "reachGoal", AFFILIATE_GOAL);
    }
  }

  function updateAffiliate(result) {
    if (!affiliateBox || !affiliateLink) {
      return;
    }

    const hasResult = Boolean(result) && result.areaReserve > 0;
    affiliateBox.hidden = !hasResult;

    if (hasResult) {
      affiliateLink.href = buildAffiliateUrl(result);
    } else {
      affiliateLink.setAttribute("href", "#");
    }
  }

  // ---------- SVG-визуализация раскладки (только в браузере, без библиотек) ----------

  function fmtMm(value) {
    return Math.round(value * 10) / 10;
  }

  function renderLayPlan() {
    if (!layPlanSvg) {
      return;
    }

    const roomLengthM = readClamped(roomLengthInput, 0, 500, 4);
    const roomWidthM = readClamped(roomWidthInput, 0, 500, 3);
    const boardLength = readClamped(boardLengthInput, 100, 5000, 1380);
    const boardWidth = readClamped(boardWidthInput, 50, 1000, 193);
    const scheme = getScheme();
    const laying = layingSelect.value;

    const roomW = roomLengthM * 1000;
    const roomH = roomWidthM * 1000;
    const gap = WALL_GAP_MM;
    const innerW = Math.max(roomW - 2 * gap, 0);
    const innerH = Math.max(roomH - 2 * gap, 0);

    if (roomW <= 0 || roomH <= 0 || boardLength <= 0 || boardWidth <= 0) {
      layPlanSvg.innerHTML = "";
      if (layPlanCaption) {
        layPlanCaption.textContent = "Укажите размеры комнаты и формат доски.";
      }
      return;
    }

    const rows = Math.max(1, Math.floor(innerH / boardWidth));
    const angle = (laying === "diagonal" || laying === "herringbone") ? 45 : 0;
    const pad = 60;
    const viewW = roomW + pad * 2;
    const viewH = roomH + pad * 2;

    // Смещение ряда: чётные ряды у стены, нечётные — сдвиг по схеме.
    // Для «случайной» — детерминированный псевдослучайный сдвиг 10–90 см,
    // стабильный при перерисовке.
    const rowOffset = function (rowIndex) {
      if (scheme.offset === null) {
        return 100 + ((rowIndex * 137 + 71) % 81) * 10;
      }
      return (rowIndex % 2) * scheme.offset * boardLength;
    };

    const maxBoards = 600;
    let boardCount = 0;
    let truncated = false;
    let boards = "";

    for (let row = 0; row < rows && !truncated; row += 1) {
      const y = gap + row * boardWidth;
      const offset = rowOffset(row);
      let x = gap - offset;

      while (x < gap + innerW) {
        if (boardCount >= maxBoards) {
          truncated = true;
          break;
        }
        const isCut = x < gap - 0.5 || x + boardLength > gap + innerW + 0.5;
        boards += '<rect class="lay-plan__board' + (isCut ? " lay-plan__board--cut" : "") +
          '" x="' + fmtMm(x) + '" y="' + fmtMm(y) + '" width="' + fmtMm(boardLength) +
          '" height="' + fmtMm(boardWidth) + '"/>';
        boardCount += 1;
        x += boardLength;
        if (isCut) {
          break;
        }
      }
    }

    const arrowY = roomH + 32;
    const arrowLen = Math.min(roomW, 420);
    const arrow =
      '<g class="lay-plan__arrow">' +
      '<line x1="0" y1="' + fmtMm(arrowY) + '" x2="' + fmtMm(arrowLen - 12) + '" y2="' + fmtMm(arrowY) + '"/>' +
      '<polygon points="' + fmtMm(arrowLen) + "," + fmtMm(arrowY) + " " +
        fmtMm(arrowLen - 14) + "," + fmtMm(arrowY - 6) + " " +
        fmtMm(arrowLen - 14) + "," + fmtMm(arrowY + 6) + '"/>' +
      "</g>";

    const rotation = angle
      ? '<g transform="rotate(' + angle + " " + fmtMm(roomW / 2) + " " + fmtMm(roomH / 2) + ')">'
      : "";
    const rotationEnd = angle ? "</g>" : "";

    layPlanSvg.innerHTML =
      '<svg viewBox="0 0 ' + fmtMm(viewW) + " " + fmtMm(viewH) + '" role="img" ' +
      'aria-label="Схема укладки ламината" preserveAspectRatio="xMidYMid meet">' +
      '<defs><clipPath id="lay-plan-room"><rect x="0" y="0" width="' + fmtMm(roomW) +
      '" height="' + fmtMm(roomH) + '"/></clipPath></defs>' +
      '<g transform="translate(' + pad + "," + pad + ')">' +
      '<rect class="lay-plan__room" x="0" y="0" width="' + fmtMm(roomW) +
      '" height="' + fmtMm(roomH) + '"/>' +
      '<g clip-path="url(#lay-plan-room)">' + rotation + boards + rotationEnd + "</g>" +
      '<rect class="lay-plan__gap" x="' + fmtMm(gap) + '" y="' + fmtMm(gap) + '" width="' +
      fmtMm(innerW) + '" height="' + fmtMm(innerH) + '"/>' +
      '<rect class="lay-plan__room-border" x="0" y="0" width="' + fmtMm(roomW) +
      '" height="' + fmtMm(roomH) + '"/>' +
      arrow +
      "</g></svg>";

    if (layPlanCaption) {
      const directionName = laying === "diagonal"
        ? "диагональ 45°"
        : laying === "herringbone"
          ? "ёлочка (упрощённо как диагональ 45°)"
          : (LAYING[laying] || LAYING.half).name;
      layPlanCaption.textContent =
        "Комната " + numberFormat2.format(roomLengthM) + " × " + numberFormat2.format(roomWidthM) +
        " м · доска " + intFormat.format(boardLength) + " × " + intFormat.format(boardWidth) +
        " мм · схема разбежки: " + scheme.name + " · направление: " + directionName +
        " · рядов: " + rows + (truncated ? " · показана часть раскладки" : "");
    }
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
    lines.push("МастерРасчёт — смета: ламинат и подложка");
    lines.push("Способ укладки: " + (LAYING[layingSelect.value] || LAYING.half).name);
    lines.push("Схема разбежки: " + getScheme().name);
    lines.push("Запас: " + intFormat.format(result.reserve) + " %");
    lines.push("Доска: " + intFormat.format(result.boardLength) + " × " +
      intFormat.format(result.boardWidth) + " мм, " + result.boardsPack + " шт. в пачке");
    lines.push("");
    lines.push("Итоги:");
    lines.push("Чистая площадь: " + numberFormat2.format(result.netArea) + " м²");
    lines.push("Площадь с запасом: " + numberFormat2.format(result.areaReserve) + " м²");
    lines.push("Упаковок ламината: " + intFormat.format(result.packs) + " шт.");
    lines.push("Досок всего: " + intFormat.format(result.boardsTotal) + " шт.");
    lines.push("Купленная площадь: " + numberFormat2.format(result.purchasedArea) + " м²");
    lines.push("Упаковок подложки: " + intFormat.format(result.underlayRolls) + " шт.");
    lines.push("Ламинат: " + moneyFormat.format(Math.round(result.laminateCost)) + " ₽");
    lines.push("Подложка: " + moneyFormat.format(Math.round(result.underlayCost)) + " ₽");
    lines.push("Итого: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте размеры комнаты и формат упаковки.");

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

  function collectState() {
    return {
      version: 1,
      mode: getMode(),
      roomLength: readClamped(roomLengthInput, 0, 500, 4),
      roomWidth: readClamped(roomWidthInput, 0, 500, 3),
      roomArea: readClamped(roomAreaInput, 0, 100000, 12),
      deduct: readClamped(deductInput, 0, 100000, 0),
      laying: layingSelect.value,
      stagger: getSchemeKey(),
      reserve: readClamped(reserveInput, 0, 100, 5),
      boardLength: readClamped(boardLengthInput, 100, 5000, 1380),
      boardWidth: readClamped(boardWidthInput, 50, 1000, 193),
      boardsPack: readClamped(boardsPackInput, 1, 100, 8),
      priceMode: priceModeSelect.value,
      price: readClamped(priceInput, 0, 1000000, 0),
      underlayArea: readClamped(underlayAreaInput, 0.5, 200, 10),
      underlayPrice: readClamped(underlayPriceInput, 0, 1000000, 0),
      savedAt: new Date().toISOString()
    };
  }

  function saveEstimate() {
    const state = collectState();

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const time = new Date(state.savedAt).toLocaleString("ru-RU", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
      saveStatus.textContent = "Смета сохранена в браузере: " + time;
      showToast("Смета сохранена");
    } catch (error) {
      saveStatus.textContent = "Не удалось сохранить: хранилище браузера недоступно.";
      showToast("Сохранение недоступно");
    }
  }

  function applyState(state) {
    if (!state || typeof state !== "object") {
      return false;
    }

    const mode = state.mode === "area" ? "area" : "dims";
    modeRadios.forEach((radio) => {
      radio.checked = radio.value === mode;
    });

    if (Number.isFinite(Number(state.roomLength))) {
      roomLengthInput.value = clamp(Number(state.roomLength), 0, 500);
    }
    if (Number.isFinite(Number(state.roomWidth))) {
      roomWidthInput.value = clamp(Number(state.roomWidth), 0, 500);
    }
    if (Number.isFinite(Number(state.roomArea))) {
      roomAreaInput.value = clamp(Number(state.roomArea), 0, 100000);
    }
    if (Number.isFinite(Number(state.deduct))) {
      deductInput.value = clamp(Number(state.deduct), 0, 100000);
    }
    if (Object.prototype.hasOwnProperty.call(LAYING, state.laying)) {
      layingSelect.value = state.laying;
    }
    if (Object.prototype.hasOwnProperty.call(STAGGER, state.stagger)) {
      const staggerRadio = document.querySelector(
        'input[name="stagger"][value="' + state.stagger + '"]'
      );
      if (staggerRadio) {
        staggerRadio.checked = true;
      }
    }
    if (Number.isFinite(Number(state.reserve))) {
      reserveInput.value = clamp(Number(state.reserve), 0, 100);
    }
    if (Number.isFinite(Number(state.boardLength))) {
      boardLengthInput.value = clamp(Number(state.boardLength), 100, 5000);
    }
    if (Number.isFinite(Number(state.boardWidth))) {
      boardWidthInput.value = clamp(Number(state.boardWidth), 50, 1000);
    }
    if (Number.isFinite(Number(state.boardsPack))) {
      boardsPackInput.value = clamp(Math.floor(Number(state.boardsPack)), 1, 100);
    }
    if (state.priceMode === "m2" || state.priceMode === "pack") {
      priceModeSelect.value = state.priceMode;
    }
    if (Number.isFinite(Number(state.price))) {
      priceInput.value = clamp(Number(state.price), 0, 1000000);
    }
    if (Number.isFinite(Number(state.underlayArea))) {
      underlayAreaInput.value = clamp(Number(state.underlayArea), 0.5, 200);
    }
    if (Number.isFinite(Number(state.underlayPrice))) {
      underlayPriceInput.value = clamp(Number(state.underlayPrice), 0, 1000000);
    }

    syncMode(false);
    updatePriceSuffix();
    calculate();
    return true;
  }

  function loadSavedEstimate() {
    let raw = null;

    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return false;
    }

    if (!raw) {
      return false;
    }

    try {
      const state = JSON.parse(raw);
      if (applyState(state)) {
        saveStatus.textContent = "Загружена сохранённая смета из этого браузера.";
        return true;
      }
    } catch (error) {
      return false;
    }

    return false;
  }

  function updatePriceSuffix() {
    priceSuffix.textContent = priceModeSelect.value === "m2" ? "₽/м²" : "₽/пачка";
  }

  function initialize() {
    if (!dimsBlock) {
      return;
    }

    modeRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncMode());
    });

    staggerRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncStagger());
    });

    layingSelect.addEventListener("change", () => {
      syncReserve();
      calculate();
    });

    priceModeSelect.addEventListener("change", () => {
      const boardLength = readClamped(boardLengthInput, 100, 5000, 1380);
      const boardWidth = readClamped(boardWidthInput, 50, 1000, 193);
      const boardsPack = Math.floor(readClamped(boardsPackInput, 1, 100, 8));
      const packArea = (boardLength * boardWidth * boardsPack) / 1000000;
      const previous = toNumber(priceInput.value, 0);

      // Переводим цену между м² и пачкой по площади упаковки.
      if (previous > 0 && packArea > 0) {
        const converted = priceModeSelect.value === "m2" ? previous / packArea : previous * packArea;
        priceInput.value = String(Math.round(converted * 100) / 100);
      }
      updatePriceSuffix();
      calculate();
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== layingSelect && event.target !== priceModeSelect) {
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
    saveButton.addEventListener("click", saveEstimate);

    if (affiliateLink) {
      affiliateLink.addEventListener("click", (event) => {
        event.preventDefault();
        const result = lastResult || calculate();
        if (!result || result.areaReserve <= 0) {
          return;
        }
        trackAffiliateGoal();
        window.open(buildAffiliateUrl(result), "_blank", "noopener");
      });
    }

    if (printPlanButton) {
      printPlanButton.addEventListener("click", function () {
        document.body.classList.add("printing-plan");
        window.print();
      });
    }
    window.addEventListener("afterprint", function () {
      document.body.classList.remove("printing-plan");
    });

    const restored = loadSavedEstimate();

    if (!restored) {
      syncMode(false);
      syncReserve();
      syncStagger(false);
      updatePriceSuffix();
      calculate();
    }
  }

  initialize();
})();
