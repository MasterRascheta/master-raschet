// Калькулятор кухни: корпуса, фасады, столешница, фартук, фурнитура.
(function () {
  "use strict";

  // Кнопка «Скачать PDF» обрабатывается этим скриптом — общий модуль
  // assets/pdf-export.js не должен добавлять свою кнопку на страницу.
  window.smetaPdfCustom = true;

  const STORAGE_KEY = "masterraschet:kitchen:v1";
  // Дополнительный ключ из ТЗ: данные дублируются, при чтении он в приоритете.
  const STORAGE_KEY_ALT = "kitchen_calc_data";

  // Ключи состояния в адресной строке.
  const URL_KEYS = [
    "len", "ah", "waste", "awaste", "th", "ldsp", "mod", "w", "h", "d",
    "fm", "fp", "doors", "dh", "dw", "tm", "tp", "am", "ap", "hp", "rp",
    "dr", "modules", "total"
  ];

  const MATERIALS = {
    "mdf-film": { name: "МДФ плёнка", factor: 1 },
    "mdf-plastic": { name: "МДФ пластик", factor: 1.3 },
    "solid": { name: "Массив", factor: 2.5 },
    "ldsp": { name: "ЛДСП 38мм", factor: 1 },
    "stone": { name: "Искусственный камень", factor: 4 },
    "tile": { name: "Плитка", factor: 1 },
    "mdf-panel": { name: "МДФ панель", factor: 1.2 },
    "glass": { name: "Стекло", factor: 2 }
  };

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

  const kitchenLengthInput = document.getElementById("kitchen-length");
  const apronHeightInput = document.getElementById("apron-height");
  const wasteInput = document.getElementById("waste-percent");
  const apronWasteInput = document.getElementById("apron-waste");
  const thicknessSelect = document.getElementById("thickness");
  const ldsPriceInput = document.getElementById("ldsp-price");
  const modulesInput = document.getElementById("modules");
  const avgWidthInput = document.getElementById("avg-width");
  const bodyHeightInput = document.getElementById("body-height");
  const bodyDepthInput = document.getElementById("body-depth");
  const facadeMaterialSelect = document.getElementById("facade-material");
  const facadePriceInput = document.getElementById("facade-price");
  const doorsInput = document.getElementById("doors");
  const doorHInput = document.getElementById("door-height");
  const doorWInput = document.getElementById("door-width");
  const topMaterialSelect = document.getElementById("top-material");
  const topPriceInput = document.getElementById("top-price");
  const apronMaterialSelect = document.getElementById("apron-material");
  const apronPriceInput = document.getElementById("apron-price");
  const hingePriceInput = document.getElementById("hinge-price");
  const runnerPriceInput = document.getElementById("runner-price");
  const drawersInput = document.getElementById("drawers");

  const detailsBody = document.getElementById("details-body");
  const copyButton = document.getElementById("copy-estimate");
  const saveButton = document.getElementById("save-estimate");
  const copyLinkButton = document.getElementById("copy-link");
  const pdfButton = document.getElementById("download-pdf");
  const copyTableButton = document.getElementById("copy-table");
  const csvButton = document.getElementById("download-csv");
  const printButton = document.getElementById("print-estimate");
  const pdfCompanyInput = document.getElementById("kitchen-pdf-company");
  const saveStatus = document.getElementById("save-status");
  const toast = document.getElementById("toast");

  const bodyAreaOutput = document.getElementById("body-area");
  const bodyCostOutput = document.getElementById("body-cost");
  const facadeAreaOutput = document.getElementById("facade-area");
  const facadeCostOutput = document.getElementById("facade-cost");
  const topLengthOutput = document.getElementById("top-length");
  const topCostOutput = document.getElementById("top-cost");
  const apronAreaOutput = document.getElementById("apron-area");
  const apronCostOutput = document.getElementById("apron-cost");
  const hingesCountOutput = document.getElementById("hinges-count");
  const runnersCountOutput = document.getElementById("runners-count");
  const hardwareCostOutput = document.getElementById("hardware-cost");
  const totalCostOutput = document.getElementById("total-cost");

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

  function materialName(select, fallbackKey) {
    const key = select && select.value ? select.value : fallbackKey;
    return MATERIALS[key] ? MATERIALS[key].name : MATERIALS[fallbackKey].name;
  }

  function calculate() {
    const kitchenLength = readClamped(kitchenLengthInput, 1, 10, 3);
    const apronHeight = readClamped(apronHeightInput, 400, 800, 600);
    const waste = readClamped(wasteInput, 0, 30, 15);
    const apronWaste = readClamped(apronWasteInput, 0, 20, 10);
    const thickness = parseInt(thicknessSelect.value, 10) || 16;
    const ldsPrice = readClamped(ldsPriceInput, 0, 100000, 1500);
    const modules = Math.floor(readClamped(modulesInput, 1, 20, 6));
    const avgWidth = readClamped(avgWidthInput, 300, 1200, 600);
    const bodyHeight = readClamped(bodyHeightInput, 600, 900, 820);
    const bodyDepth = readClamped(bodyDepthInput, 400, 700, 560);
    const facadeMat = facadeMaterialSelect.value;
    const facadePrice = readClamped(facadePriceInput, 0, 500000, 8000);
    const doors = Math.floor(readClamped(doorsInput, 0, 40, 12));
    const doorH = readClamped(doorHInput, 200, 900, 720);
    const doorW = readClamped(doorWInput, 200, 800, 400);
    const topMat = topMaterialSelect.value;
    const topPrice = readClamped(topPriceInput, 0, 100000, 3500);
    const apronMat = apronMaterialSelect.value;
    const apronPrice = readClamped(apronPriceInput, 0, 100000, 2500);
    const hingePrice = readClamped(hingePriceInput, 0, 5000, 150);
    const runnerPrice = readClamped(runnerPriceInput, 0, 20000, 1500);
    const drawers = Math.floor(readClamped(drawersInput, 0, 20, 4));

    // Формулы:
    // Площадь ЛДСП одного модуля: 2 боковины + 2 горизонтали (верх/низ) + задняя стенка
    const sidePanel = 2 * bodyHeight * bodyDepth; // 2 боковины
    const topBottom = 2 * avgWidth * bodyDepth; // верх и низ
    const backPanel = bodyHeight * avgWidth; // задняя стенка
    const bodyAreaOneModule = (sidePanel + topBottom + backPanel) / 1000000; // в м²
    const bodyArea = bodyAreaOneModule * modules; // общая площадь всех модулей
    // Для проверки в консоли (удалишь потом):
    console.log("Площадь одного модуля:", bodyAreaOneModule, "м²");
    console.log("Общая площадь корпусов:", bodyArea, "м²");
    const bodyAreaWithWaste = bodyArea * (1 + waste / 100);
    const bodyCost = safeCeil(bodyAreaWithWaste) * ldsPrice;
    const facadeArea = (doorH * doorW * doors) / 1000000;
    const facadeCost = safeCeil(facadeArea) * facadePrice;
    const topLength = kitchenLength;
    const topCost = topLength * topPrice;
    const apronArea = (kitchenLength * 1000 * apronHeight) / 1000000;
    const apronAreaWithWaste = apronArea * (1 + apronWaste / 100);
    const apronCost = safeCeil(apronAreaWithWaste) * apronPrice;
    const hinges = doors * 2;
    const hingeCost = hinges * hingePrice;
    const runners = drawers;
    const runnerCost = runners * runnerPrice;
    const hardwareCost = hingeCost + runnerCost;
    const total = bodyCost + facadeCost + topCost + apronCost + hardwareCost;

    bodyAreaOutput.textContent = numberFormat2.format(bodyArea) + " м²";
    bodyCostOutput.textContent = moneyFormat.format(Math.round(bodyCost)) + " ₽";
    facadeAreaOutput.textContent = numberFormat2.format(facadeArea) + " м²";
    facadeCostOutput.textContent = moneyFormat.format(Math.round(facadeCost)) + " ₽";
    topLengthOutput.textContent = numberFormat2.format(topLength) + " пог.м";
    topCostOutput.textContent = moneyFormat.format(Math.round(topCost)) + " ₽";
    apronAreaOutput.textContent = numberFormat2.format(apronArea) + " м²";
    apronCostOutput.textContent = moneyFormat.format(Math.round(apronCost)) + " ₽";
    hingesCountOutput.textContent = numberFormat0.format(hinges) + " шт.";
    runnersCountOutput.textContent = numberFormat0.format(runners) + " компл.";
    hardwareCostOutput.textContent = moneyFormat.format(Math.round(hardwareCost)) + " ₽";
    totalCostOutput.textContent = moneyFormat.format(Math.round(total)) + " ₽";

    const facadeMatName = materialName(facadeMaterialSelect, "mdf-film");
    const topMatName = materialName(topMaterialSelect, "ldsp");
    const apronMatName = materialName(apronMaterialSelect, "tile");

    const detailRows = [
      {
        position: "Корпуса из ЛДСП " + thickness + " мм",
        material: "ЛДСП " + thickness + " мм",
        qty: bodyAreaWithWaste,
        unit: "м²",
        cost: bodyCost
      },
      {
        position: "Фасады",
        material: facadeMatName,
        qty: facadeArea,
        unit: "м²",
        cost: facadeCost
      },
      {
        position: "Столешница",
        material: topMatName,
        qty: topLength,
        unit: "пог.м",
        cost: topCost
      },
      {
        position: "Фартук",
        material: apronMatName,
        qty: apronAreaWithWaste,
        unit: "м²",
        cost: apronCost
      },
      {
        position: "Петли",
        material: "Петли",
        qty: hinges,
        unit: "шт.",
        cost: hingeCost
      },
      {
        position: "Направляющие",
        material: "Направляющие (комплект)",
        qty: runners,
        unit: "компл.",
        cost: runnerCost
      }
    ];

    renderDetails(detailRows);

    return {
      kitchenLength,
      apronHeight,
      waste,
      apronWaste,
      thickness,
      ldsPrice,
      modules,
      avgWidth,
      bodyHeight,
      bodyDepth,
      facadeMat,
      facadeMatName,
      facadePrice,
      doors,
      doorH,
      doorW,
      topMat,
      topMatName,
      topPrice,
      apronMat,
      apronMatName,
      apronPrice,
      hingePrice,
      runnerPrice,
      drawers,
      bodyArea,
      bodyAreaWithWaste,
      bodyCost,
      facadeArea,
      facadeCost,
      topLength,
      topCost,
      apronArea,
      apronAreaWithWaste,
      apronCost,
      hinges,
      hingeCost,
      runners,
      runnerCost,
      hardwareCost,
      total,
      detailRows
    };
  }

  function renderDetails(detailRows) {
    if (!detailsBody) {
      return;
    }

    const fragment = document.createDocumentFragment();
    detailRows.forEach((item) => {
      const tr = document.createElement("tr");
      tr.className = "detail-row";

      const cells = [
        item.position,
        item.material,
        numberFormat2.format(item.qty),
        item.unit,
        moneyFormat.format(Math.round(item.cost)) + " ₽"
      ];

      cells.forEach((text, index) => {
        const td = document.createElement("td");
        td.textContent = text;
        if (index >= 2) {
          td.style.textAlign = "right";
        }
        tr.appendChild(td);
      });

      fragment.appendChild(tr);
    });

    detailsBody.innerHTML = "";
    detailsBody.appendChild(fragment);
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
    lines.push("МастерРасчёт — смета: кухня");
    lines.push("Длина кухни: " + numberFormat2.format(result.kitchenLength) + " пог.м");
    lines.push("Высота фартука: " + numberFormat0.format(result.apronHeight) + " мм");
    lines.push("Запас на обрезки корпусов: " + numberFormat0.format(result.waste) + " %");
    lines.push("Запас на фартук: " + numberFormat0.format(result.apronWaste) + " %");
    lines.push("");
    lines.push("Позиции:");

    result.detailRows.forEach((item, index) => {
      lines.push(
        (index + 1) + ". " + item.position + " (" + item.material + ") — " +
        numberFormat2.format(item.qty) + " " + item.unit + ", " +
        moneyFormat.format(Math.round(item.cost)) + " ₽"
      );
    });

    lines.push("");
    lines.push("Итоги:");
    lines.push("Площадь корпусов ЛДСП: " + numberFormat2.format(result.bodyArea) + " м²");
    lines.push("Стоимость корпусов: " + moneyFormat.format(Math.round(result.bodyCost)) + " ₽");
    lines.push("Площадь фасадов: " + numberFormat2.format(result.facadeArea) + " м²");
    lines.push("Стоимость фасадов: " + moneyFormat.format(Math.round(result.facadeCost)) + " ₽");
    lines.push("Длина столешницы: " + numberFormat2.format(result.topLength) + " пог.м");
    lines.push("Стоимость столешницы: " + moneyFormat.format(Math.round(result.topCost)) + " ₽");
    lines.push("Площадь фартука: " + numberFormat2.format(result.apronArea) + " м²");
    lines.push("Стоимость фартука: " + moneyFormat.format(Math.round(result.apronCost)) + " ₽");
    lines.push("Петли: " + numberFormat0.format(result.hinges) + " шт.");
    lines.push("Направляющие: " + numberFormat0.format(result.runners) + " компл.");
    lines.push("Стоимость фурнитуры: " + moneyFormat.format(Math.round(result.hardwareCost)) + " ₽");
    lines.push("ИТОГО: " + moneyFormat.format(Math.round(result.total)) + " ₽");
    lines.push("");
    lines.push("Расчёт справочный. Для точной сметы необходим замер и проект.");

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

  // --- Состояние в URL ---------------------------------------------------
  // Компактная сериализация формы в параметры адресной строки.
  // Скалярные поля дают точное восстановление, массив modules — человекочитаемый
  // снимок модулей в формате ТЗ: [{"type":"base","w":600,"h":850,"d":600,...}]
  function buildUrlParams(result) {
    const params = new URLSearchParams();

    params.set("len", String(result.kitchenLength));
    params.set("ah", String(result.apronHeight));
    params.set("waste", String(result.waste));
    params.set("awaste", String(result.apronWaste));
    params.set("th", String(result.thickness));
    params.set("ldsp", String(result.ldsPrice));
    params.set("mod", String(result.modules));
    params.set("w", String(result.avgWidth));
    params.set("h", String(result.bodyHeight));
    params.set("d", String(result.bodyDepth));
    params.set("fm", result.facadeMat);
    params.set("fp", String(result.facadePrice));
    params.set("doors", String(result.doors));
    params.set("dh", String(result.doorH));
    params.set("dw", String(result.doorW));
    params.set("tm", result.topMat);
    params.set("tp", String(result.topPrice));
    params.set("am", result.apronMat);
    params.set("ap", String(result.apronPrice));
    params.set("hp", String(result.hingePrice));
    params.set("rp", String(result.runnerPrice));
    params.set("dr", String(result.drawers));
    params.set("total", String(Math.round(result.total)));

    // Снимок модулей: количество и параметры берутся из формы.
    const fittings = result.drawers > 0 ? "blum" : "standard";
    const modules = [];
    for (let i = 0; i < result.modules; i += 1) {
      modules.push({
        type: "base",
        w: result.avgWidth,
        h: result.bodyHeight,
        d: result.bodyDepth,
        facade: result.facadeMat,
        fittings: fittings
      });
    }
    params.set("modules", JSON.stringify(modules));

    return params;
  }

  // Обновление URL без перезагрузки страницы.
  function updateUrl() {
    if (!window.history || typeof window.history.replaceState !== "function") {
      return;
    }

    const query = buildUrlParams(calculate()).toString();
    const url = window.location.pathname + (query ? "?" + query : "") + window.location.hash;

    try {
      window.history.replaceState(null, "", url);
    } catch (error) {
      // Например, в file:// часть браузеров запрещает replaceState —
      // на работу калькулятора это не влияет.
    }
  }

  // Чтение параметров из URL. Возвращает null (параметров нет)
  // или { state } для applyState. Повреждённые значения игнорируются.
  function parseUrlState() {
    const params = new URLSearchParams(window.location.search);
    const hasParams = URL_KEYS.some((key) => params.has(key));

    if (!hasParams) {
      return null;
    }

    const state = {};

    // Скалярные поля.
    const numericFields = [
      ["kitchenLength", "len", 1, 10],
      ["apronHeight", "ah", 400, 800],
      ["waste", "waste", 0, 30],
      ["apronWaste", "awaste", 0, 20],
      ["ldsPrice", "ldsp", 0, 100000],
      ["modules", "mod", 1, 20],
      ["avgWidth", "w", 300, 1200],
      ["bodyHeight", "h", 600, 900],
      ["bodyDepth", "d", 400, 700],
      ["facadePrice", "fp", 0, 500000],
      ["doors", "doors", 0, 40],
      ["doorH", "dh", 200, 900],
      ["doorW", "dw", 200, 800],
      ["topPrice", "tp", 0, 100000],
      ["apronPrice", "ap", 0, 100000],
      ["hingePrice", "hp", 0, 5000],
      ["runnerPrice", "rp", 0, 20000],
      ["drawers", "dr", 0, 20]
    ];

    numericFields.forEach((field) => {
      const key = field[0];
      const param = field[1];
      if (params.has(param)) {
        const value = toNumber(params.get(param), NaN);
        if (Number.isFinite(value)) {
          state[key] = value;
        }
      }
    });

    const thickness = parseInt(params.get("th"), 10);
    if (Number.isFinite(thickness)) {
      state.thickness = thickness;
    }
    ["facadeMat", "topMat", "apronMat"].forEach((key) => {
      const param = key === "facadeMat" ? "fm" : (key === "topMat" ? "tm" : "am");
      if (params.has(param)) {
        state[key] = params.get(param);
      }
    });

    // Массив modules: используем как запасной источник, если скалярных полей нет.
    if (params.has("modules")) {
      let parsed = null;
      try {
        parsed = JSON.parse(params.get("modules"));
      } catch (error) {
        // Битый JSON просто игнорируем — страница не ломается.
      }

      if (Array.isArray(parsed) && parsed.length > 0) {
        const first = parsed[0];
        if (first && typeof first === "object") {
          if (state.modules === undefined) {
            state.modules = clamp(parsed.length, 1, 20);
          }
          if (state.avgWidth === undefined) {
            state.avgWidth = toNumber(first.w, NaN);
          }
          if (state.bodyHeight === undefined) {
            state.bodyHeight = toNumber(first.h, NaN);
          }
          if (state.bodyDepth === undefined) {
            state.bodyDepth = toNumber(first.d, NaN);
          }
          if (state.facadeMat === undefined && typeof first.facade === "string") {
            state.facadeMat = first.facade;
          }
        }
      }
    }

    return { state: state };
  }

  // --- Копирование ссылки на расчёт --------------------------------------

  function copyLink() {
    updateUrl();
    const url = window.location.href;

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url)
        .then(() => showToast("Ссылка скопирована!"))
        .catch(() => {
          const copied = fallbackCopy(url);
          showToast(copied ? "Ссылка скопирована!" : "Не удалось скопировать ссылку");
        });
      return;
    }

    const copied = fallbackCopy(url);
    showToast(copied ? "Ссылка скопирована!" : "Не удалось скопировать ссылку");
  }

  // --- Экспорт в PDF ------------------------------------------------------

  // Заполнение скрытого контейнера #kitchen-pdf-invoice данными расчёта.
  function fillKitchenPdfInvoice(result) {
    const invoice = document.getElementById("kitchen-pdf-invoice");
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

    document.getElementById("kitchen-pdf-company-value").textContent = company;
    document.getElementById("kitchen-pdf-date").textContent = date;
    document.getElementById("kitchen-pdf-params").textContent =
      "Длина " + numberFormat2.format(result.kitchenLength) + " пог.м · модулей " +
      numberFormat0.format(result.modules) + " шт. · " +
      numberFormat0.format(result.avgWidth) + "×" + numberFormat0.format(result.bodyHeight) +
      "×" + numberFormat0.format(result.bodyDepth) + " мм · ЛДСП " + result.thickness + " мм";

    // Таблица модулей. Данные выводятся только через textContent.
    const rowsBody = document.getElementById("kitchen-pdf-rows");
    rowsBody.innerHTML = "";

    const fittingsText = "Петли + направляющие";
    const modulesCostPerUnit = result.modules > 0
      ? (result.bodyCost + result.facadeCost + result.hardwareCost) / result.modules
      : 0;

    for (let i = 0; i < result.modules; i += 1) {
      const tr = document.createElement("tr");
      const cells = [
        { text: String(i + 1), num: true },
        { text: "Базовый модуль" },
        { text: numberFormat0.format(result.avgWidth), num: true },
        { text: numberFormat0.format(result.bodyHeight), num: true },
        { text: numberFormat0.format(result.bodyDepth), num: true },
        { text: result.facadeMatName },
        { text: fittingsText },
        { text: moneyFormat.format(Math.round(modulesCostPerUnit)) + " ₽", num: true }
      ];
      cells.forEach((cell) => {
        const td = document.createElement("td");
        td.textContent = cell.text;
        if (cell.num) td.className = "is-num";
        tr.appendChild(td);
      });
      rowsBody.appendChild(tr);
    }

    // Итоговый блок.
    const totalsBody = document.getElementById("kitchen-pdf-totals");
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

    addTotal("Стоимость корпусов (" + result.thickness + " мм ЛДСП)",
      moneyFormat.format(Math.round(result.bodyCost)) + " ₽");
    addTotal("Стоимость фасадов (" + result.facadeMatName + ")",
      moneyFormat.format(Math.round(result.facadeCost)) + " ₽");
    addTotal("Стоимость фурнитуры (петли " + numberFormat0.format(result.hinges) +
      " шт., направляющие " + numberFormat0.format(result.runners) + " компл.)",
      moneyFormat.format(Math.round(result.hardwareCost)) + " ₽");
    addTotal("Стоимость столешницы (" + result.topMatName + ")",
      moneyFormat.format(Math.round(result.topCost)) + " ₽");
    addTotal("Стоимость фартука (" + result.apronMatName + ")",
      moneyFormat.format(Math.round(result.apronCost)) + " ₽");
    addTotal("Общая сумма", moneyFormat.format(Math.round(result.total)) + " ₽", true);
  }

  // Генерация PDF через общий модуль assets/pdf-export.js:
  // смета собирается в новом окне и уходит в диалог печати («Сохранить как PDF»).
  function generatePDF() {
    if (typeof window.generateSmetaPDF !== "function") {
      alert("Модуль PDF не загружен. Проверьте подключение assets/pdf-export.js");
      return;
    }

    const result = calculate();
    const company = pdfCompanyInput && pdfCompanyInput.value.trim()
      ? pdfCompanyInput.value.trim()
      : "МастерРасчёт";

    // Таблица модулей: тип, ширина, высота, глубина, фасад, фурнитура, цена.
    const fittingsText = result.drawers > 0 ? "Петли + направляющие" : "Петли";
    const modulesCostPerUnit = result.modules > 0
      ? (result.bodyCost + result.facadeCost + result.hardwareCost) / result.modules
      : 0;

    const details = [];
    for (let i = 0; i < result.modules; i += 1) {
      details.push({
        cells: [
          String(i + 1),
          "Базовый модуль",
          numberFormat0.format(result.avgWidth),
          numberFormat0.format(result.bodyHeight),
          numberFormat0.format(result.bodyDepth),
          result.facadeMatName,
          fittingsText,
          moneyFormat.format(Math.round(modulesCostPerUnit)) + " ₽"
        ]
      });
    }

    const totals = [
      ["Длина кухни", numberFormat2.format(result.kitchenLength) + " пог.м"],
      ["Площадь корпусов ЛДСП", numberFormat2.format(result.bodyAreaWithWaste) + " м²"],
      ["Площадь фасадов (" + result.facadeMatName + ")", numberFormat2.format(result.facadeArea) + " м²"],
      ["Длина столешницы (" + result.topMatName + ")", numberFormat2.format(result.topLength) + " пог.м"],
      ["Площадь фартука (" + result.apronMatName + ")", numberFormat2.format(result.apronAreaWithWaste) + " м²"],
      ["Петли", numberFormat0.format(result.hinges) + " шт."],
      ["Направляющие", numberFormat0.format(result.runners) + " компл."],
      ["Стоимость корпусов", moneyFormat.format(Math.round(result.bodyCost)) + " ₽"],
      ["Стоимость фасадов", moneyFormat.format(Math.round(result.facadeCost)) + " ₽"],
      ["Стоимость столешницы", moneyFormat.format(Math.round(result.topCost)) + " ₽"],
      ["Стоимость фартука", moneyFormat.format(Math.round(result.apronCost)) + " ₽"],
      ["Стоимость фурнитуры", moneyFormat.format(Math.round(result.hardwareCost)) + " ₽"],
      ["ОБЩАЯ СТОИМОСТЬ", moneyFormat.format(Math.round(result.total)) + " ₽"]
    ];

    window.generateSmetaPDF({
      title: "Смета на кухню",
      masterName: company,
      date: new Date().toLocaleDateString("ru-RU"),
      columns: [
        "№",
        "Тип модуля",
        "Ширина, мм",
        "Высота, мм",
        "Глубина, мм",
        "Фасад",
        "Фурнитура",
        "Цена, ₽"
      ],
      details: details,
      totals: totals,
      filename: "smeta_kuhnya.pdf"
    });

    showToast("Окно печати сметы открыто");
  }

  // --- Печать / Word / Excel ---------------------------------------------

  // Печать: перед диалогом печати контейнер должен содержать актуальные данные.
  function printEstimate() {
    fillKitchenPdfInvoice(calculate());
    window.print();
  }

  // HTML-таблица сметы для вставки в Word.
  function buildEstimateHtmlTable(result) {
    const escapeHtml = (value) => String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    const rowsHtml = result.detailRows.map((item) => {
      return "<tr>" +
        "<td>" + escapeHtml(item.position) + "</td>" +
        "<td>" + escapeHtml(item.material) + "</td>" +
        "<td>" + escapeHtml(numberFormat2.format(item.qty)) + "</td>" +
        "<td>" + escapeHtml(item.unit) + "</td>" +
        "<td>" + escapeHtml(moneyFormat.format(Math.round(item.cost))) + " ₽</td>" +
        "</tr>";
    }).join("");

    return "<table border=\"1\" cellpadding=\"4\" cellspacing=\"0\">" +
      "<thead><tr><th>Позиция</th><th>Материал</th><th>Кол-во</th><th>Ед.</th><th>Стоимость</th></tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
      "<tfoot><tr><td colspan=\"4\">ИТОГО</td><td>" +
      escapeHtml(moneyFormat.format(Math.round(result.total))) + " ₽</td></tr></tfoot>" +
      "</table>";
  }

  function copyTableHtml(result) {
    const html = buildEstimateHtmlTable(result);
    const text = buildEstimateText(result);

    // Современный путь: ClipboardItem с text/html.
    if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
      try {
        const item = new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" })
        });
        navigator.clipboard.write([item])
          .then(() => showToast("Таблица скопирована — вставьте в Word"))
          .catch(() => copyTableHtmlFallback(html, text));
        return;
      } catch (error) {
        // ClipboardItem не поддерживается — используем fallback.
      }
    }

    copyTableHtmlFallback(html, text);
  }

  function copyTableHtmlFallback(html, text) {
    // Fallback: вставляем HTML во временный контейнер и копируем выделение.
    const holder = document.createElement("div");
    holder.innerHTML = html;
    holder.setAttribute("contenteditable", "true");
    holder.style.position = "fixed";
    holder.style.left = "-9999px";
    document.body.appendChild(holder);

    const range = document.createRange();
    range.selectNodeContents(holder);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    selection.removeAllRanges();
    document.body.removeChild(holder);

    if (!copied) {
      copied = fallbackCopy(text);
    }
    showToast(copied ? "Таблица скопирована — вставьте в Word" : "Не удалось скопировать таблицу");
  }

  // CSV с данными модулей и итогами. Разделитель «;» и BOM — для Excel в RU-локали.
  function downloadCsv() {
    const result = calculate();

    const csvEscape = (value) => {
      const text = String(value);
      return /[;"\n]/.test(text) ? "\"" + text.replace(/"/g, "\"\"") + "\"" : text;
    };

    const lines = [];
    lines.push(["Тип", "Ширина, мм", "Высота, мм", "Глубина, мм", "Фасад", "Фурнитура", "Цена, ₽"].join(";"));

    const fittings = result.drawers > 0 ? "blum" : "standard";
    const modulesCostPerUnit = result.modules > 0
      ? (result.bodyCost + result.facadeCost + result.hardwareCost) / result.modules
      : 0;

    for (let i = 0; i < result.modules; i += 1) {
      lines.push([
        "Базовый модуль",
        result.avgWidth,
        result.bodyHeight,
        result.bodyDepth,
        result.facadeMatName,
        fittings,
        Math.round(modulesCostPerUnit)
      ].map(csvEscape).join(";"));
    }

    lines.push("");
    lines.push(["Позиция", "Материал", "Кол-во", "Ед.", "Стоимость, ₽"].map(csvEscape).join(";"));
    result.detailRows.forEach((item) => {
      lines.push([
        item.position,
        item.material,
        numberFormat2.format(item.qty),
        item.unit,
        Math.round(item.cost)
      ].map(csvEscape).join(";"));
    });

    lines.push(["ИТОГО", "", "", "", Math.round(result.total)].map(csvEscape).join(";"));

    // BOM в начале — чтобы Excel корректно распознал кириллицу.
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;"
    });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = "smeta_kuhnya.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast("CSV-файл скачан");
  }

  function collectState() {
    return {
      version: 1,
      kitchenLength: readClamped(kitchenLengthInput, 1, 10, 3),
      apronHeight: readClamped(apronHeightInput, 400, 800, 600),
      waste: readClamped(wasteInput, 0, 30, 15),
      apronWaste: readClamped(apronWasteInput, 0, 20, 10),
      thickness: parseInt(thicknessSelect.value, 10) || 16,
      ldsPrice: readClamped(ldsPriceInput, 0, 100000, 1500),
      modules: Math.floor(readClamped(modulesInput, 1, 20, 6)),
      avgWidth: readClamped(avgWidthInput, 300, 1200, 600),
      bodyHeight: readClamped(bodyHeightInput, 600, 900, 820),
      bodyDepth: readClamped(bodyDepthInput, 400, 700, 560),
      facadeMat: facadeMaterialSelect.value,
      facadePrice: readClamped(facadePriceInput, 0, 500000, 8000),
      doors: Math.floor(readClamped(doorsInput, 0, 40, 12)),
      doorH: readClamped(doorHInput, 200, 900, 720),
      doorW: readClamped(doorWInput, 200, 800, 400),
      topMat: topMaterialSelect.value,
      topPrice: readClamped(topPriceInput, 0, 100000, 3500),
      apronMat: apronMaterialSelect.value,
      apronPrice: readClamped(apronPriceInput, 0, 100000, 2500),
      hingePrice: readClamped(hingePriceInput, 0, 5000, 150),
      runnerPrice: readClamped(runnerPriceInput, 0, 20000, 1500),
      drawers: Math.floor(readClamped(drawersInput, 0, 20, 4)),
      savedAt: new Date().toISOString()
    };
  }

  function saveEstimate() {
    const state = collectState();
    const payload = JSON.stringify(state);

    try {
      // Пишем в оба ключа: основной и совместимый.
      localStorage.setItem(STORAGE_KEY, payload);
      localStorage.setItem(STORAGE_KEY_ALT, payload);
      const time = new Date(state.savedAt).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
      saveStatus.textContent = "Смета сохранена в браузере: " + time;
      showToast("Смета сохранена");
    } catch (error) {
      saveStatus.textContent = "Не удалось сохранить: хранилище браузера недоступно.";
      showToast("Сохранение недоступно в этом браузере");
    }
  }

  function setNumberInput(input, value, min, max) {
    if (!input || !Number.isFinite(Number(value))) {
      return;
    }
    input.value = clamp(Number(value), min, max);
  }

  function applyState(state) {
    if (!state || typeof state !== "object") {
      return false;
    }

    setNumberInput(kitchenLengthInput, state.kitchenLength, 1, 10);
    setNumberInput(apronHeightInput, state.apronHeight, 400, 800);
    setNumberInput(wasteInput, state.waste, 0, 30);
    setNumberInput(apronWasteInput, state.apronWaste, 0, 20);
    setNumberInput(ldsPriceInput, state.ldsPrice, 0, 100000);
    setNumberInput(modulesInput, state.modules, 1, 20);
    setNumberInput(avgWidthInput, state.avgWidth, 300, 1200);
    setNumberInput(bodyHeightInput, state.bodyHeight, 600, 900);
    setNumberInput(bodyDepthInput, state.bodyDepth, 400, 700);
    setNumberInput(facadePriceInput, state.facadePrice, 0, 500000);
    setNumberInput(doorsInput, state.doors, 0, 40);
    setNumberInput(doorHInput, state.doorH, 200, 900);
    setNumberInput(doorWInput, state.doorW, 200, 800);
    setNumberInput(topPriceInput, state.topPrice, 0, 100000);
    setNumberInput(apronPriceInput, state.apronPrice, 0, 100000);
    setNumberInput(hingePriceInput, state.hingePrice, 0, 5000);
    setNumberInput(runnerPriceInput, state.runnerPrice, 0, 20000);
    setNumberInput(drawersInput, state.drawers, 0, 20);

    const thicknessValue = String(parseInt(state.thickness, 10) || 16);
    if (thicknessSelect.querySelector('option[value="' + thicknessValue + '"]')) {
      thicknessSelect.value = thicknessValue;
    }

    if (MATERIALS[state.facadeMat] && facadeMaterialSelect.querySelector('option[value="' + state.facadeMat + '"]')) {
      facadeMaterialSelect.value = state.facadeMat;
    }
    if (MATERIALS[state.topMat] && topMaterialSelect.querySelector('option[value="' + state.topMat + '"]')) {
      topMaterialSelect.value = state.topMat;
    }
    if (MATERIALS[state.apronMat] && apronMaterialSelect.querySelector('option[value="' + state.apronMat + '"]')) {
      apronMaterialSelect.value = state.apronMat;
    }

    calculate();
    return true;
  }

  function loadSavedEstimate() {
    let raw = null;

    try {
      // Приоритет у нового ключа, затем старое сохранение.
      raw = localStorage.getItem(STORAGE_KEY_ALT) || localStorage.getItem(STORAGE_KEY);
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

  function initialize() {
    if (!kitchenLengthInput || !detailsBody) {
      return;
    }

    // Любое изменение формы пересчитывает результат и обновляет URL.
    const syncAndRecalculate = () => {
      calculate();
      updateUrl();
    };

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
        syncAndRecalculate();
      }
    });

    document.addEventListener("change", (event) => {
      syncAndRecalculate();
    });

    document.addEventListener("focusout", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") {
        return;
      }
      clampInputToRange(input);
      syncAndRecalculate();
    });

    if (copyButton) {
      copyButton.addEventListener("click", copyEstimate);
    }
    if (saveButton) {
      saveButton.addEventListener("click", saveEstimate);
    }
    if (copyLinkButton) {
      copyLinkButton.addEventListener("click", copyLink);
    }
    if (pdfButton) {
      pdfButton.addEventListener("click", generatePDF);
    }
    if (copyTableButton) {
      copyTableButton.addEventListener("click", () => copyTableHtml(calculate()));
    }
    if (csvButton) {
      csvButton.addEventListener("click", downloadCsv);
    }
    if (printButton) {
      printButton.addEventListener("click", printEstimate);
    }

    // Приоритет: параметры URL > сохранённая смета > состояние по умолчанию.
    const urlState = parseUrlState();

    if (urlState) {
      applyState(urlState.state);
      updateUrl();
      return;
    }

    const restored = loadSavedEstimate();

    if (!restored) {
      calculate();
    }
  }

  initialize();
})();
