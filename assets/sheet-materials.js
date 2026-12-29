// Калькулятор ЛДСП/МДФ и кромки.
(function () {
  "use strict";

  // Кнопка «Скачать PDF» обрабатывается этим скриптом — общий модуль
  // assets/pdf-export.js не должен добавлять свою кнопку на страницу.
  window.smetaPdfCustom = true;

  // --- Яндекс.Метрика: цели счётчика 115642620 ---------------------------
  const METRIKA_COUNTER_ID = 115642620;
  const goalLastSentAt = {};
  // Цель Calc_done отправляется только после действий пользователя,
  // чтобы не засчитывать автоматический пересчёт при загрузке страницы.
  let calcGoalArmed = false;

  // Безопасная отправка цели: если счётчик не загрузился (например,
  // его заблокировал блокировщик), просто ничего не делаем.
  function trackGoal(goal, cooldownMs) {
    if (typeof ym !== "function") {
      return;
    }

    const now = Date.now();
    if (cooldownMs && goalLastSentAt[goal] && now - goalLastSentAt[goal] < cooldownMs) {
      return;
    }
    goalLastSentAt[goal] = now;
    ym(METRIKA_COUNTER_ID, "reachGoal", goal);
  }

  const STORAGE_KEY = "masterraschet:sheet-materials:v1";
  const PRESETS = {
    "2800x2070": { length: 2800, width: 2070 },
    "2750x1830": { length: 2750, width: 1830 },
    "2440x1830": { length: 2440, width: 1830 },
    "2500x1250": { length: 2500, width: 1250 }
  };

  // Ключи, которые калькулятор хранит в адресной строке.
  const URL_KEYS = [
    "preset",
    "sheet_l",
    "sheet_w",
    "price",
    "waste",
    "edge04",
    "edge2",
    "edge_waste",
    "parts"
  ];

  // Состояние формы по умолчанию — используется при первом открытии
  // и при повреждённых параметрах в URL.
  const DEFAULT_ROWS = [
    { name: "Боковина", length: 800, width: 400, qty: 2, sides: ["d1", "d2"], edgeType: "0.4" },
    { name: "Полка", length: 700, width: 300, qty: 3, sides: ["d1", "d2", "s1", "s2"], edgeType: "0.4" }
  ];

  // Типы кромки: ключ хранилища → цена за метр.
  const EDGE_TYPES = ["0.4", "2"];

  const numberFormat2 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const numberFormat0 = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  });

  const presetSelect = document.getElementById("sheet-preset");
  const customSize = document.getElementById("custom-size");
  const sheetLength = document.getElementById("sheet-length");
  const sheetWidth = document.getElementById("sheet-width");
  const sheetPrice = document.getElementById("sheet-price");
  const wastePercent = document.getElementById("waste-percent");
  const edgePriceThin = document.getElementById("edge-price-thin");
  const edgePriceThick = document.getElementById("edge-price-thick");
  const edgeWaste = document.getElementById("edge-waste");

  const detailsBody = document.getElementById("details-body");
  const rowTemplate = document.getElementById("row-template");
  const addRowButton = document.getElementById("add-row");
  const copyButton = document.getElementById("copy-estimate");
  const copyLinkButton = document.getElementById("copy-link");
  const recalculateButton = document.getElementById("recalculate");
  const saveButton = document.getElementById("save-estimate");
  const pdfButton = document.getElementById("download-pdf");
  const pdfCompanyInput = document.getElementById("pdf-company");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("toast");

  const netAreaOutput = document.getElementById("net-area");
  const areaWasteOutput = document.getElementById("area-waste");
  const sheetsOutput = document.getElementById("sheets-count");
  const edgeThinOutput = document.getElementById("edge-thin-length");
  const edgeThickOutput = document.getElementById("edge-thick-length");
  const edgeThinNote = document.getElementById("edge-thin-note");
  const edgeThickNote = document.getElementById("edge-thick-note");
  const totalCostOutput = document.getElementById("total-cost");

  const usagePercent = document.getElementById("usage-percent");
  const usageParts = document.getElementById("usage-parts");
  const usageWaste = document.getElementById("usage-waste");
  const usagePartsValue = document.getElementById("usage-parts-value");
  const usageWasteValue = document.getElementById("usage-waste-value");

  let toastTimer = null;

  function toNumber(value, fallback) {
    const cleaned = String(value).replace(/\s/g, "").replace(",", ".");
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function safeCeil(value) {
    return Math.ceil(Number(value.toPrecision(12)));
  }

  function readClamped(input, min, max, fallback) {
    const value = toNumber(input.value, fallback);
    return clamp(value, min, max);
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

  function getSheetSize() {
    if (presetSelect.value === "custom") {
      return {
        length: readClamped(sheetLength, 1, 20000, 2800),
        width: readClamped(sheetWidth, 1, 20000, 2070)
      };
    }

    return PRESETS[presetSelect.value] || PRESETS["2800x2070"];
  }

  function getRows() {
    return Array.from(detailsBody.querySelectorAll(".detail-row")).map((row) => {
      const nameInput = row.querySelector(".detail-name");
      const lengthInput = row.querySelector(".detail-length");
      const widthInput = row.querySelector(".detail-width");
      const qtyInput = row.querySelector(".detail-qty");
      const typeSelect = row.querySelector(".edge-type");

      // Отмеченные чекбоксы сторон: Д1, Д2, Ш1, Ш2.
      const sides = Array.from(row.querySelectorAll(".edge-side:checked"))
        .map((checkbox) => checkbox.dataset.side);

      return {
        name: nameInput.value.trim() || "Без названия",
        length: readClamped(lengthInput, 0, 20000, 0),
        width: readClamped(widthInput, 0, 20000, 0),
        qty: Math.floor(readClamped(qtyInput, 0, 1000, 0)),
        sides: sides,
        edgeType: typeSelect && typeSelect.value === "2" ? "2" : "0.4"
      };
    });
  }

  // Длина кромки одной детали в метрах по отмеченным сторонам.
  function rowEdgeMeters(row) {
    const lengthSides = row.sides.filter((side) => side === "d1" || side === "d2").length;
    const widthSides = row.sides.filter((side) => side === "s1" || side === "s2").length;
    return ((row.length * lengthSides + row.width * widthSides) * row.qty) / 1000;
  }

  function calculate() {
    const sheet = getSheetSize();
    const sheetArea = (sheet.length * sheet.width) / 1000000;
    const pricePerSheet = readClamped(sheetPrice, 0, 1000000, 0);
    const waste = readClamped(wastePercent, 0, 100, 0);
    const pricePerMeterThin = readClamped(edgePriceThin, 0, 100000, 0);
    const pricePerMeterThick = readClamped(edgePriceThick, 0, 100000, 0);
    const edgeWastePercent = readClamped(edgeWaste, 0, 100, 0);
    const rows = getRows();

    const oversizedParts = [];
    const maxSheet = Math.max(sheet.length, sheet.width);
    const minSheet = Math.min(sheet.length, sheet.width);
    rows.forEach((row) => {
      const maxPart = Math.max(row.length, row.width);
      const minPart = Math.min(row.length, row.width);
      if (maxPart > maxSheet || minPart > minSheet) oversizedParts.push(row.name);
    });

    let netArea = 0;
    // Длины кромки считаем раздельно по типу: 0.4 мм и 2 мм.
    let edgeThinMeters = 0;
    let edgeThickMeters = 0;

    rows.forEach((row) => {
      netArea += (row.length * row.width * row.qty) / 1000000;
      const meters = rowEdgeMeters(row);
      if (row.edgeType === "2") {
        edgeThickMeters += meters;
      } else {
        edgeThinMeters += meters;
      }
    });

    const areaWithWaste = netArea * (1 + waste / 100);
    const edgeThinWithWaste = edgeThinMeters * (1 + edgeWastePercent / 100);
    const edgeThickWithWaste = edgeThickMeters * (1 + edgeWastePercent / 100);
    const sheets = sheetArea > 0
      ? safeCeil(areaWithWaste / sheetArea)
      : 0;
    const sheetsCost = sheets * pricePerSheet;
    const edgeThinCost = edgeThinWithWaste * pricePerMeterThin;
    const edgeThickCost = edgeThickWithWaste * pricePerMeterThick;
    const totalCost = sheetsCost + edgeThinCost + edgeThickCost;

    const purchasedArea = sheets * sheetArea;
    const wasteArea = Math.max(purchasedArea - netArea, 0);
    const usedPercent = purchasedArea > 0 ? (netArea / purchasedArea) * 100 : 0;
    const wastePartPercent = purchasedArea > 0 ? (wasteArea / purchasedArea) * 100 : 0;

    netAreaOutput.textContent = numberFormat2.format(netArea) + " м²";
    areaWasteOutput.textContent = numberFormat2.format(areaWithWaste) + " м²";
    sheetsOutput.textContent = numberFormat0.format(sheets) + " шт.";
    edgeThinOutput.textContent = numberFormat2.format(edgeThinWithWaste) + " м · " +
      moneyFormat.format(Math.round(edgeThinCost)) + " ₽";
    edgeThickOutput.textContent = numberFormat2.format(edgeThickWithWaste) + " м · " +
      moneyFormat.format(Math.round(edgeThickCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    let warn = document.getElementById("oversize-warning");
    if (!warn) {
      warn = document.createElement("p");
      warn.id = "oversize-warning";
      warn.className = "status status--error";
      warn.style.marginTop = "10px";
      const panel = document.querySelector(".details-panel");
      if (panel) panel.appendChild(warn);
    }
    if (warn) {
      warn.textContent = oversizedParts.length
        ? "⚠️ Детали «" + oversizedParts.join(", ") + "» физически не помещаются в выбранный лист даже с учётом поворота. Проверьте размеры."
        : "";
      warn.hidden = oversizedParts.length === 0;
    }

    const edgeWasteText = edgeWastePercent > 0
      ? "с запасом " + numberFormat0.format(edgeWastePercent) + " %"
      : "без запаса";
    edgeThinNote.textContent = edgeWasteText;
    edgeThickNote.textContent = edgeWasteText;

    usagePercent.textContent = numberFormat0.format(usedPercent) + " %";
    usageParts.style.width = usedPercent.toFixed(2) + "%";
    usageWaste.style.width = wastePartPercent.toFixed(2) + "%";
    usagePartsValue.textContent = numberFormat2.format(netArea) + " м²";
    usageWasteValue.textContent = numberFormat2.format(wasteArea) + " м²";

    // Цель «расчёт выполнен»: после обновления итогов, но не чаще
    // раза в 1,5 секунды, чтобы ввод числа не слал цель на каждый символ.
    if (calcGoalArmed) {
      trackGoal("Calc_done", 1500);
    }

    return {
      sheet,
      sheetArea,
      pricePerSheet,
      waste,
      pricePerMeterThin,
      pricePerMeterThick,
      edgeWastePercent,
      rows,
      netArea,
      edgeThinMeters,
      edgeThickMeters,
      areaWithWaste,
      edgeThinWithWaste,
      edgeThickWithWaste,
      sheets,
      sheetsCost,
      edgeThinCost,
      edgeThickCost,
      totalCost,
      oversizedParts
    };
  }

  function updateRemoveButtons() {
    const rows = detailsBody.querySelectorAll(".detail-row");
    rows.forEach((row) => {
      const button = row.querySelector(".btn-remove");
      if (button) {
        button.disabled = rows.length <= 1;
      }
    });
  }

  function addRow(data, shouldRecalculate) {
    const fragment = rowTemplate.content.cloneNode(true);
    const row = fragment.querySelector("tr");

    row.querySelector(".detail-name").value = data && data.name ? data.name : "";
    row.querySelector(".detail-length").value = data && data.length ? data.length : 800;
    row.querySelector(".detail-width").value = data && data.width ? data.width : 400;
    row.querySelector(".detail-qty").value = data && data.qty ? data.qty : 1;

    // Восстанавливаем отмеченные стороны (Д1, Д2, Ш1, Ш2).
    const sides = data && Array.isArray(data.sides) ? data.sides : [];
    row.querySelectorAll(".edge-side").forEach((checkbox) => {
      checkbox.checked = sides.indexOf(checkbox.dataset.side) !== -1;
    });

    const typeSelect = row.querySelector(".edge-type");
    if (typeSelect) {
      typeSelect.value = data && data.edgeType === "2" ? "2" : "0.4";
    }

    detailsBody.appendChild(fragment);
    updateRemoveButtons();

    if (shouldRecalculate !== false) {
      calculate();
    }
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

  // Подписи сторон детали для текстовой сметы.
  const SIDE_LABELS = { d1: "Д1", d2: "Д2", s1: "Ш1", s2: "Ш2" };

  function describeSides(sides) {
    if (!Array.isArray(sides) || sides.length === 0) {
      return "без кромки";
    }
    return sides.map((side) => SIDE_LABELS[side] || side).join(", ");
  }

  function buildEstimateText(result) {
    const lines = [];
    lines.push("МастерРасчёт — смета: ЛДСП/МДФ и кромка");
    lines.push("Лист: " + result.sheet.length + " × " + result.sheet.width + " мм, " +
      moneyFormat.format(result.pricePerSheet) + " ₽/лист");
    lines.push("Запас на обрезки: " + numberFormat0.format(result.waste) + " %");
    lines.push("Кромка 0.4 мм: " + moneyFormat.format(result.pricePerMeterThin) + " ₽/м");
    lines.push("Кромка 2 мм: " + moneyFormat.format(result.pricePerMeterThick) + " ₽/м");
    lines.push("Запас на кромку: " + numberFormat0.format(result.edgeWastePercent) + " %");
    lines.push("");
    lines.push("Детали:");

    if (result.rows.length === 0) {
      lines.push("— нет деталей —");
    } else {
      result.rows.forEach((row, index) => {
        const meters = rowEdgeMeters(row);
        lines.push(
          (index + 1) + ". " + row.name + " — " +
          row.length + "×" + row.width + " мм, " +
          row.qty + " шт., кромка: " + describeSides(row.sides) +
          " (" + row.edgeType + " мм), " + numberFormat2.format(meters) + " м"
        );
      });
    }

    lines.push("");
    lines.push("Итоги:");
    lines.push("Чистая площадь: " + numberFormat2.format(result.netArea) + " м²");
    lines.push("Площадь с запасом: " + numberFormat2.format(result.areaWithWaste) + " м²");
    lines.push("Листов к покупке: " + numberFormat0.format(result.sheets) + " шт.");
    lines.push("Кромка 0.4 мм: " + numberFormat2.format(result.edgeThinWithWaste) + " м, " +
      moneyFormat.format(Math.round(result.edgeThinCost)) + " ₽");
    lines.push("Кромка 2 мм: " + numberFormat2.format(result.edgeThickWithWaste) + " м, " +
      moneyFormat.format(Math.round(result.edgeThickCost)) + " ₽");
    lines.push("Стоимость листов: " +
      moneyFormat.format(Math.round(result.sheetsCost)) + " ₽");
    lines.push("Общая стоимость: " +
      moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Проверьте размеры и цены перед покупкой.");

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
        .then(() => showToast("Смета скопирована в буфер обмена"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Смета скопирована" : "Не удалось скопировать смету");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Смета скопирована" : "Не удалось скопировать смету");
  }

  // Копирование текущей ссылки на расчёт в буфер обмена.
  function copyLink() {
    updateUrl();
    const url = window.location.href;

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url)
        .then(() => {
          showToast("Ссылка скопирована!");
          trackGoal("link_copied");
        })
        .catch(() => {
          const copied = fallbackCopy(url);
          showToast(copied ? "Ссылка скопирована!" : "Не удалось скопировать ссылку");
          if (copied) {
            trackGoal("link_copied");
          }
        });
      return;
    }

    const copied = fallbackCopy(url);
    showToast(copied ? "Ссылка скопирована!" : "Не удалось скопировать ссылку");
    if (copied) {
      trackGoal("link_copied");
    }
  }

  // --- Экспорт сметы в PDF ------------------------------------------------

  // Заполнение скрытого контейнера #pdf-invoice актуальными данными расчёта.
  function fillPdfInvoice(result) {
    const invoice = document.getElementById("pdf-invoice");
    if (!invoice) {
      return;
    }

    const company = pdfCompanyInput && pdfCompanyInput.value.trim()
      ? pdfCompanyInput.value.trim()
      : "—";
    const date = new Date().toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });

    document.getElementById("pdf-invoice-company").textContent = company;
    document.getElementById("pdf-invoice-date").textContent = date;
    document.getElementById("pdf-invoice-sheet").textContent =
      result.sheet.length + " × " + result.sheet.width +
      " · " + moneyFormat.format(result.pricePerSheet) + " ₽/лист";

    // Таблица деталей: строки собираем как текст, без HTML из пользовательского ввода.
    const rowsBody = document.getElementById("pdf-invoice-rows");
    rowsBody.innerHTML = "";
    result.rows.forEach((row, index) => {
      const tr = document.createElement("tr");
      const edgeText = row.sides.length
        ? describeSides(row.sides) + " · " + row.edgeType + " мм"
        : "—";
      // Стоимость кромки детали по её типу кромки (без запаса, справочно).
      const edgeCost = rowEdgeMeters(row) *
        (row.edgeType === "2" ? result.pricePerMeterThick : result.pricePerMeterThin);
      const cells = [
        { text: String(index + 1), num: true },
        { text: row.name },
        { text: numberFormat0.format(row.length), num: true },
        { text: numberFormat0.format(row.width), num: true },
        { text: String(row.qty), num: true },
        { text: edgeText },
        { text: moneyFormat.format(Math.round(edgeCost)) + " ₽", num: true }
      ];
      cells.forEach((cell) => {
        const td = document.createElement("td");
        td.textContent = cell.text;
        if (cell.num) td.className = "is-num";
        tr.appendChild(td);
      });
      rowsBody.appendChild(tr);
    });

    // Итоговый блок.
    const totalsBody = document.getElementById("pdf-invoice-totals");
    totalsBody.innerHTML = "";

    const addTotal = (label, value, isTotal) => {
      const tr = document.createElement("tr");
      if (isTotal) tr.className = "is-total";
      const labelCell = document.createElement("td");
      labelCell.textContent = label;
      const valueCell = document.createElement("td");
      valueCell.className = "is-value";
      valueCell.textContent = value;
      tr.appendChild(labelCell);
      tr.appendChild(valueCell);
      totalsBody.appendChild(tr);
    };

    addTotal("Листов к покупке (" + result.sheet.length + " × " + result.sheet.width + " мм)",
      numberFormat0.format(result.sheets) + " шт. × " +
      moneyFormat.format(result.pricePerSheet) + " ₽ = " +
      moneyFormat.format(Math.round(result.sheetsCost)) + " ₽");
    addTotal("Кромка 0.4 мм (с запасом " + numberFormat0.format(result.edgeWastePercent) + " %)",
      numberFormat2.format(result.edgeThinWithWaste) + " м × " +
      moneyFormat.format(result.pricePerMeterThin) + " ₽ = " +
      moneyFormat.format(Math.round(result.edgeThinCost)) + " ₽");
    addTotal("Кромка 2 мм (с запасом " + numberFormat0.format(result.edgeWastePercent) + " %)",
      numberFormat2.format(result.edgeThickWithWaste) + " м × " +
      moneyFormat.format(result.pricePerMeterThick) + " ₽ = " +
      moneyFormat.format(Math.round(result.edgeThickCost)) + " ₽");
    addTotal("Итоговая стоимость",
      moneyFormat.format(Math.round(result.totalCost)) + " ₽", true);
  }

  // Генерация PDF через общий модуль assets/pdf-export.js:
  // смета открывается в новом окне и уходит в диалог печати («Сохранить как PDF»).
  function generatePDF() {
    if (typeof window.generateSmetaPDF !== "function") {
      alert("Модуль PDF не загружен. Проверьте подключение assets/pdf-export.js");
      return;
    }

    const result = calculate();
    const company = pdfCompanyInput && pdfCompanyInput.value.trim()
      ? pdfCompanyInput.value.trim()
      : "МастерРасчёт";

    // Детали: название, размеры, количество, кромка и сумма по кромке.
    const details = result.rows.map((row, index) => {
      const meters = rowEdgeMeters(row);
      const pricePerMeter = row.edgeType === "2"
        ? result.pricePerMeterThick
        : result.pricePerMeterThin;
      const edgeCost = meters * pricePerMeter;
      const edgeText = row.sides.length
        ? describeSides(row.sides) + " · " + row.edgeType + " мм"
        : "—";

      return {
        cells: [
          String(index + 1),
          row.name,
          numberFormat0.format(row.length),
          numberFormat0.format(row.width),
          String(row.qty),
          edgeText,
          moneyFormat.format(Math.round(edgeCost)) + " ₽"
        ]
      };
    });

    const totals = [
      ["Лист", result.sheet.length + " × " + result.sheet.width + " мм"],
      ["Чистая площадь", numberFormat2.format(result.netArea) + " м²"],
      ["Площадь с запасом", numberFormat2.format(result.areaWithWaste) + " м²"],
      ["Листов к покупке", numberFormat0.format(result.sheets) + " шт. × " +
        moneyFormat.format(result.pricePerSheet) + " ₽ = " +
        moneyFormat.format(Math.round(result.sheetsCost)) + " ₽"],
      ["Кромка 0.4 мм", numberFormat2.format(result.edgeThinWithWaste) + " м × " +
        moneyFormat.format(result.pricePerMeterThin) + " ₽ = " +
        moneyFormat.format(Math.round(result.edgeThinCost)) + " ₽"],
      ["Кромка 2 мм", numberFormat2.format(result.edgeThickWithWaste) + " м × " +
        moneyFormat.format(result.pricePerMeterThick) + " ₽ = " +
        moneyFormat.format(Math.round(result.edgeThickCost)) + " ₽"],
      ["ОБЩАЯ СТОИМОСТЬ", moneyFormat.format(Math.round(result.totalCost)) + " ₽"]
    ];

    const pdfOpened = window.generateSmetaPDF({
      title: "Смета на ЛДСП и кромку",
      masterName: company,
      date: new Date().toLocaleDateString("ru-RU"),
      columns: [
        "№",
        "Название детали",
        "Длина, мм",
        "Ширина, мм",
        "Кол-во, шт.",
        "Кромка",
        "Сумма, ₽"
      ],
      details: details,
      totals: totals,
      filename: "smeta_ldsp.pdf"
    });

    // Цель «PDF сформирован»: окно печати открылось (generateSmetaPDF
    // возвращает false, если браузер заблокировал всплывающее окно).
    if (pdfOpened !== false) {
      trackGoal("pdf_download");
    }

    showToast("Окно печати сметы открыто");
  }

  // Перед печатью (Ctrl+P или кнопка «Печать / PDF» в панели экспорта)
  // контейнер сметы должен содержать актуальные данные: CSS @media print
  // скрывает всю страницу кроме #pdf-invoice, и если контейнер пуст,
  // печать даёт белую страницу.
  function prepareInvoiceForPrint() {
    try {
      fillPdfInvoice(calculate());
    } catch (error) {
      // Ошибка заполнения не должна блокировать печать.
    }
  }

  function collectState() {
    return {
      version: 2,
      preset: presetSelect.value,
      customLength: readClamped(sheetLength, 1, 20000, 2800),
      customWidth: readClamped(sheetWidth, 1, 20000, 2070),
      sheetPrice: readClamped(sheetPrice, 0, 1000000, 0),
      wastePercent: readClamped(wastePercent, 0, 100, 0),
      edgePriceThin: readClamped(edgePriceThin, 0, 100000, 0),
      edgePriceThick: readClamped(edgePriceThick, 0, 100000, 0),
      edgeWaste: readClamped(edgeWaste, 0, 100, 0),
      rows: getRows(),
      savedAt: new Date().toISOString()
    };
  }

  // --- Состояние в URL ---------------------------------------------------
  // Компактная сериализация текущей формы в параметры адресной строки:
  // ?preset=...&sheet_l=...&sheet_w=...&price=...&waste=...
  //  &edge04=...&edge2=...&edge_waste=...
  //  &parts=[{"n":"...","l":800,"w":400,"q":2,"s":"d1,d2","et":"0.4"}]
  function buildUrlParams() {
    const sheet = getSheetSize();
    const params = new URLSearchParams();

    params.set("preset", presetSelect.value);
    params.set("sheet_l", String(sheet.length));
    params.set("sheet_w", String(sheet.width));
    params.set("price", String(readClamped(sheetPrice, 0, 1000000, 0)));
    params.set("waste", String(readClamped(wastePercent, 0, 100, 0)));
    params.set("edge04", String(readClamped(edgePriceThin, 0, 100000, 0)));
    params.set("edge2", String(readClamped(edgePriceThick, 0, 100000, 0)));
    params.set("edge_waste", String(readClamped(edgeWaste, 0, 100, 0)));

    // Детали пишем в JSON с короткими ключами, чтобы ссылка была компактной.
    const parts = getRows().map((row) => {
      const part = {
        l: row.length,
        w: row.width,
        q: row.qty,
        s: row.sides.join(","),
        et: row.edgeType
      };
      if (row.name && row.name !== "Без названия") {
        part.n = row.name;
      }
      return part;
    });
    params.set("parts", JSON.stringify(parts));

    return params;
  }

  // Обновление URL без перезагрузки страницы.
  function updateUrl() {
    if (!window.history || typeof window.history.replaceState !== "function") {
      return;
    }

    const query = buildUrlParams().toString();
    const url = window.location.pathname + (query ? "?" + query : "") + window.location.hash;

    try {
      window.history.replaceState(null, "", url);
    } catch (error) {
      // Например, в file:// часть браузеров запрещает replaceState —
      // на работу калькулятора это не влияет.
    }
  }

  // Чтение параметров из URL. Возвращает null (параметров нет),
  // { invalid: true } (данные повреждены) или { state } (валидное состояние).
  function parseUrlState() {
    const params = new URLSearchParams(window.location.search);
    const hasParams = URL_KEYS.some((key) => params.has(key));

    if (!hasParams) {
      return null;
    }

    let preset = params.get("preset");
    const presetIsValid = preset === "custom" ||
      (preset !== null && Object.prototype.hasOwnProperty.call(PRESETS, preset));
    if (!presetIsValid) {
      preset = "2800x2070";
    }

    // Если размеры листа не переданы, берём их из пресета.
    const defaultSheet = PRESETS[preset] || PRESETS["2800x2070"];
    const hasSheetParams = params.has("sheet_l") || params.has("sheet_w");
    let customLength = hasSheetParams
      ? clamp(toNumber(params.get("sheet_l"), defaultSheet.length), 1, 20000)
      : defaultSheet.length;
    let customWidth = hasSheetParams
      ? clamp(toNumber(params.get("sheet_w"), defaultSheet.width), 1, 20000)
      : defaultSheet.width;

    // Размеры не соответствуют выбранному пресету — считаем формат «своим».
    if (preset !== "custom" && PRESETS[preset] && hasSheetParams &&
      (PRESETS[preset].length !== customLength || PRESETS[preset].width !== customWidth)) {
      preset = "custom";
    }

    let rows = [];
    if (params.has("parts")) {
      let parsed;
      try {
        parsed = JSON.parse(params.get("parts"));
      } catch (error) {
        // Повреждённый JSON игнорируем: форма сбросится в состояние по умолчанию.
        return { invalid: true };
      }

      if (!Array.isArray(parsed)) {
        return { invalid: true };
      }

      rows = parsed.reduce((acc, item) => {
        if (!item || typeof item !== "object") {
          return acc;
        }

        const length = toNumber(item.l, NaN);
        const width = toNumber(item.w, NaN);
        const qty = toNumber(item.q, NaN);

        // Некорректные строки просто пропускаем.
        if (!Number.isFinite(length) || !Number.isFinite(width) || !Number.isFinite(qty) ||
          length <= 0 || width <= 0 || qty <= 0) {
          return acc;
        }

        acc.push({
          name: typeof item.n === "string" ? item.n.slice(0, 80) : "",
          length: clamp(length, 1, 20000),
          width: clamp(width, 1, 20000),
          qty: clamp(Math.floor(qty), 1, 1000),
          sides: parseUrlSides(item),
          edgeType: item.et === "2" ? "2" : "0.4"
        });
        return acc;
      }, []);
    }

    // Цена тонкой кромки: новый ключ edge04, старый edge_price — как fallback.
    const thinPriceRaw = params.has("edge04") ? params.get("edge04") : params.get("edge_price");

    return {
      state: {
        version: 2,
        preset: preset,
        customLength: customLength,
        customWidth: customWidth,
        sheetPrice: clamp(toNumber(params.get("price"), 2500), 0, 1000000),
        wastePercent: clamp(toNumber(params.get("waste"), 15), 0, 100),
        edgePriceThin: clamp(toNumber(thinPriceRaw, 80), 0, 100000),
        edgePriceThick: clamp(toNumber(params.get("edge2"), 120), 0, 100000),
        edgeWaste: clamp(toNumber(params.get("edge_waste"), 10), 0, 100),
        rows: rows
      }
    };
  }

  // Разбор сторон детали из параметров URL.
  // Новый формат: "s":"d1,d2" + "et":"0.4".
  // Старый формат (для совместимости): "el" и "ew" — количество кромленных сторон 0..2.
  function parseUrlSides(item) {
    const validSides = ["d1", "d2", "s1", "s2"];

    if (typeof item.s === "string") {
      return item.s
        .split(",")
        .map((side) => side.trim().toLowerCase())
        .filter((side, index, list) => validSides.indexOf(side) !== -1 && list.indexOf(side) === index);
    }

    const sides = [];
    const edgeLength = clamp(parseInt(item.el, 10) || 0, 0, 2);
    const edgeWidth = clamp(parseInt(item.ew, 10) || 0, 0, 2);
    if (edgeLength >= 1) sides.push("d1");
    if (edgeLength >= 2) sides.push("d2");
    if (edgeWidth >= 1) sides.push("s1");
    if (edgeWidth >= 2) sides.push("s2");
    return sides;
  }

  // Возврат формы к значению по умолчанию (используется при битом URL).
  function resetToDefaults() {
    presetSelect.value = "2800x2070";
    sheetLength.value = "2800";
    sheetWidth.value = "2070";
    sheetPrice.value = "2500";
    wastePercent.value = "15";
    edgePriceThin.value = "80";
    edgePriceThick.value = "120";
    edgeWaste.value = "10";

    detailsBody.innerHTML = "";
    DEFAULT_ROWS.forEach((row) => addRow(row, false));

    syncCustomVisibility(false);
    updateRemoveButtons();
    calculate();
  }

  function saveEstimate() {
    const state = collectState();

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const time = new Date(state.savedAt).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
      saveStatus.textContent = "Смета сохранена в браузере: " + time;
      showToast("Смета сохранена");
      trackGoal("smeta_saved");
    } catch (error) {
      saveStatus.textContent = "Не удалось сохранить: хранилище браузера недоступно.";
      showToast("Сохранение недоступно в этом браузере");
    }
  }

  function applyState(state) {
    if (!state || typeof state !== "object") {
      return false;
    }

    const presetIsValid = state.preset === "custom" || Object.prototype.hasOwnProperty.call(PRESETS, state.preset);
    presetSelect.value = presetIsValid ? state.preset : "2800x2070";

    if (Number.isFinite(Number(state.customLength))) {
      sheetLength.value = clamp(Number(state.customLength), 1, 20000);
    }
    if (Number.isFinite(Number(state.customWidth))) {
      sheetWidth.value = clamp(Number(state.customWidth), 1, 20000);
    }
    if (Number.isFinite(Number(state.sheetPrice))) {
      sheetPrice.value = clamp(Number(state.sheetPrice), 0, 1000000);
    }
    if (Number.isFinite(Number(state.wastePercent))) {
      wastePercent.value = clamp(Number(state.wastePercent), 0, 100);
    }
    // Совместимость со старыми сохранениями: одно поле edgePrice → тонкая кромка.
    const thinPrice = state.edgePriceThin !== undefined ? state.edgePriceThin : state.edgePrice;
    if (Number.isFinite(Number(thinPrice))) {
      edgePriceThin.value = clamp(Number(thinPrice), 0, 100000);
    }
    if (Number.isFinite(Number(state.edgePriceThick))) {
      edgePriceThick.value = clamp(Number(state.edgePriceThick), 0, 100000);
    }
    if (Number.isFinite(Number(state.edgeWaste))) {
      edgeWaste.value = clamp(Number(state.edgeWaste), 0, 100);
    }

    detailsBody.innerHTML = "";
    const rows = Array.isArray(state.rows) ? state.rows : [];
    let addedRows = 0;
    rows.forEach((row) => {
      if (!row || typeof row !== "object") {
        return;
      }

      // Совместимость со старыми сохранениями: edgeLength/edgeWidth → sides.
      let sides;
      if (Array.isArray(row.sides)) {
        sides = row.sides.filter((side) => ["d1", "d2", "s1", "s2"].indexOf(side) !== -1);
      } else {
        sides = [];
        const edgeLength = clamp(parseInt(row.edgeLength, 10) || 0, 0, 2);
        const edgeWidth = clamp(parseInt(row.edgeWidth, 10) || 0, 0, 2);
        if (edgeLength >= 1) sides.push("d1");
        if (edgeLength >= 2) sides.push("d2");
        if (edgeWidth >= 1) sides.push("s1");
        if (edgeWidth >= 2) sides.push("s2");
      }

      addRow({
        name: typeof row.name === "string" ? row.name.slice(0, 80) : "",
        length: clamp(Number(row.length) || 1, 1, 20000),
        width: clamp(Number(row.width) || 1, 1, 20000),
        qty: clamp(Math.floor(Number(row.qty) || 1), 1, 1000),
        sides: sides,
        edgeType: row.edgeType === "2" ? "2" : "0.4"
      }, false);
      addedRows += 1;
    });

    if (addedRows === 0) {
      addRow(DEFAULT_ROWS[0], false);
    }

    syncCustomVisibility(false);
    updateRemoveButtons();
    calculate();
    return true;
  }

  function loadSavedEstimate() {
    let raw = null;

    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return false;
    }

    if (!raw) {
      return false;
    }

    try {
      const state = JSON.parse(raw);
      if (applyState(state)) {
        saveStatus.textContent = "Загружена сохранённая смета из этого браузера.";
        return true;
      }
    } catch (error) {
      return false;
    }

    return false;
  }

  function syncCustomVisibility(shouldRecalculate) {
    const isCustom = presetSelect.value === "custom";
    customSize.classList.toggle("is-visible", isCustom);

    if (!isCustom && PRESETS[presetSelect.value]) {
      const preset = PRESETS[presetSelect.value];
      sheetLength.value = preset.length;
      sheetWidth.value = preset.width;
    }

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function initialize() {
    if (!presetSelect || !detailsBody || !rowTemplate) {
      return;
    }

    // Любое изменение формы пересчитывает результат и обновляет URL.
    const syncAndRecalculate = () => {
      calculate();
      updateUrl();
    };

    // Пересчёт по действию пользователя: разрешает цель Calc_done.
    const onUserRecalculate = () => {
      calcGoalArmed = true;
      syncAndRecalculate();
    };

    presetSelect.addEventListener("change", () => {
      syncCustomVisibility(false);
      onUserRecalculate();
    });

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        onUserRecalculate();
      }
    });

    document.addEventListener("change", (event) => {
      if (event.target !== presetSelect) {
        onUserRecalculate();
      }
    });

    document.addEventListener("focusout", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") {
        return;
      }
      clampInputToRange(input);
      onUserRecalculate();
    });

    detailsBody.addEventListener("click", (event) => {
      const button = event.target.closest(".btn-remove");
      if (!button) {
        return;
      }

      const rows = detailsBody.querySelectorAll(".detail-row");
      if (rows.length <= 1) {
        return;
      }

      button.closest(".detail-row").remove();
      updateRemoveButtons();
      onUserRecalculate();
    });

    addRowButton.addEventListener("click", () => {
      calcGoalArmed = true;
      addRow({
        name: "",
        length: 800,
        width: 400,
        qty: 1,
        sides: [],
        edgeType: "0.4"
      });
      updateUrl();
    });

    copyButton.addEventListener("click", copyEstimate);
    saveButton.addEventListener("click", saveEstimate);
    if (pdfButton) {
      pdfButton.addEventListener("click", generatePDF);
    }

    // Заполняем контейнер сметы перед любой печатью этой страницы.
    window.addEventListener("beforeprint", prepareInvoiceForPrint);

    // Fallback для браузеров без beforeprint: перехватываем клик по кнопке
    // «Печать / PDF» в панели экспорта (export-estimate.js) в фазе capture,
    // чтобы контейнер заполнился до вызова window.print().
    document.addEventListener("click", (event) => {
      const target = event.target;
      if (target && target.closest && target.closest('[data-export-action="print"]')) {
        prepareInvoiceForPrint();
      }
    }, true);

    // Цель для кнопки «Скачать для Excel (.csv)» в общей панели экспорта
    // (export-estimate.js): её обработчик скачивает файл синхронно, поэтому
    // документный слушатель срабатывает уже после скачивания.
    document.addEventListener("click", (event) => {
      const target = event.target;
      if (target && target.closest && target.closest('[data-export-action="csv"]')) {
        trackGoal("csv_export");
      }
    });

    if (copyLinkButton) {
      copyLinkButton.addEventListener("click", copyLink);
    }
    if (recalculateButton) {
      recalculateButton.addEventListener("click", onUserRecalculate);
    }

    // Приоритет: параметры URL > сохранённая смета > состояние по умолчанию.
    const urlState = parseUrlState();

    if (urlState && urlState.invalid) {
      // Битые параметры игнорируем и возвращаем форму к умолчаниям,
      // а адресную строку очищаем, чтобы страница не ломалась при обновлении.
      resetToDefaults();
      if (window.history && typeof window.history.replaceState === "function") {
        try {
          window.history.replaceState(null, "", window.location.pathname + window.location.hash);
        } catch (error) {
          // replaceState недоступен (например, file://) — просто продолжаем.
        }
      }
      return;
    }

    if (urlState && urlState.state) {
      applyState(urlState.state);
      updateUrl();
      return;
    }

    const restored = loadSavedEstimate();

    if (!restored) {
      resetToDefaults();
    }
  }

  initialize();
})();
