// Калькулятор вальмовой (четырёхскатной) и шатровой крыши.
(function () {
  "use strict";

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const typeSelect = document.getElementById("roof-type");
  const lengthInput = document.getElementById("house-length");
  const widthInput = document.getElementById("house-width");
  const ridgeModeSelect = document.getElementById("ridge-mode");
  const heightInput = document.getElementById("ridge-height");
  const angleInput = document.getElementById("roof-angle");
  const ridgeLengthInput = document.getElementById("ridge-length");
  const eavesInput = document.getElementById("eaves-overhang");
  const coverageSelect = document.getElementById("coverage-type");
  const unitAreaInput = document.getElementById("unit-area");
  const reserveInput = document.getElementById("reserve-percent");

  const ridgeHeightField = document.getElementById("ridge-height-field");
  const angleField = document.getElementById("angle-field");

  const totalAreaOutput = document.getElementById("total-area");
  const rowRafterOutput = document.getElementById("row-rafter");
  const hipRafterOutput = document.getElementById("hip-rafter");
  const ridgeLengthOutput = document.getElementById("ridge-length-out");
  const ribsLengthOutput = document.getElementById("ribs-length");
  const coverageLabel = document.getElementById("coverage-label");
  const coverageCountOutput = document.getElementById("coverage-count");
  const planksOutput = document.getElementById("planks-length");
  const aeroOutput = document.getElementById("aero-length");
  const membraneOutput = document.getElementById("membrane-area");
  const battensOutput = document.getElementById("battens-length");
  const recommendationOutput = document.getElementById("hip-recommendation");

  const tableBody = document.getElementById("hip-body");
  const tableTotal = document.getElementById("hip-foot-total");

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

  function syncMode() {
    const isAngle = ridgeModeSelect.value === "angle";
    ridgeHeightField.hidden = isAngle;
    angleField.hidden = !isAngle;
  }

  function calculate() {
    const type = typeSelect.value;
    const houseLength = readClamped(lengthInput, 2, 100, 10);
    const houseWidth = readClamped(widthInput, 2, 50, 8);
    const mode = ridgeModeSelect.value;
    const angle = readClamped(angleInput, 5, 80, 35);
    const height = readClamped(heightInput, 0.1, 20, 2.5);
    const manualRidge = readClamped(ridgeLengthInput, 0, 100, 0);
    const eaves = readClamped(eavesInput, 0, 150, 50) / 100;
    const coverage = coverageSelect.value;
    const unitArea = readClamped(unitAreaInput, 0.1, 20, 1.9);
    const reserve = readClamped(reserveInput, 0, 40, 16);

    // Горизонтальный вынос от конька/центра до карниза.
    const span = type === "pyramid" ? (houseLength + houseWidth) / 2 : houseWidth;
    const baseRun = span / 2;
    const run = baseRun + eaves;

    const rise = mode === "angle"
      ? baseRun * Math.tan(angle * Math.PI / 180)
      : height;

    const rowRafter = Math.sqrt(run * run + rise * rise);

    let totalArea = 0;
    let ridgeLength = 0;
    let hipRun = run;
    const eaveL = houseLength + 2 * eaves;
    const eaveW = houseWidth + 2 * eaves;

    if (type === "pyramid") {
      // Четыре равных треугольника, сходящихся в одной точке.
      const slant = Math.sqrt(run * run + rise * rise);
      totalArea = 4 * 0.5 * eaveW * slant;
      ridgeLength = 0;
    } else if (type === "half") {
      // Полувальмовая: вальмы усечены, накосные стропила короче.
      ridgeLength = manualRidge > 0 ? manualRidge : Math.max(0, houseLength - houseWidth);
      const trapezoidSlant = Math.sqrt(run * run + rise * rise);
      const trapezoidArea = 0.5 * (ridgeLength + eaveL) * trapezoidSlant;
      hipRun = baseRun * 0.5 + eaves;
      const hipSlant = Math.sqrt(hipRun * hipRun + rise * rise);
      const hipArea = 0.5 * eaveW * hipSlant;
      totalArea = 2 * trapezoidArea + 2 * hipArea;
    } else {
      // Классическая вальмовая: две трапеции и две треугольные вальмы.
      ridgeLength = manualRidge > 0 ? manualRidge : Math.max(0, houseLength - houseWidth);
      const trapezoidSlant = Math.sqrt(run * run + rise * rise);
      const trapezoidArea = 0.5 * (ridgeLength + eaveL) * trapezoidSlant;
      const hipSlant = Math.sqrt(run * run + rise * rise);
      const hipArea = 0.5 * eaveW * hipSlant;
      totalArea = 2 * trapezoidArea + 2 * hipArea;
    }

    // Накосное (диагональное) стропило.
    const hipRafter = Math.sqrt(2 * hipRun * hipRun + rise * rise);
    const ribsLength = 4 * hipRafter;

    // Покрытие с повышенным запасом на диагональную подрезку.
    const coverageValue = safeCeil(totalArea * (1 + reserve / 100) / unitArea);
    const coverageLabelText = coverage === "flexible" ? "Количество упаковок" : "Количество листов";
    const coverageUnit = coverage === "flexible" ? " уп." : " шт.";

    // Коньково-рёберные планки и аэроэлемент — по коньку и рёбрам.
    const planksLength = ridgeLength + ribsLength;
    const aeroLength = ridgeLength + ribsLength;

    // Мембрана с нахлёстом и обрешётка.
    const membraneArea = totalArea * 1.15;
    const battensLength = totalArea * 3.0;

    const typeNames = {
      hip: "классическая вальмовая",
      pyramid: "шатровая",
      half: "полувальмовая"
    };

    const rows = [
      {
        name: "Тип крыши",
        note: "Геометрия скатов",
        value: typeNames[type]
      },
      {
        name: "Подъём конька",
        note: mode === "angle" ? "Угол " + intFormat.format(angle) + "°" : "Задан высотой",
        value: decimalFormat.format(rise) + " м"
      },
      {
        name: "Рядовое стропило",
        note: "Наклон ската",
        value: decimalFormat.format(rowRafter) + " м"
      },
      {
        name: "Накосное стропило",
        note: "Диагональ к углу дома",
        value: decimalFormat.format(hipRafter) + " м"
      },
      {
        name: "Длина конька",
        note: type === "pyramid" ? "Точка вместо конька" : "Верхнее ребро",
        value: decimalFormat.format(ridgeLength) + " м"
      },
      {
        name: "Все 4 ребра вальмы",
        note: "4 × накосное стропило",
        value: decimalFormat.format(ribsLength) + " м"
      },
      {
        name: "Площадь скатов",
        note: "С учётом свесов",
        value: decimalFormat.format(totalArea) + " м²"
      },
      {
        name: coverageLabelText,
        note: "Полезная площадь " + decimalFormat.format(unitArea) + " м², запас " + intFormat.format(reserve) + " %",
        value: intFormat.format(coverageValue) + coverageUnit
      },
      {
        name: "Коньково-рёберные планки",
        note: "Конёк + рёбра",
        value: decimalFormat.format(planksLength) + " м"
      },
      {
        name: "Площадь мембраны",
        note: "С нахлёстом 15 %",
        value: decimalFormat.format(membraneArea) + " м²"
      },
      {
        name: "Обрешётка",
        note: "С учётом диагоналей",
        value: decimalFormat.format(battensLength) + " м"
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = decimalFormat.format(totalArea * (1 + reserve / 100)) + " м²";

    totalAreaOutput.textContent = decimalFormat.format(totalArea) + " м²";
    rowRafterOutput.textContent = decimalFormat.format(rowRafter) + " м";
    hipRafterOutput.textContent = decimalFormat.format(hipRafter) + " м";
    ridgeLengthOutput.textContent = decimalFormat.format(ridgeLength) + " м";
    ribsLengthOutput.textContent = decimalFormat.format(ribsLength) + " м";
    coverageLabel.textContent = coverageLabelText;
    coverageCountOutput.textContent = intFormat.format(coverageValue) + coverageUnit;
    planksOutput.textContent = decimalFormat.format(planksLength) + " м";
    aeroOutput.textContent = decimalFormat.format(aeroLength) + " м";
    membraneOutput.textContent = decimalFormat.format(membraneArea) + " м²";
    battensOutput.textContent = decimalFormat.format(battensLength) + " м";

    let recommendation = typeNames[type] + ": площадь скатов " + decimalFormat.format(totalArea) +
      " м², с запасом " + intFormat.format(reserve) + " % — " +
      decimalFormat.format(totalArea * (1 + reserve / 100)) + " м².";
    if (type === "pyramid" && Math.abs(houseLength - houseWidth) > 0.5) {
      recommendation += " Для шатровой крыши длина и ширина дома должны быть равны — проверьте размеры.";
    }
    if (type === "half") {
      recommendation += " Полувальмовая: вальмы усечены, накосные стропила короче классических.";
    }
    recommendation += " На диагональных скатах много косых резов — заложите повышенный запас покрытия.";
    recommendationOutput.textContent = recommendation;

    lastResult = {
      type,
      typeName: typeNames[type],
      houseLength,
      houseWidth,
      mode,
      angle,
      rise,
      rowRafter,
      hipRafter,
      ridgeLength,
      ribsLength,
      totalArea,
      coverage,
      coverageLabelText,
      coverageValue,
      coverageUnit,
      planksLength,
      aeroLength,
      membraneArea,
      battensLength,
      reserve,
      recommendation
    };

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
    const coverageNames = {
      metal: "металлочерепица",
      profile: "профнастил",
      flexible: "гибкая черепица"
    };

    const lines = [];
    lines.push("МастерРасчёт — расчёт вальмовой / шатровой крыши");
    lines.push("Тип крыши: " + result.typeName);
    lines.push("Длина дома: " + decimalFormat.format(result.houseLength) + " м");
    lines.push("Ширина дома: " + decimalFormat.format(result.houseWidth) + " м");
    lines.push("Подъём конька: " + decimalFormat.format(result.rise) + " м");
    lines.push("Покрытие: " + coverageNames[result.coverage]);
    lines.push("");
    lines.push("Площадь всех скатов: " + decimalFormat.format(result.totalArea) + " м²");
    lines.push("Рядовое стропило: " + decimalFormat.format(result.rowRafter) + " м");
    lines.push("Накосное стропило: " + decimalFormat.format(result.hipRafter) + " м");
    lines.push("Длина конька: " + decimalFormat.format(result.ridgeLength) + " м");
    lines.push("Все 4 ребра вальмы: " + decimalFormat.format(result.ribsLength) + " м");
    lines.push(result.coverageLabelText + ": " + intFormat.format(result.coverageValue) + result.coverageUnit);
    lines.push("Коньково-рёберные планки: " + decimalFormat.format(result.planksLength) + " м");
    lines.push("Аэроэлемент конька / хребта: " + decimalFormat.format(result.aeroLength) + " м");
    lines.push("Площадь мембраны: " + decimalFormat.format(result.membraneArea) + " м²");
    lines.push("Метраж обрешётки: " + decimalFormat.format(result.battensLength) + " м");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Проверьте раскрой по схеме укладки.");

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

    ridgeModeSelect.addEventListener("change", syncMode);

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

    syncMode();
    calculate();
  }

  initialize();
})();
