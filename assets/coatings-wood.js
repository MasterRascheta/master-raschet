// Калькулятор масла, воска, лака и краски для фасадов и массива.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:coatings-wood:v1";

  const MATERIALS = {
    mdf_sanded: {
      name: "МДФ шлифованный",
      factor: 1,
      note: "Базовая впитываемость шлифованной плиты."
    },
    mdf_primed: {
      name: "МДФ грунтованный",
      factor: 1,
      note: "Поверхность подготовлена, расход близок к базовому."
    },
    softwood: {
      name: "Массив хвойных пород (сосна/ель)",
      factor: 1.2,
      note: "Высокая впитываемость: +20 % к базовому расходу."
    },
    hardwood: {
      name: "Массив твёрдых пород (дуб, ясень, бук)",
      factor: 1,
      note: "Базовая впитываемость твёрдой древесины."
    },
    plywood: {
      name: "Фанера / шпон",
      factor: 1,
      note: "Базовая впитываемость, кромки учитываются отдельно."
    }
  };

  const RELIEFS = {
    smooth: { name: "Гладкая", factor: 1, note: "Ровная поверхность без выборок." },
    milled: { name: "С фрезеровкой / филёнчатый фасад", factor: 1.25, note: "Учитываются стенки и дно филёнки." },
    brushed: { name: "Реечный / брашированный массив", factor: 1.35, note: "Повышенная площадь и ворс." }
  };

  const COMPOSITIONS = {
    oil_wax: {
      name: "Масло с твёрдым воском",
      unit: "g",
      unitLabel: "г/м²",
      totalLabel: "кг",
      base: 50,
      nextRatio: 0.6
    },
    oil_wood: {
      name: "Масло для дерева / столешниц",
      unit: "ml",
      unitLabel: "мл/м²",
      totalLabel: "л",
      base: 70,
      nextRatio: 1
    },
    lacquer: {
      name: "Лак мебельный полиуретановый / акриловый",
      unit: "g",
      unitLabel: "г/м²",
      totalLabel: "кг",
      base: 110,
      nextRatio: 1
    },
    enamel: {
      name: "Эмаль / краска для фасадов",
      unit: "g",
      unitLabel: "г/м²",
      totalLabel: "кг",
      base: 130,
      nextRatio: 1
    },
    stain: {
      name: "Морилка / бейц",
      unit: "ml",
      unitLabel: "мл/м²",
      totalLabel: "л",
      base: 90,
      nextRatio: 1
    },
    primer: {
      name: "Грунт-изолятор",
      unit: "g",
      unitLabel: "г/м²",
      totalLabel: "кг",
      base: 120,
      nextRatio: 1
    }
  };

  const METHODS = {
    brush: { name: "Кисть / валик — без потерь", factor: 1 },
    cloth: { name: "Ветошь / пад — +10 %", factor: 1.1 },
    spray: { name: "Краскопульт — +25 % на опыл", factor: 1.25 }
  };

  const CAN_PRESETS = ["0.75", "1", "2.5", "5"];

  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const numberFormat3 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3
  });
  const numberFormat0 = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  });

  const modeRadios = document.querySelectorAll('input[name="area-mode"]');
  const totalAreaField = document.getElementById("total-area-field");
  const totalAreaInput = document.getElementById("total-area");
  const detailsPanel = document.getElementById("details-panel");

  const materialSelect = document.getElementById("material-base");
  const materialNote = document.getElementById("material-note");
  const reliefSelect = document.getElementById("relief-type");
  const compositionSelect = document.getElementById("composition-type");
  const rateInput = document.getElementById("rate-input");
  const rateUnit = document.getElementById("rate-unit");
  const rateNote = document.getElementById("rate-note");
  const layersSelect = document.getElementById("layers-count");
  const methodSelect = document.getElementById("method-type");
  const reserveInput = document.getElementById("reserve-percent");
  const edgeThicknessInput = document.getElementById("edge-thickness");
  const canPresetSelect = document.getElementById("can-size");
  const customCanField = document.getElementById("custom-can-field");
  const customCanInput = document.getElementById("custom-can");
  const customCanUnit = document.getElementById("custom-can-unit");
  const canPriceInput = document.getElementById("can-price");

  const detailsBody = document.getElementById("details-body");
  const rowTemplate = document.getElementById("row-template");
  const addRowButton = document.getElementById("add-row");

  const netAreaOutput = document.getElementById("net-area");
  const reducedAreaOutput = document.getElementById("reduced-area");
  const reducedNote = document.getElementById("reduced-note");
  const firstLayerOutput = document.getElementById("first-layer");
  const nextLayersOutput = document.getElementById("next-layers");
  const nextLayersNote = document.getElementById("next-layers-note");
  const totalAmountOutput = document.getElementById("total-amount");
  const cansOutput = document.getElementById("cans-count");
  const totalCostOutput = document.getElementById("total-cost");

  const copyButton = document.getElementById("copy-estimate");
  const saveButton = document.getElementById("save-estimate");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("toast");

  let toastTimer = null;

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
    return checked && checked.value === "details" ? "details" : "total";
  }

  function getMaterial() {
    return MATERIALS[materialSelect.value] || MATERIALS.mdf_sanded;
  }

  function getRelief() {
    return RELIEFS[reliefSelect.value] || RELIEFS.smooth;
  }

  function getComposition() {
    return COMPOSITIONS[compositionSelect.value] || COMPOSITIONS.oil_wax;
  }

  function getMethod() {
    return METHODS[methodSelect.value] || METHODS.brush;
  }

  function getLayers() {
    return Math.floor(readClamped(layersSelect, 1, 3, 2));
  }

  function getRate() {
    return readClamped(rateInput, 0.1, 5000, getComposition().base);
  }

  function getCanSize() {
    if (canPresetSelect.value === "custom") {
      return readClamped(customCanInput, 0.01, 1000, 1);
    }
    const value = toNumber(canPresetSelect.value, 1);
    return value > 0 ? value : 1;
  }

  function getRows() {
    return Array.from(detailsBody.querySelectorAll(".detail-row")).map((row) => {
      const nameInput = row.querySelector(".detail-name");
      const lengthInput = row.querySelector(".detail-length");
      const widthInput = row.querySelector(".detail-width");
      const qtyInput = row.querySelector(".detail-qty");
      const coatingSelect = row.querySelector(".detail-coating");
      const coating = coatingSelect.value || "2";

      return {
        name: nameInput.value.trim() || "Без названия",
        length: readClamped(lengthInput, 0, 20000, 0),
        width: readClamped(widthInput, 0, 20000, 0),
        qty: Math.floor(readClamped(qtyInput, 0, 1000, 0)),
        sides: coating.charAt(0) === "1" ? 1 : 2,
        edges: coating.slice(-1) === "e"
      };
    });
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();
    totalAreaField.hidden = mode !== "total";
    detailsPanel.hidden = mode !== "details";

    modeRadios.forEach((radio) => {
      const option = radio.closest(".mode-switch__option");
      if (option) {
        option.classList.toggle("is-active", radio.checked);
      }
    });

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function syncCompositionFields() {
    const composition = getComposition();
    rateInput.value = String(composition.base);
    rateUnit.textContent = composition.unitLabel;
    customCanUnit.textContent = composition.totalLabel;

    Array.from(canPresetSelect.options).forEach((option) => {
      if (option.value === "custom") {
        option.textContent = "Свой вариант";
      } else {
        option.textContent = option.value.replace(".", ",") + " " + composition.totalLabel;
      }
    });

    syncCanField();
  }

  function syncCanField() {
    const isCustom = canPresetSelect.value === "custom";
    customCanField.hidden = !isCustom;
  }

  function calculate() {
    const mode = getMode();
    const material = getMaterial();
    const relief = getRelief();
    const composition = getComposition();
    const method = getMethod();
    const layers = getLayers();
    const rate = getRate();
    const nextRate = rate * composition.nextRatio;
    const reserve = readClamped(reserveInput, 0, 100, 0);
    const edgeThickness = readClamped(edgeThicknessInput, 1, 100, 20);
    const canSize = getCanSize();
    const canPrice = readClamped(canPriceInput, 0, 1000000, 0);
    const rows = getRows();

    let netArea = 0;

    if (mode === "total") {
      netArea = readClamped(totalAreaInput, 0, 100000, 0);
    } else {
      rows.forEach((row) => {
        const faces = (row.length * row.width * row.sides * row.qty) / 1000000;
        const edges = row.edges
          ? (2 * (row.length + row.width) * edgeThickness * row.qty) / 1000000
          : 0;
        netArea += faces + edges;
      });
    }

    const reducedArea = netArea * relief.factor * material.factor;
    const firstAmount = reducedArea * rate;
    const nextAmount = reducedArea * nextRate * (layers - 1);
    const subtotal = firstAmount + nextAmount;
    const totalRaw = subtotal * method.factor * (1 + reserve / 100);
    const totalConverted = totalRaw / 1000;
    const cans = totalConverted > 0
      ? safeCeil(totalConverted / canSize)
      : 0;
    const totalCost = cans * canPrice;

    netAreaOutput.textContent = numberFormat2.format(netArea) + " м²";
    reducedAreaOutput.textContent = numberFormat2.format(reducedArea) + " м²";
    reducedNote.textContent =
      "рельеф ×" + relief.factor.toFixed(2).replace(".", ",") +
      " · впитываемость ×" + material.factor.toFixed(2).replace(".", ",");
    firstLayerOutput.textContent = formatAmount(firstAmount / 1000, composition.totalLabel);
    nextLayersOutput.textContent = formatAmount(nextAmount / 1000, composition.totalLabel);
    nextLayersNote.textContent = layers > 1
      ? "за " + numberFormat0.format(layers - 1) + " сл."
      : "один слой";
    totalAmountOutput.textContent = formatAmount(totalConverted, composition.totalLabel);
    cansOutput.textContent = numberFormat0.format(cans) + " шт.";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    rateNote.textContent = composition.nextRatio < 1
      ? "Последующие слои: " + formatRate(nextRate) + " " + composition.unitLabel +
        " (" + Math.round(composition.nextRatio * 100) + " % от 1-го)."
      : "Последующие слои: " + formatRate(nextRate) + " " + composition.unitLabel + ".";

    materialNote.textContent = material.note;

    return {
      mode,
      material,
      relief,
      composition,
      method,
      layers,
      rate,
      nextRate,
      reserve,
      edgeThickness,
      canSize,
      canPrice,
      rows,
      netArea,
      reducedArea,
      firstAmount,
      nextAmount,
      totalRaw,
      totalConverted,
      cans,
      totalCost
    };
  }

  function formatAmount(value, unit) {
    return numberFormat3.format(value) + " " + unit;
  }

  function formatRate(value) {
    return new Intl.NumberFormat("ru-RU", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1
    }).format(value);
  }

  function updateRemoveButtons() {
    const rows = detailsBody.querySelectorAll(".detail-row");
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

    row.querySelector(".detail-name").value = data && data.name ? data.name : "";
    row.querySelector(".detail-length").value = data && data.length ? data.length : 600;
    row.querySelector(".detail-width").value = data && data.width ? data.width : 400;
    row.querySelector(".detail-qty").value = data && data.qty ? data.qty : 1;

    let coating = "2";
    if (data) {
      if (data.sides === 1) {
        coating = data.edges ? "1e" : "1";
      } else {
        coating = data.edges ? "2e" : "2";
      }
    }
    row.querySelector(".detail-coating").value = coating;

    detailsBody.appendChild(fragment);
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
    lines.push("МастерРасчёт — смета: масло, воск, лак и краска");
    lines.push("Способ задания площади: " +
      (result.mode === "total" ? "общая площадь" : "по размерам деталей"));
    lines.push("Основа: " + result.material.name);
    lines.push("Рельеф: " + result.relief.name + " (коэффициент " +
      result.relief.factor.toFixed(2).replace(".", ",") + ")");
    lines.push("Состав: " + result.composition.name);
    lines.push("Расход на 1-й слой: " + formatRate(result.rate) + " " +
      result.composition.unitLabel);
    lines.push("Слоёв: " + result.layers);
    lines.push("Метод нанесения: " + result.method.name);
    lines.push("Запас: " + numberFormat0.format(result.reserve) + " %");
    lines.push("Банка: " + result.canSize.toFixed(2).replace(".", ",") + " " +
      result.composition.totalLabel + ", " + moneyFormat.format(result.canPrice) + " ₽");

    if (result.mode === "details") {
      lines.push("");
      lines.push("Детали:");
      if (result.rows.length === 0) {
        lines.push("— нет деталей —");
      } else {
        result.rows.forEach((row, index) => {
          lines.push(
            (index + 1) + ". " + row.name + " — " +
            row.length + "×" + row.width + " мм, " + row.qty + " шт., " +
            row.sides + " стор." + (row.edges ? " + кромки" : "")
          );
        });
      }
    }

    lines.push("");
    lines.push("Итоги:");
    lines.push("Чистая площадь: " + numberFormat2.format(result.netArea) + " м²");
    lines.push("Приведённая площадь: " + numberFormat2.format(result.reducedArea) + " м²");
    lines.push("Расход на 1-й слой: " +
      formatAmount(result.firstAmount / 1000, result.composition.totalLabel));
    lines.push("Расход на последующие слои: " +
      formatAmount(result.nextAmount / 1000, result.composition.totalLabel));
    lines.push("Всего состава с методом и запасом: " +
      formatAmount(result.totalConverted, result.composition.totalLabel));
    lines.push("Банок к покупке: " + numberFormat0.format(result.cans) + " шт.");
    lines.push("Стоимость покрытия: " +
      moneyFormat.format(Math.round(result.totalCost)) + " ₽");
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
        .then(() => showToast("Смета скопирована в буфер обмена"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Смета скопирована" : "Не удалось скопировать смету");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Смета скопирована" : "Не удалось скопировать смету");
  }

  function collectState() {
    return {
      version: 1,
      mode: getMode(),
      totalArea: readClamped(totalAreaInput, 0, 100000, 0),
      material: materialSelect.value,
      relief: reliefSelect.value,
      composition: compositionSelect.value,
      rate: getRate(),
      layers: getLayers(),
      method: methodSelect.value,
      reserve: readClamped(reserveInput, 0, 100, 0),
      edgeThickness: readClamped(edgeThicknessInput, 1, 100, 20),
      canPreset: canPresetSelect.value,
      customCan: readClamped(customCanInput, 0.01, 1000, 1),
      canPrice: readClamped(canPriceInput, 0, 1000000, 0),
      rows: getRows(),
      savedAt: new Date().toISOString()
    };
  }

  function saveEstimate() {
    const state = collectState();

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const time = new Date(state.savedAt).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
      saveStatus.textContent = "Смета сохранена в браузере: " + time;
      showToast("Смета сохранена");
    } catch (error) {
      saveStatus.textContent = "Не удалось сохранить: хранилище браузера недоступно.";
      showToast("Сохранение недоступно в этом браузере");
    }
  }

  function applyState(state) {
    if (!state || typeof state !== "object") {
      return false;
    }

    const mode = state.mode === "details" ? "details" : "total";
    modeRadios.forEach((radio) => {
      radio.checked = radio.value === mode;
    });

    if (Number.isFinite(Number(state.totalArea))) {
      totalAreaInput.value = clamp(Number(state.totalArea), 0, 100000);
    }
    if (Object.prototype.hasOwnProperty.call(MATERIALS, state.material)) {
      materialSelect.value = state.material;
    }
    if (Object.prototype.hasOwnProperty.call(RELIEFS, state.relief)) {
      reliefSelect.value = state.relief;
    }
    if (Object.prototype.hasOwnProperty.call(COMPOSITIONS, state.composition)) {
      compositionSelect.value = state.composition;
    }

    syncCompositionFields();

    if (Number.isFinite(Number(state.rate))) {
      rateInput.value = clamp(Number(state.rate), 0.1, 5000);
    }
    if (Number.isFinite(Number(state.layers))) {
      layersSelect.value = String(clamp(Math.floor(Number(state.layers)), 1, 3));
    }
    if (Object.prototype.hasOwnProperty.call(METHODS, state.method)) {
      methodSelect.value = state.method;
    }
    if (Number.isFinite(Number(state.reserve))) {
      reserveInput.value = clamp(Number(state.reserve), 0, 100);
    }
    if (Number.isFinite(Number(state.edgeThickness))) {
      edgeThicknessInput.value = clamp(Number(state.edgeThickness), 1, 100);
    }

    const canPresetIsValid = state.canPreset === "custom" || CAN_PRESETS.indexOf(state.canPreset) !== -1;
    canPresetSelect.value = canPresetIsValid ? state.canPreset : "0.75";
    if (Number.isFinite(Number(state.customCan))) {
      customCanInput.value = clamp(Number(state.customCan), 0.01, 1000);
    }
    if (Number.isFinite(Number(state.canPrice))) {
      canPriceInput.value = clamp(Number(state.canPrice), 0, 1000000);
    }

    detailsBody.innerHTML = "";
    const rows = Array.isArray(state.rows) ? state.rows : [];
    let addedRows = 0;
    rows.forEach((row) => {
      if (!row || typeof row !== "object") {
        return;
      }
      addRow({
        name: typeof row.name === "string" ? row.name.slice(0, 80) : "",
        length: clamp(Number(row.length) || 1, 1, 20000),
        width: clamp(Number(row.width) || 1, 1, 20000),
        qty: clamp(Math.floor(Number(row.qty) || 1), 1, 1000),
        sides: Number(row.sides) === 1 ? 1 : 2,
        edges: Boolean(row.edges)
      }, false);
      addedRows += 1;
    });

    if (addedRows === 0) {
      addRow({ name: "Фасад", length: 600, width: 400, qty: 1, sides: 2, edges: false }, false);
    }

    syncCanField();
    syncMode(false);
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

  function initialize() {
    if (!detailsBody || !rowTemplate) {
      return;
    }

    modeRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncMode());
    });

    compositionSelect.addEventListener("change", () => {
      syncCompositionFields();
      calculate();
    });

    canPresetSelect.addEventListener("change", () => {
      syncCanField();
      calculate();
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== compositionSelect && event.target !== canPresetSelect) {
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

    detailsBody.addEventListener("click", (event) => {
      const button = event.target.closest(".btn-remove");
      if (!button) {
        return;
      }

      const rows = detailsBody.querySelectorAll(".detail-row");
      if (rows.length <= 1) {
        return;
      }

      button.closest(".detail-row").remove();
      updateRemoveButtons();
      calculate();
    });

    addRowButton.addEventListener("click", () => {
      addRow({
        name: "",
        length: 600,
        width: 400,
        qty: 1,
        sides: 2,
        edges: false
      });
    });

    copyButton.addEventListener("click", copyEstimate);
    saveButton.addEventListener("click", saveEstimate);

    const restored = loadSavedEstimate();

    if (!restored) {
      addRow({ name: "Фасад кухни", length: 600, width: 400, qty: 4, sides: 2, edges: false }, false);
      addRow({ name: "Столешница", length: 1200, width: 600, qty: 1, sides: 1, edges: true }, false);
      syncCompositionFields();
      syncMode(false);
      updateRemoveButtons();
      calculate();
    }
  }

  initialize();
})();
