// Калькулятор ЛДСП/МДФ и кромки.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:sheet-materials:v1";
  const PRESETS = {
    "2800x2070": { length: 2800, width: 2070 },
    "2750x1830": { length: 2750, width: 1830 },
    "2440x1830": { length: 2440, width: 1830 },
    "2500x1250": { length: 2500, width: 1250 }
  };

  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const numberFormat0 = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  });

  const presetSelect = document.getElementById("sheet-preset");
  const customSize = document.getElementById("custom-size");
  const sheetLength = document.getElementById("sheet-length");
  const sheetWidth = document.getElementById("sheet-width");
  const sheetPrice = document.getElementById("sheet-price");
  const wastePercent = document.getElementById("waste-percent");
  const edgePrice = document.getElementById("edge-price");
  const edgeWaste = document.getElementById("edge-waste");

  const detailsBody = document.getElementById("details-body");
  const rowTemplate = document.getElementById("row-template");
  const addRowButton = document.getElementById("add-row");
  const copyButton = document.getElementById("copy-estimate");
  const saveButton = document.getElementById("save-estimate");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("toast");

  const netAreaOutput = document.getElementById("net-area");
  const areaWasteOutput = document.getElementById("area-waste");
  const sheetsOutput = document.getElementById("sheets-count");
  const edgeLengthOutput = document.getElementById("edge-length");
  const edgeNote = document.getElementById("edge-note");
  const totalCostOutput = document.getElementById("total-cost");

  const usagePercent = document.getElementById("usage-percent");
  const usageParts = document.getElementById("usage-parts");
  const usageWaste = document.getElementById("usage-waste");
  const usagePartsValue = document.getElementById("usage-parts-value");
  const usageWasteValue = document.getElementById("usage-waste-value");

  let toastTimer = null;

  function toNumber(value, fallback) {
    const cleaned = String(value).replace(/\s/g, "").replace(",", ".");
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function safeCeil(value) {
    return Math.ceil(Number(value.toPrecision(12)));
  }

  function readClamped(input, min, max, fallback) {
    const value = toNumber(input.value, fallback);
    return clamp(value, min, max);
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

  function getSheetSize() {
    if (presetSelect.value === "custom") {
      return {
        length: readClamped(sheetLength, 1, 20000, 2800),
        width: readClamped(sheetWidth, 1, 20000, 2070)
      };
    }

    return PRESETS[presetSelect.value] || PRESETS["2800x2070"];
  }

  function getRows() {
    return Array.from(detailsBody.querySelectorAll(".detail-row")).map((row) => {
      const nameInput = row.querySelector(".detail-name");
      const lengthInput = row.querySelector(".detail-length");
      const widthInput = row.querySelector(".detail-width");
      const qtyInput = row.querySelector(".detail-qty");
      const edgeLengthSelect = row.querySelector(".detail-edge-length");
      const edgeWidthSelect = row.querySelector(".detail-edge-width");

      return {
        name: nameInput.value.trim() || "Без названия",
        length: readClamped(lengthInput, 0, 20000, 0),
        width: readClamped(widthInput, 0, 20000, 0),
        qty: Math.floor(readClamped(qtyInput, 0, 1000, 0)),
        edgeLength: clamp(parseInt(edgeLengthSelect.value, 10) || 0, 0, 2),
        edgeWidth: clamp(parseInt(edgeWidthSelect.value, 10) || 0, 0, 2)
      };
    });
  }

  function calculate() {
    const sheet = getSheetSize();
    const sheetArea = (sheet.length * sheet.width) / 1000000;
    const pricePerSheet = readClamped(sheetPrice, 0, 1000000, 0);
    const waste = readClamped(wastePercent, 0, 100, 0);
    const pricePerMeter = readClamped(edgePrice, 0, 100000, 0);
    const edgeWastePercent = readClamped(edgeWaste, 0, 100, 0);
    const rows = getRows();

    const oversizedParts = [];
    const maxSheet = Math.max(sheet.length, sheet.width);
    const minSheet = Math.min(sheet.length, sheet.width);
    rows.forEach((row) => {
      const maxPart = Math.max(row.length, row.width);
      const minPart = Math.min(row.length, row.width);
      if (maxPart > maxSheet || minPart > minSheet) oversizedParts.push(row.name);
    });

    let netArea = 0;
    let netEdgeMeters = 0;

    rows.forEach((row) => {
      netArea += (row.length * row.width * row.qty) / 1000000;
      netEdgeMeters +=
        ((row.length * row.edgeLength + row.width * row.edgeWidth) * row.qty) / 1000;
    });

    const areaWithWaste = netArea * (1 + waste / 100);
    const edgeWithWaste = netEdgeMeters * (1 + edgeWastePercent / 100);
    const sheets = sheetArea > 0
      ? safeCeil(areaWithWaste / sheetArea)
      : 0;
    const totalCost = sheets * pricePerSheet + edgeWithWaste * pricePerMeter;

    const purchasedArea = sheets * sheetArea;
    const wasteArea = Math.max(purchasedArea - netArea, 0);
    const usedPercent = purchasedArea > 0 ? (netArea / purchasedArea) * 100 : 0;
    const wastePartPercent = purchasedArea > 0 ? (wasteArea / purchasedArea) * 100 : 0;

    netAreaOutput.textContent = numberFormat2.format(netArea) + " м²";
    areaWasteOutput.textContent = numberFormat2.format(areaWithWaste) + " м²";
    sheetsOutput.textContent = numberFormat0.format(sheets) + " шт.";
    edgeLengthOutput.textContent = numberFormat2.format(edgeWithWaste) + " м";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    let warn = document.getElementById("oversize-warning");
    if (!warn) {
      warn = document.createElement("p");
      warn.id = "oversize-warning";
      warn.className = "status status--error";
      warn.style.marginTop = "10px";
      const panel = document.querySelector(".details-panel");
      if (panel) panel.appendChild(warn);
    }
    if (warn) {
      warn.textContent = oversizedParts.length
        ? "⚠️ Детали «" + oversizedParts.join(", ") + "» физически не помещаются в выбранный лист даже с учётом поворота. Проверьте размеры."
        : "";
      warn.hidden = oversizedParts.length === 0;
    }

    edgeNote.textContent = edgeWastePercent > 0
      ? "с запасом " + numberFormat0.format(edgeWastePercent) + " %"
      : "без запаса";

    usagePercent.textContent = numberFormat0.format(usedPercent) + " %";
    usageParts.style.width = usedPercent.toFixed(2) + "%";
    usageWaste.style.width = wastePartPercent.toFixed(2) + "%";
    usagePartsValue.textContent = numberFormat2.format(netArea) + " м²";
    usageWasteValue.textContent = numberFormat2.format(wasteArea) + " м²";

    return {
      sheet,
      sheetArea,
      pricePerSheet,
      waste,
      pricePerMeter,
      edgeWastePercent,
      rows,
      netArea,
      netEdgeMeters,
      areaWithWaste,
      edgeWithWaste,
      sheets,
      totalCost,
      oversizedParts
    };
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
    row.querySelector(".detail-length").value = data && data.length ? data.length : 800;
    row.querySelector(".detail-width").value = data && data.width ? data.width : 400;
    row.querySelector(".detail-qty").value = data && data.qty ? data.qty : 1;
    row.querySelector(".detail-edge-length").value = String(
      data && Number.isFinite(data.edgeLength) ? data.edgeLength : 0
    );
    row.querySelector(".detail-edge-width").value = String(
      data && Number.isFinite(data.edgeWidth) ? data.edgeWidth : 0
    );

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
    lines.push("МастерРасчёт — смета: ЛДСП/МДФ и кромка");
    lines.push("Лист: " + result.sheet.length + " × " + result.sheet.width + " мм, " +
      moneyFormat.format(result.pricePerSheet) + " ₽/лист");
    lines.push("Запас на обрезки: " + numberFormat0.format(result.waste) + " %");
    lines.push("Кромка: " + moneyFormat.format(result.pricePerMeter) + " ₽/м, запас " +
      numberFormat0.format(result.edgeWastePercent) + " %");
    lines.push("");
    lines.push("Детали:");

    if (result.rows.length === 0) {
      lines.push("— нет деталей —");
    } else {
      result.rows.forEach((row, index) => {
        lines.push(
          (index + 1) + ". " + row.name + " — " +
          row.length + "×" + row.width + " мм, " +
          row.qty + " шт., кромка: по длине " + row.edgeLength +
          ", по ширине " + row.edgeWidth
        );
      });
    }

    lines.push("");
    lines.push("Итоги:");
    lines.push("Чистая площадь: " + numberFormat2.format(result.netArea) + " м²");
    lines.push("Площадь с запасом: " + numberFormat2.format(result.areaWithWaste) + " м²");
    lines.push("Листов к покупке: " + numberFormat0.format(result.sheets) + " шт.");
    lines.push("Длина кромки: " + numberFormat2.format(result.netEdgeMeters) + " м");
    lines.push("Длина кромки с запасом: " + numberFormat2.format(result.edgeWithWaste) + " м");
    lines.push("Стоимость листов: " +
      moneyFormat.format(Math.round(result.sheets * result.pricePerSheet)) + " ₽");
    lines.push("Стоимость кромки: " +
      moneyFormat.format(Math.round(result.edgeWithWaste * result.pricePerMeter)) + " ₽");
    lines.push("Общая стоимость: " +
      moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте размеры и цены перед покупкой.");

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
      preset: presetSelect.value,
      customLength: readClamped(sheetLength, 1, 20000, 2800),
      customWidth: readClamped(sheetWidth, 1, 20000, 2070),
      sheetPrice: readClamped(sheetPrice, 0, 1000000, 0),
      wastePercent: readClamped(wastePercent, 0, 100, 0),
      edgePrice: readClamped(edgePrice, 0, 100000, 0),
      edgeWaste: readClamped(edgeWaste, 0, 100, 0),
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

    const presetIsValid = state.preset === "custom" || Object.prototype.hasOwnProperty.call(PRESETS, state.preset);
    presetSelect.value = presetIsValid ? state.preset : "2800x2070";

    if (Number.isFinite(Number(state.customLength))) {
      sheetLength.value = clamp(Number(state.customLength), 1, 20000);
    }
    if (Number.isFinite(Number(state.customWidth))) {
      sheetWidth.value = clamp(Number(state.customWidth), 1, 20000);
    }
    if (Number.isFinite(Number(state.sheetPrice))) {
      sheetPrice.value = clamp(Number(state.sheetPrice), 0, 1000000);
    }
    if (Number.isFinite(Number(state.wastePercent))) {
      wastePercent.value = clamp(Number(state.wastePercent), 0, 100);
    }
    if (Number.isFinite(Number(state.edgePrice))) {
      edgePrice.value = clamp(Number(state.edgePrice), 0, 100000);
    }
    if (Number.isFinite(Number(state.edgeWaste))) {
      edgeWaste.value = clamp(Number(state.edgeWaste), 0, 100);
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
        edgeLength: clamp(parseInt(row.edgeLength, 10) || 0, 0, 2),
        edgeWidth: clamp(parseInt(row.edgeWidth, 10) || 0, 0, 2)
      }, false);
      addedRows += 1;
    });

    if (addedRows === 0) {
      addRow({ name: "Боковина", length: 800, width: 400, qty: 2, edgeLength: 1, edgeWidth: 0 }, false);
    }

    syncCustomVisibility(false);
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

  function syncCustomVisibility(shouldRecalculate) {
    const isCustom = presetSelect.value === "custom";
    customSize.classList.toggle("is-visible", isCustom);

    if (!isCustom && PRESETS[presetSelect.value]) {
      const preset = PRESETS[presetSelect.value];
      sheetLength.value = preset.length;
      sheetWidth.value = preset.width;
    }

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function initialize() {
    if (!presetSelect || !detailsBody || !rowTemplate) {
      return;
    }

    presetSelect.addEventListener("change", () => {
      syncCustomVisibility();
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== presetSelect) {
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
        length: 800,
        width: 400,
        qty: 1,
        edgeLength: 0,
        edgeWidth: 0
      });
    });

    copyButton.addEventListener("click", copyEstimate);
    saveButton.addEventListener("click", saveEstimate);

    const restored = loadSavedEstimate();

    if (!restored) {
      addRow({ name: "Боковина", length: 800, width: 400, qty: 2, edgeLength: 1, edgeWidth: 0 }, false);
      addRow({ name: "Полка", length: 700, width: 300, qty: 3, edgeLength: 2, edgeWidth: 0 }, false);
      syncCustomVisibility(false);
      updateRemoveButtons();
      calculate();
    }
  }

  initialize();
})();
