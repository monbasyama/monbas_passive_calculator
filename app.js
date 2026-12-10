const STORAGE_KEYS = {
  monsters: 'monbas_monsters_v1',
  parties: 'monbas_parties_v1',
  monsterDataVersion: 'monbas_monster_data_version'
};

const RACE_OPTIONS = ['魔神', '神族', '異端', '魔族', '精霊', '鬼族', '魔獣', '聖獣', '飛天', '聖人'];
const ELEMENT_OPTIONS = ['闇', '火', '水', '風', '雷', '無', '光'];
const PASSIVE_STATS = [
  { key: 'attack', label: '攻撃力', shortLabel: '攻' },
  { key: 'defense', label: '防御力', shortLabel: '防' },
  { key: 'agility', label: '素早さ', shortLabel: '早' },
  { key: 'hp', label: 'HP', shortLabel: 'HP' },
  { key: 'sp', label: 'SP', shortLabel: 'SP' },
  { key: 'crt', label: 'Crt', shortLabel: 'Cr' }
];
const MONSTER_DATA_VERSION = '2026-10-monster-urls-3';
const MONSTER_MANAGER_PASSWORD = '0888';
const LEGACY_SAMPLE_IDS = new Set([
  'monster-fire-dragon',
  'monster-ice-wolf',
  'monster-sky-bird',
  'monster-stone-giant',
  'monster-moon-cat'
]);
let monsters = [];
let parties = [];

function createId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
}

function createNewParty() {
  return {
    id: createId('party'),
    slots: Array.from({ length: 6 }, () => '')
  };
}

function normalizeSecondPassive(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const target = Array.isArray(value.target)
    ? value.target.filter((item) => typeof item === 'string')
    : [];
  const secondPassive = {
    target,
    attack: Number(value.attack) || 0,
    defense: Number(value.defense) || 0,
    agility: Number(value.agility) || 0,
    hp: Number(value.hp) || 0,
    sp: Number(value.sp) || 0,
    crt: Number(value.crt) || 0
  };

  return target.length || PASSIVE_STATS.some(({ key }) => secondPassive[key] !== 0)
    ? secondPassive
    : null;
}

function getSecondPassive(monster) {
  return normalizeSecondPassive(monster && monster.secondPassive);
}

function getAllPassiveTargets(monster) {
  const secondPassive = getSecondPassive(monster);
  return [
    ...(Array.isArray(monster.passiveTarget) ? monster.passiveTarget : []),
    ...(secondPassive ? secondPassive.target : [])
  ];
}

function monsterHasPassiveTarget(monster, target) {
  return getAllPassiveTargets(monster).includes(target);
}

function formatPassiveTargets(monster, separator = '、') {
  const firstTargets = Array.isArray(monster.passiveTarget) ? monster.passiveTarget : [];
  const secondPassive = getSecondPassive(monster);
  const firstText = firstTargets.join(separator) || 'なし';
  if (!secondPassive) return firstText;
  return `${firstText}（第2: ${secondPassive.target.join(separator) || 'なし'}）`;
}

function renderSecondPassiveSummary(monster) {
  const secondPassive = getSecondPassive(monster);
  if (!secondPassive) return '';
  return `
        <div class="monster-details">
          <span class="tag">第2パッシブ対象: ${escapeHtml(secondPassive.target.join(', ') || 'なし')}</span>
        </div>
        <div class="monster-stats">
          <span>第2攻撃: ${secondPassive.attack}</span>
          <span>第2防御: ${secondPassive.defense}</span>
          <span>第2素早さ: ${secondPassive.agility}</span>
          <span>第2HP: ${secondPassive.hp}</span>
          <span>第2SP: ${secondPassive.sp}</span>
          <span>第2Crt: ${secondPassive.crt}</span>
        </div>`;
}

function renderSecondPassiveDetail(monster) {
  const secondPassive = getSecondPassive(monster);
  if (!secondPassive) return '';
  return `
                    <div class="monster-passive-target">
                      <span class="tag">第2パッシブ対象: ${escapeHtml(secondPassive.target.join('、') || 'なし')}</span>
                    </div>
                    <table class="monster-passive-table">
                      <thead>
                        <tr>${PASSIVE_STATS.map(({ shortLabel }) => `<th scope="col">${shortLabel}</th>`).join('')}</tr>
                      </thead>
                      <tbody>
                        <tr>${PASSIVE_STATS.map(({ key }) => `<td>${Number(secondPassive[key]) || 0}</td>`).join('')}</tr>
                      </tbody>
                    </table>`;
}

function getCombinedPassiveStat(monster, key) {
  const secondPassive = getSecondPassive(monster);
  return (Number(monster[key]) || 0) + (secondPassive ? Number(secondPassive[key]) || 0 : 0);
}

function formatCatalogStat(monster, key) {
  const value = Number(monster[key]) || 0;
  const secondPassive = getSecondPassive(monster);
  const secondValue = secondPassive ? Number(secondPassive[key]) || 0 : 0;
  return secondValue !== 0 ? `${value}（第2:${secondValue}）` : String(value);
}

function sanitizeMonsters(data) {
  if (!Array.isArray(data) || data.length === 0) return [...MONSTER_DATA];

  const normalized = data
    .map((monster) => {
      const passiveTarget = Array.isArray(monster.passiveTarget) ? monster.passiveTarget : [];
      return {
        id: typeof monster.id === 'string' ? monster.id : createId('monster'),
        name: String(monster.name || '未設定').trim() || '未設定',
        race: String(monster.race || '').trim(),
        element: String(monster.element || '').trim(),
        passiveTarget: passiveTarget.filter(t => typeof t === 'string'),
        attack: Number(monster.attack) || 0,
        defense: Number(monster.defense) || 0,
        agility: Number(monster.agility) || 0,
        hp: Number(monster.hp) || 0,
        sp: Number(monster.sp) || 0,
        crt: Number(monster.crt) || 0,
        secondPassive: normalizeSecondPassive(monster.secondPassive),
        wikiUrl: sanitizeUrl(monster.wikiUrl),
        imageUrl: sanitizeUrl(monster.imageUrl)
      };
    })
    .filter((monster) => monster && typeof monster.name === 'string');

  return normalized.length ? normalized : [...MONSTER_DATA];
}

function sanitizeParties(data) {
  if (!Array.isArray(data) || data.length === 0) return [createNewParty()];

  return data
    .filter((party) => party && Array.isArray(party.slots))
    .map((party) => ({
      id: typeof party.id === 'string' ? party.id : createId('party'),
      slots: Array.from({ length: 6 }, (_, index) => typeof party.slots[index] === 'string' ? party.slots[index] : '')
    }));
}

function loadMonsters() {
  const stored = localStorage.getItem(STORAGE_KEYS.monsters);
  if (!stored) {
    localStorage.setItem(STORAGE_KEYS.monsters, JSON.stringify(MONSTER_DATA));
    localStorage.setItem(STORAGE_KEYS.monsterDataVersion, MONSTER_DATA_VERSION);
    return [...MONSTER_DATA];
  }

  try {
    const monstersFromStorage = sanitizeMonsters(JSON.parse(stored));
    if (localStorage.getItem(STORAGE_KEYS.monsterDataVersion) !== MONSTER_DATA_VERSION) {
      const seedNames = new Set(MONSTER_DATA.map((monster) => monster.name));
      const existingCustomMonsters = monstersFromStorage.filter((monster) =>
        !LEGACY_SAMPLE_IDS.has(monster.id) && !seedNames.has(monster.name)
      );
      const storedUrls = new Map(monstersFromStorage.map((monster) => [monster.name, {
        wikiUrl: monster.wikiUrl,
        imageUrl: monster.imageUrl
      }]));
      const migratedMonsters = [
        ...MONSTER_DATA.map((monster) => ({
          ...monster,
          ...storedUrls.get(monster.name)
        })),
        ...existingCustomMonsters
      ];
      localStorage.setItem(STORAGE_KEYS.monsters, JSON.stringify(migratedMonsters));
      localStorage.setItem(STORAGE_KEYS.monsterDataVersion, MONSTER_DATA_VERSION);
      return migratedMonsters;
    }
    return monstersFromStorage;
  } catch (error) {
    localStorage.setItem(STORAGE_KEYS.monsters, JSON.stringify(MONSTER_DATA));
    localStorage.setItem(STORAGE_KEYS.monsterDataVersion, MONSTER_DATA_VERSION);
    return [...MONSTER_DATA];
  }
}

