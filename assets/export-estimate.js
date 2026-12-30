/*
 * МастерРасчёт — универсальный экспорт расчётов.
 * Скрипт сам находит блок результатов на странице и добавляет под ним
 * панель с копированием таблицы для Word, выгрузкой CSV и печатью.
 */
(function () {
  "use strict";

  // Яндекс Метрика: счётчик 115211999.
  if (typeof window.ym !== "function") {
    (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
    m[i].l=1*new Date();
    for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
    k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
    (window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");

    ym(115211999, "init", {
      ssr: true,
      webvisor: true,
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true
    });
  }

  var PANEL_ATTR = "data-export-estimate";
  var EXCLUDE_SELECTOR = ".export-panel, [data-export-ignore]";
  var metrikaNoscriptAdded = false;

  /* ---------- Темы разделов ---------- */

  var THEME_CLASSES = [
    "theme-furniture",
    "theme-flooring",
    "theme-paint",
    "theme-roof",
    "theme-frame",
    "theme-engineering"
  ];

  // Имена файлов калькуляторов (без расширения) и их разделы.
  var THEME_BY_STEM = [
    ["sheet-materials", "furniture"],
    ["cutting-map", "furniture"],
    ["drawer-details", "furniture"],
    ["hinges-gaslifts", "furniture"],
    ["radial-cabinets", "furniture"],
    ["shelves-glass", "furniture"],
    ["fasteners", "furniture"],
    ["skirting-flooring", "flooring"],
    ["warm-floor", "flooring"],
    ["laminate", "flooring"],
    ["tiles", "flooring"],
    ["wall-paint", "paint"],
    ["wallpaper", "paint"],
    ["coatings-wood", "paint"],
    ["roof-gable", "roof"],
    ["roof-hip", "roof"],
    ["roof-mansard", "roof"],
    ["siding-facade", "roof"],
    ["gutters-drainage", "roof"],
    ["rafters-truss", "roof"],
    ["extension-house-bom", "frame"],
    ["foundation-strip-slab", "frame"],
    ["piles-soil", "frame"],
    ["timber-volume", "frame"],
    ["radiators-heating", "engineering"],
    ["sewage-slope", "engineering"],
    ["water-filtration", "engineering"],
    ["water-pipes", "engineering"]
  ];

  // Ключевые слова для резервного определения по тексту хлебных крошек / заголовка.
  var THEME_BY_KEYWORDS = [
    ["furniture", ["мебел", "лдсп", "петл", "раскрой", "шкаф", "полк", "фурнит", "газлифт"]],
    ["flooring", ["ламинат", "плитк", "плинтус", "тёплый пол", "теплый пол", "напольн", "паркет"]],
    ["paint", ["краск", "покраск", "обои", "покрыти", "отделк", "стены"]],
    ["roof", ["кровл", "стропил", "фасад", "сайдинг", "водосток", "металлочерепиц"]],
    ["frame", ["каркас", "фундамент", "свай", "плита", "брус"]],
    ["engineering", ["отоплен", "канализ", "водоснаб", "фильтрац", "труб", "радиатор"]]
  ];

  function getThemeFromPath() {
    var path = window.location.pathname || "";
    var file = path.substring(path.lastIndexOf("/") + 1).toLowerCase();
    if (!file) {
      return "";
    }

    for (var i = 0; i < THEME_BY_STEM.length; i += 1) {
      if (file.indexOf(THEME_BY_STEM[i][0]) !== -1) {
        return "theme-" + THEME_BY_STEM[i][1];
      }
    }

    return "";
  }

  function getThemeFromText() {
    var source = document.querySelector(".breadcrumbs, .breadcrums, nav[aria-label]") ||
      document.querySelector("main h1, h1");
    var text = cleanText(source ? source.textContent : "").toLowerCase();
    if (!text) {
      return "";
    }

    for (var i = 0; i < THEME_BY_KEYWORDS.length; i += 1) {
      var keywords = THEME_BY_KEYWORDS[i][1];
      for (var j = 0; j < keywords.length; j += 1) {
        if (text.indexOf(keywords) !== -1) {
          return "theme-" + THEME_BY_KEYWORDS[i][0];
        }
      }
    }

    return "";
  }

  function applyTheme() {
    if (!document.body) {
      return;
    }

    var theme = getThemeFromPath() || getThemeFromText();

    document.body.classList.remove.apply(
      document.body.classList,
      THEME_CLASSES
    );

    if (theme) {
      document.body.classList.add(theme);
    }
  }
  /* ---------- Тёмная чертёжная тема ---------- */

  var THEME_STORAGE_KEY = "masterraschet_theme";
  var DARK_CLASS = "dark-theme";

  function applyEarlyTheme() {
    var stored = null;
    try {
      stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    } catch (error) {
      stored = null;
    }

    var dark;
    if (stored === "dark" || stored === "light") {
      dark = stored === "dark";
    } else {
      dark = Boolean(
        window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: dark)").matches
      );
    }

    if (document.body) {
      document.body.classList.toggle(DARK_CLASS, dark);
    }
    return dark;
  }

  function syncToggleIcon(button, dark) {
    button.setAttribute("aria-pressed", dark ? "true" : "false");
    button.setAttribute(
      "aria-label",
      dark ? "Включить светлую тему" : "Включить тёмную тему"
    );
    button.title = dark ? "Светлая тема" : "Тёмная чертёжная тема";
  }

  function ensureThemeToggle() {
    var button = document.querySelector(".theme-toggle-btn");
    if (!button) {
      var headerInner =
        document.querySelector(".site-header__inner") ||
        document.querySelector(".site-header .container") ||
        document.querySelector(".site-header > *");
      if (!headerInner) {
        return;
      }

      button = document.createElement("button");
      button.type = "button";
      button.className = "theme-toggle-btn";
      button.innerHTML =
        '<svg class="theme-toggle-btn__icon theme-toggle-btn__icon--sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="4"/>' +
        '<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>' +
        "</svg>" +
        '<svg class="theme-toggle-btn__icon theme-toggle-btn__icon--moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>' +
        "</svg>";
      button.addEventListener("click", function () {
        var dark = !document.body.classList.contains(DARK_CLASS);
        document.body.classList.toggle(DARK_CLASS, dark);
        try {
          window.localStorage.setItem(
            THEME_STORAGE_KEY,
            dark ? "dark" : "light"
          );
        } catch (error) {
          /* localStorage недоступен — тема не сохранится */
        }
        syncToggleIcon(button, dark);
      });
      headerInner.appendChild(button);
    }

    syncToggleIcon(
      button,
      document.body.classList.contains(DARK_CLASS)
    );
  }

  /* ---------- Мобильное бургер-меню ---------- */

  function closeNav() {
    document.body.classList.remove("nav-open");
    var burger = document.querySelector(".site-header__burger");
    if (burger) {
      burger.setAttribute("aria-expanded", "false");
    }
  }

  function ensureBurgerMenu() {
    var headerInner = document.querySelector(".site-header__inner");
    var nav = document.querySelector(".site-nav");
    if (!headerInner || !nav) {
      return;
    }

    if (document.querySelector(".site-header__burger")) {
      return;
    }

    var burger = document.createElement("button");
    burger.type = "button";
    burger.className = "site-header__burger";
    burger.setAttribute("aria-label", "Открыть меню");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-controls", "site-nav");
    burger.innerHTML = '<span class="site-header__burger-icon" aria-hidden="true"></span>';

    burger.addEventListener("click", function () {
      var open = document.body.classList.toggle("nav-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      burger.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
    });

    // Клик по пункту меню закрывает выпадающий список.
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        closeNav();
      }
    });

    // Escape и клик вне шапки закрывают меню.
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeNav();
      }
    });

    document.addEventListener("click", function (event) {
      if (!document.body.classList.contains("nav-open")) {
        return;
      }
      if (!event.target.closest(".site-header")) {
        closeNav();
      }
    });

    // Меню раскрывается только на мобильных: при расширении вьюпорта
    // состояние сбрасывается, чтобы nav вернулся в обычную строку.
    var mobileQuery = window.matchMedia("(max-width: 768px)");
    var onViewportChange = function () {
      if (!mobileQuery.matches) {
        closeNav();
      }
    };
    if (typeof mobileQuery.addEventListener === "function") {
      mobileQuery.addEventListener("change", onViewportChange);
    } else if (typeof mobileQuery.addListener === "function") {
      mobileQuery.addListener(onViewportChange);
    }

    nav.id = nav.id || "site-nav";

    // Бургер ставим перед кнопкой темы (если она уже добавлена),
    // иначе в конец строки шапки.
    var themeToggle = headerInner.querySelector(".theme-toggle-btn");
    if (themeToggle) {
      headerInner.insertBefore(burger, themeToggle);
    } else {
      headerInner.appendChild(burger);
    }
  }

  /* ---------- Перелинковка «С этим калькулятором используют» ---------- */

  var RELATED_LINKS = {
    "sheet-materials": [
      ["kitchen", "Кухня"],
      ["cutting-map", "Раскрой фанеры"],
      ["linear-meters", "Погонаж"],
      ["drawer-details", "Ящики"]
    ],
    "kitchen": [
      ["sheet-materials", "ЛДСП и кромка"],
      ["drawer-details", "Ящики"],
      ["hinges-gaslifts", "Петли и газлифты"],
      ["shelves-glass", "Полки и стекло"]
    ],
    "laminate": [
      ["skirting-flooring", "Плинтусы и линолеум"],
      ["wall-paint", "Краска"],
      ["tiles", "Плитка"]
    ],
    "tiles": [
      ["skirting-flooring", "Плинтусы"],
      ["laminate", "Ламинат"],
      ["wall-paint", "Краска"]
    ],
    "radiators-heating": [
      ["warm-floor", "Тёплый пол"],
      ["water-pipes", "Водоснабжение"]
    ],
    "drawer-details": [
      ["sheet-materials", "ЛДСП и кромка"],
      ["hinges-gaslifts", "Петли"],
      ["cutting-map", "Раскрой"]
    ],
    "cutting-map": [
      ["sheet-materials", "ЛДСП и кромка"],
      ["radial-cabinets", "Радиусные шкафы"],
      ["drawer-details", "Ящики"]
    ],
    "timber-volume": [
      ["extension-house-bom", "Каркасный дом"],
      ["rafters-truss", "Стропильная система"],
      ["foundation-strip-slab", "Фундамент"]
    ],
    "hinges-gaslifts": [
      ["kitchen", "Кухня"],
      ["drawer-details", "Ящики"],
      ["sheet-materials", "ЛДСП и кромка"]
    ],
    "shelves-glass": [
      ["kitchen", "Кухня"],
      ["sheet-materials", "ЛДСП и кромка"],
      ["hinges-gaslifts", "Петли и газлифты"]
    ],
    "coatings-wood": [
      ["timber-volume", "Объём пиломатериалов"],
      ["sheet-materials", "ЛДСП и кромка"],
      ["wall-paint", "Краска"]
    ],
    "fasteners": [
      ["sheet-materials", "ЛДСП и кромка"],
      ["drawer-details", "Ящики"],
      ["kitchen", "Кухня"]
    ],
    "linear-meters": [
      ["sheet-materials", "ЛДСП и кромка"],
      ["kitchen", "Кухня"],
      ["cutting-map", "Раскрой"]
    ],
    "radial-cabinets": [
      ["sheet-materials", "ЛДСП и кромка"],
      ["cutting-map", "Раскрой"],
      ["drawer-details", "Ящики"]
    ],
    "wall-paint": [
      ["wallpaper", "Обои"],
      ["coatings-wood", "Покрытие дерева"],
      ["tiles", "Плитка"]
    ],
    "wallpaper": [
      ["wall-paint", "Краска"],
      ["coatings-wood", "Покрытие дерева"],
      ["skirting-flooring", "Плинтусы"]
    ],
    "skirting-flooring": [
      ["laminate", "Ламинат"],
      ["tiles", "Плитка"],
      ["wall-paint", "Краска"]
    ],
    "water-pipes": [
      ["radiators-heating", "Отопление"],
      ["sewage-slope", "Канализация"],
      ["water-filtration", "Фильтрация воды"]
    ],
    "warm-floor": [
      ["radiators-heating", "Отопление"],
      ["laminate", "Ламинат"],
      ["tiles", "Плитка"]
    ],
    "water-filtration": [
      ["water-pipes", "Водоснабжение"],
      ["sewage-slope", "Канализация"],
      ["radiators-heating", "Отопление"]
    ],
    "sewage-slope": [
      ["water-pipes", "Водоснабжение"],
      ["water-filtration", "Фильтрация воды"],
      ["foundation-strip-slab", "Фундамент"]
    ],
    "roof-gable": [
      ["rafters-truss", "Стропильная система"],
      ["roof-hip", "Вальмовая крыша"],
      ["gutters-drainage", "Водосток"]
    ],
    "rafters-truss": [
      ["roof-gable", "Двускатная крыша"],
      ["roof-hip", "Вальмовая крыша"],
      ["timber-volume", "Объём пиломатериалов"]
    ],
    "gutters-drainage": [
      ["roof-gable", "Двускатная крыша"],
      ["roof-hip", "Вальмовая крыша"],
      ["siding-facade", "Фасад"]
    ],
    "siding-facade": [
      ["wall-paint", "Краска"],
      ["roof-gable", "Двускатная крыша"],
      ["gutters-drainage", "Водосток"]
    ],
    "roof-hip": [
      ["roof-gable", "Двускатная крыша"],
      ["roof-mansard", "Мансардная крыша"],
      ["rafters-truss", "Стропильная система"]
    ],
    "roof-mansard": [
      ["roof-gable", "Двускатная крыша"],
      ["roof-hip", "Вальмовая крыша"],
      ["rafters-truss", "Стропильная система"]
    ],
    "extension-house-bom": [
      ["timber-volume", "Объём пиломатериалов"],
      ["foundation-strip-slab", "Фундамент"],
      ["rafters-truss", "Стропильная система"]
    ],
    "piles-soil": [
      ["foundation-strip-slab", "Ленточный фундамент"],
      ["timber-volume", "Объём пиломатериалов"],
      ["extension-house-bom", "Каркасный дом"]
    ],
    "foundation-strip-slab": [
      ["piles-soil", "Сваи"],
      ["timber-volume", "Объём пиломатериалов"],
      ["extension-house-bom", "Каркасный дом"]
    ]
  };

  function getCurrentStem() {
    var path = window.location.pathname || "";
    var file = path.substring(path.lastIndexOf("/") + 1).toLowerCase();
    if (!file || file.indexOf(".html") === -1) {
      return "";
    }
    return file.replace(/\.html$/, "");
  }

  function renderRelatedLinks() {
    if (document.querySelector(".related-calc")) {
      return;
    }

    var stem = getCurrentStem();
    if (!stem || !RELATED_LINKS[stem]) {
      return;
    }

    var links = RELATED_LINKS[stem];
    if (!links || !links.length) {
      return;
    }

    var nav = document.createElement("nav");
    nav.className = "related-calc";
    nav.setAttribute("aria-label", "С этим калькулятором используют");

    var heading = document.createElement("h3");
    heading.className = "related-calc__title";
    heading.textContent = "С этим калькулятором используют";
    nav.appendChild(heading);

    var list = document.createElement("div");
    list.className = "related-calc__grid";

    links.forEach(function (item) {
      var card = document.createElement("a");
      card.className = "related-calc__card";
      card.href = "./" + item[0] + ".html";
      card.textContent = item[1];
      list.appendChild(card);
    });

    nav.appendChild(list);

    var footer = document.querySelector("footer");
    var main = document.querySelector("main");

    if (footer) {
      footer.parentNode.insertBefore(nav, footer);
    } else if (main) {
      main.appendChild(nav);
    } else {
      document.body.appendChild(nav);
    }
  }

  /* ---------- Пустые рекламные блоки ---------- */

  function isAdSlotEmpty(slot) {
    // Плейсхолдер «Рекламный блок» рисуется через ::before, поэтому
    // пустым считается слот без дочерних узлов и без собственного текста.
    return slot.children.length === 0 && cleanText(slot.textContent) === "";
  }

  function syncAdSlot(slot) {
    if (isAdSlotEmpty(slot)) {
      slot.classList.add("is-empty");
    } else {
      slot.classList.remove("is-empty");
    }
  }

  function ensureAdSlotsObserver() {
    if (window.__adSlotsObserverInstalled) {
      return;
    }
    window.__adSlotsObserverInstalled = true;

    var slots = document.querySelectorAll(".ad-slot");
    slots.forEach(syncAdSlot);

    // Наблюдатель: при вставке рекламы в слот блок появляется сам,
    // при очистке — снова скрывается.
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        syncAdSlot(mutation.target);
        Array.prototype.forEach.call(
          mutation.target.querySelectorAll(".ad-slot"),
          syncAdSlot
        );
      });
    });

    slots.forEach(function (slot) {
      observer.observe(slot, {
        childList: true,
        subtree: true,
        characterData: true
      });
    });

    // Слоты могут появиться позже (например, монтируются скриптом).
    var pageObserver = new MutationObserver(function () {
      document.querySelectorAll(".ad-slot").forEach(syncAdSlot);
    });
    pageObserver.observe(document.body, { childList: true, subtree: true });
  }

  var RESULT_SELECTORS = [
    ".results",
    ".results__grid",
    ".cutting-results",
    ".estimate-table",
    ".parts-table",
    ".fasteners-table",
    ".linear-table",
    ".cutting-table",
    ".segments-table",
    ".details-table",
    ".result",
    "main table",
    ".calc-main"
  ];

  function cleanText(value) {
    return String(value == null ? "" : value)
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isVisible(element) {
    if (!element || !element.isConnected || element.hidden) {
      return false;
    }
    var style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    return element.getClientRects().length > 0;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getScope() {
    return document.querySelector("main") || document.body;
  }

  function findResultAnchor() {
    var scope = getScope();
    var fallback = null;

    for (var i = 0; i < RESULT_SELECTORS.length; i += 1) {
      var selector = RESULT_SELECTORS[i];
      var nodes = scope.querySelectorAll(selector);

      for (var j = 0; j < nodes.length; j += 1) {
        var node = nodes[j];

        if (node.closest(EXCLUDE_SELECTOR)) {
          continue;
        }

        if (selector === ".result") {
          var parent = node.parentElement;
          if (parent && parent.closest(".results__grid, .results")) {
            node = parent.closest(".results__grid, .results");
          } else if (parent) {
            node = parent;
          }
        }

        if (!fallback) {
          fallback = node;
        }

        if (isVisible(node)) {
          return node;
        }
      }
    }

    return fallback;
  }

  function mountPanel(anchor) {
    if (document.querySelector("[" + PANEL_ATTR + "]")) {
      return;
    }

    var panel = document.createElement("section");
    panel.className = "export-panel";
    panel.setAttribute(PANEL_ATTR, "");
    panel.setAttribute("data-export-ignore", "");
    panel.setAttribute("aria-label", "Экспорт расчёта");
    panel.innerHTML =
      '<p class="export-panel__title">Экспорт расчёта</p>' +
      '<div class="export-panel__actions">' +
      '<button type="button" class="btn btn--primary export-panel__btn" data-export-action="copy">📋 Копировать таблицу (для Word)</button>' +
      '<button type="button" class="btn btn--ghost export-panel__btn" data-export-action="csv">📊 Скачать для Excel (.csv)</button>' +
      '<button type="button" class="btn export-panel__btn" data-export-action="print">🖨️ Печать / PDF</button>' +
      "</div>";

    if (anchor.matches(".results, .cutting-results, .calc-main")) {
      anchor.appendChild(panel);
    } else if (anchor.closest(".results")) {
      anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    } else if (anchor.matches("table")) {
      var tableTarget = anchor.closest(".table-scroll") || anchor;
      tableTarget.parentNode.insertBefore(panel, tableTarget.nextSibling);
    } else if (anchor.parentNode) {
      anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    } else {
      return;
    }

    panel.addEventListener("click", handlePanelClick);
  }

  function getCalculatorTitle() {
    var heading = document.querySelector("main h1, h1");
    var title = cleanText(heading ? heading.textContent : document.title);
    return title || "Расчёт";
  }

  function getControlValue(control) {
    var tag = control.tagName.toLowerCase();
    var type = (control.getAttribute("type") || "").toLowerCase();

    if (type === "checkbox") {
      return control.checked ? "Да" : "Нет";
    }

    if (tag === "select") {
      var option = control.options[control.selectedIndex];
      return cleanText(option ? option.textContent : control.value);
    }

    var value = cleanText(control.value);
    if (!value) {
      return "";
    }

    var suffix = control.closest(".input-suffix");
    if (suffix) {
      var unitElement = suffix.querySelector("span");
      var unit = cleanText(unitElement ? unitElement.textContent : "");
      if (unit) {
        value += " " + unit;
      }
    }

    return value;
  }

  function collectParameters() {
    var scope = getScope();
    var labelMap = {};
    var rows = [];
    var seen = {};

    scope.querySelectorAll("label[for]").forEach(function (label) {
      if (label.htmlFor) {
        labelMap[label.htmlFor] = label;
      }
    });

    scope.querySelectorAll("input, select, textarea").forEach(function (control) {
      if (control.closest(EXCLUDE_SELECTOR)) {
        return;
      }
      if (control.closest("table, .seo-block")) {
        return;
      }
      // Чекбоксы чек-листа сборки — не параметры расчёта.
      if (control.closest(".assembly-guide")) {
        return;
      }
      if (!isVisible(control)) {
        return;
      }

      var type = (control.getAttribute("type") || "").toLowerCase();
      if (
        ["hidden", "submit", "button", "reset", "file", "image", "search"].indexOf(type) !== -1
      ) {
        return;
      }

      if (type === "radio") {
        if (!control.checked) {
          return;
        }

        var optionLabel = cleanText(
          control.closest("label") ? control.closest("label").textContent : control.value
        );
        var field = control.closest(".field");
        var groupLabel = field
          ? cleanText((field.querySelector("label, .field__label") || {}).textContent || "")
          : "";

        if (!groupLabel) {
          var modeSwitch = control.closest(".mode-switch");
          if (modeSwitch && modeSwitch.previousElementSibling) {
            groupLabel = cleanText(modeSwitch.previousElementSibling.textContent);
          }
        }

        groupLabel = groupLabel || "Вариант";
        optionLabel = optionLabel || "Выбрано";

        var radioKey = groupLabel + "|" + optionLabel;
        if (!seen[radioKey]) {
          seen[radioKey] = true;
          rows.push([groupLabel, optionLabel]);
        }
        return;
      }

      var label = "";

      if (control.id && labelMap[control.id]) {
        label = cleanText(labelMap[control.id].textContent);
      }

      if (!label && control.closest("label")) {
        label = cleanText(control.closest("label").textContent);
      }

      if (!label && control.closest(".field")) {
        var fieldLabel = control.closest(".field").querySelector("label, .field__label");
        if (fieldLabel) {
          label = cleanText(fieldLabel.textContent);
        }
      }

      if (!label) {
        label = cleanText(
          control.getAttribute("aria-label") ||
            control.getAttribute("placeholder") ||
            control.getAttribute("name") ||
            ""
        );
      }

      if (!label) {
        return;
      }

      var value = getControlValue(control);
      if (!value) {
        return;
      }

      var key = label + "|" + value;
      if (!seen[key]) {
        seen[key] = true;
        rows.push([label, value]);
      }
    });

    return rows;
  }

  function getCellText(cell) {
    var clone = cell.cloneNode(true);

    clone.querySelectorAll("button, .btn-remove, script, style, svg").forEach(function (node) {
      node.remove();
    });

    var liveControls = Array.prototype.slice.call(
      cell.querySelectorAll("input, select, textarea")
    );
    var cloneControls = Array.prototype.slice.call(
      clone.querySelectorAll("input, select, textarea")
    );

    cloneControls.forEach(function (cloneControl, index) {
      var liveControl = liveControls[index];
      var value = "";

      if (liveControl) {
        var tag = liveControl.tagName.toLowerCase();
        var type = (liveControl.getAttribute("type") || "").toLowerCase();

        if (type === "checkbox" || type === "radio") {
          value = liveControl.checked ? "Да" : "";
        } else if (tag === "select") {
          var option = liveControl.options[liveControl.selectedIndex];
          value = option ? option.textContent : liveControl.value;
        } else {
          value = liveControl.value;
        }
      }

      var replacement = document.createElement("span");
      replacement.textContent = cleanText(value);
      cloneControl.replaceWith(replacement);
    });

    return cleanText(clone.textContent);
  }

  function collectResultRows() {
    var scope = getScope();
    var rows = [];

    scope.querySelectorAll(".result").forEach(function (card) {
      if (card.closest(EXCLUDE_SELECTOR) || !isVisible(card)) {
        return;
      }

      var labelElement = card.querySelector(".result__label");
      var valueElement = card.querySelector(".result__value");
      var label = cleanText(labelElement ? labelElement.textContent : "");
      var value = cleanText(valueElement ? valueElement.textContent : card.textContent);

      if (label || value) {
        rows.push([label || "Показатель", value]);
      }
    });

    scope.querySelectorAll("table").forEach(function (table) {
      if (table.closest(EXCLUDE_SELECTOR) || table.closest(".seo-block") || !isVisible(table)) {
        return;
      }

      var caption = table.querySelector("caption");
      if (caption) {
        var captionText = cleanText(caption.textContent);
        if (captionText) {
          rows.push([captionText]);
        }
      }

      table.querySelectorAll("tr").forEach(function (tr) {
        if (tr.closest(EXCLUDE_SELECTOR) || !isVisible(tr)) {
          return;
        }

        var cells = Array.prototype.slice.call(tr.querySelectorAll("th, td")).filter(function (cell) {
          if (cell.classList.contains("col-action")) {
            return false;
          }
          if (cell.querySelector(".btn-remove")) {
            return false;
          }
          return true;
        });

        var texts = cells.map(getCellText);
        if (texts.some(function (text) { return Boolean(text); })) {
          rows.push(texts);
        }
      });
    });

    // Чек-лист «Пошаговая инструкция по сборке изделия» — в выгрузку и печать.
    scope.querySelectorAll(".assembly-guide").forEach(function (guide) {
      if (guide.closest(EXCLUDE_SELECTOR) || !isVisible(guide)) {
        return;
      }

      guide.querySelectorAll(".assembly-guide__stage").forEach(function (stage) {
        var stageTitle = cleanText(stage.getAttribute("data-stage-title"));
        if (stageTitle) {
          rows.push([stageTitle]);
        }

        stage.querySelectorAll(".assembly-guide__item").forEach(function (item) {
          var text = cleanText(item.getAttribute("data-item-text") || item.textContent);
          if (text) {
            rows.push(["☐ " + text]);
          }
        });
      });
    });

    return rows;
  }

  function buildExportData() {
    var title = getCalculatorTitle();
    var params = collectParameters();
    var results = collectResultRows();
    var columnCount = 2;

    results.forEach(function (row) {
      if (Array.isArray(row)) {
        columnCount = Math.max(columnCount, row.length);
      }
    });

    return {
      title: title,
      params: params,
      results: results,
      columnCount: columnCount
    };
  }

  function buildHtmlTable(data) {
    var cols = data.columnCount;
    var tableStyle =
      "border-collapse:collapse;width:100%;font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#16232f;";
    var cellStyle = "border:1px solid #7f8c99;padding:5px 8px;vertical-align:top;";
    var headStyle =
      "border:1px solid #7f8c99;padding:6px 8px;background:#e5f0f8;font-weight:700;text-align:left;";
    var labelStyle =
      "border:1px solid #7f8c99;padding:5px 8px;vertical-align:top;font-weight:600;background:#f7f9fb;";
    var html = '<table border="1" cellspacing="0" cellpadding="5" style="' + tableStyle + '">';

    html +=
      '<tr><th colspan="' + cols + '" style="' + headStyle + 'font-size:12pt;">' +
      escapeHtml(data.title) +
      "</th></tr>";

    if (data.params.length) {
      html +=
        '<tr><th colspan="' + cols + '" style="' + headStyle + '">Параметры</th></tr>';

      data.params.forEach(function (pair) {
        html += "<tr>";
        html += '<td style="' + labelStyle + 'width:45%;">' + escapeHtml(pair[0]) + "</td>";
        if (cols > 2) {
          html +=
            '<td colspan="' + (cols - 1) + '" style="' + cellStyle + '">' +
            escapeHtml(pair[1]) +
            "</td>";
        } else {
          html += '<td style="' + cellStyle + '">' + escapeHtml(pair[1]) + "</td>";
        }
        html += "</tr>";
      });
    }

    if (data.results.length) {
      html +=
        '<tr><th colspan="' + cols + '" style="' + headStyle + '">Результаты расчёта</th></tr>';

      data.results.forEach(function (row) {
        var cells = Array.isArray(row) ? row : [row];

        if (cells.length === 1) {
          html +=
            '<tr><td colspan="' + cols + '" style="' + cellStyle + 'font-weight:600;">' +
            escapeHtml(cells[0]) +
            "</td></tr>";
          return;
        }

        html += "<tr>";
        for (var i = 0; i < cells.length; i += 1) {
          var isLast = i === cells.length - 1;
          var span = isLast && cells.length < cols ? cols - i : 1;
          var style = i === 0 ? labelStyle : cellStyle;
          html +=
            '<td' +
            (span > 1 ? ' colspan="' + span + '"' : "") +
            ' style="' +
            style +
            '">' +
            escapeHtml(cells[i]) +
            "</td>";
        }
        html += "</tr>";
      });
    }

    html += "</table>";
    return html;
  }

  function buildPlainText(data) {
    var lines = [data.title, ""];

    if (data.params.length) {
      lines.push("Параметры:");
      data.params.forEach(function (pair) {
        lines.push("- " + pair[0] + ": " + pair[1]);
      });
      lines.push("");
    }

    if (data.results.length) {
      lines.push("Результаты расчёта:");
      data.results.forEach(function (row) {
        var cells = Array.isArray(row) ? row : [row];
        if (cells.length === 2) {
          lines.push(cells[0] + ": " + cells[1]);
        } else {
          lines.push(cells.join(" | "));
        }
      });
    }

    return lines.join("\n").trim();
  }

  function csvEscape(value) {
    var text = cleanText(value);
    if (/[;"\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function buildCsv(data) {
    var rows = [[data.title], []];

    if (data.params.length) {
      rows.push(["Параметры"]);
      data.params.forEach(function (pair) {
        rows.push([pair[0], pair[1]]);
      });
      rows.push([]);
    }

    if (data.results.length) {
      rows.push(["Результаты расчёта"]);
      data.results.forEach(function (row) {
        rows.push(Array.isArray(row) ? row : [row]);
      });
    }

    return (
      "\uFEFF" +
      rows
        .map(function (row) {
          return row.map(csvEscape).join(";");
        })
        .join("\r\n")
    );
  }

  function copyWithExecCommand(html, text) {
    var selection = window.getSelection ? window.getSelection() : null;
    var holder = document.createElement("div");
    var copied = false;

    holder.setAttribute("contenteditable", "true");
    holder.innerHTML = html;
    holder.style.position = "fixed";
    holder.style.left = "-9999px";
    holder.style.top = "0";
    holder.style.opacity = "0";
    holder.style.pointerEvents = "none";
    document.body.appendChild(holder);

    try {
      var range = document.createRange();
      range.selectNodeContents(holder);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }

    if (selection) {
      selection.removeAllRanges();
    }
    holder.remove();

    if (copied) {
      return true;
    }

    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);

    try {
      textarea.select();
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }

    textarea.remove();
    return copied;
  }

  function copyToClipboard(html, text) {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.write === "function" &&
      typeof window.ClipboardItem === "function"
    ) {
      try {
        var item = new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" })
        });

        return navigator.clipboard.write([item]).then(
          function () {
            return true;
          },
          function () {
            return copyWithExecCommand(html, text);
          }
        );
      } catch (error) {
        // Переходим к резервному способу копирования.
      }
    }

    return Promise.resolve(copyWithExecCommand(html, text));
  }

  function downloadCsv(csv) {
    var filename = "smeta-raschet.csv";
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });

    if (navigator.msSaveBlob) {
      navigator.msSaveBlob(blob, filename);
      return;
    }

    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();

    setTimeout(function () {
      URL.revokeObjectURL(url);
      link.remove();
    }, 0);
  }

  function showButtonStatus(button, text, isSuccess) {
    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent;
    }

    window.clearTimeout(button._exportTimer);
    button.textContent = text;
    button.classList.toggle("is-copied", Boolean(isSuccess));

    button._exportTimer = window.setTimeout(function () {
      button.textContent = button.dataset.originalText;
      button.classList.remove("is-copied");
    }, 2000);
  }

  function handlePanelClick(event) {
    var target = event.target;
    var button = target && target.closest ? target.closest("[data-export-action]") : null;
    if (!button) {
      return;
    }

    var action = button.getAttribute("data-export-action");
    if (action !== "copy" && action !== "csv" && action !== "print") {
      return;
    }

    if (typeof ym === "function") {
      ym(115211999, "reachGoal", "export_estimate");
    }

    var data = buildExportData();

    if (action === "copy") {
      var html = buildHtmlTable(data);
      var text = buildPlainText(data);

      copyToClipboard(html, text).then(function (copied) {
        if (copied) {
          showButtonStatus(button, "Скопировано ✓", true);
        } else {
          showButtonStatus(button, "Не удалось скопировать", false);
        }
      });
      return;
    }

    if (action === "csv") {
      downloadCsv(buildCsv(data));
      return;
    }

    if (action === "print") {
      window.print();
    }
  }

  function appendMetrikaNoscript() {
    if (metrikaNoscriptAdded || !document.body) {
      return;
    }
    metrikaNoscriptAdded = true;

    var noscript = document.createElement("noscript");
    var wrapper = document.createElement("div");
    var image = document.createElement("img");

    image.src = "https://mc.yandex.ru/watch/115211999";
    image.style.position = "absolute";
    image.style.left = "-9999px";
    image.alt = "";

    wrapper.appendChild(image);
    noscript.appendChild(wrapper);
    document.body.appendChild(noscript);
  }

  /* ---------- Обёртки таблиц для мобильного скролла ---------- */

  // Каждая таблица деталей оборачивается в .table-wrap с overflow-x: auto,
  // чтобы на узком экране таблица скроллилась внутри себя.
  function wrapTables() {
    var scope = getScope();

    scope.querySelectorAll("table").forEach(function (table) {
      if (table.closest(EXCLUDE_SELECTOR)) {
        return;
      }
      // Служебные таблицы (схемы раскроя, карты) не трогаем.
      if (table.closest(".cutting-sheet, .scheme, .foundation-scheme")) {
        return;
      }
      if (table.parentElement && table.parentElement.classList.contains("table-wrap")) {
        return;
      }

      var wrap = document.createElement("div");
      wrap.className = "table-wrap";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function init() {
    appendMetrikaNoscript();
    applyTheme();
    ensureThemeToggle();
    ensureBurgerMenu();
    ensureAdSlotsObserver();
    wrapTables();
    renderRelatedLinks();

    if (document.querySelector("[" + PANEL_ATTR + "]")) {
      return;
    }

    var anchor = findResultAnchor();
    if (anchor) {
      mountPanel(anchor);
    }
  }

  // Раннее применение темы — до DOMContentLoaded, чтобы избежать мерцания.
  applyEarlyTheme();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.addEventListener("load", init);
})();
