// =======================
// VZORY OTÁZOK – otázky s rovnakým začiatkom (napr. „Uveďte službu jadra, ktorou …“)
// zoskupené: spoločný začiatok + zoznam pokračovaní s odpoveďami (na prepis do zošita)
// =======================

const VZORY_SCOPES = [['z1', '🎓 Zápočet 1 · T1–T4'], ['z2', '🎓 Zápočet 2 · T5–T8 + Unix1'], ['all', 'Všetko']];
const VZORY_MIN = 3;          // skupina = aspoň 3 otázky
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

function vzoryGroups(scopeId, needle) {
  const scope = allScopes().find(s => s.id === scopeId) || SCOPES[0];
  // ukážky kódu, výpisy a číselné varianty praktických úloh nie sú „vzor vety“ – tie sú v praktických úlohách
  const qs = allQuestions.filter(q => scope.test(q) && !/\n/.test(q.q.trim()) && !isPrax(q))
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
      if (items.length >= VZORY_MIN) buckets.push({ kw, items });
      else left.push(...items);
    }
  }
  const groups = [];
  for (const { kw, items } of buckets) {
    // najdlhší spoločný začiatok (po slovách)
    let n = kw;
    const first = items[0].words;
    while (n < first.length && items.every(it => it.words.length > n + 1 && vzorNorm(it.words[n]) === vzorNorm(first[n]))) n++;
    const stem = first.slice(0, n).join(' ');
    const seen = new Set();
    const rows = [];
    for (const it of items) {
      const rest = it.words.slice(n).join(' ');
      // rovnaká otázka v inom znení (napr. bez diakritiky) – stačí raz
      const k = it.words.slice(n, n + 6).map(vzorNorm).join(' ') + '→' + vzorNorm(it.q.answer);
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({ rest, q: it.q });
    }
    rows.sort((a, b) => a.rest.localeCompare(b.rest, 'sk'));
    if (rows.length < VZORY_MIN) continue;
    groups.push({ stem, rows });
  }
  groups.sort((a, b) => b.rows.length - a.rows.length);
  if (!needle) return groups;
  const nd = stripDiacritics(needle.toLowerCase());
  return groups
    .map(g => {
      if (stripDiacritics(g.stem.toLowerCase()).includes(nd)) return g;
      const rows = g.rows.filter(r => stripDiacritics((r.rest + ' ' + r.q.answer).toLowerCase()).includes(nd));
      return rows.length ? { ...g, rows } : null;
    })
    .filter(Boolean);
}

function renderVzory() {
  const scopeId = settings.vzoryScope || 'z2';
  $('vzoryChips').innerHTML = VZORY_SCOPES.map(([id, label]) =>
    `<button type="button" class="chip${id === scopeId ? ' active' : ''}" onclick="setVzoryScope('${id}')">${label}</button>`).join('');
  const needle = $('vzoryInput').value.trim();
  const groups = vzoryGroups(scopeId, needle);
  const total = groups.reduce((s, g) => s + g.rows.length, 0);
  $('vzoryInfo').innerText = `${groups.length} vzorov · ${total} otázok`;
  const mark = (q) => isAI(q) ? ' <span class="vz-src" title="vytvorené AI – neoficiálne">🤖</span>'
    : (sourceOf(q) === 'out' ? ' <span class="vz-src" title="nebola v preteste">📚</span>' : '');
  $('vzoryList').innerHTML = groups.map((g, i) => `
    <details class="card vzor"${needle || i < 2 ? ' open' : ''}>
      <summary><span class="vz-stem">${esc(g.stem)} …</span><span class="tag">${g.rows.length}</span></summary>
      <table class="vz-table">
        ${g.rows.map(r => `<tr${isKnown(r.q.id) ? ' class="is-known"' : ''}>
          <td class="vz-rest">… ${esc(r.rest)}</td>
          <td class="vz-ans"><b>${esc(r.q.answer)}</b>${mark(r.q)}</td>
        </tr>`).join('')}
      </table>
    </details>`).join('') || '<p class="muted">Nič sa nenašlo.</p>';
}

function setVzoryScope(id) {
  settings.vzoryScope = id;
  store.saveJSON('settings.json', settings);
  renderVzory();
}

function vzoryToggleAll(open) {
  document.querySelectorAll('#vzoryList details').forEach(d => d.open = open);
}
