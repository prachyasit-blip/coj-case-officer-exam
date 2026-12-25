import {
  getState,
  subscribe,
  setTheme,
  setFontSize,
  computeAnalytics,
  getRpgOverview,
  completePlanBlock
} from './storage.js';
import { getPlanDay } from '../data/studyPlan.js';
import { escapeHtml, formatSeconds, formatThaiDate, closeModal, stopSpeech, showToast } from './utils.js';
import { renderDashboard } from './views/dashboard.js';
import { renderRpg, stopRpgTimers } from './views/rpg.js';
import { renderExam, stopExamTimer } from './views/exam.js';
import { renderQBank } from './views/qbank.js';
import { renderNotes } from './views/notes.js';
import { renderFlashcards, detachFlashcardKeys } from './views/flashcards.js';
import { renderPodcasts } from './views/podcasts.js';
import { renderFinalPrep, stopFinalPrepTimers } from './views/finalPrep.js';
import { renderPlanner } from './views/planner.js';
import { renderSettings } from './views/settings.js';

const ROUTES = {
  dashboard: {
    title: 'แดชบอร์ดภาพรวม',
    subtitle: 'เจ้าพนักงานคดีปฏิบัติการ สำนักงานศาลยุติธรรม (ภาค ข. 200 คะแนน)',
    render: renderDashboard
  },
  rpg: {
    title: '⚖️ ศึกพิชิตบัลลังก์เจ้าพนักงานคดี RPG',
    subtitle: 'เก็บเลเวล ปลดล็อกสายสกิล เคลียร์เควส ปราบบอสทั้ง 8 วิชา และช้อปไอเท็มตราชั่ง',
    render: renderRpg
  },
  exam: {
    title: 'สนามสอบจำลอง & ฝึกทำข้อสอบ',
    subtitle: 'จำลองสอบจับเวลาจริง ฝึกทำแยกรายวิชา และเก็บตกข้อที่เคยตอบผิด',
    render: renderExam
  },
  qbank: {
    title: 'คลังข้อสอบเก่า & ข้อสอบส่วนตัว',
    subtitle: 'ค้นหาตามมาตรา กรองข้อบุ๊กมาร์ก และเพิ่มคลังข้อสอบของคุณเอง',
    render: renderQBank
  },
  notes: {
    title: 'สรุปเนื้อหา ตัวบท & สมุดโน้ต',
    subtitle: 'สรุปกฎหมาย 8 วิชา (ครบ 4 ขา: ป.พ.พ./ป.อ./ป.วิ.พ./ป.วิ.อ.) ตารางเปรียบเทียบ และตัวเลขสำคัญ',
    render: renderNotes
  },
  flashcards: {
    title: 'Flashcards ระบบทบทวนความจำ',
    subtitle: 'พลิกการ์ดทบทวนมาตราสำคัญและข้อยกเว้นกฎหมายได้ทุกวัน',
    render: renderFlashcards
  },
  podcasts: {
    title: 'พอดแคสต์เสียงสรุป (ออกกำลังกาย / ขับรถ)',
    subtitle: 'เสียงคู่ผู้หญิง-ผู้ชายแบบถาม-ตอบ Active Recall 6 พาร์ทเต็ม (ครบ 4 ขา + กฎหมายเสริม) ฟังตอนล็อกจอ & โหลด MP3 ได้',
    render: renderPodcasts
  },
  finalprep: {
    title: '🏆 โค้งสุดท้าย 15 นาที • 25 คู่แฝด & ติวสัมภาษณ์ ภาค ค.',
    subtitle: 'อาวุธลับรุ่นแชมป์: ชีทอัดหน้าห้องสอบ 1 หน้าจบ, แยก 25 คู่แฝดกฎหมาย และจำลองสัมภาษณ์ ภาค ค. 100 คะแนน',
    render: renderFinalPrep
  },
  planner: {
    title: 'ไกด์ไลน์ 3 ชม./วัน • ตารางโค้งสุดท้าย 15 วัน & Pomodoro',
    subtitle: 'สูตรทองวันละ 3 ชม. (60-60-60) ตารางเร่งด่วน 25 ธ.ค. 69 – 8 ม.ค. 70 (พร้อมซ้อม Set A/B/C ทันสอบจริง 9 ม.ค. 70)',
    render: renderPlanner
  },
  settings: {
    title: 'ตั้งค่า & สำรองข้อมูล',
    subtitle: 'กำหนดวันสอบ เป้าหมายรายวัน และ Export/Import ข้อมูลความคืบหน้า',
    render: renderSettings
  }
};

