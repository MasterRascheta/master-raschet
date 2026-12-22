// Калькулятор кухни: корпуса, фасады, столешница, фартук, фурнитура.
(function () {
  "use strict";

  const STORAGE_KEY = "masterraschet:kitchen:v1";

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

  function initialize() {
    if (!kitchenLengthInput || !detailsBody) {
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

    if (copyButton) {
      copyButton.addEventListener("click", copyEstimate);
    }
    if (saveButton) {
      saveButton.addEventListener("click", saveEstimate);
    }

    const restored = loadSavedEstimate();

    if (!restored) {
      calculate();
    }
  }

  initialize();
})();
