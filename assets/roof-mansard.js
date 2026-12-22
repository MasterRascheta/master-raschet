// Калькулятор мансардной (ломаной) крыши.
(function () {
  "use strict";

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const lengthInput = document.getElementById("house-length");
  const widthInput = document.getElementById("house-width");
  const lowerHeightInput = document.getElementById("lower-height");
  const lowerAngleInput = document.getElementById("lower-angle");
  const upperAngleInput = document.getElementById("upper-angle");
  const atticWidthInput = document.getElementById("attic-width");
  const eavesInput = document.getElementById("eaves-overhang");
  const gableInput = document.getElementById("gable-overhang");
  const coverageSelect = document.getElementById("coverage-type");
  const unitAreaInput = document.getElementById("unit-area");
  const thicknessSelect = document.getElementById("insulation-thickness");
  const reserveInput = document.getElementById("reserve-percent");

  const lowerRafterOutput = document.getElementById("lower-rafter");
  const upperRafterOutput = document.getElementById("upper-rafter");
  const lowerAreaOutput = document.getElementById("lower-area");
  const upperAreaOutput = document.getElementById("upper-area");
  const totalAreaOutput = document.getElementById("total-area");
  const frontonOutput = document.getElementById("fronton-area");
  const coverageLabel = document.getElementById("coverage-label");
  const coverageCountOutput = document.getElementById("coverage-count");
  const ridgeOutput = document.getElementById("ridge-length");
  const breakPlanksOutput = document.getElementById("break-planks");
  const eavesWindOutput = document.getElementById("eaves-wind-planks");
  const insulationOutput = document.getElementById("insulation-volume");
  const recommendationOutput = document.getElementById("mansard-recommendation");

  const tableBody = document.getElementById("mansard-body");
  const tableTotal = document.getElementById("mansard-foot-total");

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

  function calculate() {
    const houseLength = readClamped(lengthInput, 2, 100, 10);
    const houseWidth = readClamped(widthInput, 2, 50, 8);
    const lowerHeight = readClamped(lowerHeightInput, 0.3, 10, 1.2);
    const lowerAngle = readClamped(lowerAngleInput, 30, 85, 60);
    const upperAngle = readClamped(upperAngleInput, 10, 60, 30);
    const atticWidth = readClamped(atticWidthInput, 0, 20, 2.4);
    const eaves = readClamped(eavesInput, 0, 150, 50) / 100;
    const gable = readClamped(gableInput, 0, 150, 40) / 100;
    const coverage = coverageSelect.value;
    const unitArea = readClamped(unitAreaInput, 0.1, 20, 1.9);
    const thickness = parseInt(thicknessSelect.value, 10) || 150;
    const reserve = readClamped(reserveInput, 0, 30, 10);

    const lowerRad = lowerAngle * Math.PI / 180;
    const upperRad = upperAngle * Math.PI / 180;

    // Горизонтальный вынос нижнего ската.
    const lowerRun = lowerHeight / Math.tan(lowerRad);

    // Остаток горизонтали до центра минус половина ригеля — вынос верхнего ската.
    const remaining = houseWidth / 2 - lowerRun;
    const upperRun = Math.max(0, remaining - atticWidth / 2);

    // Высота верхнего ската и общий подъём конька.
    const upperHeight = upperRun * Math.tan(upperRad);
    const ridgeHeight = lowerHeight + upperHeight;

    // Длины стропил с учётом карнизного свеса у нижнего ската.
    const lowerRafter = Math.sqrt((lowerRun + eaves) * (lowerRun + eaves) + lowerHeight * lowerHeight);
    const upperRafter = Math.sqrt(upperRun * upperRun + upperHeight * upperHeight);

    // Длина вдоль дома с фронтонными свесами.
    const roofLength = houseLength + 2 * gable;

    const lowerArea = 2 * roofLength * lowerRafter;
    const upperArea = 2 * roofLength * upperRafter;
    const totalArea = lowerArea + upperArea;

    // Площадь двух фронтонов (торцов мансарды).
    const frontonOne = houseWidth * lowerHeight + 0.5 * (2 * upperRun + atticWidth) * upperHeight;
    const frontonArea = 2 * frontonOne;

    // Покрытие с запасом.
    const coverageValue = safeCeil(totalArea * (1 + reserve / 100) / unitArea);
    const coverageLabelText = coverage === "flexible" ? "Количество упаковок" : "Количество листов";
    const coverageUnit = coverage === "flexible" ? " уп." : " шт.";

    // Конёк и планка перелома ската (по двум сторонам).
    const ridgeLength = roofLength;
    const breakPlanks = 2 * roofLength;

    // Карнизные и ветровые (торцевые) планки.
    const eavesPlanks = 2 * roofLength;
    const windPlanks = 4 * (lowerRafter + upperRafter);
    const eavesWindPlanks = eavesPlanks + windPlanks;

    // Объём утеплителя по контуру мансарды (скаты).
    const insulationVolume = totalArea * (thickness / 1000);

    const coverageNames = {
      metal: "металлочерепица",
      profile: "профнастил",
      flexible: "гибкая черепица"
    };

    const rows = [
      {
        name: "Нижнее стропило",
        note: "Крутой скат, угол " + intFormat.format(lowerAngle) + "°",
        value: decimalFormat.format(lowerRafter) + " м"
      },
      {
        name: "Верхнее стропило",
        note: "Пологий скат, угол " + intFormat.format(upperAngle) + "°",
        value: decimalFormat.format(upperRafter) + " м"
      },
      {
        name: "Высота конька",
        note: "От карниза до конька",
        value: decimalFormat.format(ridgeHeight) + " м"
      },
      {
        name: "Площадь нижних скатов",
        note: "2 × длина × нижнее стропило",
        value: decimalFormat.format(lowerArea) + " м²"
      },
      {
        name: "Площадь верхних скатов",
        note: "2 × длина × верхнее стропило",
        value: decimalFormat.format(upperArea) + " м²"
      },
      {
        name: "Общая площадь кровли",
        note: "Нижние + верхние скаты",
        value: decimalFormat.format(totalArea) + " м²"
      },
      {
        name: "Площадь двух фронтонов",
        note: "Для обшивки и утепления торцов",
        value: decimalFormat.format(frontonArea) + " м²"
      },
      {
        name: coverageLabelText,
        note: "Покрытие: " + coverageNames[coverage] + ", запас " + intFormat.format(reserve) + " %",
        value: intFormat.format(coverageValue) + coverageUnit
      },
      {
        name: "Конёк",
        note: "Верхнее ребро мансарды",
        value: decimalFormat.format(ridgeLength) + " м"
      },
      {
        name: "Планка перелома ската",
        note: "Внешний и внутренний излом",
        value: decimalFormat.format(breakPlanks) + " м"
      },
      {
        name: "Карнизные и ветровые планки",
        note: "Карниз + торцы скатов",
        value: decimalFormat.format(eavesWindPlanks) + " м"
      },
      {
        name: "Объём утеплителя",
        note: "Толщина " + thickness + " мм по скатам",
        value: decimalFormat.format(insulationVolume) + " м³"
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

    lowerRafterOutput.textContent = decimalFormat.format(lowerRafter) + " м";
    upperRafterOutput.textContent = decimalFormat.format(upperRafter) + " м";
    lowerAreaOutput.textContent = decimalFormat.format(lowerArea) + " м²";
    upperAreaOutput.textContent = decimalFormat.format(upperArea) + " м²";
    totalAreaOutput.textContent = decimalFormat.format(totalArea) + " м²";
    frontonOutput.textContent = decimalFormat.format(frontonArea) + " м²";
    coverageLabel.textContent = coverageLabelText;
    coverageCountOutput.textContent = intFormat.format(coverageValue) + coverageUnit;
    ridgeOutput.textContent = decimalFormat.format(ridgeLength) + " м";
    breakPlanksOutput.textContent = decimalFormat.format(breakPlanks) + " м";
    eavesWindOutput.textContent = decimalFormat.format(eavesWindPlanks) + " м";
    insulationOutput.textContent = decimalFormat.format(insulationVolume) + " м³";

    let recommendation = "Высота конька " + decimalFormat.format(ridgeHeight) + " м. Площадь кровли " +
      decimalFormat.format(totalArea) + " м², с запасом " + intFormat.format(reserve) + " % — " +
      decimalFormat.format(totalArea * (1 + reserve / 100)) + " м².";
    if (upperRun <= 0) {
      recommendation += " Верхний скат не помещается: уменьшите высоту нижнего ската или ширину ригеля.";
    }
    recommendation += " Утеплитель по контуру мансарды — " + decimalFormat.format(insulationVolume) +
      " м³ при толщине " + thickness + " мм.";
    recommendationOutput.textContent = recommendation;

    lastResult = {
      houseLength,
      houseWidth,
      lowerHeight,
      lowerAngle,
      upperAngle,
      atticWidth,
      eaves,
      gable,
      coverage,
      coverageName: coverageNames[coverage],
      unitArea,
      thickness,
      reserve,
      lowerRun,
      upperRun,
      upperHeight,
      ridgeHeight,
      lowerRafter,
      upperRafter,
      lowerArea,
      upperArea,
      totalArea,
      frontonArea,
      coverageLabelText,
      coverageValue,
      coverageUnit,
      ridgeLength,
      breakPlanks,
      eavesWindPlanks,
      insulationVolume,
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
    const lines = [];
    lines.push("МастерРасчёт — расчёт мансардной (ломаной) крыши");
    lines.push("Длина дома: " + decimalFormat.format(result.houseLength) + " м");
    lines.push("Ширина дома: " + decimalFormat.format(result.houseWidth) + " м");
    lines.push("Нижний скат: высота " + decimalFormat.format(result.lowerHeight) + " м, угол " + intFormat.format(result.lowerAngle) + "°");
    lines.push("Верхний скат: угол " + intFormat.format(result.upperAngle) + "°");
    lines.push("Ширина ригеля: " + decimalFormat.format(result.atticWidth) + " м");
    lines.push("Покрытие: " + result.coverageName + ", запас " + intFormat.format(result.reserve) + " %");
    lines.push("");
    lines.push("Нижнее стропило: " + decimalFormat.format(result.lowerRafter) + " м");
    lines.push("Верхнее стропило: " + decimalFormat.format(result.upperRafter) + " м");
    lines.push("Высота конька: " + decimalFormat.format(result.ridgeHeight) + " м");
    lines.push("Площадь нижних скатов: " + decimalFormat.format(result.lowerArea) + " м²");
    lines.push("Площадь верхних скатов: " + decimalFormat.format(result.upperArea) + " м²");
    lines.push("Общая площадь кровли: " + decimalFormat.format(result.totalArea) + " м²");
    lines.push("Площадь двух фронтонов: " + decimalFormat.format(result.frontonArea) + " м²");
    lines.push(result.coverageLabelText + ": " + intFormat.format(result.coverageValue) + result.coverageUnit);
    lines.push("Конёк: " + decimalFormat.format(result.ridgeLength) + " м");
    lines.push("Планка перелома ската: " + decimalFormat.format(result.breakPlanks) + " м");
    lines.push("Карнизные и ветровые планки: " + decimalFormat.format(result.eavesWindPlanks) + " м");
    lines.push("Объём утеплителя: " + decimalFormat.format(result.insulationVolume) + " м³ (" + result.thickness + " мм)");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Геометрию уточняйте по проекту мансарды.");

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

    calculate();
  }

  initialize();
})();
