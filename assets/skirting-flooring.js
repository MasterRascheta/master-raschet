// Калькулятор плинтусов и линолеума / кварцвинила.
(function () {
  "use strict";

  const SKIRTING_RESERVE = 7;

  const numberFormat0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modeRadios = document.querySelectorAll('input[name="calc-mode"]');
  const modeOptions = document.querySelectorAll("[data-mode-option]");

  const skirtingPanel = document.getElementById("skirting-panel");
  const flooringPanel = document.getElementById("flooring-panel");

  // Плинтусы
  const skModeRadios = document.querySelectorAll('input[name="skirting-mode"]');
  const skDimsInput = document.getElementById("skirting-dims");
  const skPerimeterInput = document.getElementById("skirting-perimeter");
  const skLengthInput = document.getElementById("room-length");
  const skWidthInput = document.getElementById("room-width");
  const skDoorInput = document.getElementById("door-width");
  const skStripInput = document.getElementById("strip-length");
  const skInnerInput = document.getElementById("inner-corners");
  const skOuterInput = document.getElementById("outer-corners");
  const skStripPriceInput = document.getElementById("strip-price");
  const skConnectorPriceInput = document.getElementById("connector-price");

  const skLengthOutput = document.getElementById("skirting-length");
  const skStripsOutput = document.getElementById("strips-count");
  const skConnectorsOutput = document.getElementById("connectors-count");
  const skCornersOutput = document.getElementById("corners-count");
  const skCapsOutput = document.getElementById("caps-count");
  const skCostOutput = document.getElementById("skirting-cost");
  const skTotalOutput = document.getElementById("skirting-total");

  // Линолеум / кварцвинил
  const flRoomLengthInput = document.getElementById("fl-length");
  const flRoomWidthInput = document.getElementById("fl-width");
  const flSourceRadios = document.querySelectorAll('input[name="floor-source"]');
  const flSourceOptions = document.querySelectorAll("[data-floor-source]");
  const flRollField = document.getElementById("fl-roll-field");
  const flPackField = document.getElementById("fl-pack-field");
  const flRollWidthInput = document.getElementById("roll-width");
  const flPackAreaInput = document.getElementById("pack-area");
  const flReserveInput = document.getElementById("floor-reserve");
  const flUnitModeSelect = document.getElementById("fl-unit-mode");
  const flUnitModeField = document.getElementById("fl-unit-mode-field");
  const flUnitPriceInput = document.getElementById("fl-unit-price");
  const flMaterialPriceInput = document.getElementById("fl-material-price");

  const flAreaOutput = document.getElementById("floor-area");
  const flMaterialOutput = document.getElementById("floor-material");
  const flUnitsOutput = document.getElementById("floor-units");
  const flUnitsNote = document.getElementById("floor-units-note");
  const flCostOutput = document.getElementById("floor-cost");
  const flTotalOutput = document.getElementById("floor-total");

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
    const checked = document.querySelector('input[name="calc-mode"]:checked');
    return checked && checked.value === "flooring" ? "flooring" : "skirting";
  }

  function getSkirtingMode() {
    const checked = document.querySelector('input[name="skirting-mode"]:checked');
    return checked && checked.value === "perimeter" ? "perimeter" : "dims";
  }

  function getFloorSource() {
    const checked = document.querySelector('input[name="floor-source"]:checked');
    return checked && checked.value === "pack" ? "pack" : "roll";
  }

  function syncMode(shouldRecalculate) {
    const mode = getMode();

    modeOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    skirtingPanel.hidden = mode !== "skirting";
    flooringPanel.hidden = mode !== "flooring";

    document.querySelectorAll("[data-result-block]").forEach((block) => {
      block.hidden = block.dataset.resultBlock !== mode;
    });

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function syncSkirtingMode() {
    const mode = getSkirtingMode();
    skDimsInput.hidden = mode !== "dims";
    skPerimeterInput.hidden = mode !== "perimeter";
  }

  function syncFloorSource() {
    const source = getFloorSource();

    flSourceOptions.forEach((option) => {
      const input = option.querySelector("input");
      option.classList.toggle("is-active", Boolean(input && input.checked));
    });

    flRollField.hidden = source !== "roll";
    flPackField.hidden = source !== "pack";

    if (flUnitModeField) {
      flUnitModeField.hidden = source !== "pack";
    }
  }

  function computeSkirting() {
    let perimeter;

    if (getSkirtingMode() === "perimeter") {
      perimeter = readClamped(skPerimeterInput, 0, 1000, 14);
    } else {
      perimeter = 2 * (readClamped(skLengthInput, 0, 500, 4) +
        readClamped(skWidthInput, 0, 500, 3));
    }

    const doorWidth = readClamped(skDoorInput, 0, 1000, 0.9);
    const stripLength = readClamped(skStripInput, 0.5, 20, 2.5);
    const inner = Math.floor(readClamped(skInnerInput, 0, 100, 4));
    const outer = Math.floor(readClamped(skOuterInput, 0, 100, 0));
    const stripPrice = readClamped(skStripPriceInput, 0, 1000000, 0);
    const connectorPrice = readClamped(skConnectorPriceInput, 0, 1000000, 0);

    const netLength = Math.max(perimeter - doorWidth, 0);
    const lengthReserve = netLength * (1 + SKIRTING_RESERVE / 100);
    const strips = stripLength > 0 ? safeCeil(lengthReserve / stripLength) : 0;

    const joints = safeCeil(netLength / stripLength) - 1;
    const connectors = Math.max(joints, 0);
    const innerCorners = inner;
    const outerCorners = outer;
    const caps = 2; // по одной заглушке на каждый дверной проём

    const fittingCount = connectors + innerCorners + outerCorners + caps;
    const cost = strips * stripPrice + fittingCount * connectorPrice;

    skLengthOutput.textContent = numberFormat2.format(lengthReserve) + " м";
    skStripsOutput.textContent = numberFormat0.format(strips) + " шт.";
    skConnectorsOutput.textContent = numberFormat0.format(connectors) + " шт.";
    skCornersOutput.textContent = numberFormat0.format(innerCorners + outerCorners) + " шт.";
    skCapsOutput.textContent = numberFormat0.format(caps) + " шт.";
    skCostOutput.textContent = moneyFormat.format(Math.round(strips * stripPrice)) + " ₽";
    skTotalOutput.textContent = moneyFormat.format(Math.round(cost)) + " ₽";

    return {
      perimeter,
      doorWidth,
      netLength,
      lengthReserve,
      stripLength,
      strips,
      inner,
      outer,
      connectors,
      caps,
      fittingCount,
      stripPrice,
      connectorPrice,
      cost
    };
  }

  function computeFlooring() {
    const length = readClamped(flRoomLengthInput, 0, 500, 4);
    const width = readClamped(flRoomWidthInput, 0, 500, 3);
    const area = length * width;
    const reserve = readClamped(flReserveInput, 0, 100, 10);
    const areaReserve = area * (1 + reserve / 100);

    const source = getFloorSource();
    const unitMode = flUnitModeSelect.value;
    const unitPrice = readClamped(flUnitPriceInput, 0, 1000000, 0);
    const materialPrice = readClamped(flMaterialPriceInput, 0, 1000000, 0);

    let units = 0;
    let unitNote = "";
    let cost = 0;

    if (source === "roll") {
      const rollWidth = readClamped(flRollWidthInput, 0.5, 20, 3);
      units = rollWidth > 0 ? safeCeil(areaReserve / rollWidth) : 0;
      unitNote = "полотнищами по " + numberFormat2.format(rollWidth) + " м";
      cost = units * rollWidth * materialPrice;
    } else {
      const packArea = readClamped(flPackAreaInput, 0.1, 50, 2.2);
      units = packArea > 0 ? safeCeil(areaReserve / packArea) : 0;
      unitNote = "упаковками по " + numberFormat2.format(packArea) + " м²";
      cost = unitMode === "pack" ? units * unitPrice : units * packArea * materialPrice;
    }

    flAreaOutput.textContent = numberFormat2.format(area) + " м²";
    flMaterialOutput.textContent = numberFormat2.format(areaReserve) + " м²";
    flUnitsOutput.textContent = numberFormat0.format(units) + " шт.";
    flUnitsNote.textContent = unitNote;
    flCostOutput.textContent = moneyFormat.format(Math.round(cost)) + " ₽";
    flTotalOutput.textContent = moneyFormat.format(Math.round(cost)) + " ₽";

    return {
      length,
      width,
      area,
      reserve,
      areaReserve,
      source,
      units,
      unitNote,
      unitMode,
      unitPrice,
      materialPrice,
      cost
    };
  }

  function calculate() {
    if (getMode() === "skirting") {
      lastResult = { kind: "skirting", data: computeSkirting() };
    } else {
      lastResult = { kind: "flooring", data: computeFlooring() };
    }
    return lastResult;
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
    lines.push("МастерРасчёт — смета: плинтусы и покрытие пола");
    lines.push("");

    if (result.kind === "skirting") {
      const d = result.data;
      lines.push("Режим: плинтусы и фурнитура");
      lines.push("Чистая длина: " + numberFormat2.format(d.netLength) + " м");
      lines.push("С запасом " + SKIRTING_RESERVE + " %: " +
        numberFormat2.format(d.lengthReserve) + " м");
      lines.push("Планок: " + numberFormat0.format(d.strips) + " шт.");
      lines.push("Соединители: " + numberFormat0.format(d.connectors) + " шт.");
      lines.push("Внутренние углы: " + numberFormat0.format(d.inner) + " шт.");
      lines.push("Наружные углы: " + numberFormat0.format(d.outer) + " шт.");
      lines.push("Заглушки: " + numberFormat0.format(d.caps) + " шт.");
      lines.push("Итого: " + moneyFormat.format(Math.round(d.cost)) + " ₽");
    } else {
      const d = result.data;
      lines.push("Режим: " + (d.source === "roll" ? "линолеум в рулонах" : "кварцвинил / SPC в упаковках"));
      lines.push("Площадь комнаты: " + numberFormat2.format(d.area) + " м²");
      lines.push("С запасом " + numberFormat0.format(d.reserve) + " %: " +
        numberFormat2.format(d.areaReserve) + " м²");
      lines.push((d.source === "roll" ? "Полотнищ" : "Упаковок") + ": " +
        numberFormat0.format(d.units) + " шт. (" + d.unitNote + ")");
      lines.push("Итого: " + moneyFormat.format(Math.round(d.cost)) + " ₽");
    }

    lines.push("");
    lines.push("Расчёт справочный. Проверьте размеры и длину планок в магазине.");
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

  function initialize() {
    if (!skirtingPanel) {
      return;
    }

    modeRadios.forEach((radio) => {
      radio.addEventListener("change", () => syncMode());
    });

    skModeRadios.forEach((radio) => {
      radio.addEventListener("change", () => {
        syncSkirtingMode();
        calculate();
      });
    });

    flSourceRadios.forEach((radio) => {
      radio.addEventListener("change", () => {
        syncFloorSource();
        calculate();
      });
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        calculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target instanceof HTMLSelectElement) {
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

    syncSkirtingMode();
    syncFloorSource();
    syncMode(false);
    calculate();
  }

  initialize();
})();
