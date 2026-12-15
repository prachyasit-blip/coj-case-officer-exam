import { STUDY_PLAN_PHASES } from '../../data/studyPlan.js';
import { getSubjectById } from '../../data/syllabus.js';
import {
  getState,
  togglePlanDay,
  logStudyMinutes,
  computeAnalytics
} from '../storage.js';
import { escapeHtml, formatSeconds, showToast } from '../utils.js';

let pomoInterval = null;
let pomoState = {
  mode: 'focus25', // focus25 | focus50 | break5
  durationSec: 25 * 60,
  remainingSec: 25 * 60,
  running: false
};

export function stopPomoInterval() {
  if (pomoInterval) {
    clearInterval(pomoInterval);
    pomoInterval = null;
    pomoState.running = false;
  }
}

export function renderPlanner(container, { navigate }) {
  function syncClockDom() {
    const clockEl = container.querySelector('#pomo-clock-text');
    if (clockEl) clockEl.textContent = formatSeconds(pomoState.remainingSec);
  }

  function startPomo() {
    if (pomoState.running) return;
    pomoState.running = true;
    pomoInterval = setInterval(() => {
      pomoState.remainingSec -= 1;
      syncClockDom();
      if (pomoState.remainingSec <= 0) {
        stopPomoInterval();
        if (pomoState.mode !== 'break5') {
          const mins = Math.round(pomoState.durationSec / 60);
          logStudyMinutes(mins);
          showToast(`🎉 ครบเวลาโฟกัส ${mins} นาทีแล้ว! บันทึกเวลาอ่านหนังสือเรียบร้อย`);
        } else {
          showToast('⏰ หมดเวลาพักแล้ว กลับมาลุยอ่านหนังสือกันต่อ!');
        }
        pomoState.remainingSec = pomoState.durationSec;
        render();
      }
    }, 1000);
    render();
  }

  function setMode(mode, minutes) {
    stopPomoInterval();
    pomoState.mode = mode;
    pomoState.durationSec = minutes * 60;
    pomoState.remainingSec = minutes * 60;
    render();
  }

  function render() {
    const state = getState();
    const stats = computeAnalytics();
    const planPct = Math.round((stats.completedDaysCount / stats.totalPlanDays) * 100);
    const goalPct = Math.min(100, Math.round((stats.todayMinutes / state.dailyGoalMinutes) * 100));

    container.innerHTML = `
      <div class="stack-md">
        <!-- Top Row: Pomodoro + Daily Goal -->
        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">🍅 นาฬิกาโฟกัสอ่านหนังสือ (Pomodoro)</h3>
              <span class="badge ${pomoState.running ? 'badge-success' : pomoState.remainingSec < pomoState.durationSec ? 'badge-warning' : 'badge-gold'}">${pomoState.running ? 'กำลังจับเวลา...' : pomoState.remainingSec < pomoState.durationSec ? 'หยุดชั่วคราว' : 'พร้อมเริ่ม'}</span>
            </div>

            <div class="filter-pills" style="justify-content:center; margin-bottom:8px;">
              <button class="pill ${pomoState.mode === 'focus25' ? 'active' : ''}" data-pomo-mode="focus25" data-mins="25">โฟกัส 25 นาที</button>
              <button class="pill ${pomoState.mode === 'focus50' ? 'active' : ''}" data-pomo-mode="focus50" data-mins="50">อ่านยาว 50 นาที</button>
              <button class="pill ${pomoState.mode === 'break5' ? 'active' : ''}" data-pomo-mode="break5" data-mins="5">พักเบรก 5 นาที</button>
            </div>

            <div class="pomo-clock" id="pomo-clock-text">${formatSeconds(pomoState.remainingSec)}</div>

            <div class="row-wrap" style="justify-content:center;">
              ${!pomoState.running
                ? `<button class="btn btn-gold" id="pomo-start">▶️ เริ่มจับเวลา</button>`
                : `<button class="btn btn-outline" id="pomo-pause">⏸️ หยุดชั่วคราว</button>`}
              <button class="btn btn-outline" id="pomo-reset">🔄 รีเซ็ต</button>
              <button class="btn btn-ghost btn-sm" id="pomo-log-manual">+ บันทึกอ่านเอง 15 นาที</button>
            </div>
          </div>

          <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div class="card-header">
                <h3 class="card-title">🎯 เป้าหมายการอ่านวันนี้ & แผน 30 วัน</h3>
                <span class="badge badge-gold">🔥 ${state.streakDays} วันต่อเนื่อง</span>
              </div>
              <div class="stack-sm">
                <div>
                  <div class="row-between" style="font-size:0.9rem; margin-bottom:6px;">
                    <span>เวลาอ่านวันนี้</span>
                    <strong>${stats.todayMinutes} / ${state.dailyGoalMinutes} นาที (${goalPct}%)</strong>
                  </div>
                  <div class="progress-track"><div class="progress-fill gold" style="width:${goalPct}%"></div></div>
                </div>
                <div style="margin-top:8px;">
                  <div class="row-between" style="font-size:0.9rem; margin-bottom:6px;">
                    <span>ความคืบหน้าแผนอ่าน 30 วัน</span>
                    <strong>${stats.completedDaysCount} / ${stats.totalPlanDays} วัน (${planPct}%)</strong>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${planPct}%; background:var(--success);"></div></div>
                </div>
              </div>
            </div>
            <div style="margin-top:16px; padding:12px 14px; border-radius:10px; background:var(--bg-subtle); font-size:0.88rem; color:var(--text-secondary);">
              💡 <strong>เคล็ดลับสอบติดศาลยุติธรรม:</strong> อ่านสรุป 1 รอบ + ท่อง Flashcards 10 นาที + ทำข้อสอบจับเวลาทันที จะจำมาตราและข้อยกเว้นได้แม่นกว่าการอ่านอย่างเดียวถึง 3 เท่า!
            </div>
          </div>
        </div>

        <!-- 30-Day Roadmap Phases -->
        ${STUDY_PLAN_PHASES.map(phase => {
          const doneInPhase = phase.days.filter(d => state.completedPlanDays[String(d.day)]).length;
          return `
            <section class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">${escapeHtml(phase.title)}</h3>
                  <p style="font-size:0.86rem; color:var(--text-muted); margin-top:2px;">${escapeHtml(phase.subtitle)}</p>
                </div>
                <span class="badge ${doneInPhase === phase.days.length ? 'badge-success' : 'badge-gold'}">เสร็จแล้ว ${doneInPhase}/${phase.days.length} วัน</span>
              </div>

              <div class="stack-sm">
                ${phase.days.map(d => {
                  const done = !!state.completedPlanDays[String(d.day)];
                  const sub = getSubjectById(d.subjectId);
                  return `
                    <div class="day-card ${done ? 'done' : ''}">
                      <input type="checkbox" class="day-check" data-day-num="${d.day}" ${done ? 'checked' : ''} aria-label="วันที่ ${d.day}">
                      <div style="flex:1;">
                        <div class="row-between" style="margin-bottom:4px;">
                          <div class="row-wrap" style="gap:8px;">
                            <span class="badge badge-gold">วันที่ ${d.day}</span>
                            <strong style="${done ? 'text-decoration:line-through; opacity:0.75;' : ''}">${escapeHtml(d.title)}</strong>
                          </div>
                          <div class="row-wrap" style="gap:6px;">
                            <span class="badge">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                            <span class="badge">⏱️ ${d.targetMinutes} นาที</span>
                          </div>
                        </div>
                        <ul style="margin:6px 0 8px; padding-left:18px; font-size:0.9rem; color:var(--text-secondary);">
                          ${d.tasks.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
                        </ul>
                        <div class="row-wrap" style="gap:8px;">
                          <button class="btn btn-outline btn-sm" data-plan-read="${d.subjectId}">📖 อ่านสรุปวิชานี้</button>
                          <button class="btn btn-outline btn-sm" data-plan-exam="${d.subjectId}">📝 ทำข้อสอบวิชานี้</button>
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-pomo-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        setMode(btn.dataset.pomoMode, Number(btn.dataset.mins));
      });
    });

    container.querySelector('#pomo-start')?.addEventListener('click', startPomo);
    container.querySelector('#pomo-pause')?.addEventListener('click', () => {
      stopPomoInterval();
      render();
    });
    container.querySelector('#pomo-reset')?.addEventListener('click', () => {
      stopPomoInterval();
      pomoState.remainingSec = pomoState.durationSec;
      render();
    });
    container.querySelector('#pomo-log-manual')?.addEventListener('click', () => {
      logStudyMinutes(15);
      showToast('บันทึกเวลาอ่านหนังสือเพิ่ม +15 นาทีเรียบร้อย!');
      render();
    });

    container.querySelectorAll('[data-day-num]').forEach(cb => {
      cb.addEventListener('change', () => {
        togglePlanDay(Number(cb.dataset.dayNum));
        showToast(cb.checked ? `ติ๊กสำเร็จแผนวันที่ ${cb.dataset.dayNum} แล้ว!` : `ยกเลิกเครื่องหมายวันที่ ${cb.dataset.dayNum}`);
        render();
      });
    });

    container.querySelectorAll('[data-plan-read]').forEach(btn => {
      btn.addEventListener('click', () => navigate('notes', { subjectId: btn.dataset.planRead }));
    });
    container.querySelectorAll('[data-plan-exam]').forEach(btn => {
      btn.addEventListener('click', () => navigate('exam', { autoMode: 'subject', subjectId: btn.dataset.planExam }));
    });
  }

  render();
}