async function refreshMonsterData() {
  const response = await fetch(`monster.js?t=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const source = await response.text();
  const latest = new Function(`${source}\nreturn MONSTER_DATA;`)();
  if (!Array.isArray(latest) || latest.length === 0) throw new Error('invalid data');
  const latestNames = new Set(latest.map((monster) => monster.name));
  let current = [];
  try {
    current = sanitizeMonsters(JSON.parse(localStorage.getItem(STORAGE_KEYS.monsters)));
  } catch (error) {
    current = [];
  }
  const customMonsters = current.filter((monster) =>
    !LEGACY_SAMPLE_IDS.has(monster.id) && !latestNames.has(monster.name) && !String(monster.id).startsWith('monster-supplied-')
  );
  monsters = sanitizeMonsters([...latest, ...customMonsters]);
  saveMonsters();
  localStorage.setItem(STORAGE_KEYS.monsterDataVersion, MONSTER_DATA_VERSION);
}

async function refreshMonsterDataWithPopup(onSuccess) {
  const refreshButton = document.getElementById('party-refresh-data');
  if (refreshButton) refreshButton.disabled = true;

  try {
    await refreshMonsterData();
    onSuccess();
    window.alert(`最新データを取得しました。${monsters.length}件`);
  } catch (error) {
    window.alert('最新データの取得に失敗しました');
  } finally {
    if (refreshButton) refreshButton.disabled = false;
  }
}

function loadParties() {
  const stored = localStorage.getItem(STORAGE_KEYS.parties);
  if (!stored) {
    const defaultParty = createNewParty();
    localStorage.setItem(STORAGE_KEYS.parties, JSON.stringify([defaultParty]));
    return [defaultParty];
  }

  try {
    const parsed = JSON.parse(stored);
    return sanitizeParties(parsed);
  } catch (error) {
    const defaultParty = createNewParty();
    localStorage.setItem(STORAGE_KEYS.parties, JSON.stringify([defaultParty]));
    return [defaultParty];
  }
}

function saveMonsters() {
  localStorage.setItem(STORAGE_KEYS.monsters, JSON.stringify(monsters));
}

function saveParties() {
  localStorage.setItem(STORAGE_KEYS.parties, JSON.stringify(parties));
}

function sanitizeUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';

  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch (error) {
    return '';
  }
}

function getUi() {
  return {
    partyRoot: document.getElementById('parties-container'),
    monsterForm: document.getElementById('monster-form'),
    monsterSearchInput: document.getElementById('monster-search-input'),
    monsterSearchResults: document.getElementById('monster-search-results'),
    addPartyBtn: document.getElementById('add-party-btn'),
    clearPartiesBtn: document.getElementById('clear-parties-btn'),
    compareBtn: document.getElementById('party-compare-btn'),
    pdfExportBtn: document.getElementById('pdf-export-btn'),
    newMonsterBtn: document.getElementById('new-monster-btn'),
    cancelMonsterEditBtn: document.getElementById('cancel-monster-edit'),
    monsterIdInput: document.getElementById('monster-id'),
    monsterNameInput: document.getElementById('monster-name'),
    monsterRaceInput: document.getElementById('monster-race'),
    monsterElementInput: document.getElementById('monster-element'),
    monsterAttackInput: document.getElementById('monster-attack'),
    monsterDefenseInput: document.getElementById('monster-defense'),
    monsterAgilityInput: document.getElementById('monster-agility'),
    monsterHpInput: document.getElementById('monster-hp'),
    monsterSpInput: document.getElementById('monster-sp'),
    monsterCrtInput: document.getElementById('monster-crt'),
    monsterSecondAttackInput: document.getElementById('monster-second-attack'),
    monsterSecondDefenseInput: document.getElementById('monster-second-defense'),
    monsterSecondAgilityInput: document.getElementById('monster-second-agility'),
    monsterSecondHpInput: document.getElementById('monster-second-hp'),
    monsterSecondSpInput: document.getElementById('monster-second-sp'),
    monsterSecondCrtInput: document.getElementById('monster-second-crt'),
    monsterWikiUrlInput: document.getElementById('monster-wiki-url'),
    monsterImageUrlInput: document.getElementById('monster-image-url')
  };
}

function authorizeMonsterManagerPage() {
  const password = window.prompt('管理者パスワードを入力してください。');
  if (password !== MONSTER_MANAGER_PASSWORD) {
    if (password !== null) window.alert('パスワードが正しくありません。');
    window.location.replace('index.html');
    return false;
  }

  document.body.classList.add('manager-authorized');
  return true;
}

function calculatePartyTotal(party) {
  if (!party || !Array.isArray(party.slots)) return 0;

  return party.slots.reduce((sum, selectedId) => {
    if (!selectedId) return sum;

    const selectedMonster = monsters.find((monster) => monster.id === selectedId);
    if (!selectedMonster) return sum;

    const secondPassive = getSecondPassive(selectedMonster);
    const secondTotal = secondPassive
      ? PASSIVE_STATS.reduce((total, { key }) => total + (Number(secondPassive[key]) || 0), 0)
      : 0;
    return sum + (selectedMonster.attack + selectedMonster.defense + selectedMonster.agility + selectedMonster.hp + selectedMonster.sp + selectedMonster.crt) + secondTotal;
  }, 0);
}

function getPassiveBonuses(party, targetSlotIndex, targetMonster) {
  const bonuses = Object.fromEntries(PASSIVE_STATS.map(({ key }) => [key, 0]));

  party.slots.forEach((sourceId, sourceSlotIndex) => {
    if (!sourceId || sourceSlotIndex === targetSlotIndex) return;

    const sourceMonster = monsters.find((monster) => monster.id === sourceId);
    if (!sourceMonster) return;

    const addPassive = (targets, stats) => {
      if (!Array.isArray(targets)) return;
      if (!targets.includes(targetMonster.race) && !targets.includes(targetMonster.element)) return;
      PASSIVE_STATS.forEach(({ key }) => {
        bonuses[key] += Number(stats[key]) || 0;
      });
    };

    addPassive(sourceMonster.passiveTarget, sourceMonster);
    const secondPassive = getSecondPassive(sourceMonster);
    if (secondPassive) addPassive(secondPassive.target, secondPassive);
  });

  return bonuses;
}

function normalizeSearchText(text) {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s\u30fb・･]/g, '');
}

function searchMonsters(query) {
  const normalizedQuery = normalizeSearchText(query);

  return monsters.filter((monster) =>
    !normalizedQuery || normalizeSearchText(monster.name).includes(normalizedQuery)
  );
}

function renderMonsterSearchResults() {
  const ui = getUi();
  if (!ui.monsterSearchInput || !ui.monsterSearchResults) return;

  const query = ui.monsterSearchInput.value.trim();
  if (!query) {
    ui.monsterSearchResults.innerHTML = '<div class="empty-state">モンスター名を入力すると検索結果が表示されます</div>';
    return;
  }
  const results = searchMonsters(query);

  if (results.length === 0) {
    ui.monsterSearchResults.innerHTML = '<div class="empty-state">検索結果がありません</div>';
    return;
  }

  ui.monsterSearchResults.innerHTML = results.map((monster) => `
    <div class="monster-card-item">
      <div>
        <h4>${escapeHtml(monster.name)}</h4>
        <div class="monster-details">
          <span class="tag">種族: ${escapeHtml(monster.race)}</span>
          <span class="tag">属性: ${escapeHtml(monster.element)}</span>
          <span class="tag">対象: ${escapeHtml(monster.passiveTarget.join(', '))}</span>
        </div>
        <div class="monster-stats">
          <span>攻撃: ${monster.attack}</span>
          <span>防御: ${monster.defense}</span>
          <span>素早さ: ${monster.agility}</span>
          <span>HP: ${monster.hp}</span>
          <span>SP: ${monster.sp}</span>
          <span>Crt: ${monster.crt}</span>
        </div>
        ${renderSecondPassiveSummary(monster)}
        ${monster.wikiUrl ? `<a class="monster-wiki-link" href="${escapeHtml(monster.wikiUrl)}" target="_blank" rel="noopener noreferrer">Wikiリンク</a>` : ''}
      </div>

      <div class="monster-actions">
        <button class="secondary-btn" type="button" data-action="edit" data-monster-id="${monster.id}"><i class="fas fa-pencil" aria-hidden="true"></i>編集</button>
        <button class="danger-btn" type="button" data-action="delete" data-monster-id="${monster.id}"><i class="fas fa-trash" aria-hidden="true"></i>削除</button>
      </div>
    </div>
  `).join('');

  ui.monsterSearchResults.querySelectorAll('[data-action="edit"]').forEach((button) => {
    button.addEventListener('click', () => {
      const monsterId = button.dataset.monsterId;
      const monster = monsters.find((item) => item.id === monsterId);

      if (!monster) return;

      const ui2 = getUi();
      if (ui2.monsterIdInput) ui2.monsterIdInput.value = monster.id;
      if (ui2.monsterNameInput) ui2.monsterNameInput.value = monster.name;
      if (ui2.monsterRaceInput) ui2.monsterRaceInput.value = monster.race;
      if (ui2.monsterElementInput) ui2.monsterElementInput.value = monster.element;
      
      // チェックボックスをリセット
      document.querySelectorAll('input[name="passive-race"], input[name="passive-element"], input[name="second-passive-race"], input[name="second-passive-element"]').forEach(checkbox => {
        checkbox.checked = false;
      });

      // パッシブ対象のチェックボックスをチェック
      monster.passiveTarget.forEach(target => {
        const checkbox = document.querySelector(`input[name="passive-race"][value="${target}"], input[name="passive-element"][value="${target}"]`);
        if (checkbox) checkbox.checked = true;
      });

      const secondPassive = getSecondPassive(monster);
      if (secondPassive) {
        secondPassive.target.forEach(target => {
          const checkbox = document.querySelector(`input[name="second-passive-race"][value="${target}"], input[name="second-passive-element"][value="${target}"]`);
          if (checkbox) checkbox.checked = true;
        });
      }

      if (ui2.monsterAttackInput) ui2.monsterAttackInput.value = monster.attack;
      if (ui2.monsterDefenseInput) ui2.monsterDefenseInput.value = monster.defense;
      if (ui2.monsterAgilityInput) ui2.monsterAgilityInput.value = monster.agility;
      if (ui2.monsterHpInput) ui2.monsterHpInput.value = monster.hp;
      if (ui2.monsterSpInput) ui2.monsterSpInput.value = monster.sp;
      if (ui2.monsterCrtInput) ui2.monsterCrtInput.value = monster.crt;
      if (ui2.monsterSecondAttackInput) ui2.monsterSecondAttackInput.value = secondPassive ? secondPassive.attack : 0;
      if (ui2.monsterSecondDefenseInput) ui2.monsterSecondDefenseInput.value = secondPassive ? secondPassive.defense : 0;
      if (ui2.monsterSecondAgilityInput) ui2.monsterSecondAgilityInput.value = secondPassive ? secondPassive.agility : 0;
      if (ui2.monsterSecondHpInput) ui2.monsterSecondHpInput.value = secondPassive ? secondPassive.hp : 0;
      if (ui2.monsterSecondSpInput) ui2.monsterSecondSpInput.value = secondPassive ? secondPassive.sp : 0;
      if (ui2.monsterSecondCrtInput) ui2.monsterSecondCrtInput.value = secondPassive ? secondPassive.crt : 0;
      if (ui2.monsterWikiUrlInput) ui2.monsterWikiUrlInput.value = monster.wikiUrl || '';
      if (ui2.monsterImageUrlInput) ui2.monsterImageUrlInput.value = monster.imageUrl || '';

      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  ui.monsterSearchResults.querySelectorAll('[data-action="delete"]').forEach((button) => {
    button.addEventListener('click', () => {
      const monsterId = button.dataset.monsterId;
      if (!window.confirm('このモンスターを削除しますか？')) return;

      monsters = monsters.filter((monster) => monster.id !== monsterId);

      parties = parties.map((party) => ({
        ...party,
        slots: party.slots.map((slotId) => (slotId === monsterId ? '' : slotId))
      }));

      saveMonsters();
      saveParties();
      renderMonsterSearchResults();
      renderParties();
    });
  });
}

function renderParties() {
  const ui = getUi();
  if (!ui.partyRoot) return;

  if (!parties.length) parties = [createNewParty()];

  ui.partyRoot.innerHTML = parties.map((party, partyIndex) => {
    const partyTotal = calculatePartyTotal(party);
    const selectedMonsters = party.slots
      .map((monsterId, slotIndex) => ({
        monster: monsters.find((item) => item.id === monsterId),
        slotIndex
      }))
      .filter(({ monster }) => monster);

    return `
      <article class="party-card" data-party-id="${party.id}">
        <div class="party-header">
          <h3>パーティー ${partyIndex + 1}</h3>
          <div class="party-actions">
            <button class="danger-btn delete-party-btn" type="button" data-party-id="${party.id}"><i class="fas fa-trash" aria-hidden="true"></i>削除</button>
            <button class="secondary-btn duplicate-party-btn" type="button" data-party-id="${party.id}">複製</button>
          </div>
        </div>

        <div class="party-total">合計: ${partyTotal}</div>

        <div class="slot-grid">
          ${Array.from({ length: 6 }, (_, slotIndex) => {
            const selectedId = party.slots[slotIndex] || '';
            const selectedMonster = monsters.find((monster) => monster.id === selectedId);
            const slotLabel = slotIndex < 5 ? `モンスター ${slotIndex + 1}` : '助っ人';

            return `
              <div class="slot-card">
                <div class="slot-heading">
                  <label for="slot-${escapeHtml(party.id)}-${slotIndex}">${slotLabel}</label>
                  ${selectedMonster ? renderMonsterImage(selectedMonster) : ''}
                </div>
                <div class="monster-selection-row">
                  <div class="monster-dropdown-wrapper">
                    <input
                      id="slot-${escapeHtml(party.id)}-${slotIndex}"
                      type="text"
                      class="monster-search-field"
                      data-party-id="${escapeHtml(party.id)}"
                      data-slot-index="${slotIndex}"
                      placeholder="モンスター名で検索..."
                      value="${selectedMonster ? escapeHtml(selectedMonster.name) : ''}"
                      autocomplete="off"
                    />
                    <div class="monster-dropdown-list" style="display: none;">
                      <div class="dropdown-item dropdown-clear-item" data-monster-id="">未選択</div>
                      ${monsters.map((monster) => {
                        const imageUrl = sanitizeUrl(monster.imageUrl);
                        return `
                          <div class="dropdown-item" data-monster-id="${escapeHtml(monster.id)}">
                            ${imageUrl ? `<img class="dropdown-monster-image" src="${escapeHtml(imageUrl)}" alt="" aria-hidden="true" loading="lazy" decoding="async" />` : ''}
                            <span>${escapeHtml(monster.name)}</span>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </div>
                </div>

                ${selectedMonster ? `
                  <div class="monster-detail">
                    <div class="monster-detail-tags">
                      <span class="tag">種族: ${escapeHtml(selectedMonster.race || '未設定')}</span>
                      <span class="tag">属性: ${escapeHtml(selectedMonster.element || '未設定')}</span>
                    </div>
                    <div class="monster-passive-target">
                      <span class="tag">パッシブ対象: ${escapeHtml(selectedMonster.passiveTarget.join('、') || 'なし')}</span>
                    </div>
                    <table class="monster-passive-table">
                      <thead>
                        <tr>${PASSIVE_STATS.map(({ shortLabel }) => `<th scope="col">${shortLabel}</th>`).join('')}</tr>
                      </thead>
                      <tbody>
                        <tr>${PASSIVE_STATS.map(({ key }) => `<td>${Number(selectedMonster[key]) || 0}</td>`).join('')}</tr>
                      </tbody>
                    </table>
                    ${renderSecondPassiveDetail(selectedMonster)}
                    <button
                      type="button"
                      class="ghost-btn clear-monster-btn"
                      data-party-id="${escapeHtml(party.id)}"
                      data-slot-index="${slotIndex}"
                      aria-label="${slotLabel}をクリア"
                    ><i class="fas fa-eraser" aria-hidden="true"></i>クリア</button>
                  </div>
                ` : '<div class="empty-state">未選択</div>'}
              </div>
            `;
          }).join('')}
        </div>

        ${selectedMonsters.length ? `
          <section class="party-passive-summary" aria-label="選択モンスターのパッシブ反映一覧">
            <h4>選択モンスターのパッシブ反映一覧</h4>
            <div class="passive-summary-table-wrap">
              <table class="passive-summary-table">
                <thead>
                  <tr>
                    <th scope="col">モンスター</th>
                    <th scope="col">種族</th>
                    <th scope="col">属性</th>
                    <th scope="col">パッシブ対象</th>
                    ${PASSIVE_STATS.map(({ label }) => `<th scope="col">${label}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${selectedMonsters.map(({ monster, slotIndex }) => {
                    const bonuses = getPassiveBonuses(party, slotIndex, monster);

                    return `
                      <tr>
                        <th scope="row">
                          ${escapeHtml(monster.name)}
                        </th>
                        <td>${escapeHtml(monster.race || '未設定')}</td>
                        <td>${escapeHtml(monster.element || '未設定')}</td>
                        <td>${escapeHtml(formatPassiveTargets(monster))}</td>
                        ${PASSIVE_STATS.map(({ key }) => {
                          const individual = Number(monster[key]) || 0;
                          const bonus = bonuses[key];
                          return `
                            <td>
                              <span class="passive-value-equation">
                                <span>${individual}</span>
                                <span class="passive-value-bonus">+${bonus}</span>
                                <strong>${individual + bonus}</strong>
                              </span>
                            </td>
                          `;
                        }).join('')}
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </section>
        ` : ''}
      </article>
    `;
  }).join('');

  attachMonsterImageHandlers(ui.partyRoot);
  attachPartyEvents();
}

function renderMonsterImage(monster) {
  const wikiUrl = sanitizeUrl(monster.wikiUrl);
  const imageUrl = sanitizeUrl(monster.imageUrl);
  const frame = `
    <div class="monster-image-frame" aria-label="${escapeHtml(monster.name)}の画像">
      <span class="monster-image-placeholder">NOIMAGE</span>
      ${imageUrl ? `<img class="monster-image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(monster.name)}" />` : ''}
    </div>
  `;
  return wikiUrl
    ? `<a class="monster-wiki-link" href="${escapeHtml(wikiUrl)}" target="_blank" rel="noopener noreferrer">${frame}</a>`
    : frame;
}

function attachMonsterImageHandlers(root) {
  root.querySelectorAll('.monster-image').forEach((image) => {
    const frame = image.closest('.monster-image-frame');
    image.addEventListener('load', () => frame.classList.add('has-image'));
    image.addEventListener('error', () => frame.classList.remove('has-image'));
    if (image.complete && image.naturalWidth > 0) frame.classList.add('has-image');
  });
}

function attachPartyEvents() {
  document.querySelectorAll('.clear-monster-btn').forEach((button) => {
    button.addEventListener('click', () => {
      clearPartySlot(button.dataset.partyId, Number(button.dataset.slotIndex));
    });
  });

  document.querySelectorAll('.delete-party-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const partyId = button.dataset.partyId;

      if (parties.length <= 1) {
        alert('最低でも1つのパーティーは必要です。');
        return;
      }

      parties = parties.filter((party) => party.id !== partyId);
      saveParties();
      renderParties();
    });
  });

  document.querySelectorAll('.duplicate-party-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const sourceParty = parties.find((party) => party.id === button.dataset.partyId);
      if (!sourceParty) return;

      parties.push({
        id: createId('party'),
        slots: [...sourceParty.slots]
      });
      saveParties();
      renderParties();
    });
  });

  document.querySelectorAll('.monster-search-field').forEach((input) => {
    input.addEventListener('focus', (event) => {
      const dropdown = event.target.nextElementSibling;
      if (dropdown) {
        dropdown.style.display = 'block';
      }
    });

    input.addEventListener('input', (event) => {
      const query = normalizeSearchText(event.target.value);
      const dropdown = event.target.nextElementSibling;
      
      if (!dropdown) return;

      if (!event.target.value.trim()) {
        const targetParty = parties.find((party) => party.id === event.target.dataset.partyId);
        const slotIndex = Number(event.target.dataset.slotIndex);
        if (targetParty && targetParty.slots[slotIndex]) {
          clearPartySlot(event.target.dataset.partyId, slotIndex, true);
          return;
        }
      }

      const items = dropdown.querySelectorAll('.dropdown-item');
      items.forEach((item) => {
        const monsterName = normalizeSearchText(item.textContent);
        if (monsterName.includes(query) || !query) {
          item.style.display = 'flex';
        } else {
          item.style.display = 'none';
        }
      });
    });

    input.addEventListener('blur', (event) => {
      setTimeout(() => {
        const dropdown = event.target.nextElementSibling;
        if (dropdown) {
          dropdown.style.display = 'none';
        }
      }, 200);
    });
  });

  document.querySelectorAll('.dropdown-item').forEach((item) => {
    item.addEventListener('click', (event) => {
      const dropdownItem = event.target.closest('.dropdown-item');
      const monsterId = dropdownItem.dataset.monsterId;
      const searchField = event.target.closest('.monster-dropdown-wrapper').querySelector('.monster-search-field');
      const partyId = searchField.dataset.partyId;
      const slotIndex = Number(searchField.dataset.slotIndex);

      if (!monsterId) {
        clearPartySlot(partyId, slotIndex);
        return;
      }

      const targetParty = parties.find((party) => party.id === partyId);
      if (!targetParty) return;

      targetParty.slots[slotIndex] = monsterId;
      saveParties();
      renderParties();
    });
  });
}

