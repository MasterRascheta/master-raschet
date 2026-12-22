// Калькулятор погонных метров для мебельного погонажа.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:linear-meters:v1";

  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modeRadios = document.querySelectorAll('input[name="mode"]');
  const modeOptions = document.querySelectorAll("[data-mode-option]");
  const segmentsBlock = document.getElementById("segments-block");
  const totalBlock = document.getElementById("total-block");
  const totalMetersInput = document.getElementById("total-meters");

  const stickSelect = document.getElementById("stick-length");
  const customStickField = document.getElementById("custom-stick-field");
  const customStickInput = document.getElementById("custom-stick");
  const wasteInput = document.getElementById("waste-percent");
  const priceMeterInput = document.getElementById("price-meter");
  const priceStickInput = document.getElementById("price-stick");

  const rowsBody = document.getElementById("rows-body");
  const rowTemplate = document.getElementById("row-template");
  const addRowButton = document.getElementById("add-row");

  const netOutput = document.getElementById("net-meters");
  const wasteOutput = document.getElementById("waste-meters");
  const sticksOutput = document.getElementById("sticks-count");
  const sticksNote = document.getElementById("sticks-note");
  const remainderOutput = document.getElementById("remainder-meters");
  const priceStickOutput = document.getElementById("price-stick-value");
  const costOutput = document.getElementById("total-cost");

  const copyButton = document.getElementById("copy-estimate");
  const saveButton = document.getElementById("save-estimate");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("toast");

  let toastTimer = null;
  let priceSource = "meter";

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
    const checked = document.querySelector('input[name="mode"]:checked');
    return checked && checked.value === "total" ? "total" : "segments";
  }

  function getStickMeters() {
    if (stickSelect.value === "custom") {
      return readClamped(customStickInput, 100, 20000, 2400) / 1000;
    }
    const value = toNumber(stickSelect.value, 2400);
    return value > 0 ? value / 1000 : 2.4;
  }

  function getRows() {
    return Array.from(rowsBody.querySelectorAll(".detail-row")).map((row) => ({
      length: readClamped(row.querySelector(".cut-length"), 0, 20000, 0),
      qty: Math.floor(readClamped(row.querySelector(".cut-qty"), 0, 1000, 0))
    }));
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();

    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    segmentsBlock.hidden = mode !== "segments";
    totalBlock.hidden = mode !== "total";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function syncStickVisibility(shouldRecalculate) {
    const isCustom = stickSelect.value === "custom";
    customStickField.hidden = !isCustom;

    if (shouldRecalculate !== false) {
      syncPrices();
      calculate();
    }
  }

  function syncPrices() {
    const stickMeters = getStickMeters();
    if (stickMeters <= 0) {
      return;
    }

    if (priceSource === "meter") {
      const price = readClamped(priceMeterInput, 0, 1000000, 0);
      priceStickInput.value = String(Math.round(price * stickMeters * 100) / 100);
    } else {
      const price = readClamped(priceStickInput, 0, 1000000, 0);
      priceMeterInput.value = String(Math.round((price / stickMeters) * 100) / 100);
    }
  }

  function calculate() {
    const mode = getMode();
    const stickMeters = getStickMeters();
    const waste = readClamped(wasteInput, 0, 100, 0);
    const pricePerMeter = readClamped(priceMeterInput, 0, 1000000, 0);
    const pricePerStick = readClamped(priceStickInput, 0, 1000000, 0);
    const rows = getRows();

    let netMeters = 0;

    if (mode === "total") {
      netMeters = readClamped(totalMetersInput, 0, 100000, 0);
    } else {
      rows.forEach((row) => {
        netMeters += (row.length * row.qty) / 1000;
      });
    }

    const wasteMeters = netMeters * (1 + waste / 100);
    const sticks = stickMeters > 0 ? safeCeil(wasteMeters / stickMeters) : 0;
    const purchased = sticks * stickMeters;
    const remainder = Math.max(purchased - wasteMeters, 0);
    const totalCost = sticks * pricePerStick;

    netOutput.textContent = numberFormat2.format(netMeters) + " м.п.";
    wasteOutput.textContent = numberFormat2.format(wasteMeters) + " м.п.";
    sticksOutput.textContent = intFormat.format(sticks) + " шт.";
    sticksNote.textContent = "хлыст " + numberFormat2.format(stickMeters) + " м";
    remainderOutput.textContent = numberFormat2.format(remainder) + " м";
    priceStickOutput.textContent = moneyFormat.format(Math.round(pricePerStick)) + " ₽";
    costOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    return {
      mode,
      stickMeters,
      waste,
      pricePerMeter,
      pricePerStick,
      rows,
      netMeters,
      wasteMeters,
      sticks,
      purchased,
      remainder,
      totalCost
    };
  }

  function updateRemoveButtons() {
    const rows = rowsBody.querySelectorAll(".detail-row");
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

    row.querySelector(".cut-length").value = data && data.length ? data.length : 2400;
    row.querySelector(".cut-qty").value = data && data.qty ? data.qty : 1;

    rowsBody.appendChild(fragment);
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
    lines.push("МастерРасчёт — смета: погонный погонаж");
    lines.push("Режим: " + (result.mode === "total" ? "общий метраж" : "по размерам отрезков"));
    lines.push("Длина хлыста: " + numberFormat2.format(result.stickMeters) + " м");
    lines.push("Запас на подрезку и углы: " + intFormat.format(result.waste) + " %");
    lines.push("Цена: " + moneyFormat.format(Math.round(result.pricePerMeter)) + " ₽/м.п. · " +
      moneyFormat.format(Math.round(result.pricePerStick)) + " ₽/хлыст");

    if (result.mode === "segments") {
      lines.push("");
      lines.push("Отрезки:");
      if (result.rows.length === 0) {
        lines.push("— нет отрезков —");
      } else {
        result.rows.forEach((row, index) => {
          lines.push((index + 1) + ". " + intFormat.format(row.length) + " мм × " +
            intFormat.format(row.qty) + " шт. = " +
            numberFormat2.format((row.length * row.qty) / 1000) + " м.п.");
        });
      }
    }

    lines.push("");
    lines.push("Итоги:");
    lines.push("Чистый метраж: " + numberFormat2.format(result.netMeters) + " м.п.");
    lines.push("Метраж с запасом: " + numberFormat2.format(result.wasteMeters) + " м.п.");
    lines.push("Хлыстов к покупке: " + intFormat.format(result.sticks) + " шт.");
    lines.push("Остаток: " + numberFormat2.format(result.remainder) + " м");
    lines.push("Общая стоимость: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте длину хлыстов и цену в магазине.");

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
      totalMeters: readClamped(totalMetersInput, 0, 100000, 0),
      stickPreset: stickSelect.value,
      customStick: readClamped(customStickInput, 100, 20000, 2400),
      waste: readClamped(wasteInput, 0, 100, 0),
      priceMeter: readClamped(priceMeterInput, 0, 1000000, 0),
      priceStick: readClamped(priceStickInput, 0, 1000000, 0),
      priceSource,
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

    const mode = state.mode === "total" ? "total" : "segments";
    modeRadios.forEach((radio) => {
      radio.checked = radio.value === mode;
    });

    if (Number.isFinite(Number(state.totalMeters))) {
      totalMetersInput.value = clamp(Number(state.totalMeters), 0, 100000);
    }

    const presets = ["2000", "2400", "2700", "3000"];
    const stickIsValid = state.stickPreset === "custom" || presets.indexOf(state.stickPreset) !== -1;
    stickSelect.value = stickIsValid ? state.stickPreset : "2400";

    if (Number.isFinite(Number(state.customStick))) {
      customStickInput.value = clamp(Number(state.customStick), 100, 20000);
    }
    if (Number.isFinite(Number(state.waste))) {
      wasteInput.value = clamp(Number(state.waste), 0, 100);
    }
    if (Number.isFinite(Number(state.priceMeter))) {
      priceMeterInput.value = clamp(Number(state.priceMeter), 0, 1000000);
    }
    if (Number.isFinite(Number(state.priceStick))) {
      priceStickInput.value = clamp(Number(state.priceStick), 0, 1000000);
    }
    priceSource = state.priceSource === "stick" ? "stick" : "meter";

    rowsBody.innerHTML = "";
    const rows = Array.isArray(state.rows) ? state.rows : [];
    let addedRows = 0;
    rows.forEach((row) => {
      if (!row || typeof row !== "object") {
        return;
      }
      addRow({
        length: clamp(Number(row.length) || 1, 1, 20000),
        qty: clamp(Math.floor(Number(row.qty) || 1), 1, 1000)
      }, false);
      addedRows += 1;
    });

    if (addedRows === 0) {
      addRow({ length: 2400, qty: 4 }, false);
    }

    syncStickVisibility(false);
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
    if (!rowsBody || !rowTemplate) {
      return;
    }

    modeRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncMode());
    });

    stickSelect.addEventListener("change", () => {
      syncStickVisibility();
    });

    priceMeterInput.addEventListener("input", () => {
      priceSource = "meter";
      syncPrices();
      calculate();
    });

    priceStickInput.addEventListener("input", () => {
      priceSource = "stick";
      syncPrices();
      calculate();
    });

    document.addEventListener("input", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type !== "number") {
        return;
      }
      if (target === priceMeterInput || target === priceStickInput) {
        return;
      }
      calculate();
    });

    document.addEventListener("change", (event) => {
      const target = event.target;
      if (target === customStickInput) {
        syncPrices();
      }
      if (target !== stickSelect) {
        calculate();
      }
    });

    document.addEventListener("focusout", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") {
        return;
      }
      clampInputToRange(input);
      syncPrices();
      calculate();
    });

    rowsBody.addEventListener("click", (event) => {
      const button = event.target.closest(".btn-remove");
      if (!button) {
        return;
      }

      const rows = rowsBody.querySelectorAll(".detail-row");
      if (rows.length <= 1) {
        return;
      }

      button.closest(".detail-row").remove();
      updateRemoveButtons();
      calculate();
    });

    addRowButton.addEventListener("click", () => {
      addRow({ length: 2400, qty: 1 });
    });

    copyButton.addEventListener("click", copyEstimate);
    saveButton.addEventListener("click", saveEstimate);

    const restored = loadSavedEstimate();

    if (!restored) {
      addRow({ length: 2400, qty: 4 }, false);
      addRow({ length: 1800, qty: 2 }, false);
      syncStickVisibility(false);
      syncPrices();
      syncMode(false);
      updateRemoveButtons();
      calculate();
    }
  }

  initialize();
})();
