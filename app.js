/* ==========================================================================
   AntibioticApp Web — Motor SPA / PWA sobre los 862 registros reales del APK
   ========================================================================== */
(() => {
  const RAW = window.ABX_DATA;
  if (!RAW || !RAW.sections) return;

  const SEC_META = {
    tratamientos:    { label: 'Tratamientos actualizados', short: 'Tratamientos', icon: 'fa-clipboard-check', desc: 'Guías actualizadas para tratamientos antibióticos' },
    antimicrobianos: { label: 'Antimicrobianos', short: 'Antimicrobianos', icon: 'fa-capsules', desc: 'Información sobre antibióticos y espectro antimicrobiano' },
    profilaxis:      { label: 'Profilaxis quirúrgicas', short: 'Profilaxis', icon: 'fa-shield-halved', desc: 'Profilaxis antibiótica quirúrgica y procedimientos' },
    hiv:             { label: 'HIV y Hepatitis', short: 'HIV y Hepatitis', icon: 'fa-ribbon', desc: 'Tratamientos recomendados en VIH y hepatitis virales' },
    vacunas:         { label: 'Vacunas', short: 'Vacunas', icon: 'fa-syringe', desc: 'Esquemas y recomendaciones de vacunación' },
    control:         { label: 'Control de infecciones', short: 'Control inf.', icon: 'fa-hands-bubbles', desc: 'Aislamientos y prevención de infecciones' },
    coronavirus:     { label: 'Coronavirus', short: 'Coronavirus', icon: 'fa-virus', desc: 'Guías clínicas de manejo COVID-19' },
    dengue:          { label: 'Dengue', short: 'Dengue', icon: 'fa-mosquito', desc: 'Abordaje clínico y manejo de dengue' },
    microbiologia:   { label: 'Microbiología', short: 'Microbiología', icon: 'fa-bacterium', desc: 'Microorganismos, resistencia y diagnóstico' }
  };

  /* ---------- Utilidades ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const fmtNum = (n, d = 2) => Number.isFinite(n) ? n.toFixed(d).replace('.', ',') : '—';
  const fmtDate = (ts) => {
    if (!ts || ts < 1e11) return '';
    try {
      return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts));
    } catch { return ''; }
  };

  function loadLS(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  }
  function saveLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hide');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hide'), 2200);
  }

  /* ---------- Estado persistente ---------- */
  const store = {
    theme: loadLS('abxapp_theme', 'marino'),
    favs: loadLS('abxapp_favs', []), // ["sec:id"]
    notes: loadLS('abxapp_notes', [
      {
        id: 'n-welcome',
        title: 'Plan de tratamiento inicial',
        body: 'Revisar la indicación, la dosis según función renal (AntibiotiCalc) y la duración prevista del tratamiento.',
        color: 1,
        pinned: false,
        ref: null,
        updated: Date.now()
      }
    ]),
    profile: loadLS('abxapp_profile', { name: 'Profesional de Salud', role: 'Médico / Guardia', initials: 'DR' }),
    renal: loadLS('abxapp_renal', { weight: 65, height: 165, age: 45, cr: 1.0, sex: 'M', race: 'other', algo: 'auto' }),
    hepatic: loadLS('abxapp_hep', { bili: 1, alb: 1, inr: 1, asc: 1, enc: 1 }),
    qsofa: loadLS('abxapp_qsofa', { mode: 'criteria', rr: 0, sbp: 0, ams: 0, rrVal: 18, sbpVal: 120 }),
    spaceTab: 'notes',
    spaceQuery: '',
    inlineNoteIdx: {}
  };

  /* ---------- Índice rápido en memoria (<10 ms) ---------- */
  const ALL_ITEMS = [];
  const ITEM_MAP = new Map();
  const DRUG_INDEX = new Map(); // nombre normalizado -> { sec, id, name }

  for (const [sec, arr] of Object.entries(RAW.sections)) {
    for (const item of arr) {
      const title = item.p[item.p.length - 1] || item.p[0] || 'Sin título';
      const parent = item.p.slice(0, -1).join(' → ');
      const bodyText = item.c.map(([t, b]) => `${t} ${b}`).join(' ') + ' ' + item.d.map(([t, b]) => `${t} ${b}`).join(' ');
      const rec = {
        sec,
        id: item.id,
        p: item.p,
        title,
        parent,
        c: item.c,
        d: item.d,
        s: item.s,
        r: item.r,
        u: item.u || 0,
        _t: norm(`${title} ${parent}`),
        _all: norm(`${title} ${parent} ${bodyText}`)
      };
      ALL_ITEMS.push(rec);
      ITEM_MAP.set(`${sec}:${item.id}`, rec);

      if (sec === 'antimicrobianos' && item.p[0]) {
        const clean = item.p[0].replace(/\s*\([^)]*\)/g, '').trim();
        const k = norm(clean);
        if (k.length >= 4 && !DRUG_INDEX.has(k)) {
          DRUG_INDEX.set(k, { sec, id: item.id, name: clean });
        }
      }
    }
  }

  /* Regex para auto-enlazar antimicrobianos dentro de tratamientos */
  const sortedDrugNames = [...DRUG_INDEX.keys()].sort((a, b) => b.length - a.length).slice(0, 140);
  const DRUG_RE = sortedDrugNames.length
    ? new RegExp(`(?<![\\p{L}\\p{N}])(${sortedDrugNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
    : null;

  /* ---------- Cálculo Renal (AntibiotiCalc) ---------- */
  function computeRenal() {
    const { weight, height, age, cr, sex, algo } = store.renal;
    const hM = Math.max(0.5, height / 100);
    const bmi = weight / (hM * hM);
    const inchesOver60 = (height / 2.54) - 60;
    const ideal = Math.max(35, (sex === 'M' ? 50 : 45.5) + 2.3 * inchesOver60);
    const adj = ideal + 0.4 * (weight - ideal);

    let nutLabel = 'Normal', nutPct = 30, nutColor = '#22865B';
    if (bmi < 18.5) { nutLabel = 'Bajo peso'; nutPct = 10; nutColor = '#3D6B99'; }
    else if (bmi < 25) { nutLabel = 'Normal'; nutPct = 30; nutColor = '#22865B'; }
    else if (bmi < 30) { nutLabel = 'Sobrepeso'; nutPct = 50; nutColor = '#C47D18'; }
    else if (bmi < 35) { nutLabel = 'Obesidad I'; nutPct = 72; nutColor = '#D97724'; }
    else { nutLabel = 'Obesidad II+'; nutPct = 90; nutColor = '#C84B4B'; }

    const cg = (w) => ((140 - age) * w / (72 * Math.max(0.1, cr))) * (sex === 'F' ? 0.85 : 1);
    const k = sex === 'F' ? 0.7 : 0.9;
    const a = sex === 'F' ? -0.241 : -0.302;
    const ckdEpi = 142 * Math.pow(Math.min(cr / k, 1), a) * Math.pow(Math.max(cr / k, 1), -1.2) * Math.pow(0.9938, age) * (sex === 'F' ? 1.012 : 1);

    let mode = algo;
    if (mode === 'auto') {
      if (bmi < 18.5) mode = 'real';
      else if (bmi >= 30) mode = 'adj';
      else mode = 'ideal';
    }

    let fg = cg(ideal), label = 'Cockcroft-Gault - Peso ideal';
    if (mode === 'real') { fg = cg(weight); label = 'Cockcroft-Gault - Peso real'; }
    else if (mode === 'adj') { fg = cg(adj); label = 'Cockcroft-Gault - Peso ajustado'; }
    else if (mode === 'ckdepi') { fg = ckdEpi; label = 'CKD-EPI 2021'; }

    return { fg: Math.max(0, fg), label, bmi, ideal, adj, nutLabel, nutPct, nutColor };
  }

  function matchFgBand(title, fg) {
    const t = norm(title);
    if (t.includes('hemodialisis') || t.includes('dialisis') || t.includes('hd')) return false;
    if (t.includes('> 50') || t.includes('>50')) return fg > 50;
    if (t.includes('50') && t.includes('30')) return fg <= 50 && fg >= 30;
    if (t.includes('10') && t.includes('30')) return fg < 30 && fg >= 10;
    if (t.includes('< 10') || t.includes('<10')) return fg < 10;
    return false;
  }

  function computeHepatic() {
    const h = store.hepatic;
    const pts = h.bili + h.alb + h.inr + h.asc + h.enc;
    const cls = pts <= 6 ? 'A' : pts <= 9 ? 'B' : 'C';
    const desc = cls === 'A' ? 'Enfermedad hepática bien compensada' : cls === 'B' ? 'Compromiso funcional significativo' : 'Enfermedad descompensada (ajustar fármacos hepáticos)';
    return { pts, cls, desc };
  }

  function computeQsofa() {
    const q = store.qsofa;
    const pts = q.mode === 'criteria'
      ? (q.rr + q.sbp + q.ams)
      : ((q.rrVal >= 22 ? 1 : 0) + (q.sbpVal <= 100 ? 1 : 0) + q.ams);
    return { pts };
  }

  /* ---------- Markdown clínico + auto-links de fármacos ---------- */
  function linkDrugsInText(htmlSafe) {
    if (!DRUG_RE) return htmlSafe;
    // Evitar tocar dentro de etiquetas HTML ya generadas
    return htmlSafe.split(/(<[^>]+>)/g).map((part) => {
      if (part.startsWith('<')) return part;
      return part.replace(DRUG_RE, (m) => {
        const hit = DRUG_INDEX.get(norm(m));
        if (!hit) return m;
        return `<a class="drug-link" href="#/item/${hit.sec}/${hit.id}">${m}</a>`;
      });
    }).join('');
  }

  function renderMd(raw, autoLink = true) {
    if (!raw) return '';
    const lines = String(raw).replace(/\r\n/g, '\n').split('\n');
    let out = '';
    let inList = false;

    const fmtInline = (s) => {
      let x = esc(s);
      x = x.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a class="drug-link" href="$2" target="_blank" rel="noopener noreferrer">$1 ↗</a>');
      x = x.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      x = x.replace(/(^|[\s(>])_([^_]+)_(?=[\s.,;:)<]|$)/g, '$1<em>$2</em>');
      return autoLink ? linkDrugsInText(x) : x;
    };

    for (const line of lines) {
      const tr = line.trim();
      if (!tr) {
        if (inList) { out += '</ul>'; inList = false; }
        continue;
      }
      if (/^[-*•]\s+/.test(tr)) {
        if (!inList) { out += '<ul class="rx-list">'; inList = true; }
        out += `<li>${fmtInline(tr.replace(/^[-*•]\s+/, ''))}</li>`;
      } else if (tr.startsWith('>')) {
        if (inList) { out += '</ul>'; inList = false; }
        out += `<div class="muted" style="padding-inline-start:.7rem;border-inline-start:3px solid var(--ui-border);margin:.25rem 0;">${fmtInline(tr.replace(/^>\s*/, ''))}</div>`;
      } else if (/^#{1,3}\s+/.test(tr)) {
        if (inList) { out += '</ul>'; inList = false; }
        out += `<div class="rx-head">${fmtInline(tr.replace(/^#{1,3}\s+/, ''))}</div>`;
      } else {
        if (inList) { out += '</ul>'; inList = false; }
        out += `<p class="body-text" style="margin:.25rem 0;">${fmtInline(tr)}</p>`;
      }
    }
    if (inList) out += '</ul>';
    return out;
  }

  /* ---------- Tema (Modern Web Guidance: dark-mode-toggle) ---------- */
  function applyTheme(choice, persist = true) {
    store.theme = choice;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (choice === 'system') {
      meta.content = 'light dark';
      document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'grafito' : 'marino';
    } else if (choice === 'grafito') {
      meta.content = 'dark';
      document.documentElement.dataset.theme = 'grafito';
    } else {
      meta.content = 'light';
      document.documentElement.dataset.theme = choice;
    }
    if (persist) saveLS('abxapp_theme', choice);
  }

  /* ---------- Topbar y Bottom Nav ---------- */
  function setActiveTab(tab) {
    document.querySelectorAll('#bottomNav a').forEach((a) => {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function renderTopbar({ back = null, icon = null, title = 'AntibioticApp', sub = '', favKey = null, calc = false, editor = null }) {
    const tb = $('topbar');
    if (editor) {
      tb.innerHTML = `
        <button type="button" class="tb-btn" id="edBack" aria-label="Volver"><i class="fa-solid fa-arrow-left"></i></button>
        <div class="tb-title"><span class="tb-main">${esc(title)}</span></div>
        <div class="tb-actions">
          <button type="button" class="tb-btn" id="edPin" aria-pressed="${editor.pinned}" title="Fijar en inicio"><i class="fa-solid fa-thumbtack"></i></button>
          <button type="button" class="tb-btn" id="edDel" title="Eliminar nota"><i class="fa-solid fa-trash"></i></button>
        </div>`;
      return;
    }

    const isFav = favKey ? store.favs.includes(favKey) : false;
    tb.innerHTML = `
      ${back ? `<button type="button" class="tb-btn" id="tbBack" aria-label="Volver"><i class="fa-solid fa-arrow-left"></i></button>` : ''}
      <div class="tb-title">
        ${icon ? `<i class="fa-solid ${icon}" aria-hidden="true"></i>` : ''}
        <div style="min-inline-size:0;">
          <span class="tb-main">${esc(title)}</span>
          ${sub ? `<span class="tb-sub">${esc(sub)}</span>` : ''}
        </div>
      </div>
      <div class="tb-actions">
        ${calc ? `<button type="button" class="tb-calc-btn" popovertarget="calcMenu" aria-label="Cambiar calculadora"><i class="fa-solid fa-calculator"></i><i class="fa-solid fa-chevron-down" style="font-size:.65rem;"></i></button>` : ''}
        ${favKey ? `<button type="button" class="tb-btn" id="tbFav" aria-pressed="${isFav}" aria-label="Guardar en favoritos"><i class="fa-${isFav ? 'solid' : 'regular'} fa-star"></i></button>` : ''}
        ${!calc ? `<button type="button" class="tb-btn" id="tbSearch" aria-label="Buscar (/)"><i class="fa-solid fa-magnifying-glass"></i></button>` : ''}
        <button type="button" class="tb-avatar" id="tbProfile" aria-label="Perfil y configuración">${esc(store.profile.initials || 'DR')}</button>
      </div>`;

    $('tbBack')?.addEventListener('click', () => {
      if (back === 'history' && history.length > 1) history.back();
      else location.hash = back === 'history' ? '#/inicio' : back;
    });
    $('tbSearch')?.addEventListener('click', openSearch);
    $('tbProfile')?.addEventListener('click', openProfile);
    $('tbFav')?.addEventListener('click', () => {
      const idx = store.favs.indexOf(favKey);
      if (idx >= 0) { store.favs.splice(idx, 1); toast('Quitado de favoritos'); }
      else { store.favs.push(favKey); toast('Guardado en favoritos ★'); }
      saveLS('abxapp_favs', store.favs);
      renderRoute();
    });
  }

  /* ---------- Vistas ---------- */
  function renderInicio() {
    setActiveTab('contenido');
    renderTopbar({ title: 'AntibioticApp', sub: `${ALL_ITEMS.length} fichas clínicas offline` });

    const pinned = store.notes.filter((n) => n.pinned);
    const gridCats = ['profilaxis', 'hiv', 'vacunas', 'control', 'coronavirus', 'dengue', 'microbiologia'];

    $('view').innerHTML = `
      ${pinned.length ? `
        <div class="section-label">Notas fijadas</div>
        <div class="pinned-strip">
          ${pinned.map((n) => `
            <article class="note-card bg-${n.color || 1}" data-open-note="${n.id}">
              <h3 class="note-title">${esc(n.title || 'Sin título')}</h3>
              <p class="note-body">${esc(n.body)}</p>
            </article>`).join('')}
        </div>` : ''}

      <section class="hero">
        <div>
          <h2>Tratamientos actualizados</h2>
          <p>Guías actualizadas para tratamientos antibióticos (${RAW.sections.tratamientos.length} fichas)</p>
          <a class="btn-pill" href="#/sec/tratamientos">Ver guías <i class="fa-solid fa-arrow-right"></i></a>
        </div>
        <i class="fa-solid fa-clipboard-check hero-ico" aria-hidden="true"></i>
      </section>

      <section class="hero warm">
        <div>
          <h2>Antimicrobianos</h2>
          <p>Dosis por filtrado glomerular y espectro (${RAW.sections.antimicrobianos.length} fichas)</p>
          <a class="btn-pill" href="#/sec/antimicrobianos">Ver antibióticos <i class="fa-solid fa-arrow-right"></i></a>
        </div>
        <i class="fa-solid fa-capsules hero-ico" aria-hidden="true"></i>
      </section>

      <div class="tile-grid">
        ${gridCats.map((k) => {
          const m = SEC_META[k];
          const count = (RAW.sections[k] || []).length;
          return `<a class="tile" href="#/sec/${k}"><i class="fa-solid ${m.icon}" aria-hidden="true"></i><span>${esc(m.label)}<small class="li-sub">${count} fichas</small></span></a>`;
        }).join('')}
      </div>
    `;

    $('view').querySelectorAll('[data-open-note]').forEach((el) => {
      el.addEventListener('click', () => { location.hash = `#/nota/${el.dataset.openNote}`; });
    });
  }

  function renderSection(secKey, pathParts) {
    const meta = SEC_META[secKey];
    const items = ALL_ITEMS.filter((it) => it.sec === secKey);
    if (!meta) { location.hash = '#/inicio'; return; }

    setActiveTab('contenido');
    const depth = pathParts.length;
    const filtered = items.filter((it) => pathParts.every((seg, i) => it.p[i] === seg));
    const backUrl = depth === 0 ? '#/inicio' : `#/sec/${secKey}/${pathParts.slice(0, -1).map(encodeURIComponent).join('/')}`;

    renderTopbar({
      back: backUrl,
      icon: meta.icon,
      title: depth ? pathParts[depth - 1] : meta.label,
      sub: depth ? `${meta.short} · ${filtered.length} fichas` : `${filtered.length} fichas disponibles`
    });

    // Agrupar por p[depth]
    const groups = new Map();
    for (const it of filtered) {
      const seg = it.p[depth] || it.title;
      if (!groups.has(seg)) groups.set(seg, []);
      groups.get(seg).push(it);
    }

    const entries = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));

    const renderListHtml = (q = '') => {
      const nq = norm(q);
      const vis = nq ? entries.filter(([name]) => norm(name).includes(nq)) : entries;
      if (!vis.length) return `<div class="empty"><i class="fa-solid fa-magnifying-glass"></i>Sin coincidencias para "${esc(q)}"</div>`;
      return vis.map(([name, list]) => {
        if (list.length === 1 && list[0].p.length <= depth + 1) {
          const it = list[0];
          const hasDose = it.d.length > 0;
          return `
            <a class="list-item" href="#/item/${secKey}/${it.id}">
              <span class="li-ico"><i class="fa-solid ${hasDose ? 'fa-capsules' : meta.icon}"></i></span>
              <span class="li-body">
                <span class="li-title">${esc(name)}</span>
                <span class="li-sub">${it.c.length} secciones${hasDose ? ' · Ajuste renal' : ''}${it.r ? ` · ${esc(it.r)}` : ''}</span>
              </span>
              <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </a>`;
        }
        const nextHash = `#/sec/${secKey}/${[...pathParts, name].map(encodeURIComponent).join('/')}`;
        return `
          <a class="list-item" href="${nextHash}">
            <span class="li-ico"><i class="fa-solid fa-folder-open"></i></span>
            <span class="li-body">
              <span class="li-title">${esc(name)}</span>
              <span class="li-sub">${list.length} ${list.length === 1 ? 'ficha' : 'fichas'}</span>
            </span>
            <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </a>`;
      }).join('');
    };

    $('view').innerHTML = `
      <div class="search-pill">
        <i class="fa-solid fa-filter" aria-hidden="true"></i>
        <input type="search" id="secFilter" placeholder="Filtrar en ${esc(depth ? pathParts[depth - 1] : meta.short)}…" autocomplete="off" />
      </div>
      <div class="list" id="secList">${renderListHtml()}</div>
    `;

    $('secFilter').addEventListener('input', (e) => {
      $('secList').innerHTML = renderListHtml(e.target.value);
    });
  }

  function renderItem(secKey, id) {
    const key = `${secKey}:${id}`;
    const item = ITEM_MAP.get(key);
    const meta = SEC_META[secKey] || { label: 'Contenido', icon: 'fa-file-lines' };
    if (!item) { location.hash = '#/inicio'; return; }

    setActiveTab('contenido');
    renderTopbar({
      back: 'history',
      icon: meta.icon,
      title: meta.short,
      sub: item.p[0] || '',
      favKey: key
    });

    const renal = computeRenal();
    const linkedNotes = store.notes.filter((n) => n.ref && n.ref.key === key);
    const noteIdx = Math.min(store.inlineNoteIdx[key] || 0, Math.max(0, linkedNotes.length - 1));
    const activeNote = linkedNotes[noteIdx] || null;

    const doseHtml = item.d.length ? `
      <section class="fg-card">
        <h2>Filtrado glomerular</h2>
        <p>Dosis resaltada según AntibiotiCalc: <strong>${fmtNum(renal.fg)} ml/min</strong> (${esc(renal.label)})</p>
        <div class="fg-grid">
          ${item.d.map(([t, body]) => {
            const isHd = norm(t).includes('hemodialisis') || norm(t).includes('dialisis');
            const active = matchFgBand(t, renal.fg);
            return `
              <div class="fg-cell ${isHd ? 'wide' : ''} ${active ? 'is-active' : ''}">
                <span class="fg-label">${esc(t)}</span>
                <span class="fg-dose">${esc(body)}</span>
              </div>`;
          }).join('')}
        </div>
        <div class="fg-foot">
          <a href="#/calc/renal"><i class="fa-solid fa-calculator"></i> Ajustar FG en AntibiotiCalc</a>
          <button type="button" class="icon-btn" id="btnShareDose" title="Copiar dosis"><i class="fa-solid fa-share-nodes"></i></button>
        </div>
      </section>` : '';

    const noteHtml = activeNote ? `
      <section class="inline-note bg-${activeNote.color || 4}">
        <header>
          <h3>${esc(activeNote.title || 'Nota clínica')}</h3>
          ${linkedNotes.length > 1 ? `<div style="display:flex;align-items:center;gap:.3rem;">
            <button type="button" class="icon-btn" id="prevNote" aria-label="Nota anterior"><i class="fa-solid fa-chevron-left"></i></button>
            <span class="muted">${noteIdx + 1} / ${linkedNotes.length}</span>
            <button type="button" class="icon-btn" id="nextNote" aria-label="Nota siguiente"><i class="fa-solid fa-chevron-right"></i></button>
          </div>` : ''}
        </header>
        <p class="note-body" style="-webkit-line-clamp:unset;">${esc(activeNote.body)}</p>
        <div class="card-actions">
          <button type="button" class="icon-btn" id="addLinkedNote2" title="Nueva nota aquí"><i class="fa-solid fa-comment-medical"></i></button>
          <a class="icon-btn" href="#/nota/${activeNote.id}" title="Editar nota"><i class="fa-solid fa-pen"></i></a>
          <button type="button" class="icon-btn" id="copyInlineNote" title="Copiar nota"><i class="fa-solid fa-share-nodes"></i></button>
          <span class="spacer"></span>
          <button type="button" class="icon-btn" id="delInlineNote" title="Eliminar nota"><i class="fa-solid fa-trash"></i></button>
        </div>
      </section>` : '';

    const cardsHtml = item.c.map(([title, body], idx) => `
      <article class="card">
        <h2 class="card-title">${esc(title)}</h2>
        <div>${renderMd(body, secKey !== 'antimicrobianos')}</div>
        <div class="card-actions">
          <button type="button" class="icon-btn" data-add-note title="Agregar nota vinculada"><i class="fa-solid fa-comment-medical"></i></button>
          <button type="button" class="icon-btn" data-copy-card="${idx}" title="Copiar tarjeta"><i class="fa-solid fa-share-nodes"></i></button>
        </div>
      </article>
      ${idx === 0 ? noteHtml : ''}
    `).join('');

    const sourceHtml = (item.s || item.r) ? `
      <article class="card">
        <h2 class="card-title">Fuentes y revisión</h2>
        ${item.r ? `<p class="muted" style="margin:0 0 .4rem;"><strong>Revisión:</strong> ${esc(item.r)}</p>` : ''}
        ${item.s ? renderMd(item.s, false) : ''}
      </article>` : '';

    $('view').innerHTML = `
      <section class="card page-head">
        <span class="kicker">${esc(item.parent || meta.label)}</span>
        <h1>${esc(item.title)}</h1>
        <div class="pill-row">
          <span class="pill accent">${esc(meta.short)}</span>
          ${item.u ? `<span class="pill">Act. ${fmtDate(item.u)}</span>` : ''}
        </div>
      </section>
      ${doseHtml}
      ${item.c.length ? cardsHtml : noteHtml}
      ${sourceHtml}
    `;

    const createLinkedNote = () => {
      const nid = 'n-' + Date.now();
      store.notes.unshift({
        id: nid,
        title: item.title,
        body: '',
        color: 4,
        pinned: false,
        ref: { key, sec: secKey, id, label: `${item.p[0] || meta.short} → ${item.title}` },
        updated: Date.now()
      });
      saveLS('abxapp_notes', store.notes);
      location.hash = `#/nota/${nid}`;
    };

    $('view').querySelectorAll('[data-add-note]').forEach((b) => b.addEventListener('click', createLinkedNote));
    $('addLinkedNote2')?.addEventListener('click', createLinkedNote);

    $('view').querySelectorAll('[data-copy-card]').forEach((b) => {
      b.addEventListener('click', () => {
        const [t, c] = item.c[Number(b.dataset.copyCard)];
        navigator.clipboard?.writeText(`${item.title} — ${t}\n${c}`).then(() => toast('Copiado al portapapeles'));
      });
    });

    $('btnShareDose')?.addEventListener('click', () => {
      const txt = `${item.title} (FG ${fmtNum(renal.fg)} ml/min)\n` + item.d.map(([t, c]) => `${t}: ${c}`).join('\n');
      navigator.clipboard?.writeText(txt).then(() => toast('Dosis renales copiadas'));
    });

    $('prevNote')?.addEventListener('click', () => {
      store.inlineNoteIdx[key] = (noteIdx - 1 + linkedNotes.length) % linkedNotes.length;
      renderItem(secKey, id);
    });
    $('nextNote')?.addEventListener('click', () => {
      store.inlineNoteIdx[key] = (noteIdx + 1) % linkedNotes.length;
      renderItem(secKey, id);
    });
    $('copyInlineNote')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(`${activeNote.title}\n${activeNote.body}`).then(() => toast('Nota copiada'));
    });
    $('delInlineNote')?.addEventListener('click', () => {
      store.notes = store.notes.filter((n) => n.id !== activeNote.id);
      saveLS('abxapp_notes', store.notes);
      toast('Nota eliminada');
      renderItem(secKey, id);
    });
  }

  /* ---------- Mi espacio (Notas + Favoritos) ---------- */
  function renderSpace() {
    setActiveTab('espacio');
    renderTopbar({ title: 'Mi espacio', sub: `${store.notes.length} notas · ${store.favs.length} favoritos` });

    const renderBody = () => {
      const q = norm(store.spaceQuery);
      if (store.spaceTab === 'favs') {
        const favItems = store.favs.map((k) => ITEM_MAP.get(k)).filter(Boolean)
          .filter((it) => !q || it._t.includes(q));
        if (!favItems.length) return `<div class="empty"><i class="fa-regular fa-star"></i>No tenés favoritos guardados todavía.<br>Tocá la estrella ★ dentro de cualquier tratamiento o antibiótico.</div>`;
        return `<div class="list">${favItems.map((it) => `
          <a class="list-item" href="#/item/${it.sec}/${it.id}">
            <span class="li-ico"><i class="fa-solid ${SEC_META[it.sec]?.icon || 'fa-star'}"></i></span>
            <span class="li-body">
              <span class="li-title">${esc(it.title)}</span>
              <span class="li-sub">${esc(it.parent || SEC_META[it.sec]?.short || '')}</span>
            </span>
            <i class="fa-solid fa-chevron-right"></i>
          </a>`).join('')}</div>`;
      }

      const notes = store.notes.filter((n) => !q || norm(`${n.title} ${n.body} ${n.ref?.label || ''}`).includes(q));
      if (!notes.length) return `<div class="empty"><i class="fa-regular fa-note-sticky"></i>No hay notas que coincidan. Tocá + para crear una.</div>`;
      return `<div class="list">${notes.map((n) => `
        <article class="note-card bg-${n.color || 1}" data-open-note="${n.id}">
          ${n.ref ? `<a class="note-link" href="#/item/${n.ref.sec}/${n.ref.id}" onclick="event.stopPropagation()"><span>${esc(n.ref.label)}</span><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
          <h3 class="note-title">${n.pinned ? '<i class="fa-solid fa-thumbtack" style="font-size:.75rem;margin-inline-end:.3rem;"></i>' : ''}${esc(n.title || 'Sin título')}</h3>
          <p class="note-body">${esc(n.body)}</p>
          <div class="note-meta"><span>${n.pinned ? 'Fijada en inicio' : ''}</span><span>${fmtDate(n.updated)}</span></div>
        </article>`).join('')}</div>`;
    };

    $('view').innerHTML = `
      <div class="space-tools">
        <div class="segmented" role="group" aria-label="Vista de Mi espacio">
          <button type="button" data-sp="notes" aria-pressed="${store.spaceTab === 'notes'}">Mis notas (${store.notes.length})</button>
          <button type="button" data-sp="favs" aria-pressed="${store.spaceTab === 'favs'}">Favoritos (${store.favs.length})</button>
        </div>
        <div class="search-pill">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" id="spaceSearch" value="${esc(store.spaceQuery)}" placeholder="Buscar notas o favoritos…" />
        </div>
      </div>
      <div id="spaceList">${renderBody()}</div>
      <button type="button" class="fab" id="fabNewNote" aria-label="Nueva nota"><i class="fa-solid fa-plus"></i></button>
    `;

    const bindCards = () => {
      $('spaceList').querySelectorAll('[data-open-note]').forEach((el) => {
        el.addEventListener('click', () => { location.hash = `#/nota/${el.dataset.openNote}`; });
      });
    };
    bindCards();

    $('view').querySelectorAll('[data-sp]').forEach((b) => {
      b.addEventListener('click', () => {
        store.spaceTab = b.dataset.sp;
        renderSpace();
      });
    });

    $('spaceSearch').addEventListener('input', (e) => {
      store.spaceQuery = e.target.value;
      $('spaceList').innerHTML = renderBody();
      bindCards();
    });

    $('fabNewNote').addEventListener('click', () => {
      const nid = 'n-' + Date.now();
      store.notes.unshift({ id: nid, title: '', body: '', color: 1, pinned: false, ref: null, updated: Date.now() });
      saveLS('abxapp_notes', store.notes);
      location.hash = `#/nota/${nid}`;
    });
  }

  function renderNoteEditor(noteId) {
    const note = store.notes.find((n) => n.id === noteId);
    if (!note) { location.hash = '#/espacio'; return; }

    document.body.classList.add('editor-mode');
    document.body.style.setProperty('--editor-bg', `var(--note-${note.color || 1})`);
    renderTopbar({ title: 'Editar nota', editor: note });

    $('view').innerHTML = `
      <div class="color-row" role="group" aria-label="Color de nota">
        ${[1, 2, 3, 4, 5, 6].map((c) => `
          <button type="button" class="color-dot bg-${c}" data-c="${c}" aria-pressed="${(note.color || 1) === c}" aria-label="Color ${c}">
            ${(note.color || 1) === c ? '<i class="fa-solid fa-check"></i>' : ''}
          </button>`).join('')}
      </div>
      ${note.ref ? `<a class="note-link editor-link" href="#/item/${note.ref.sec}/${note.ref.id}"><span>${esc(note.ref.label)}</span><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
      <input type="text" id="edTitle" class="editor-title" value="${esc(note.title)}" placeholder="Título de la nota…" />
      <textarea id="edBody" class="editor-body" placeholder="Escribí recordatorios, dosis locales o perlas clínicas…">${esc(note.body)}</textarea>
    `;

    const persist = () => {
      note.title = $('edTitle').value;
      note.body = $('edBody').value;
      note.updated = Date.now();
      saveLS('abxapp_notes', store.notes);
    };

    $('edTitle').addEventListener('input', persist);
    $('edBody').addEventListener('input', persist);

    $('view').querySelectorAll('[data-c]').forEach((b) => {
      b.addEventListener('click', () => {
        note.color = Number(b.dataset.c);
        saveLS('abxapp_notes', store.notes);
        renderNoteEditor(noteId);
      });
    });

    $('edBack').addEventListener('click', () => {
      persist();
      if (!note.title.trim() && !note.body.trim()) {
        store.notes = store.notes.filter((n) => n.id !== note.id);
        saveLS('abxapp_notes', store.notes);
      }
      location.hash = note.ref ? `#/item/${note.ref.sec}/${note.ref.id}` : '#/espacio';
    });

    $('edPin').addEventListener('click', () => {
      note.pinned = !note.pinned;
      saveLS('abxapp_notes', store.notes);
      toast(note.pinned ? 'Nota fijada en Inicio 📌' : 'Nota desfijada');
      renderNoteEditor(noteId);
    });

    $('edDel').addEventListener('click', () => {
      store.notes = store.notes.filter((n) => n.id !== note.id);
      saveLS('abxapp_notes', store.notes);
      toast('Nota eliminada');
      location.hash = '#/espacio';
    });
  }

  /* ---------- Noticias / Actualizaciones recientes ---------- */
  function renderNews() {
    setActiveTab('noticias');
    renderTopbar({ title: 'Noticias', sub: 'Contenidos actualizados recientemente' });

    const recent = [...ALL_ITEMS].filter((i) => i.u > 0).sort((a, b) => b.u - a.u).slice(0, 40);
    $('view').innerHTML = `
      <div class="card page-head">
        <span class="kicker">Actualizaciones del vademécum</span>
        <h1>Últimas fichas actualizadas</h1>
        <p>Base extraída de AntibioticApp 3.0.5 · ${ALL_ITEMS.length} contenidos totales.</p>
      </div>
      <div class="list">
        ${recent.map((it) => `
          <a class="list-item" href="#/item/${it.sec}/${it.id}">
            <span class="li-ico"><i class="fa-solid ${SEC_META[it.sec]?.icon || 'fa-file-lines'}"></i></span>
            <span class="li-body">
              <span class="li-title">${esc(it.title)}</span>
              <span class="li-sub">${esc(SEC_META[it.sec]?.short || it.sec)} · ${esc(it.parent)} · ${fmtDate(it.u)}</span>
            </span>
            <i class="fa-solid fa-chevron-right"></i>
          </a>`).join('')}
      </div>`;
  }

  /* ---------- AntibiotiCalc (Renal, Hepático, qSOFA) ---------- */
  function renderCalc(kind = 'renal') {
    setActiveTab('calc');
    document.querySelectorAll('#calcMenu a').forEach((a) => {
      a.setAttribute('aria-current', a.dataset.calc === kind ? 'true' : 'false');
    });

    if (kind === 'hepatico') return renderCalcHepatic();
    if (kind === 'qsofa') return renderCalcQsofa();
    return renderCalcRenal();
  }

  function renderCalcRenal() {
    renderTopbar({ title: 'AntibiotiCalc', sub: 'Función renal', calc: true });
    const r = computeRenal();
    const st = store.renal;

    $('view').innerHTML = `
      <section class="card calc-result">
        <div class="calc-value">${fmtNum(r.fg)} ml/min</div>
        <div class="calc-title">${esc(r.label)}</div>
        <div class="calc-note">${st.algo === 'auto' ? 'Mejor resultado según el estado nutricional' : 'Algoritmo seleccionado manualmente'}</div>
        <div style="margin-block-start:.65rem;display:flex;justify-content:center;gap:.4rem;flex-wrap:wrap;">
          <button type="button" class="btn-ghost" id="btnCycleAlgo"><i class="fa-solid fa-arrows-rotate"></i> Algoritmo</button>
          <a class="btn-ghost" href="#/sec/antimicrobianos"><i class="fa-solid fa-capsules"></i> Ver dosis resaltadas</a>
        </div>
      </section>

      <div class="divider-title">Datos antropométricos</div>

      <section class="card anthro">
        <div class="nut-bar" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
          <div class="nut-marker" style="inset-block-end:${r.nutPct}%;border-color:${r.nutColor};"></div>
        </div>
        <div class="silhouette" style="color:${r.nutColor};">
          <i class="fa-solid fa-person" aria-hidden="true"></i>
          <small>${r.nutLabel}</small>
        </div>
        <div class="metrics">
          <div class="metric"><span>Peso ajustado (0.4)</span><b>${fmtNum(r.adj)} Kg</b></div>
          <div class="metric"><span>Peso ideal</span><b>${fmtNum(r.ideal)} Kg</b></div>
          <div class="metric"><span>IMC</span><b>${fmtNum(r.bmi)}</b></div>
        </div>
      </section>

      <div class="switch-row">
        <div style="display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap;">
          <div class="segmented" role="group" aria-label="Sexo">
            <button type="button" data-sex="F" aria-pressed="${st.sex === 'F'}">♀ Mujer</button>
            <button type="button" data-sex="M" aria-pressed="${st.sex === 'M'}">♂ Hombre</button>
          </div>
          <div class="segmented" role="group" aria-label="Etnia">
            <button type="button" data-race="other" aria-pressed="${st.race === 'other'}">Otros</button>
            <button type="button" data-race="black" aria-pressed="${st.race === 'black'}">Afrodesc.</button>
          </div>
        </div>
      </div>

      <div class="stepper-grid">
        ${[
          ['weight', 'Peso', 'Kg', 1, 20, 260],
          ['height', 'Altura', 'cm', 1, 100, 230],
          ['age', 'Edad', 'años', 1, 18, 115],
          ['cr', 'Creatinina', 'mg/dL', 0.1, 0.2, 20]
        ].map(([k, lbl, unit, step, min, max]) => `
          <div class="stepper">
            <label for="st_${k}">${lbl}</label>
            <div class="stepper-ctrl">
              <button type="button" data-step="${k}" data-d="-${step}" aria-label="Disminuir ${lbl}">−</button>
              <input id="st_${k}" type="number" step="${step}" min="${min}" max="${max}" value="${st[k]}" />
              <small>${unit}</small>
              <button type="button" data-step="${k}" data-d="${step}" aria-label="Aumentar ${lbl}">+</button>
            </div>
          </div>`).join('')}
      </div>
    `;

    const saveAndRedraw = () => { saveLS('abxapp_renal', store.renal); renderCalcRenal(); };

    $('btnCycleAlgo').addEventListener('click', () => {
      const order = ['auto', 'ideal', 'adj', 'real', 'ckdepi'];
      st.algo = order[(order.indexOf(st.algo) + 1) % order.length];
      saveAndRedraw();
    });
    $('view').querySelectorAll('[data-sex]').forEach((b) => b.addEventListener('click', () => { st.sex = b.dataset.sex; saveAndRedraw(); }));
    $('view').querySelectorAll('[data-race]').forEach((b) => b.addEventListener('click', () => { st.race = b.dataset.race; saveAndRedraw(); }));
    $('view').querySelectorAll('[data-step]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.step;
        const d = Number(b.dataset.d);
        st[k] = Math.max(k === 'cr' ? 0.2 : 1, Number((st[k] + d).toFixed(2)));
        saveAndRedraw();
      });
    });
    ['weight', 'height', 'age', 'cr'].forEach((k) => {
      $(`st_${k}`).addEventListener('change', (e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v) && v > 0) { st[k] = v; saveAndRedraw(); }
      });
    });
  }

  function renderCalcHepatic() {
    renderTopbar({ title: 'AntibiotiCalc', sub: 'Hepático (Child-Pugh)', calc: true });
    const res = computeHepatic();
    const h = store.hepatic;
    const badgeCls = res.cls === 'A' ? 'low' : res.cls === 'B' ? 'mid' : 'high';

    const rows = [
      ['bili', 'Bilirrubina total (mg/dL)', [[1, '<2'], [2, '2–3'], [3, '>3']]],
      ['alb', 'Albúmina sérica (g/dL)', [[1, '>3.5'], [2, '2.8–3.5'], [3, '<2.8']]],
      ['inr', 'RIN / Tiempo de protrombina', [[1, '<1.7'], [2, '1.7–2.3'], [3, '>2.3']]],
      ['asc', 'Ascitis', [[1, 'Ausente'], [2, 'Leve/Mod.'], [3, 'Severa']]],
      ['enc', 'Encefalopatía hepática', [[1, 'Ninguna'], [2, 'Grado I–II'], [3, 'Grado III–IV']]]
    ];

    $('view').innerHTML = `
      <section class="card calc-result">
        <div class="calc-value">Child-Pugh ${res.cls}</div>
        <div style="margin-block:.4rem;"><span class="risk-badge ${badgeCls}">${res.pts} / 15 puntos</span></div>
        <div class="calc-note">${res.desc}</div>
      </section>
      <section class="card">
        ${rows.map(([k, lbl, opts]) => `
          <div class="crit-row">
            <span>${lbl}</span>
            <div class="opt-row">
              ${opts.map(([v, txt]) => `<button type="button" class="opt" data-h="${k}" data-v="${v}" aria-pressed="${h[k] === v}">${txt} (+${v})</button>`).join('')}
            </div>
          </div>`).join('')}
      </section>
    `;

    $('view').querySelectorAll('[data-h]').forEach((b) => {
      b.addEventListener('click', () => {
        h[b.dataset.h] = Number(b.dataset.v);
        saveLS('abxapp_hep', h);
        renderCalcHepatic();
      });
    });
  }

  function renderCalcQsofa() {
    renderTopbar({ title: 'AntibiotiCalc', sub: 'qSOFA', calc: true });
    const q = store.qsofa;
    const { pts } = computeQsofa();
    const risk = pts >= 2 ? ['high', '↑ Riesgo alto de sepsis'] : pts === 1 ? ['mid', '→ Riesgo intermedio'] : ['low', '↓ Riesgo bajo'];
    const segColor = (i) => i < pts ? (pts >= 2 ? '#C84B4B' : '#C47D18') : '#D8E0EC';

    $('view').innerHTML = `
      <section class="card">
        <div class="muted" style="font-weight:700;margin-block-end:.4rem;">Puntaje qSOFA</div>
        <div class="gauge-wrap">
          <div class="gauge">
            <svg viewBox="0 0 120 70" aria-hidden="true">
              <path d="M12 60 A48 48 0 0 1 42 16" fill="none" stroke="${segColor(0)}" stroke-width="11" stroke-linecap="round"/>
              <path d="M48 14 A48 48 0 0 1 72 14" fill="none" stroke="${segColor(1)}" stroke-width="11" stroke-linecap="round"/>
              <path d="M78 16 A48 48 0 0 1 108 60" fill="none" stroke="${segColor(2)}" stroke-width="11" stroke-linecap="round"/>
            </svg>
            <div class="gauge-val">${pts}/3</div>
          </div>
          <span class="risk-badge ${risk[0]}">${risk[1]}</span>
        </div>
        <div class="alert info" style="margin-block-start:.75rem;">
          <i class="fa-solid fa-circle-info"></i> Un qSOFA bajo no excluye sepsis. Siempre interpretar en contexto clínico.
        </div>
      </section>

      <section class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-block-end:.5rem;">
          <span class="muted" style="font-weight:700;">Modo de ingreso</span>
          <div class="segmented">
            <button type="button" data-qmode="criteria" aria-pressed="${q.mode === 'criteria'}">Criterios</button>
            <button type="button" data-qmode="values" aria-pressed="${q.mode === 'values'}">Valores</button>
          </div>
        </div>
        ${q.mode === 'criteria' ? `
          <div class="crit-row"><span>Frecuencia respiratoria</span><div class="opt-row">
            <button type="button" class="opt" data-q="rr" data-v="0" aria-pressed="${q.rr === 0}">&lt;22 rpm</button>
            <button type="button" class="opt" data-q="rr" data-v="1" aria-pressed="${q.rr === 1}">≥22 rpm</button>
          </div></div>
          <div class="crit-row"><span>Presión sistólica</span><div class="opt-row">
            <button type="button" class="opt" data-q="sbp" data-v="0" aria-pressed="${q.sbp === 0}">&gt;100 mmHg</button>
            <button type="button" class="opt" data-q="sbp" data-v="1" aria-pressed="${q.sbp === 1}">≤100 mmHg</button>
          </div></div>` : `
          <div class="crit-row"><label for="qRr">Frecuencia respiratoria (rpm)</label><input id="qRr" type="number" class="val-input" value="${q.rrVal}" /></div>
          <div class="crit-row"><label for="qSbp">Presión sistólica (mmHg)</label><input id="qSbp" type="number" class="val-input" value="${q.sbpVal}" /></div>`}
        <div class="crit-row"><span>Estado mental alterado (Glasgow &lt;15)</span><div class="opt-row">
          <button type="button" class="opt" data-q="ams" data-v="0" aria-pressed="${q.ams === 0}">Normal</button>
          <button type="button" class="opt" data-q="ams" data-v="1" aria-pressed="${q.ams === 1}">Alterado</button>
        </div></div>
      </section>
    `;

    const save = () => { saveLS('abxapp_qsofa', q); renderCalcQsofa(); };
    $('view').querySelectorAll('[data-qmode]').forEach((b) => b.addEventListener('click', () => { q.mode = b.dataset.qmode; save(); }));
    $('view').querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { q[b.dataset.q] = Number(b.dataset.v); save(); }));
    $('qRr')?.addEventListener('change', (e) => { q.rrVal = Number(e.target.value) || 0; save(); });
    $('qSbp')?.addEventListener('change', (e) => { q.sbpVal = Number(e.target.value) || 0; save(); });
  }

  /* ---------- Buscador Global Instantáneo ---------- */
  const searchDlg = $('searchDialog');
  const searchInp = $('searchInput');
  const searchRes = $('searchResults');

  function runGlobalSearch(raw) {
    const tokens = norm(raw).split(/\s+/).filter(Boolean);
    if (!tokens.length) {
      searchRes.innerHTML = `<div class="muted" style="text-align:center;padding:1rem;">Buscá entre las <strong>${ALL_ITEMS.length} fichas</strong> de tratamientos, antimicrobianos, vacunas, profilaxis, microbiología y tus notas.</div>`;
      return;
    }

    const titleHits = [];
    const bodyHits = [];
    for (const it of ALL_ITEMS) {
      if (tokens.every((t) => it._t.includes(t))) titleHits.push(it);
      else if (tokens.every((t) => it._all.includes(t))) bodyHits.push(it);
      if (titleHits.length + bodyHits.length >= 80) break;
    }

    const combined = [...titleHits, ...bodyHits].slice(0, 50);
    if (!combined.length) {
      searchRes.innerHTML = `<div class="empty"><i class="fa-solid fa-magnifying-glass"></i>Sin resultados para "${esc(raw)}"</div>`;
      return;
    }

    searchRes.innerHTML = `<div class="muted">${combined.length}${combined.length === 50 ? '+' : ''} resultados</div>` +
      combined.map((it) => `
        <a class="list-item" href="#/item/${it.sec}/${it.id}" data-pick-res>
          <span class="li-ico"><i class="fa-solid ${SEC_META[it.sec]?.icon || 'fa-file-lines'}"></i></span>
          <span class="li-body">
            <span class="li-title">${esc(it.title)}</span>
            <span class="li-sub">${esc(SEC_META[it.sec]?.short || it.sec)}${it.parent ? ` · ${esc(it.parent)}` : ''}</span>
          </span>
          <i class="fa-solid fa-chevron-right"></i>
        </a>`).join('');

    searchRes.querySelectorAll('[data-pick-res]').forEach((a) => a.addEventListener('click', () => searchDlg.close()));
  }

  function openSearch() {
    searchDlg.showModal();
    searchInp.focus();
    searchInp.select();
    runGlobalSearch(searchInp.value);
  }

  searchInp.addEventListener('input', (e) => runGlobalSearch(e.target.value));

  /* ---------- Perfil y Configuración ---------- */
  const profileDlg = $('profileDialog');
  function openProfile() {
    const p = store.profile;
    $('profileBox').innerHTML = `
      <div class="sheet-head">
        <strong style="flex:1;font-family:var(--font-display);">Perfil y Configuración</strong>
        <button type="button" class="icon-btn" data-close="profileDialog" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="sheet-body" style="padding:0;">
        <div class="profile-head">
          <div class="profile-avatar">${esc(p.initials || 'DR')}</div>
          <div style="font-family:var(--font-display);font-weight:800;font-size:1.05rem;">${esc(p.name)}</div>
          <div class="muted">${esc(p.role)}</div>
        </div>
        <div class="sheet-body">
          <div class="menu-list">
            <details open>
              <summary><i class="fa-solid fa-palette"></i> Tema visual (estilo Pase de Sala)</summary>
              <div class="menu-panel">
                <label class="field">Paleta
                  <select id="profTheme">
                    <option value="system">🖥️ Sistema (Auto)</option>
                    <option value="marino">🎨 Marino</option>
                    <option value="sereno">🎨 Sereno</option>
                    <option value="salvia">🎨 Salvia</option>
                    <option value="lavanda">🎨 Lavanda</option>
                    <option value="arena">🎨 Arena</option>
                    <option value="grafito">🌙 Grafito (Oscuro)</option>
                  </select>
                </label>
              </div>
            </details>
            <details>
              <summary><i class="fa-solid fa-user-pen"></i> Editar perfil</summary>
              <div class="menu-panel">
                <label class="field">Nombre<input id="profName" value="${esc(p.name)}" /></label>
                <label class="field">Especialidad / Servicio<input id="profRole" value="${esc(p.role)}" /></label>
                <label class="field">Iniciales (avatar)<input id="profInit" maxlength="3" value="${esc(p.initials)}" /></label>
                <button type="button" class="btn-pill" id="saveProf" style="align-self:flex-start;">Guardar perfil</button>
              </div>
            </details>
            <details>
              <summary><i class="fa-solid fa-database"></i> Contenido y actualizaciones</summary>
              <div class="menu-panel">
                <div>Base extraída del APK <strong>AntibioticApp 3.0.5</strong> (${ALL_ITEMS.length} fichas).</div>
                <div class="muted">Para actualizar cuando salga una nueva versión, ejecutá <code>ACTUALIZAR_DATOS.ps1</code> sobre el nuevo .xapk/.apk.</div>
              </div>
            </details>
            <button type="button" id="btnExportNotes"><i class="fa-solid fa-download"></i> Exportar mis notas y favoritos (.json)</button>
          </div>
        </div>
      </div>`;

    $('profTheme').value = store.theme;
    $('profTheme').addEventListener('change', (e) => applyTheme(e.target.value, true));
    $('saveProf').addEventListener('click', () => {
      store.profile = {
        name: $('profName').value.trim() || 'Profesional',
        role: $('profRole').value.trim() || 'Médico',
        initials: ($('profInit').value.trim() || 'DR').toUpperCase()
      };
      saveLS('abxapp_profile', store.profile);
      toast('Perfil guardado');
      profileDlg.close();
      renderRoute();
    });
    $('btnExportNotes').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ notes: store.notes, favs: store.favs }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'antibioticapp_mis_notas.json';
      a.click();
      toast('Respaldo descargado');
    });
    profileDlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close)?.close()));
    profileDlg.showModal();
  }

  /* ---------- Fallback light-dismiss dialog (Modern Web Guidance) ---------- */
  function attachLightDismiss(dlg) {
    if (!dlg || ('closedBy' in HTMLDialogElement.prototype)) return;
    dlg.addEventListener('click', (e) => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      const inside = r.top <= e.clientY && e.clientY <= r.bottom && r.left <= e.clientX && e.clientX <= r.right;
      if (!inside) dlg.close();
    });
  }
  attachLightDismiss(searchDlg);
  attachLightDismiss(profileDlg);
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close)?.close()));
  document.querySelectorAll('#calcMenu a').forEach((a) => a.addEventListener('click', () => $('calcMenu').hidePopover?.()));

  /* ---------- Router ---------- */
  function renderRoute() {
    document.body.classList.remove('editor-mode');
    document.body.style.removeProperty('--editor-bg');

    const hash = (location.hash || '#/inicio').replace(/^#\/?/, '');
    const parts = hash.split('/').filter(Boolean).map(decodeURIComponent);
    const root = parts[0] || 'inicio';

    if (root === 'inicio') renderInicio();
    else if (root === 'sec' && parts[1]) renderSection(parts[1], parts.slice(2));
    else if (root === 'item' && parts[1] && parts[2]) renderItem(parts[1], parts[2]);
    else if (root === 'espacio') renderSpace();
    else if (root === 'nota' && parts[1]) renderNoteEditor(parts[1]);
    else if (root === 'noticias') renderNews();
    else if (root === 'calc') renderCalc(parts[1] || 'renal');
    else renderInicio();

    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', renderRoute);
  window.addEventListener('storage', (e) => { if (e.key === 'abxapp_theme') applyTheme(loadLS('abxapp_theme', 'marino'), false); });

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if ((e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      openSearch();
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  applyTheme(store.theme, false);
  renderRoute();
})();