function clearPartySlot(partyId, slotIndex, restoreFocus = false) {
  const targetParty = parties.find((party) => party.id === partyId);
  if (!targetParty || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= targetParty.slots.length) return;
  if (!targetParty.slots[slotIndex]) return;

  targetParty.slots[slotIndex] = '';
  saveParties();
  renderParties();

  if (restoreFocus) {
    const searchField = Array.from(document.querySelectorAll('.monster-search-field'))
      .find((input) => input.dataset.partyId === partyId && Number(input.dataset.slotIndex) === slotIndex);
    searchField?.focus();
  }
}

function resetMonsterForm() {
  const ui = getUi();
  if (ui.monsterForm) ui.monsterForm.reset();
  if (ui.monsterIdInput) ui.monsterIdInput.value = '';
  if (ui.monsterSearchInput) ui.monsterSearchInput.value = '';
  
  // チェックボックスをリセット
  document.querySelectorAll('input[name="passive-race"], input[name="passive-element"], input[name="second-passive-race"], input[name="second-passive-element"]').forEach(checkbox => {
    checkbox.checked = false;
  });
  
  renderMonsterSearchResults();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildPartyReportHtml() {
  let html = `
    <style>
      .pdf-print-content, .party-print-root { padding: 6mm; color: #000; background: #fff; font-family: "Segoe UI", "Yu Gothic", sans-serif; }
      .pdf-party { margin-bottom: 8px; page-break-inside: avoid; break-inside: avoid; }
      .pdf-party h2 { margin: 0 0 3px; font-size: 11px; line-height: 1.1; }
      .pdf-summary-table { width: 100%; border-collapse: collapse; font-size: 7px; line-height: 1.1; }
      .pdf-summary-table { table-layout: fixed; }
      .pdf-summary-table th, .pdf-summary-table td { padding: 1px 2px; border: 1px solid #777; text-align: left; vertical-align: middle; }
      .pdf-summary-table tr { page-break-inside: avoid; break-inside: avoid; }
      .pdf-summary-table thead { background: #eee; }
      .pdf-summary-table .monster-image-cell { width: 20px; padding: 1px; text-align: center; }
      .pdf-summary-table .monster-image { position: static; inset: auto; display: block; width: 18px; height: 18px; margin: auto; object-fit: contain; }
      .pdf-summary-table th[scope="row"] { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .pdf-summary-table .passive-value-cell { padding: 1px; text-align: center; white-space: nowrap; font-size: 6px; }
      .party-comparison-content .pdf-summary-table .passive-value-cell { font-size: 9px; }
      .pdf-summary-table .passive-value-individual { color: #374151; }
      .pdf-summary-table .passive-value-bonus { color: #006b5b; }
      .pdf-summary-table .passive-value-total { color: #173f8a; font-weight: 700; }
    </style>
  `;

  parties.forEach((party, partyIndex) => {
    const selectedMonsters = party.slots
      .map((monsterId, slotIndex) => ({
        monster: monsters.find((item) => item.id === monsterId),
        slotIndex
      }))
      .filter(({ monster }) => monster);
    if (!selectedMonsters.length) {
      html += `
        <section class="pdf-party">
          <h2>パーティー ${partyIndex + 1}</h2>
          <p class="pdf-empty-party">編成されたモンスターがありません。</p>
        </section>
      `;
      return;
    }

    html += `
      <section class="pdf-party">
        <h2>パーティー ${partyIndex + 1}</h2>
        <table class="pdf-summary-table">
          <colgroup>
            <col style="width: 4%"><col style="width: 20%"><col style="width: 7%"><col style="width: 7%"><col style="width: 14%">
            ${PASSIVE_STATS.map(() => '<col style="width: 2.6%"><col style="width: 2.6%"><col style="width: 2.8%">').join('')}
          </colgroup>
          <thead>
            <tr>
              <th rowspan="2"></th><th rowspan="2">モンスター</th><th rowspan="2">種族</th><th rowspan="2">属性</th><th rowspan="2">パッシブ対象</th>
              ${PASSIVE_STATS.map(({ label }) => `<th colspan="3">${label}</th>`).join('')}
            </tr>
            <tr>${PASSIVE_STATS.map(() => '<th>個</th><th>＋</th><th>計</th>').join('')}</tr>
          </thead>
          <tbody>
    `;

    selectedMonsters.forEach(({ monster, slotIndex }) => {
      const bonuses = getPassiveBonuses(party, slotIndex, monster);
      html += `
        <tr>
          <td class="monster-image-cell">${monster.imageUrl ? `<img class="monster-image" src="${escapeHtml(monster.imageUrl)}" alt="">` : ''}</td>
          <th scope="row">${escapeHtml(monster.name)}</th>
          <td>${escapeHtml(monster.race || '未設定')}</td>
          <td>${escapeHtml(monster.element || '未設定')}</td>
          <td>${escapeHtml(formatPassiveTargets(monster))}</td>
          ${PASSIVE_STATS.map(({ key }) => {
            const individual = Number(monster[key]) || 0;
            const bonus = bonuses[key];
            return `<td class="passive-value-cell passive-value-individual">${individual}</td><td class="passive-value-cell passive-value-bonus">${bonus}</td><td class="passive-value-cell passive-value-total">${individual + bonus}</td>`;
          }).join('')}
        </tr>
      `;
    });

    html += '</tbody></table></section>';
  });

  return html;
}

function createPartyReportContent(className) {
  const content = document.createElement('div');
  content.className = className;
  content.innerHTML = buildPartyReportHtml();
  return content;
}

function showPartyComparison() {
  const existing = document.getElementById('party-compare-overlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.id = 'party-compare-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;overflow:hidden;background:#fff;';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'secondary-btn';
  closeBtn.innerHTML = '<i class="fas fa-xmark" aria-hidden="true"></i>閉じる';
  closeBtn.style.cssText = 'margin:8px;flex:none;z-index:5;background:#e8f0fe;color:#111;border:1px solid #6aa9ff;cursor:pointer;';
  closeBtn.addEventListener('click', () => overlay.remove());
  const content = createPartyReportContent('pdf-print-content party-comparison-content');
  content.style.display = 'block';
  content.style.padding = '2px';
  content.style.cssText += ';flex:1;min-height:0;overflow:auto;';
  const pdfBtn = document.createElement('button');
  pdfBtn.type = 'button';
  pdfBtn.className = 'primary-btn';
  pdfBtn.innerHTML = '<i class="fas fa-file-pdf" aria-hidden="true"></i>PDF出力';
  pdfBtn.style.cssText = 'margin:8px 8px 8px 0;flex:none;z-index:5;cursor:pointer;';
  pdfBtn.addEventListener('click', generatePdfFromParties);
  const toolbar = document.createElement('div');
  toolbar.style.cssText = 'display:flex;align-items:center;position:sticky;top:0;flex:none;z-index:4;background:#fff;';
  toolbar.append(closeBtn, pdfBtn);
  overlay.append(toolbar, content);
  document.body.appendChild(overlay);
  synchronizeComparisonColumnWidths(content);
}

function synchronizeComparisonColumnWidths(content) {
  const statColumnWidth = 34;
  const tables = Array.from(content.querySelectorAll('.pdf-summary-table'));
  if (!tables.length) return;

  const columnWidths = [];
  tables.forEach((table) => {
    table.style.tableLayout = 'auto';
    table.style.width = 'max-content';
    table.style.minWidth = '0';
    table.style.fontSize = '9px';
    table.style.borderCollapse = 'separate';
    table.style.borderSpacing = '0';
    table.querySelectorAll('colgroup col').forEach((column) => {
      column.removeAttribute('style');
    });
  });

  tables.forEach((table) => {
    table.querySelectorAll('tbody tr').forEach((row) => {
      let columnIndex = 0;
      row.querySelectorAll('th, td').forEach((cell) => {
        const span = Number(cell.colSpan) || 1;
        const width = cell.getBoundingClientRect().width / span;
        for (let index = 0; index < span; index += 1) {
          columnWidths[columnIndex] = Math.max(columnWidths[columnIndex] || 0, width);
          columnIndex += 1;
        }
      });
    });
  });

  tables.forEach((table) => {
    const columns = Array.from(table.querySelectorAll('colgroup col'));
    columns.forEach((column, index) => {
      const statColumnType = index >= 5 ? (index - 5) % 3 : -1;
      const width = statColumnType >= 0 ? statColumnWidth : Math.ceil(columnWidths[index] || 28);
      Object.assign(column.style, { width: `${width}px`, minWidth: `${width}px`, maxWidth: `${width}px` });
    });
    table.style.tableLayout = 'fixed';
    table.style.width = `${columns.reduce((total, column, index) => {
      const statColumnType = index >= 5 ? (index - 5) % 3 : -1;
      const width = statColumnType >= 0 ? statColumnWidth : columnWidths[index];
      return total + Math.ceil(width || 28);
    }, 0)}px`;
  });
}

async function updateCommitDisplay() {
  const versionEl = document.getElementById('app-version');
  if (!versionEl) return;

  try {
    const response = await fetch('https://api.github.com/repos/monbasyama/monbas_passive_calculator/commits?per_page=1');
    if (!response.ok) return;

    const match = (response.headers.get('Link') || '').match(/[?&]page=(\d+)>;\s*rel="last"/);
    const revision = match ? match[1] : '1';
    versionEl.textContent = `ver 1.0.${revision}`;
  } catch {}
}

function generatePdfFromParties() {
  // iPhoneのホーム画面から起動するスタンドアロン表示では、別ウィンドウ印刷も
  // そのままの印刷も動作しないため、PDFファイルを生成して共有シートから保存する。
  // 通常のブラウザでは、従来どおり別ウィンドウを開いて印刷する。
  const isStandalone = window.navigator.standalone === true ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
  if (isStandalone) {
    generatePdfFromPartiesStandalone();
    return;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('PDF出力画面を開けませんでした。ポップアップを許可してください。');
    return;
  }

  const printDocument = printWindow.document;
  printDocument.open();
  printDocument.write(`<!DOCTYPE html>
    <html lang="ja">
      <head>
        <meta charset="UTF-8">
        <title>パーティー比較</title>
        <style>
          @page { margin: 8mm; }
          html, body { margin: 0; min-height: 0; background: #fff; }
        </style>
      </head>
      <body><main class="party-print-root">${buildPartyReportHtml()}</main></body>
    </html>`);
  printDocument.close();

  const images = Array.from(printDocument.images);
  const imageLoads = images.map((image) => {
    if (image.complete) return Promise.resolve();

    return new Promise((resolve) => {
      let timeoutId;
      const finish = () => {
        clearTimeout(timeoutId);
        resolve();
      };
      image.addEventListener('load', finish, { once: true });
      image.addEventListener('error', finish, { once: true });
      timeoutId = setTimeout(finish, 8000);
    });
  });

  Promise.all(imageLoads).then(() => {
    printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
    printWindow.focus();
    printWindow.print();
  });
}

// ライブラリは外部CDNではなくサイト内のファイルから読み込む。
// ホーム画面版では外部サイトへの通信が不安定になる場合があるため。
const PDF_LIBRARY_URLS = [
  'lib/html2canvas.min.js',
  'lib/jspdf.umd.min.js'
];

function loadExternalScript(url, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const succeed = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error(`script load timeout: ${url}`)), timeoutMs);
    const existing = document.querySelector(`script[src="${url}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        succeed();
      } else {
        existing.addEventListener('load', succeed, { once: true });
        existing.addEventListener('error', () => fail(new Error(`script load failed: ${url}`)), { once: true });
      }
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      succeed();
    }, { once: true });
    script.addEventListener('error', () => fail(new Error(`script load failed: ${url}`)), { once: true });
    document.head.appendChild(script);
  });
}

function withTimeout(promise, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout: ${label}`)), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });
}

