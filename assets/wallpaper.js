// Калькулятор обоев и клея.
(function () {
  "use strict";

  const numberFormat0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const numberFormat1 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  });
  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const roomLengthInput = document.getElementById("room-length");
  const roomWidthInput = document.getElementById("room-width");
  const heightInput = document.getElementById("wall-height");
  const deductInput = document.getElementById("deduct-width");

  const rollWidthSelect = document.getElementById("roll-width");
  const customWidthField = document.getElementById("custom-width-field");
  const customWidthInput = document.getElementById("custom-width");
  const rollLengthSelect = document.getElementById("roll-length");
  const customLengthField = document.getElementById("custom-length-field");
  const customLengthInput = document.getElementById("custom-length");
  const rapportInput = document.getElementById("rapport");
  const reserveInput = document.getElementById("reserve-strip");

  const rollPriceInput = document.getElementById("roll-price");
  const glueAreaInput = document.getElementById("glue-area");
  const gluePriceInput = document.getElementById("glue-price");

  const stripsPerRollOutput = document.getElementById("strips-per-roll");
  const stripsOutput = document.getElementById("strips-total");
  const stripsNote = document.getElementById("strips-note");
  const rollsOutput = document.getElementById("rolls-count");
  const glueOutput = document.getElementById("glue-packs");
  const wallpaperCostOutput = document.getElementById("wallpaper-cost");
  const glueCostOutput = document.getElementById("glue-cost");
  const totalCostOutput = document.getElementById("total-cost");

  const copyButton = document.getElementById("copy-estimate");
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

  function getRollWidth() {
    if (rollWidthSelect.value === "custom") {
      return readClamped(customWidthInput, 0.1, 10, 0.53);
    }
    return toNumber(rollWidthSelect.value, 0.53);
  }

  function getRollLength() {
    if (rollLengthSelect.value === "custom") {
      return readClamped(customLengthInput, 1, 100, 10.05);
    }
    return toNumber(rollLengthSelect.value, 10.05);
  }

  function calculate() {
    const roomLength = readClamped(roomLengthInput, 0, 500, 4);
    const roomWidth = readClamped(roomWidthInput, 0, 500, 3);
    const height = readClamped(heightInput, 0, 20, 2.7);
    const deduct = readClamped(deductInput, 0, 1000, 0);

    const rollWidth = getRollWidth();
    const rollLength = getRollLength();
    const rapport = readClamped(rapportInput, 0, 500, 0) / 100; // см → м
    const reserve = readClamped(reserveInput, 0, 100, 10) / 100; // см → м

    const perimeter = 2 * (roomLength + roomWidth);
    const perimeterAfterDeduct = Math.max(perimeter - deduct, 0);

    // Полоса = высота стены + запас на подрезку + запас на раппорт.
    const stripLength = height + reserve + rapport;
    const stripsPerRoll = stripLength > 0 ? Math.floor(rollLength / stripLength) : 0;
    const stripsTotal = rollWidth > 0
      ? safeCeil(perimeterAfterDeduct / rollWidth)
      : 0;
    const rolls = stripsPerRoll > 0
      ? safeCeil(stripsTotal / stripsPerRoll)
      : 0;

    const rollPrice = readClamped(rollPriceInput, 0, 1000000, 0);
    const glueArea = readClamped(glueAreaInput, 1, 500, 30);
    const gluePrice = readClamped(gluePriceInput, 0, 1000000, 0);

    const wallArea = perimeterAfterDeduct * height;
    const gluePacks = glueArea > 0 ? safeCeil(wallArea / glueArea) : 0;

    const wallpaperCost = rolls * rollPrice;
    const glueCost = gluePacks * gluePrice;
    const totalCost = wallpaperCost + glueCost;

    stripsPerRollOutput.textContent = numberFormat0.format(stripsPerRoll) + " шт.";
    stripsOutput.textContent = numberFormat0.format(stripsTotal) + " шт.";
    stripsNote.textContent = "полоса " + numberFormat2.format(stripLength) + " м · периметр " +
      numberFormat2.format(perimeterAfterDeduct) + " м";
    rollsOutput.textContent = numberFormat0.format(rolls) + " шт.";
    glueOutput.textContent = numberFormat0.format(gluePacks) + " шт.";
    wallpaperCostOutput.textContent = moneyFormat.format(Math.round(wallpaperCost)) + " ₽";
    glueCostOutput.textContent = moneyFormat.format(Math.round(glueCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    return {
      roomLength,
      roomWidth,
      height,
      deduct,
      perimeter,
      perimeterAfterDeduct,
      rollWidth,
      rollLength,
      rapport,
      reserve,
      stripLength,
      stripsPerRoll,
      stripsTotal,
      rolls,
      wallArea,
      rollPrice,
      glueArea,
      gluePacks,
      wallpaperCost,
      glueCost,
      totalCost
    };
  }

  function showToast(message) {
    if (!toast) {
      return;
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }

  function buildEstimateText(result) {
    const lines = [];
    lines.push("МастерРасчёт — смета: обои и клей");
    lines.push("Комната: " + numberFormat2.format(result.roomLength) + " × " +
      numberFormat2.format(result.roomWidth) + " м, высота " +
      numberFormat2.format(result.height) + " м");
    lines.push("Вычет окон и дверей по ширине: " + numberFormat2.format(result.deduct) + " м");
    lines.push("Рулон: " + numberFormat2.format(result.rollWidth) + " × " +
      numberFormat2.format(result.rollLength) + " м");
    lines.push("Раппорт: " + numberFormat2.format(result.rapport * 100) + " см, запас на подрезку: " +
      numberFormat2.format(result.reserve * 100) + " см");
    lines.push("");
    lines.push("Итоги:");
    lines.push("Полос из рулона: " + numberFormat0.format(result.stripsPerRoll) + " шт.");
    lines.push("Всего полос по периметру: " + numberFormat0.format(result.stripsTotal) + " шт.");
    lines.push("Рулонов к покупке: " + numberFormat0.format(result.rolls) + " шт.");
    lines.push("Клей: " + numberFormat0.format(result.gluePacks) + " пачек (по " +
      numberFormat0.format(result.glueArea) + " м²)");
    lines.push("Обои: " + moneyFormat.format(Math.round(result.wallpaperCost)) + " ₽");
    lines.push("Клей: " + moneyFormat.format(Math.round(result.glueCost)) + " ₽");
    lines.push("Итого: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте раппорт и фактический размер рулона.");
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

  function syncRollFields(shouldRecalculate) {
    customWidthField.hidden = rollWidthSelect.value !== "custom";
    customLengthField.hidden = rollLengthSelect.value !== "custom";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function initialize() {
    if (!stripsPerRollOutput) {
      return;
    }

    rollWidthSelect.addEventListener("change", () => syncRollFields());
    rollLengthSelect.addEventListener("change", () => syncRollFields());

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== rollWidthSelect && event.target !== rollLengthSelect) {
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

    syncRollFields(false);
    calculate();
  }

  initialize();
})();
