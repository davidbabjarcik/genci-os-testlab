// =======================
// VZORY OTÁZOK – otázky s rovnakým začiatkom (napr. „Uveďte službu jadra, ktorou …“)
// zoskupené: spoločný začiatok + zoznam pokračovaní s odpoveďami (na prepis do zošita)
// =======================

const VZORY_SCOPES = [['z1', '🎓 Zápočet 1 · T1–T4'], ['z2', '🎓 Zápočet 2 · T5–T8'], ['all', 'Všetko']];
const VZORY_MIN = 3;          // skupina = aspoň 3 otázky …
const VZORY_PAIR_WORDS = 4;   // … alebo 2 otázky so spoločným začiatkom aspoň 4 slov
const VZORY_KEY_WORDS = 3;    // otázky sa zoskupujú podľa prvých 3 slov

// text otázky bez poznámok v zátvorkách, URL a odkazov na manuál – len jadro vety
function vzorText(q) {
  let t = q.q.replace(/^Zadanie Unix1:\s*/i, '').replace(/https?:\/\/\S+/g, ' ');
  t = t.replace(/\s*\(\s*\)/g, '⁽⁾');
  // poznámky v (…) a […] preč, ale indexy ako S1[0] alebo filedes[1] ostanú
  for (let i = 0; i < 3; i++) t = t.replace(/\([^()]*\)/g, ' ').replace(/(^|[^\w\]])\[[^\[\]]*\]/g, '$1 ');
  t = t.replace(/\([^()]*$/, ' ').replace(/⁽⁾/g, '()');
  t = t.replace(/\s*(Pozn\.|Odpoveď uveďte|Hodnotu špecifikujte|Počet vyjadrite).*$/i, '');
  return t.replace(/\s+/g, ' ').trim().replace(/[\s.,;:?!]+$/, '');
}

const vzorNorm = (w) => stripDiacritics(w.toLowerCase()).replace(/[^\w|<>=!()]/g, '');

// id otázky v riadku → id všetkých jej znení (pre ✅ Viem)
let vzoryIds = {};

function vzoryGroups(scopeId, needle) {
  const scope = allScopes().find(s => s.id === scopeId) || SCOPES[0];
  // 🤖 AI otázky (copymaster, Unix1, praktické IPC) sem nepatria – len otázky z pretestov a gencisearch
  const inScope = allQuestions.filter(q => scope.test(q) && !isAI(q));
  // ukážky kódu, výpisy a číselné varianty praktických úloh nie sú „vzor vety“ – idú dole medzi praktické
  const isVeta = (q) => !/\n/.test(q.q.trim()) && !isPrax(q);
  const qs = inScope.filter(isVeta)
    .map(q => ({ q, words: vzorText(q).split(' ') }))
    .filter(it => it.words.length > VZORY_KEY_WORDS);
  // 1. kolo: podľa prvých 3 slov; čo ostane bez skupiny, 2. kolo: podľa prvých 2 slov
  const buckets = [];
  let left = qs;
  for (const kw of [VZORY_KEY_WORDS, VZORY_KEY_WORDS - 1]) {
    const byKey = new Map();
    for (const it of left) {
      const key = it.words.slice(0, kw).map(vzorNorm).join(' ');
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(it);
    }
    left = [];
    for (const items of byKey.values()) {
      const min = kw === VZORY_KEY_WORDS ? 2 : VZORY_MIN;
      if (items.length >= min) buckets.push({ kw, items });
      else left.push(...items);
    }
  }
  const groups = [];
  const grouped = new Set();
  for (const { kw, items } of buckets) {
    // najdlhší spoločný začiatok (po slovách)
    let n = kw;
    const first = items[0].words;
    while (n < first.length && items.every(it => it.words.length > n + 1 && vzorNorm(it.words[n]) === vzorNorm(first[n]))) n++;
    const stem = first.slice(0, n).join(' ');
    const seen = new Map();
    const rows = [];
    for (const it of items) {
      const rest = it.words.slice(n).join(' ');
      // rovnaká otázka v inom znení (napr. bez diakritiky) – stačí raz, ✅ Viem sa označí pri všetkých zneniach
      const k = it.words.slice(n, n + 6).map(vzorNorm).join(' ') + '→' + vzorNorm(it.q.answer);
      if (seen.has(k)) { seen.get(k).ids.push(it.q.id); continue; }
      const row = { rest, q: it.q, ids: [it.q.id] };
      seen.set(k, row);
      rows.push(row);
    }
    rows.sort((a, b) => a.rest.localeCompare(b.rest, 'sk'));
    if (rows.length < 2 || (rows.length < VZORY_MIN && n < VZORY_PAIR_WORDS)) continue;
    groups.push({ stem, rows });
    items.forEach(it => grouped.add(it.q.id));
  }
  groups.sort((a, b) => b.rows.length - a.rows.length);

  // otázky bez vzoru: vety, ktoré nemajú skupinu, a zvlášť praktické úlohy (výpočty, ukážky kódu)
  const once = (list) => {
    const seen = new Map();
    return list.filter(q => {
      const k = vzorNorm(vzorText(q)) + '→' + vzorNorm(q.answer);
      if (seen.has(k)) { seen.get(k).push(q.id); return false; }
      seen.set(k, vzoryIds[q.id] = [q.id]);
      return true;
    });
  };
  const sortText = (a, b) => vzorText(a).localeCompare(vzorText(b), 'sk');
  let singles = once(inScope.filter(q => isVeta(q) && !grouped.has(q.id))).sort(sortText);
  let prax = once(inScope.filter(q => !isVeta(q))).sort(sortText);
  groups.forEach(g => g.rows.forEach(r => vzoryIds[r.q.id] = r.ids));

  if (!needle) return { groups, singles, prax };
  const nd = stripDiacritics(needle.toLowerCase());
  const hit = (s) => stripDiacritics(s.toLowerCase()).includes(nd);
  return {
    groups: groups
      .map(g => {
        if (hit(g.stem)) return g;
        const rows = g.rows.filter(r => hit(r.rest + ' ' + r.q.answer));
        return rows.length ? { ...g, rows } : null;
      })
      .filter(Boolean),
    singles: singles.filter(q => hit(q.q + ' ' + q.answer)),
    prax: prax.filter(q => hit(q.q + ' ' + q.answer)),
  };
}

