// Калькулятор сайдинга и фасадных панелей.
(function () {
  "use strict";

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const perimeterInput = document.getElementById("wall-perimeter");
  const heightInput = document.getElementById("wall-height");
  const gableInput = document.getElementById("gable-area");
  const openingsInput = document.getElementById("openings-area");
  const materialSelect = document.getElementById("material-type");
  const panelAreaInput = document.getElementById("panel-area");
  const reserveInput = document.getElementById("reserve-percent");

  const wallAreaOutput = document.getElementById("wall-area");
  const netAreaOutput = document.getElementById("net-area");
  const panelsOutput = document.getElementById("panels-count");
  const startOutput = document.getElementById("start-profile");
  const finishOutput = document.getElementById("finish-profile");
  const jOutput = document.getElementById("j-profile");
  const cornersOutput = document.getElementById("corners-count");
  const recommendationOutput = document.getElementById("facade-recommendation");

  const tableBody = document.getElementById("facade-body");
  const tableTotal = document.getElementById("facade-foot-total");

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
    const perimeter = readClamped(perimeterInput, 4, 500, 36);
    const height = readClamped(heightInput, 1, 20, 3);
    const gable = readClamped(gableInput, 0, 500, 0);
    const openings = readClamped(openingsInput, 0, 500, 12);
    const material = materialSelect.value;
    const panelArea = readClamped(panelAreaInput, 0.1, 10, 0.85);
    const reserve = readClamped(reserveInput, 0, 30, 12);

    const wallArea = perimeter * height;
    const netArea = Math.max(0, wallArea + gable - openings);

    const panels = safeCeil(netArea * (1 + reserve / 100) / panelArea);

    const startProfile = perimeter;
    const finishProfile = perimeter;

    // J-профиль: откосы проёмов + подшивка свесов по периметру.
    const openingsPerimeter = openings > 0 ? 4 * Math.sqrt(openings) : 0;
    const jProfile = perimeter + 2 * openingsPerimeter;

    // Типовой прямоугольный дом: 4 наружных угла, 0 внутренних.
    const outerCorners = 4;
    const innerCorners = 0;

    const rows = [
      {
        name: "Площадь стен",
        note: "Периметр " + decimalFormat.format(perimeter) + " м × высота " + decimalFormat.format(height) + " м",
        value: decimalFormat.format(wallArea) + " м²"
      },
      {
        name: "Фронтоны",
        note: "Дополнительная площадь",
        value: decimalFormat.format(gable) + " м²"
      },
      {
        name: "Проёмы",
        note: "Окна и двери, вычитаются",
        value: decimalFormat.format(openings) + " м²"
      },
      {
        name: "Чистая площадь фасада",
        note: "Стены + фронтоны − проёмы",
        value: decimalFormat.format(netArea) + " м²"
      },
      {
        name: "Панели с запасом",
        note: "Полезная площадь " + decimalFormat.format(panelArea) + " м², запас " + intFormat.format(reserve) + " %",
        value: intFormat.format(panels) + " шт."
      },
      {
        name: "Стартовый профиль",
        note: "По периметру стен",
        value: decimalFormat.format(startProfile) + " м"
      },
      {
        name: "Финишный профиль",
        note: "По периметру стен",
        value: decimalFormat.format(finishProfile) + " м"
      },
      {
        name: "J-профиль",
        note: "Откосы проёмов и подшивка свесов",
        value: decimalFormat.format(jProfile) + " м"
      },
      {
        name: "Наружные углы",
        note: "Типовой прямоугольный дом",
        value: intFormat.format(outerCorners) + " шт."
      },
      {
        name: "Внутренние углы",
        note: "Типовой прямоугольный дом",
        value: intFormat.format(innerCorners) + " шт."
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = decimalFormat.format(netArea * (1 + reserve / 100)) + " м²";

    wallAreaOutput.textContent = decimalFormat.format(wallArea) + " м²";
    netAreaOutput.textContent = decimalFormat.format(netArea) + " м²";
    panelsOutput.textContent = intFormat.format(panels) + " шт.";
    startOutput.textContent = decimalFormat.format(startProfile) + " м";
    finishOutput.textContent = decimalFormat.format(finishProfile) + " м";
    jOutput.textContent = decimalFormat.format(jProfile) + " м";
    cornersOutput.textContent = outerCorners + " / " + innerCorners + " шт.";

    const materialNames = {
      vinyl: "виниловый сайдинг",
      metal: "металлосайдинг",
      panel: "фасадные панели"
    };
    const recommendation = "Материал: " + materialNames[material] + ". Чистая площадь фасада " +
      decimalFormat.format(netArea) + " м², с запасом " + intFormat.format(reserve) + " % — " +
      decimalFormat.format(netArea * (1 + reserve / 100)) + " м². Нужно " +
      intFormat.format(panels) + " панелей. Для сложной формы здания уточните число углов по фасаду.";
    recommendationOutput.textContent = recommendation;

    lastResult = {
      perimeter,
      height,
      gable,
      openings,
      material,
      panelArea,
      reserve,
      wallArea,
      netArea,
      panels,
      startProfile,
      finishProfile,
      jProfile,
      outerCorners,
      innerCorners,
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
    const materialNames = {
      vinyl: "виниловый сайдинг",
      metal: "металлосайдинг",
      panel: "фасадные панели"
    };

    const lines = [];
    lines.push("МастерРасчёт — расчёт сайдинга и фасада");
    lines.push("Периметр стен: " + decimalFormat.format(result.perimeter) + " м");
    lines.push("Высота стен: " + decimalFormat.format(result.height) + " м");
    lines.push("Площадь фронтонов: " + decimalFormat.format(result.gable) + " м²");
    lines.push("Площадь проёмов: " + decimalFormat.format(result.openings) + " м²");
    lines.push("Материал: " + materialNames[result.material]);
    lines.push("Полезная площадь панели: " + decimalFormat.format(result.panelArea) + " м²");
    lines.push("Запас: " + intFormat.format(result.reserve) + " %");
    lines.push("");
    lines.push("Площадь стен: " + decimalFormat.format(result.wallArea) + " м²");
    lines.push("Чистая площадь фасада: " + decimalFormat.format(result.netArea) + " м²");
    lines.push("Количество панелей с запасом: " + result.panels + " шт.");
    lines.push("Стартовый профиль: " + decimalFormat.format(result.startProfile) + " м");
    lines.push("Финишный профиль: " + decimalFormat.format(result.finishProfile) + " м");
    lines.push("J-профиль: " + decimalFormat.format(result.jProfile) + " м");
    lines.push("Наружные углы: " + result.outerCorners + " шт.");
    lines.push("Внутренние углы: " + result.innerCorners + " шт.");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Полезную площадь панели берите из упаковки.");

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
