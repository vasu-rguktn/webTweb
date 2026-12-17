export const STORAGE_KEY = 'webtcinema.v1';
const LEGACY_STORAGE_KEY = 'webtworld.v1';
export const CURRENT_VERSION = 1;

export const RANKS = [
  { name: 'Extra', minXp: 0 },
  { name: 'Supporting Actor', minXp: 100 },
  { name: 'Lead', minXp: 300 },
  { name: 'Director', minXp: 650 },
  { name: 'Producer', minXp: 1100 },
  { name: 'Legend', minXp: 1700 }
];

export const BADGE_DEFS = [
  { id: 'first-take', name: 'First Take', desc: 'Answer a challenge on the very first Take.' },
  { id: 'no-reels-lost', name: 'No Reels Lost', desc: 'Finish a Scene with all 3 Reels intact.' },
  { id: 'tag-titan', name: 'Tag Titan', desc: 'Complete an HTML Scramble Scene.' },
  { id: 'style-star', name: 'Style Star', desc: 'Complete a CSS Scramble Scene.' },
  { id: 'form-wizard', name: 'Form Wizard', desc: 'Pass a Forms Match-the-Following round.' },
  { id: 'scope-master', name: 'Scope Master', desc: 'Solve 10 Scope Studio challenges.' },
  { id: 'workshop-auteur', name: 'Workshop Auteur', desc: 'Pass 5 Function Workshop forms.' },
  { id: 'premiere', name: 'Premiere', desc: 'Earn 3 stars on any Scene.' }
];

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function defaultState() {
  return {
    version: CURRENT_VERSION,
    xp: 0,
    streak: 0,
    lastActiveDate: null,
    soundEnabled: false,
    theme: 'dark',
    badges: [],
    stats: {
      scopeSolved: 0,
      functionsSolved: 0,
      formsSolved: 0,
      htmlScenesDone: 0,
      cssScenesDone: 0
    },
    modules: {
      html: { unlockedScene: 0, currentScene: 0, currentItem: 0, sceneProgress: {}, stars: {} },
      css: { unlockedScene: 0, currentScene: 0, currentItem: 0, sceneProgress: {}, stars: {} },
      forms: { unlockedScene: 0, currentScene: 0, stars: {} },
      jsScope: { solvedIds: [], mode: 'predict', predictIdx: 0, mapIdx: 0, typeIdx: 0, courtIdx: 0 },
      jsFunc: { solvedIds: [], funcIdx: 0, activeTab: 'scope' }
    }
  };
}

/**
 * Migrates older persisted payloads to CURRENT_VERSION.
 */
export function migrateState(raw) {
  if (!raw || typeof raw !== 'object') return defaultState();
  const base = defaultState();
  return {
    ...base,
    ...raw,
    version: CURRENT_VERSION,
    soundEnabled: Boolean(raw.soundEnabled),
    theme: raw.theme === 'light' ? 'light' : 'dark',
    badges: Array.isArray(raw.badges) ? [...new Set(raw.badges)] : [],
    stats: { ...base.stats, ...(raw.stats || {}) },
    modules: {
      html: { ...base.modules.html, ...(raw.modules?.html || {}) },
      css: { ...base.modules.css, ...(raw.modules?.css || {}) },
      forms: { ...base.modules.forms, ...(raw.modules?.forms || {}) },
      jsScope: { ...base.modules.jsScope, ...(raw.modules?.jsScope || {}) },
      jsFunc: { ...base.modules.jsFunc, ...(raw.modules?.jsFunc || {}) }
    }
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaultState();
    return migrateState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

const listeners = new Set();

export function onStateChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
  for (const fn of listeners) fn(state);
}

export function getRank(xp) {
  let current = RANKS[0];
  let next = RANKS[1] || null;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].minXp) {
      current = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  return { current, next };
}

export function updateStreak(state) {
  const today = todayKey();
  if (state.lastActiveDate === today) return state;
  if (state.lastActiveDate) {
    const prev = new Date(`${state.lastActiveDate}T00:00:00`);
    const curr = new Date(`${today}T00:00:00`);
    const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
    state.streak = diffDays === 1 ? state.streak + 1 : 1;
  } else {
    state.streak = 1;
  }
  state.lastActiveDate = today;
  return state;
}

