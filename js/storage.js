import { QUESTIONS } from '../data/questions.js';
import { FLASHCARDS } from '../data/flashcards.js';
import { SUMMARIES } from '../data/summaries.js';
import { SUBJECTS } from '../data/syllabus.js';
import { STUDY_PLAN_PHASES, getPlanDay } from '../data/studyPlan.js';
import { RPG_SKILLS, RPG_BOSSES, SHOP_ITEMS } from '../data/rpgData.js';
import {
  createInitialRpgState,
  ensureRpgState,
  getLevelInfo,
  getSkillValue,
  computeQuestsStatus,
  playSfx,
  showXpFloat,
  showLevelUpModal
} from './rpg.js';
import { getTodayKey } from './utils.js';

const STORAGE_KEY = 'coj_case_officer_prep_v1';

const SRS_INTERVALS = [1, 3, 7, 14, 30];

function addDaysToToday(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hydrateSrsInPlace(st) {
  const today = getTodayKey();
  if (!st.flashcardSrs || typeof st.flashcardSrs !== 'object') {
    st.flashcardSrs = {};
  }
  Object.entries(st.questionStats || {}).forEach(([qid, qst]) => {
    if (!qst || !qst.attempts) return;
    if (typeof qst.wrongCount !== 'number') {
      qst.wrongCount = Math.max(0, (qst.attempts || 0) - (qst.correct || 0));
    }
    if (!qst.nextReviewDate) {
      if (!qst.lastCorrect) {
        qst.srsLevel = 0;
        qst.srsInterval = 0;
        qst.nextReviewDate = today; // Wrong previously -> due immediately!
      } else {
        qst.srsLevel = 1;
        qst.srsInterval = 3;
        qst.nextReviewDate = addDaysToToday(3);
      }
    }
  });
}

function defaultExamDate() {
  return '2027-01-09';
}

function createInitialState() {
  return {
    theme: 'light',
    fontSize: 'md',
    examDate: defaultExamDate(),
    dailyGoalMinutes: 60,
    streakDays: 1,
    lastActiveDate: getTodayKey(),
    dailyCompletedDates: {},
    // questionId -> { attempts, correct, lastCorrect, lastAnsweredAt }
    questionStats: {},
    bookmarkedQuestions: [],
    questionNotes: {}, // questionId -> string
    customQuestions: [],
    // flashcardId -> 'new' | 'learning' | 'mastered'
    flashcardStatus: {},
    // flashcardId -> { level, interval, nextReviewDate }
    flashcardSrs: {},
    customFlashcards: [],
    // summaryId -> true
    readSummaries: {},
    // [{ id, title, subjectId, content, updatedAt }]
    personalNotes: [
      {
        id: 'note-welcome',
        title: 'โน้ตตัวอย่าง: จุดจำสำคัญห้ามสับสน ก.ต. / ก.บ.ศ. / ก.ศ.',
        subjectId: 'court-admin',
        content: '• ประธาน ก.ต. และ ก.บ.ศ. = ประธานศาลฎีกา\n• ประธาน ก.ศ. = ประธานศาลอุทธรณ์ (ออกสอบหลอกบ่อยมาก!)\n• เจ้าพนักงานคดีเป็นข้าราชการศาลยุติธรรม ดูแลงานบุคคลโดย ก.ศ.\n• ผู้บริโภคฟ้องด้วยวาจาได้ตาม ม.20 เจ้าพนักงานคดีบันทึกให้',
        updatedAt: new Date().toISOString()
      }
    ],
    // dayNumber (string) -> true
    completedPlanDays: {},
    // dayNumber (string) -> { [blockIdx]: true }
    completedPlanBlocks: {},
    // [{ id, date, mode, subjectId, total, correct, percent, durationSec }]
    examHistory: [],
    // dateKey -> minutes
    studyMinutesByDate: {},
    rpg: createInitialRpgState()
  };
}

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialState();
      ensureRpgState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    const merged = { ...createInitialState(), ...parsed };
    // Auto-migrate previously estimated Jan 16/23/30 dates to official confirmed Jan 9, 2570
    if (
      !merged.migratedExamDate20270109 &&
      ['2027-01-16', '2027-01-23', '2027-01-30'].includes(merged.examDate)
    ) {
      merged.examDate = '2027-01-09';
      merged.migratedExamDate20270109 = true;
    }
    updateStreakInPlace(merged);
    hydrateSrsInPlace(merged);
    ensureRpgState(merged);
    return merged;
  } catch {
    const fresh = createInitialState();
    ensureRpgState(fresh);
    return fresh;
  }
}

