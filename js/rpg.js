import {
  RPG_RANKS,
  RPG_SKILLS,
  RPG_BOSSES,
  DAILY_QUEST_DEFS,
  ACHIEVEMENT_DEFS,
  SHOP_ITEMS
} from '../data/rpgData.js';
import { SUBJECTS } from '../data/syllabus.js';
import { SUMMARIES } from '../data/summaries.js';
import { getTodayKey, escapeHtml } from './utils.js';

// ==================== WEB AUDIO SYNTH SFX (ZERO EXTERNAL ASSETS) ====================
let audioCtx = null;

function getAudioCtx() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

export function playSfx(type, sfxEnabled = true, combo = 1) {
  if (!sfxEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (freq, start, dur, wave = 'sine', vol = 0.08) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    } catch {}
  };

  if (type === 'correct') {
    const pitchBoost = Math.min(combo, 10) * 28;
    tone(523.25 + pitchBoost, 0, 0.11, 'triangle', 0.09);
    tone(659.25 + pitchBoost, 0.08, 0.16, 'triangle', 0.09);
  } else if (type === 'combo') {
    tone(587.33, 0, 0.09, 'triangle', 0.09);
    tone(783.99, 0.07, 0.09, 'triangle', 0.09);
    tone(1046.5, 0.14, 0.2, 'triangle', 0.1);
  } else if (type === 'wrong') {
    tone(220, 0, 0.16, 'sawtooth', 0.05);
    tone(174.6, 0.12, 0.2, 'sawtooth', 0.05);
  } else if (type === 'shield') {
    tone(440, 0, 0.1, 'sine', 0.09);
    tone(660, 0.08, 0.18, 'sine', 0.09);
  } else if (type === 'skill') {
    tone(493.88, 0, 0.08, 'sine', 0.08);
    tone(739.99, 0.07, 0.14, 'sine', 0.08);
  } else if (type === 'quest') {
    tone(523.25, 0, 0.1, 'triangle', 0.09);
    tone(659.25, 0.09, 0.1, 'triangle', 0.09);
    tone(783.99, 0.18, 0.22, 'triangle', 0.1);
  } else if (type === 'levelup' || type === 'bossVictory') {
    tone(523.25, 0, 0.11, 'triangle', 0.1);
    tone(659.25, 0.1, 0.11, 'triangle', 0.1);
    tone(783.99, 0.2, 0.11, 'triangle', 0.1);
    tone(1046.5, 0.3, 0.36, 'triangle', 0.12);
  }
}

// ==================== LEVEL & XP CURVE ====================
export function xpNeededForLevel(level) {
  return 120 + (Math.max(1, level) - 1) * 45;
}

export function getLevelInfo(totalXp) {
  let xp = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  while (xp >= xpNeededForLevel(level) && level < 99) {
    xp -= xpNeededForLevel(level);
    level += 1;
  }
  const need = xpNeededForLevel(level);
  const percent = Math.min(100, Math.round((xp / need) * 100));
  let rank = RPG_RANKS[0];
  for (const r of RPG_RANKS) {
    if (level >= r.minLevel) rank = r;
  }
  return { level, currentXp: xp, nextLevelXp: need, percent, totalXp: Math.floor(totalXp || 0), rank };
}

export function createInitialRpgState() {
  return {
    initialized: false,
    xp: 0,
    gold: 80,
    skillPoints: 1, // Starter 1 SP so players can unlock their first skill immediately!
    skills: {
      fiftyFifty: 0,
      lawVision: 0,
      comboShield: 0,
      xpSurge: 0,
      comboMaster: 0,
      goldFortune: 0
    },
    currentCombo: 0,
    bestCombo: 0,
    xp2xRemaining: 0,
    sfxEnabled: true,
    dailyDate: getTodayKey(),
    dailyProgress: {
      todayCorrect: 0,
      todayFlashcards: 0,
      todayBestCombo: 0,
      todayDailyDone: 0
    },
    dailyClaimed: {}, // questId -> true
    mainClaimed: {}, // subjectId -> true
    achievementsClaimed: {}, // achId -> true
    bossesDefeated: {}, // bossId -> { count, bestHp, defeatedAt }
    inventory: {
      'item-potion': 1, // Free starter potion!
      'item-5050': 1,   // Free starter emergency 50/50!
      'item-xp2x': 0
    },
    ownedCosmetics: [],
    equippedTitle: ''
  };
}

