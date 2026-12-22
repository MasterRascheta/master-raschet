// Калькулятор кубатуры, веса и стоимости массива дерева.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:timber-volume:v1";

  const SPECIES = {
    pine: { name: "Сосна", density: 500 },
    birch: { name: "Берёза", density: 650 },
    beech: { name: "Бук", density: 680 },
    oak: { name: "Дуб", density: 700 },
    ash: { name: "Ясень", density: 700 },
    larch: { name: "Лиственница", density: 660 }
  };

  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const areaFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const thicknessInput = document.getElementById("thickness");
  const widthInput = document.getElementById("width");
  const lengthInput = document.getElementById("length");
  const speciesSelect = document.getElementById("species");
  const qtyInput = document.getElementById("qty");
  const volumeInput = document.getElementById("volume");
  const priceInput = document.getElementById("price");
  const wasteInput = document.getElementById("waste");

  const fieldQty = document.getElementById("field-qty");
  const fieldVolume = document.getElementById("field-volume");
  const modeOptions = document.querySelectorAll("[data-mode-option]");

  const volumeOneOutput = document.getElementById("volume-one");
  const volumeTotalOutput = document.getElementById("volume-total");
  const piecesNote = document.getElementById("pieces-note");
  const surfaceOutput = document.getElementById("surface-area");
  const weightOutput = document.getElementById("weight-total");
  const weightNote = document.getElementById("weight-note");
  const costOneOutput = document.getElementById("cost-one");
  const totalCostOutput = document.getElementById("total-cost");

  const usagePercent = document.getElementById("usage-percent");
  const usageParts = document.getElementById("usage-parts");
  const usageWaste = document.getElementById("usage-waste");
  const usagePartsValue = document.getElementById("usage-parts-value");
  const usageWasteValue = document.getElementById("usage-waste-value");

  const copyButton = document.getElementById("copy-estimate");
  const saveButton = document.getElementById("save-estimate");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("toast");

  let mode = "qty";
  let toastTimer = null;

  function toNumber(value, fallback) {
    const parsed = parseFloat(String(value).replace(",", "."));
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

  function formatVolume(value) {
    const digits = value >= 1 ? 2 : value >= 0.01 ? 3 : value >= 0.001 ? 4 : 5;
    return new Intl.NumberFormat("ru-RU", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value);
  }

  function formatWeight(value) {
    const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
    return new Intl.NumberFormat("ru-RU", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value);
  }

  function getSpecies() {
    return SPECIES[speciesSelect.value] || SPECIES.pine;
  }

  function calculate() {
    const thickness = readClamped(thicknessInput, 1, 2000, 1);
    const width = readClamped(widthInput, 1, 2000, 1);
    const length = readClamped(lengthInput, 1, 12000, 1);
    const price = readClamped(priceInput, 0, 10000000, 0);
    const waste = readClamped(wasteInput, 0, 100, 0);
    const species = getSpecies();

    const standardLength = 6000; // стандартная длина хлыста, мм
    const oversizedBoards = length > standardLength ? Math.floor(readClamped(qtyInput, 1, 100000, 1)) : 0;

    const volumeOne = (thickness * width * length) / 1000000000;
    const reserveFactor = 1 + waste / 100;

    let requestedPieces;
    let usefulVolume;

    if (mode === "volume") {
      const needed = readClamped(volumeInput, 0.0001, 1000, 0);
      usefulVolume = needed;
      requestedPieces = volumeOne > 0
        ? safeCeil((needed * reserveFactor) / volumeOne)
        : 0;
    } else {
      const qty = Math.floor(readClamped(qtyInput, 1, 100000, 1));
      requestedPieces = safeCeil(qty * reserveFactor);
      usefulVolume = qty * volumeOne;
    }

    const pieces = Math.max(requestedPieces, 0);
    const totalVolume = pieces * volumeOne;
    const surfaceOne = (2 * (thickness * width + thickness * length + width * length)) / 1000000;
    const surfaceTotal = pieces * surfaceOne;
    const weightTotal = totalVolume * species.density;
    const costOne = volumeOne * price;
    const totalCost = totalVolume * price;

    const wasteVolume = Math.max(totalVolume - usefulVolume, 0);
    const usedPercent = totalVolume > 0 ? (usefulVolume / totalVolume) * 100 : 0;
    const wastePercentPart = totalVolume > 0 ? (wasteVolume / totalVolume) * 100 : 0;

    volumeOneOutput.textContent = formatVolume(volumeOne) + " м³";
    volumeTotalOutput.textContent = formatVolume(totalVolume) + " м³";
    piecesNote.textContent = "штук к покупке: " + intFormat.format(pieces);
    surfaceOutput.textContent = areaFormat.format(surfaceTotal) + " м²";
    weightOutput.textContent = formatWeight(weightTotal) + " кг";
    weightNote.textContent = species.name + " · " + species.density + " кг/м³ (ориентировочно, зависит от влажности)";
    costOneOutput.textContent = moneyFormat.format(Math.round(costOne)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    let warn = document.getElementById("board-length-warning");
    if (!warn) {
      warn = document.createElement("p");
      warn.id = "board-length-warning";
      warn.className = "status status--warn";
      warn.style.marginTop = "10px";
      const panel = document.querySelector(".panel");
      if (panel) panel.appendChild(warn);
    }
    if (warn) {
      warn.textContent = length > standardLength
        ? "⚠️ Длина доски " + length + " мм превышает стандартный хлыст " + standardLength + " мм. Уточните возможность приобретения у поставщика."
        : "";
      warn.hidden = length <= standardLength;
    }

    usagePercent.textContent = intFormat.format(usedPercent) + " %";
    usageParts.style.width = usedPercent.toFixed(2) + "%";
    usageWaste.style.width = wastePercentPart.toFixed(2) + "%";
    usagePartsValue.textContent = formatVolume(usefulVolume) + " м³";
    usageWasteValue.textContent = formatVolume(wasteVolume) + " м³";

    return {
      mode,
      thickness,
      width,
      length,
      species,
      price,
      waste,
      pieces,
      volumeOne,
      totalVolume,
      usefulVolume,
      surfaceTotal,
      weightTotal,
      costOne,
      totalCost
    };
  }

  function setMode(nextMode, shouldRecalculate) {
    mode = nextMode === "volume" ? "volume" : "qty";

    modeOptions.forEach((option) => {
      const isActive = option.dataset.modeOption === mode;
      option.classList.toggle("is-active", isActive);
      const radio = option.querySelector("input");
      if (radio) {
        radio.checked = isActive;
      }
    });

    fieldQty.hidden = mode !== "qty";
    fieldVolume.hidden = mode !== "volume";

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
    lines.push("МастерРасчёт — смета: массив дерева");
    lines.push("Порода: " + result.species.name + " (" + result.species.density + " кг/м³)");
    lines.push("Сечение: " + result.thickness + " × " + result.width + " мм, длина " + result.length + " мм");
    lines.push("Цена: " + moneyFormat.format(result.price) + " ₽/м³, запас на обрезки " +
      intFormat.format(result.waste) + " %");
    lines.push("Режим: " + (result.mode === "volume" ? "по нужному объёму" : "по количеству"));
    lines.push("");
    lines.push("Итоги:");
    lines.push("Объём 1 штуки: " + formatVolume(result.volumeOne) + " м³");
    lines.push("Штук к покупке: " + intFormat.format(result.pieces) + " шт.");
    lines.push("Общий объём с запасом: " + formatVolume(result.totalVolume) + " м³");
    lines.push("Площадь поверхности: " + areaFormat.format(result.surfaceTotal) + " м²");
    lines.push("Примерный вес: " + formatWeight(result.weightTotal) + " кг");
    lines.push("Стоимость 1 штуки: " + moneyFormat.format(Math.round(result.costOne)) + " ₽");
    lines.push("Общая стоимость: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте размеры, плотность и цены перед покупкой.");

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
      mode,
      thickness: readClamped(thicknessInput, 1, 2000, 1),
      width: readClamped(widthInput, 1, 2000, 1),
      length: readClamped(lengthInput, 1, 12000, 1),
      species: SPECIES[speciesSelect.value] ? speciesSelect.value : "pine",
      qty: Math.floor(readClamped(qtyInput, 1, 100000, 1)),
      volume: readClamped(volumeInput, 0.0001, 1000, 0.5),
      price: readClamped(priceInput, 0, 10000000, 0),
      waste: readClamped(wasteInput, 0, 100, 0),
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

  function setInputValue(input, value, min, max) {
    if (Number.isFinite(Number(value))) {
      input.value = clamp(Number(value), min, max);
    }
  }

  function applyState(state) {
    if (!state || typeof state !== "object") {
      return false;
    }

    setInputValue(thicknessInput, state.thickness, 1, 2000);
    setInputValue(widthInput, state.width, 1, 2000);
    setInputValue(lengthInput, state.length, 1, 12000);
    setInputValue(qtyInput, state.qty, 1, 100000);
    setInputValue(volumeInput, state.volume, 0.0001, 1000);
    setInputValue(priceInput, state.price, 0, 10000000);
    setInputValue(wasteInput, state.waste, 0, 100);

    speciesSelect.value = SPECIES[state.species] ? state.species : "pine";
    setMode(state.mode, false);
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
    if (!thicknessInput || !volumeOneOutput) {
      return;
    }

    modeOptions.forEach((option) => {
      const radio = option.querySelector("input");
      if (radio) {
        radio.addEventListener("change", () => {
          if (radio.checked) {
            setMode(option.dataset.modeOption);
          }
        });
      }
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target === speciesSelect) {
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

    if (!loadSavedEstimate()) {
      setMode("qty", false);
      calculate();
    }
  }

  initialize();
})();
