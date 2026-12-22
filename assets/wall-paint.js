// Калькулятор краски и грунтовки для стен.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:wall-paint:v1";

  const SURFACES = {
    smooth: { name: "Гладкая шпаклёвка", factor: 1 },
    wallpaper: { name: "Обои под покраску", factor: 1.15 },
    texture: { name: "Фактурная штукатурка / кирпич", factor: 1.35 }
  };

  const PRIMER_RATE = 0.15; // л/м² на слой
  const RESERVE = 10;

  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modeRadios = document.querySelectorAll('input[name="perimeter-mode"]');
  const modeOptions = document.querySelectorAll("[data-mode-option]");
  const dimsBlock = document.getElementById("dims-block");
  const perimeterBlock = document.getElementById("perimeter-block");

  const roomLengthInput = document.getElementById("room-length");
  const roomWidthInput = document.getElementById("room-width");
  const perimeterInput = document.getElementById("room-perimeter");
  const heightInput = document.getElementById("wall-height");

  const deductionsBody = document.getElementById("deductions-body");
  const rowTemplate = document.getElementById("row-template");
  const addRowButton = document.getElementById("add-row");

  const surfaceSelect = document.getElementById("surface-type");
  const rateModeSelect = document.getElementById("rate-mode");
  const rateInput = document.getElementById("rate-value");
  const rateSuffix = document.getElementById("rate-suffix");
  const layersSelect = document.getElementById("layers-count");
  const canVolumeInput = document.getElementById("can-volume");
  const canPriceInput = document.getElementById("can-price");

  const primerLayersSelect = document.getElementById("primer-layers");
  const primerCanInput = document.getElementById("primer-can");
  const primerPriceInput = document.getElementById("primer-price");

  const wallAreaOutput = document.getElementById("wall-area");
  const wallNote = document.getElementById("wall-note");
  const paintVolumeOutput = document.getElementById("paint-volume");
  const paintCansOutput = document.getElementById("paint-cans");
  const primerVolumeOutput = document.getElementById("primer-volume");
  const primerCansOutput = document.getElementById("primer-cans");
  const paintCostOutput = document.getElementById("paint-cost");
  const primerCostOutput = document.getElementById("primer-cost");
  const totalCostOutput = document.getElementById("total-cost");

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
    const checked = document.querySelector('input[name="perimeter-mode"]:checked');
    return checked && checked.value === "perimeter" ? "perimeter" : "dims";
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();

    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    dimsBlock.hidden = mode !== "dims";
    perimeterBlock.hidden = mode !== "perimeter";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function getDeductions() {
    return Array.from(deductionsBody.querySelectorAll(".detail-row")).map((row) => ({
      width: readClamped(row.querySelector(".deduct-width"), 0, 100, 0),
      height: readClamped(row.querySelector(".deduct-height"), 0, 100, 0),
      qty: Math.floor(readClamped(row.querySelector(".deduct-qty"), 0, 100, 0))
    }));
  }

  function getPerimeter() {
    if (getMode() === "perimeter") {
      return readClamped(perimeterInput, 0, 1000, 0);
    }
    const length = readClamped(roomLengthInput, 0, 500, 0);
    const width = readClamped(roomWidthInput, 0, 500, 0);
    return 2 * (length + width);
  }

  function getCoverage() {
    // Возвращает литры на 1 м² за слой.
    const rate = readClamped(rateInput, 0.0001, 1000, 10);
    if (rateModeSelect.value === "coverage") {
      return rate > 0 ? 1 / rate : 0;
    }
    return rate;
  }

  function calculate() {
    const perimeter = getPerimeter();
    const height = readClamped(heightInput, 0, 20, 2.7);
    const deductions = getDeductions();

    const grossArea = perimeter * height;
    let deductArea = 0;
    deductions.forEach((d) => {
      deductArea += d.width * d.height * d.qty;
    });

    const wallArea = Math.max(grossArea - deductArea, 0);

    const surface = SURFACES[surfaceSelect.value] || SURFACES.smooth;
    const coveragePerLayer = getCoverage();
    const layers = Math.floor(readClamped(layersSelect, 1, 3, 2));

    const paintVolume = wallArea * coveragePerLayer * surface.factor * layers * (1 + RESERVE / 100);

    const canVolume = readClamped(canVolumeInput, 0.1, 100, 9);
    const canPrice = readClamped(canPriceInput, 0, 1000000, 0);
    const paintCans = canVolume > 0 ? safeCeil(paintVolume / canVolume) : 0;
    const paintCost = paintCans * canPrice;

    const primerLayers = Math.floor(readClamped(primerLayersSelect, 0, 3, 1));
    const primerVolume = wallArea * PRIMER_RATE * primerLayers;
    const primerCan = readClamped(primerCanInput, 0.5, 100, 5);
    const primerPrice = readClamped(primerPriceInput, 0, 1000000, 0);
    const primerCans = primerCan > 0 ? safeCeil(primerVolume / primerCan) : 0;
    const primerCost = primerCans * primerPrice;

    const totalCost = paintCost + primerCost;

    wallAreaOutput.textContent = numberFormat2.format(wallArea) + " м²";
    wallNote.textContent = "периметр " + numberFormat2.format(perimeter) +
      " м × высота " + numberFormat2.format(height) + " м − вычеты";
    paintVolumeOutput.textContent = numberFormat2.format(paintVolume) + " л";
    paintCansOutput.textContent = intFormat.format(paintCans) + " шт.";
    primerVolumeOutput.textContent = numberFormat2.format(primerVolume) + " л";
    primerCansOutput.textContent = intFormat.format(primerCans) + " шт.";
    paintCostOutput.textContent = moneyFormat.format(Math.round(paintCost)) + " ₽";
    primerCostOutput.textContent = moneyFormat.format(Math.round(primerCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    lastResult = {
      perimeter,
      height,
      deductions,
      grossArea,
      deductArea,
      wallArea,
      surface,
      coveragePerLayer,
      layers,
      paintVolume,
      canVolume,
      paintCans,
      paintCost,
      primerLayers,
      primerVolume,
      primerCan,
      primerCans,
      primerCost,
      totalCost
    };

    return lastResult;
  }

  function updateRemoveButtons() {
    const rows = deductionsBody.querySelectorAll(".detail-row");
    rows.forEach((row) => {
      const button = row.querySelector(".btn-remove");
      if (button) {
        button.disabled = rows.length <= 1;
      }
    });
  }

  function addRow(data, shouldRecalculate) {
    const fragment = rowTemplate.content.cloneNode(true);
    const row = fragment.querySelector("tr");

    row.querySelector(".deduct-width").value = data && data.width ? data.width : 1.4;
    row.querySelector(".deduct-height").value = data && data.height ? data.height : 1.4;
    row.querySelector(".deduct-qty").value = data && data.qty ? data.qty : 1;

    deductionsBody.appendChild(fragment);
    updateRemoveButtons();

    if (shouldRecalculate !== false) {
      calculate();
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
    lines.push("МастерРасчёт — смета: краска и грунтовка для стен");
    lines.push("Периметр: " + numberFormat2.format(result.perimeter) + " м");
    lines.push("Высота потолков: " + numberFormat2.format(result.height) + " м");
    lines.push("Площадь стен без вычетов: " + numberFormat2.format(result.grossArea) + " м²");
    lines.push("Вычеты (окна и двери): " + numberFormat2.format(result.deductArea) + " м²");
    lines.push("Тип поверхности: " + result.surface.name + " (коэф. " +
      result.surface.factor.toFixed(2).replace(".", ",") + ")");
    lines.push("Слоёв краски: " + result.layers);
    lines.push("");
    lines.push("Итоги:");
    lines.push("Площадь стен под покраску: " + numberFormat2.format(result.wallArea) + " м²");
    lines.push("Объём краски с запасом " + RESERVE + " %: " +
      numberFormat2.format(result.paintVolume) + " л");
    lines.push("Банок краски: " + intFormat.format(result.paintCans) + " шт.");
    lines.push("Грунтовка: " + numberFormat2.format(result.primerVolume) + " л, канистр " +
      intFormat.format(result.primerCans) + " шт.");
    lines.push("Краска: " + moneyFormat.format(Math.round(result.paintCost)) + " ₽");
    lines.push("Грунтовка: " + moneyFormat.format(Math.round(result.primerCost)) + " ₽");
    lines.push("Итого: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте расход по инструкции на банке.");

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
      perimeter: readClamped(perimeterInput, 0, 1000, 14),
      height: readClamped(heightInput, 0, 20, 2.7),
      deductions: getDeductions(),
      surface: surfaceSelect.value,
      rateMode: rateModeSelect.value,
      rate: readClamped(rateInput, 0.0001, 1000, 10),
      layers: Math.floor(readClamped(layersSelect, 1, 3, 2)),
      canVolume: readClamped(canVolumeInput, 0.1, 100, 9),
      canPrice: readClamped(canPriceInput, 0, 1000000, 0),
      primerLayers: Math.floor(readClamped(primerLayersSelect, 0, 3, 1)),
      primerCan: readClamped(primerCanInput, 0.5, 100, 5),
      primerPrice: readClamped(primerPriceInput, 0, 1000000, 0),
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

    const mode = state.mode === "perimeter" ? "perimeter" : "dims";
    modeRadios.forEach((radio) => {
      radio.checked = radio.value === mode;
    });

    if (Number.isFinite(Number(state.roomLength))) {
      roomLengthInput.value = clamp(Number(state.roomLength), 0, 500);
    }
    if (Number.isFinite(Number(state.roomWidth))) {
      roomWidthInput.value = clamp(Number(state.roomWidth), 0, 500);
    }
    if (Number.isFinite(Number(state.perimeter))) {
      perimeterInput.value = clamp(Number(state.perimeter), 0, 1000);
    }
    if (Number.isFinite(Number(state.height))) {
      heightInput.value = clamp(Number(state.height), 0, 20);
    }
    if (Object.prototype.hasOwnProperty.call(SURFACES, state.surface)) {
      surfaceSelect.value = state.surface;
    }
    if (state.rateMode === "coverage" || state.rateMode === "per_liter") {
      rateModeSelect.value = state.rateMode;
    }
    if (Number.isFinite(Number(state.rate))) {
      rateInput.value = clamp(Number(state.rate), 0.0001, 1000);
    }
    if (Number.isFinite(Number(state.layers))) {
      layersSelect.value = String(clamp(Math.floor(Number(state.layers)), 1, 3));
    }
    if (Number.isFinite(Number(state.canVolume))) {
      canVolumeInput.value = clamp(Number(state.canVolume), 0.1, 100);
    }
    if (Number.isFinite(Number(state.canPrice))) {
      canPriceInput.value = clamp(Number(state.canPrice), 0, 1000000);
    }
    if (Number.isFinite(Number(state.primerLayers))) {
      primerLayersSelect.value = String(clamp(Math.floor(Number(state.primerLayers)), 0, 3));
    }
    if (Number.isFinite(Number(state.primerCan))) {
      primerCanInput.value = clamp(Number(state.primerCan), 0.5, 100);
    }
    if (Number.isFinite(Number(state.primerPrice))) {
      primerPriceInput.value = clamp(Number(state.primerPrice), 0, 1000000);
    }

    deductionsBody.innerHTML = "";
    const rows = Array.isArray(state.deductions) ? state.deductions : [];
    let addedRows = 0;
    rows.forEach((row) => {
      if (!row || typeof row !== "object") {
        return;
      }
      addRow({
        width: clamp(Number(row.width) || 0, 0, 100),
        height: clamp(Number(row.height) || 0, 0, 100),
        qty: clamp(Math.floor(Number(row.qty) || 0), 0, 100)
      }, false);
      addedRows += 1;
    });

    if (addedRows === 0) {
      addRow({ width: 1.4, height: 1.4, qty: 1 }, false);
    }

    syncMode(false);
    updateRateSuffix();
    updateRemoveButtons();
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

  function updateRateSuffix() {
    rateSuffix.textContent = rateModeSelect.value === "coverage" ? "м²/л" : "л/м²";
  }

  function initialize() {
    if (!deductionsBody || !rowTemplate) {
      return;
    }

    modeRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncMode());
    });

    rateModeSelect.addEventListener("change", () => {
      const previous = toNumber(rateInput.value, 0);
      if (previous > 0) {
        // Переводим расход между м²/л и л/м², чтобы цифра оставалась осмысленной.
        const converted = rateModeSelect.value === "coverage" ? 1 / previous : 1 / previous;
        rateInput.value = String(Math.round(converted * 1000) / 1000);
      }
      updateRateSuffix();
      calculate();
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== rateModeSelect) {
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

    deductionsBody.addEventListener("click", (event) => {
      const button = event.target.closest(".btn-remove");
      if (!button) {
        return;
      }

      const rows = deductionsBody.querySelectorAll(".detail-row");
      if (rows.length <= 1) {
        return;
      }

      button.closest(".detail-row").remove();
      updateRemoveButtons();
      calculate();
    });

    addRowButton.addEventListener("click", () => {
      addRow({ width: 1.4, height: 1.4, qty: 1 });
    });

    copyButton.addEventListener("click", copyEstimate);
    saveButton.addEventListener("click", saveEstimate);

    const restored = loadSavedEstimate();

    if (!restored) {
      addRow({ width: 1.4, height: 1.4, qty: 2 }, false);
      addRow({ width: 0.9, height: 2.1, qty: 1 }, false);
      syncMode(false);
      updateRateSuffix();
      updateRemoveButtons();
      calculate();
    }
  }

  initialize();
})();