async function buildPartyPdfBlob(onProgress) {
  if (typeof onProgress === 'function') {
    onProgress('ライブラリを読み込んでいます');
  }
  for (const url of PDF_LIBRARY_URLS) {
    await loadExternalScript(url);
  }
  const html2canvas = window.html2canvas;
  const jsPDF = window.jspdf && window.jspdf.jsPDF;
  if (typeof html2canvas !== 'function' || typeof jsPDF !== 'function') {
    throw new Error('PDF library unavailable');
  }

  const template = document.createElement('template');
  template.innerHTML = buildPartyReportHtml();
  const styleElement = template.content.querySelector('style');
  const styleHtml = styleElement ? styleElement.outerHTML : '';
  const sections = Array.from(template.content.querySelectorAll('.pdf-party'));
  if (!sections.length) {
    throw new Error('no party sections');
  }

  // 向きはブラウザ版の印刷に合わせて縦（portrait）にする。
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 8;
  const contentWidth = pdf.internal.pageSize.getWidth() - margin * 2;
  const contentHeight = pdf.internal.pageSize.getHeight() - margin * 2;
  let isFirstPage = true;
  // ブラウザ版の印刷と動きを合わせるため、パーティーをページに
  // 収まる分だけ詰めてから改ページする。そのための作業用キャンバス。
  let pageCanvas = null;
  let pageContext = null;
  let pageHeightPx = 0;
  let pageCursor = 0;
  const ensurePageCanvas = (width, pxPerMm) => {
    if (pageCanvas) return;
    pageHeightPx = Math.max(1, Math.floor(contentHeight * pxPerMm));
    pageCanvas = document.createElement('canvas');
    pageCanvas.width = width;
    pageCanvas.height = pageHeightPx;
    pageContext = pageCanvas.getContext('2d');
    pageContext.fillStyle = '#ffffff';
    pageContext.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    pageCursor = 0;
  };
  const flushPage = () => {
    if (!pageCanvas || pageCursor === 0) return;
    if (!isFirstPage) pdf.addPage();
    isFirstPage = false;
    // ブラウザ版の印刷に画質を合わせるため、最高画質の JPEG で埋め込む（描画も scale 3 で高解像度化）。
    pdf.addImage(pageCanvas.toDataURL('image/jpeg', 1.0), 'JPEG', margin, margin, contentWidth, contentHeight);
    pageContext.fillStyle = '#ffffff';
    pageContext.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    pageCursor = 0;
  };

  // パーティーごとに分けて取り込むことで、キャンバスが大きくなりすぎて
  // スマホ側の上限に当たったり、処理が止まったりするのを避ける。
  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex += 1) {
    if (typeof onProgress === 'function') {
      onProgress(`画像を準備しています（${sectionIndex + 1}／${sections.length}）`);
    }
    // アプリ画面とは別の小さな文書（iframe）の中で描く。
    // 画面全体を複製するとスマホでは処理が重くなり止まってしまうため、
    // レポート部分だけの文書を用意して、そこだけを描く。
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:absolute;left:-10000px;top:0;width:776px;height:800px;border:0;';
    document.body.appendChild(iframe);
    try {
      const frameDocument = iframe.contentDocument;
      frameDocument.open();
      frameDocument.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#ffffff;}</style></head><body>${styleHtml}<div class="pdf-print-content" style="width:776px;background:#ffffff;">${sections[sectionIndex].outerHTML}</div></body></html>`);
      frameDocument.close();
      const capture = frameDocument.querySelector('.pdf-print-content');
      if (!capture) throw new Error('capture unavailable');
      // モンスター画像の配信元は CORS の制限でそのままではキャンバスに取り込めないため、
      // 画像プロキシ経由で取得し、データURLに変換してから差し替える（アイコンも今まで通り表示する）。
      const imageDataCache = new Map();
      const fetchImageDataUrl = (src) => {
        if (!imageDataCache.has(src)) {
          imageDataCache.set(src, (async () => {
            const proxyUrl = `https://images.weserv.nl/?url=${encodeURIComponent(src.replace(/^https?:\/\//, ''))}`;
            // 取得が止まったまま全体が固まらないよう、一定時間で打ち切る。
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            try {
              const response = await fetch(proxyUrl, { signal: controller.signal });
              if (!response.ok) throw new Error('image fetch failed');
              const blob = await response.blob();
              return await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.addEventListener('load', () => resolve(reader.result));
                reader.addEventListener('error', () => reject(new Error('image read failed')));
                reader.readAsDataURL(blob);
              });
            } finally {
              clearTimeout(timer);
            }
          })());
        }
        return imageDataCache.get(src);
      };
      const convertImage = async (image) => {
        try {
          image.src = await fetchImageDataUrl(image.src);
          await new Promise((resolve) => {
            if (image.complete && image.naturalWidth > 0) {
              resolve();
              return;
            }
            image.addEventListener('load', () => resolve(), { once: true });
            image.addEventListener('error', () => resolve(), { once: true });
            setTimeout(() => resolve(), 5000);
          });
        } catch (error) {
          image.remove();
        }
      };
      await Promise.all(Array.from(capture.querySelectorAll('img')).map(convertImage));
      if (typeof onProgress === 'function') {
        onProgress(`ページを描いています（${sectionIndex + 1}／${sections.length}）`);
      }
      const canvas = await withTimeout(
        html2canvas(capture, { backgroundColor: '#ffffff', scale: 3, logging: false }),
        45000,
        'render'
      );
      const pxPerMm = canvas.width / contentWidth;
      ensurePageCanvas(canvas.width, pxPerMm);
      // 取り込み時の上下の余白（.pdf-print-content の padding）は、
      // ページに詰める際に取り除く（ブラウザ版の印刷の詰まり方に合わせる）。
      const padPx = Math.min(Math.floor(canvas.height / 2), Math.round(6 * pxPerMm));
      const srcTop = padPx;
      const srcBottom = canvas.height - padPx;
      const sectionHeight = srcBottom - srcTop;
      if (sectionHeight > 0) {
        // パーティーがページの途中で割れないよう、残りのスペースに
        // 入りきらなければ次のページの先頭から始める。
        if (pageCursor > 0 && sectionHeight > pageHeightPx - pageCursor && sectionHeight <= pageHeightPx) {
          flushPage();
        }
        let srcY = srcTop;
        while (srcY < srcBottom) {
          if (pageCursor >= pageHeightPx) flushPage();
          const slice = Math.min(pageHeightPx - pageCursor, srcBottom - srcY);
          pageContext.drawImage(canvas, 0, srcY, canvas.width, slice, 0, pageCursor, canvas.width, slice);
          pageCursor += slice;
          srcY += slice;
        }
      }
    } finally {
      iframe.remove();
    }
  }
  flushPage();
  return pdf.output('blob');
}