let currentRoute = 'dashboard';

// Guided 3-Hour Autopilot Session
let guidedSession = null; // { dayNum, blockIdx, startedAt }
let guidedTimerInterval = null;
const guidedBarEl = document.getElementById('guided-autopilot-bar');

function stopGuidedTimer() {
  if (guidedTimerInterval) {
    clearInterval(guidedTimerInterval);
    guidedTimerInterval = null;
  }
}

export function stopGuidedSession() {
  stopGuidedTimer();
  guidedSession = null;
  if (guidedBarEl) {
    guidedBarEl.hidden = true;
    guidedBarEl.innerHTML = '';
  }
}

function renderGuidedBar() {
  if (!guidedBarEl) return;
  if (!guidedSession) {
    guidedBarEl.hidden = true;
    return;
  }
  const day = getPlanDay(guidedSession.dayNum);
  const block = day?.blocks?.[guidedSession.blockIdx];
  if (!day || !block) {
    stopGuidedSession();
    return;
  }
  const totalSteps = day.blocks.length;
  const stepNum = guidedSession.blockIdx + 1;
  const isLast = stepNum >= totalSteps;
  const nextBlock = !isLast ? day.blocks[guidedSession.blockIdx + 1] : null;
  const elapsedSec = Math.max(0, Math.floor((Date.now() - guidedSession.startedAt) / 1000));

  guidedBarEl.hidden = false;
  guidedBarEl.innerHTML = `
    <div class="guided-bar-inner">
      <div class="guided-bar-info">
        <div class="row-wrap" style="gap:6px; align-items:center;">
          <span class="guided-bar-pill">🎯 โหมดนำทาง 3 ชม./วัน</span>
          <strong style="font-size:0.9rem;">วันที่ ${day.day}/15 • ขั้นที่ ${stepNum}/${totalSteps} (${escapeHtml(block.slot)})</strong>
          <span class="guided-bar-timer" id="guided-bar-timer">⏱️ ${formatSeconds(elapsedSec)}</span>
        </div>
        <div class="guided-bar-desc">${block.icon} ${escapeHtml(block.btnLabel || block.text)}</div>
      </div>
      <div class="row-wrap" style="gap:8px; align-items:center;">
        <button class="btn btn-gold btn-sm" id="guided-next-btn">
          ${isLast
            ? `🏆 เสร็จขั้นสุดท้าย! จบภารกิจวันที่ ${day.day} ครบ 3 ชม.`
            : `✅ เสร็จขั้นนี้ → ไปต่อขั้นที่ ${stepNum + 1}/${totalSteps}: ${escapeHtml(nextBlock.btnLabel || nextBlock.slot)} ▶`}
        </button>
        <button class="btn btn-outline btn-sm" id="guided-close-btn" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.28);">✕ ปิดแถบ</button>
      </div>
    </div>
  `;

  guidedBarEl.querySelector('#guided-next-btn')?.addEventListener('click', () => {
    completePlanBlock(day.day, guidedSession.blockIdx, block.mins || 60);
    if (!isLast) {
      showToast(`✅ เสร็จขั้นที่ ${stepNum}/${totalSteps} แล้ว! (+${block.mins || 60} น.) พาไปต่อขั้นที่ ${stepNum + 1} อัตโนมัติ!`);
      startGuidedStep(day.day, guidedSession.blockIdx + 1);
    } else {
      stopGuidedSession();
      showToast(`🏆 สุดยอด! คุณทำภารกิจวันที่ ${day.day} ครบ 3 ชม. เรียบร้อยแล้ว! (+90 XP)`);
      navigate('dashboard');
    }
  });

  guidedBarEl.querySelector('#guided-close-btn')?.addEventListener('click', () => {
    stopGuidedSession();
    showToast('ปิดแถบนำทางแล้ว (กลับมาเริ่มต่อได้ทุกเมื่อที่หน้าแดชบอร์ด)');
  });
}

