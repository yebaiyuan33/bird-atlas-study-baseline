(() => {
  "use strict";
  const I = window.AtlasI18n;
  const t = I.t;
  const text = (zh, en) => I.language() === "en" ? en : zh;
  let host, bird, ui;

  function el(tag, cls, value) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value != null) node.textContent = value;
    return node;
  }

  function mount(container, initialBird) {
    host = typeof container === "string" ? document.querySelector(container) : container;
    if (!host) throw new Error("Specimen requires a container.");
    host.innerHTML = `
      <div class="sp-empty" hidden></div>
      <section class="sp-content sp-redesigned">
        <header class="sp-identity">
          <div class="sp-header"><h2></h2><span class="sp-number"></span></div>
          <p class="sp-latin" lang="la"></p><div class="sp-taxon"><span></span><span></span></div>
        </header>
        <div class="sp-media">
          <figure class="sp-photo"><div class="sp-plate"></div></figure>
          <section class="sp-intro"><h3></h3><p></p></section>
          <dl class="sp-population"></dl><section class="sp-family" hidden><h3></h3><p></p></section>
        </div>
        <div class="sp-notes">
          <section class="sp-palette-panel" aria-labelledby="specimen-palette-heading">
            <div class="sp-section-head"><h3 id="specimen-palette-heading"></h3></div>
            <ul class="sp-swatches" aria-labelledby="specimen-palette-heading"></ul>
          </section>
          <div class="sp-ecology"></div>
        </div>
        <div class="sp-provenance"></div>
      </section>`;
    const get = selector => host.querySelector(selector);
    ui = {
      name: get("h2"), number: get(".sp-number"), latin: get(".sp-latin"), taxon: get(".sp-taxon"),
      plate: get(".sp-plate"), swatches: get(".sp-swatches"), colourTitle: get(".sp-section-head h3"),
      intro: get(".sp-intro p"), introTitle: get(".sp-intro h3"), population: get(".sp-population"),
      family: get(".sp-family"), ecology: get(".sp-ecology"), provenance: get(".sp-provenance"),
      empty: get(".sp-empty"), content: get(".sp-content")
    };
    show(initialBird);
    return window.Specimen;
  }

  function renderPhoto(species) {
    const photo = el("img", "sp-original");
    const status = el("span", "sp-status", text("正在加载照片…", "Loading photograph…"));
    status.setAttribute("role", "status");
    photo.alt = I.birdName(species) + text("的原始参考照片", " reference photograph");
    photo.addEventListener("load", () => { status.hidden = true; });
    photo.addEventListener("error", () => {
      if (!ui.plate.contains(photo)) return;
      photo.hidden = true;
      status.textContent = t("imageError");
      window.AtlasStudyInteraction?.failure("detail_image", species.id, "original");
    });
    ui.plate.replaceChildren(photo, status);
    photo.src = species.assets[1];
  }

  function show(species) {
    if (!host) throw new Error("Call Specimen.mount first.");
    bird = species || null;
    ui.empty.hidden = !!bird;
    ui.content.hidden = !bird;
    if (!bird) {
      ui.empty.textContent = t("specimenEmpty");
      ui.plate.replaceChildren();
      return;
    }
    ui.content.setAttribute("aria-label", t("detail"));
    ui.name.textContent = I.birdName(bird);
    ui.number.textContent = "№ " + String(bird.id).padStart(3, "0");
    const isEnglish = I.language() === "en";
    ui.latin.textContent = isEnglish ? bird.name : bird.sci;
    ui.latin.lang = isEnglish ? "zh-CN" : "la";
    ui.taxon.children[0].textContent = I.taxon(bird.ord) + " / " + I.taxon(bird.fam);
    ui.taxon.children[1].textContent = t(bird.level === "一级" ? "classI" : "classII");

    renderPhoto(bird);
    ui.colourTitle.textContent = text("照片色卡", "Photo palette");
    ui.swatches.replaceChildren(...window.AtlasSort.palette(bird, "light").map(({hex}) => {
      const sample = el("li", "sp-colour-sample");
      const ink = el("span", "sp-colour-ink");
      ink.style.backgroundColor = hex;
      ink.setAttribute("aria-hidden", "true");
      sample.append(ink, el("span", "sp-colour-code", hex));
      return sample;
    }));

    ui.introTitle.textContent = t("introduction");
    ui.intro.textContent = window.BIRD_INTROS?.[bird.id]?.[I.language()] || t("introPending");
    renderPopulation();
    const familyIntro = window.AtlasVisuals?.familyIntro?.(bird.fam);
    ui.family.hidden = !familyIntro;
    if (familyIntro) {
      ui.family.querySelector("h3").textContent = text("所属科 · ", "Family · ") + I.taxon(bird.fam);
      ui.family.querySelector("p").textContent = familyIntro;
    }
    ui.ecology.replaceChildren(window.AtlasEcology.render(bird, {full:true, concise:true}));
    ui.provenance.replaceChildren(window.AtlasEcology.renderSources(bird, {inline:true}));
  }

  function renderPopulation(){
    const record=window.ATLAS_POPULATION?.byId?.[bird.id];
    const english={"未知（官方）":"Unknown (official)","未提供（官方）":"Not provided (official)","待核对":"Pending verification","减少":"Decreasing","增加":"Increasing","稳定":"Stable","未知":"Unknown"};
    const categories={LC:"Least Concern",NT:"Near Threatened",VU:"Vulnerable",EN:"Endangered",CR:"Critically Endangered",DD:"Data Deficient"};
    const fields=[
      ["mature",text("全球成熟个体数量（只）","Global mature individuals")],
      ["trend",text("全球种群趋势","Global population trend")],
      ["iucn",text("IUCN全球等级","Global IUCN status")]
    ];
    ui.population.replaceChildren();
    fields.forEach(([key,label])=>{
      const cell=el("div","sp-population-item sp-population-"+key),raw=record?.[key];
      let value=raw||text("暂无数据","Not available");
      if(I.language()==="en"&&raw){
        const code=key==="iucn"?raw.match(/\b(LC|NT|VU|EN|CR|DD)\b/)?.[0]:null;
        value=code?code+" · "+categories[code]:(english[raw]||raw);
      }
      cell.append(el("dt","",label),el("dd","",value));ui.population.append(cell);
    });
  }

  window.Specimen = {
    mount, show,
    refresh() { if (host && bird) show(bird); },
    reset() { if (host) show(null); }
  };
})();
