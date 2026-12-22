// Калькулятор веса фасада, количества петель и усилия газлифтов.
(function () {
  "use strict";

  const MATERIALS = {
    ldsp: { name: "ЛДСП", kind: "panel", density: 680 },
    mdf: { name: "МДФ", kind: "panel", density: 750 },
    pine: { name: "Массив сосны", kind: "panel", density: 500 },
    oak: { name: "Массив дуба/ясеня", kind: "panel", density: 700 },
    glass: { name: "Стекло 4 мм в рамке", kind: "glass", areaWeight: 10, framePerMeter: 0.35, thickness: 4 }
  };

  const GRAVITY = 9.81;
  const ARM_MM = 100; // приведённое плечо установки газлифта
  const SPRING_COUNT = 2;
  const SAFETY_MARGIN = 1.18; // запас 18 %
  const FORCE_SERIES = [60, 80, 100, 120, 150, 200];

  const areaFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const weightFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  const heightInput = document.getElementById("facade-height");
  const widthInput = document.getElementById("facade-width");
  const materialSelect = document.getElementById("material");
  const thicknessSelect = document.getElementById("thickness");
  const customThicknessField = document.getElementById("field-custom-thickness");
  const customThicknessInput = document.getElementById("custom-thickness");
  const handleWeightInput = document.getElementById("handle-weight");
  const countInput = document.getElementById("facade-count");

  const modeOptions = document.querySelectorAll("[data-mode-option]");
  const schemeSwing = document.getElementById("scheme-swing");
  const schemeFlap = document.getElementById("scheme-flap");

  const areaOutput = document.getElementById("facade-area");
  const weightOneOutput = document.getElementById("weight-one");
  const weightNote = document.getElementById("weight-note");
  const weightBatchOutput = document.getElementById("weight-batch");
  const hingesOneOutput = document.getElementById("hinges-one");
  const hingeNote = document.getElementById("hinge-note");
  const hingesTotalOutput = document.getElementById("hinges-total");
  const hingeLoadNote = document.getElementById("hinge-load-note");
  const forceOneOutput = document.getElementById("force-one");
  const forcePairOutput = document.getElementById("force-pair");
  const gasliftNote = document.getElementById("gaslift-note");
  const forceOptions = document.getElementById("force-options");

  const statusOutput = document.getElementById("calc-status");
  const copyButton = document.getElementById("copy-estimate");
  const toast = document.getElementById("toast");

  const swingHingesGroup = document.getElementById("swing-hinges");
  const swingHeightLabel = document.getElementById("swing-height-label");
  const swingWidthLabel = document.getElementById("swing-width-label");
  const swingCountLabel = document.getElementById("swing-count-label");
  const flapHeightLabel = document.getElementById("flap-height-label");
  const flapForceLabel = document.getElementById("flap-force-label");

  let mode = "swing";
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

  function getMaterial() {
    return MATERIALS[materialSelect.value] || MATERIALS.ldsp;
  }

  function getThickness(material) {
    if (material.kind === "glass") {
      return material.thickness;
    }
    if (thicknessSelect.value === "custom") {
      return readClamped(customThicknessInput, 4, 60, 16);
    }
    return readClamped(thicknessSelect, 4, 60, 16);
  }

  function hingesByHeight(height) {
    if (height <= 1000) return 2;
    if (height <= 1600) return 3;
    if (height <= 2100) return 4;
    return 5;
  }

  function hingesByWeight(weight) {
    if (weight <= 6) return 2;
    if (weight <= 12) return 3;
    if (weight <= 18) return 4;
    return 5;
  }

  function hingePositions(height, count) {
    if (count <= 1) {
      return [height / 2];
    }

    // Отступ первой и последней чашки от верха/низа фасада: стандарт 80–100 мм.
    const offset = clamp(Math.round(height * 0.2), 80, 100);

    if (height < offset * 2 + 20) {
      const step = height / (count + 1);
      return Array.from({ length: count }, (_, index) => step * (index + 1));
    }

    const step = (height - 2 * offset) / (count - 1);
    return Array.from({ length: count }, (_, index) => {
      if (index === 0) return offset;
      if (index === count - 1) return height - offset;
      return offset + step * index;
    });
  }

  function pickForce(required) {
    const found = FORCE_SERIES.find((force) => force >= required);
    return found || FORCE_SERIES[FORCE_SERIES.length - 1];
  }

  function calculate() {
    const height = readClamped(heightInput, 100, 3000, 720);
    const width = readClamped(widthInput, 100, 2000, 450);
    const material = getMaterial();
    const thickness = getThickness(material);
    const handleKg = readClamped(handleWeightInput, 0, 5000, 0) / 1000;
    const count = Math.floor(readClamped(countInput, 1, 100, 1));

    const area = (height * width) / 1000000;
    let panelWeight = 0;
    let weightSource = "";

    if (material.kind === "glass") {
      const perimeter = (2 * (height + width)) / 1000;
      panelWeight = area * material.areaWeight + perimeter * material.framePerMeter;
      weightSource = "стекло 4 мм + рамка";
    } else {
      panelWeight = area * (thickness / 1000) * material.density;
      weightSource = material.name + " · " + intFormat.format(thickness) + " мм";
    }

    const facadeWeight = panelWeight + handleKg;
    const batchWeight = facadeWeight * count;

    const warnings = [];

    // Петли
    const byHeight = hingesByHeight(height);
    const byWeight = hingesByWeight(facadeWeight);
    const hinges = Math.max(byHeight, byWeight);
    const hingesTotal = hinges * count;
    const loadPerHinge = hinges > 0 ? facadeWeight / hinges : 0;

    if (byWeight > byHeight) {
      warnings.push("Количество петель увеличено из-за веса фасада (" + weightFormat.format(facadeWeight) + " кг).");
    }
    if (facadeWeight > 18) {
      warnings.push("Вес фасада больше 18 кг — нужны усиленные петли и проверка по паспорту фурнитуры.");
    }

    // Газлифты
    const baseForce = (facadeWeight * GRAVITY * (height / 2)) / (ARM_MM * SPRING_COUNT);
    const requiredForce = baseForce * SAFETY_MARGIN;
    const springForce = pickForce(requiredForce);
    const pairTotal = springForce * SPRING_COUNT;

    if (requiredForce > FORCE_SERIES[FORCE_SERIES.length - 1]) {
      warnings.push("Расчётное усилие выше 200 Н на газлифт: нужна другая кинематика или три опоры.");
    }
    if (facadeWeight < 1.5) {
      warnings.push("Лёгкий фасад: минимальные 60 Н могут быть слишком сильными — проверьте закрывание.");
    }

    // Вывод
    areaOutput.textContent = areaFormat.format(area) + " м²";
    weightOneOutput.textContent = weightFormat.format(facadeWeight) + " кг";
    weightNote.textContent = "панель " + weightFormat.format(panelWeight) + " кг + ручка " +
      weightFormat.format(handleKg) + " кг";
    weightBatchOutput.textContent = weightFormat.format(batchWeight) + " кг";

    hingesOneOutput.textContent = intFormat.format(hinges) + " шт.";
    hingeNote.textContent = byWeight > byHeight ? "по весу фасада" : "по высоте фасада";
    hingesTotalOutput.textContent = intFormat.format(hingesTotal) + " шт.";
    hingeLoadNote.textContent = "нагрузка на петлю ≈ " + weightFormat.format(loadPerHinge) + " кг";

    forceOneOutput.textContent = intFormat.format(Math.ceil(requiredForce)) + " Н";
    forcePairOutput.textContent = "2 × " + intFormat.format(springForce) + " Н";
    gasliftNote.textContent = "суммарно " + intFormat.format(pairTotal) + " Н на фасад";

    forceOptions.querySelectorAll("[data-force]").forEach((item) => {
      item.classList.toggle("recommend__item--active", Number(item.dataset.force) === springForce);
    });

    statusOutput.textContent = warnings.join(" ");
    statusOutput.classList.toggle("status--warn", warnings.length > 0);

    updateSwingScheme(height, width, hinges, hingePositions(height, hinges));
    updateFlapScheme(height, requiredForce);

    return {
      mode,
      height,
      width,
      material,
      thickness,
      handleKg,
      count,
      area,
      panelWeight,
      weightSource,
      facadeWeight,
      batchWeight,
      hinges,
      hingesTotal,
      loadPerHinge,
      baseForce,
      requiredForce,
      springForce,
      pairTotal,
      warnings
    };
  }

  function updateSwingScheme(height, width, hinges, positions) {
    const facadeY = 30;
    const facadeH = 300;
    const scale = facadeH / Math.max(height, 1);

    const parts = positions.map((position) => {
      const y = facadeY + position * scale;
      return (
        // Чашка петли Ø35 мм (условный размер) + саморезы щеки петли.
        '<circle class="scheme-hole--cup" cx="165" cy="' + y.toFixed(1) + '" r="12"></circle>' +
        '<line class="scheme-screw" x1="161.5" y1="' + (y - 16).toFixed(1) +
        '" x2="168.5" y2="' + (y - 16).toFixed(1) + '"></line>' +
        '<line class="scheme-screw" x1="165" y1="' + (y - 19.5).toFixed(1) +
        '" x2="165" y2="' + (y - 12.5).toFixed(1) + '"></line>' +
        '<line class="scheme-screw" x1="161.5" y1="' + (y + 16).toFixed(1) +
        '" x2="168.5" y2="' + (y + 16).toFixed(1) + '"></line>' +
        '<line class="scheme-screw" x1="165" y1="' + (y + 12.5).toFixed(1) +
        '" x2="165" y2="' + (y + 19.5).toFixed(1) + '"></line>' +
        '<line class="scheme-hinge-line" x1="165" y1="' + y.toFixed(1) +
        '" x2="246" y2="' + y.toFixed(1) + '"></line>' +
        '<circle class="scheme-hinge" cx="165" cy="' + y.toFixed(1) + '" r="8"></circle>' +
        '<circle class="scheme-hinge-dot" cx="165" cy="' + y.toFixed(1) + '" r="3"></circle>' +
        '<text class="scheme-text scheme-text--muted" x="252" y="' + (y + 4).toFixed(1) + '">' +
        intFormat.format(Math.round(position)) + " мм</text>"
      );
    });

    swingHingesGroup.innerHTML = parts.join("");
    swingHeightLabel.textContent = intFormat.format(height) + " мм";
    swingWidthLabel.textContent = intFormat.format(width) + " мм";
    swingCountLabel.textContent = "Петель на дверь: " + intFormat.format(hinges) + " шт.";
  }

  function updateFlapScheme(height, requiredForce) {
    flapHeightLabel.textContent = intFormat.format(height) + " мм";
    flapForceLabel.textContent = "F ≈ " + intFormat.format(Math.ceil(requiredForce)) + " Н";
  }

  function setMode(nextMode, shouldRecalculate) {
    mode = nextMode === "flap" ? "flap" : "swing";

    modeOptions.forEach((option) => {
      const isActive = option.dataset.modeOption === mode;
      option.classList.toggle("is-active", isActive);
      const radio = option.querySelector("input");
      if (radio) {
        radio.checked = isActive;
      }
    });

    document.querySelectorAll("[data-mode-block]").forEach((element) => {
      element.hidden = element.dataset.modeBlock !== mode;
    });

    schemeSwing.hidden = mode !== "swing";
    schemeFlap.hidden = mode !== "flap";

    if (shouldRecalculate !== false) {
      calculate();
    }
  }

  function buildReport(result) {
    const lines = [];
    lines.push("МастерРасчёт — расчёт фасада и фурнитуры");
    lines.push("Режим: " + (result.mode === "flap" ? "откидной фасад вверх (газлифты)" : "распашной фасад (петли)"));
    lines.push("Фасад: " + intFormat.format(result.height) + " × " + intFormat.format(result.width) + " мм");
    lines.push("Материал: " + result.weightSource + ", толщина " + intFormat.format(result.thickness) + " мм");
    lines.push("Ручка: " + intFormat.format(result.handleKg * 1000) + " г, фасадов: " + intFormat.format(result.count) + " шт.");
    lines.push("");
    lines.push("Площадь фасада: " + areaFormat.format(result.area) + " м²");
    lines.push("Вес 1 фасада: " + weightFormat.format(result.facadeWeight) + " кг");
    lines.push("Вес партии: " + weightFormat.format(result.batchWeight) + " кг");
    lines.push("");

    if (result.mode === "swing") {
      const positions = hingePositions(result.height, result.hinges);
      lines.push("Петель на 1 дверь: " + intFormat.format(result.hinges) + " шт.");
      lines.push("Всего петель на партию: " + intFormat.format(result.hingesTotal) + " шт.");
      lines.push("Нагрузка на петлю: " + weightFormat.format(result.loadPerHinge) + " кг");
      lines.push("Разметка чашек от верхнего края: " +
        positions.map((position) => intFormat.format(Math.round(position)) + " мм").join(", "));
      lines.push("Фрезеровка чашки: Ø35 мм, глубина 12,5 мм, центр 21,5–22,5 мм от края фасада.");
    } else {
      lines.push("Расчётное усилие на 1 газлифт: " + intFormat.format(Math.ceil(result.requiredForce)) + " Н");
      lines.push("Рекомендуемая пара: 2 × " + intFormat.format(result.springForce) + " Н");
      lines.push("Суммарное усилие на фасад: " + intFormat.format(result.pairTotal) + " Н");
    }

    if (result.warnings.length) {
      lines.push("");
      lines.push("Внимание: " + result.warnings.join(" "));
    }

    lines.push("");
    lines.push("Расчёт справочный. Проверьте данные фурнитуры по каталогу производителя.");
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

  function syncMaterialFields() {
    const material = getMaterial();
    const isGlass = material.kind === "glass";

    thicknessSelect.disabled = isGlass;
    customThicknessField.hidden = isGlass || thicknessSelect.value !== "custom";

    calculate();
  }

  function initialize() {
    if (!heightInput || !areaOutput) {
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

    materialSelect.addEventListener("change", syncMaterialFields);
    thicknessSelect.addEventListener("change", () => {
      customThicknessField.hidden = thicknessSelect.value !== "custom";
      calculate();
    });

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

    customThicknessField.hidden = thicknessSelect.value !== "custom";
    setMode("swing", false);
    calculate();
  }

  initialize();
})();