function showPdfProgressOverlay() {
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);';
  const box = document.createElement('div');
  box.style.cssText = 'background:#ffffff;color:#111111;border-radius:12px;padding:20px 24px;max-width:82vw;text-align:center;font-size:15px;';
  const status = document.createElement('p');
  status.textContent = 'ライブラリを読み込んでいます…';
  status.style.cssText = 'margin:0;';
  box.appendChild(status);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
  return {
    setStatus(text) {
      status.textContent = text;
    },
    showSaveButton(onSave) {
      status.textContent = 'PDFができました。';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'primary-btn';
      saveBtn.textContent = 'PDFを保存する';
      saveBtn.style.cssText = 'display:block;margin:12px auto 8px;padding:12px 28px;font-size:16px;cursor:pointer;';
      saveBtn.addEventListener('click', onSave);
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'secondary-btn';
      closeBtn.textContent = '閉じる';
      closeBtn.style.cssText = 'display:block;margin:0 auto;padding:8px 20px;cursor:pointer;';
      closeBtn.addEventListener('click', () => overlay.remove());
      box.append(saveBtn, closeBtn);
    },
    close() {
      overlay.remove();
    }
  };
}

async function generatePdfFromPartiesStandalone() {
  const progress = showPdfProgressOverlay();
  let blob;
  let lastStep = 'ライブラリを読み込んでいます';
  try {
    blob = await buildPartyPdfBlob((text) => {
      lastStep = text;
      progress.setStatus(`${text}…`);
    });
  } catch (error) {
    progress.close();
    alert(`PDFの作成に失敗しました（${lastStep}の途中で止まりました）。通信環境を確認してもう一度お試しください。`);
    return;
  }
  // iPhone の共有シートは、ボタンを押した直後でないと呼び出しを拒否される。
  // そのため作成が終わってから「PDFを保存する」ボタンを出し、
  // そのボタンの操作の中で共有シートを開くようにする。
  progress.showSaveButton(async () => {
    const fileName = 'パーティー比較.pdf';
    try {
      const file = new File([blob], fileName, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          progress.close();
          return;
        } catch (error) {
          if (error && error.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      progress.close();
    } catch (error) {
      alert('PDFの保存に失敗しました。もう一度お試しください。');
    }
  });
}

const AI_STAT_KEYWORDS = {
  attack: ['攻撃力', '攻撃', '攻'],
  defense: ['防御力', '防御', '防'],
  agility: ['素早さ', 'すばやさ', '素早', '速度', '敏捷'],
  hp: ['hp', 'ＨＰ', '体力'],
  sp: ['sp', 'ＳＰ'],
  crt: ['crt', 'クリティカル', 'クリ']
};

function parseAiStats(text) {
  const lower = text.toLowerCase();
  return PASSIVE_STATS.map(({ key }) => key).filter((key) => AI_STAT_KEYWORDS[key].some((word) => lower.includes(word.toLowerCase())));
}

const AI_PARTY_SIZE = 5;

function parseAiTargets(text) {
  return [...RACE_OPTIONS, ...ELEMENT_OPTIONS].filter((target) => text.includes(target));
}

function scorePartyForStats(slotIds, statKeys, single = false, focusId = '') {
  const party = { slots: slotIds };
  const values = slotIds.map((id, index) => {
    const monster = monsters.find((m) => m.id === id);
    if (!monster) return 0;
    const bonuses = getPassiveBonuses(party, index, monster);
    return statKeys.reduce((s, key) => s + (Number(monster[key]) || 0) + bonuses[key], 0);
  });
  if (focusId) {
    const focusValue = values[slotIds.indexOf(focusId)] || 0;
    return { score: focusValue, total: focusValue, values: [focusValue] };
  }
  const total = values.reduce((sum, v) => sum + v, 0);
  return { score: single ? Math.max(0, ...values) : total, total, values };
}

function optimizeParty(pool, statKeys, fixedIds = [], single = false, condition = null, focusId = '') {
  const size = Math.min(AI_PARTY_SIZE, pool.length + fixedIds.length);
  const freeCount = size - fixedIds.length;
  if (size <= 0) return null;

  // 単体モードは最大値が同点でも合計が高い方を優先して探索を進める
  const evaluate = (ids) => {
    const { score, total, values } = scorePartyForStats(ids, statKeys, single, focusId);
    if (!condition) return { score, rank: single ? score * 1000 + total : score };

    const satisfied = values.filter((v) => v >= condition.min && v <= condition.max).length;
    // 上限のみの条件では合計が低い方、それ以外は高い方を優先する
    const tieBreak = condition.min === -Infinity ? -total : total;
    return { score: satisfied, rank: Math.min(satisfied, condition.count) * 1e7 + satisfied * 1e4 + tieBreak };
  };
  const ranked = [...pool].sort((a, b) => statKeys.reduce((s, k) => s + getCombinedPassiveStat(b, k) - getCombinedPassiveStat(a, k), 0));
  let best = null;
  let bestEval = { score: -1, rank: -Infinity };

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const free = attempt === 0
      ? ranked.slice(0, freeCount).map((m) => m.id)
      : [...pool].sort(() => Math.random() - 0.5).slice(0, freeCount).map((m) => m.id);
    let current = [...fixedIds, ...free];
    let currentEval = evaluate(current);
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = fixedIds.length; i < size; i += 1) {
        for (const candidate of pool) {
          if (current.includes(candidate.id)) continue;
          const next = [...current];
          next[i] = candidate.id;
          const nextEval = evaluate(next);
          if (nextEval.rank > currentEval.rank) {
            current = next;
            currentEval = nextEval;
            improved = true;
          }
        }
      }
    }
    if (currentEval.rank > bestEval.rank) {
      best = current;
      bestEval = currentEval;
    }
  }

  return { slots: [...best, ...Array(6 - size).fill('')], score: bestEval.score, rank: bestEval.rank };
}