function updateStreakInPlace(st) {
  const today = getTodayKey();
  if (!st.lastActiveDate) {
    st.lastActiveDate = today;
    st.streakDays = 1;
    return;
  }
  if (st.lastActiveDate === today) return;
  const prev = new Date(st.lastActiveDate + 'T00:00:00');
  const cur = new Date(today + 'T00:00:00');
  const diffDays = Math.round((cur - prev) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) {
    st.streakDays = (st.streakDays || 0) + 1;
  } else if (diffDays > 1) {
    st.streakDays = 1;
  }
  st.lastActiveDate = today;
}

export function saveState() {
  updateStreakInPlace(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist state:', err);
  }
  listeners.forEach(fn => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

export function getAllQuestions() {
  return [...QUESTIONS, ...(state.customQuestions || [])];
}

export function getAllFlashcards() {
  return [...FLASHCARDS, ...(state.customFlashcards || [])];
}

export function awardRpgReward({
  baseXp = 0,
  baseGold = 0,
  comboMultiplier = 1,
  applyPassives = true,
  consumeXp2x = false,
  floatLabel = '',
  sfx = '',
  silent = false
} = {}) {
  const rpg = ensureRpgState(state);
  const before = getLevelInfo(rpg.xp);

  let xpMult = comboMultiplier;
  if (applyPassives) {
    xpMult *= (1 + getSkillValue(rpg, 'xpSurge'));
  }
  let used2x = false;
  if (consumeXp2x && rpg.xp2xRemaining > 0 && baseXp > 0) {
    xpMult *= 2;
    rpg.xp2xRemaining -= 1;
    used2x = true;
  }

  let goldMult = 1;
  if (applyPassives) {
    goldMult *= (1 + getSkillValue(rpg, 'goldFortune'));
  }

  const xpGained = Math.round(baseXp * xpMult);
  const goldGained = Math.round(baseGold * goldMult);

  rpg.xp += xpGained;
  rpg.gold += goldGained;

  const after = getLevelInfo(rpg.xp);
  let leveledUp = false;
  let spGained = 0;
  let levelGoldBonus = 0;
  if (after.level > before.level) {
    leveledUp = true;
    spGained = after.level - before.level;
    levelGoldBonus = spGained * 50;
    rpg.skillPoints += spGained;
    rpg.gold += levelGoldBonus;
  }

  saveState();

  if (!silent) {
    if (leveledUp) {
      playSfx('levelup', rpg.sfxEnabled);
      showLevelUpModal(before.level, after.level, spGained, levelGoldBonus, after.rank);
    } else if (sfx) {
      playSfx(sfx, rpg.sfxEnabled, rpg.currentCombo);
    }
    if (xpGained > 0 || goldGained > 0) {
      const parts = [];
      if (xpGained > 0) parts.push(`+${xpGained} XP${used2x ? ' (x2!)' : ''}`);
      if (goldGained > 0) parts.push(`+${goldGained} 💰`);
      const text = floatLabel ? `${floatLabel} ${parts.join(' ')}` : parts.join(' • ');
      showXpFloat(text, leveledUp ? 'levelup' : used2x || comboMultiplier > 1 ? 'combo' : 'xp');
    }
  }

  return { xpGained, goldGained, leveledUp, oldLevel: before.level, newLevel: after.level, used2x };
}

export function recordQuestionAnswer(questionId, isCorrect, meta = {}) {
  const cur = state.questionStats[questionId] || {
    attempts: 0,
    correct: 0,
    wrongCount: 0,
    lastCorrect: false,
    srsLevel: 0,
    srsInterval: 0,
    nextReviewDate: getTodayKey()
  };
  cur.attempts += 1;
  if (isCorrect) {
    cur.correct += 1;
    const nextLv = Math.min(SRS_INTERVALS.length, (cur.srsLevel || 0) + 1);
    cur.srsLevel = nextLv;
    cur.srsInterval = SRS_INTERVALS[nextLv - 1];
    cur.nextReviewDate = addDaysToToday(cur.srsInterval);
  } else {
    cur.wrongCount = (cur.wrongCount || 0) + 1;
    cur.srsLevel = 0;
    cur.srsInterval = 1;
    cur.nextReviewDate = addDaysToToday(1);
  }
  cur.lastCorrect = isCorrect;
  cur.lastAnsweredAt = new Date().toISOString();
  state.questionStats[questionId] = cur;

  const rpg = ensureRpgState(state);
  if (meta.skipRpg) {
    saveState();
    return null;
  }

  if (isCorrect) {
    rpg.currentCombo = (rpg.currentCombo || 0) + 1;
    if (rpg.currentCombo > (rpg.bestCombo || 0)) rpg.bestCombo = rpg.currentCombo;
    rpg.dailyProgress.todayCorrect = (rpg.dailyProgress.todayCorrect || 0) + 1;
    if (rpg.currentCombo > (rpg.dailyProgress.todayBestCombo || 0)) {
      rpg.dailyProgress.todayBestCombo = rpg.currentCombo;
    }

    const comboSkillBonus = getSkillValue(rpg, 'comboMaster');
    let comboMult = 1;
    if (rpg.currentCombo >= 10) comboMult = 2.0 + comboSkillBonus;
    else if (rpg.currentCombo >= 5) comboMult = 1.5 + comboSkillBonus * 0.7;
    else if (rpg.currentCombo >= 3) comboMult = 1.25 + comboSkillBonus * 0.4;

    const baseXp = meta.difficulty === 'hard' ? 30 : meta.difficulty === 'easy' ? 16 : 20;
    const baseGold = meta.difficulty === 'hard' ? 15 : 10;
    const label = rpg.currentCombo >= 3 ? `🔥 ${rpg.currentCombo} COMBO!` : '';
    const sfx = rpg.currentCombo >= 3 ? 'combo' : 'correct';
    return awardRpgReward({
      baseXp,
      baseGold,
      comboMultiplier: comboMult,
      consumeXp2x: true,
      floatLabel: label,
      sfx,
      silent: !!meta.silent
    });
  } else {
    if (!meta.shielded) {
      rpg.currentCombo = 0;
    }
    return awardRpgReward({
      baseXp: 5,
      baseGold: 0,
      applyPassives: false,
      floatLabel: meta.shielded ? '🛡️ โล่กันคอมโบ!' : '',
      sfx: meta.shielded ? 'shield' : 'wrong',
      silent: !!meta.silent
    });
  }
}

export function getWrongQuestionIds() {
  const allIds = new Set(getAllQuestions().map(q => q.id));
  return Object.entries(state.questionStats)
    .filter(([id, stat]) => allIds.has(id) && stat.attempts > 0 && !stat.lastCorrect)
    .map(([id]) => id);
}

export function getDueSrsQuestionIds() {
  const today = getTodayKey();
  const allIds = new Set(getAllQuestions().map(q => q.id));
  return Object.entries(state.questionStats)
    .filter(([id, st]) => allIds.has(id) && st.attempts > 0 && (!st.lastCorrect || (st.nextReviewDate && st.nextReviewDate <= today)))
    .sort((a, b) => {
      const aWrong = a[1].lastCorrect ? 1 : 0;
      const bWrong = b[1].lastCorrect ? 1 : 0;
      if (aWrong !== bWrong) return aWrong - bWrong;
      return (a[1].srsLevel || 0) - (b[1].srsLevel || 0);
    })
    .map(([id]) => id);
}

export function getNemesisQuestionIds() {
  const allIds = new Set(getAllQuestions().map(q => q.id));
  return Object.entries(state.questionStats)
    .filter(([id, st]) => allIds.has(id) && ((st.wrongCount || 0) >= 2 || (!st.lastCorrect && (st.wrongCount || 0) >= 1 && st.attempts >= 2)))
    .sort((a, b) => (b[1].wrongCount || 0) - (a[1].wrongCount || 0))
    .map(([id]) => id);
}

export function getDueFlashcardIds() {
  const today = getTodayKey();
  const all = getAllFlashcards();
  const srs = state.flashcardSrs || {};
  return all.filter(c => {
    const status = state.flashcardStatus[c.id];
    if (!status) return false; // only started cards enter SRS due queue; new cards have their own filter
    const info = srs[c.id];
    if (!info || !info.nextReviewDate) return status !== 'mastered';
    return info.nextReviewDate <= today;
  }).map(c => c.id);
}

export function getWeakCitationsSummary(limit = 4) {
  const qMap = new Map(getAllQuestions().map(q => [q.id, q]));
  const byCite = {};
  Object.entries(state.questionStats || {}).forEach(([id, st]) => {
    const w = st?.wrongCount || 0;
    if (w <= 0) return;
    const q = qMap.get(id);
    if (!q || !q.citation) return;
    if (!byCite[q.citation]) byCite[q.citation] = { citation: q.citation, subjectId: q.subjectId, wrongs: 0 };
    byCite[q.citation].wrongs += w;
  });
  return Object.values(byCite).sort((a, b) => b.wrongs - a.wrongs).slice(0, limit);
}

export function toggleBookmark(questionId) {
  const idx = state.bookmarkedQuestions.indexOf(questionId);
  if (idx >= 0) {
    state.bookmarkedQuestions.splice(idx, 1);
  } else {
    state.bookmarkedQuestions.push(questionId);
  }
  saveState();
  return idx < 0;
}

export function saveQuestionNote(questionId, noteText) {
  const trimmed = (noteText || '').trim();
  if (!trimmed) {
    delete state.questionNotes[questionId];
  } else {
    state.questionNotes[questionId] = trimmed;
  }
  saveState();
}

export function addCustomQuestion(q) {
  const newQ = {
    ...q,
    id: 'q-custom-' + Date.now(),
    isCustom: true
  };
  state.customQuestions.unshift(newQ);
  saveState();
  return newQ;
}

export function deleteCustomQuestion(id) {
  state.customQuestions = state.customQuestions.filter(q => q.id !== id);
  state.bookmarkedQuestions = state.bookmarkedQuestions.filter(qid => qid !== id);
  delete state.questionStats[id];
  delete state.questionNotes[id];
  saveState();
}

export function setFlashcardStatus(cardId, status) {
  const prev = state.flashcardStatus[cardId];
  state.flashcardStatus[cardId] = status;
  if (!state.flashcardSrs) state.flashcardSrs = {};
  const prevSrs = state.flashcardSrs[cardId] || { level: 0, interval: 0 };
  if (status === 'new') {
    state.flashcardSrs[cardId] = { level: 0, interval: 0, nextReviewDate: getTodayKey() };
  } else if (status === 'learning') {
    state.flashcardSrs[cardId] = { level: 1, interval: 1, nextReviewDate: addDaysToToday(1) };
  } else if (status === 'mastered') {
    const nextLv = Math.min(SRS_INTERVALS.length, Math.max(2, (prevSrs.level || 1) + 1));
    const interval = SRS_INTERVALS[nextLv - 1];
    state.flashcardSrs[cardId] = { level: nextLv, interval, nextReviewDate: addDaysToToday(interval) };
  }
  const rpg = ensureRpgState(state);

  if (!rpg.dailyFlashcardIds || rpg.dailyFlashcardDate !== getTodayKey()) {
    rpg.dailyFlashcardDate = getTodayKey();
    rpg.dailyFlashcardIds = {};
  }
  if (!rpg.dailyFlashcardIds[cardId]) {
    rpg.dailyFlashcardIds[cardId] = true;
    rpg.dailyProgress.todayFlashcards = (rpg.dailyProgress.todayFlashcards || 0) + 1;
  }

  if (!rpg.rewardedFlashcards) rpg.rewardedFlashcards = {};
  if (status === 'mastered' && prev !== 'mastered' && !rpg.rewardedFlashcards[cardId]) {
    rpg.rewardedFlashcards[cardId] = true;
    awardRpgReward({ baseXp: 15, baseGold: 8, floatLabel: '🃏 จำแม่น!', sfx: 'correct' });
    return;
  }
  saveState();
}

export function addCustomFlashcard(card) {
  const newCard = {
    ...card,
    id: 'fc-custom-' + Date.now(),
    isCustom: true
  };
  state.customFlashcards.unshift(newCard);
  saveState();
  return newCard;
}

export function deleteCustomFlashcard(id) {
  state.customFlashcards = state.customFlashcards.filter(c => c.id !== id);
  delete state.flashcardStatus[id];
  saveState();
}

export function toggleSummaryRead(summaryId) {
  const rpg = ensureRpgState(state);
  if (state.readSummaries[summaryId]) {
    delete state.readSummaries[summaryId];
    saveState();
    return false;
  } else {
    state.readSummaries[summaryId] = true;
    if (!rpg.rewardedSummaries) rpg.rewardedSummaries = {};
    if (!rpg.rewardedSummaries[summaryId]) {
      rpg.rewardedSummaries[summaryId] = true;
      awardRpgReward({ baseXp: 120, baseGold: 60, floatLabel: '📖 อ่านสรุปจบ!', sfx: 'quest' });
      return true;
    }
    saveState();
    return true;
  }
}

export function savePersonalNote(note) {
  if (note.id) {
    const idx = state.personalNotes.findIndex(n => n.id === note.id);
    if (idx >= 0) {
      state.personalNotes[idx] = { ...note, updatedAt: new Date().toISOString() };
    }
  } else {
    state.personalNotes.unshift({
      ...note,
      id: 'note-' + Date.now(),
      updatedAt: new Date().toISOString()
    });
  }
  saveState();
}

export function deletePersonalNote(id) {
  state.personalNotes = state.personalNotes.filter(n => n.id !== id);
  saveState();
}

export function getPlanBlockDone(dayNumber, blockIdx) {
  const key = String(dayNumber);
  if (state.completedPlanDays?.[key]) return true;
  return !!(state.completedPlanBlocks?.[key]?.[blockIdx]);
}

export function completePlanBlock(dayNumber, blockIdx, logMins = 0) {
  const key = String(dayNumber);
  if (!state.completedPlanBlocks || typeof state.completedPlanBlocks !== 'object') {
    state.completedPlanBlocks = {};
  }
  if (!state.completedPlanBlocks[key] || typeof state.completedPlanBlocks[key] !== 'object') {
    state.completedPlanBlocks[key] = {};
  }
  const alreadyDone = !!state.completedPlanBlocks[key][blockIdx];
  state.completedPlanBlocks[key][blockIdx] = true;

  const dayObj = getPlanDay(dayNumber);
  const totalBlocks = dayObj?.blocks?.length || 0;
  let allDone = totalBlocks > 0;
  for (let i = 0; i < totalBlocks; i++) {
    if (!state.completedPlanBlocks[key][i]) {
      allDone = false;
      break;
    }
  }

  let dayJustCompleted = false;
  if (allDone && !state.completedPlanDays[key]) {
    state.completedPlanDays[key] = true;
    dayJustCompleted = true;
  }

  if (!alreadyDone && logMins > 0) {
    const today = getTodayKey();
    state.studyMinutesByDate[today] = (state.studyMinutesByDate[today] || 0) + logMins;
  }

  const rpg = ensureRpgState(state);
  if (dayJustCompleted) {
    if (!rpg.rewardedDays) rpg.rewardedDays = {};
    if (!rpg.rewardedDays[key]) {
      rpg.rewardedDays[key] = true;
      awardRpgReward({ baseXp: 90, baseGold: 45, floatLabel: `🏆 จบแผนวันที่ ${dayNumber} ครบ 3 ชม.!`, sfx: 'quest' });
      return { dayJustCompleted: true, allDone: true };
    }
  } else if (!alreadyDone) {
    awardRpgReward({ baseXp: 35, baseGold: 15, floatLabel: `✅ จบขั้นที่ ${blockIdx + 1}!`, sfx: 'correct' });
    return { dayJustCompleted: false, allDone };
  }

  saveState();
  return { dayJustCompleted, allDone };
}

export function togglePlanBlock(dayNumber, blockIdx) {
  const key = String(dayNumber);
  if (!state.completedPlanBlocks || typeof state.completedPlanBlocks !== 'object') {
    state.completedPlanBlocks = {};
  }
  if (!state.completedPlanBlocks[key] || typeof state.completedPlanBlocks[key] !== 'object') {
    state.completedPlanBlocks[key] = {};
  }
  if (state.completedPlanBlocks[key][blockIdx]) {
    delete state.completedPlanBlocks[key][blockIdx];
    if (state.completedPlanDays[key]) delete state.completedPlanDays[key];
    saveState();
    return false;
  }
  completePlanBlock(dayNumber, blockIdx, 0);
  return true;
}

export function togglePlanDay(dayNumber) {
  const key = String(dayNumber);
  const rpg = ensureRpgState(state);
  if (state.completedPlanDays[key]) {
    delete state.completedPlanDays[key];
    saveState();
  } else {
    state.completedPlanDays[key] = true;
    if (!rpg.rewardedDays) rpg.rewardedDays = {};
    if (!rpg.rewardedDays[key]) {
      rpg.rewardedDays[key] = true;
      awardRpgReward({ baseXp: 60, baseGold: 30, floatLabel: `📅 จบวันที่ ${dayNumber}!`, sfx: 'quest' });
      return;
    }
    saveState();
  }
}

export function addExamHistory(entry) {
  state.examHistory.unshift({
    ...entry,
    id: 'exam-' + Date.now(),
    date: new Date().toISOString()
  });
  if (state.examHistory.length > 30) {
    state.examHistory = state.examHistory.slice(0, 30);
  }
  const hit80 = (entry.percent || 0) >= 80;
  awardRpgReward({
    baseXp: hit80 ? 180 : 80,
    baseGold: hit80 ? 100 : 40,
    floatLabel: hit80 ? '🏆 โบนัส 80%+!' : '📝 จบสนามสอบ!',
    sfx: hit80 ? 'quest' : 'correct'
  });
}

export function logStudyMinutes(minutes) {
  const key = getTodayKey();
  state.studyMinutesByDate[key] = (state.studyMinutesByDate[key] || 0) + minutes;
  const xp = Math.min(120, Math.max(10, Math.round(minutes * 2)));
  awardRpgReward({
    baseXp: xp,
    baseGold: Math.round(xp / 2),
    floatLabel: `🍅 โฟกัส ${minutes} นาที!`,
    sfx: 'quest'
  });
}

export function setTheme(theme) {
  state.theme = theme;
  saveState();
}

export function setFontSize(size) {
  state.fontSize = ['sm', 'md', 'lg'].includes(size) ? size : 'md';
  saveState();
}

export function markDailyCompleted() {
  if (!state.dailyCompletedDates) state.dailyCompletedDates = {};
  state.dailyCompletedDates[getTodayKey()] = true;
  const rpg = ensureRpgState(state);
  rpg.dailyProgress.todayDailyDone = 1;
  saveState();
}

export function isDailyCompletedToday() {
  return !!(state.dailyCompletedDates && state.dailyCompletedDates[getTodayKey()]);
}

export function buildProportionalExamQuestions(totalCount = 50) {
  const all = getAllQuestions();
  const part1Ids = new Set(SUBJECTS.filter(s => s.partId === 'part1').map(s => s.id));
  const part1Pool = all.filter(q => part1Ids.has(q.subjectId));
  const part2Pool = all.filter(q => !part1Ids.has(q.subjectId));

  const shuffle = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const wantPart1 = Math.min(Math.round(totalCount * 0.4), part1Pool.length);
  const wantPart2 = Math.min(totalCount - wantPart1, part2Pool.length);
  return shuffle([...shuffle(part1Pool).slice(0, wantPart1), ...shuffle(part2Pool).slice(0, wantPart2)]);
}

// Curated 3 non-overlapping 100-question Official Dress-Rehearsal Mock Sets (Set A / B / C = 300 distinct Qs!)
export function buildCuratedMockSet(setLetter = 'A') {
  const idxMap = { A: 0, B: 1, C: 2 };
  const slot = idxMap[setLetter] ?? 0;
  const all = getAllQuestions();
  const part1Ids = new Set(SUBJECTS.filter(s => s.partId === 'part1').map(s => s.id));
  const p1 = all.filter(q => part1Ids.has(q.subjectId));
  const p2 = all.filter(q => !part1Ids.has(q.subjectId));

  // Interleaved deterministic slicing so every set gets balanced mix across all subjects & difficulty levels!
  const pick1 = p1.filter((_, i) => i % 3 === slot).slice(0, 40);
  const pick2 = p2.filter((_, i) => i % 3 === slot).slice(0, 60);
  return [...pick1, ...pick2];
}

export function buildDailyDrillQuestions(count = 10) {
  const all = getAllQuestions();
  const wrongIds = new Set(getWrongQuestionIds());
  const shuffle = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const wrongPool = shuffle(all.filter(q => wrongIds.has(q.id)));
  const unseenHard = shuffle(all.filter(q => !wrongIds.has(q.id) && !state.questionStats[q.id] && q.difficulty === 'hard'));
  const unseenOther = shuffle(all.filter(q => !wrongIds.has(q.id) && !state.questionStats[q.id] && q.difficulty !== 'hard'));
  const rest = shuffle(all.filter(q => !wrongIds.has(q.id) && state.questionStats[q.id]));

  const picked = [];
  const addFrom = (arr, limit) => {
    for (const q of arr) {
      if (picked.length >= count || picked.length >= limit) break;
      if (!picked.some(x => x.id === q.id)) picked.push(q);
    }
  };
  addFrom(wrongPool, 4);
  addFrom(unseenHard, 7);
  addFrom(unseenOther, count);
  addFrom(rest, count);
  return shuffle(picked);
}

export function updateSettings({ examDate, dailyGoalMinutes }) {
  if (examDate !== undefined) state.examDate = examDate;
  if (dailyGoalMinutes !== undefined) state.dailyGoalMinutes = Math.max(15, Number(dailyGoalMinutes) || 60);
  saveState();
}

export function exportStateJson() {
  return JSON.stringify(state, null, 2);
}

export function importStateJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('รูปแบบไฟล์สำรองข้อมูลไม่ถูกต้อง');
  }
  state = { ...createInitialState(), ...parsed };
  hydrateSrsInPlace(state);
  ensureRpgState(state);
  saveState();
}