export function startGuidedStep(dayNum, blockIdx = 0) {
  const day = getPlanDay(dayNum);
  if (!day || !day.blocks?.length) return;
  const safeIdx = Math.max(0, Math.min(blockIdx, day.blocks.length - 1));
  const block = day.blocks[safeIdx];

  guidedSession = {
    dayNum: day.day,
    blockIdx: safeIdx,
    startedAt: Date.now()
  };

  stopGuidedTimer();
  guidedTimerInterval = setInterval(() => {
    if (!guidedSession) return;
    const tEl = document.getElementById('guided-bar-timer');
    if (tEl) {
      const sec = Math.max(0, Math.floor((Date.now() - guidedSession.startedAt) / 1000));
      tEl.textContent = `⏱️ ${formatSeconds(sec)}`;
    }
  }, 1000);

  renderGuidedBar();
  navigate(block.route || 'notes', block.params || { subjectId: day.subjectId });
}

const appContent = document.getElementById('app-content');
const pageTitle = document.getElementById('page-title');
const pageSubtitle = document.getElementById('page-subtitle');
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const themeToggleBtn = document.getElementById('theme-toggle-btn');

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  if (themeToggleBtn) {
    themeToggleBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }
}

function applyFontSize(size) {
  document.documentElement.setAttribute('data-font', size || 'md');
}

function updateChrome() {
  const state = getState();
  const stats = computeAnalytics();

  applyTheme(state.theme);
  applyFontSize(state.fontSize);

  // Countdown
  const daysEl = document.getElementById('countdown-days');
  const dateEl = document.getElementById('countdown-date-text');
  const streakEl = document.getElementById('sidebar-streak');

  if (daysEl && dateEl) {
    if (state.examDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const target = new Date(state.examDate + 'T00:00:00');
      const diff = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
      if (diff > 0) {
        daysEl.textContent = `อีก ${diff} วัน`;
      } else if (diff === 0) {
        daysEl.textContent = 'วันสอบวันนี้!';
      } else {
        daysEl.textContent = `ผ่านไป ${Math.abs(diff)} วัน`;
      }
      dateEl.textContent = formatThaiDate(state.examDate);
    } else {
      daysEl.textContent = 'รอประกาศวันสอบ';
      dateEl.textContent = 'โหมดเตรียมพร้อมล่วงหน้า';
    }
  }
  if (streakEl) {
    streakEl.textContent = `🔥 ${state.streakDays || 1} วันติด`;
  }

  // Readiness mini bar
  const pctEl = document.getElementById('sidebar-readiness-pct');
  const barEl = document.getElementById('sidebar-readiness-bar');
  if (pctEl) pctEl.textContent = `${stats.readinessPercent}%`;
  if (barEl) barEl.style.width = `${stats.readinessPercent}%`;

  // Wrong answers badge
  const wrongBadge = document.getElementById('badge-wrong-count');
  if (wrongBadge) {
    wrongBadge.textContent = String(stats.wrongCount);
    wrongBadge.hidden = stats.wrongCount === 0;
  }

  // Sidebar Mini Hero RPG HUD
  const { rpg, levelInfo, quests } = getRpgOverview();
  const lvEl = document.getElementById('sidebar-rpg-lv');
  const goldEl = document.getElementById('sidebar-rpg-gold');
  const rankEl = document.getElementById('sidebar-rpg-rank');
  const xpBarEl = document.getElementById('sidebar-rpg-xpbar');
  const xpTextEl = document.getElementById('sidebar-rpg-xptext');
  const spEl = document.getElementById('sidebar-rpg-sp');
  const rpgBadge = document.getElementById('badge-rpg-claim');

  if (lvEl) lvEl.textContent = `${levelInfo.rank.icon} Lv.${levelInfo.level}`;
  if (goldEl) goldEl.textContent = `💰 ${rpg.gold || 0}`;
  if (rankEl) rankEl.textContent = rpg.equippedTitle || levelInfo.rank.title;
  if (xpBarEl) xpBarEl.style.width = `${levelInfo.percent}%`;
  if (xpTextEl) xpTextEl.textContent = `${levelInfo.currentXp}/${levelInfo.nextLevelXp} XP`;
  if (spEl) spEl.textContent = rpg.skillPoints > 0 ? `⚡ ${rpg.skillPoints} SP` : `🔥 Max ${rpg.bestCombo || 0}`;

  if (rpgBadge) {
    const alertTotal = quests.claimableCount + (rpg.skillPoints || 0);
    rpgBadge.textContent = quests.claimableCount > 0 ? `🎁 ${quests.claimableCount}` : `⚡${rpg.skillPoints}`;
    rpgBadge.hidden = alertTotal === 0;
  }
}