function buildTopParties(statKeys, targets = [], excludedIds = new Set(), count = 3, includedIds = [], single = false, condition = null, focusId = '') {
  const focus = monsters.find((m) => m.id === focusId);
  const pool = monsters.filter((m) => !excludedIds.has(m.id)
    && (!focus || monsterHasPassiveTarget(m, focus.race) || monsterHasPassiveTarget(m, focus.element))
    && !includedIds.includes(m.id)
    && (condition || statKeys.some((key) => getCombinedPassiveStat(m, key) > 0))
    && (!targets.length || targets.some((t) => monsterHasPassiveTarget(m, t))));

  const first = optimizeParty(pool, statKeys, includedIds, single, condition, focusId);
  if (!first) return [];

  const results = new Map();
  const addResult = (result) => {
    if (result) results.set([...result.slots].filter(Boolean).sort().join(','), result);
  };
  addResult(first);
  first.slots.filter((id) => id && !includedIds.includes(id))
    .forEach((id) => addResult(optimizeParty(pool.filter((m) => m.id !== id), statKeys, includedIds, single, condition, focusId)));

  return [...results.values()].sort((a, b) => b.rank - a.rank).slice(0, count);
}

function classifyMentionedMonsters(text) {
  let mentions = monsters
    .filter((m) => m.name.length >= 2 && text.includes(m.name))
    .map((m) => ({ monster: m, index: text.indexOf(m.name) }));
  mentions = mentions.filter((x) => !mentions.some((y) => y !== x && y.monster.name.length > x.monster.name.length && y.monster.name.includes(x.monster.name)));
  mentions.sort((a, b) => a.index - b.index);

  const excludeWords = /^.{0,3}?(以外|を?除外|を?除いて|を?除いた|を?除き|を?除く|抜き|を?抜いて|を?外して|なし|無し)/;
  const includeWords = /^.{0,3}?(を?含む|を?含め|を?含み|を?含んで|を?含んだ|を?入れて|を?入れた|が入った|を?必ず|を?固定)/;
  let carried = null;
  mentions.slice().reverse().forEach((mention) => {
    const rest = text.slice(mention.index + mention.monster.name.length);
    const nextMention = mentions.find((x) => x.index > mention.index);
    const segment = nextMention ? rest.slice(0, nextMention.index - mention.index - mention.monster.name.length) : rest;
    if (excludeWords.test(segment)) mention.mode = 'exclude';
    else if (includeWords.test(segment)) mention.mode = 'include';
    else if (nextMention && /^(\s|と|や|も|、|,|，|・|&|＆|および|及び|ならびに|並びに|かつ|それと|あと)*$/.test(segment)) mention.mode = carried;
    else if (/^の/.test(segment)) mention.mode = 'focus';
    else mention.mode = null;
    carried = mention.mode;
  });
  return mentions;
}

