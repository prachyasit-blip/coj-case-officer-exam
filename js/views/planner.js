import { STUDY_PLAN_PHASES, STUDY_GUIDELINE_3H } from '../../data/studyPlan.js';
import { getSubjectById } from '../../data/syllabus.js';
import { RPG_BOSSES } from '../../data/rpgData.js';
import {
  getState,
  togglePlanDay,
  logStudyMinutes,
  updateSettings,
  computeAnalytics
} from '../storage.js';
import { escapeHtml, formatSeconds, formatThaiDate, getTodayKey, showToast } from '../utils.js';

let pomoInterval = null;
let pomoState = {
  mode: 'focus60', // focus25 | focus50 | focus60 | break10
  durationSec: 60 * 60,
  remainingSec: 60 * 60,
  running: false
};

export function stopPomoInterval() {
  if (pomoInterval) {
    clearInterval(pomoInterval);
    pomoInterval = null;
    pomoState.running = false;
  }
}

function getDaysUntilExam(examDateStr) {
  if (!examDateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(examDateStr + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
}

function getDayCalendarLabel(dayNum, dateStr) {
  let d;
  if (dateStr) {
    d = new Date(dateStr + 'T00:00:00');
  } else {
    d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + (dayNum - 1));
  }
  return d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function renderPlanner(container, { params = {}, navigate, startGuidedStep }) {
  let activeTab = params.tab || 'schedule'; // guideline | schedule | pomodoro
  let phaseFilter = 'all';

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
        if (pomoState.mode !== 'break10') {
          const mins = Math.round(pomoState.durationSec / 60);
          logStudyMinutes(mins);
          showToast(`🎉 ครบเวลาโฟกัส ${mins} นาทีแล้ว! บันทึกเวลาอ่านหนังสือ + รับ XP เรียบร้อย`);
        } else {
          showToast('⏰ หมดเวลาพักแล้ว กลับมาลุยชั่วโมงถัดไปกันต่อ!');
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
    const daysLeft = getDaysUntilExam(state.examDate);
    const bossBySub = new Map(RPG_BOSSES.map(b => [b.subjectId, b]));

    let tabBody = '';

    // ==================== TAB 1: 3-HOUR MASTER GUIDELINE ====================
    if (activeTab === 'guideline') {
      tabBody = `
        <div class="stack-md">
          <div class="hero-banner">
            <div>
              <div class="hero-badge">🧭 คู่มือไกด์ไลน์เตรียมสอบจริง • วันละ 3 ชั่วโมง (180 นาที/วัน)</div>
              <h2 class="hero-title" style="font-size:1.32rem;">${escapeHtml(STUDY_GUIDELINE_3H.formulaTitle)}</h2>
              <p class="hero-desc">
                ${daysLeft !== null && daysLeft > 0
                  ? `เหลือเวลาอีก <strong>${daysLeft} วัน</strong> (เป้าหมายวันสอบ ${formatThaiDate(state.examDate)}) • อ่านตามสูตร 3 ชม./วัน = สะสม <strong>${daysLeft * 3} ชั่วโมงคุณภาพ</strong> ครบทั้ง 600 ข้อ + สรุป 8 วิชา + ซ้อมใหญ่ Set A/B/C!`
                  : 'สูตรแบ่งเวลา 3 ชม./วันแบบสมดุลทั้งอ่านสรุป ทำข้อสอบ และล็อกความจำด้วย SRS ไม่เหนื่อยล้าแต่คะแนนพุ่งทะลุ 85%+!'}
              </p>
            </div>
            <div class="row-wrap">
              ${state.dailyGoalMinutes !== 180
                ? `<button class="btn btn-gold" id="btn-set-goal-180">🎯 ตั้งเป้ารายวันเป็น 180 นาที (3 ชม./วัน)</button>`
                : `<span class="badge badge-success" style="padding:8px 14px; font-size:0.9rem;">✅ เป้ารายวันของคุณคือ 180 นาที (3 ชม.) แล้ว!</span>`}
              <button class="btn btn-outline" id="btn-guide-to-schedule" style="background:rgba(255,255,255,0.12); color:#fff;">📅 ดูตารางโค้งสุดท้าย 15 วัน →</button>
            </div>
          </div>

          <!-- 60-60-60 Daily Blueprint -->
          <section class="card">
            <h3 class="card-title" style="margin-bottom:14px;">⏱️ โครงสร้างแบ่งเวลา 3 ชั่วโมง/วัน (ห้ามพลาดสักช่วง!)</h3>
            <div class="grid-2">
              ${STUDY_GUIDELINE_3H.formulaBlocks.map(b => `
                <div class="guideline-block" style="border-left:4px solid ${b.color};">
                  <div class="row-between" style="margin-bottom:4px;">
                    <span class="badge" style="background:${b.color}18; color:${b.color}; font-weight:700;">${b.icon} ${escapeHtml(b.slot)}</span>
                  </div>
                  <h4 class="card-title" style="font-size:1rem; margin-bottom:4px;">${escapeHtml(b.title)}</h4>
                  <p style="font-size:0.88rem; color:var(--text-secondary); line-height:1.6;">${escapeHtml(b.detail)}</p>
                </div>
              `).join('')}
            </div>
          </section>

          <!-- 3 Sample Daily Routines -->
          <section class="card">
            <h3 class="card-title" style="margin-bottom:14px;">🗓️ เลือกตารางเวลา 3 ชม./วัน ที่เข้ากับชีวิตจริงของคุณ</h3>
            <div class="grid-3">
              ${STUDY_GUIDELINE_3H.dailyRoutines.map(r => `
                <div class="subject-row" style="height:100%; align-items:stretch;">
                  <strong style="font-size:0.96rem; margin-bottom:6px;">${escapeHtml(r.name)}</strong>
                  <ul style="margin:0; padding-left:18px; font-size:0.86rem; color:var(--text-secondary); display:flex; flex-direction:column; gap:6px;">
                    ${r.slots.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
                  </ul>
                </div>
              `).join('')}
            </div>
          </section>

          <!-- 5 Golden Exam Hall Rules & Night Before Checklist -->
          <div class="grid-2">
            <section class="card" style="border-top:4px solid var(--gold-500);">
              <h3 class="card-title" style="margin-bottom:12px;">🏛️ กฎเหล็ก 5 ข้อในห้องสอบจริง (แนว ม.ราชภัฏสวนดุสิต)</h3>
              <div class="stack-sm">
                ${STUDY_GUIDELINE_3H.examHallRules.map(rule => `
                  <div class="subject-row" style="font-size:0.88rem; line-height:1.6;">${escapeHtml(rule)}</div>
                `).join('')}
              </div>
            </section>

            <section class="card" style="border-top:4px solid var(--success);">
              <h3 class="card-title" style="margin-bottom:12px;">✅ เช็กลิสต์คืนก่อนสอบ & เช้าวันสอบจริง</h3>
              <ul style="margin:0 0 16px; padding-left:20px; font-size:0.9rem; color:var(--text-secondary); display:flex; flex-direction:column; gap:8px;">
                ${STUDY_GUIDELINE_3H.nightBeforeChecklist.map(c => `<li>${escapeHtml(c)}</li>`).join('')}
              </ul>
              <div class="tip-callout">
                📢 <strong>วันสอบจริงประกาศแล้ว: วันเสาร์ที่ 9 มกราคม 2570!</strong>
                <br>• แผนเร่งด่วน <strong>15 วัน (25 ธ.ค. 69 – 8 ม.ค. 70)</strong> ปรับให้เก็บครบ 8 วิชา + 8 บอส + ซ้อมใหญ่ Set A/B/C (300 ข้อไม่ซ้ำ) จบทันคืนก่อนสอบเป๊ะ!
                <br>• หลังสอบ ภาค ข. เสร็จวันที่ 9 ม.ค. 70 ให้กดไปซ้อม <button class="btn btn-outline btn-sm" id="btn-guide-interview" style="margin-left:4px;">🎤 ติวสัมภาษณ์ ภาค ค. (100 คะแนน)</button> รอประกาศผลได้เลย!
              </div>
            </section>
          </div>
        </div>
      `;
    }

    // ==================== TAB 2: 30-DAY 3-HOUR STUDY & EXAM SCHEDULE ====================
    else if (activeTab === 'schedule') {
      const visiblePhases = phaseFilter === 'all'
        ? STUDY_PLAN_PHASES
        : STUDY_PLAN_PHASES.filter(p => p.id === phaseFilter);

      tabBody = `
        <div class="stack-md">
          <!-- Progress Strip + Quick 180-Min Goal -->
          <div class="card">
            <div class="row-between" style="margin-bottom:10px; flex-wrap:wrap; gap:10px;">
              <div>
                <h3 class="card-title">📅 ตารางเร่งด่วน 15 วันพิชิตวันสอบจริง 9 ม.ค. 2570 (วันละ 3 ชม. แยกชม.ที่ 1 / 2 / 3 ชัดเจน!)</h3>
                <p style="font-size:0.85rem; color:var(--text-muted); margin-top:2px;">
                  ติ๊กช่องหน้าวันเมื่อทำครบเพื่อรับ <strong>+60 XP / +30 เหรียญ</strong> • 25 ธ.ค. 69 – 8 ม.ค. 70 ครบ 8 วิชา + 8 บอส + ซ้อมใหญ่ Set A/B/C พร้อมสอบเช้า 9 ม.ค. 70!
                </p>
              </div>
              <div class="row-wrap" style="gap:8px;">
                <span class="badge badge-gold">สำเร็จ ${stats.completedDaysCount}/${stats.totalPlanDays} วัน (${planPct}%)</span>
                ${state.dailyGoalMinutes !== 180
                  ? `<button class="btn btn-gold btn-sm" id="btn-set-goal-180-top">🎯 ตั้งเป้า 3 ชม./วัน</button>`
                  : `<span class="badge badge-success">🎯 เป้า 180 น./วัน</span>`}
                <button class="btn btn-outline btn-sm" id="btn-print-plan">🖨️ พิมพ์ตาราง A4</button>
              </div>
            </div>
            <div class="progress-track" style="height:8px; margin-bottom:12px;">
              <div class="progress-fill" style="width:${planPct}%; background:var(--success);"></div>
            </div>
            <div class="filter-pills">
              <button class="pill ${phaseFilter === 'all' ? 'active' : ''}" data-phase-filter="all">ทุกช่วง (15 วัน)</button>
              <button class="pill ${phaseFilter === 'phase-1' ? 'active' : ''}" data-phase-filter="phase-1">ระยะ 1: หมวด 1 (25–27 ธ.ค.)</button>
              <button class="pill ${phaseFilter === 'phase-2' ? 'active' : ''}" data-phase-filter="phase-2">ระยะ 2: หมวด 2 ครบ 4 ขา (28 ธ.ค.–2 ม.ค.)</button>
              <button class="pill ${phaseFilter === 'phase-3' ? 'active' : ''}" data-phase-filter="phase-3">ระยะ 3: ซ้อมใหญ่ Set A/B/C (3–8 ม.ค.)</button>
            </div>
          </div>

          ${visiblePhases.map(phase => {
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
                    const boss = bossBySub.get(d.subjectId);
                    const calLabel = getDayCalendarLabel(d.day, d.dateStr);
                    const isToday = d.dateStr && d.dateStr === getTodayKey();
                    const hrsLabel = d.targetMinutes >= 60
                      ? `${(d.targetMinutes / 60).toFixed(d.targetMinutes % 60 === 0 ? 0 : 1)} ชม. (${d.targetMinutes} น.)`
                      : `${d.targetMinutes} น.`;

                    let specialBtn = '';
                    if (d.actionType === 'curatedA') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="curatedA">📄 เริ่มซ้อม Set A (100 ข้อ 3 ชม.)</button>`;
                    else if (d.actionType === 'curatedB') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="curatedB">📄 เริ่มซ้อม Set B (100 ข้อ 3 ชม.)</button>`;
                    else if (d.actionType === 'curatedC') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="curatedC">📄 เริ่มซ้อม Set C (100 ข้อ 3 ชม.)</button>`;
                    else if (d.actionType === 'official100') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="official100">🏛️ เริ่มสอบจำลอง 100 ข้อ (3 ชม.)</button>`;
                    else if (d.actionType === 'hard') specialBtn = `<button class="btn btn-danger btn-sm" data-plan-action="hard">🔥 ลุยข้อยาก 80%+</button>`;
                    else if (d.actionType === 'wrong') specialBtn = `<button class="btn btn-danger btn-sm" data-plan-action="wrong">🎯 เก็บตกข้อผิด</button>`;
                    else if (d.actionType === 'nemesis') specialBtn = `<button class="btn btn-danger btn-sm" data-plan-action="nemesis">💀 ซ่อมข้อปราบเซียน</button>`;
                    else if (d.actionType === 'cram') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="cram">🔥 เปิดชีทอัด 15 นาทีหน้าห้องสอบ</button>`;
                    else if (d.actionType === 'pairs') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="pairs">⚖️ เปิด 25 คู่แฝดกฎหมาย</button>`;
                    else if (d.actionType === 'interview') specialBtn = `<button class="btn btn-gold btn-sm" data-plan-action="interview">🎤 เปิดติวสัมภาษณ์ ภาค ค.</button>`;

                    return `
                      <div class="day-card ${done ? 'done' : ''}">
                        <input type="checkbox" class="day-check" data-day-num="${d.day}" ${done ? 'checked' : ''} aria-label="วันที่ ${d.day}">
                        <div style="flex:1;">
                          <div class="row-between" style="margin-bottom:6px; flex-wrap:wrap; gap:6px;">
                            <div class="row-wrap" style="gap:8px; align-items:center;">
                              <span class="badge ${isToday ? 'badge-danger' : 'badge-gold'}">${isToday ? '📍 วันนี้! ' : ''}วันที่ ${d.day} (${escapeHtml(calLabel)})</span>
                              <strong style="${done ? 'text-decoration:line-through; opacity:0.75;' : ''}">${escapeHtml(d.title)}</strong>
                            </div>
                            <div class="row-wrap" style="gap:6px;">
                              <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                              <span class="badge">⏱️ ${hrsLabel}</span>
                            </div>
                          </div>

                          ${d.blocks?.length ? `
                            <div class="plan-time-blocks">
                              ${d.blocks.map(b => `
                                <div class="plan-block-row">
                                  <span class="plan-block-slot">${b.icon} ${escapeHtml(b.slot)}</span>
                                  <span class="plan-block-text">${escapeHtml(b.text)}</span>
                                </div>
                              `).join('')}
                            </div>
                          ` : `
                            <ul style="margin:6px 0 8px; padding-left:18px; font-size:0.9rem; color:var(--text-secondary);">
                              ${d.tasks.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
                            </ul>
                          `}

                          ${d.podcastHint ? `<div style="font-size:0.81rem; color:var(--text-muted); margin:6px 0 8px;">${escapeHtml(d.podcastHint)}</div>` : ''}

                          <div class="row-wrap" style="gap:8px;">
                            <button class="btn btn-gold btn-sm" data-plan-guided="${d.day}">🚀 เริ่มนำทางอัตโนมัติ (3 ชม.)</button>
                            ${specialBtn}
                            <button class="btn btn-outline btn-sm" data-plan-read="${d.subjectId}">📖 อ่านสรุปวิชานี้</button>
                            <button class="btn btn-outline btn-sm" data-plan-exam="${d.subjectId}">📝 ฝึกข้อสอบวิชานี้</button>
                            ${boss ? `<button class="btn btn-outline btn-sm" data-plan-boss="${boss.id}">👹 สู้บอสวิชานี้</button>` : ''}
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
    }

    // ==================== TAB 3: POMODORO & TIME TRACKER ====================
    else if (activeTab === 'pomodoro') {
      tabBody = `
        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">🍅 นาฬิกาโฟกัส 3 ชั่วโมง/วัน (Pomodoro & 60-Min Block)</h3>
              <span class="badge ${pomoState.running ? 'badge-success' : pomoState.remainingSec < pomoState.durationSec ? 'badge-warning' : 'badge-gold'}">${pomoState.running ? 'กำลังจับเวลา...' : pomoState.remainingSec < pomoState.durationSec ? 'หยุดชั่วคราว' : 'พร้อมเริ่ม'}</span>
            </div>

            <div class="filter-pills" style="justify-content:center; margin-bottom:8px;">
              <button class="pill ${pomoState.mode === 'focus60' ? 'active' : ''}" data-pomo-mode="focus60" data-mins="60">🔥 1 บล็อกเต็ม 60 นาที</button>
              <button class="pill ${pomoState.mode === 'focus50' ? 'active' : ''}" data-pomo-mode="focus50" data-mins="50">อ่านยาว 50 นาที</button>
              <button class="pill ${pomoState.mode === 'focus25' ? 'active' : ''}" data-pomo-mode="focus25" data-mins="25">โฟกัส 25 นาที</button>
              <button class="pill ${pomoState.mode === 'break10' ? 'active' : ''}" data-pomo-mode="break10" data-mins="10">พักเบรก 10 นาที</button>
            </div>

            <div class="pomo-clock" id="pomo-clock-text">${formatSeconds(pomoState.remainingSec)}</div>

            <div class="row-wrap" style="justify-content:center; gap:8px;">
              ${!pomoState.running
                ? `<button class="btn btn-gold" id="pomo-start">▶️ เริ่มจับเวลา</button>`
                : `<button class="btn btn-outline" id="pomo-pause">⏸️ หยุดชั่วคราว</button>`}
              <button class="btn btn-outline" id="pomo-reset">🔄 รีเซ็ต</button>
            </div>
            <div class="row-wrap" style="justify-content:center; gap:8px; margin-top:10px;">
              <button class="btn btn-ghost btn-sm" data-log-mins="15">+ บันทึก 15 น.</button>
              <button class="btn btn-ghost btn-sm" data-log-mins="30">+ บันทึก 30 น.</button>
              <button class="btn btn-ghost btn-sm" data-log-mins="60">+ บันทึกครบ 1 ชม. (60 น.)</button>
            </div>
          </div>

          <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div class="card-header">
                <h3 class="card-title">🎯 ความคืบหน้าเป้าวันละ 3 ชม. (180 นาที)</h3>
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
                    <span>ความคืบหน้าแผน 15 วัน</span>
                    <strong>${stats.completedDaysCount} / ${stats.totalPlanDays} วัน (${planPct}%)</strong>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${planPct}%; background:var(--success);"></div></div>
                </div>
                <div style="margin-top:8px; font-size:0.86rem; color:var(--text-secondary);">
                  เวลาอ่านสะสมทั้งหมด: <strong>${stats.totalStudyMinutes} นาที (${(stats.totalStudyMinutes / 60).toFixed(1)} ชั่วโมง)</strong>
                </div>
              </div>
            </div>
            <div style="margin-top:16px; display:flex; flex-direction:column; gap:10px;">
              ${state.dailyGoalMinutes !== 180 ? `<button class="btn btn-gold btn-sm" id="btn-set-goal-180-pomo">🎯 ปรับเป้ารายวันเป็น 180 นาที (3 ชม./วัน)</button>` : ''}
              <div style="padding:12px 14px; border-radius:10px; background:var(--bg-subtle); font-size:0.86rem; color:var(--text-secondary);">
                💡 <strong>ทริกจับเวลา 3 ชม.:</strong> เปิดโหมด <strong>60 นาที</strong> วันละ 3 รอบ (ชม.1 อ่านสรุป → พัก 10 นาที → ชม.2 ทำข้อสอบ → ชม.3 คิว SRS + การ์ด + บอส) ครบ 3 รอบได้ XP โบนัสเพิ่มทุกวัน!
              </div>
            </div>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="stack-md">
        <div class="tabs">
          <button class="tab-btn ${activeTab === 'guideline' ? 'active' : ''}" data-plan-tab="guideline">🧭 ไกด์ไลน์ 3 ชม./วัน & กฎห้องสอบ</button>
          <button class="tab-btn ${activeTab === 'schedule' ? 'active' : ''}" data-plan-tab="schedule">📅 ตารางโค้งสุดท้าย 15 วัน (${stats.completedDaysCount}/${stats.totalPlanDays})</button>
          <button class="tab-btn ${activeTab === 'pomodoro' ? 'active' : ''}" data-plan-tab="pomodoro">🍅 นาฬิกาโฟกัส 60 นาที (${stats.todayMinutes}/${state.dailyGoalMinutes} น.)</button>
        </div>
        ${tabBody}
      </div>
    `;

    // Tab switches
    container.querySelectorAll('[data-plan-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.planTab;
        render();
      });
    });

    const handleSet180 = () => {
      updateSettings({ dailyGoalMinutes: 180 });
      showToast('🎯 ตั้งเป้าหมายการอ่านรายวันเป็น 180 นาที (3 ชม./วัน) เรียบร้อยแล้ว!');
      render();
    };
    container.querySelector('#btn-set-goal-180')?.addEventListener('click', handleSet180);
    container.querySelector('#btn-set-goal-180-top')?.addEventListener('click', handleSet180);
    container.querySelector('#btn-set-goal-180-pomo')?.addEventListener('click', handleSet180);
    container.querySelector('#btn-guide-to-schedule')?.addEventListener('click', () => { activeTab = 'schedule'; render(); });
    container.querySelector('#btn-guide-interview')?.addEventListener('click', () => navigate('finalprep', { tab: 'interview' }));
    container.querySelector('#btn-print-plan')?.addEventListener('click', () => window.print());

    container.querySelectorAll('[data-phase-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        phaseFilter = btn.dataset.phaseFilter;
        render();
      });
    });

    // Pomodoro handlers
    container.querySelectorAll('[data-pomo-mode]').forEach(btn => {
      btn.addEventListener('click', () => setMode(btn.dataset.pomoMode, Number(btn.dataset.mins)));
    });
    container.querySelector('#pomo-start')?.addEventListener('click', startPomo);
    container.querySelector('#pomo-pause')?.addEventListener('click', () => { stopPomoInterval(); render(); });
    container.querySelector('#pomo-reset')?.addEventListener('click', () => {
      stopPomoInterval();
      pomoState.remainingSec = pomoState.durationSec;
      render();
    });
    container.querySelectorAll('[data-log-mins]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.logMins);
        logStudyMinutes(mins);
        showToast(`บันทึกเวลาอ่านหนังสือเพิ่ม +${mins} นาทีเรียบร้อย!`);
        render();
      });
    });

    // Day checkboxes & quick action buttons
    container.querySelectorAll('[data-day-num]').forEach(cb => {
      cb.addEventListener('change', () => {
        togglePlanDay(Number(cb.dataset.dayNum));
        showToast(cb.checked ? `ติ๊กสำเร็จแผนวันที่ ${cb.dataset.dayNum} แล้ว! (+60 XP)` : `ยกเลิกเครื่องหมายวันที่ ${cb.dataset.dayNum}`);
        render();
      });
    });

    container.querySelectorAll('[data-plan-guided]').forEach(btn => {
      btn.addEventListener('click', () => startGuidedStep?.(Number(btn.dataset.planGuided), 0));
    });
    container.querySelectorAll('[data-plan-read]').forEach(btn => {
      btn.addEventListener('click', () => navigate('notes', { subjectId: btn.dataset.planRead }));
    });
    container.querySelectorAll('[data-plan-exam]').forEach(btn => {
      btn.addEventListener('click', () => navigate('exam', { autoMode: 'subject', subjectId: btn.dataset.planExam }));
    });
    container.querySelectorAll('[data-plan-boss]').forEach(btn => {
      btn.addEventListener('click', () => navigate('exam', { autoMode: 'boss', bossId: btn.dataset.planBoss }));
    });
    container.querySelectorAll('[data-plan-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.planAction;
        if (act === 'curatedA') navigate('exam', { autoMode: 'curatedA' });
        else if (act === 'curatedB') navigate('exam', { autoMode: 'curatedB' });
        else if (act === 'curatedC') navigate('exam', { autoMode: 'curatedC' });
        else if (act === 'official100') navigate('exam', { autoMode: 'official100' });
        else if (act === 'hard') navigate('exam', { autoMode: 'hard' });
        else if (act === 'wrong') navigate('exam', { autoMode: 'wrong' });
        else if (act === 'nemesis') navigate('exam', { autoMode: 'nemesis' });
        else if (act === 'cram') navigate('finalprep', { tab: 'cram' });
        else if (act === 'pairs') navigate('finalprep', { tab: 'pairs' });
        else if (act === 'interview') navigate('finalprep', { tab: 'interview' });
      });
    });
  }

  render();
}
