// Калькулятор водяного тёплого пола.
(function () {
  "use strict";

  const MAX_LOOP_LENGTH = {
    16: 90,
    20: 120
  };

  const INNER_DIAMETER = {
    16: 12,
    20: 16
  };

  const PATTERN_FACTOR = {
    spiral: 1.05,
    serpentine: 1.1
  };

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
  const volumeFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const areaInput = document.getElementById("floor-area");
  const stepSelect = document.getElementById("pipe-step");
  const diameterSelect = document.getElementById("pipe-diameter");
  const patternSelect = document.getElementById("laying-pattern");
  const supplyInput = document.getElementById("supply-length");
  const screedInput = document.getElementById("screed-thickness");

  const pipeOutput = document.getElementById("pipe-total");
  const loopsOutput = document.getElementById("loops-total");
  const loopLengthOutput = document.getElementById("loop-length");
  const coolantOutput = document.getElementById("coolant-volume");
  const insulationOutput = document.getElementById("insulation-area");
  const concreteOutput = document.getElementById("concrete-volume");
  const recommendationOutput = document.getElementById("loops-recommendation");

  const tableBody = document.getElementById("loops-body");
  const tableTotal = document.getElementById("loops-foot-total");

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

  // Объём теплоносителя в 1 метре трубы, л: π/4 × d² (внутренний диаметр в мм).
  function coolantPerMeter(diameterMm) {
    const inner = INNER_DIAMETER[diameterMm] || 12;
    return Math.PI / 4 * inner * inner / 1000;
  }

  function calculate() {
    const area = readClamped(areaInput, 1, 500, 20);
    const step = parseInt(stepSelect.value, 10);
    const diameter = parseInt(diameterSelect.value, 10);
    const pattern = patternSelect.value;
    const supplyLength = readClamped(supplyInput, 0, 200, 4);
    const screedThickness = readClamped(screedInput, 20, 120, 35);

    const patternFactor = PATTERN_FACTOR[pattern] || 1.05;
    const zoneLength = area / (step / 1000) * patternFactor;
    const totalLength = zoneLength + supplyLength;

    const maxLoop = MAX_LOOP_LENGTH[diameter] || 90;
    const loops = Math.max(1, safeCeil(zoneLength / maxLoop));
    const loopLength = totalLength / loops;

    const coolantVolume = totalLength * coolantPerMeter(diameter);

    // Периметр комнаты оценивается как сторона квадрата с той же площадью.
    const perimeter = 4 * Math.sqrt(area);

    const screedTotalThickness = screedThickness + diameter;
    const concreteVolume = area * screedTotalThickness / 1000;

    const rows = [
      {
        name: "Длина трубы в зоне укладки",
        note: step + " мм шаг, коэффициент укладки " + decimalFormat.format(patternFactor),
        value: decimalFormat.format(zoneLength) + " м"
      },
      {
        name: "Подводящие магистрали",
        note: "От коллектора до начала петель",
        value: decimalFormat.format(supplyLength) + " м"
      },
      {
        name: "Максимальная длина контура",
        note: "Ограничение для трубы " + diameter + " мм",
        value: intFormat.format(maxLoop) + " м"
      },
      {
        name: "Количество контуров",
        note: "Деление по допустимой длине петли",
        value: intFormat.format(loops) + " шт."
      },
      {
        name: "Длина одного контура",
        note: "Средняя длина петли с магистралями",
        value: decimalFormat.format(loopLength) + " м"
      },
      {
        name: "Демпферная лента",
        note: "Периметр по контуру укладки",
        value: decimalFormat.format(perimeter) + " м"
      },
      {
        name: "Толщина стяжки",
        note: screedThickness + " мм над трубой + диаметр " + diameter + " мм",
        value: intFormat.format(screedTotalThickness) + " мм"
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = decimalFormat.format(totalLength) + " м";

    pipeOutput.textContent = decimalFormat.format(totalLength) + " м";
    loopsOutput.textContent = intFormat.format(loops) + " контуров";
    loopLengthOutput.textContent = decimalFormat.format(loopLength) + " м";
    coolantOutput.textContent = volumeFormat.format(coolantVolume) + " л";
    insulationOutput.textContent = decimalFormat.format(area) + " м²";
    concreteOutput.textContent = volumeFormat.format(concreteVolume) + " м³";

    const collector = loops + 1;
    let recommendation = "Контуров: " + loops + " по " + decimalFormat.format(loopLength) +
      " м (максимум для трубы " + diameter + " мм — " + maxLoop +
      " м). Коллектор на " + collector + " выходов, один выход запасной.";

    if (loopLength > maxLoop) {
      recommendation += " Длина петли превышает норму — увеличьте число контуров, иначе появится «зебра» и перепад давления.";
    }

    recommendationOutput.textContent = recommendation;

    lastResult = {
      area,
      step,
      diameter,
      pattern,
      supplyLength,
      screedThickness,
      patternFactor,
      zoneLength,
      totalLength,
      maxLoop,
      loops,
      loopLength,
      coolantVolume,
      perimeter,
      screedTotalThickness,
      concreteVolume,
      collector,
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
    const patternNames = {
      spiral: "улитка",
      serpentine: "змейка"
    };

    const lines = [];
    lines.push("МастерРасчёт — расчёт водяного тёплого пола");
    lines.push("Площадь укладки: " + decimalFormat.format(result.area) + " м²");
    lines.push("Шаг трубы: " + result.step + " мм");
    lines.push("Труба: " + result.diameter + " мм, укладка — " + patternNames[result.pattern]);
    lines.push("Подводящие магистрали: " + decimalFormat.format(result.supplyLength) + " м");
    lines.push("Толщина стяжки над трубой: " + intFormat.format(result.screedThickness) + " мм");
    lines.push("");
    lines.push("Длина трубы в зоне укладки: " + decimalFormat.format(result.zoneLength) + " м");
    lines.push("Общая длина трубы: " + decimalFormat.format(result.totalLength) + " м");
    lines.push("Количество контуров: " + result.loops);
    lines.push("Длина одного контура: " + decimalFormat.format(result.loopLength) +
      " м (максимум " + result.maxLoop + " м)");
    lines.push("Объём теплоносителя: " + volumeFormat.format(result.coolantVolume) + " л");
    lines.push("Демпферная лента: " + decimalFormat.format(result.perimeter) + " м");
    lines.push("Площадь матов: " + decimalFormat.format(result.area) + " м²");
    lines.push("Толщина стяжки: " + intFormat.format(result.screedTotalThickness) + " мм");
    lines.push("Бетон на стяжку: " + volumeFormat.format(result.concreteVolume) + " м³");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Проверьте схему укладки и паспорт коллектора.");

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