function parseAiCondition(text) {
  const t = text.normalize('NFKC');
  const kanji = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5 };
  const countMatch = t.match(/(\d+|[一二三四五])\s*(?:体|匹)/);
  const count = countMatch ? Math.min(AI_PARTY_SIZE, Number(countMatch[1]) || kanji[countMatch[1]]) : 1;

  let min = -Infinity;
  let max = Infinity;
  const range = t.match(/(\d+)\s*(?:[〜~ー-]|から)\s*(\d+)/);
  if (range) {
    min = Number(range[1]);
    max = Number(range[2]);
  } else if (/(\d+)\s*(ちょうど|丁度|ぴったり|と同じ)/.test(t)) {
    min = max = Number(t.match(/(\d+)\s*(?:ちょうど|丁度|ぴったり|と同じ)/)[1]);
  } else {
    const lower = t.match(/(\d+)\s*(以上|超)/);
    const upper = t.match(/(\d+)\s*(以下|未満)/);
    if (lower) min = Number(lower[1]) + (lower[2] === '超' ? 1 : 0);
    if (upper) max = Number(upper[1]) - (upper[2] === '未満' ? 1 : 0);
  }
  if (min === -Infinity && max === Infinity) return null;
  return { count: Math.max(1, count), min, max };
}

function describeCondition(condition) {
  const range = condition.min !== -Infinity && condition.max !== Infinity
    ? `${condition.min}〜${condition.max}`
    : condition.min !== -Infinity ? `${condition.min}以上` : `${condition.max}以下`;
  return `${condition.count}体以上が${range}`;
}

function parseAiSingleMode(text) {
  return /(1体|一体|単体|1匹|一匹)/.test(text);
}

function setAiInputText(text) {
  const input = document.getElementById('ai-chat-input');
  if (!input) return;
  input.value = text;
  input.focus();
  input.setSelectionRange(text.length, text.length);
}

function appendAiMessage(role, text) {
  const log = document.getElementById('ai-chat-log');
  if (!log) return null;
  const item = document.createElement('div');
  item.className = `ai-chat-message ai-chat-${role}`;
  item.textContent = text;
  if (role === 'user') {
    item.classList.add('ai-chat-reusable');
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.title = 'クリックで入力欄に貼り付け';
    const reuse = () => setAiInputText(text);
    item.addEventListener('click', reuse);
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        reuse();
      }
    });
  }
  log.appendChild(item);
  log.scrollTop = log.scrollHeight;
  return item;
}

function appendAiPartyChoices(results, intro, single = false, hasCondition = false) {
  const message = appendAiMessage('bot', intro);
  if (!message) return;

  const list = document.createElement('div');
  list.className = 'ai-party-choices';
  results.forEach((result, index) => {
    const label = document.createElement('label');
    label.className = 'ai-party-choice';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const names = result.slots.map((id) => monsters.find((m) => m.id === id)).filter(Boolean).map((m) => m.name).join('、');
    label.append(checkbox, ` ${index + 1}位（${hasCondition ? `条件達成${result.score}体` : `${single ? '最大' : '合計'}${result.score}`}）: ${names}`);
    list.appendChild(label);
  });

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'secondary-btn';
  addButton.textContent = '選択したパーティーを追加';
  addButton.addEventListener('click', () => {
    const selected = results.filter((_, i) => list.querySelectorAll('input')[i].checked);
    if (!selected.length) return;

    const hasEmptyParty = parties.length === 1 && parties[0].slots.every((id) => !id);
    const added = selected.map((result) => ({ ...createNewParty(), slots: result.slots }));
    parties = hasEmptyParty ? added : [...parties, ...added];
    saveParties();
    renderParties();
    list.querySelectorAll('input').forEach((input) => { input.checked = false; });
    appendAiMessage('bot', `${selected.length}件のパーティーを追加しました。`);
  });

  const makeToggle = (text, checked) => {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'secondary-btn';
    toggle.textContent = text;
    toggle.addEventListener('click', () => {
      list.querySelectorAll('input').forEach((input) => { input.checked = checked; });
    });
    return toggle;
  };

  message.append(list, makeToggle('全選択', true), makeToggle('全解除', false), addButton);
}

function handleAiSearch(text) {
  appendAiMessage('user', text);

  // 名前の一部がステータス・種族語と誤認されないよう、モンスター名を除去してから解析する
  const mentions = classifyMentionedMonsters(text);
  const excluded = mentions.filter((x) => x.mode === 'exclude').map((x) => x.monster);
  const focusMonster = (mentions.find((x) => x.mode === 'focus') || {}).monster;
  const included = [
    ...(focusMonster ? [focusMonster] : []),
    ...mentions.filter((x) => x.mode === 'include').map((x) => x.monster)
  ].filter((m, i, all) => all.indexOf(m) === i).slice(0, AI_PARTY_SIZE);
  const cleaned = mentions.reduce((acc, x) => acc.split(x.monster.name).join(' '), text);

  const statKeys = parseAiStats(cleaned);
  if (!statKeys.length) {
    appendAiMessage('bot', '対象のステータスを認識できませんでした。「攻撃力」「防御力」「素早さ」「HP」「SP」「Crt」のいずれかを含めて入力してください。');
    return;
  }

  const targets = parseAiTargets(cleaned);
  const condition = parseAiCondition(cleaned);
  const single = !condition && (Boolean(focusMonster) || parseAiSingleMode(cleaned));
  let results = buildTopParties(statKeys, targets, new Set(excluded.map((m) => m.id)), 3, included.map((m) => m.id), single, condition, focusMonster ? focusMonster.id : '');
  const statLabels = PASSIVE_STATS.filter(({ key }) => statKeys.includes(key)).map(({ label }) => label).join('・');
  const labels = `${targets.length ? `${targets.join('・')}パッシブの` : ''}${focusMonster ? `${focusMonster.name}の` : single ? '1体の' : ''}${statLabels}`;
  if (condition) {
    const bestCount = results.length ? results[0].score : 0;
    results = results.filter((r) => r.score >= condition.count);
    if (!results.length) {
      appendAiMessage('bot', `${labels}が${describeCondition(condition)}になるパーティーは見つかりませんでした（最大${bestCount}体）。`);
      return;
    }
  }
  if (!results.length) {
    appendAiMessage('bot', `${labels}に該当するモンスターが見つかりませんでした。`);
    return;
  }

  const notes = [
    excluded.length ? `除外: ${excluded.map((m) => m.name).join('、')}` : '',
    included.length ? `含む: ${included.map((m) => m.name).join('、')}` : ''
  ].filter(Boolean).join(' / ');
  const intro = condition
    ? `${labels}が${describeCondition(condition)}になるパーティー候補です`
    : `${labels}が高いパーティー候補です`;
  appendAiPartyChoices(results, `${intro}${notes ? `（${notes}）` : ''}。追加するものにチェックしてください。`, single, Boolean(condition));
}

function findMonsterSuggestions(textBeforeCaret) {
  const maxLength = Math.min(20, textBeforeCaret.length);
  for (let length = maxLength; length >= 2; length -= 1) {
    const fragment = textBeforeCaret.slice(-length);
    if (/[\s、,，。]/.test(fragment)) continue;
    const matches = monsters
      .filter((m) => m.name.includes(fragment) && m.name !== fragment)
      .sort((a, b) => Number(b.name.startsWith(fragment)) - Number(a.name.startsWith(fragment)));
    if (matches.length) return { fragment, matches: matches.slice(0, 8) };
  }
  return null;
}

function initializeAiSearch() {
  const button = document.getElementById('ai-search-btn');
  const panel = document.getElementById('ai-search-panel');
  const input = document.getElementById('ai-chat-input');
  const clearButton = document.getElementById('ai-chat-clear');
  if (!button || !panel || !input) return;

  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) input.focus();
  });

  const suggestList = document.getElementById('ai-chat-suggest');
  const hideSuggestions = () => {
    if (!suggestList) return;
    suggestList.hidden = true;
    suggestList.replaceChildren();
  };
  const showSuggestions = () => {
    if (!suggestList) return;
    const caret = input.selectionStart;
    const found = findMonsterSuggestions(input.value.slice(0, caret));
    hideSuggestions();
    if (!found) return;

    found.matches.forEach((monster) => {
      const item = document.createElement('li');
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'ai-suggest-item';
      option.setAttribute('role', 'option');
      option.textContent = monster.name;
      option.addEventListener('mousedown', (event) => event.preventDefault());
      option.addEventListener('click', () => {
        const before = input.value.slice(0, caret - found.fragment.length);
        const after = input.value.slice(caret);
        input.value = `${before}${monster.name}${after}`;
        const position = before.length + monster.name.length;
        input.focus();
        input.setSelectionRange(position, position);
        hideSuggestions();
      });
      item.appendChild(option);
      suggestList.appendChild(item);
    });
    suggestList.hidden = false;
  };

  input.addEventListener('input', showSuggestions);
  input.addEventListener('blur', () => setTimeout(hideSuggestions, 150));

  const helpButton = document.getElementById('ai-help-btn');
  const helpPanel = document.getElementById('ai-help-panel');
  if (helpButton && helpPanel) {
    helpButton.addEventListener('click', () => {
      helpPanel.hidden = !helpPanel.hidden;
      helpButton.setAttribute('aria-expanded', String(!helpPanel.hidden));
    });
    helpPanel.querySelectorAll('.ai-example-btn').forEach((example) => {
      example.addEventListener('click', () => setAiInputText(example.textContent));
    });
  }

  if (clearButton) {
    clearButton.addEventListener('click', () => {
      input.value = '';
      hideSuggestions();
      const log = document.getElementById('ai-chat-log');
      if (log) log.replaceChildren();
      input.focus();
    });
  }

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) panel.requestSubmit();
  });

  panel.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    hideSuggestions();
    handleAiSearch(text);
  });
}

