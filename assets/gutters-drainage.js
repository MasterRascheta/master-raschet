// Калькулятор водосточной системы.
(function () {
  "use strict";

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const eavesInput = document.getElementById("eaves-length");
  const wallInput = document.getElementById("wall-height");
  const slopesInput = document.getElementById("slopes-count");
  const diameterSelect = document.getElementById("diameter-set");
  const outerCornersInput = document.getElementById("outer-corners");
  const innerCornersInput = document.getElementById("inner-corners");

  const guttersOutput = document.getElementById("gutters-count");
  const pipesOutput = document.getElementById("pipes-count");
  const funnelsOutput = document.getElementById("funnels-count");
  const bracketsOutput = document.getElementById("brackets-count");
  const clampsOutput = document.getElementById("clamps-count");
  const connectorsOutput = document.getElementById("connectors-count");
  const capsOutput = document.getElementById("caps-count");
  const elbowsOutput = document.getElementById("elbows-count");
  const recommendationOutput = document.getElementById("gutters-recommendation");

  const tableBody = document.getElementById("gutters-body");
  const tableTotal = document.getElementById("gutters-foot-total");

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
    const eavesLength = readClamped(eavesInput, 1, 300, 20);
    const wallHeight = readClamped(wallInput, 1, 20, 4);
    const slopes = Math.floor(readClamped(slopesInput, 1, 10, 2));
    const diameter = diameterSelect.value;
    const outerCorners = Math.floor(readClamped(outerCornersInput, 0, 20, 2));
    const innerCorners = Math.floor(readClamped(innerCornersInput, 0, 20, 0));

    // Желоба по 3 м.
    const gutters = safeCeil(eavesLength / 3);

    // Воронки: минимум по одной на скат, плюс одна на каждые 12 м карниза.
    const funnels = Math.max(slopes, safeCeil(eavesLength / 12));

    // Трубы по 3 м: на каждую воронку по высоте стены.
    const pipeSegmentsPerFunnel = safeCeil(wallHeight / 3);
    const pipes = funnels * pipeSegmentsPerFunnel;

    // Кронштейны желоба с шагом 600 мм.
    const brackets = safeCeil(eavesLength / 0.6) + 1;

    // Хомуты трубы с шагом 2 м.
    const clampsPerFunnel = safeCeil(wallHeight / 2) + 1;
    const clamps = funnels * clampsPerFunnel;

    // Соединители желобов между отрезками по 3 м.
    const connectors = Math.max(0, gutters - slopes);

    // Заглушки: по две на каждый скат (торцы желоба).
    const caps = slopes * 2;

    // Колена: по два на каждый стояк.
    const elbows = funnels * 2;

    const corners = outerCorners + innerCorners;
    const totalItems =
      gutters + pipes + funnels + brackets + clamps + connectors + caps + elbows + corners;

    const rows = [
      {
        name: "Желоба по 3 м",
        note: "Длина карнизов " + intFormat.format(eavesLength) + " м",
        value: intFormat.format(gutters) + " шт."
      },
      {
        name: "Водосточные трубы по 3 м",
        note: funnels + " стояков × " + pipeSegmentsPerFunnel + " отрезка",
        value: intFormat.format(pipes) + " шт."
      },
      {
        name: "Воронки",
        note: "1 на 10–12 м карниза, минимум по одной на скат",
        value: intFormat.format(funnels) + " шт."
      },
      {
        name: "Кронштейны желоба",
        note: "Шаг 600 мм",
        value: intFormat.format(brackets) + " шт."
      },
      {
        name: "Хомуты трубы",
        note: "Шаг 2 м",
        value: intFormat.format(clamps) + " шт."
      },
      {
        name: "Соединители желобов",
        note: "Между отрезками по 3 м",
        value: intFormat.format(connectors) + " шт."
      },
      {
        name: "Заглушки",
        note: "Торцы желобов по скатам",
        value: intFormat.format(caps) + " шт."
      },
      {
        name: "Колена",
        note: "По два на каждый стояк",
        value: intFormat.format(elbows) + " шт."
      },
      {
        name: "Углы желоба",
        note: "Внешние " + outerCorners + ", внутренние " + innerCorners,
        value: intFormat.format(corners) + " шт."
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + row.value + "</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = intFormat.format(totalItems) + " шт.";

    guttersOutput.textContent = intFormat.format(gutters) + " шт.";
    pipesOutput.textContent = intFormat.format(pipes) + " шт.";
    funnelsOutput.textContent = intFormat.format(funnels) + " шт.";
    bracketsOutput.textContent = intFormat.format(brackets) + " шт.";
    clampsOutput.textContent = intFormat.format(clamps) + " шт.";
    connectorsOutput.textContent = intFormat.format(connectors) + " шт.";
    capsOutput.textContent = intFormat.format(caps) + " шт.";
    elbowsOutput.textContent = intFormat.format(elbows) + " шт.";

    const recommendation = "Диаметр " + diameter + " мм. Стояков: " + funnels +
      ", труб по 3 м — " + pipes + " шт. Воронок — " + funnels +
      " (одна на 10–12 м карниза). Кронштейны с шагом 600 мм, хомуты — через 2 м. " +
      "Проверьте число стояков по фасаду и уклоны желобов к воронкам.";
    recommendationOutput.textContent = recommendation;

    lastResult = {
      eavesLength,
      wallHeight,
      slopes,
      diameter,
      outerCorners,
      innerCorners,
      gutters,
      pipes,
      funnels,
      brackets,
      clamps,
      connectors,
      caps,
      elbows,
      corners,
      totalItems,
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
    lines.push("МастерРасчёт — расчёт водосточной системы");
    lines.push("Длина карнизов: " + intFormat.format(result.eavesLength) + " м");
    lines.push("Высота стен: " + intFormat.format(result.wallHeight) + " м");
    lines.push("Скатов: " + result.slopes + ", диаметр " + result.diameter + " мм");
    lines.push("Внешних углов: " + result.outerCorners + ", внутренних: " + result.innerCorners);
    lines.push("");
    lines.push("Желоба по 3 м: " + result.gutters + " шт.");
    lines.push("Трубы по 3 м: " + result.pipes + " шт.");
    lines.push("Воронки: " + result.funnels + " шт.");
    lines.push("Кронштейны желоба: " + result.brackets + " шт.");
    lines.push("Хомуты трубы: " + result.clamps + " шт.");
    lines.push("Соединители желобов: " + result.connectors + " шт.");
    lines.push("Заглушки: " + result.caps + " шт.");
    lines.push("Колена: " + result.elbows + " шт.");
    lines.push("Углы желоба: " + result.corners + " шт.");
    lines.push("Всего элементов: " + result.totalItems + " шт.");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Схему стояков уточняйте по фасаду.");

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
