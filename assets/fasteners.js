// Калькулятор мебельного крепежа и метизов.
(function () {
  "use strict";

  const RESERVE = 10;

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modulesInput = document.getElementById("modules-count");
  const depthInput = document.getElementById("body-depth");
  const fixedShelvesInput = document.getElementById("fixed-shelves");
  const removableShelvesInput = document.getElementById("removable-shelves");
  const connectionSelect = document.getElementById("connection-type");
  const backAreaInput = document.getElementById("back-area");
  const facadesInput = document.getElementById("facade-count");
  const legsInput = document.getElementById("legs-count");
  const facadeTypeSelect = document.getElementById("facade-type");
  const drawersInput = document.getElementById("drawers-count");

  const assemblyGuide = document.getElementById("assembly-guide");

  const modulesOutput = document.getElementById("modules-total");
  const tiesOutput = document.getElementById("ties-total");
  const supportsOutput = document.getElementById("supports-total");
  const screwsOutput = document.getElementById("screws-total");
  const fastenersOutput = document.getElementById("fasteners-total");

  const tableBody = document.getElementById("fasteners-body");
  const tableBaseTotal = document.getElementById("base-total");
  const tablePurchaseTotal = document.getElementById("purchase-total");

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

  function withReserve(value) {
    return value > 0 ? safeCeil(value * (1 + RESERVE / 100)) : 0;
  }

  // Чек-лист «Пошаговая инструкция по сборке изделия» по параметрам заказа.
  const GUIDE_TIE_BY_CONNECTION = {
    confirmat: "confirmat-only",
    minifix: "minifix-dowel",
    mixed: "confirmat-dowel"
  };

  function renderAssemblyGuide(result) {
    if (!assemblyGuide || !window.AssemblyGuide) {
      return;
    }

    window.AssemblyGuide.render(assemblyGuide, {
      modules: result.modules,
      thickness: 16,
      tie: GUIDE_TIE_BY_CONNECTION[result.type] || "confirmat-only",
      shelves: result.fixedShelves,
      removableShelves: result.removableShelves,
      drawers: Math.floor(readClamped(drawersInput, 0, 100, 0)),
      facades: result.facades,
      facadeType: facadeTypeSelect ? facadeTypeSelect.value : "swing",
      back: "screws"
    });
  }

  function calculate() {
    const modules = Math.floor(readClamped(modulesInput, 1, 200, 1));
    const depth = readClamped(depthInput, 200, 1200, 600);
    const fixedShelves = Math.floor(readClamped(fixedShelvesInput, 0, 50, 0));
    const removableShelves = Math.floor(readClamped(removableShelvesInput, 0, 50, 0));
    const type = connectionSelect.value;
    const backArea = readClamped(backAreaInput, 0, 1000, 0);
    const facades = Math.floor(readClamped(facadesInput, 0, 200, 0));
    const legs = Math.floor(readClamped(legsInput, 0, 200, 0));

    const deep = depth > 600;

    let confirmats = 0;
    let minifixes = 0;
    let dowels = 0;

    if (type === "minifix") {
      minifixes += 8 * modules;
      minifixes += fixedShelves * (deep ? 6 : 4);
    } else if (type === "mixed") {
      confirmats += 4 * modules;
      dowels += 8 * modules;
      confirmats += fixedShelves * (deep ? 3 : 2);
      dowels += fixedShelves * (deep ? 6 : 4);
    } else {
      confirmats += 8 * modules;
      confirmats += fixedShelves * (deep ? 6 : 4);
    }

    const plugs = confirmats;
    const supports = removableShelves * 4;
    const screws4 = facades * 4 + legs * 4;

    // Периметр задних стенок оценивается как 4·√(S·n), шаг крепления 150 мм.
    const backPerimeter = backArea > 0 ? 4 * Math.sqrt(backArea * modules) : 0;
    const screws3 = safeCeil(backPerimeter / 0.15);

    const rows = [
      {
        name: "Конфирматы 7×50",
        note: "Сборка корпуса и жёстких полок",
        base: confirmats
      },
      {
        name: "Заглушки для конфирматов",
        note: "По числу видимых головок",
        base: plugs
      },
      {
        name: "Минификсы",
        note: "Стяжка корпуса и жёстких полок",
        base: minifixes
      },
      {
        name: "Шканты 8×30",
        note: "Шиповое соединение к конфирматам",
        base: dowels
      },
      {
        name: "Саморезы 4×16",
        note: "Петли фасадов и ножки/опоры",
        base: screws4
      },
      {
        name: "Саморезы 3×16",
        note: "Задняя стенка ДВП, шаг 150 мм",
        base: screws3
      },
      {
        name: "Полкодержатели",
        note: "По 4 шт. на съёмную полку",
        base: supports
      }
    ];

    let baseTotal = 0;
    let purchaseTotal = 0;

    rows.forEach((row) => {
      row.purchase = withReserve(row.base);
      baseTotal += row.base;
      purchaseTotal += row.purchase;
    });

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num">' + intFormat.format(row.base) + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + intFormat.format(row.purchase) + "</td>" +
      "</tr>"
    )).join("");

    tableBaseTotal.textContent = intFormat.format(baseTotal) + " шт.";
    tablePurchaseTotal.textContent = intFormat.format(purchaseTotal) + " шт.";

    const tiesPurchase = withReserve(confirmats) + withReserve(minifixes);
    const supportsPurchase = withReserve(supports);
    const screwsPurchase = withReserve(screws4) + withReserve(screws3);

    modulesOutput.textContent = intFormat.format(modules) + " шт.";
    tiesOutput.textContent = intFormat.format(tiesPurchase) + " шт.";
    supportsOutput.textContent = intFormat.format(supportsPurchase) + " шт.";
    screwsOutput.textContent = intFormat.format(screwsPurchase) + " шт.";
    fastenersOutput.textContent = intFormat.format(purchaseTotal) + " шт.";

    lastResult = {
      modules,
      depth,
      fixedShelves,
      removableShelves,
      type,
      backArea,
      facades,
      legs,
      rows,
      baseTotal,
      purchaseTotal
    };

    renderAssemblyGuide(lastResult);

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

  function buildListText(result) {
    const typeNames = {
      confirmat: "Конфирматы 7×50",
      minifix: "Минификсы",
      mixed: "Конфирмат + шкант 8×30"
    };

    const lines = [];
    lines.push("МастерРасчёт — закупка мебельного крепежа");
    lines.push("Модулей: " + intFormat.format(result.modules) + " шт.");
    lines.push("Глубина корпуса: " + intFormat.format(result.depth) + " мм");
    lines.push("Жёстких полок: " + intFormat.format(result.fixedShelves) + " шт.");
    lines.push("Съёмных полок: " + intFormat.format(result.removableShelves) + " шт.");
    lines.push("Тип стяжки: " + (typeNames[result.type] || typeNames.confirmat));
    lines.push("Площадь задней стенки ДВП: " + result.backArea.toFixed(2).replace(".", ",") + " м²");
    lines.push("Распашных фасадов: " + intFormat.format(result.facades) + " шт.");
    lines.push("Ножек/опор: " + intFormat.format(result.legs) + " шт.");
    lines.push("");
    lines.push("Закупка с запасом " + RESERVE + " %:");
    lines.push("Наименование | Расчёт | К закупке");

    result.rows.forEach((row) => {
      lines.push(row.name + " | " + intFormat.format(row.base) + " шт. | " +
        intFormat.format(row.purchase) + " шт.");
    });

    lines.push("");
    lines.push("Итого без запаса: " + intFormat.format(result.baseTotal) + " шт.");
    lines.push("Итого к закупке: " + intFormat.format(result.purchaseTotal) + " шт.");
    lines.push("Расчёт справочный. Проверьте схему сборки и комплектацию фурнитуры.");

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

  function copyList() {
    const result = calculate();
    const text = buildListText(result);

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("Список крепежа скопирован"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Список скопирован" : "Не удалось скопировать список");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Список скопирован" : "Не удалось скопировать список");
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
      calculate();
    });

    document.addEventListener("focusout", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") {
        return;
      }
      clampInputToRange(input);
      calculate();
    });

    copyButton.addEventListener("click", copyList);

    calculate();
  }

  initialize();
})();