export function resetAllProgress() {
  const keepTheme = state.theme;
  state = createInitialState();
  state.theme = keepTheme;
  ensureRpgState(state);
  saveState();
}

// ==================== RPG QUESTS, SKILLS, BOSSES & SHOP ACTIONS ====================
export function getRpgOverview() {
  const rpg = ensureRpgState(state);
  const stats = computeAnalytics();
  const levelInfo = getLevelInfo(rpg.xp);
  const quests = computeQuestsStatus(state, stats);
  const bossesDefeatedCount = Object.keys(rpg.bossesDefeated || {}).length;
  return { rpg, levelInfo, quests, bossesDefeatedCount, stats };
}

export function claimDailyQuest(questId) {
  const { rpg, quests } = getRpgOverview();
  const q = quests.daily.find(x => x.id === questId);
  if (!q || !q.claimable) return null;
  rpg.dailyClaimed[questId] = true;
  return awardRpgReward({
    baseXp: q.rewardXp,
    baseGold: q.rewardGold,
    applyPassives: false,
    floatLabel: '🎁 เควสรายวันสำเร็จ!',
    sfx: 'quest'
  });
}

export function claimMainQuest(subjectId) {
  const { rpg, quests } = getRpgOverview();
  const q = quests.main.find(x => x.id === subjectId);
  if (!q || !q.claimable) return null;
  rpg.mainClaimed[subjectId] = true;
  return awardRpgReward({
    baseXp: q.rewardXp,
    baseGold: q.rewardGold,
    applyPassives: false,
    floatLabel: `🏅 ผ่าน${q.title.split(':')[0]}!`,
    sfx: 'quest'
  });
}

