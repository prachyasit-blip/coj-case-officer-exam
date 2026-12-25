import { EXAM_INFO, SUBJECTS } from '../../data/syllabus.js';
import { getAllPlanDays, getRecommendedPlanDay } from '../../data/studyPlan.js';
import {
  computeAnalytics,
  getState,
  isDailyCompletedToday,
  getRpgOverview,
  getDueSrsQuestionIds,
  getNemesisQuestionIds,
  getDueFlashcardIds,
  getWeakCitationsSummary,
  getPlanBlockDone,
  togglePlanBlock
} from '../storage.js';
import { escapeHtml, formatThaiDate, getTodayKey, showToast } from '../utils.js';

function renderScoreChart(history) {
  if (!history || history.length === 0) {
    return `
      <div style="text-align:center; padding: 34px 16px; color: var(--text-muted);">
        <div style="font-size:2rem; margin-bottom:6px;">📈</div>
        <div>ยังไม่มีประวัติการสอบจำลอง ลองเริ่มทำชุดแรกเพื่อติดตามกราฟพัฒนาการคะแนน!</div>
      </div>
    `;
  }
  const recent = history.slice(0, 8).reverse();
  const maxH = 135;
  const barW = 46;
  const gap = 22;
  const width = Math.max(360, recent.length * (barW + gap) + 40);

  const bars = recent.map((item, idx) => {
    const x = 24 + idx * (barW + gap);
    const pct = Math.min(100, Math.max(4, item.percent));
    const h = Math.round((pct / 100) * maxH);
    const y = maxH - h + 20;
    const fill = item.percent >= 80 ? '#15803D' : item.percent >= 60 ? '#C89B3C' : '#DC2626';
    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="7" fill="${fill}" opacity="0.92"></rect>
        <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${item.percent}%</text>
        <text x="${x + barW / 2}" y="${maxH + 38}" text-anchor="middle" font-size="11" fill="var(--text-muted)">ครั้งที่ ${idx + 1}</text>
      </g>
    `;
  }).join('');

  const passY = maxH - Math.round(0.6 * maxH) + 20;
  const target80Y = maxH - Math.round(0.8 * maxH) + 20;

  return `
    <div style="overflow-x:auto;">
      <svg viewBox="0 0 ${width} ${maxH + 52}" style="width:100%; max-height:205px; display:block;">
        <line x1="12" y1="${target80Y}" x2="${width - 12}" y2="${target80Y}" stroke="#C89B3C" stroke-dasharray="6 4" stroke-width="1.8" opacity="0.9"></line>
        <text x="${width - 14}" y="${target80Y - 5}" text-anchor="end" font-size="11" fill="#C89B3C" font-weight="700">🏆 เป้า 80% (160/200)</text>
        <line x1="12" y1="${passY}" x2="${width - 12}" y2="${passY}" stroke="#15803D" stroke-dasharray="4 4" stroke-width="1.3" opacity="0.65"></line>
        <text x="${width - 14}" y="${passY - 4}" text-anchor="end" font-size="10.5" fill="#15803D" font-weight="600">เกณฑ์ผ่าน 60%</text>
        ${bars}
      </svg>
    </div>
  `;
}

export function renderDashboard(container, { navigate, startGuidedStep }) {
  const initialState = getState();
  const initialDay = getRecommendedPlanDay(getTodayKey(), initialState.completedPlanDays);
  let selectedPlanDayNum = initialDay?.day || 1;

  function render() {
  const state = getState();
  const stats = computeAnalytics();
  const allPlanDays = getAllPlanDays();
  const activeDay = allPlanDays.find(d => d.day === selectedPlanDayNum) || allPlanDays[0];
  const todayKey = getTodayKey();
  const isSelectedToday = activeDay?.dateStr === todayKey;
  const activeBlocks = activeDay?.blocks || [];
  const blockDoneFlags = activeBlocks.map((_, idx) => getPlanBlockDone(activeDay.day, idx));
  const doneBlockCount = blockDoneFlags.filter(Boolean).length;
  const nextBlockIdx = blockDoneFlags.findIndex(done => !done);
  const effectiveStartIdx = nextBlockIdx >= 0 ? nextBlockIdx : 0;
  const nextBlock = activeBlocks[effectiveStartIdx];
  const isActiveDayAllDone = activeBlocks.length > 0 && doneBlockCount === activeBlocks.length;
  const activeDateLabel = activeDay?.dateStr
    ? new Date(activeDay.dateStr + 'T00:00:00').toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
    : `วันที่ ${activeDay?.day}`;

  const weakest = [...stats.subjectMetrics]
    .sort((a, b) => (a.answered === 0 ? -1 : a.accuracy) - (b.answered === 0 ? -1 : b.accuracy))
    .slice(0, 2);

  const part1Subs = stats.subjectMetrics.filter(s => s.partId === 'part1');
  const part2Subs = stats.subjectMetrics.filter(s => s.partId === 'part2');

  const estimated200 = stats.answeredUnique > 0
    ? Math.round((stats.accuracyPercent / 100) * EXAM_INFO.totalScore)
    : 0;
  const subjectsHit80 = stats.subjectMetrics.filter(s => s.answered > 0 && s.accuracy >= 80).length;
  const dailyDone = isDailyCompletedToday();
  const { rpg, levelInfo, quests, bossesDefeatedCount } = getRpgOverview();
  const dueSrsQ = getDueSrsQuestionIds();
  const nemesisQ = getNemesisQuestionIds();
  const dueFc = getDueFlashcardIds();
  const weakCites = getWeakCitationsSummary(4);

  const renderSubjectRow = (sub) => {
    const statusBadge = sub.answered === 0
      ? '<span class="badge">ยังไม่เริ่มฝึก</span>'
      : sub.accuracy >= 80
        ? `<span class="badge badge-success">🏆 ถึงเป้า ${sub.accuracy}%</span>`
        : sub.accuracy >= 60
          ? `<span class="badge badge-gold">ผ่าน ${sub.accuracy}% (ลุ้นถึง 80%)</span>`
          : `<span class="badge badge-danger">เร่งทบทวน ${sub.accuracy}%</span>`;

    return `
      <div class="subject-row">
        <div class="subject-row-top">
          <div class="subject-name">
            <span>${sub.icon}</span>
            <span>${escapeHtml(sub.shortName)}</span>
          </div>
          <div class="row-wrap" style="gap:8px;">
            ${statusBadge}
            <button class="btn btn-outline btn-sm" data-practice-subject="${sub.id}">ฝึกวิชานี้</button>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${sub.coverage}%; background:${sub.color};"></div>
        </div>
        <div class="row-between" style="font-size:0.82rem; color:var(--text-muted);">
          <span>ทำแล้ว ${sub.answered}/${sub.totalQuestions} ข้อ (ตอบถูกล่าสุด ${sub.correct} ข้อ)</span>
          <span>น้ำหนักสอบ ~${sub.weightPercent}%</span>
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <div class="stack-md">
      <!-- Hero Banner -->
      <section class="hero-banner">
        <div>
          <div class="hero-badge">📢 วันสอบจริง: เสาร์ที่ 9 ม.ค. 2570 • ${escapeHtml(EXAM_INFO.partLabel)}</div>
          <h2 class="hero-title">${escapeHtml(EXAM_INFO.projectName)}</h2>
          <p class="hero-desc">
            ระบบเตรียมสอบครบวงจรสำหรับตำแหน่ง <strong>${escapeHtml(EXAM_INFO.position)}</strong>
            พร้อมแผนนำทางโค้งสุดท้าย <strong>15 วัน (วันละ 3 ชม.)</strong> พาฝึกทีละขั้นตอนอัตโนมัติทันสอบ 9 ม.ค. 70!
          </p>
        </div>
        <div class="row-wrap">
          <button class="btn btn-gold btn-lg" id="dash-hero-start-plan">
            🚀 เริ่มภารกิจวันนี้ (${activeDay.day}/15 • ขั้นที่ ${effectiveStartIdx + 1}/${activeBlocks.length})
          </button>
          <button class="btn btn-outline btn-lg" id="dash-start-mock" style="background:rgba(255,255,255,0.12); color:#fff; border-color:rgba(255,255,255,0.3);">
            🏛️ สอบจำลอง 200 คะแนน
          </button>
          <button class="btn btn-outline btn-lg" id="dash-review-wrong" style="background:rgba(220,38,38,0.22); color:#fff; border-color:rgba(248,113,113,0.45);">
            🎯 เก็บตกข้อผิด (${stats.wrongCount})
          </button>
        </div>
      </section>

      <!-- 🚀 FRONT-AND-CENTER 15-DAY 3-HOUR GUIDED MISSION CARD -->
      <section class="card guided-mission-card">
        <div class="row-between" style="margin-bottom:10px; flex-wrap:wrap; gap:10px;">
          <div>
            <div class="row-wrap" style="gap:8px; align-items:center; margin-bottom:4px;">
              <span class="badge ${isSelectedToday ? 'badge-danger' : 'badge-gold'}">
                ${isSelectedToday ? '📍 ภารกิจวันนี้!' : '📅 แผนโค้งสุดท้าย'} วันที่ ${activeDay.day}/15 (${escapeHtml(activeDateLabel)})
              </span>
              <span class="badge ${isActiveDayAllDone ? 'badge-success' : 'badge-gold'}">
                ${isActiveDayAllDone ? '✅ สำเร็จครบ 3 ชม. แล้ว!' : `คืบหน้าวันนี้ ${doneBlockCount}/${activeBlocks.length} ขั้นตอน`}
              </span>
              <span class="badge">สำเร็จรวม ${stats.completedDaysCount}/${stats.totalPlanDays} วัน</span>
            </div>
            <h3 class="card-title" style="font-size:1.12rem;">${escapeHtml(activeDay.title)}</h3>
          </div>
          <div class="row-wrap" style="gap:6px;">
            <button class="btn btn-outline btn-sm" id="dash-plan-prev" ${activeDay.day <= 1 ? 'disabled' : ''}>◀ วันก่อน</button>
            <button class="btn btn-outline btn-sm" id="dash-plan-next" ${activeDay.day >= allPlanDays.length ? 'disabled' : ''}>วันถัดไป ▶</button>
            <button class="btn btn-outline btn-sm" id="dash-open-full-plan">📅 ดูตาราง 15 วันเต็ม</button>
          </div>
        </div>

        <!-- Big 1-Click Autopilot Start CTA -->
        <div class="guided-cta-box">
          <div style="flex:1; min-width:220px;">
            <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:2px;">
              ${isActiveDayAllDone
                ? '🎉 คุณทำภารกิจวันนี้ครบ 3 ชม. แล้ว! กดซ้ำเพื่อทบทวน หรือกด "วันถัดไป ▶" เพื่อลุยล่วงหน้าได้เลย'
                : '💡 กดปุ่มนี้ปุ่มเดียว ระบบจะพาเปิดเนื้อหา/ข้อสอบทีละขั้น พอเสร็จแล้วกด "ไปต่อขั้นถัดไป" อัตโนมัติครบ 3 ชม.!'}
            </div>
            <strong style="font-size:0.96rem; color:var(--text-primary);">
              ${isActiveDayAllDone
                ? `🏆 ครบทุกขั้นตอนของวันที่ ${activeDay.day} แล้ว!`
                : `👉 ขั้นตอนถัดไป (${effectiveStartIdx + 1}/${activeBlocks.length}): ${nextBlock.icon} ${escapeHtml(nextBlock.btnLabel || nextBlock.slot)}`}
            </strong>
          </div>
          <button class="btn btn-gold btn-lg" id="dash-guided-start-btn" style="white-space:nowrap;">
            ${isActiveDayAllDone
              ? (activeDay.day < allPlanDays.length ? `🚀 ลุยต่อวันที่ ${activeDay.day + 1} เลย!` : '🔄 ทบทวนขั้นที่ 1 อีกรอบ')
              : `🚀 กดเริ่มจากตรงนี้เลย! (ขั้น ${effectiveStartIdx + 1}/${activeBlocks.length})`}
          </button>
        </div>

        <!-- 3-Hour Stepper Checklist -->
        <div class="stack-sm" style="margin:12px 0;">
          ${activeBlocks.map((b, idx) => {
            const done = blockDoneFlags[idx];
            const isCurrent = !done && idx === nextBlockIdx;
            return `
              <div class="guided-step-item ${done ? 'done' : ''} ${isCurrent ? 'current' : ''}">
                <input type="checkbox" class="day-check" data-dash-block="${idx}" ${done ? 'checked' : ''} aria-label="ขั้นที่ ${idx + 1}">
                <div style="flex:1; min-width:180px;">
                  <div class="row-wrap" style="gap:6px; align-items:center; margin-bottom:2px;">
                    <span class="badge ${done ? 'badge-success' : isCurrent ? 'badge-gold' : ''}">
                      ${done ? '✅ เสร็จแล้ว' : isCurrent ? '👉 เริ่มขั้นนี้' : `ขั้นที่ ${idx + 1}`} • ${b.icon} ${escapeHtml(b.slot)}
                    </span>
                  </div>
                  <div style="font-size:0.88rem; color:var(--text-secondary); ${done ? 'text-decoration:line-through; opacity:0.75;' : ''}">
                    ${escapeHtml(b.text)}
                  </div>
                </div>
                <button class="btn ${isCurrent ? 'btn-gold' : 'btn-outline'} btn-sm" data-dash-start-block="${idx}">
                  ${done ? '🔄 ทำซ้ำ' : '▶️ เริ่มขั้นนี้'}
                </button>
              </div>
            `;
          }).join('')}
        </div>

        ${activeDay.podcastHint ? `<div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:10px;">${escapeHtml(activeDay.podcastHint)} <button class="btn btn-ghost btn-sm" id="dash-plan-podcast" style="padding:2px 8px; font-size:0.78rem;">🎧 เปิดฟังพอดแคสต์</button></div>` : ''}

        <!-- 15-Day Mini Roadmap Strip -->
        <div class="day-mini-strip" aria-label="แถบเลือกวันในแผน 15 วัน">
          ${allPlanDays.map(d => {
            const dDone = !!state.completedPlanDays[String(d.day)];
            const dToday = d.dateStr === todayKey;
            const dSelected = d.day === activeDay.day;
            const shortDate = d.dateStr ? `${Number(d.dateStr.slice(8, 10))}/${Number(d.dateStr.slice(5, 7))}` : `D${d.day}`;
            return `
              <button type="button" class="day-mini-pill ${dDone ? 'done' : ''} ${dToday ? 'today' : ''} ${dSelected ? 'selected' : ''}" data-select-day="${d.day}" title="วันที่ ${d.day}: ${escapeHtml(d.title)}">
                <strong>${dDone ? '✓' : `D${d.day}`}</strong>
                <small>${shortDate}</small>
              </button>
            `;
          }).join('')}
        </div>
      </section>

      <!-- RPG Hero Status & Quick Arena Strip -->
      <section class="rpg-dash-strip">
        <div class="rpg-dash-left">
          <div class="rpg-dash-badge" style="border-color:${levelInfo.rank.color};">
            <span>${levelInfo.rank.icon}</span>
            <strong>Lv.${levelInfo.level}</strong>
          </div>
          <div style="flex:1; min-width:210px;">
            <div class="row-wrap" style="gap:6px; margin-bottom:3px;">
              <strong>${escapeHtml(levelInfo.rank.title)}</strong>
              ${rpg.equippedTitle ? `<span class="badge badge-gold">${escapeHtml(rpg.equippedTitle)}</span>` : ''}
              <span class="badge">💰 ${rpg.gold || 0}</span>
              ${rpg.skillPoints > 0 ? `<span class="badge badge-danger">⚡ +${rpg.skillPoints} SP รออัปสกิล!</span>` : ''}
            </div>
            <div class="row-between" style="font-size:0.8rem; color:var(--text-muted); margin-bottom:4px;">
              <span>XP: ${levelInfo.currentXp} / ${levelInfo.nextLevelXp} (อีก ${levelInfo.nextLevelXp - levelInfo.currentXp} XP เลเวลอัป!)</span>
              <span>👹 ปราบบอส ${bossesDefeatedCount}/8 • 🔥 คอมโบสูงสุด ${rpg.bestCombo || 0}</span>
            </div>
            <div class="progress-track" style="height:8px;">
              <div class="progress-fill gold" style="width:${levelInfo.percent}%;"></div>
            </div>
          </div>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button class="btn ${quests.claimableCount > 0 ? 'btn-gold rpg-pulse-btn' : 'btn-outline'} btn-sm" id="dash-go-quests">
            📋 เควส ${quests.claimableCount > 0 ? `(🎁 รับ ${quests.claimableCount}!)` : ''}
          </button>
          <button class="btn btn-danger btn-sm" id="dash-go-bosses">👹 สู้บอส 8 วิชา</button>
          <button class="btn btn-gold btn-sm" id="dash-go-blitz">⚡ จับผิดตัวบท</button>
          <button class="btn btn-outline btn-sm" id="dash-go-sniper">🎯 สไนเปอร์ตัวเลข</button>
          <button class="btn btn-primary btn-sm" id="dash-go-skills">⚡ สกิล (${rpg.skillPoints || 0} SP)</button>
        </div>
      </section>

      <!-- SRS Spaced Repetition & Nemesis Weakness Clinic -->
      <section class="grid-2">
        <div class="card" style="border-left:4px solid #7C3AED;">
          <div class="row-between" style="margin-bottom:6px;">
            <h3 class="card-title">🧠 คิวทบทวนตามเส้นโค้งการลืม (SRS วันนี้)</h3>
            <span class="badge ${dueSrsQ.length + dueFc.length > 0 ? 'badge-warning' : 'badge-success'}">
              ${dueSrsQ.length + dueFc.length > 0 ? `ถึงรอบ ${dueSrsQ.length} ข้อ • ${dueFc.length} การ์ด` : '✓ เคลียร์คิววันนี้แล้ว'}
            </span>
          </div>
          <p style="font-size:0.86rem; color:var(--text-secondary); margin-bottom:12px;">
            ระบบจัดรอบทบทวนอัตโนมัติ (ผิด → 1 วัน • ถูก → 3 → 7 → 14 → 30 วัน) ให้สมองจำแม่นถาวรก่อนถึงวันสอบจริง
          </p>
          <div class="row-wrap" style="gap:8px;">
            <button class="btn btn-primary btn-sm" id="dash-start-srs" ${dueSrsQ.length === 0 ? 'disabled' : ''}>
              🧠 ลุยคิวทบทวน SRS (${dueSrsQ.length} ข้อ)
            </button>
            <button class="btn btn-outline btn-sm" id="dash-start-srs-fc" ${dueFc.length === 0 ? 'disabled' : ''}>
              🃏 การ์ดถึงรอบ (${dueFc.length} ใบ)
            </button>
          </div>
        </div>

        <div class="card" style="border-left:4px solid var(--danger);">
          <div class="row-between" style="margin-bottom:6px;">
            <h3 class="card-title">🩺 คลินิกข้อปราบเซียน (ผิดซ้ำ ≥ 2 ครั้ง)</h3>
            <span class="badge ${nemesisQ.length > 0 ? 'badge-danger' : 'badge-success'}">
              ${nemesisQ.length > 0 ? `พบ ${nemesisQ.length} ข้อที่พลาดซ้ำ` : 'ยังไม่มีข้อผิดซ้ำ'}
            </span>
          </div>
          ${weakCites.length > 0 ? `
            <div class="row-wrap" style="gap:6px; margin-bottom:10px;">
              ${weakCites.map(c => `<span class="badge badge-danger" title="ตอบผิดสะสม ${c.wrongs} ครั้ง">⚠️ ${escapeHtml(c.citation)} (×${c.wrongs})</span>`).join('')}
            </div>
          ` : `<p style="font-size:0.86rem; color:var(--text-muted); margin-bottom:12px;">เมื่อทำข้อสอบแล้วพลาดซ้ำในมาตราเดิม ระบบจะจับจุดอ่อนมารวมไว้ให้ซ่อมตรงจุดที่นี่ทันที</p>`}
          <button class="btn btn-danger btn-sm" id="dash-start-nemesis" ${nemesisQ.length === 0 ? 'disabled' : ''}>
            💀 ซ่อมข้อปราบเซียน (${nemesisQ.length} ข้อ)
          </button>
        </div>
      </section>

      <!-- Daily 10-Min Mission Card -->
      <section class="daily-card">
        <div>
          <div class="row-wrap" style="gap:8px; margin-bottom:4px;">
            <span class="badge ${dailyDone ? 'badge-success' : 'badge-gold'}">${dailyDone ? '✅ ภารกิจวันนี้สำเร็จแล้ว!' : '⚡ ภารกิจประจำวัน (5–10 นาที)'}</span>
            <span class="badge">คัดข้อผิด + ข้อยาก + ข้อใหม่ 10 ข้อ</span>
          </div>
          <h3 class="card-title">ท้าดวล 10 ข้อประจำวัน (Daily 10-Min Drill)</h3>
          <p style="font-size:0.88rem; color:var(--text-secondary);">ทำสั้นๆ วันละ 10 ข้อบนมือถือหรือคอม เพื่อรักษาจังหวะความแม่นยำให้ทะลุ 80%+ ก่อนวันสอบ</p>
        </div>
        <button class="btn ${dailyDone ? 'btn-outline' : 'btn-gold'}" id="dash-daily-drill">
          ${dailyDone ? '🔄 ทำชุดท้าดวลอีกรอบ' : '⚡ เริ่มภารกิจ 10 ข้อเลย!'}
        </button>
      </section>

      <!-- KPI Cards -->
      <section class="grid-4">
        <div class="kpi-card">
          <div class="kpi-top"><span>คาดการณ์คะแนนภาค ข.</span><span>🏆</span></div>
          <div class="kpi-value">${estimated200} / 200</div>
          <div class="progress-track"><div class="progress-fill gold" style="width:${Math.min(100, stats.accuracyPercent)}%"></div></div>
          <div class="kpi-sub">เป้าหมาย ≥ 160/200 (80%+) • ถึงเป้าแล้ว ${subjectsHit80}/${SUBJECTS.length} วิชา</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>คลังข้อสอบที่ฝึกแล้ว</span><span>📝</span></div>
          <div class="kpi-value">${stats.answeredUnique} / ${stats.totalQuestions}</div>
          <div class="kpi-sub">ความแม่นยำรวม ${stats.accuracyPercent}% • บุ๊กมาร์ก ${state.bookmarkedQuestions.length} ข้อ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Flashcards ที่จำแม่น</span><span>🃏</span></div>
          <div class="kpi-value">${stats.masteredFlashcards} / ${stats.totalFlashcards}</div>
          <div class="kpi-sub">อ่านสรุปแล้ว ${stats.readSummariesCount}/${stats.totalSummaries} วิชา</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>เวลาอ่านวันนี้</span><span>⏳</span></div>
          <div class="kpi-value">${stats.todayMinutes} นาที</div>
          <div class="kpi-sub">เป้าหมาย ${state.dailyGoalMinutes} นาที/วัน • สะสม ${stats.totalStudyMinutes} นาที</div>
        </div>
      </section>

      <!-- Quick Actions & Weak Spots -->
      <section class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">📈 พัฒนาการคะแนนสนามสอบจำลอง</h3>
            <span class="badge badge-gold">สอบไปแล้ว ${state.examHistory.length} ครั้ง</span>
          </div>
          ${renderScoreChart(state.examHistory)}
          ${state.examHistory.length > 0 ? `
            <div style="margin-top:12px; font-size:0.86rem; color:var(--text-secondary);">
              ล่าสุด: <strong>${state.examHistory[0].correct}/${state.examHistory[0].total} ข้อ (${state.examHistory[0].percent}%)</strong> เมื่อ ${formatThaiDate(state.examHistory[0].date)}
            </div>
          ` : ''}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">🚨 จุดที่ควรโฟกัสด่วน & ทางลัดอ่านสอบ</h3>
            <span class="badge badge-warning">แนะนำวันนี้</span>
          </div>
          <div class="stack-sm">
            ${weakest.map(w => `
              <div class="subject-row" style="border-left:4px solid ${w.color};">
                <div class="row-between">
                  <div>
                    <strong>${w.icon} ${escapeHtml(w.shortName)}</strong>
                    <div style="font-size:0.84rem; color:var(--text-muted);">
                      ${w.answered === 0 ? 'ยังไม่เคยลองทำข้อสอบวิชานี้' : `ความแม่นยำปัจจุบัน ${w.accuracy}% (${w.correct}/${w.answered} ข้อ)`}
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:6px;">
                    <button class="btn btn-outline btn-sm" data-read-subject="${w.id}">อ่านสรุป</button>
                    <button class="btn btn-primary btn-sm" data-practice-subject="${w.id}">ฝึกเลย</button>
                  </div>
                </div>
              </div>
            `).join('')}

            <div class="grid-3" style="gap:10px; margin-top:4px;">
              <button class="btn btn-outline btn-sm" id="dash-go-podcasts">🎧 พอดแคสต์ MP3 (6 พาร์ท)</button>
              <button class="btn btn-outline btn-sm" id="dash-go-cram">🔥 อัด 15 นาที / 25 คู่แฝด</button>
              <button class="btn btn-outline btn-sm" id="dash-go-interview">🎤 ติวสัมภาษณ์ ภาค ค.</button>
            </div>
            <div class="grid-2" style="gap:10px;">
              <button class="btn btn-outline btn-sm" id="dash-go-flashcards">🃏 Flashcards (${stats.totalFlashcards - stats.masteredFlashcards})</button>
              <button class="btn btn-outline btn-sm" id="dash-go-planner">📅 ไกด์ไลน์ & ตาราง 3 ชม./วัน (${stats.completedDaysCount}/${stats.totalPlanDays})</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Syllabus Progress Breakdown -->
      <section class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">🏛️ หมวดที่ 1: กฎหมายองค์กรและระเบียบราชการ</h3>
              <p style="font-size:0.85rem; color:var(--text-muted);">คะแนนเต็ม 80 คะแนน (40% ของภาค ข.)</p>
            </div>
          </div>
          <div class="stack-sm">
            ${part1Subs.map(renderSubjectRow).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">⚖️ หมวดที่ 2: ลักษณะงานเจ้าพนักงานคดี & วิธีพิจารณาความ</h3>
              <p style="font-size:0.85rem; color:var(--text-muted);">คะแนนเต็ม 120 คะแนน (60% ของภาค ข.)</p>
            </div>
          </div>
          <div class="stack-sm">
            ${part2Subs.map(renderSubjectRow).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  // Guided 15-Day Mission Card handlers
  container.querySelector('#dash-hero-start-plan')?.addEventListener('click', () => {
    startGuidedStep(activeDay.day, effectiveStartIdx);
  });
  container.querySelector('#dash-guided-start-btn')?.addEventListener('click', () => {
    if (isActiveDayAllDone && activeDay.day < allPlanDays.length) {
      startGuidedStep(activeDay.day + 1, 0);
    } else {
      startGuidedStep(activeDay.day, effectiveStartIdx);
    }
  });
  container.querySelector('#dash-plan-prev')?.addEventListener('click', () => {
    if (selectedPlanDayNum > 1) { selectedPlanDayNum -= 1; render(); }
  });
  container.querySelector('#dash-plan-next')?.addEventListener('click', () => {
    if (selectedPlanDayNum < allPlanDays.length) { selectedPlanDayNum += 1; render(); }
  });
  container.querySelector('#dash-open-full-plan')?.addEventListener('click', () => navigate('planner', { tab: 'schedule' }));
  container.querySelector('#dash-plan-podcast')?.addEventListener('click', () => navigate('podcasts'));

  container.querySelectorAll('[data-select-day]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedPlanDayNum = Number(btn.dataset.selectDay);
      render();
    });
  });
  container.querySelectorAll('[data-dash-block]').forEach(cb => {
    cb.addEventListener('change', () => {
      const idx = Number(cb.dataset.dashBlock);
      const checked = togglePlanBlock(activeDay.day, idx);
      showToast(checked ? `ติ๊กสำเร็จขั้นที่ ${idx + 1} ของวันที่ ${activeDay.day} แล้ว!` : `ยกเลิกเครื่องหมายขั้นที่ ${idx + 1}`);
      render();
    });
  });
  container.querySelectorAll('[data-dash-start-block]').forEach(btn => {
    btn.addEventListener('click', () => {
      startGuidedStep(activeDay.day, Number(btn.dataset.dashStartBlock));
    });
  });

  container.querySelector('#dash-start-mock')?.addEventListener('click', () => {
    navigate('exam', { autoMode: 'official50' });
  });
  container.querySelector('#dash-daily-drill')?.addEventListener('click', () => {
    navigate('exam', { autoMode: 'daily' });
  });
  container.querySelector('#dash-hard-drill')?.addEventListener('click', () => {
    navigate('exam', { autoMode: 'hard' });
  });
  container.querySelector('#dash-review-wrong')?.addEventListener('click', () => {
    navigate('exam', { autoMode: 'wrong' });
  });
  container.querySelector('#dash-go-podcasts')?.addEventListener('click', () => navigate('podcasts'));
  container.querySelector('#dash-go-cram')?.addEventListener('click', () => navigate('finalprep', { tab: 'cram' }));
  container.querySelector('#dash-go-interview')?.addEventListener('click', () => navigate('finalprep', { tab: 'interview' }));
  container.querySelector('#dash-go-flashcards')?.addEventListener('click', () => navigate('flashcards'));
  container.querySelector('#dash-go-planner')?.addEventListener('click', () => navigate('planner', { tab: 'guideline' }));
  container.querySelector('#dash-go-quests')?.addEventListener('click', () => navigate('rpg', { tab: 'quests' }));
  container.querySelector('#dash-go-bosses')?.addEventListener('click', () => navigate('rpg', { tab: 'bosses' }));
  container.querySelector('#dash-go-blitz')?.addEventListener('click', () => navigate('rpg', { tab: 'blitz' }));
  container.querySelector('#dash-go-sniper')?.addEventListener('click', () => navigate('rpg', { tab: 'sniper' }));
  container.querySelector('#dash-go-skills')?.addEventListener('click', () => navigate('rpg', { tab: 'skills' }));
  container.querySelector('#dash-start-srs')?.addEventListener('click', () => navigate('exam', { autoMode: 'srs' }));
  container.querySelector('#dash-start-srs-fc')?.addEventListener('click', () => navigate('flashcards', { filter: 'due' }));
  container.querySelector('#dash-start-nemesis')?.addEventListener('click', () => navigate('exam', { autoMode: 'nemesis' }));

  container.querySelectorAll('[data-practice-subject]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigate('exam', { autoMode: 'subject', subjectId: btn.dataset.practiceSubject });
    });
  });

  container.querySelectorAll('[data-read-subject]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigate('notes', { subjectId: btn.dataset.readSubject });
    });
  });
  }

  render();
}
