// Калькулятор водоочистки и умягчения воды.
(function () {
  "use strict";

  const DAILY_NORM_PER_PERSON = 200; // л на человека в сутки.
  const FAUCET_FLOW = 0.25; // м³/ч на один открытый смеситель.

  // Типоразмеры колонн: производительность м³/ч и объём засыпки в литрах.
  const COLUMNS = [
    { size: "1054", flow: 1.0, media: 10 },
    { size: "1252", flow: 1.6, media: 15 },
    { size: "1354", flow: 2.2, media: 25 }
  ];

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const peopleInput = document.getElementById("people-count");
  const faucetsInput = document.getElementById("peak-faucets");
  const hardnessInput = document.getElementById("hardness");
  const ironInput = document.getElementById("iron-content");
  const sourceSelect = document.getElementById("water-source");

  const dailyOutput = document.getElementById("daily-volume");
  const peakOutput = document.getElementById("peak-flow");
  const columnOutput = document.getElementById("column-size");
  const mediaOutput = document.getElementById("media-volume");
  const cycleOutput = document.getElementById("filter-cycle");
  const saltOutput = document.getElementById("salt-per-regen");
  const recommendationOutput = document.getElementById("system-recommendation");

  const tableBody = document.getElementById("system-body");
  const tableTotal = document.getElementById("system-foot-total");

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

  function pickColumn(flow) {
    for (let i = 0; i < COLUMNS.length; i++) {
      if (flow <= COLUMNS[i].flow) {
        return COLUMNS[i];
      }
    }
    // Если расход выше самой большой колонны — берём последнюю с запасом.
    return COLUMNS[COLUMNS.length - 1];
  }

  function calculate() {
    const people = Math.floor(readClamped(peopleInput, 1, 30, 3));
    const faucets = Math.floor(readClamped(faucetsInput, 1, 10, 2));
    const hardness = readClamped(hardnessInput, 0, 30, 8);
    const iron = readClamped(ironInput, 0, 30, 0.5);
    const source = sourceSelect.value;

    const dailyVolume = people * DAILY_NORM_PER_PERSON / 1000;
    const peakFlow = faucets * FAUCET_FLOW;

    // Для скважины и колодца добавляем запас на пиковые заборы и промывки.
    const sourceFactor = source === "central" ? 1 : 1.15;
    const designFlow = peakFlow * sourceFactor;

    const column = pickColumn(designFlow);

    // Объём засыпки из требуемой производительности: ~10 л смолы на 1 м³/ч.
    const mediaVolume = Math.max(column.media, Math.ceil(designFlow * 10));

    // Фильтроцикл: ресурс смолы до регенерации, зависит от жёсткости.
    const hardnessFactor = hardness > 7 ? 1 : 1.25;
    const cycleVolume = mediaVolume * 150 / 1000 * hardnessFactor;

    // Расход таблетированной соли на одну промывку.
    const saltPerRegen = mediaVolume * 0.16;

    const needsIronRemoval = iron > 0.3;
    const needsSoftening = hardness > 4;

    const rows = [
      {
        name: "Суточный расход",
        note: people + " чел. × 200 л/чел.",
        value: decimalFormat.format(dailyVolume) + " м³/сутки"
      },
      {
        name: "Пиковый расход",
        note: faucets + " кранов × 0,25 м³/ч" + (source === "central" ? "" : ", запас ×1,15"),
        value: decimalFormat.format(designFlow) + " м³/ч"
      },
      {
        name: "Типоразмер колонны",
        note: "Производительность до " + decimalFormat.format(column.flow) + " м³/ч",
        value: column.size
      },
      {
        name: "Объём засыпки",
        note: "Из расчётной производительности системы",
        value: intFormat.format(mediaVolume) + " л"
      },
      {
        name: "Фильтроцикл до регенерации",
        note: hardness > 7 ? "Жёсткая вода, ресурс сокращён" : "Средняя жёсткость",
        value: decimalFormat.format(cycleVolume) + " м³"
      },
      {
        name: "Соль на одну промывку",
        note: "Таблетированная соль, 0,16 кг/л засыпки",
        value: decimalFormat.format(saltPerRegen) + " кг"
      },
      {
        name: "Нужно обезжелезивание",
        note: "Порог железа — 0,3 мг/л",
        value: needsIronRemoval ? "Да" : "Нет"
      },
      {
        name: "Нужно умягчение",
        note: "Порог жёсткости — 4 °Ж",
        value: needsSoftening ? "Да" : "Нет"
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = decimalFormat.format(designFlow) + " м³/ч";

    dailyOutput.textContent = decimalFormat.format(dailyVolume) + " м³/сутки";
    peakOutput.textContent = decimalFormat.format(designFlow) + " м³/ч";
    columnOutput.textContent = column.size;
    mediaOutput.textContent = intFormat.format(mediaVolume) + " л";
    cycleOutput.textContent = decimalFormat.format(cycleVolume) + " м³";
    saltOutput.textContent = decimalFormat.format(saltPerRegen) + " кг";

    let system;
    if (needsIronRemoval && needsSoftening) {
      system = "Двухступенчатая система: обезжелезиватель " + column.size +
        " + умягчитель " + column.size + ". Железо убирается первой колонной, " +
        "жёсткость — второй.";
    } else if (needsIronRemoval) {
      system = "Обезжелезиватель " + column.size +
        ". Железо выше 0,3 мг/л, умягчение не требуется — жёсткость в норме.";
    } else if (needsSoftening) {
      system = "Умягчитель " + column.size +
        ". Жёсткость выше 4 °Ж, железо в норме — достаточно ионообменной колонны.";
    } else {
      system = "Механическая фильтрация достаточна: жёсткость и железо в норме. " +
        "Колонна " + column.size + " не требуется, поставьте картриджный фильтр.";
    }
    recommendationOutput.textContent = system;

    lastResult = {
      people,
      faucets,
      hardness,
      iron,
      source,
      dailyVolume,
      designFlow,
      column,
      mediaVolume,
      cycleVolume,
      saltPerRegen,
      needsIronRemoval,
      needsSoftening,
      system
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
    const sourceNames = {
      well: "скважина",
      borehole: "колодец",
      central: "централизованный водопровод"
    };

    const lines = [];
    lines.push("МастерРасчёт — расчёт водоочистки и умягчения");
    lines.push("Проживающих: " + result.people + " чел.");
    lines.push("Пиковый расход: " + result.faucets + " открытых кранов");
    lines.push("Жёсткость: " + decimalFormat.format(result.hardness) + " °Ж");
    lines.push("Железо: " + decimalFormat.format(result.iron) + " мг/л");
    lines.push("Источник: " + sourceNames[result.source]);
    lines.push("");
    lines.push("Суточный расход: " + decimalFormat.format(result.dailyVolume) + " м³/сутки");
    lines.push("Расчётная производительность: " + decimalFormat.format(result.designFlow) + " м³/ч");
    lines.push("Типоразмер колонны: " + result.column.size);
    lines.push("Объём засыпки: " + intFormat.format(result.mediaVolume) + " л");
    lines.push("Фильтроцикл до регенерации: " + decimalFormat.format(result.cycleVolume) + " м³");
    lines.push("Соль на одну промывку: " + decimalFormat.format(result.saltPerRegen) + " кг");
    lines.push("Нужно обезжелезивание: " + (result.needsIronRemoval ? "да" : "нет"));
    lines.push("Нужно умягчение: " + (result.needsSoftening ? "да" : "нет"));
    lines.push("");
    lines.push(result.system);
    lines.push("Расчёт справочный. Точный подбор делает поставщик по анализу воды.");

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