export function ensureRpgState(appState) {
  if (!appState.rpg || typeof appState.rpg !== 'object') {
    appState.rpg = createInitialRpgState();
  } else {
    const def = createInitialRpgState();
    appState.rpg = {
      ...def,
      ...appState.rpg,
      skills: { ...def.skills, ...(appState.rpg.skills || {}) },
      dailyProgress: { ...def.dailyProgress, ...(appState.rpg.dailyProgress || {}) },
      inventory: { ...def.inventory, ...(appState.rpg.inventory || {}) }
    };
  }

  // Retroactive XP & Gold credit for existing user progress (runs once!)
  if (!appState.rpg.initialized) {
    let retroXp = 0;
    let retroGold = 0;

    const qStats = Object.values(appState.questionStats || {});
    qStats.forEach(st => {
      if (st && st.attempts > 0) {
        retroXp += (st.correct || 0) * 20 + Math.max(0, (st.attempts || 0) - (st.correct || 0)) * 5;
        retroGold += (st.correct || 0) * 10;
      }
    });
    const readCount = Object.keys(appState.readSummaries || {}).length;
    retroXp += readCount * 120;
    retroGold += readCount * 60;

    const masteredFc = Object.values(appState.flashcardStatus || {}).filter(v => v === 'mastered').length;
    retroXp += masteredFc * 15;
    retroGold += masteredFc * 8;

    const doneDays = Object.keys(appState.completedPlanDays || {}).length;
    retroXp += doneDays * 60;
    retroGold += doneDays * 30;

    const exams = appState.examHistory || [];
    exams.forEach(e => {
      retroXp += 80 + (e.percent >= 80 ? 100 : 0);
      retroGold += 40 + (e.percent >= 80 ? 60 : 0);
    });

    if (retroXp > 0) {
      appState.rpg.xp += retroXp;
      appState.rpg.gold += retroGold;
      const info = getLevelInfo(appState.rpg.xp);
      // Starter 1 SP + 1 SP per level gained
      appState.rpg.skillPoints = Math.max(appState.rpg.skillPoints, info.level);
    }
    appState.rpg.initialized = true;
  }

  // Daily quest auto-reset on new calendar day
  const today = getTodayKey();
  if (appState.rpg.dailyDate !== today) {
    appState.rpg.dailyDate = today;
    appState.rpg.dailyProgress = {
      todayCorrect: 0,
      todayFlashcards: 0,
      todayBestCombo: 0,
      todayDailyDone: 0
    };
    appState.rpg.dailyClaimed = {};
  }

  return appState.rpg;
}

export function getSkillValue(rpg, skillId) {
  const lv = (rpg?.skills && rpg.skills[skillId]) || 0;
  const def = RPG_SKILLS.find(s => s.id === skillId);
  if (!def) return 0;
  if (def.chargesByLevel) return def.chargesByLevel[lv] || 0;
  if (def.bonusByLevel) return def.bonusByLevel[lv] || 0;
  return lv;
}