function renderVzory() {
  const scopeId = settings.vzoryScope || 'z2';
  $('vzoryChips').innerHTML = VZORY_SCOPES.map(([id, label]) =>
    `<button type="button" class="chip${id === scopeId ? ' active' : ''}" onclick="setVzoryScope('${id}')">${label}</button>`).join('');
  const needle = $('vzoryInput').value.trim();
  const { groups, singles, prax } = vzoryGroups(scopeId, needle);
  const total = groups.reduce((s, g) => s + g.rows.length, 0);
  $('vzoryInfo').innerText = `${groups.length} vzorov · ${total} otázok vo vzoroch · ${singles.length + prax.length} bez vzoru`;
  const mark = (q) => sourceOf(q) === 'out' ? ' <span class="vz-src" title="nebola v preteste">📚</span>' : '';
  const rowKnown = (q) => (vzoryIds[q.id] || [q.id]).every(isKnown);
  const tr = (q, restHtml, ansHtml, cls = '') => {
    const k = rowKnown(q);
    return `<tr data-id="${q.id}"${k ? ' class="is-known"' : ''}>
      <td class="vz-rest${cls}">${restHtml}</td>
      <td class="vz-ans">${ansHtml}</td>
      <td class="vz-known"><button type="button" class="known-btn vz-kb${k ? ' on' : ''}" title="Označ, či túto otázku už vieš" onclick="vzoryKnownClick(this)">${k ? '✅' : '☐'} Viem</button></td>
    </tr>`;
  };
  const summary = (title, list) => {
    const n = list.filter(rowKnown).length;
    return `<summary><span class="vz-stem">${title}</span><span class="tag vz-count">${n ? `✅ ${n}/` : ''}${list.length}</span></summary>`;
  };
  const allKnown = (list) => list.length && list.every(rowKnown) ? ' all-known' : '';
  // otázky bez vzoru: celý text otázky (aj s ukážkou kódu) a odpoveď
  const listSection = (title, list, mono) => list.length ? `
    <details class="card vzor vzor-rest${allKnown(list)}"${needle ? ' open' : ''}>
      ${summary(title, list)}
      <table class="vz-table">
        ${list.map(q => tr(q, esc(mono ? q.q : vzorText(q)), `<b>${esc(q.answer)}</b>${mark(q)}`,
          mono && /\n/.test(q.q) ? ' vz-code' : '')).join('')}
      </table>
    </details>` : '';
  const rest = listSection('📄 Ostatné otázky – bez vzoru', singles, false) +
    listSection('🧮 Praktické úlohy – výpočty a ukážky kódu', prax, true);
  $('vzoryList').innerHTML = (groups.map((g, i) => `
    <details class="card vzor${allKnown(g.rows.map(r => r.q))}"${needle || i < 2 ? ' open' : ''}>
      ${summary(esc(g.stem) + ' …', g.rows.map(r => r.q))}
      <table class="vz-table">
        ${g.rows.map(r => tr(r.q, '… ' + esc(r.rest), `<b>${esc(r.q.answer)}</b>${mark(r.q)}`)).join('')}
      </table>
    </details>`).join('') + (rest ? `<h3 class="vz-rest-title">Bez vzoru</h3>${rest}` : '')) || '<p class="muted">Nič sa nenašlo.</p>';
}

// ✅ Viem pri otázke vo vzore – bez prekreslenia (otvorené vzory ostanú otvorené)
function vzoryKnownClick(btn) {
  const row = btn.closest('tr');
  const id = +row.dataset.id;
  const ids = vzoryIds[id] || [id];
  const k = !ids.every(isKnown);
  settings.known = settings.known || {};
  ids.forEach(x => { if (k) settings.known[x] = 1; else delete settings.known[x]; });
  store.saveJSON('settings.json', settings);
  row.classList.toggle('is-known', k);
  btn.classList.toggle('on', k);
  btn.innerText = (k ? '✅' : '☐') + ' Viem';
  const box = row.closest('details');
  const all = box.querySelectorAll('tr[data-id]').length;
  const n = box.querySelectorAll('tr[data-id].is-known').length;
  box.classList.toggle('all-known', n === all);
  box.querySelector('.vz-count').innerText = (n ? `✅ ${n}/` : '') + all;
}

function setVzoryScope(id) {
  settings.vzoryScope = id;
  store.saveJSON('settings.json', settings);
  renderVzory();
}

function vzoryToggleAll(open) {
  document.querySelectorAll('#vzoryList details').forEach(d => d.open = open);
}
