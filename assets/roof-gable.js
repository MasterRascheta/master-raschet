// Калькулятор двускатной и односкатной кровли.
(function () {
  "use strict";

  const RESERVE = 10; // запас на подрезку и брак, %

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const typeSelect = document.getElementById("roof-type");
  const lengthInput = document.getElementById("house-length");
  const widthInput = document.getElementById("house-width");
  const angleInput = document.getElementById("roof-angle");
  const eavesInput = document.getElementById("eaves-overhang");
  const gableInput = document.getElementById("gable-overhang");
  const coverageSelect = document.getElementById("coverage-type");
  const sheetWidthInput = document.getElementById("sheet-width");
  const overlapInput = document.getElementById("sheet-overlap");

  const rafterOutput = document.getElementById("rafter-length");
  const ridgeHeightOutput = document.getElementById("ridge-height");
  const areaOutput = document.getElementById("slope-area");
  const coverageLabel = document.getElementById("coverage-label");
  const coverageCountOutput = document.getElementById("coverage-count");
  const ridgeOutput = document.getElementById("ridge-length");
  const planksOutput = document.getElementById("planks-length");
  const membraneOutput = document.getElementById("membrane-area");
  const battensOutput = document.getElementById("battens-length");
  const recommendationOutput = document.getElementById("roof-recommendation");

  const tableBody = document.getElementById("roof-body");
  const tableTotal = document.getElementById("roof-foot-total");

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
    const type = typeSelect.value;
    const houseLength = readClamped(lengthInput, 2, 100, 10);
    const houseWidth = readClamped(widthInput, 2, 50, 8);
    const angle = readClamped(angleInput, 5, 70, 30);
    const eaves = readClamped(eavesInput, 0, 150, 50) / 100;
    const gable = readClamped(gableInput, 0, 150, 40) / 100;
    const coverage = coverageSelect.value;
    const sheetWidth = readClamped(sheetWidthInput, 300, 2000, 1100);
    const overlap = readClamped(overlapInput, 0, 300, 80);

    const slopes = type === "gable" ? 2 : 1;
    const angleRad = angle * Math.PI / 180;
    const tan = Math.tan(angleRad);
    const cos = Math.cos(angleRad);

    const run = type === "gable" ? houseWidth / 2 : houseWidth;
    const rafter = run / cos + eaves;
    const ridgeHeight = run * tan;

    const lengthWithOverhangs = houseLength + 2 * gable;
    const slopeArea = rafter * lengthWithOverhangs * slopes;

    // Количество листов по полезной ширине с учётом бокового нахлёста.
    const effectiveWidth = Math.max(0.05, (sheetWidth - overlap) / 1000);
    const columns = safeCeil(lengthWithOverhangs / effectiveWidth);
    const sheetCount = columns * slopes;

    // Гибкая черепица — упаковками по ~3 м².
    const packCount = safeCeil(slopeArea * (1 + RESERVE / 100) / 3);

    // Конёк: длина дома для двускатной, 0 для односкатной.
    const ridgeLength = type === "gable" ? houseLength : 0;

    // Карнизные и ветровые планки: карниз по обеим сторонам скатов + торцы.
    const eavesPlanks = lengthWithOverhangs * slopes;
    const windPlanks = (type === "gable" ? 4 : 2) * rafter;
    const planksLength = eavesPlanks + windPlanks;

    // Гидроизоляционная мембрана с нахлёстом 15 %.
    const membraneArea = slopeArea * 1.15;

    // Контробрешётка (по стропилам) + доска обрешётки (ряды).
    const counterBatten = slopeArea * 1.1;
    const obreshetka = slopeArea * 2.4;
    const battensLength = counterBatten + obreshetka;

    const coverageLabelText = coverage === "flexible" ? "Количество упаковок" : "Количество листов";
    const coverageValue = coverage === "flexible" ? packCount : sheetCount;
    const coverageUnit = coverage === "flexible" ? " уп." : " шт.";

    const rows = [
      {
        name: "Тип крыши",
        note: type === "gable" ? "Двускатная, два ската" : "Односкатная, один скат",
        value: type === "gable" ? "2 ската" : "1 скат"
      },
      {
        name: "Длина стропильной ноги",
        note: "Угол " + intFormat.format(angle) + "°, свес " + intFormat.format(eaves * 100) + " см",
        value: decimalFormat.format(rafter) + " м"
      },
      {
        name: "Высота конька",
        note: "От уровня карниза",
        value: decimalFormat.format(ridgeHeight) + " м"
      },
      {
        name: "Площадь скатов",
        note: "С учётом свесов",
        value: decimalFormat.format(slopeArea) + " м²"
      },
      {
        name: coverageLabelText,
        note: coverage === "flexible"
          ? "Около 3 м² на упаковку, запас 10 %"
          : "Полезная ширина " + intFormat.format(sheetWidth) + " мм, нахлёст " + intFormat.format(overlap) + " мм",
        value: intFormat.format(coverageValue) + coverageUnit
      },
      {
        name: "Конёк",
        note: "Планка конька",
        value: decimalFormat.format(ridgeLength) + " м"
      },
      {
        name: "Карнизные и ветровые планки",
        note: "Карниз + торцы скатов",
        value: decimalFormat.format(planksLength) + " м"
      },
      {
        name: "Гидроизоляционная мембрана",
        note: "С нахлёстом 15 %",
        value: decimalFormat.format(membraneArea) + " м²"
      },
      {
        name: "Контробрешётка и обрешётка",
        note: "По стропилам и рядам обрешётки",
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

    tableTotal.textContent = decimalFormat.format(slopeArea * (1 + RESERVE / 100)) + " м²";

    rafterOutput.textContent = decimalFormat.format(rafter) + " м";
    ridgeHeightOutput.textContent = decimalFormat.format(ridgeHeight) + " м";
    areaOutput.textContent = decimalFormat.format(slopeArea) + " м²";
    coverageLabel.textContent = coverageLabelText;
    coverageCountOutput.textContent = intFormat.format(coverageValue) + coverageUnit;
    ridgeOutput.textContent = decimalFormat.format(ridgeLength) + " м";
    planksOutput.textContent = decimalFormat.format(planksLength) + " м";
    membraneOutput.textContent = decimalFormat.format(membraneArea) + " м²";
    battensOutput.textContent = decimalFormat.format(battensLength) + " м";

    let recommendation = "Угол ската " + intFormat.format(angle) + "°, высота конька " +
      decimalFormat.format(ridgeHeight) + " м. Площадь скатов " + decimalFormat.format(slopeArea) +
      " м², с запасом 10 % — " + decimalFormat.format(slopeArea * 1.1) + " м².";
    if (angle < 15) {
      recommendation += " Для малых углов используйте покрытие с герметичным нахлёстом и усиленную гидроизоляцию.";
    } else if (angle > 45) {
      recommendation += " Крутой скат требует усиленного крепления листов и снегозадержателей.";
    }
    recommendationOutput.textContent = recommendation;

    lastResult = {
      type,
      houseLength,
      houseWidth,
      angle,
      eaves,
      gable,
      coverage,
      sheetWidth,
      overlap,
      slopes,
      rafter,
      ridgeHeight,
      slopeArea,
      coverageLabelText,
      coverageValue,
      coverageUnit,
      ridgeLength,
      planksLength,
      membraneArea,
      battensLength,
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
    lines.push("МастерРасчёт — расчёт кровли");
    lines.push("Тип крыши: " + (result.type === "gable" ? "двускатная" : "односкатная"));
    lines.push("Длина дома: " + decimalFormat.format(result.houseLength) + " м");
    lines.push("Ширина дома: " + decimalFormat.format(result.houseWidth) + " м");
    lines.push("Угол ската: " + intFormat.format(result.angle) + "°");
    lines.push("Покрытие: " + coverageNames[result.coverage]);
    lines.push("");
    lines.push("Длина стропильной ноги: " + decimalFormat.format(result.rafter) + " м");
    lines.push("Высота конька: " + decimalFormat.format(result.ridgeHeight) + " м");
    lines.push("Площадь скатов: " + decimalFormat.format(result.slopeArea) + " м²");
    lines.push(result.coverageLabelText + ": " + intFormat.format(result.coverageValue) + result.coverageUnit);
    lines.push("Конёк: " + decimalFormat.format(result.ridgeLength) + " м");
    lines.push("Карнизные и ветровые планки: " + decimalFormat.format(result.planksLength) + " м");
    lines.push("Гидроизоляционная мембрана: " + decimalFormat.format(result.membraneArea) + " м²");
    lines.push("Контробрешётка и обрешётка: " + decimalFormat.format(result.battensLength) + " м");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Проверьте раскрой по профилю покрытия.");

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