export function claimAchievement(achId) {
  const { rpg, quests } = getRpgOverview();
  const a = quests.achievements.find(x => x.id === achId);
  if (!a || !a.claimable) return null;
  rpg.achievementsClaimed[achId] = true;
  return awardRpgReward({
    baseXp: a.rewardXp,
    baseGold: a.rewardGold,
    applyPassives: false,
    floatLabel: `🏆 เหรียญตรา ${a.title}!`,
    sfx: 'quest'
  });
}

export function upgradeRpgSkill(skillId) {
  const rpg = ensureRpgState(state);
  const def = RPG_SKILLS.find(s => s.id === skillId);
  if (!def) return { ok: false, reason: 'ไม่พบสกิล' };
  const curLv = rpg.skills[skillId] || 0;
  if (curLv >= def.maxLevel) return { ok: false, reason: 'สกิลถึงเลเวลสูงสุดแล้ว' };
  if ((rpg.skillPoints || 0) < 1) return { ok: false, reason: 'แต้มสกิล (SP) ไม่พอ — เก็บเลเวลเพิ่มเพื่อรับ SP!' };
  rpg.skillPoints -= 1;
  rpg.skills[skillId] = curLv + 1;
  saveState();
  playSfx('skill', rpg.sfxEnabled);
  showXpFloat(`⚡ อัปเกรด ${def.name} Lv.${curLv + 1}!`, 'combo');
  return { ok: true, newLevel: curLv + 1, skill: def };
}

