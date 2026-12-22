// Калькулятор полок (прогиб, полкодержатели) и стекла/зеркал.
(function () {
  "use strict";

  const SHELF_MATERIALS = {
    ldsp16: { name: "ЛДСП 16 мм", short: "ЛДСП", thickness: 16, modulus: 3000, density: 680, brittle: false },
    ldsp18: { name: "ЛДСП 18 мм", short: "ЛДСП", thickness: 18, modulus: 3000, density: 680, brittle: false },
    ldsp25: { name: "ЛДСП 25 мм", short: "ЛДСП", thickness: 25, modulus: 3000, density: 680, brittle: false },
    mdf16: { name: "МДФ 16 мм", short: "МДФ", thickness: 16, modulus: 3200, density: 750, brittle: false },
    fanera18: { name: "Фанера 18 мм", short: "Фанера", thickness: 18, modulus: 7000, density: 620, brittle: false },
    pine20: { name: "Массив сосны 20 мм", short: "Сосна", thickness: 20, modulus: 9000, density: 500, brittle: false },
    pine40: { name: "Массив сосны 40 мм", short: "Сосна", thickness: 40, modulus: 9000, density: 500, brittle: false },
    oak20: { name: "Массив дуба 20 мм", short: "Дуб", thickness: 20, modulus: 11000, density: 700, brittle: false },
    oak40: { name: "Массив дуба 40 мм", short: "Дуб", thickness: 40, modulus: 11000, density: 700, brittle: false },
    glass6: { name: "Стекло закалённое 6 мм", short: "Стекло", thickness: 6, modulus: 70000, density: 2500, brittle: true },
    glass8: { name: "Стекло закалённое 8 мм", short: "Стекло", thickness: 8, modulus: 70000, density: 2500, brittle: true }
  };

  const HOLDERS = {
    standard: { name: "Обычные «бочонки»" },
    locking: { name: "С фиксатором / усиленные" },
    suction: { name: "Для стекла с присоской" },
    concealed: { name: "Скрытые менсолодержатели" }
  };

  const GLASS_TYPES = {
    clear: { name: "Прозрачное", factor: 1 },
    satin: { name: "Матовое / сатинат", factor: 1.15 },
    tinted: { name: "Тонированное", factor: 1.2 },
    mirror: { name: "Зеркало серебро", factor: 1.3 }
  };

  const EDGE_TYPES = {
    grinding: { name: "Шлифовка" },
    polishing: { name: "Полировка" },
    facet: { name: "Фацет" }
  };

  const GRAVITY = 9.81;
  const GLASS_DENSITY = 2500;
  const HOLDERS_PER_SHELF = 4;
  const HOLDERS_RESERVE = 1.1;
  const NORM_DEFLECTION = 2; // мм
  const WARN_DEFLECTION = 4; // мм

  const mmFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const mmFormat1 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
  const areaFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const meterFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const weightFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const modeOptions = document.querySelectorAll("[data-mode-option]");
  const modeBlocks = document.querySelectorAll("[data-mode-block]");

  const spanInput = document.getElementById("span-length");
  const depthInput = document.getElementById("shelf-depth");
  const shelfCountInput = document.getElementById("shelf-count");
  const loadInput = document.getElementById("shelf-load");
  const materialSelect = document.getElementById("shelf-material");
  const materialHint = document.getElementById("material-hint");
  const holderSelect = document.getElementById("holder-type");

  const glassWidthInput = document.getElementById("glass-width");
  const glassHeightInput = document.getElementById("glass-height");
  const glassCountInput = document.getElementById("glass-count");
  const glassThicknessSelect = document.getElementById("glass-thickness");
  const glassTypeSelect = document.getElementById("glass-type");
  const edgeTypeSelect = document.getElementById("edge-type");
  const glassPriceInput = document.getElementById("glass-price");
  const edgePriceInput = document.getElementById("edge-price");

  const deflectionOutput = document.getElementById("deflection");
  const deflectNote = document.getElementById("deflect-note");
  const shelfStatusText = document.getElementById("shelf-status-text");
  const holdersTotalOutput = document.getElementById("holders-total");
  const holderNote = document.getElementById("holder-note");
  const maxSpanOutput = document.getElementById("max-span");
  const deflectMarker = document.getElementById("deflect-marker");

  const glassAreaOutput = document.getElementById("glass-area");
  const glassPerimeterOutput = document.getElementById("glass-perimeter");
  const glassEdgeNote = document.getElementById("glass-edge-note");
  const glassWeightOutput = document.getElementById("glass-weight");
  const glassMaterialCostOutput = document.getElementById("glass-material-cost");
  const glassMaterialNote = document.getElementById("glass-material-note");
  const glassEdgeCostOutput = document.getElementById("glass-edge-cost");
  const glassTotalCostOutput = document.getElementById("glass-total-cost");

  const statusOutput = document.getElementById("calc-status");
  const copyButton = document.getElementById("copy-estimate");
  const toast = document.getElementById("toast");

  const schemeShelf = document.getElementById("scheme-shelf");
  const schemeGlass = document.getElementById("scheme-glass");
  const shelfLoadGroup = document.getElementById("shelf-load-group");
  const shelfDeflected = document.getElementById("shelf-deflected");
  const shelfDeflectLine = document.getElementById("shelf-deflect-line");
  const shelfDeflectLabel = document.getElementById("shelf-deflect-label");
  const shelfSpanLabel = document.getElementById("shelf-span-label");
  const shelfMaterialLabel = document.getElementById("shelf-material-label");
  const shelfLoadLabel = document.getElementById("shelf-load-label");

  const glassPanel = document.getElementById("glass-panel");
  const glassEdge = document.getElementById("glass-edge");
  const glassCenterLabel = document.getElementById("glass-center-label");
  const glassTypeLabel = document.getElementById("glass-type-label");
  const glassWidthLabel = document.getElementById("glass-width-label");
  const glassHeightLabel = document.getElementById("glass-height-label");
  const glassPerimeterLabel = document.getElementById("glass-perimeter-label");

  let mode = "shelf";
  let toastTimer = null;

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

  function getShelfMaterial() {
    return SHELF_MATERIALS[materialSelect.value] || SHELF_MATERIALS.ldsp16;
  }

  function deflectionStatus(deflection) {
    if (deflection <= NORM_DEFLECTION) {
      return { key: "ok", text: "Отлично (прогиб в норме, до 2 мм)" };
    }
    if (deflection <= WARN_DEFLECTION) {
      return { key: "warn", text: "На грани (рекомендуется ребро жёсткости)" };
    }
    return { key: "danger", text: "Опасно (полка прогнётся, уменьшите пролёт или возьмите 25 мм)" };
  }

  function calculateShelf() {
    const span = readClamped(spanInput, 150, 2400, 800);
    const depth = readClamped(depthInput, 100, 1200, 280);
    const count = Math.floor(readClamped(shelfCountInput, 1, 50, 1));
    const loadKg = readClamped(loadInput, 0, 200, 10);
    const material = getShelfMaterial();

    const spanM = span / 1000;
    const depthM = depth / 1000;
    const thicknessM = material.thickness / 1000;

    const inertia = (depthM * Math.pow(thicknessM, 3)) / 12; // м⁴
    const modulusPa = material.modulus * 1e6; // Па
    const totalForce = loadKg * GRAVITY; // Н

    // Равномерно распределённая нагрузка по площади полки: q = W / L (Н/м)
    const linearLoad = spanM > 0 ? totalForce / spanM : 0;
    const deflectionM = inertia > 0 && modulusPa > 0
      ? (5 * linearLoad * Math.pow(spanM, 4)) / (384 * modulusPa * inertia)
      : 0;
    const deflection = deflectionM * 1000;

    // Максимальный пролёт при норме прогиба: f = 5·W·L³ / (384·E·I)
    let maxSpan = 0;
    if (totalForce > 0 && inertia > 0 && modulusPa > 0) {
      const numerator = (NORM_DEFLECTION / 1000) * 384 * modulusPa * inertia;
      const denominator = 5 * totalForce;
      maxSpan = Math.cbrt(numerator / denominator) * 1000;
    }

    const holders = Math.ceil(HOLDERS_PER_SHELF * count * HOLDERS_RESERVE);
    const holder = HOLDERS[holderSelect.value] || HOLDERS.standard;
    const status = deflectionStatus(deflection);

    const warnings = [];
    if (status.key === "danger") {
      warnings.push("Полка прогнётся: уменьшите пролёт, добавьте опору или возьмите толщину 25 мм.");
    } else if (status.key === "warn") {
      warnings.push("Прогиб близок к предельному: добавьте ребро жёсткости или среднюю опору.");
    }
    if (material.brittle) {
      warnings.push("Стеклянная полка: обязательны присоски/менсолы и опора по центру при пролёте более 600 мм.");
    }
    if (material.brittle && holderSelect.value !== "suction") {
      warnings.push("Для стекла выбран неподходящий тип полкодержателей — нужны с присоской.");
    }
    if (span > 900 && material.thickness < 25 && !material.brittle) {
      warnings.push("Пролёт больше 900 мм: для тонкой полки почти всегда требуется ребро жёсткости.");
    }

    deflectionOutput.textContent = mmFormat1.format(deflection) + " мм";
    deflectNote.textContent = material.short + " " + material.thickness + " мм · E " +
      intFormat.format(material.modulus) + " МПа";
    shelfStatusText.textContent = status.text;
    holdersTotalOutput.textContent = intFormat.format(holders) + " шт.";
    holderNote.textContent = holder.name + " · 4 на полку + 10 %";
    maxSpanOutput.textContent = maxSpan > 0 ? mmFormat.format(Math.floor(maxSpan)) + " мм" : "—";

    const markerPercent = clamp((deflection / 6) * 100, 0, 100);
    deflectMarker.style.left = markerPercent.toFixed(1) + "%";

    statusOutput.textContent = warnings.join(" ");
    statusOutput.classList.toggle("status--warn", warnings.length > 0);

    updateShelfScheme({ span, depth, loadKg, material, deflection });

    return {
      mode: "shelf",
      span,
      depth,
      count,
      loadKg,
      material,
      holder,
      deflection,
      status,
      holders,
      maxSpan,
      warnings
    };
  }

  function calculateGlass() {
    const width = readClamped(glassWidthInput, 50, 3000, 500);
    const height = readClamped(glassHeightInput, 50, 3000, 700);
    const count = Math.floor(readClamped(glassCountInput, 1, 100, 1));
    const thickness = readClamped(glassThicknessSelect, 4, 8, 5);
    const glassType = GLASS_TYPES[glassTypeSelect.value] || GLASS_TYPES.clear;
    const edgeType = EDGE_TYPES[edgeTypeSelect.value] || EDGE_TYPES.grinding;
    const pricePerSquare = readClamped(glassPriceInput, 0, 100000, 0);
    const pricePerMeter = readClamped(edgePriceInput, 0, 10000, 0);

    const areaOne = (width * height) / 1000000;
    const areaTotal = areaOne * count;
    const perimeterOne = (2 * (width + height)) / 1000;
    const perimeterTotal = perimeterOne * count;
    const weightTotal = areaTotal * (thickness / 1000) * GLASS_DENSITY;
    const materialCost = areaTotal * pricePerSquare * glassType.factor;
    const edgeCost = perimeterTotal * pricePerMeter;
    const totalCost = materialCost + edgeCost;

    const warnings = [];
    if (thickness <= 4 && areaOne > 1) {
      warnings.push("Лист 4 мм площадью больше 1 м²: нужна закалка или большая толщина.");
    }
    if (edgeTypeSelect.value === "facet" && thickness < 5) {
      warnings.push("Фацет при толщине 4 мм технологически ограничен — уточните у стекольщика.");
    }
    if (weightTotal > 40) {
      warnings.push("Общий вес стекла больше 40 кг: проверьте фурнитуру и крепление к стене.");
    }

    glassAreaOutput.textContent = areaFormat.format(areaTotal) + " м²";
    glassPerimeterOutput.textContent = meterFormat.format(perimeterTotal) + " м";
    glassEdgeNote.textContent = edgeType.name + " · " + meterFormat.format(perimeterOne) + " м на деталь";
    glassWeightOutput.textContent = weightFormat.format(weightTotal) + " кг";
    glassMaterialCostOutput.textContent = moneyFormat.format(Math.round(materialCost)) + " ₽";
    glassMaterialNote.textContent = glassType.name + " · коэффициент ×" +
      glassType.factor.toFixed(2).replace(".", ",");
    glassEdgeCostOutput.textContent = moneyFormat.format(Math.round(edgeCost)) + " ₽";
    glassTotalCostOutput.textContent = moneyFormat.format(Math.round(totalCost)) + " ₽";

    statusOutput.textContent = warnings.join(" ");
    statusOutput.classList.toggle("status--warn", warnings.length > 0);

    updateGlassScheme({ width, height, thickness, glassType, edgeType, perimeterTotal });

    return {
      mode: "glass",
      width,
      height,
      count,
      thickness,
      glassType,
      edgeType,
      pricePerSquare,
      pricePerMeter,
      areaOne,
      areaTotal,
      perimeterOne,
      perimeterTotal,
      weightTotal,
      materialCost,
      edgeCost,
      totalCost,
      warnings
    };
  }

  function updateShelfScheme(data) {
    const x1 = 80;
    const x2 = 640;
    const y = 134;
    const visual = Math.min(26, 2 + data.deflection * 4);

    shelfDeflected.setAttribute(
      "d",
      "M" + x1 + "," + y + " Q360," + (y + visual * 2) + " " + x2 + "," + y
    );

    shelfDeflectLine.setAttribute("y2", String(y + visual));
    shelfDeflectLabel.setAttribute("y", String(y + visual + 18));
    shelfDeflectLabel.textContent = "f = " + mmFormat1.format(data.deflection) + " мм";
    shelfSpanLabel.textContent = "пролёт " + mmFormat.format(data.span) + " мм";
    shelfMaterialLabel.textContent = data.material.name;
    shelfLoadLabel.textContent = "нагрузка " + mmFormat1.format(data.loadKg) + " кг · глубина " +
      mmFormat.format(data.depth) + " мм";

    const arrows = [];
    const arrowCount = 11;
    const step = (x2 - x1) / (arrowCount - 1);

    for (let index = 0; index < arrowCount; index += 1) {
      const x = x1 + step * index;
      arrows.push(
        '<line class="scheme-dim" x1="' + x.toFixed(1) + '" y1="56" x2="' + x.toFixed(1) + '" y2="112"></line>' +
        '<polygon class="scheme-dim-arrow" points="' +
        x.toFixed(1) + ',120 ' + (x - 3).toFixed(1) + ',110 ' + (x + 3).toFixed(1) + ',110"></polygon>'
      );
    }

    shelfLoadGroup.innerHTML = arrows.join("");
  }

  function updateGlassScheme(data) {
    const maxW = 240;
    const maxH = 220;
    const scale = Math.min(maxW / data.width, maxH / data.height);
    const widthPx = Math.max(24, data.width * scale);
    const heightPx = Math.max(24, data.height * scale);
    const x = 320 - widthPx / 2;
    const y = 40 + (maxH - heightPx) / 2;

    [glassPanel, glassEdge].forEach((rect) => {
      rect.setAttribute("x", x.toFixed(1));
      rect.setAttribute("y", y.toFixed(1));
      rect.setAttribute("width", widthPx.toFixed(1));
      rect.setAttribute("height", heightPx.toFixed(1));
    });

    glassEdge.setAttribute("stroke-width", data.edgeType.name === "Фацет" ? "6" : "4");

    glassCenterLabel.setAttribute("x", "320");
    glassCenterLabel.setAttribute("y", (y + heightPx / 2).toFixed(1));
    glassCenterLabel.textContent = mmFormat.format(data.width) + " × " + mmFormat.format(data.height) + " мм";

    glassTypeLabel.setAttribute("x", "320");
    glassTypeLabel.setAttribute("y", (y + heightPx / 2 + 20).toFixed(1));
    glassTypeLabel.textContent = data.glassType.name + ", " + mmFormat.format(data.thickness) + " мм";

    glassWidthLabel.setAttribute("x", "320");
    glassWidthLabel.setAttribute("y", (y + heightPx + 22).toFixed(1));
    glassWidthLabel.textContent = mmFormat.format(data.width) + " мм";

    glassHeightLabel.setAttribute("x", (x + widthPx + 22).toFixed(1));
    glassHeightLabel.setAttribute("y", (y + heightPx / 2).toFixed(1));
    glassHeightLabel.textContent = mmFormat.format(data.height) + " мм";
    glassHeightLabel.setAttribute(
      "transform",
      "rotate(-90 " + (x + widthPx + 22).toFixed(1) + " " + (y + heightPx / 2).toFixed(1) + ")"
    );

    glassPerimeterLabel.textContent = "кромка " + meterFormat.format(data.perimeterTotal) + " м · " +
      data.edgeType.name.toLowerCase();
  }

  function setMode(nextMode, shouldRecalculate) {
    mode = nextMode === "glass" ? "glass" : "shelf";

    modeOptions.forEach((option) => {
      const isActive = option.dataset.modeOption === mode;
      option.classList.toggle("is-active", isActive);
      const radio = option.querySelector("input");
      if (radio) {
        radio.checked = isActive;
      }
    });

    modeBlocks.forEach((block) => {
      block.hidden = block.dataset.modeBlock !== mode;
    });

    schemeShelf.hidden = mode !== "shelf";
    schemeGlass.hidden = mode !== "glass";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function calculate() {
    return mode === "glass" ? calculateGlass() : calculateShelf();
  }

  function buildReport(result) {
    const lines = [];
    lines.push("МастерРасчёт — " + (result.mode === "glass"
      ? "стекло и зеркала"
      : "полки и полкодержатели"));
    lines.push("");

    if (result.mode === "shelf") {
      lines.push("Материал: " + result.material.name);
      lines.push("Пролёт: " + mmFormat.format(result.span) + " мм, глубина: " +
        mmFormat.format(result.depth) + " мм");
      lines.push("Полок: " + intFormat.format(result.count) + " шт., нагрузка: " +
        mmFormat1.format(result.loadKg) + " кг на полку");
      lines.push("");
      lines.push("Прогиб: " + mmFormat1.format(result.deflection) + " мм");
      lines.push("Статус: " + result.status.text);
      lines.push("Максимальный пролёт при норме 2 мм: " +
        (result.maxSpan > 0 ? mmFormat.format(Math.floor(result.maxSpan)) + " мм" : "—"));
      lines.push("Полкодержатели: " + intFormat.format(result.holders) + " шт. (" +
        result.holder.name + ")");
    } else {
      lines.push("Тип: " + result.glassType.name + ", толщина " + mmFormat.format(result.thickness) + " мм");
      lines.push("Размер: " + mmFormat.format(result.width) + " × " + mmFormat.format(result.height) +
        " мм, количество: " + intFormat.format(result.count) + " шт.");
      lines.push("Обработка кромки: " + result.edgeType.name);
      lines.push("Цена: " + moneyFormat.format(result.pricePerSquare) + " ₽/м², кромка " +
        moneyFormat.format(result.pricePerMeter) + " ₽/пог. м");
      lines.push("");
      lines.push("Общая площадь: " + areaFormat.format(result.areaTotal) + " м²");
      lines.push("Периметр обработки: " + meterFormat.format(result.perimeterTotal) + " м");
      lines.push("Вес: " + weightFormat.format(result.weightTotal) + " кг");
      lines.push("Стоимость материала: " + moneyFormat.format(Math.round(result.materialCost)) + " ₽");
      lines.push("Стоимость обработки: " + moneyFormat.format(Math.round(result.edgeCost)) + " ₽");
      lines.push("Итого: " + moneyFormat.format(Math.round(result.totalCost)) + " ₽");
    }

    if (result.warnings.length) {
      lines.push("");
      lines.push("Внимание: " + result.warnings.join(" "));
    }

    lines.push("");
    lines.push("Расчёт справочный. Проверьте данные производителя перед заказом.");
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

  function copyReport() {
    const text = buildReport(calculate());

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("Расчёт скопирован в буфер обмена"))
        .catch(() => {
          const copied = fallbackCopy(text);
          showToast(copied ? "Расчёт скопирован" : "Не удалось скопировать расчёт");
        });
      return;
    }

    const copied = fallbackCopy(text);
    showToast(copied ? "Расчёт скопирован" : "Не удалось скопировать расчёт");
  }

  function syncMaterialHint() {
    const material = getShelfMaterial();
    materialHint.textContent = material.name + " — модуль упругости E ≈ " +
      intFormat.format(material.modulus) + " МПа.";

    if (material.brittle && holderSelect.value !== "suction") {
      holderSelect.value = "suction";
    }

    calculate();
  }

  function initialize() {
    if (!spanInput || !deflectionOutput) {
      return;
    }

    modeOptions.forEach((option) => {
      const radio = option.querySelector("input");
      if (radio) {
        radio.addEventListener("change", () => {
          if (radio.checked) {
            setMode(option.dataset.modeOption);
          }
        });
      }
    });

    materialSelect.addEventListener("change", syncMaterialHint);
    holderSelect.addEventListener("change", calculate);
    glassThicknessSelect.addEventListener("change", calculate);
    glassTypeSelect.addEventListener("change", calculate);
    edgeTypeSelect.addEventListener("change", calculate);

    document.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") {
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

    copyButton.addEventListener("click", copyReport);

    setMode("shelf", false);
    syncMaterialHint();
  }

  initialize();
})();
