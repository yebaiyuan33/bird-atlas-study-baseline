(() => {
  "use strict";

  const birds = window.ATLAS.birds;
  const pageSize = 12;
  const byId = (id) => document.getElementById(id);
  const searchForm = byId("searchForm");
  const queryInput = byId("query");
  const advancedForm = byId("advancedForm");
  const advancedPanel = byId("advancedPanel");
  const advancedToggle = byId("advancedToggle");
  const orderInput = byId("orderFilter");
  const familyInput = byId("familyFilter");
  const levelInput = byId("levelFilter");
  const colorInput = byId("colorFilter");
  const colorLabels = ["红橙", "黄", "绿", "青", "蓝", "紫", "近中性"];
  const grid = byId("resultsGrid");
  const dialog = byId("detailDialog");
  const pagination = byId("pagination");
  const summary = byId("resultsSummary");
  const activeFilters = byId("activeFilters");
  const emptyState = byId("emptyState");
  const fields = { query: "名称", order: "目", family: "科", level: "保护等级", color: "参考照片色系" };
  const filters = { query: "", order: "", family: "", level: "", color: "" };
  let currentPage = 1;
  let matchingBirds = birds;
  let openingCard;
  let openingScroll;

  function catalogState() {
    return {view:"catalog", arrangement:"taxonomy", page:currentPage, result_count:matchingBirds.length,
      order:filters.order, family:filters.family, level:filters.level, hue:filters.color,
      search_active:Boolean(filters.query), advanced_open:!advancedPanel.hidden};
  }
  window.AtlasBaselineState = catalogState;
  window.AtlasBaselineReady = () => {
    const cards = Array.from(grid.querySelectorAll(".bird-photo img"));
    if (!cards.length || !window.Specimen?.show) return false;
    const visible = cards.filter(image => {
      const r = image.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0;
    });
    return visible.length > 0 && visible.every(image => image.complete && image.naturalWidth > 0);
  };
  function action(type, fields) {
    window.AtlasStudyInteraction?.catalogAction(type, fields);
  }

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function button(className, label) {
    const node = element("button", className, label);
    node.type = "button";
    return node;
  }

  function populateSelect(select, placeholder, values, selected = "") {
    select.replaceChildren(new Option(placeholder, ""));
    for (const value of new Set(values.filter(Boolean))) {
      select.add(new Option(value, value));
    }
    select.value = [...select.options].some((option) => option.value === selected) ? selected : "";
  }

  function updateFamilies(selected = familyInput.value) {
    const scope = orderInput.value ? birds.filter((bird) => bird.ord === orderInput.value) : birds;
    populateSelect(familyInput, "全部科", scope.map((bird) => bird.fam), selected);
  }

  function syncInputs() {
    queryInput.value = filters.query;
    orderInput.value = filters.order;
    updateFamilies(filters.family);
    levelInput.value = filters.level;
    if (colorInput) colorInput.value = filters.color;
  }

  function normalize(value) {
    return String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  }

  function search() {
    const query = normalize(filters.query);
    const colorBin = filters.color ? colorLabels.indexOf(filters.color) : -1;
    matchingBirds = birds.filter((bird) =>
      (!query || normalize(bird.name).includes(query) || normalize(bird.sci).includes(query)) &&
      (!filters.order || bird.ord === filters.order) &&
      (!filters.family || bird.fam === filters.family) &&
      (!filters.level || bird.level === filters.level) &&
      (!filters.color || bird.bins.includes(colorBin))
    );
    currentPage = 1;
    render();
  }

  function clearAll() {
    for (const key of Object.keys(filters)) filters[key] = "";
    syncInputs();
    search();
    action("filter_change", {source:"reset"});
    queryInput.focus();
  }

  function renderActiveFilters() {
    activeFilters.replaceChildren();
    for (const [key, value] of Object.entries(filters)) {
      if (!value) continue;
      const label = fields[key] + " · " + value;
      const chip = button("filter-chip", label);
      const cross = element("span", "chip-remove", " ×");
      cross.setAttribute("aria-hidden", "true");
      chip.append(cross);
      chip.setAttribute("aria-label", "移除条件：" + label);
      chip.addEventListener("click", () => {
        filters[key] = "";
        syncInputs();
        search();
        action("filter_change", {source:"remove_filter", field:key});
        (activeFilters.querySelector("button") || queryInput).focus({ preventScroll: true });
      });
      activeFilters.append(chip);
    }
    activeFilters.hidden = !activeFilters.childElementCount;
  }

  function createCard(bird) {
    const card = button("bird-card");
    card.dataset.id = String(bird.id);
    const [width, height] = bird.size;
    card.style.setProperty("--photo-ratio", String(width / height));
    card.setAttribute("aria-haspopup", "dialog");
    const frame = element("span", "bird-photo");
    const photo = element("img");
    photo.src = bird.assets[1];
    photo.alt = "";
    photo.decoding = "async";
    frame.append(photo);
    card.append(frame, element("span", "bird-name", bird.name));
    card.addEventListener("click", () => openDetail(bird, card));
    return card;
  }

  function pageButton(label, target, className) {
    const node = button("page-button " + className, String(label));
    const lastPage = Math.ceil(matchingBirds.length / pageSize);
    node.disabled = target < 1 || target > lastPage;
    if (className === "page-number") {
      node.setAttribute("aria-label", "第 " + target + " 页");
      if (target === currentPage) node.setAttribute("aria-current", "page");
    }
    node.addEventListener("click", () => {
      if (target === currentPage) return;
      currentPage = target;
      render();
      action("navigation_action", {source:"pagination", target_page:target});
      summary.focus({ preventScroll: true });
      summary.scrollIntoView({ block: "nearest" });
    });
    return node;
  }

  function renderPagination() {
    const lastPage = Math.ceil(matchingBirds.length / pageSize);
    pagination.replaceChildren();
    pagination.hidden = lastPage <= 1;
    if (lastPage <= 1) return;
    pagination.append(pageButton("上一页", currentPage - 1, "page-prev"));
    const pages = new Set([1, currentPage - 1, currentPage, currentPage + 1, lastPage]);
    if (currentPage < 3) pages.add(3);
    if (currentPage > lastPage - 2) pages.add(lastPage - 2);
    let previous = 0;
    for (const page of [...pages].filter((n) => n >= 1 && n <= lastPage).sort((a, b) => a - b)) {
      if (previous && page > previous + 1) {
        const gap = element("span", "page-ellipsis", "…");
        gap.setAttribute("aria-hidden", "true");
        pagination.append(gap);
      }
      pagination.append(pageButton(page, page, "page-number"));
      previous = page;
    }
    pagination.append(pageButton("下一页", currentPage + 1, "page-next"));
  }

  function render() {
    renderActiveFilters();
    const first = (currentPage - 1) * pageSize;
    const visible = matchingBirds.slice(first, first + pageSize);
    summary.textContent = matchingBirds.length
      ? "共 " + matchingBirds.length + " 种 · 当前显示 " + (first + 1) + "–" + (first + visible.length) + " 种"
      : "共 0 种";
    const rows = [];
    for (let i = 0; i < visible.length; i += 4) {
      const group = visible.slice(i, i + 4);
      const row = element("div", "photo-row");
      if (group.length < 4) row.style.width = (25 * group.length) + "%";
      row.append(...group.map(createCard));
      rows.push(row);
    }
    grid.replaceChildren(...rows);
    grid.hidden = !visible.length;
    emptyState.hidden = Boolean(visible.length);
    renderPagination();
  }


  // Use the same light-to-dark palette as the photo condition's initial setting.
  window.AtlasView = {palette: bird => window.AtlasSort.palette(bird, "light")};
  window.Specimen.mount(byId("specimen"), null);
  function openDetail(bird, card) {
    openingCard = card;
    openingScroll = {top: window.scrollY, left: window.scrollX};
    dialog.dataset.birdId = String(bird.id);
    dialog.showModal();
    window.Specimen.show(bird);
    window.AtlasStudyInteraction?.detailOpened(bird.id);
    dialog.scrollTop = 0;
    byId("closeDetail").focus({preventScroll: true});
  }
  byId("closeDetail").addEventListener("click", () => dialog.close());
  byId("homeTitle").addEventListener("click", clearAll);
  byId("atlasStats").textContent = birds.length + " 种 / " + new Set(birds.map(b => b.ord)).size + " 目 / " + new Set(birds.map(b => b.fam)).size + " 科";

  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener("close", () => {
    window.AtlasStudyInteraction?.detailClosed();
    window.Specimen.reset();
    if (!openingCard) return;
    openingCard.focus({ preventScroll: true });
    window.scrollTo({ ...openingScroll, behavior: "instant" });
  });

  function submitSearch(includeAdvanced, source) {
    filters.query = queryInput.value.trim();
    if (includeAdvanced) {
      filters.order = orderInput.value;
      filters.family = familyInput.value;
      filters.level = levelInput.value;
      if (colorInput) filters.color = colorInput.value;
    }
    search();
    action(source === "advanced_apply" ? "filter_change" : "navigation_action", {source});
  }
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitSearch(!advancedPanel.hidden, "search_submit");
  });
  advancedForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitSearch(true, "advanced_apply");
  });

  orderInput.addEventListener("change", () => updateFamilies());
  byId("clearFilters").addEventListener("click", clearAll);
  for (const node of document.querySelectorAll("[data-clear-filters]")) {
    if (node !== byId("clearFilters")) node.addEventListener("click", clearAll);
  }
  advancedToggle.setAttribute("aria-controls", advancedPanel.id);
  advancedToggle.setAttribute("aria-expanded", String(!advancedPanel.hidden));
  advancedToggle.addEventListener("click", () => {
    advancedPanel.hidden = !advancedPanel.hidden;
    advancedToggle.setAttribute("aria-expanded", String(!advancedPanel.hidden));
    action("navigation_action", {source:"advanced_toggle"});
  });
  summary.tabIndex = -1;
  summary.setAttribute("aria-live", "polite");
  if (colorInput) populateSelect(colorInput, "全部色系", colorLabels);
  populateSelect(orderInput, "全部目", birds.map((bird) => bird.ord));
  populateSelect(levelInput, "全部等级", [...new Set(birds.map((bird) => bird.level))].sort());
  syncInputs();
  render();
})();