export function buyRpgShopItem(itemId) {
  const rpg = ensureRpgState(state);
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return { ok: false, reason: 'ไม่พบไอเท็ม' };
  if (item.kind === 'cosmetic' && rpg.ownedCosmetics.includes(itemId)) {
    return { ok: false, reason: 'คุณมีฉายานี้อยู่แล้ว' };
  }
  if ((rpg.gold || 0) < item.price) {
    return { ok: false, reason: `เหรียญไม่พอ (ต้องการ ${item.price} 💰)` };
  }
  rpg.gold -= item.price;
  if (item.kind === 'cosmetic') {
    rpg.ownedCosmetics.push(itemId);
    rpg.equippedTitle = item.badgeText;
  } else {
    rpg.inventory[itemId] = (rpg.inventory[itemId] || 0) + 1;
  }
  saveState();
  playSfx('quest', rpg.sfxEnabled);
  showXpFloat(`🎒 ซื้อ ${item.name} สำเร็จ!`, 'combo');
  return { ok: true, item };
}

export function equipRpgCosmetic(itemId) {
  const rpg = ensureRpgState(state);
  if (!itemId) {
    rpg.equippedTitle = '';
    saveState();
    return true;
  }
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item || !rpg.ownedCosmetics.includes(itemId)) return false;
  rpg.equippedTitle = rpg.equippedTitle === item.badgeText ? '' : item.badgeText;
  saveState();
  return true;
}