export function awardXP({ firstTake = false, usedHint = false, bonus = 0 } = {}) {
  const state = loadState();
  updateStreak(state);
  const earned = 10 + (usedHint ? 0 : 5) + (firstTake ? 5 : 0) + bonus;
  state.xp += earned;
  if (firstTake && !state.badges.includes('first-take')) {
    state.badges.push('first-take');
  }
  saveState(state);
  return { earned, state };
}

export function spendHintXP(cost = 5) {
  const state = loadState();
  if (state.xp < cost) return { ok: false, state };
  state.xp -= cost;
  saveState(state);
  return { ok: true, state };
}

export function grantBadge(badgeId) {
  const state = loadState();
  if (!state.badges.includes(badgeId)) {
    state.badges.push(badgeId);
    saveState(state);
  }
  return state;
}

export function recordSceneCompletion(moduleKey, sceneIndex, takesUsed, reelsRemaining) {
  const state = loadState();
  updateStreak(state);
  const mod = state.modules[moduleKey];
  if (!mod) return state;
  const stars = takesUsed <= 1 ? 3 : takesUsed === 2 ? 2 : 1;
  const prevStars = mod.stars[sceneIndex] || 0;
  mod.stars[sceneIndex] = Math.max(prevStars, stars);
  if (sceneIndex + 1 > (mod.unlockedScene || 0)) {
    mod.unlockedScene = sceneIndex + 1;
  }
  if (reelsRemaining === 3 && !state.badges.includes('no-reels-lost')) {
    state.badges.push('no-reels-lost');
  }
  if (stars === 3 && !state.badges.includes('premiere')) {
    state.badges.push('premiere');
  }
  if (moduleKey === 'html') {
    state.stats.htmlScenesDone += 1;
    if (!state.badges.includes('tag-titan')) state.badges.push('tag-titan');
  }
  if (moduleKey === 'css') {
    state.stats.cssScenesDone += 1;
    if (!state.badges.includes('style-star')) state.badges.push('style-star');
  }
  if (moduleKey === 'forms') {
    state.stats.formsSolved += 1;
    if (!state.badges.includes('form-wizard')) state.badges.push('form-wizard');
  }
  saveState(state);
  return { state, stars };
}

export function recordJsSolve(kind, itemId) {
  const state = loadState();
  updateStreak(state);
  if (kind === 'scope') {
    if (!state.modules.jsScope.solvedIds.includes(itemId)) {
      state.modules.jsScope.solvedIds.push(itemId);
      state.stats.scopeSolved = state.modules.jsScope.solvedIds.length;
    }
    if (state.stats.scopeSolved >= 10 && !state.badges.includes('scope-master')) {
      state.badges.push('scope-master');
    }
  } else if (kind === 'func') {
    if (!state.modules.jsFunc.solvedIds.includes(itemId)) {
      state.modules.jsFunc.solvedIds.push(itemId);
      state.stats.functionsSolved = state.modules.jsFunc.solvedIds.length;
    }
    if (state.stats.functionsSolved >= 5 && !state.badges.includes('workshop-auteur')) {
      state.badges.push('workshop-auteur');
    }
  }
  saveState(state);
  return state;
}

export function saveModuleProgress(moduleKey, patch) {
  const state = loadState();
  if (!state.modules[moduleKey]) return state;
  state.modules[moduleKey] = { ...state.modules[moduleKey], ...patch };
  saveState(state);
  return state;
}

export function saveSceneProgress(moduleKey, sceneIdx, itemIdx) {
  const state = loadState();
  const mod = state.modules[moduleKey];
  if (!mod) return state;
  const sp = { ...(mod.sceneProgress || {}), [sceneIdx]: itemIdx };
  state.modules[moduleKey] = {
    ...mod,
    currentScene: sceneIdx,
    currentItem: itemIdx,
    sceneProgress: sp
  };
  saveState(state);
  return state;
}

export function toggleSound() {
  const state = loadState();
  state.soundEnabled = !state.soundEnabled;
  saveState(state);
  return state.soundEnabled;
}

export function toggleTheme() {
  const state = loadState();
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  saveState(state);
  return state.theme;
}

export function resetAllProgress() {
  const fresh = defaultState();
  saveState(fresh);
  return fresh;
}

export function exportProgressJson() {
  return JSON.stringify(loadState(), null, 2);
}

export function importProgressJson(text) {
  const parsed = JSON.parse(text);
  const migrated = migrateState(parsed);
  saveState(migrated);
  return migrated;
}
