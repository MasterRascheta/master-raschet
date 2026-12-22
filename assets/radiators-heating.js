// Калькулятор секций радиаторов и мощности отопления.
(function () {
  "use strict";

  const BASE_POWER_PER_SQM = 100; // Вт/м² при потолке 2,7 м и одном окне.

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const areaInput = document.getElementById("room-area");
  const heightInput = document.getElementById("ceiling-height");
  const windowsInput = document.getElementById("windows-count");
  const wallsInput = document.getElementById("outer-walls");
  const glazingSelect = document.getElementById("glazing-type");
  const insulationSelect = document.getElementById("insulation-type");
  const sectionPowerInput = document.getElementById("section-power");

  const wattsOutput = document.getElementById("power-watts");
  const kilowattsOutput = document.getElementById("power-kilowatts");
  const sectionsOutput = document.getElementById("sections-total");
  const radiatorsOutput = document.getElementById("radiators-total");
  const layoutText = document.getElementById("layout-text");

  const coefficientsBody = document.getElementById("coefficients-body");
  const coefficientsTotal = document.getElementById("coefficients-total");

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

  function glazingCoefficient(type) {
    return type === "energy" ? 0.85 : 1;
  }

  function insulationCoefficient(type) {
    if (type === "weak") {
      return 1.15;
    }
    return type === "good" ? 0.9 : 1;
  }

  function calculate() {
    const area = readClamped(areaInput, 1, 200, 18);
    const height = readClamped(heightInput, 2, 6, 2.7);
    const windows = Math.floor(readClamped(windowsInput, 0, 10, 1));
    const walls = Math.floor(readClamped(wallsInput, 1, 4, 1));
    const glazing = glazingSelect.value;
    const insulation = insulationSelect.value;
    const sectionPower = readClamped(sectionPowerInput, 50, 500, 170);

    // Высота потолков пересчитывает норму пропорционально объёму.
    const heightFactor = height / 2.7;

    // Каждое окно сверх первого добавляет 10 % теплопотерь.
    const windowsFactor = windows > 0 ? 1 + 0.1 * (windows - 1) : 0.9;

    // Каждая наружная стена сверх первой добавляет 5 %.
    const wallsFactor = 1 + 0.05 * (walls - 1);

    const glazingFactor = glazingCoefficient(glazing);
    const insulationFactor = insulationCoefficient(insulation);

    const basePower = BASE_POWER_PER_SQM * area;
    const totalFactor = heightFactor * windowsFactor * wallsFactor * glazingFactor * insulationFactor;
    const powerWatts = basePower * totalFactor;
    const sections = Math.max(1, safeCeil(powerWatts / sectionPower));

    const rows = [
      {
        name: "Базовая мощность",
        note: "100 Вт/м² × " + decimalFormat.format(area) + " м²",
        value: intFormat.format(Math.round(basePower)) + " Вт",
        factor: 1
      },
      {
        name: "Высота потолков",
        note: decimalFormat.format(height) + " м вместо 2,7 м",
        value: "× " + decimalFormat.format(heightFactor),
        factor: heightFactor
      },
      {
        name: "Окна",
        note: windows > 0 ? windows + " шт. (+10 % на каждое сверх первого)" : "Без окон",
        value: "× " + decimalFormat.format(windowsFactor),
        factor: windowsFactor
      },
      {
        name: "Наружные стены",
        note: walls + " шт. (+5 % на каждую сверх первой)",
        value: "× " + decimalFormat.format(wallsFactor),
        factor: wallsFactor
      },
      {
        name: "Остекление",
        note: glazing === "energy" ? "Энергосберегающий стеклопакет" : "Обычный стеклопакет",
        value: "× " + decimalFormat.format(glazingFactor),
        factor: glazingFactor
      },
      {
        name: "Утепление стен",
        note: insulation === "weak" ? "Слабое" : insulation === "good" ? "Хорошее" : "Среднее",
        value: "× " + decimalFormat.format(insulationFactor),
        factor: insulationFactor
      }
    ];

    coefficientsBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    coefficientsTotal.textContent = "× " + decimalFormat.format(totalFactor);

    wattsOutput.textContent = intFormat.format(Math.round(powerWatts)) + " Вт";
    kilowattsOutput.textContent = decimalFormat.format(powerWatts / 1000) + " кВт";
    sectionsOutput.textContent = intFormat.format(sections) + " секций";

    // Под каждое окно — свой радиатор, если окон два и больше.
    const radiators = windows >= 2 ? Math.min(windows, 2) : 1;
    const perRadiator = Math.ceil(sections / radiators);

    let layout;
    if (radiators === 2) {
      layout = "2 радиатора × " + intFormat.format(perRadiator) + " секций";
      layoutText.textContent = "Поставьте два радиатора под окна по " +
        intFormat.format(perRadiator) + " секций: так тепловая потока не будет «резаться» окном, " +
        "а суммарная мощность закроет потребность комнаты с запасом.";
    } else {
      layout = "1 радиатор × " + intFormat.format(sections) + " секций";
      layoutText.textContent = windows === 0
        ? "Окон нет, радиатор размещайте на наружной стене у двери — один радиатор на " +
          intFormat.format(sections) + " секций."
        : "Одно окно: достаточно одного радиатора на " + intFormat.format(sections) +
          " секций. Ставьте его под окном, оставляя 8–10 см до подоконника.";
    }
    radiatorsOutput.textContent = intFormat.format(radiators) + " шт.";
    lastResult = {
      area,
      height,
      windows,
      walls,
      glazing,
      insulation,
      sectionPower,
      basePower,
      heightFactor,
      windowsFactor,
      wallsFactor,
      glazingFactor,
      insulationFactor,
      totalFactor,
      powerWatts,
      sections,
      radiators,
      perRadiator,
      layout,
      layoutText: layoutText.textContent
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
    const glazingNames = {
      standard: "обычный стеклопакет",
      energy: "энергосберегающий стеклопакет"
    };
    const insulationNames = {
      weak: "слабое",
      medium: "среднее",
      good: "хорошее"
    };

    const lines = [];
    lines.push("МастерРасчёт — расчёт отопления и секций радиаторов");
    lines.push("Площадь комнаты: " + decimalFormat.format(result.area) + " м²");
    lines.push("Высота потолков: " + decimalFormat.format(result.height) + " м");
    lines.push("Окон: " + result.windows + " шт., наружных стен: " + result.walls);
    lines.push("Остекление: " + glazingNames[result.glazing]);
    lines.push("Утепление стен: " + insulationNames[result.insulation]);
    lines.push("Теплоотдача 1 секции: " + intFormat.format(result.sectionPower) + " Вт");
    lines.push("");
    lines.push("Базовая мощность: " + intFormat.format(Math.round(result.basePower)) + " Вт");
    lines.push("Итоговый коэффициент: × " + decimalFormat.format(result.totalFactor));
    lines.push("Требуемая мощность: " + intFormat.format(Math.round(result.powerWatts)) +
      " Вт (" + decimalFormat.format(result.powerWatts / 1000) + " кВт)");
    lines.push("Расчётное количество секций: " + result.sections);
    lines.push(result.layout);
    lines.push("");
    lines.push(result.layoutText);
    lines.push("Расчёт справочный. Для точного подбора нужен теплобаланс помещения.");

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
    if (!coefficientsBody) {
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
