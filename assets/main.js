// Поиск по карточкам каталога на главной странице.
const searchInput = document.querySelector("[data-search-input]");
const catalogCards = document.querySelectorAll("[data-search-card]");
const emptyMessage = document.querySelector("[data-search-empty]");
const categories = document.querySelectorAll("[data-category]");

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

function filterCards() {
  if (!searchInput || !catalogCards.length) {
    return;
  }

  const query = normalizeText(searchInput.value);
  let visibleCount = 0;

  catalogCards.forEach((card) => {
    const haystack = normalizeText(card.dataset.search || card.textContent);
    const isVisible = !query || haystack.includes(query);

    card.classList.toggle("is-hidden-by-search", !isVisible);
    card.hidden = !isVisible;

    if (isVisible) {
      visibleCount += 1;
    }
  });

  categories.forEach((category) => {
    const visibleCards = category.querySelectorAll('[data-search-card]:not([hidden])');
    const cardsContainer = category.querySelector(".cards");
    const isEmptyCategory = visibleCards.length === 0;

    category.hidden = isEmptyCategory && Boolean(query);

    if (cardsContainer) {
      cardsContainer.classList.toggle("is-empty", isEmptyCategory && Boolean(query));
    }
  });

  if (emptyMessage) {
    emptyMessage.classList.toggle("is-visible", visibleCount === 0);
  }
}

if (searchInput) {
  searchInput.addEventListener("input", filterCards);
  searchInput.addEventListener("search", filterCards);
}