function initializePartyPage() {
  monsters = loadMonsters();
  parties = loadParties();

  const ui = getUi();

  if (ui.addPartyBtn) {
    ui.addPartyBtn.addEventListener('click', () => {
      parties.push(createNewParty());
      saveParties();
      renderParties();
    });
  }

  if (ui.clearPartiesBtn) {
    ui.clearPartiesBtn.addEventListener('click', () => {
      if (!window.confirm('すべてのパーティーがクリアされます。よろしいですか？')) return;

      parties = [createNewParty()];
      saveParties();
      renderParties();
    });
  }

  if (ui.compareBtn) {
    ui.compareBtn.addEventListener('click', showPartyComparison);
  }

  if (ui.pdfExportBtn) {
    ui.pdfExportBtn.addEventListener('click', generatePdfFromParties);
  }

  const refreshButton = document.getElementById('party-refresh-data');
  if (refreshButton) {
    refreshButton.addEventListener('click', async () => {
      await refreshMonsterDataWithPopup(renderParties);
    });
  }

  initializeAiSearch();

  if (ui.partyRoot) {
    renderParties();
  }
}

function initializeMonsterCatalogPage() {
  monsters = loadMonsters();
  const filterForm = document.getElementById('monster-catalog-filter-form');
  const resetButton = document.getElementById('catalog-filter-reset');

  if (filterForm) {
    filterForm.addEventListener('input', renderMonsterCatalogResults);
    filterForm.addEventListener('change', renderMonsterCatalogResults);
  }

  if (resetButton && filterForm) {
    resetButton.addEventListener('click', () => {
      filterForm.reset();
      renderMonsterCatalogResults();
    });
  }

  renderMonsterCatalogResults();
}

function renderMonsterCatalogResults() {
  const filterForm = document.getElementById('monster-catalog-filter-form');
  const results = document.getElementById('monster-catalog-results');
  const resultCount = document.getElementById('monster-catalog-result-count');
  if (!filterForm || !results || !resultCount) return;

  const nameQuery = document.getElementById('catalog-name-filter').value.trim().toLocaleLowerCase();
  const checkedValues = (selector) => Array.from(filterForm.querySelectorAll(`${selector}:checked`), (input) => input.value);
  const races = checkedValues('.catalog-race-filter');
  const elements = checkedValues('.catalog-element-filter');
  const passiveRaces = checkedValues('.catalog-passive-race-filter');
  const passiveElements = checkedValues('.catalog-passive-element-filter');
  const ranges = PASSIVE_STATS.reduce((filterRanges, { key }) => {
    filterRanges[key] = {};
    ['min', 'max'].forEach((bound) => {
      const input = filterForm.querySelector(`[data-stat="${key}"][data-bound="${bound}"]`);
      filterRanges[key][bound] = input.value === '' ? null : Number(input.value);
    });
    return filterRanges;
  }, {});

  const filteredMonsters = monsters.filter((monster) => {
    const nameMatches = monster.name.toLocaleLowerCase().includes(nameQuery);
    const raceMatches = !races.length || races.includes(monster.race);
    const elementMatches = !elements.length || elements.includes(monster.element);
    const passiveRaceMatches = !passiveRaces.length || passiveRaces.every((target) => monsterHasPassiveTarget(monster, target));
    const passiveElementMatches = !passiveElements.length || passiveElements.every((target) => monsterHasPassiveTarget(monster, target));
    const secondPassive = getSecondPassive(monster);
    const statsMatch = PASSIVE_STATS.every(({ key }) => {
      const values = [Number(monster[key]) || 0];
      if (secondPassive) values.push(Number(secondPassive[key]) || 0);
      const { min, max } = ranges[key];
      return values.some((value) => (min === null || value >= min) && (max === null || value <= max));
    });

    return nameMatches && raceMatches && elementMatches && passiveRaceMatches && passiveElementMatches && statsMatch;
  });

  resultCount.textContent = `${filteredMonsters.length} / ${monsters.length} 件`;
  results.innerHTML = filteredMonsters.length
    ? filteredMonsters.map((monster) => {
      const image = monster.imageUrl
        ? `<img class="catalog-monster-image" src="${escapeHtml(monster.imageUrl)}" alt="${escapeHtml(monster.name)}" loading="lazy">`
        : '<span class="catalog-no-image">画像なし</span>';
      const linkedImage = monster.imageUrl && monster.wikiUrl
        ? `<a href="${escapeHtml(monster.wikiUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(monster.name)}のWikiを開く">${image}</a>`
        : image;
      return `
        <tr>
          <td>${linkedImage}</td>
          <th scope="row">${escapeHtml(monster.name)}</th>
          <td>${escapeHtml(monster.race || '未設定')}</td>
          <td>${escapeHtml(monster.element || '未設定')}</td>
          <td>${escapeHtml(formatPassiveTargets(monster))}</td>
          ${PASSIVE_STATS.map(({ key }) => `<td>${escapeHtml(formatCatalogStat(monster, key))}</td>`).join('')}
        </tr>
      `;
    }).join('')
    : '<tr><td class="catalog-empty-state" colspan="11">条件に一致するモンスターがいません。</td></tr>';
}

function initializeMonsterPage() {
  if (!authorizeMonsterManagerPage()) return;

  monsters = loadMonsters();
  parties = loadParties();

  const ui = getUi();

  if (ui.newMonsterBtn) {
    ui.newMonsterBtn.addEventListener('click', resetMonsterForm);
  }

  if (ui.cancelMonsterEditBtn) {
    ui.cancelMonsterEditBtn.addEventListener('click', resetMonsterForm);
  }

  if (ui.monsterForm) {
    ui.monsterForm.addEventListener('submit', (event) => {
      event.preventDefault();

      const id = ui.monsterIdInput ? ui.monsterIdInput.value : '';
      const name = ui.monsterNameInput ? ui.monsterNameInput.value.trim() : '';
      const race = ui.monsterRaceInput ? ui.monsterRaceInput.value.trim() : '';
      const element = ui.monsterElementInput ? ui.monsterElementInput.value.trim() : '';
      
      // パッシブ対象を収集
      const passiveTarget = [];
      document.querySelectorAll('input[name="passive-race"]:checked, input[name="passive-element"]:checked').forEach(checkbox => {
        passiveTarget.push(checkbox.value);
      });
      
      const attack = Number(ui.monsterAttackInput ? ui.monsterAttackInput.value : 0);
      const defense = Number(ui.monsterDefenseInput ? ui.monsterDefenseInput.value : 0);
      const agility = Number(ui.monsterAgilityInput ? ui.monsterAgilityInput.value : 0);
      const hp = Number(ui.monsterHpInput ? ui.monsterHpInput.value : 0);
      const sp = Number(ui.monsterSpInput ? ui.monsterSpInput.value : 0);
      const crt = Number(ui.monsterCrtInput ? ui.monsterCrtInput.value : 0);

      // 第2パッシブ対象と数値を収集
      const secondPassiveTarget = [];
      document.querySelectorAll('input[name="second-passive-race"]:checked, input[name="second-passive-element"]:checked').forEach(checkbox => {
        secondPassiveTarget.push(checkbox.value);
      });
      const secondPassive = normalizeSecondPassive({
        target: secondPassiveTarget,
        attack: Number(ui.monsterSecondAttackInput ? ui.monsterSecondAttackInput.value : 0),
        defense: Number(ui.monsterSecondDefenseInput ? ui.monsterSecondDefenseInput.value : 0),
        agility: Number(ui.monsterSecondAgilityInput ? ui.monsterSecondAgilityInput.value : 0),
        hp: Number(ui.monsterSecondHpInput ? ui.monsterSecondHpInput.value : 0),
        sp: Number(ui.monsterSecondSpInput ? ui.monsterSecondSpInput.value : 0),
        crt: Number(ui.monsterSecondCrtInput ? ui.monsterSecondCrtInput.value : 0)
      });

      const wikiUrl = sanitizeUrl(ui.monsterWikiUrlInput ? ui.monsterWikiUrlInput.value : '');
      const imageUrl = sanitizeUrl(ui.monsterImageUrlInput ? ui.monsterImageUrlInput.value : '');

      if (!name) {
        alert('モンスター名を入力してください。');
        return;
      }

      if (!race) {
        alert('種族を選択してください。');
        return;
      }

      if (!element) {
        alert('属性を選択してください。');
        return;
      }

      if (id) {
        const targetMonster = monsters.find((monster) => monster.id === id);
        if (targetMonster) {
          targetMonster.name = name;
          targetMonster.race = race;
          targetMonster.element = element;
          targetMonster.passiveTarget = passiveTarget;
          targetMonster.attack = attack;
          targetMonster.defense = defense;
          targetMonster.agility = agility;
          targetMonster.hp = hp;
          targetMonster.sp = sp;
          targetMonster.crt = crt;
          targetMonster.secondPassive = secondPassive;
          targetMonster.wikiUrl = wikiUrl;
          targetMonster.imageUrl = imageUrl;
        }
      } else {
        monsters.push({
          id: createId('monster'),
          name,
          race,
          element,
          passiveTarget,
          attack,
          defense,
          agility,
          hp,
          sp,
          crt,
          secondPassive,
          wikiUrl,
          imageUrl
        });
      }

      saveMonsters();
      renderMonsterSearchResults();
      renderParties();
      resetMonsterForm();
    });
  }

  if (ui.monsterSearchInput) {
    ui.monsterSearchInput.addEventListener('input', renderMonsterSearchResults);
  }

  renderMonsterSearchResults();
}

function startApp() {
  updateCommitDisplay();

  const isPartyPage = !!document.getElementById('parties-container');
  const isMonsterPage = !!document.getElementById('monster-search-input');
  const isMonsterCatalogPage = !!document.getElementById('monster-catalog-filter-form');

  if (isPartyPage) {
    initializePartyPage();
  }

  if (isMonsterPage) {
    initializeMonsterPage();
  }

  if (isMonsterCatalogPage) {
    initializeMonsterCatalogPage();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}