export function computeQuestsStatus(appState, stats) {
  const rpg = ensureRpgState(appState);

  const daily = DAILY_QUEST_DEFS.map(q => {
    const raw = rpg.dailyProgress[q.metric] || 0;
    const cur = Math.min(q.target, raw);
    const done = cur >= q.target;
    const claimed = !!rpg.dailyClaimed[q.id];
    return { ...q, cur, done, claimed, claimable: done && !claimed };
  });

  const main = SUBJECTS.map((sub, idx) => {
    const metric = stats.subjectMetrics.find(m => m.id === sub.id) || { answered: 0, correct: 0, accuracy: 0, totalQuestions: 50 };
    const sum = SUMMARIES.find(s => s.subjectId === sub.id);
    const summaryRead = !!(sum && appState.readSummaries[sum.id]);
    const targetCorrect = 20;
    const done = summaryRead && (metric.correct >= targetCorrect || (metric.answered >= 15 && metric.accuracy >= 80));
    const claimed = !!rpg.mainClaimed[sub.id];
    return {
      id: sub.id,
      chapter: idx + 1,
      icon: sub.icon,
      color: sub.color,
      title: `บทที่ ${idx + 1}: พิชิต ${sub.shortName}`,
      desc: `อ่านสรุปวิชานี้จบ + ตอบถูกอย่างน้อย ${targetCorrect} ข้อ (หรือทำ ≥ 15 ข้อ แม่นยำ ≥ 80%)`,
      summaryRead,
      correct: metric.correct,
      targetCorrect,
      accuracy: metric.accuracy,
      answered: metric.answered,
      rewardXp: 250,
      rewardGold: 150,
      done,
      claimed,
      claimable: done && !claimed
    };
  });

  const ctx = { state: appState, stats, rpg };
  const achievements = ACHIEVEMENT_DEFS.map(a => {
    const { cur, target } = a.check(ctx);
    const done = cur >= target;
    const claimed = !!rpg.achievementsClaimed[a.id];
    return { ...a, cur, target, done, claimed, claimable: done && !claimed };
  });

  const claimableCount =
    daily.filter(x => x.claimable).length +
    main.filter(x => x.claimable).length +
    achievements.filter(x => x.claimable).length;

  return { daily, main, achievements, claimableCount };
}

// ==================== VISUAL FEEDBACK: FLOATING XP & LEVEL-UP MODAL ====================
export function showXpFloat(text, variant = 'xp') {
  if (typeof document === 'undefined') return;
  let host = document.getElementById('rpg-float-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'rpg-float-host';
    host.className = 'rpg-float-host';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `rpg-float-pill ${variant}`;
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, 1750);
}

export function showLevelUpModal(oldLevel, newLevel, spGained, goldBonus, rank) {
  if (typeof document === 'undefined') return;
  document.getElementById('rpg-levelup-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'rpg-levelup-overlay';
  overlay.className = 'rpg-levelup-overlay';
  overlay.innerHTML = `
    <div class="rpg-levelup-card">
      <div class="rpg-levelup-burst">✨🎉⚖️🎉✨</div>
      <div class="rpg-levelup-tag">LEVEL UP!</div>
      <div class="rpg-levelup-num">Lv.${oldLevel} → Lv.${newLevel}</div>
      <div class="rpg-levelup-rank">${rank.icon} ${escapeHtml(rank.title)}</div>
      <div class="rpg-levelup-rewards">
        <span class="badge badge-gold">⚡ +${spGained} แต้มสกิล (SP)</span>
        <span class="badge badge-success">💰 +${goldBonus} เหรียญตราชั่ง</span>
      </div>
      <p style="font-size:0.9rem; opacity:0.88; margin:10px 0 18px;">
        ยอดเยี่ยมมาก! คุณสามารถนำแต้มสกิลไปอัปเกรดสกิลช่วยทำข้อสอบในหน้า <strong>🎮 เกม RPG & เควส</strong> ได้เลย
      </p>
      <button class="btn btn-gold btn-lg" id="rpg-levelup-close" style="width:100%;">ลุยต่อเลย! 🔥</button>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('#rpg-levelup-close')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
}

export function getBossesList() {
  return RPG_BOSSES;
}

export function getSkillsList() {
  return RPG_SKILLS;
}

export function getShopList() {
  return SHOP_ITEMS;
}