export function useRpgInventoryItem(itemId) {
  const rpg = ensureRpgState(state);
  if ((rpg.inventory[itemId] || 0) <= 0) return false;
  rpg.inventory[itemId] -= 1;
  if (itemId === 'item-xp2x') {
    rpg.xp2xRemaining = (rpg.xp2xRemaining || 0) + 10;
    playSfx('skill', rpg.sfxEnabled);
    showXpFloat('⚡ เปิดใช้งาน XP x2 (10 ข้อถัดไป)!', 'combo');
  } else {
    playSfx('skill', rpg.sfxEnabled);
  }
  saveState();
  return true;
}

export function recordBossVictory(bossId, remainingHp) {
  const rpg = ensureRpgState(state);
  const boss = RPG_BOSSES.find(b => b.id === bossId);
  if (!boss) return null;
  const prev = rpg.bossesDefeated[bossId];
  const isFirstClear = !prev;
  rpg.bossesDefeated[bossId] = {
    count: (prev?.count || 0) + 1,
    bestHp: Math.max(prev?.bestHp || 0, remainingHp),
    defeatedAt: new Date().toISOString()
  };
  return awardRpgReward({
    baseXp: isFirstClear ? boss.rewardXp : Math.round(boss.rewardXp * 0.45),
    baseGold: isFirstClear ? boss.rewardGold : Math.round(boss.rewardGold * 0.45),
    floatLabel: isFirstClear ? `👑 ปราบ ${boss.name} สำเร็จ!` : `⚔️ ปราบบอสซ้ำสำเร็จ!`,
    sfx: 'bossVictory'
  });
}

