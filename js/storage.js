import { QUESTIONS } from '../data/questions.js';
import { FLASHCARDS } from '../data/flashcards.js';
import { SUMMARIES } from '../data/summaries.js';
import { SUBJECTS } from '../data/syllabus.js';
import { STUDY_PLAN_PHASES } from '../data/studyPlan.js';
import { getTodayKey } from './utils.js';

const STORAGE_KEY = 'coj_case_officer_prep_v1';

function defaultExamDate() {
  return '2027-01-16';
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
    // [{ id, date, mode, subjectId, total, correct, percent, durationSec }]
    examHistory: [],
    // dateKey -> minutes
    studyMinutesByDate: {}
  };
}

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const merged = { ...createInitialState(), ...parsed };
    updateStreakInPlace(merged);
    return merged;
  } catch {
    return createInitialState();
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

export function recordQuestionAnswer(questionId, isCorrect) {
  const cur = state.questionStats[questionId] || { attempts: 0, correct: 0, lastCorrect: false };
  cur.attempts += 1;
  if (isCorrect) cur.correct += 1;
  cur.lastCorrect = isCorrect;
  cur.lastAnsweredAt = new Date().toISOString();
  state.questionStats[questionId] = cur;
  saveState();
}

export function getWrongQuestionIds() {
  const allIds = new Set(getAllQuestions().map(q => q.id));
  return Object.entries(state.questionStats)
    .filter(([id, stat]) => allIds.has(id) && stat.attempts > 0 && !stat.lastCorrect)
    .map(([id]) => id);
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
  state.flashcardStatus[cardId] = status;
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
  if (state.readSummaries[summaryId]) {
    delete state.readSummaries[summaryId];
  } else {
    state.readSummaries[summaryId] = true;
  }
  saveState();
  return !!state.readSummaries[summaryId];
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

export function togglePlanDay(dayNumber) {
  const key = String(dayNumber);
  if (state.completedPlanDays[key]) {
    delete state.completedPlanDays[key];
  } else {
    state.completedPlanDays[key] = true;
  }
  saveState();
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
  saveState();
}

export function logStudyMinutes(minutes) {
  const key = getTodayKey();
  state.studyMinutesByDate[key] = (state.studyMinutesByDate[key] || 0) + minutes;
  saveState();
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
  saveState();
}

export function resetAllProgress() {
  const keepTheme = state.theme;
  state = createInitialState();
  state.theme = keepTheme;
  saveState();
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
