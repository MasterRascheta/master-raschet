/*
 * МастерРасчёт — универсальный экспорт сметы в PDF.
 *
 * Единый механизм для всех калькуляторов: HTML-смета собирается в новом окне
 * и отправляется в диалог печати (в диалоге можно выбрать «Сохранить как PDF»).
 * Подход не зависит от внешних библиотек и не даёт пустых файлов.
 *
 * Публичное API:
 *   window.generateSmetaPDF(options) — сформировать PDF-смету;
 *   window.collectSmetaData()        — собрать данные текущего расчёта со страницы.
 *
 * Кнопка «Скачать PDF»:
 *   • если на странице есть кнопка #download-pdf-btn или [data-pdf-export] —
 *     модуль сам вешает на неё обработчик и собирает данные автоматически;
 *   • если такой кнопки нет, модуль добавляет её в блок действий калькулятора;
 *   • если страница обрабатывает кнопку сама (выставляет window.smetaPdfCustom),
 *     модуль ничего не трогает и только предоставляет generateSmetaPDF().
 */
(function () {
  "use strict";

  /* ---------- Служебные функции ---------- */

  function cleanText(value) {
    return String(value == null ? "" : value)
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // totalCost → «Total Cost» — подписи для ключей в camelCase.
  function humanizeKey(key) {
    var text = String(key || "")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .trim();

    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function isTotalLabel(label) {
    var text = cleanText(label).toLowerCase();
    return (
      text === "totalprice" ||
      text === "total" ||
      text.indexOf("итог") !== -1 ||
      text.indexOf("общая стоимость") !== -1 ||
      text.indexOf("общее") !== -1
    );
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

  /* ---------- Нормализация данных ---------- */

  var DEFAULT_COLUMNS = [
    { key: "length", label: "Длина, мм" },
    { key: "width", label: "Ширина, мм" },
    { key: "qty", label: "Кол-во" },
    { key: "edgeSides", label: "Кромить стороны" },
    { key: "edgeType", label: "Тип кромки" }
  ];

  // Строка может быть массивом значений, объектом с cells или объектом
  // с именованными полями — все три варианта приводятся к массиву ячеек.
  function rowToCells(row, columns) {
    if (Array.isArray(row)) {
      return row.map(function (cell) {
        return cleanText(cell);
      });
    }

    if (row && typeof row === "object") {
      if (Array.isArray(row.cells)) {
        return row.cells.map(function (cell) {
          return cleanText(cell);
        });
      }

      return columns.map(function (column) {
        return cleanText(row[column.key]);
      });
    }

    return [];
  }

  function normalizeColumns(columns, rows) {
    var source = Array.isArray(columns) && columns.length ? columns : null;

    if (!source) {
      var firstRow = rows[0];
      if (firstRow && !Array.isArray(firstRow) && firstRow && typeof firstRow === "object") {
        var keys = Object.keys(firstRow).filter(function (key) {
          return key !== "cells";
        });
        if (keys.length) {
          return keys.map(function (key) {
            return { key: key, label: humanizeKey(key) };
          });
        }
      }

      return DEFAULT_COLUMNS;
    }

    return source.map(function (column) {
      if (column && typeof column === "object") {
        return {
          key: column.key != null ? column.key : column.label,
          label: cleanText(column.label != null ? column.label : column.key)
        };
      }

      return { key: String(column), label: cleanText(column) };
    });
  }

  // Итоги: объект { label: value }, массив пар [label, value]
  // или массив объектов { label, value }.
  function normalizeTotals(totals) {
    var pairs = [];

    function push(label, value) {
      var textLabel = cleanText(label);
      var textValue = cleanText(value);

      if (!textLabel || !textValue) {
        return;
      }

      pairs.push({ label: textLabel, value: textValue, isTotal: isTotalLabel(textLabel) });
    }

    if (Array.isArray(totals)) {
      totals.forEach(function (item) {
        if (Array.isArray(item)) {
          push(item[0], item[1]);
        } else if (item && typeof item === "object") {
          push(item.label != null ? item.label : item.key, item.value);
        }
      });

      return pairs;
    }

    if (totals && typeof totals === "object") {
      Object.keys(totals).forEach(function (key) {
        push(humanizeKey(key), totals[key]);
      });
    }

    return pairs;
  }

  /* ---------- Сборка документа и печать ---------- */

  window.generateSmetaPDF = function (options) {
    var settings = options || {};

    var title = cleanText(settings.title) || "Смета на материалы";
    var masterName = cleanText(settings.masterName) || "МастерРасчёт";
    var date = cleanText(settings.date) ||
      new Date().toLocaleDateString("ru-RU");
    var filename = cleanText(settings.filename) || "smeta.pdf";
    var details = Array.isArray(settings.details) ? settings.details : [];
    var columns = normalizeColumns(settings.columns, details);
    var totals = normalizeTotals(settings.totals);

    var rows = details.map(function (row) {
      return rowToCells(row, columns);
    }).filter(function (cells) {
      return cells.some(function (cell) {
        return cell !== "";
      });
    });

    var columnCount = columns.length;
    rows.forEach(function (cells) {
      columnCount = Math.max(columnCount, cells.length);
    });

    var headHtml = columns.map(function (column) {
      return "<th>" + escapeHtml(column.label) + "</th>";
    }).join("");

    var bodyHtml = rows.length
      ? rows.map(function (cells) {
          var html = "<tr>";
          for (var i = 0; i < columnCount; i += 1) {
            html += "<td>" + escapeHtml(cells[i] || "") + "</td>";
          }
          return html + "</tr>";
        }).join("")
      : '<tr><td colspan="' + columnCount + '">— нет данных —</td></tr>';

    var totalsHtml = totals.length
      ? totals.map(function (item) {
          return '<div class="totals__row' + (item.isTotal ? " totals__row--total" : "") + '">' +
            "<span>" + escapeHtml(item.label) + ":</span>" +
            "<span>" + escapeHtml(item.value) + "</span>" +
            "</div>";
        }).join("")
      : "";

    var html =
      "<!DOCTYPE html>" +
      '<html lang="ru">' +
      "<head>" +
      '<meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      "<title>" + escapeHtml(title) + "</title>" +
      "<style>" +
      "@page { margin: 12mm; }" +
      "body { font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff;" +
      " padding: 20px; margin: 0; }" +
      "h1 { font-size: 20px; margin: 0 0 10px 0; }" +
      ".meta { color: #555; font-size: 12px; margin: 0 0 20px 0; }" +
      "table { width: 100%; border-collapse: collapse; margin: 15px 0; }" +
      "th, td { border: 1px solid #999; padding: 6px; font-size: 12px; text-align: left;" +
      " vertical-align: top; }" +
      "th { background: #eee; font-weight: bold; }" +
      ".totals { margin-top: 20px; }" +
      ".totals__row { display: flex; justify-content: space-between; gap: 16px;" +
      " margin: 5px 0; font-size: 13px; }" +
      ".totals__row--total { font-size: 16px; font-weight: bold; margin-top: 15px;" +
      " border-top: 2px solid #000; padding-top: 8px; }" +
      ".note { margin-top: 24px; font-size: 11px; color: #555; }" +
      "</style>" +
      "</head>" +
      "<body>" +
      "<h1>" + escapeHtml(title) + "</h1>" +
      '<p class="meta">' + escapeHtml(masterName) + " | " + escapeHtml(date) + "</p>" +
      "<table>" +
      "<thead><tr>" + headHtml + "</tr></thead>" +
      "<tbody>" + bodyHtml + "</tbody>" +
      "</table>" +
      (totalsHtml ? '<div class="totals">' + totalsHtml + "</div>" : "") +
      '<p class="note">Расчёт справочный. Сформировано сайтом МастерРасчёт.</p>' +
      "</body>" +
      "</html>";

    var printWindow = null;

    try {
      printWindow = window.open("", "_blank");
    } catch (error) {
      printWindow = null;
    }

    if (!printWindow) {
      window.alert("Разрешите всплывающие окна для сохранения PDF");
      return false;
    }

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    var printed = false;

    function print() {
      if (printed) {
        return;
      }
      printed = true;

      try {
        printWindow.focus();
        printWindow.print();
      } catch (error) {
        // Диалог печати не открылся — окно всё равно остаётся открытым.
      }
    }

    // Печать после загрузки документа, со страховкой по таймеру.
    if (printWindow.document.readyState === "complete") {
      window.setTimeout(print, 200);
    } else {
      printWindow.addEventListener("load", function () {
        window.setTimeout(print, 200);
      });
      window.setTimeout(print, 1500);
    }

    return true;
  };

  /* ---------- Автоматический сбор данных со страницы ---------- */

  var EXCLUDE_SELECTOR =
    ".export-panel, .seo-block, .assembly-guide, [data-export-ignore], " +
    '[id$="pdf-invoice"], .pdf-invoice__table, .pdf-invoice__totals';

  function getScope() {
    return document.querySelector("main") || document.body;
  }

  function getMasterName() {
    var input = document.querySelector(
      '#pdf-company, #kitchen-pdf-company, [id$="pdf-company"], [data-pdf-company]'
    );

    return cleanText(input ? input.value : "") || "МастерРасчёт";
  }

  function getTitle() {
    var heading = document.querySelector("main h1, h1");
    return cleanText(heading ? heading.textContent : "") || cleanText(document.title) || "Смета";
  }

  // Значение ячейки с учётом полей ввода, select и чекбоксов.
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
          if (liveControl.checked) {
            var label = liveControl.closest("label");
            value = cleanText(
              (label ? label.textContent : "") ||
              liveControl.getAttribute("data-side") ||
              liveControl.value
            );
          }
        } else if (tag === "select") {
          var option = liveControl.options[liveControl.selectedIndex];
          value = cleanText(option ? option.textContent : liveControl.value);
        } else {
          value = cleanText(liveControl.value);
        }
      }

      var replacement = document.createElement("span");
      replacement.textContent = value;
      cloneControl.replaceWith(replacement);
    });

    return cleanText(clone.textContent);
  }

  function isActionCell(cell) {
    return cell.classList.contains("col-action") ||
      Boolean(cell.querySelector(".btn-remove")) ||
      Boolean(cell.querySelector("button"));
  }

  function collectTable() {
    var scope = getScope();
    var tables = Array.prototype.slice.call(scope.querySelectorAll("table")).filter(function (table) {
      if (table.closest(EXCLUDE_SELECTOR) || !isVisible(table)) {
        return false;
      }

      var body = table.querySelector("tbody");
      return Boolean(body && body.querySelectorAll("tr").length);
    });

    if (!tables.length) {
      return null;
    }

    // Приоритет — таблица сметы (позиции и цены), затем таблица деталей,
    // иначе таблица с наибольшим числом строк.
    var preferred = tables.filter(function (table) {
      return /estimate|bom|smeta/i.test(table.className);
    });

    if (!preferred.length) {
      preferred = tables.filter(function (table) {
        return /details-table/i.test(table.className);
      });
    }

    var table = preferred.length ? preferred[0] : tables.sort(function (a, b) {
      return b.querySelectorAll("tbody tr").length - a.querySelectorAll("tbody tr").length;
    })[0];

    var headerRow = table.querySelector("thead tr");
    var columns = headerRow
      ? Array.prototype.slice.call(headerRow.querySelectorAll("th, td"))
          .filter(function (cell) {
            return !isActionCell(cell);
          })
          .map(function (cell) {
            return cleanText(cell.textContent);
          })
      : [];

    var rows = Array.prototype.slice.call(table.querySelectorAll("tbody tr"))
      .filter(function (row) {
        return !row.closest(EXCLUDE_SELECTOR) && isVisible(row);
      })
      .map(function (row) {
        return Array.prototype.slice.call(row.querySelectorAll("td, th"))
          .filter(function (cell) {
            return !isActionCell(cell);
          })
          .map(getCellText);
      })
      .filter(function (cells) {
        return cells.some(function (cell) {
          return cell !== "";
        });
      });

    if (!rows.length) {
      return null;
    }

    var columnCount = columns.length;
    rows.forEach(function (cells) {
      columnCount = Math.max(columnCount, cells.length);
    });

    if (columns.length < columnCount) {
      for (var i = columns.length; i < columnCount; i += 1) {
        columns.push("Показатель " + (i + 1));
      }
    }

    return { columns: columns, rows: rows };
  }

  function collectTotals() {
    var scope = getScope();
    var totals = [];

    scope.querySelectorAll(".result").forEach(function (card) {
      if (card.closest(EXCLUDE_SELECTOR) || !isVisible(card)) {
        return;
      }

      var labelElement = card.querySelector(".result__label");
      var valueElement = card.querySelector(".result__value");
      var labelText = "";

      if (labelElement) {
        var labelClone = labelElement.cloneNode(true);
        labelClone.querySelectorAll(".result__note").forEach(function (note) {
          note.remove();
        });
        labelText = labelClone.textContent;
      }

      var label = cleanText(labelText);
      var value = cleanText(valueElement ? valueElement.textContent : card.textContent);

      if (label && value) {
        totals.push({ label: label, value: value });
      }
    });

    return totals;
  }

  // Данные текущего расчёта для generateSmetaPDF().
  window.collectSmetaData = function () {
    var table = collectTable();
    var totals = collectTotals();

    // Если таблицы деталей на странице нет, показатели расчёта
    // выводим как таблицу «Показатель — Значение».
    if (!table && totals.length) {
      return {
        title: getTitle(),
        masterName: getMasterName(),
        columns: ["Показатель", "Значение"],
        details: totals.map(function (item) {
          return [item.label, item.value];
        }),
        totals: [],
        filename: "smeta.pdf"
      };
    }

    return {
      title: getTitle(),
      masterName: getMasterName(),
      columns: table ? table.columns : [],
      details: table ? table.rows : [],
      totals: totals,
      filename: "smeta.pdf"
    };
  };

  /* ---------- Подключение кнопки «Скачать PDF» ---------- */

  var BUTTON_SELECTOR = "#download-pdf-btn, [data-pdf-export]";

  function handlePdfClick(event) {
    var button = event.currentTarget;

    if (typeof window.generateSmetaPDF !== "function") {
      return;
    }

    var data = window.collectSmetaData();

    window.generateSmetaPDF({
      title: data.title,
      masterName: data.masterName,
      date: new Date().toLocaleDateString("ru-RU"),
      columns: data.columns,
      details: data.details,
      totals: data.totals,
      filename: data.filename
    });

    if (button) {
      button.setAttribute("aria-busy", "true");
      window.setTimeout(function () {
        button.removeAttribute("aria-busy");
      }, 1000);
    }
  }

  function bindExistingButtons() {
    var bound = 0;

    document.querySelectorAll(BUTTON_SELECTOR).forEach(function (button) {
      if (button.dataset.pdfExportBound === "true") {
        return;
      }

      button.dataset.pdfExportBound = "true";
      button.addEventListener("click", handlePdfClick);
      bound += 1;
    });

    return bound;
  }

  function findActionsBlock() {
    return document.querySelector(".results .actions") ||
      document.querySelector(".export-panel__actions") ||
      document.querySelector(".actions");
  }

  var injected = false;

  function injectButton() {
    if (injected) {
      return true;
    }

    var actions = findActionsBlock();
    if (!actions) {
      return false;
    }

    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn--ghost";
    button.setAttribute("data-pdf-export", "");
    button.textContent = "📄 Скачать PDF";
    button.addEventListener("click", handlePdfClick);
    actions.appendChild(button);
    injected = true;

    return true;
  }

  function init() {
    // Страницы с собственной обработкой кнопки (кухня, ЛДСП и кромка)
    // только используют generateSmetaPDF() — здесь ничего не меняется.
    if (window.smetaPdfCustom) {
      return;
    }

    if (bindExistingButtons() > 0) {
      return;
    }

    if (!injectButton()) {
      // Блок действий может появиться позже (панель экспорта монтируется скриптом).
      var attempts = 0;
      var timer = window.setInterval(function () {
        attempts += 1;
        if (injectButton() || attempts >= 10) {
          window.clearInterval(timer);
        }
      }, 300);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.addEventListener("load", init);
})();
