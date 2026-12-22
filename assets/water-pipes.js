// Калькулятор водоснабжения и труб (ППР / сшитый полиэтилен).
(function () {
  "use strict";

  const intFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
  const volumeFormat = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  });

  const coldInput = document.getElementById("cold-length");
  const hotInput = document.getElementById("hot-length");
  const sinksInput = document.getElementById("sinks");
  const showersInput = document.getElementById("showers");
  const toiletsInput = document.getElementById("toilets");
  const washersInput = document.getElementById("washers");
  const boilersInput = document.getElementById("boilers");
  const diameterSelect = document.getElementById("pipe-diameter");
  const wiringSelect = document.getElementById("wiring-type");
  const reserveInput = document.getElementById("reserve-percent");

  const coldOutput = document.getElementById("cold-total");
  const hotOutput = document.getElementById("hot-total");
  const pipeOutput = document.getElementById("pipe-total");
  const volumeOutput = document.getElementById("water-volume");
  const socketsOutput = document.getElementById("sockets-total");
  const fittingsOutput = document.getElementById("fittings-total");
  const recommendationOutput = document.getElementById("pipe-recommendation");

  const tableBody = document.getElementById("fittings-body");
  const tableTotal = document.getElementById("fittings-foot-total");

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

  // Объём воды в 1 метре трубы, л: π/4 × d² (внутренний диаметр в мм).
  function pipeVolumePerMeter(diameterMm) {
    const inner = diameterMm === 20 ? 13.2 : diameterMm === 25 ? 16.6 : 21.2;
    return Math.PI / 4 * inner * inner / 1000;
  }

  function calculate() {
    const coldLength = readClamped(coldInput, 0, 500, 24);
    const hotLength = readClamped(hotInput, 0, 500, 18);
    const sinks = Math.floor(readClamped(sinksInput, 0, 50, 2));
    const showers = Math.floor(readClamped(showersInput, 0, 50, 1));
    const toilets = Math.floor(readClamped(toiletsInput, 0, 50, 1));
    const washers = Math.floor(readClamped(washersInput, 0, 50, 1));
    const boilers = Math.floor(readClamped(boilersInput, 0, 50, 1));
    const diameter = parseInt(diameterSelect.value, 10);
    const wiring = wiringSelect.value;
    const reserve = readClamped(reserveInput, 0, 50, 10);

    const reserveFactor = 1 + reserve / 100;
    const coldWithReserve = coldLength * reserveFactor;
    const hotWithReserve = hotLength * reserveFactor;
    const totalLength = coldWithReserve + hotWithReserve;

    const points = sinks + showers + toilets + washers + boilers;
    const manifold = wiring === "manifold";

    // Водорозетки для смесителей: парой на точку, шаг 150 мм.
    const sockets = 2 * (sinks + showers);

    // Углы: на точку два поворота, плюс два на ввод в помещение для тройниковой схемы.
    const angles90 = manifold ? 2 * points : 2 * points + 2;

    // Углы 45° на плавные отводы к точкам.
    const angles45 = Math.ceil(points / 2);

    // Тройники только для тройниковой разводки.
    const tees = manifold ? 0 : points;

    // Муфты: одна на каждые 10 м магистрали плюс стыки к бойлерам.
    const couplings = Math.ceil(totalLength / 10) + boilers * 2;

    const fittingsTotal = sockets + angles90 + angles45 + tees + couplings;
    const waterVolume = totalLength * pipeVolumePerMeter(diameter);

    const rows = [
      {
        name: "Водорозетки для смесителей",
        note: "Пары ХВС/ГВС с шагом 150 мм",
        count: sockets
      },
      {
        name: "Уголки 90°",
        note: manifold ? "По два на точку коллекторной разводки" : "Повороты магистралей и ввод в помещение",
        count: angles90
      },
      {
        name: "Уголки 45°",
        note: "Плавные отводы к точкам водоразбора",
        count: angles45
      },
      {
        name: "Тройники",
        note: manifold ? "Не нужны при коллекторной разводке" : "Разветвления на точки",
        count: tees
      },
      {
        name: "Муфты и соединения",
        note: "Стыки магистралей и подводки бойлеров",
        count: couplings
      }
    ];

    tableBody.innerHTML = rows.map((row) => (
      "<tr>" +
        "<td>" + row.name + "</td>" +
        '<td class="fasteners-note">' + row.note + "</td>" +
        '<td class="fasteners-num fasteners-num--strong">' + intFormat.format(row.count) + " шт.</td>" +
      "</tr>"
    )).join("");

    tableTotal.textContent = intFormat.format(fittingsTotal) + " шт.";

    coldOutput.textContent = decimalFormat.format(coldWithReserve) + " м";
    hotOutput.textContent = decimalFormat.format(hotWithReserve) + " м";
    pipeOutput.textContent = decimalFormat.format(totalLength) + " м";
    volumeOutput.textContent = volumeFormat.format(waterVolume) + " л";
    socketsOutput.textContent = intFormat.format(sockets) + " шт.";
    fittingsOutput.textContent = intFormat.format(fittingsTotal) + " шт.";

    let riser = "20 мм";
    if (points > 6) {
      riser = "32 мм";
    } else if (points >= 4) {
      riser = "25 мм";
    }

    const collector = points + 1;
    let recommendation;
    if (manifold) {
      recommendation = "Точек водоразбора: " + points +
        ". Рекомендация: стояк " + riser + ", коллектор на " + collector +
        " выходов (запасной выход включён), магистраль к точкам " + riser + ".";
    } else {
      recommendation = "Точек водоразбора: " + points +
        ". Рекомендация: стояк и магистраль " + riser +
        ", отводы к точкам " + (diameter >= 25 ? riser : "20 мм") + ".";
    }
    recommendationOutput.textContent = recommendation;

    lastResult = {
      coldLength,
      hotLength,
      sinks,
      showers,
      toilets,
      washers,
      boilers,
      diameter,
      wiring,
      reserve,
      coldWithReserve,
      hotWithReserve,
      totalLength,
      waterVolume,
      sockets,
      angles90,
      angles45,
      tees,
      couplings,
      fittingsTotal,
      points,
      riser,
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
    const lines = [];
    lines.push("МастерРасчёт — расчёт водоснабжения и труб");
    lines.push("Длина ХВС: " + decimalFormat.format(result.coldLength) + " м");
    lines.push("Длина ГВС: " + decimalFormat.format(result.hotLength) + " м");
    lines.push("Точки: раковины " + result.sinks + ", душевые " + result.showers +
      ", унитазы " + result.toilets + ", стиральные машины " + result.washers +
      ", бойлеры " + result.boilers);
    lines.push("Труба: " + result.diameter + " мм, " +
      (result.wiring === "manifold" ? "коллекторная разводка" : "тройниковая разводка") +
      ", запас " + intFormat.format(result.reserve) + " %");
    lines.push("");
    lines.push("Труба ХВС с запасом: " + decimalFormat.format(result.coldWithReserve) + " м");
    lines.push("Труба ГВС с запасом: " + decimalFormat.format(result.hotWithReserve) + " м");
    lines.push("Всего трубы: " + decimalFormat.format(result.totalLength) + " м");
    lines.push("Объём воды в трубах: " + volumeFormat.format(result.waterVolume) + " л");
    lines.push("");
    lines.push("Фитинги:");
    lines.push("Водорозетки для смесителей (шаг 150 мм): " + result.sockets + " шт.");
    lines.push("Уголки 90°: " + result.angles90 + " шт.");
    lines.push("Уголки 45°: " + result.angles45 + " шт.");
    lines.push("Тройники: " + result.tees + " шт.");
    lines.push("Муфты и соединения: " + result.couplings + " шт.");
    lines.push("Всего фитингов: " + result.fittingsTotal + " шт.");
    lines.push("");
    lines.push(result.recommendation);
    lines.push("Расчёт справочный. Проверьте схему разводки и диаметр стояка по проекту.");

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
      if (event.target instanceof HTMLSelectElement ||
        event.target === coldInput || event.target === hotInput) {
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
