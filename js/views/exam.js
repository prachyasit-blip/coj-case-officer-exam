import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import {
  getAllQuestions,
  getState,
  getWrongQuestionIds,
  recordQuestionAnswer,
  toggleBookmark,
  saveQuestionNote,
  addExamHistory,
  markDailyCompleted,
  buildProportionalExamQuestions,
  buildDailyDrillQuestions
} from '../storage.js';
import {
  escapeHtml,
  formatSeconds,
  shuffleArray,
  showToast,
  THAI_OPTION_LABELS
} from '../utils.js';

let activeTimerId = null;

function shuffleQuestionOptions(questions) {
  return questions.map(q => {
    const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === q.answerIndex }));
    const mixed = shuffleArray(tagged);
    return {
      ...q,
      options: mixed.map(item => item.text),
      answerIndex: mixed.findIndex(item => item.isCorrect)
    };
  });
}

export function stopExamTimer() {
  if (activeTimerId) {
    clearInterval(activeTimerId);
    activeTimerId = null;
  }
}

export function renderExam(container, { params = {}, navigate }) {
  stopExamTimer();
  const state = getState();
  const allQuestions = getAllQuestions();
  const hardQuestions = allQuestions.filter(q => q.difficulty === 'hard');
  const wrongIds = getWrongQuestionIds();
  const bookmarkedIds = state.bookmarkedQuestions;

  let session = null;

  function renderSetup(prefillSubject = 'all', prefillCount = '30', prefillInstant = false) {
    stopExamTimer();
    container.innerHTML = `
      <div class="stack-md">
        <div class="grid-2">
          <div class="card" style="border-top: 4px solid var(--gold-500);">
            <div class="badge badge-gold" style="margin-bottom:10px;">สัดส่วนจริง ภาค ข. 200 คะแนน (หมวด 1 = 40% / หมวด 2 = 60%)</div>
            <h3 class="card-title" style="margin-bottom:6px;">🏛️ จำลองสนามสอบจริง (Official Proportional Mock)</h3>
            <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px;">
              สุ่มข้อสอบตามสัดส่วนคะแนนจริงเป๊ะ ออกใบผลสอบแยก <strong>หมวด 1 (/80)</strong> + <strong>หมวด 2 (/120)</strong> = <strong>200 คะแนนเต็ม</strong>
            </p>
            <div class="row-wrap">
              <button class="btn btn-gold" id="start-official-50">🏛️ สัดส่วนจริง 50 ข้อ (90 นาที)</button>
              <button class="btn btn-primary btn-sm" id="start-official-100">ชุดใหญ่ 100 ข้อ (180 นาที)</button>
              <button class="btn btn-outline btn-sm" id="start-full-30">สอบเร็ว 30 ข้อ</button>
              <button class="btn btn-outline btn-sm" id="start-full-all">ครบ ${allQuestions.length} ข้อ</button>
            </div>
          </div>

          <div class="card" style="border-top: 4px solid #EA580C;">
            <div class="badge badge-warning" style="margin-bottom:10px;">สำหรับสายลุยเป้า 80%+ & ฝึกสั้นประจำวัน</div>
            <h3 class="card-title" style="margin-bottom:6px;">🔥 เจาะข้อสอบยาก (${hardQuestions.length} ข้อ) & ภารกิจ 10 ข้อ</h3>
            <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px;">
              คัดเฉพาะข้อสอบระดับยาก โจทย์อุทาหรณ์ 2 ชั้น จุดตัดข้อยกเว้นมาตรา หรือทำภารกิจท้าดวลประจำวัน 10 ข้อ
            </p>
            <div class="row-wrap">
              <button class="btn btn-danger" id="start-hard-drill">🔥 ข้อยาก 20 ข้อ (เฉลยทันที)</button>
              <button class="btn btn-gold btn-sm" id="start-daily-10">⚡ ภารกิจ 10 ข้อประจำวัน</button>
              <button class="btn btn-outline btn-sm" id="start-hard-all">ข้อยากทั้งหมด (${hardQuestions.length})</button>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card" style="border-top: 4px solid var(--danger);">
            <div class="badge badge-danger" style="margin-bottom:10px;">แก้จุดอ่อนให้หายขาด</div>
            <h3 class="card-title" style="margin-bottom:6px;">🎯 เก็บตกข้อที่เคยตอบผิด</h3>
            <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px;">
              ดึงเฉพาะข้อที่คุณตอบผิดครั้งล่าสุดมาฝึกทำซ้ำพร้อมเฉลยทันที เพื่ออุดรอยรั่วก่อนเข้าห้องสอบจริง
            </p>
            <button class="btn btn-danger" id="start-wrong-drill" ${wrongIds.length === 0 ? 'disabled' : ''}>
              ${wrongIds.length > 0 ? `ฝึกข้อที่ผิด (${wrongIds.length} ข้อ)` : 'ยังไม่มีข้อผิด — ยอดเยี่ยม!'}
            </button>
          </div>

          <div class="card" style="border-top: 4px solid var(--info);">
            <div class="badge badge-info" style="margin-bottom:10px;">ทบทวนข้อเน้น</div>
            <h3 class="card-title" style="margin-bottom:6px;">⭐ ฝึกเฉพาะข้อที่บุ๊กมาร์กไว้</h3>
            <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px;">
              ทบทวนข้อสอบที่กดดาวบันทึกไว้ว่าออกสอบบ่อย หรือมีจุดหลอกสำคัญที่ต้องจำก่อนวันสอบ
            </p>
            <button class="btn btn-primary" id="start-bookmark-drill" ${bookmarkedIds.length === 0 ? 'disabled' : ''}>
              ${bookmarkedIds.length > 0 ? `ฝึกข้อที่บุ๊กมาร์ก (${bookmarkedIds.length} ข้อ)` : 'ยังไม่มีข้อที่บุ๊กมาร์ก'}
            </button>
          </div>
        </div>

        <!-- Custom Practice Builder -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">⚙️ กำหนดชุดฝึกทำข้อสอบเอง (Practice Mode)</h3>
            <span class="badge">คลังทั้งหมด ${allQuestions.length} ข้อ</span>
          </div>
          <div class="grid-3">
            <div class="form-group">
              <label class="form-label" for="exam-subject-select">เลือกวิชา / กฎหมาย</label>
              <select id="exam-subject-select" class="select">
                <option value="all">ทุกวิชา (คละรวม 7 หมวด)</option>
                ${SUBJECTS.map(s => `<option value="${s.id}" ${prefillSubject === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="exam-count-select">จำนวนข้อสอบ</label>
              <select id="exam-count-select" class="select">
                <option value="10" ${prefillCount === '10' ? 'selected' : ''}>10 ข้อ (ฝึกเร็ว 12 นาที)</option>
                <option value="15" ${prefillCount === '15' ? 'selected' : ''}>15 ข้อ (ครบ 1 วิชาพอดี)</option>
                <option value="30" ${prefillCount === '30' || prefillCount === '20' ? 'selected' : ''}>30 ข้อ (มาตรฐาน 45 นาที)</option>
                <option value="50" ${prefillCount === '50' ? 'selected' : ''}>50 ข้อ (ชุดใหญ่ 75 นาที)</option>
                <option value="all" ${prefillCount === 'all' ? 'selected' : ''}>ทั้งหมดในหมวดที่เลือก</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="exam-feedback-select">รูปแบบการเฉลย</label>
              <select id="exam-feedback-select" class="select">
                <option value="instant" ${prefillInstant ? 'selected' : ''}>เฉลยทันทีหลังตอบแต่ละข้อ (เหมาะสำหรับฝึกจำ)</option>
                <option value="end" ${!prefillInstant ? 'selected' : ''}>เฉลยหลังส่งกระดาษคำตอบ (เหมือนห้องสอบจริง)</option>
              </select>
            </div>
          </div>
          <button class="btn btn-primary btn-lg" id="start-custom-practice">🚀 เริ่มทำข้อสอบตามที่เลือก</button>
        </div>

        <!-- Recent History -->
        ${state.examHistory.length > 0 ? `
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">🕒 ประวัติการสอบล่าสุด</h3>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>รูปแบบ</th>
                    <th>คะแนนที่ได้</th>
                    <th>เปอร์เซ็นต์</th>
                    <th>เวลาที่ใช้</th>
                    <th>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.examHistory.slice(0, 6).map(h => `
                    <tr>
                      <td>${escapeHtml(h.label || h.mode)}</td>
                      <td><strong>${h.correct} / ${h.total} ข้อ</strong></td>
                      <td>${h.percent}%</td>
                      <td>${formatSeconds(h.durationSec || 0)}</td>
                      <td>${h.percent >= 80 ? '<span class="badge badge-success">🏆 ถึงเป้า 80%+</span>' : h.percent >= 60 ? '<span class="badge badge-gold">ผ่าน 60% (ยังไม่ถึง 80%)</span>' : '<span class="badge badge-danger">ต่ำกว่า 60%</span>'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    container.querySelector('#start-official-50')?.addEventListener('click', () => {
      startSession({
        label: 'สอบจำลองสัดส่วนจริง ภาค ข. 200 คะแนน (50 ข้อ: หมวด 1=20 / หมวด 2=30)',
        mode: 'official',
        questions: buildProportionalExamQuestions(50),
        instantFeedback: false,
        timeLimitSec: 90 * 60
      });
    });

    container.querySelector('#start-official-100')?.addEventListener('click', () => {
      startSession({
        label: 'สอบจำลองสัดส่วนจริงชุดใหญ่ ภาค ข. 200 คะแนน (100 ข้อ: หมวด 1=40 / หมวด 2=60)',
        mode: 'official',
        questions: buildProportionalExamQuestions(100),
        instantFeedback: false,
        timeLimitSec: 180 * 60
      });
    });

    container.querySelector('#start-daily-10')?.addEventListener('click', () => {
      startSession({
        label: '⚡ ภารกิจท้าดวล 10 ข้อประจำวัน',
        mode: 'daily',
        questions: buildDailyDrillQuestions(10),
        instantFeedback: true,
        timeLimitSec: 0
      });
    });

    container.querySelector('#start-full-30')?.addEventListener('click', () => {
      startSession({
        label: 'จำลองสนามสอบจริง (30 ข้อ)',
        mode: 'mock',
        questions: shuffleArray(allQuestions).slice(0, Math.min(30, allQuestions.length)),
        instantFeedback: false,
        timeLimitSec: 45 * 60
      });
    });

    container.querySelector('#start-full-all')?.addEventListener('click', () => {
      startSession({
        label: `จำลองสนามสอบชุดเต็ม (${allQuestions.length} ข้อ)`,
        mode: 'mock',
        questions: shuffleArray(allQuestions),
        instantFeedback: false,
        timeLimitSec: Math.round(allQuestions.length * 90)
      });
    });

    container.querySelector('#start-hard-drill')?.addEventListener('click', () => {
      const qs = shuffleArray(hardQuestions).slice(0, Math.min(20, hardQuestions.length));
      startSession({
        label: `เจาะข้อสอบระดับยาก 80%+ (${qs.length} ข้อ)`,
        mode: 'hard',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    });

    container.querySelector('#start-hard-all')?.addEventListener('click', () => {
      const qs = shuffleArray(hardQuestions);
      startSession({
        label: `เจาะข้อสอบระดับยากครบทุกข้อ (${qs.length} ข้อ)`,
        mode: 'hard',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    });

    container.querySelector('#start-wrong-drill')?.addEventListener('click', () => {
      const qs = shuffleArray(allQuestions.filter(q => wrongIds.includes(q.id)));
      if (!qs.length) return;
      startSession({
        label: `เก็บตกข้อที่เคยตอบผิด (${qs.length} ข้อ)`,
        mode: 'wrong',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    });

    container.querySelector('#start-bookmark-drill')?.addEventListener('click', () => {
      const qs = shuffleArray(allQuestions.filter(q => bookmarkedIds.includes(q.id)));
      if (!qs.length) return;
      startSession({
        label: `ฝึกข้อที่บุ๊กมาร์ก (${qs.length} ข้อ)`,
        mode: 'bookmark',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    });

    container.querySelector('#start-custom-practice')?.addEventListener('click', () => {
      const subjectId = container.querySelector('#exam-subject-select').value;
      const countVal = container.querySelector('#exam-count-select').value;
      const instant = container.querySelector('#exam-feedback-select').value === 'instant';
      let pool = subjectId === 'all' ? allQuestions : allQuestions.filter(q => q.subjectId === subjectId);
      pool = shuffleArray(pool);
      if (countVal !== 'all') {
        pool = pool.slice(0, Math.min(Number(countVal), pool.length));
      }
      if (!pool.length) {
        showToast('ยังไม่มีข้อสอบในหมวดที่เลือก');
        return;
      }
      const subName = subjectId === 'all' ? 'คละทุกวิชา' : getSubjectById(subjectId).shortName;
      startSession({
        label: `ฝึกทำ: ${subName} (${pool.length} ข้อ)`,
        mode: 'practice',
        questions: pool,
        instantFeedback: instant,
        timeLimitSec: instant ? 0 : pool.length * 90
      });
    });
  }

  function startSession({ label, mode, questions, instantFeedback, timeLimitSec }) {
    session = {
      label,
      mode,
      questions: shuffleQuestionOptions(questions),
      instantFeedback,
      timeLimitSec,
      remainingSec: timeLimitSec,
      elapsedSec: 0,
      currentIndex: 0,
      answers: {}, // index -> optionIndex
      flagged: new Set(),
      submitted: false
    };

    stopExamTimer();
    activeTimerId = setInterval(() => {
      if (!session || session.submitted) {
        stopExamTimer();
        return;
      }
      session.elapsedSec += 1;
      if (session.timeLimitSec > 0) {
        session.remainingSec -= 1;
        if (session.remainingSec <= 0) {
          session.remainingSec = 0;
          submitExam(true);
          return;
        }
      }
      const timerEl = container.querySelector('#live-exam-timer');
      if (timerEl) {
        const displaySec = session.timeLimitSec > 0 ? session.remainingSec : session.elapsedSec;
        timerEl.textContent = formatSeconds(displaySec);
        if (session.timeLimitSec > 0 && session.remainingSec <= 120) {
          timerEl.classList.add('urgent');
        }
      }
    }, 1000);

    renderActiveQuestion();
  }

  function submitExam(autoTimeout = false) {
    if (!session || session.submitted) return;
    session.submitted = true;
    stopExamTimer();

    let correct = 0;
    session.questions.forEach((q, idx) => {
      const picked = session.answers[idx];
      const isCorrect = picked === q.answerIndex;
      if (isCorrect) correct += 1;
      if (!session.instantFeedback && picked !== undefined) {
        recordQuestionAnswer(q.id, isCorrect);
      }
    });

    const percent = Math.round((correct / session.questions.length) * 100);
    if (session.mode === 'daily') {
      markDailyCompleted();
    }
    addExamHistory({
      label: session.label,
      mode: session.mode,
      total: session.questions.length,
      correct,
      percent,
      durationSec: session.elapsedSec
    });

    if (autoTimeout) {
      showToast('หมดเวลาสอบแล้ว! ระบบส่งกระดาษคำตอบให้อัตโนมัติ');
    } else {
      showToast(`ส่งกระดาษคำตอบแล้ว — ได้ ${correct}/${session.questions.length} ข้อ (${percent}%)`);
    }
    renderResults();
  }

  function renderActiveQuestion() {
    const q = session.questions[session.currentIndex];
    const sub = getSubjectById(q.subjectId);
    const picked = session.answers[session.currentIndex];
    const isAnswered = picked !== undefined;
    const showExplain = session.submitted || (session.instantFeedback && isAnswered);
    const isBookmarked = getState().bookmarkedQuestions.includes(q.id);
    const isFlagged = session.flagged.has(session.currentIndex);
    const savedNote = getState().questionNotes[q.id] || '';
    const answeredCount = Object.keys(session.answers).length;

    const timerSec = session.timeLimitSec > 0 ? session.remainingSec : session.elapsedSec;
    const timerLabel = session.timeLimitSec > 0 ? 'เวลาที่เหลือ' : 'เวลาที่ใช้';

    container.innerHTML = `
      <div>
        <div class="exam-timer-bar">
          <div>
            <div style="font-size:0.82rem; opacity:0.75;">${escapeHtml(session.label)}</div>
            <div style="font-weight:600;">ข้อที่ ${session.currentIndex + 1} / ${session.questions.length} • ตอบแล้ว ${answeredCount} ข้อ</div>
          </div>
          <div class="row-wrap">
            <div class="timer-display" id="live-exam-timer" title="${timerLabel}">⏱️ ${formatSeconds(timerSec)}</div>
            ${!session.submitted
              ? `<button class="btn btn-gold btn-sm" id="btn-submit-exam">ส่งกระดาษคำตอบ</button>`
              : `<button class="btn btn-gold btn-sm" id="btn-back-results">กลับหน้าสรุปคะแนน</button>`}
            <button class="btn btn-outline btn-sm" id="btn-exit-exam" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.25);">ออก</button>
          </div>
        </div>

        <div class="exam-layout">
          <!-- Question Card -->
          <div class="card">
            <div class="row-between">
              <div class="row-wrap" style="gap:8px;">
                <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                <span class="badge">${q.difficulty === 'hard' ? 'ระดับยาก' : q.difficulty === 'easy' ? 'ระดับพื้นฐาน' : 'ระดับกลาง'}</span>
              </div>
              <div class="row-wrap" style="gap:6px;">
                <button class="btn btn-outline btn-sm" id="btn-flag-q">${isFlagged ? '🚩 ปักธงไว้แล้ว' : '🏳️ ปักธงทบทวน'}</button>
                <button class="btn btn-outline btn-sm" id="btn-bookmark-q">${isBookmarked ? '⭐ บุ๊กมาร์กแล้ว' : '☆ บุ๊กมาร์ก'}</button>
              </div>
            </div>

            <div class="question-text">
              ${session.currentIndex + 1}. ${escapeHtml(q.question)}
            </div>

            <div class="options-list">
              ${q.options.map((opt, idx) => {
                let cls = 'option-btn';
                if (showExplain) {
                  if (idx === q.answerIndex) cls += ' correct';
                  else if (idx === picked && picked !== q.answerIndex) cls += ' wrong';
                } else if (idx === picked) {
                  cls += ' selected';
                }
                const disabled = showExplain ? 'disabled' : '';
                return `
                  <button class="${cls}" data-opt-index="${idx}" ${disabled}>
                    <span class="option-letter">${THAI_OPTION_LABELS[idx]}</span>
                    <span>${escapeHtml(opt)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            ${showExplain ? `
              <div class="explanation-box">
                <div class="row-between">
                  <strong>${picked === q.answerIndex ? '✅ ตอบถูกต้อง!' : `❌ เฉลยที่ถูกต้องคือข้อ ${THAI_OPTION_LABELS[q.answerIndex]}.`}</strong>
                  <span class="explanation-citation">📜 ${escapeHtml(q.citation)}</span>
                </div>
                <p>${escapeHtml(q.explanation)}</p>
                ${q.tip ? `<div class="tip-callout">💡 <strong>จุดหลอกที่ออกสอบบ่อย:</strong> ${escapeHtml(q.tip)}</div>` : ''}
                <div style="margin-top:6px;">
                  <label class="form-label" style="font-size:0.84rem;" for="q-personal-note">📝 โน้ตส่วนตัวสำหรับข้อนี้</label>
                  <div class="row-wrap" style="margin-top:4px;">
                    <input id="q-personal-note" class="input" style="flex:1;" value="${escapeHtml(savedNote)}" placeholder="จดหลักจำหรือประเด็นเพิ่มเติมสำหรับข้อนี้...">
                    <button class="btn btn-outline btn-sm" id="btn-save-q-note">บันทึกโน้ต</button>
                  </div>
                </div>
              </div>
            ` : ''}

            <div class="row-between" style="margin-top:22px; padding-top:16px; border-top:1px solid var(--border-color);">
              <button class="btn btn-outline" id="btn-prev-q" ${session.currentIndex === 0 ? 'disabled' : ''}>← ข้อก่อนหน้า</button>
              <div class="row-wrap">
                ${session.currentIndex < session.questions.length - 1
                  ? `<button class="btn btn-primary" id="btn-next-q">ข้อถัดไป →</button>`
                  : !session.submitted
                    ? `<button class="btn btn-gold" id="btn-finish-q">ส่งกระดาษคำตอบ ✓</button>`
                    : `<button class="btn btn-gold" id="btn-back-results-2">ดูสรุปคะแนน</button>`}
              </div>
            </div>
          </div>

          <!-- Answer Sheet Sidebar -->
          <aside class="card">
            <h3 class="card-title">📋 กระดาษคำตอบ</h3>
            <p style="font-size:0.82rem; color:var(--text-muted); margin-top:4px;">คลิกหมายเลขข้อเพื่อข้ามไปทำหรือทบทวนได้ทันที</p>
            <div class="nav-sheet-grid">
              ${session.questions.map((item, idx) => {
                let cls = 'sheet-cell';
                if (idx === session.currentIndex) cls += ' current';
                if (session.flagged.has(idx)) cls += ' flagged';
                const ans = session.answers[idx];
                if (ans !== undefined) {
                  if (session.submitted || session.instantFeedback) {
                    cls += ans === item.answerIndex ? ' correct' : ' wrong';
                  } else {
                    cls += ' answered';
                  }
                }
                return `<button class="${cls}" data-jump-idx="${idx}">${idx + 1}</button>`;
              }).join('')}
            </div>
            <div class="stack-sm" style="margin-top:16px; font-size:0.8rem; color:var(--text-muted);">
              <div>• จุดสีส้มมุมขวา = ปักธงไว้ทบทวน</div>
              <div>• ตอบแล้ว ${answeredCount}/${session.questions.length} ข้อ</div>
            </div>
          </aside>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-opt-index]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosen = Number(btn.dataset.optIndex);
        session.answers[session.currentIndex] = chosen;
        if (session.instantFeedback) {
          recordQuestionAnswer(q.id, chosen === q.answerIndex);
        }
        renderActiveQuestion();
      });
    });

    container.querySelector('#btn-prev-q')?.addEventListener('click', () => {
      if (session.currentIndex > 0) {
        session.currentIndex -= 1;
        renderActiveQuestion();
      }
    });

    container.querySelector('#btn-next-q')?.addEventListener('click', () => {
      if (session.currentIndex < session.questions.length - 1) {
        session.currentIndex += 1;
        renderActiveQuestion();
      }
    });

    container.querySelector('#btn-flag-q')?.addEventListener('click', () => {
      if (session.flagged.has(session.currentIndex)) session.flagged.delete(session.currentIndex);
      else session.flagged.add(session.currentIndex);
      renderActiveQuestion();
    });

    container.querySelector('#btn-bookmark-q')?.addEventListener('click', () => {
      const added = toggleBookmark(q.id);
      showToast(added ? 'เพิ่มเข้าข้อสอบบุ๊กมาร์กแล้ว' : 'นำออกจากบุ๊กมาร์กแล้ว');
      renderActiveQuestion();
    });

    container.querySelector('#btn-save-q-note')?.addEventListener('click', () => {
      const val = container.querySelector('#q-personal-note')?.value || '';
      saveQuestionNote(q.id, val);
      showToast('บันทึกโน้ตสำหรับข้อนี้แล้ว');
    });

    container.querySelectorAll('[data-jump-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        session.currentIndex = Number(btn.dataset.jumpIdx);
        renderActiveQuestion();
      });
    });

    const handleSubmit = () => {
      const unanswered = session.questions.length - Object.keys(session.answers).length;
      if (unanswered > 0 && !confirm(`ยังมีข้อที่ไม่ได้ตอบ ${unanswered} ข้อ ต้องการส่งกระดาษคำตอบเลยหรือไม่?`)) {
        return;
      }
      submitExam(false);
    };

    container.querySelector('#btn-submit-exam')?.addEventListener('click', handleSubmit);
    container.querySelector('#btn-finish-q')?.addEventListener('click', handleSubmit);
    container.querySelector('#btn-back-results')?.addEventListener('click', renderResults);
    container.querySelector('#btn-back-results-2')?.addEventListener('click', renderResults);
    container.querySelector('#btn-exit-exam')?.addEventListener('click', () => {
      if (!session.submitted && !confirm('ออกจากสนามสอบนี้ใช่หรือไม่?')) return;
      renderSetup();
    });
  }

  function renderResults() {
    const total = session.questions.length;
    let correct = 0;
    const bySubject = {};
    const byPart = { part1: { total: 0, correct: 0 }, part2: { total: 0, correct: 0 } };

    session.questions.forEach((q, idx) => {
      const isRight = session.answers[idx] === q.answerIndex;
      if (isRight) correct += 1;
      if (!bySubject[q.subjectId]) bySubject[q.subjectId] = { total: 0, correct: 0 };
      bySubject[q.subjectId].total += 1;
      if (isRight) bySubject[q.subjectId].correct += 1;
      const partId = getSubjectById(q.subjectId).partId;
      byPart[partId].total += 1;
      if (isRight) byPart[partId].correct += 1;
    });

    const p1Score = byPart.part1.total > 0 ? Math.round((byPart.part1.correct / byPart.part1.total) * 80) : null;
    const p2Score = byPart.part2.total > 0 ? Math.round((byPart.part2.correct / byPart.part2.total) * 120) : null;
    const percent = Math.round((correct / total) * 100);
    const est200 = (p1Score !== null && p2Score !== null) ? (p1Score + p2Score) : Math.round((percent / 100) * 200);
    const hit80 = percent >= 80;
    const passed = percent >= 60;

    container.innerHTML = `
      <div class="stack-md">
        <div class="hero-banner">
          <div>
            <div class="hero-badge">${hit80 ? '🏆 สุดยอด! ทะลุเป้าหมาย 80%+ ติดบัญชีต้นๆ!' : passed ? '👍 ผ่านเกณฑ์ 60% แล้ว (เร่งอีกนิดให้ถึง 80%+!)' : '💪 ยังต่ำกว่า 60% — ต้องรีบอุดรอยรั่ว'}</div>
            <h2 class="hero-title">ผลคะแนน: ${correct} / ${total} ข้อ (${percent}%) • ภาค ข. ${est200} / 200 คะแนน</h2>
            <p class="hero-desc">
              ${escapeHtml(session.label)} • ใช้เวลา ${formatSeconds(session.elapsedSec)}
              ${(p1Score !== null && p2Score !== null) ? `<br>🏛️ <strong>หมวดที่ 1:</strong> ${p1Score}/80 คะแนน (${byPart.part1.correct}/${byPart.part1.total} ข้อ) • ⚖️ <strong>หมวดที่ 2:</strong> ${p2Score}/120 คะแนน (${byPart.part2.correct}/${byPart.part2.total} ข้อ)` : ''}
            </p>
          </div>
          <div class="row-wrap">
            <button class="btn btn-gold" id="res-review-all">🔍 ตรวจเฉลยทีละข้อ</button>
            <button class="btn btn-outline" id="res-new-exam" style="background:rgba(255,255,255,0.12); color:#fff; border-color:rgba(255,255,255,0.3);">สอบชุดใหม่</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:14px;">📊 วิเคราะห์คะแนนแยกรายวิชา</h3>
          <div class="stack-sm">
            ${Object.entries(bySubject).map(([sid, data]) => {
              const sub = getSubjectById(sid);
              const pct = Math.round((data.correct / data.total) * 100);
              return `
                <div class="subject-row">
                  <div class="row-between">
                    <strong>${sub.icon} ${escapeHtml(sub.shortName)}</strong>
                    <span class="badge ${pct >= 80 ? 'badge-success' : pct >= 60 ? 'badge-gold' : 'badge-danger'}">${data.correct}/${data.total} ข้อ (${pct}%)</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${pct}%; background:${pct >= 80 ? 'var(--success)' : pct >= 60 ? 'var(--gold-500)' : 'var(--danger)'};"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:14px;">📋 รายละเอียดเฉลยทุกข้อ</h3>
          <div class="stack-sm">
            ${session.questions.map((q, idx) => {
              const picked = session.answers[idx];
              const isRight = picked === q.answerIndex;
              return `
                <div class="subject-row" style="border-left: 4px solid ${isRight ? 'var(--success)' : 'var(--danger)'};">
                  <div class="row-between">
                    <strong>ข้อ ${idx + 1}: ${escapeHtml(q.question)}</strong>
                    <span class="badge ${isRight ? 'badge-success' : 'badge-danger'}">${isRight ? 'ถูก' : 'ผิด'}</span>
                  </div>
                  <div style="font-size:0.9rem; color:var(--text-secondary);">
                    คุณตอบ: <strong>${picked !== undefined ? THAI_OPTION_LABELS[picked] + '. ' + escapeHtml(q.options[picked]) : 'ไม่ได้ตอบ'}</strong>
                    ${!isRight ? `<br>เฉลย: <strong style="color:var(--success);">${THAI_OPTION_LABELS[q.answerIndex]}. ${escapeHtml(q.options[q.answerIndex])}</strong>` : ''}
                  </div>
                  <div style="font-size:0.86rem; color:var(--text-muted);">
                    📜 ${escapeHtml(q.citation)} — ${escapeHtml(q.explanation)}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    container.querySelector('#res-review-all')?.addEventListener('click', () => {
      session.currentIndex = 0;
      renderActiveQuestion();
    });
    container.querySelector('#res-new-exam')?.addEventListener('click', () => renderSetup());
  }

  // Handle deep-linked quick start from dashboard
  if (params.autoMode === 'official50') {
    startSession({
      label: 'สอบจำลองสัดส่วนจริง ภาค ข. 200 คะแนน (50 ข้อ: หมวด 1=20 / หมวด 2=30)',
      mode: 'official',
      questions: buildProportionalExamQuestions(50),
      instantFeedback: false,
      timeLimitSec: 90 * 60
    });
  } else if (params.autoMode === 'daily') {
    startSession({
      label: '⚡ ภารกิจท้าดวล 10 ข้อประจำวัน',
      mode: 'daily',
      questions: buildDailyDrillQuestions(10),
      instantFeedback: true,
      timeLimitSec: 0
    });
  } else if (params.autoMode === 'full') {
    startSession({
      label: 'จำลองสนามสอบจริง (30 ข้อ)',
      mode: 'mock',
      questions: shuffleArray(allQuestions).slice(0, Math.min(30, allQuestions.length)),
      instantFeedback: false,
      timeLimitSec: 45 * 60
    });
  } else if (params.autoMode === 'hard') {
    const qs = shuffleArray(hardQuestions).slice(0, Math.min(20, hardQuestions.length));
    startSession({
      label: `เจาะข้อสอบระดับยาก 80%+ (${qs.length} ข้อ)`,
      mode: 'hard',
      questions: qs,
      instantFeedback: true,
      timeLimitSec: 0
    });
  } else if (params.autoMode === 'wrong') {
    if (wrongIds.length > 0) {
      const qs = shuffleArray(allQuestions.filter(q => wrongIds.includes(q.id)));
      startSession({
        label: `เก็บตกข้อที่เคยตอบผิด (${qs.length} ข้อ)`,
        mode: 'wrong',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    } else {
      showToast('ยังไม่มีข้อที่ตอบผิด ลองทำแบบฝึกหัดก่อนนะครับ');
      renderSetup();
    }
  } else if (params.autoMode === 'subject' && params.subjectId) {
    const pool = shuffleArray(allQuestions.filter(q => q.subjectId === params.subjectId));
    const sub = getSubjectById(params.subjectId);
    if (pool.length > 0) {
      startSession({
        label: `ฝึกทำ: ${sub.shortName} (${pool.length} ข้อ)`,
        mode: 'practice',
        questions: pool,
        instantFeedback: true,
        timeLimitSec: 0
      });
    } else {
      renderSetup(params.subjectId, 'all', true);
    }
  } else {
    renderSetup();
  }
}
