// Калькулятор уклона и труб внутренней / наружной канализации.
(function () {
  "use strict";

  // Нормативный уклон по СП, мм на 1 погонный метр, для разных диаметров.
  const SLOPE_BY_DIAMETER = {
    40: 30,
    50: 30,
    110: 20,
    160: 8
  };

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });

  const diameterSelect = document.getElementById("pipe-diameter");
  const lengthInput = document.getElementById("route-length");
  const depthInput = document.getElementById("start-depth");
  const bends45Input = document.getElementById("bends-45");
  const bends90Input = document.getElementById("bends-90");

  const slopeOutput = document.getElementById("slope-norm");
  const dropOutput = document.getElementById("total-drop");
  const endOutput = document.getElementById("end-depth");
  const bendsOutput = document.getElementById("bends-replace");
  const recommendationOutput = document.getElementById("slope-recommendation");

  const tableBody = document.getElementById("route-body");
  const tableTotal = document.getElementById("route-foot-total");

  const copyButton = document.getElementById("copy-estimate");
  const toast = document.getElementById("toast");

  let toastTimer = null;
  let lastResult = null;

  function toNumber(value, fallback) {
    const cleaned = String(value).replace(/\s/g, "").replace(",", ".");
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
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
    const diameter = parseInt(diameterSelect.value, 10);
    const length = readClamped(lengthInput, 1, 200, 12);
    const startDepth = readClamped(depthInput, 0, 500, 70);
    const bends45 = Math.floor(readClamped(bends45Input, 0, 20, 2));
    const bends90 = Math.floor(readClamped(bends90Input, 0, 20, 1));

    const slopeNorm = SLOPE_BY_DIAMETER[diameter] || 20;

    // Общий перепад высот: уклон × длина, в мм переводим в см.
    const totalDropMm = slopeNorm * length;
    const totalDropCm = totalDropMm / 10;

    const endDepthCm = startDepth + totalDropCm;

    // Каждый угол 90° заменяется на два отвода 45°.
    const replacementBends = bends90 * 2;
    const totalBends = bends45 + replacementBends;

    const rows = [
      {
        name: "Диаметр трубы",
        note: "Внутренняя или наружная канализация",
        value: "Ø" + diameter + " мм"
      },
      {
        name: "Нормативный уклон",
        note: "По СП для самотёчной канализации",
        value: intFormat.format(slopeNorm) + " мм/м"
      },
      {
        name: "Длина трассы",
        note: "От выпуска до стояка или септика",
        value: decimalFormat.format(length) + " м"
      },
      {
        name: "Общий перепад высот",
        note: "Уклон × длина трассы",
        value: decimalFormat.format(totalDropCm) + " см"
      },
      {
        name: "Начальная глубина",
        note: "Верхняя точка трассы",
        value: decimalFormat.format(startDepth) + " см"
      },
      {
        name: "Конечная отметка входа",
        note: "Глубина в стояке или септике",
        value: decimalFormat.format(endDepthCm) + " см"
      },
      {
        name: "Углы 45°",
        note: "Плавные отводы на трассе",
        value: bends45 + " шт."
      },
      {
        name: "Замена углов 90°",
        note: bends90 + " × 2 отвода 45° вместо круглых",
        value: replacementBends + " отводов 45°"
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = decimalFormat.format(endDepthCm) + " см";

    slopeOutput.textContent = intFormat.format(slopeNorm) + " мм/м";
    dropOutput.textContent = decimalFormat.format(totalDropCm) + " см";
    endOutput.textContent = decimalFormat.format(endDepthCm) + " см";
    bendsOutput.textContent = replacementBends + " отводов 45°";

    let recommendation;
    if (bends90 > 0) {
      recommendation = "На трассе " + bends90 + " круглых отводов 90°. Замените их на " +
        replacementBends + " отводов 45°: так меньше гидравлическое сопротивление и ниже риск засора.";
    } else if (bends45 > 0) {
      recommendation = "Повороты только под 45° — оптимально для самотёчной канализации. " +
        "Всего отводов: " + totalBends + ". Соблюдайте уклон " + intFormat.format(slopeNorm) +
        " мм/м на всём протяжении.";
    } else {
      recommendation = "Прямая трасса без отводов. Соблюдайте уклон " +
        intFormat.format(slopeNorm) + " мм/м и глубину входа " +
        decimalFormat.format(endDepthCm) + " см.";
    }
    recommendationOutput.textContent = recommendation;

    lastResult = {
      diameter,
      length,
      startDepth,
      bends45,
      bends90,
      slopeNorm,
      totalDropCm,
      endDepthCm,
      replacementBends,
      totalBends,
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
    lines.push("МастерРасчёт — расчёт уклона и канализации");
    lines.push("Диаметр трубы: Ø" + result.diameter + " мм");
    lines.push("Длина трассы: " + decimalFormat.format(result.length) + " м");
    lines.push("Начальная глубина: " + decimalFormat.format(result.startDepth) + " см");
    lines.push("Углы 45°: " + result.bends45 + " шт., углы 90°: " + result.bends90 + " шт.");
    lines.push("");
    lines.push("Нормативный уклон: " + intFormat.format(result.slopeNorm) + " мм/м");
    lines.push("Общий перепад высот: " + decimalFormat.format(result.totalDropCm) + " см");
    lines.push("Конечная отметка входа: " + decimalFormat.format(result.endDepthCm) + " см");
    lines.push("Замена углов 90°: " + result.replacementBends + " отводов 45°");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Точные уклоны берите из проекта канализации.");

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