export function toggleRpgSfx() {
  const rpg = ensureRpgState(state);
  rpg.sfxEnabled = !rpg.sfxEnabled;
  saveState();
  if (rpg.sfxEnabled) playSfx('correct', true, 1);
  return rpg.sfxEnabled;
}

export function recordMiniGameScore(gameKey, score, correctCount, bestComboInRun = 0) {
  const rpg = ensureRpgState(state);
  if (gameKey === 'blitz') {
    rpg.bestBlitzScore = Math.max(rpg.bestBlitzScore || 0, score);
    rpg.blitzPlays = (rpg.blitzPlays || 0) + 1;
  } else if (gameKey === 'sniper') {
    rpg.bestSniperScore = Math.max(rpg.bestSniperScore || 0, score);
    rpg.sniperPlays = (rpg.sniperPlays || 0) + 1;
  }
  if (correctCount > 0) {
    rpg.dailyProgress.todayCorrect = (rpg.dailyProgress.todayCorrect || 0) + correctCount;
  }
  if (bestComboInRun > (rpg.bestCombo || 0)) rpg.bestCombo = bestComboInRun;
  if (bestComboInRun > (rpg.dailyProgress.todayBestCombo || 0)) {
    rpg.dailyProgress.todayBestCombo = bestComboInRun;
  }
  const baseXp = Math.min(220, correctCount * 12 + (score >= 100 ? 40 : 0));
  const baseGold = Math.min(130, correctCount * 7 + (score >= 100 ? 25 : 0));
  return awardRpgReward({
    baseXp,
    baseGold,
    floatLabel: gameKey === 'blitz' ? `⚡ จบ Speed Blitz (${score} แต้ม)!` : `🎯 จบสไนเปอร์ตัวเลข (${score} แต้ม)!`,
    sfx: score >= 80 ? 'quest' : 'correct'
  });
}

