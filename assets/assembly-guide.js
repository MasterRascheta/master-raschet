/*
 * МастерРасчёт — общий модуль «Пошаговая инструкция по сборке изделия».
 * Генерирует живой чек-лист сборки корпуса по введённым размерам,
 * количеству полок/ящиков, типу фасадов и выбранному крепежу.
 * Блок отдаёт данные для экспорта через data-атрибуты (см. export-estimate.js).
 */
(function () {
  "use strict";

  // Названия вариантов крепежа корпуса.
  var TIE_NAMES = {
    "confirmat-dowel": "конфирмат 7×50 + шкант 8×30 мм",
    "minifix-dowel": "эксцентриковая стяжка минификс Ø15 + шкант 8×30 мм",
    "confirmat-only": "только конфирмат 7×50 мм",
    "confirmat": "конфирмат 7×50 мм",
    "minifix": "минификс Ø15",
    "mixed": "конфирмат 7×50 + шкант 8×30 мм"
  };

  var FACADE_TYPE_NAMES = {
    swing: "распашные на петлях",
    push: "откидные push-open",
    none: "без фасадов"
  };

  // Нормы сборки: 8 стяжек на корпусный узел (боковины с горизонтальями).
  var JOINTS_PER_MODULE = 8;

  function toInt(value, fallback) {
    var parsed = parseInt(value, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  }

  function normalizeConfig(raw) {
    var config = raw || {};
    var tie = TIE_NAMES[config.tie] ? config.tie : "confirmat-dowel";

    return {
      modules: Math.max(1, toInt(config.modules, 1)),
      thickness: toInt(config.thickness, 16) >= 18 ? 18 : 16,
      tie: tie,
      shelves: toInt(config.shelves, 0),
      drawers: toInt(config.drawers, 0),
      facades: toInt(config.facades, 0),
      facadeType: FACADE_TYPE_NAMES[config.facadeType] ? config.facadeType : "swing",
      removableShelves: toInt(config.removableShelves, 0),
      back: config.back === "screws" ? "screws" : "groove"
    };
  }

  // Расчёт количества отверстий и крепежа для чек-листа.
  function buildNumbers(config) {
    var hasDowels = config.tie === "confirmat-dowel" ||
      config.tie === "minifix-dowel" ||
      config.tie === "mixed";
    var isMinifix = config.tie === "minifix-dowel" || config.tie === "minifix";
    var isConfirmat = !isMinifix;

    // Отступ отверстия в пласти стоевой от торца: 8 мм при плите 16, 9 мм при 18.
    var endOff = config.thickness >= 18 ? 9 : 8;
    // Глубина глухого отверстия под шкант (ограничитель глубины свёрла Ø8).
    var depthStop = config.thickness >= 18 ? 16 : 14;

    var bodyTies = JOINTS_PER_MODULE * config.modules;
    var sideHoles = bodyTies; // Ø7 с зенковкой или Ø15 под эксцентрик
    var sideDowels = hasDowels ? bodyTies : 0; // глухие Ø8×14 в пласти
    var endHoles = bodyTies; // Ø5×40 под конфирмат / под болты минификса
    var endDowels = hasDowels ? bodyTies : 0; // глухие Ø8×16 в торце

    var shelfEuroHoles = config.shelves * 4; // по 4 евровинта на жёсткую полку
    var cupHoles = config.facadeType === "swing" ? config.facades * 2 : 0;
    var runnerMarks = config.drawers * 4; // по 2 точки на каждую боковину ящика

    var totalHoles = sideHoles + sideDowels + endHoles + endDowels +
      shelfEuroHoles + cupHoles + runnerMarks;

    return {
      hasDowels: hasDowels,
      isMinifix: isMinifix,
      isConfirmat: isConfirmat,
      endOff: endOff,
      depthStop: depthStop,
      bodyTies: bodyTies,
      sideHoles: sideHoles,
      sideDowels: sideDowels,
      endHoles: endHoles,
      endDowels: endDowels,
      shelfEuroHoles: shelfEuroHoles,
      cupHoles: cupHoles,
      runnerMarks: runnerMarks,
      totalHoles: totalHoles
    };
  }

  // Генерация этапов чек-листа: массив { title, items: [текст...] }.
  function buildStages(config, num) {
    var stages = [];

    /* ---------- Этап 1. Подготовка и сверловка ---------- */

    var stage1 = [];
    stage1.push("Подготовьте рабочее место и инструмент: шуруповёрт/дрель, рулетка, угольник, " +
      "шаг 32 мм или кондуктор, струбцины, клей ПВА, молоток.");

    stage1.push("Свёрло Ø5 мм — глухие отверстия Ø5×11 под евровинты Ø6.3×13" +
      (num.isConfirmat ? " и сквозные Ø5×40 под конфирмат 7×50" : "") + ".");
    if (num.isConfirmat) {
      stage1.push("Свёрло Ø7 мм с зенкером — отверстия под шляпку конфирмата в пласти стоек.");
    }
    if (num.hasDowels) {
      stage1.push("Свёрло Ø8 мм с ограничителем глубины " + num.depthStop +
        " мм — глухие отверстия под шканты Ø8×30 мм.");
    }
    if (num.isMinifix) {
      stage1.push("Свёрло/фреза Ø15 мм — гнёзда эксцентриков минификса в пласти стоек.");
    }
    if (config.facadeType === "swing") {
      stage1.push("Фреза Форстнера Ø35 мм, глубина 12,5 мм — чашки петель на фасадах.");
    }

    stage1.push("Пласти стоек: " + num.sideHoles + " отв. " +
      (num.isMinifix ? "Ø15 под эксцентрики минификса" : "Ø7 с зенковкой под конфирмат") +
      (num.hasDowels ? " + " + num.sideDowels + " глухих Ø8×14 под шканты" : "") +
      "; отступ от торца " + num.endOff + " мм (плита " + config.thickness + " мм), система 32 мм.");

    stage1.push("Торцы горизонталей (дно, крышка, полки, царги): " + num.endHoles +
      " отв. " +
      (num.isMinifix ? "Ø8 под шток минификса" : "Ø5×40 под конфирмат") +
      (num.hasDowels ? " + " + num.endDowels + " глухих Ø8×16 под шканты" : "") +
      ", по 37 мм от переднего и заднего края.");

    if (num.shelfEuroHoles > 0) {
      stage1.push("Под полки: " + num.shelfEuroHoles + " глухих Ø5×11 под евровинты — " +
        "по 4 на полку, 37 мм от переднего края, межосевой шаг 32 мм.");
    }

    if (num.cupHoles > 0) {
      stage1.push("Под петли: чашки Ø35×12,5 мм — " + num.cupHoles +
        " шт. (фасадов: " + config.facades +
        " × 2); центр 21,5–22,5 мм от края, 80–100 мм от верха/низа.");
    }

    if (num.runnerMarks > 0) {
      stage1.push("Под направляющие ящиков: разметьте " + num.runnerMarks +
        " точек крепления на боковинах — 37 мм от переднего края, первая направляющая " +
        "по линии системы 32 мм.");
    }

    stage1.push("Итого к сверловке: в пласть — " + (num.sideHoles + num.sideDowels) +
      " отв., в торец — " + (num.endHoles + num.endDowels) +
      " отв., под петли — " + num.cupHoles +
      " отв., под евровинты полок и направляющих — " + (num.shelfEuroHoles + num.runnerMarks) +
      " отв.; всего ≈ " + num.totalHoles +
      " шт. Перед сверловкой сверьте присадку с картой раскроя и фурнитурой производителя.");

    stages.push({ title: "Этап 1. Подготовка и сверловка", items: stage1 });

    /* ---------- Этап 2. Установка фурнитуры до сборки ---------- */

    var stage2 = [];

    if (config.facadeType === "swing" && config.facades > 0) {
      stage2.push("Разметьте и прикрутите ответные планки петель на евровинты Ø6.3×13 " +
        "в глухие отверстия Ø5×11 (37 мм от переднего края, шаг 32 мм) — " +
        (config.facades * 2) + " шт., до стяжки короба.");
    }

    if (config.drawers > 0) {
      stage2.push("Разметьте и подготовьте направляющие для ящиков: " + config.drawers +
        " шт. (по паре на ящик); крепёжные отверстия — только по ранее намеченным точкам, " +
        "37 мм от переднего края.");
    }

    if (num.hasDowels) {
      stage2.push("Забейте шканты Ø8×30 мм на клей ПВА во все глухие отверстия (Ø8×14 в пласти, " +
        "Ø8×16 в торце) — " + (num.sideDowels + num.endDowels) +
        " шт.; выступивший клей сразу убирайте влажной тряпкой.");
    }

    if (num.isMinifix) {
      stage2.push("Вкрутите винты-стяжки минификса в горизонтальные детали и посадите " +
        "эксцентрики в гнёзда Ø15 стоек — до стяжки короба, по системе 32 мм.");
    }

    if (stage2.length === 0) {
      stage2.push("Проверьте комплектность фурнитуры по спецификации: конфирматы, шканты, " +
        "петли, направляющие, саморезы, заглушки.");
    }

    stages.push({ title: "Этап 2. Установка фурнитуры до сборки", items: stage2 });

    /* ---------- Этап 3. Сборка короба и проверка диагоналей ---------- */

    var stage3 = [];
    stage3.push("Порядок стяжки: дно → две боковины → жёсткие полки → крышка (царги). " +
      "Крепёж затягивайте крест-накрест и без фаната — ЛДСП может лопнуть или сорвать кромку.");

    stage3.push("Стяните короб выбранным крепежом: " + (TIE_NAMES[config.tie] || config.tie) +
      " — " + num.bodyTies + " шт." +
      (config.modules > 1 ? " (" + JOINTS_PER_MODULE + " на модуль × " + config.modules + " мод.)" : "") +
      (num.hasDowels ? "; шканты заранее заложены в клей и должны сесть до упора" : ""));

    stage3.push("Измерьте рулеткой обе диагонали от угла до угла: разница — в пределах 1–2 мм. " +
      "Больше — стяните углы струбцинами, перетяните узлы и перемерьте.");

    if (config.back === "groove") {
      stage3.push("Только после равенства диагоналей посадите заднюю стенку ХДФ 4 мм " +
        "в паз 4×10 мм (отступ 16 мм от заднего края) — она фиксирует корпус от перекоса.");
    } else {
      stage3.push("Только после равенства диагоналей прикрепите заднюю стенку (ХДФ/ДВП) " +
        "саморезами 3×16 с шагом 150 мм по периметру — она фиксирует корпус от перекоса.");
    }

    if (config.removableShelves > 0) {
      stage3.push("Установите полкодержатели для съёмных полок: " + config.removableShelves +
        " полк. × 4 держателя, система 32 мм — после проверки диагоналей.");
    }

    stages.push({ title: "Этап 3. Сборка короба и проверка диагоналей", items: stage3 });

    /* ---------- Этап 4. Сборка ящиков, навеска фасадов и регулировка ---------- */

    var stage4 = [];

    if (config.drawers > 0) {
      stage4.push("Соберите ящичные короба: " + config.drawers +
        " шт. — боковины, царги, дно (ХДФ/ДНП в паз или на саморезы); проверьте, что короба " +
        "собраны ровно, без перекоса.");
      stage4.push("Установите направляющие по разметке: ящик должен ходить свободно, " +
        "без заеданий; шариковые направляющие ставьте строго параллельно паре.");
    }

    if (config.facadeType === "swing" && config.facades > 0) {
      stage4.push("Навесите фасады: " + config.facades +
        " шт. — защёлкните щеки петель в чашки, закрутите саморезы 4×16 — всего " +
        (config.facades * 4) + " шт.");
    }

    stage4.push("Выставьте зазоры 2–3 мм: между фасадами по вертикали, по глубине наложения " +
      "и по линии низа; регулировка фурнитуры — по трём осям (высота, боковое смещение, наклон).");

    if (config.facadeType === "push") {
      stage4.push("Откидные фасады: проверьте полный ход толкателя/газлифта и ровный зазор " +
        "2–3 мм по всему периметру притвора.");
    }

    stage4.push("Финальная проверка: выставьте корпус по уровню, закройте все фасады и ящики — " +
      "ход плавный, зазоры ровные. Изделие готово.");

    stages.push({ title: "Этап 4. Сборка ящиков, навеска фасадов и регулировка", items: stage4 });

    return stages;
  }

  function buildSummary(config) {
    var parts = [
      "Крепёж: " + (TIE_NAMES[config.tie] || config.tie),
      "ЛДСП " + config.thickness + " мм",
      "полок: " + config.shelves,
      "ящиков: " + config.drawers,
      "фасадов: " + config.facades + " (" + (FACADE_TYPE_NAMES[config.facadeType]) + ")"
    ];

    if (config.modules > 1) {
      parts.splice(1, 0, "модулей: " + config.modules);
    }

    return parts.join(" · ");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderStage(stage, index) {
    var items = stage.items.map(function (text) {
      return '<li class="assembly-guide__item" data-item-text="' + escapeHtml(text) + '">' +
        '<label class="assembly-guide__check">' +
        '<input type="checkbox">' +
        "<span>" + escapeHtml(text) + "</span>" +
        "</label>" +
        "</li>";
    }).join("");

    return '<section class="assembly-guide__stage" data-stage-title="' +
      escapeHtml(stage.title) + '">' +
      '<h3 class="assembly-guide__stage-title"><span class="assembly-guide__stage-num">' +
      (index + 1) + "</span>" + escapeHtml(stage.title) + "</h3>" +
      '<ul class="assembly-guide__list">' + items + "</ul>" +
      "</section>";
  }

  /**
   * Отрисовать чек-лист сборки в контейнер.
   * @param {HTMLElement} container — элемент, куда рендерится блок.
   * @param {Object} config — параметры изделия (см. normalizeConfig).
   */
  function render(container, config) {
    if (!container) {
      return;
    }

    var normalized = normalizeConfig(config);
    var numbers = buildNumbers(normalized);
    var stages = buildStages(normalized, numbers);

    // Сохраняем отметки пользователя между перерисовками (по позиции пункта).
    var checkedState = [];
    container.querySelectorAll(".assembly-guide__stage").forEach(function (stageEl) {
      var flags = [];
      stageEl.querySelectorAll(".assembly-guide__check input").forEach(function (input) {
        flags.push(input.checked);
      });
      checkedState.push(flags);
    });

    var html = '<div class="assembly-guide">' +
      '<p class="assembly-guide__summary">' + escapeHtml(buildSummary(normalized)) + "</p>" +
      stages.map(renderStage).join("") +
      "</div>";

    container.innerHTML = html;

    container.querySelectorAll(".assembly-guide__stage").forEach(function (stageEl, stageIndex) {
      var flags = checkedState[stageIndex] || [];
      stageEl.querySelectorAll(".assembly-guide__check input").forEach(function (input, itemIndex) {
        if (flags[itemIndex]) {
          input.checked = true;
          input.closest(".assembly-guide__item").classList.add("is-done");
        }
      });
    });

    if (!container.dataset.assemblyGuideBound) {
      container.dataset.assemblyGuideBound = "1";
      container.addEventListener("change", function (event) {
        var input = event.target;
        if (!input || input.type !== "checkbox") {
          return;
        }
        var item = input.closest(".assembly-guide__item");
        if (item) {
          item.classList.toggle("is-done", input.checked);
        }
      });
    }
  }

  window.AssemblyGuide = {
    render: render
  };
})();