function closeMobileSidebar() {
  sidebar?.classList.remove('open');
  sidebarBackdrop?.classList.remove('open');
}

export function navigate(route, params = {}) {
  if (!ROUTES[route]) route = 'dashboard';
  stopExamTimer();
  stopRpgTimers();
  stopFinalPrepTimers();
  detachFlashcardKeys();
  stopSpeech();
  currentRoute = route;
  closeMobileSidebar();

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });
  document.querySelectorAll('.bottom-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });

  const config = ROUTES[route];
  if (pageTitle) pageTitle.textContent = config.title;
  if (pageSubtitle) pageSubtitle.textContent = config.subtitle;

  if (appContent) {
    appContent.innerHTML = '';
    config.render(appContent, { params, navigate, startGuidedStep });
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  updateChrome();
  renderGuidedBar();
}

// Wire navigation & controls
document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(btn => {
  btn.addEventListener('click', () => navigate(btn.dataset.route));
});

document.getElementById('sidebar-rpg-card')?.addEventListener('click', () => {
  navigate('rpg');
});

document.getElementById('quick-mock-btn')?.addEventListener('click', () => {
  navigate('exam', { autoMode: 'official50' });
});

const FONT_STEPS = ['sm', 'md', 'lg'];
const FONT_LABELS = { sm: 'ตัวอักษรขนาดเล็ก', md: 'ตัวอักษรขนาดปกติ', lg: 'ตัวอักษรขนาดใหญ่' };
document.getElementById('font-dec-btn')?.addEventListener('click', () => {
  const idx = FONT_STEPS.indexOf(getState().fontSize || 'md');
  const next = FONT_STEPS[Math.max(0, idx - 1)];
  setFontSize(next);
  showToast(FONT_LABELS[next]);
});
document.getElementById('font-inc-btn')?.addEventListener('click', () => {
  const idx = FONT_STEPS.indexOf(getState().fontSize || 'md');
  const next = FONT_STEPS[Math.min(FONT_STEPS.length - 1, idx + 1)];
  setFontSize(next);
  showToast(FONT_LABELS[next]);
});

// Register PWA Service Worker
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

themeToggleBtn?.addEventListener('click', () => {
  const next = getState().theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
});

document.getElementById('open-sidebar-btn')?.addEventListener('click', () => {
  sidebar?.classList.add('open');
  sidebarBackdrop?.classList.add('open');
});

document.getElementById('close-sidebar-btn')?.addEventListener('click', closeMobileSidebar);
sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
  if (e.target.id === 'modal-overlay') closeModal();
});

subscribe(() => updateChrome());

// Initial render
updateChrome();
navigate('dashboard');