export function computeAnalytics() {
  const allQuestions = getAllQuestions();
  const allFlashcards = getAllFlashcards();
  const totalPlanDays = STUDY_PLAN_PHASES.reduce((acc, p) => acc + p.days.length, 0);

  let answeredUnique = 0;
  let currentlyCorrect = 0;
  let totalAttempts = 0;
  let totalCorrectAttempts = 0;

  const subjectMetrics = SUBJECTS.map(sub => {
    const qs = allQuestions.filter(q => q.subjectId === sub.id);
    let subAnswered = 0;
    let subCorrect = 0;
    qs.forEach(q => {
      const st = state.questionStats[q.id];
      if (st && st.attempts > 0) {
        subAnswered += 1;
        if (st.lastCorrect) subCorrect += 1;
      }
    });
    const accuracy = subAnswered > 0 ? Math.round((subCorrect / subAnswered) * 100) : 0;
    const coverage = qs.length > 0 ? Math.round((subAnswered / qs.length) * 100) : 0;
    return {
      ...sub,
      totalQuestions: qs.length,
      answered: subAnswered,
      correct: subCorrect,
      accuracy,
      coverage
    };
  });

  allQuestions.forEach(q => {
    const st = state.questionStats[q.id];
    if (st && st.attempts > 0) {
      answeredUnique += 1;
      totalAttempts += st.attempts;
      totalCorrectAttempts += st.correct;
      if (st.lastCorrect) currentlyCorrect += 1;
    }
  });

  const masteredFlashcards = allFlashcards.filter(c => state.flashcardStatus[c.id] === 'mastered').length;
  const readSummariesCount = SUMMARIES.filter(s => state.readSummaries[s.id]).length;
  const completedDaysCount = Object.keys(state.completedPlanDays).length;

  const qMasteryRatio = allQuestions.length ? currentlyCorrect / allQuestions.length : 0;
  const fcMasteryRatio = allFlashcards.length ? masteredFlashcards / allFlashcards.length : 0;
  const sumReadRatio = SUMMARIES.length ? readSummariesCount / SUMMARIES.length : 0;
  const planRatio = totalPlanDays ? completedDaysCount / totalPlanDays : 0;

  const readinessPercent = Math.round(
    (qMasteryRatio * 0.5 + fcMasteryRatio * 0.25 + sumReadRatio * 0.15 + planRatio * 0.1) * 100
  );

  const accuracyPercent = totalAttempts > 0 ? Math.round((totalCorrectAttempts / totalAttempts) * 100) : 0;
  const todayMinutes = state.studyMinutesByDate[getTodayKey()] || 0;
  const totalStudyMinutes = Object.values(state.studyMinutesByDate).reduce((a, b) => a + b, 0);

  return {
    totalQuestions: allQuestions.length,
    answeredUnique,
    currentlyCorrect,
    wrongCount: getWrongQuestionIds().length,
    accuracyPercent,
    totalFlashcards: allFlashcards.length,
    masteredFlashcards,
    totalSummaries: SUMMARIES.length,
    readSummariesCount,
    totalPlanDays,
    completedDaysCount,
    readinessPercent,
    todayMinutes,
    totalStudyMinutes,
    subjectMetrics
  };
}
