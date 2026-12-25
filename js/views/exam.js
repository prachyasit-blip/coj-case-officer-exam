import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import { RPG_BOSSES } from '../../data/rpgData.js';
import { getSkillValue, playSfx } from '../rpg.js';
import {
  getAllQuestions,
  getState,
  getWrongQuestionIds,
  getDueSrsQuestionIds,
  getNemesisQuestionIds,
  recordQuestionAnswer,
  toggleBookmark,
  saveQuestionNote,
  addExamHistory,
  markDailyCompleted,
  buildProportionalExamQuestions,
  buildCuratedMockSet,
  buildDailyDrillQuestions,
  useRpgInventoryItem,
  recordBossVictory
} from '../storage.js';
import {
  escapeHtml,
  formatSeconds,
  shuffleArray,
  showToast,
  THAI_OPTION_LABELS,
  highlightLegalText,
  renderHighlightLegend,
  wireHighlightLegend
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
  const srsIds = getDueSrsQuestionIds();
  const nemesisIds = getNemesisQuestionIds();
  const bookmarkedIds = state.bookmarkedQuestions;

  let session = null;

  function renderSetup(prefillSubject = 'all', prefillCount = '30', prefillInstant = false) {
    stopExamTimer();
    const getSetBest = (letter) => {
      const tag = `ชุดเก็งสอบจริง Set ${letter}`;
      const hits = (state.examHistory || []).filter(h => (h.label || '').includes(tag));
      if (!hits.length) return null;
      return Math.max(...hits.map(h => h.percent || 0));
    };
    const bestA = getSetBest('A');
    const bestB = getSetBest('B');
    const bestC = getSetBest('C');

    container.innerHTML = `
      <div class="stack-md">
        <!-- Curated 3 Full 100-Q Dress-Rehearsal Mock Sets -->
        <div class="card" style="border-top: 4px solid var(--navy-900); background: linear-gradient(135deg, var(--bg-surface) 0%, var(--gold-100) 100%);">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <div class="badge badge-gold" style="margin-bottom:6px;">🏆 โหมดซ้อมใหญ่ 100 ข้อ 180 นาที (สไตล์สนามสอบจริง ม.ราชภัฏสวนดุสิต)</div>
              <h3 class="card-title">📄 ชุดข้อสอบเก็งสอบจริง 3 ชุดไม่ซ้ำกัน (Set A / B / C = 300 ข้อ) + ชันสูตรกระดาษคำตอบ</h3>
            </div>
          </div>
          <p style="font-size:0.88rem; color:var(--text-secondary); margin-bottom:14px;">
            สัดส่วนเป๊ะ <strong>หมวดที่ 1 = 40 ข้อ (80 คะแนน) + หมวดที่ 2 = 60 ข้อ (120 คะแนน)</strong> พร้อมจับเวลาต่อข้อ, ปุ่มติ๊กความมั่นใจ (มั่นใจ/ลังเล/เดา) และรายงานชันสูตรจุดบอดหลังส่งกระดาษคำตอบ!
          </p>
          <div class="grid-3">
            ${[
              { letter: 'A', title: 'ชุดเก็งสอบจริง Set A', sub: '100 ข้อ (40+60) • 180 นาที', best: bestA },
              { letter: 'B', title: 'ชุดเก็งสอบจริง Set B', sub: '100 ข้อ (40+60) • 180 นาที', best: bestB },
              { letter: 'C', title: 'ชุดเก็งสอบจริง Set C', sub: '100 ข้อ (40+60) • 180 นาที', best: bestC }
            ].map(s => `
              <div class="card" style="padding:14px; background:var(--bg-surface);">
                <div class="row-between" style="margin-bottom:4px;">
                  <strong>📄 ${s.title}</strong>
                  ${s.best !== null ? `<span class="badge ${s.best >= 80 ? 'badge-success' : 'badge-gold'}">สูงสุด ${s.best}%</span>` : `<span class="badge">ยังไม่เคยซ้อม</span>`}
                </div>
                <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:10px;">${s.sub}</div>
                <button class="btn ${s.best !== null ? 'btn-outline' : 'btn-gold'} btn-sm" style="width:100%;" data-start-curated="${s.letter}">
                  ${s.best !== null ? '🔄 ซ้อม Set ' + s.letter + ' อีกรอบ' : '🚀 เริ่มซ้อม Set ' + s.letter}
                </button>
              </div>
            `).join('')}
          </div>
        </div>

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
              <button class="btn btn-primary btn-sm" id="go-boss-arena">👹 ศึกปราบบอส 8 วิชา</button>
              <button class="btn btn-outline btn-sm" id="start-hard-all">ข้อยากทั้งหมด (${hardQuestions.length})</button>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card" style="border-top: 4px solid var(--danger);">
            <div class="badge badge-danger" style="margin-bottom:10px;">แก้จุดอ่อนให้หายขาด + เส้นโค้งการลืม SRS</div>
            <h3 class="card-title" style="margin-bottom:6px;">🎯 เก็บตกข้อผิด & ทบทวน SRS / ข้อปราบเซียน</h3>
            <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px;">
              ดึงข้อที่ถึงรอบทบทวนตามเส้นโค้งการลืม (SRS), ข้อที่ตอบผิดล่าสุด หรือข้อที่ผิดซ้ำ ≥ 2 ครั้งมาซ่อมเฉพาะจุด
            </p>
            <div class="row-wrap" style="gap:8px;">
              <button class="btn btn-primary btn-sm" id="start-srs-drill" ${srsIds.length === 0 ? 'disabled' : ''}>
                🧠 คิวทบทวน SRS (${srsIds.length} ข้อ)
              </button>
              <button class="btn btn-danger btn-sm" id="start-wrong-drill" ${wrongIds.length === 0 ? 'disabled' : ''}>
                ${wrongIds.length > 0 ? `🎯 ข้อที่ผิดล่าสุด (${wrongIds.length})` : 'ไม่มีข้อผิด'}
              </button>
              <button class="btn btn-outline btn-sm" id="start-nemesis-drill" ${nemesisIds.length === 0 ? 'disabled' : ''}>
                💀 ข้อผิดซ้ำ (${nemesisIds.length})
              </button>
            </div>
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
                <option value="all">ทุกวิชา (คละรวม ${SUBJECTS.length} หมวด — ครบ 4 ขา)</option>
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

    container.querySelectorAll('[data-start-curated]').forEach(btn => {
      btn.addEventListener('click', () => {
        const letter = btn.dataset.startCurated;
        const qs = buildCuratedMockSet(letter);
        startSession({
          label: `📄 ชุดเก็งสอบจริง Set ${letter} (100 ข้อ: หมวด 1=40 / หมวด 2=60 • 180 นาที)`,
          mode: 'official',
          questions: qs,
          instantFeedback: false,
          timeLimitSec: 180 * 60
        });
      });
    });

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

    container.querySelector('#go-boss-arena')?.addEventListener('click', () => {
      navigate('rpg', { tab: 'bosses' });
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

    container.querySelector('#start-srs-drill')?.addEventListener('click', () => {
      const qs = allQuestions.filter(q => srsIds.includes(q.id)).slice(0, 25);
      if (!qs.length) return;
      startSession({
        label: `🧠 คิวทบทวนตามเส้นโค้งการลืม SRS (${qs.length} ข้อ)`,
        mode: 'srs',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    });

    container.querySelector('#start-nemesis-drill')?.addEventListener('click', () => {
      const qs = allQuestions.filter(q => nemesisIds.includes(q.id));
      if (!qs.length) return;
      startSession({
        label: `💀 ซ่อมข้อปราบเซียนที่ผิดซ้ำ (${qs.length} ข้อ)`,
        mode: 'nemesis',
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

  function startBossSession(bossId) {
    const boss = RPG_BOSSES.find(b => b.id === bossId) || RPG_BOSSES[0];
    const subPool = allQuestions.filter(q => q.subjectId === boss.subjectId);
    const hardFirst = shuffleArray(subPool.filter(q => q.difficulty === 'hard'));
    const medPool = shuffleArray(subPool.filter(q => q.difficulty === 'medium'));
    const easyPool = shuffleArray(subPool.filter(q => q.difficulty === 'easy'));
    const picked = [...hardFirst, ...medPool, ...easyPool].slice(0, boss.questionCount);
    startSession({
      label: `👹 ศึกปราบบอส: ${boss.name}`,
      mode: 'boss',
      boss,
      questions: shuffleArray(picked),
      instantFeedback: true,
      timeLimitSec: 0
    });
  }

  function startSession({ label, mode, boss = null, questions, instantFeedback, timeLimitSec }) {
    const rpg = getState().rpg || {};
    const skillsAllowed = mode !== 'official' && mode !== 'mock';
    session = {
      label,
      mode,
      boss,
      questions: shuffleQuestionOptions(questions),
      instantFeedback,
      timeLimitSec,
      remainingSec: timeLimitSec,
      elapsedSec: 0,
      currentIndex: 0,
      answers: {}, // index -> optionIndex
      confidence: {}, // index -> 'sure' | 'unsure' | 'guess'
      timeSpentByQ: {}, // index -> seconds spent on this question
      flagged: new Set(),
      submitted: false,
      skillsAllowed,
      skillCharges: {
        fiftyFifty: skillsAllowed ? getSkillValue(rpg, 'fiftyFifty') : 0,
        lawVision: skillsAllowed ? getSkillValue(rpg, 'lawVision') : 0,
        comboShield: skillsAllowed ? getSkillValue(rpg, 'comboShield') : 0
      },
      eliminatedByQ: {}, // qIndex -> Set of eliminated option indexes
      visionByQ: {},     // qIndex -> true
      bossState: boss ? {
        maxHp: questions.length,
        hp: questions.length,
        playerMaxHp: boss.playerHp || 3,
        playerHp: boss.playerHp || 3,
        lastEvent: boss.taunt,
        lastEventType: 'idle',
        outcome: null // 'victory' | 'defeat'
      } : null
    };

    stopExamTimer();
    activeTimerId = setInterval(() => {
      if (!session || session.submitted) {
        stopExamTimer();
        return;
      }
      session.elapsedSec += 1;
      session.timeSpentByQ[session.currentIndex] = (session.timeSpentByQ[session.currentIndex] || 0) + 1;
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
        recordQuestionAnswer(q.id, isCorrect, { difficulty: q.difficulty, silent: true });
      }
    });

    const percent = Math.round((correct / session.questions.length) * 100);
    if (session.mode === 'daily') {
      markDailyCompleted();
    }
    if (session.mode === 'boss' && session.bossState) {
      if (session.bossState.playerHp > 0 && session.bossState.hp <= 0) {
        session.bossState.outcome = 'victory';
        recordBossVictory(session.boss.id, session.bossState.playerHp);
      } else if (session.bossState.playerHp <= 0) {
        session.bossState.outcome = 'defeat';
      } else {
        // Survived all questions without losing all hearts!
        session.bossState.outcome = percent >= 60 ? 'victory' : 'defeat';
        if (session.bossState.outcome === 'victory') {
          recordBossVictory(session.boss.id, session.bossState.playerHp);
        }
      }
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

    const curRpg = getState().rpg || {};
    const curCombo = curRpg.currentCombo || 0;
    const eliminatedSet = session.eliminatedByQ[session.currentIndex] || new Set();
    const visionShown = !!session.visionByQ[session.currentIndex];
    const inv5050 = curRpg.inventory?.['item-5050'] || 0;
    const invPotion = curRpg.inventory?.['item-potion'] || 0;
    const invXp2x = curRpg.inventory?.['item-xp2x'] || 0;
    const total5050Avail = session.skillCharges.fiftyFifty + inv5050;

    const timerSec = session.timeLimitSec > 0 ? session.remainingSec : session.elapsedSec;
    const timerLabel = session.timeLimitSec > 0 ? 'เวลาที่เหลือ' : 'เวลาที่ใช้';

    const bossHudHtml = session.boss && session.bossState ? (() => {
      const bs = session.bossState;
      const bossPct = Math.max(0, Math.round((bs.hp / bs.maxHp) * 100));
      const hearts = Array.from({ length: bs.playerMaxHp }, (_, i) => i < bs.playerHp ? '❤️' : '🖤').join('');
      return `
        <div class="boss-hud-card ${bs.lastEventType === 'hit' ? 'boss-hit' : bs.lastEventType === 'damage' ? 'player-hurt' : ''}">
          <div class="boss-hud-top">
            <div style="display:flex; align-items:center; gap:12px;">
              <div class="rpg-boss-avatar" style="background:rgba(255,255,255,0.14); border-color:${session.boss.color};">${session.boss.icon}</div>
              <div>
                <div style="font-size:0.78rem; color:#FDE68A; font-weight:700;">👹 BOSS BATTLE ARENA</div>
                <strong style="font-size:1.05rem;">${escapeHtml(session.boss.name)}</strong>
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.78rem; opacity:0.85;">พลังชีวิตของคุณ</div>
              <div style="font-size:1.15rem; letter-spacing:2px;">${hearts}</div>
              ${!session.submitted && bs.playerHp < bs.playerMaxHp && invPotion > 0
                ? `<button class="btn btn-gold btn-sm" id="btn-use-potion" style="margin-top:4px;">🧪 ดื่มฟื้น +1 HP (เหลือ ${invPotion})</button>`
                : ''}
            </div>
          </div>
          <div style="margin-top:10px;">
            <div class="row-between" style="font-size:0.82rem; margin-bottom:4px;">
              <span>🩸 เลือดบอส (Boss HP)</span>
              <strong>${bs.hp} / ${bs.maxHp}</strong>
            </div>
            <div class="progress-track" style="height:10px; background:rgba(255,255,255,0.18);">
              <div class="progress-fill" style="width:${bossPct}%; background:linear-gradient(90deg, #EF4444, #F97316);"></div>
            </div>
          </div>
          <div class="boss-event-log">${escapeHtml(bs.lastEvent)}</div>
        </div>
      `;
    })() : '';

    const skillsBarHtml = session.skillsAllowed && !session.submitted ? `
      <div class="rpg-skill-bar">
        <div class="row-wrap" style="gap:8px; align-items:center;">
          <span style="font-size:0.82rem; font-weight:700; color:var(--text-secondary);">⚡ สกิลสนามฝึก:</span>
          <button class="btn btn-outline btn-sm" id="btn-skill-5050" ${isAnswered || eliminatedSet.size > 0 || total5050Avail <= 0 ? 'disabled' : ''}>
            ✂️ ตัดช้อยส์ 50/50 (${total5050Avail})
          </button>
          <button class="btn btn-outline btn-sm" id="btn-skill-vision" ${isAnswered || visionShown || session.skillCharges.lawVision <= 0 ? 'disabled' : ''}>
            📜 เนตรตัวบท (${session.skillCharges.lawVision})
          </button>
          <span class="badge ${session.skillCharges.comboShield > 0 ? 'badge-info' : ''}" title="ทำงานอัตโนมัติเมื่อตอบผิด">
            🛡️ โล่กันคอมโบ: ${session.skillCharges.comboShield}
          </span>
          ${invXp2x > 0 && !(curRpg.xp2xRemaining > 0)
            ? `<button class="btn btn-gold btn-sm" id="btn-skill-xp2x">⚡ ดื่ม XP x2 (${invXp2x})</button>`
            : ''}
          ${curRpg.xp2xRemaining > 0
            ? `<span class="badge badge-gold">⚡ XP x2 (เหลือ ${curRpg.xp2xRemaining} ข้อ)</span>`
            : ''}
        </div>
        ${curCombo >= 2 ? `<span class="badge badge-danger rpg-combo-pill">🔥 ${curCombo} COMBO!</span>` : ''}
      </div>
    ` : (!session.skillsAllowed && !session.submitted ? `
      <div class="rpg-skill-bar" style="opacity:0.82;">
        <span style="font-size:0.82rem; color:var(--text-muted);">🏛️ โหมดสอบจำลองจริง: ปิดสกิลตัวช่วยเพื่อวัดคะแนน ภาค ข. 200 คะแนนแท้จริง (ยังได้ XP & เหรียญปกติเมื่อส่งกระดาษคำตอบ!)</span>
      </div>
    ` : '');

    container.innerHTML = `
      <div>
        ${bossHudHtml}
        <div class="exam-timer-bar">
          <div>
            <div style="font-size:0.82rem; opacity:0.75;">${escapeHtml(session.label)}</div>
            <div style="font-weight:600;">ข้อที่ ${session.currentIndex + 1} / ${session.questions.length} • ตอบแล้ว ${answeredCount} ข้อ</div>
          </div>
          <div class="row-wrap">
            ${curCombo >= 2 ? `<span class="badge" style="background:#EA580C; color:#fff;">🔥 ${curCombo} COMBO</span>` : ''}
            <div class="timer-display" id="live-exam-timer" title="${timerLabel}">⏱️ ${formatSeconds(timerSec)}</div>
            ${!session.submitted
              ? `<button class="btn btn-gold btn-sm" id="btn-submit-exam">ส่งกระดาษคำตอบ</button>`
              : `<button class="btn btn-gold btn-sm" id="btn-back-results">กลับหน้าสรุปคะแนน</button>`}
            <button class="btn btn-outline btn-sm" id="btn-exit-exam" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.25);">ออก</button>
          </div>
        </div>
        ${skillsBarHtml}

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

            ${visionShown && !showExplain ? `
              <div class="tip-callout" style="margin-bottom:14px; border-left:4px solid var(--gold-500);">
                📜 <strong>เนตรตัวบท (คำใบ้):</strong> อ้างอิง ${escapeHtml(q.citation)}
              </div>
            ` : ''}

            <div class="options-list">
              ${q.options.map((opt, idx) => {
                const isEliminated = eliminatedSet.has(idx) && !showExplain;
                let cls = 'option-btn';
                if (isEliminated) cls += ' eliminated';
                if (showExplain) {
                  if (idx === q.answerIndex) cls += ' correct';
                  else if (idx === picked && picked !== q.answerIndex) cls += ' wrong';
                } else if (idx === picked) {
                  cls += ' selected';
                }
                const disabled = showExplain || isEliminated ? 'disabled' : '';
                return `
                  <button class="${cls}" data-opt-index="${idx}" ${disabled}>
                    <span class="option-letter">${THAI_OPTION_LABELS[idx]}</span>
                    <span>${escapeHtml(opt)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            ${!session.submitted ? `
              <div class="confidence-bar">
                <span style="font-size:0.8rem; color:var(--text-muted); font-weight:600;">ระดับความมั่นใจข้อนี้ (ใช้ชันสูตรหลังส่ง):</span>
                <div class="row-wrap" style="gap:6px;">
                  ${[
                    { k: 'sure', label: '💪 มั่นใจชัวร์' },
                    { k: 'unsure', label: '🤔 ลังเล 2 ช้อยส์' },
                    { k: 'guess', label: '🎲 เดา' }
                  ].map(c => `
                    <button type="button" class="pill ${session.confidence[session.currentIndex] === c.k ? 'active' : ''}" data-conf-val="${c.k}" style="padding:4px 10px; font-size:0.78rem;">
                      ${c.label}
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${showExplain ? `
              <div class="explanation-box">
                <div class="row-between">
                  <strong>${picked === q.answerIndex ? '✅ ตอบถูกต้อง!' : `❌ เฉลยที่ถูกต้องคือข้อ ${THAI_OPTION_LABELS[q.answerIndex]}.`}</strong>
                  <span class="explanation-citation">📜 ${escapeHtml(q.citation)}</span>
                </div>
                <p>${highlightLegalText(q.explanation)}</p>
                ${q.tip ? `<div class="tip-callout">💡 <strong>จุดหลอกที่ออกสอบบ่อย:</strong> ${highlightLegalText(q.tip)}</div>` : ''}
                ${renderHighlightLegend(true)}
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

    container.querySelector('#btn-skill-5050')?.addEventListener('click', () => {
      if (isAnswered || eliminatedSet.size > 0) return;
      if (session.skillCharges.fiftyFifty > 0) {
        session.skillCharges.fiftyFifty -= 1;
        playSfx('skill', getState().rpg?.sfxEnabled !== false);
      } else if (useRpgInventoryItem('item-5050')) {
        // Consumed emergency ticket from inventory
      } else {
        return;
      }
      const wrongIdxs = shuffleArray([0, 1, 2, 3].filter(i => i !== q.answerIndex)).slice(0, 2);
      session.eliminatedByQ[session.currentIndex] = new Set(wrongIdxs);
      showToast('✂️ ตัดช้อยส์ลวงออก 2 ข้อแล้ว!');
      renderActiveQuestion();
    });

    container.querySelector('#btn-skill-vision')?.addEventListener('click', () => {
      if (isAnswered || visionShown || session.skillCharges.lawVision <= 0) return;
      session.skillCharges.lawVision -= 1;
      session.visionByQ[session.currentIndex] = true;
      playSfx('skill', getState().rpg?.sfxEnabled !== false);
      showToast('📜 เปิดเนตรตัวบท! แสดงมาตราอ้างอิงแล้ว');
      renderActiveQuestion();
    });

    container.querySelector('#btn-skill-xp2x')?.addEventListener('click', () => {
      if (useRpgInventoryItem('item-xp2x')) {
        renderActiveQuestion();
      }
    });

    container.querySelector('#btn-use-potion')?.addEventListener('click', () => {
      if (!session.bossState || session.bossState.playerHp >= session.bossState.playerMaxHp) return;
      if (useRpgInventoryItem('item-potion')) {
        session.bossState.playerHp = Math.min(session.bossState.playerMaxHp, session.bossState.playerHp + 1);
        session.bossState.lastEvent = '🧪 ดื่มน้ำยาฟื้นพลังใจ! ฟื้นหัวใจ +1 ดวงแล้ว!';
        session.bossState.lastEventType = 'idle';
        showToast('🧪 ฟื้นพลังใจ +1 ❤️ แล้ว!');
        renderActiveQuestion();
      }
    });

    container.querySelectorAll('[data-conf-val]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.confVal;
        if (session.confidence[session.currentIndex] === val) {
          delete session.confidence[session.currentIndex];
        } else {
          session.confidence[session.currentIndex] = val;
        }
        renderActiveQuestion();
      });
    });

    container.querySelectorAll('[data-opt-index]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosen = Number(btn.dataset.optIndex);
        session.answers[session.currentIndex] = chosen;
        if (session.instantFeedback) {
          const isCorrect = chosen === q.answerIndex;
          let shielded = false;
          if (!isCorrect && session.skillsAllowed && session.skillCharges.comboShield > 0) {
            session.skillCharges.comboShield -= 1;
            shielded = true;
            showToast('🛡️ โล่กันคอมโบทำงาน! รักษาคอมโบและบล็อกดาเมจไว้ได้!');
          }
          recordQuestionAnswer(q.id, isCorrect, { difficulty: q.difficulty, shielded });

          if (session.bossState) {
            const bs = session.bossState;
            const comboNow = getState().rpg?.currentCombo || 0;
            if (isCorrect) {
              const dmg = comboNow >= 3 ? 2 : 1;
              bs.hp = Math.max(0, bs.hp - dmg);
              bs.lastEventType = 'hit';
              bs.lastEvent = dmg >= 2
                ? `💥 CRITICAL HIT!! คอมโบ ${comboNow} ซัดเลือดบอสลด -${dmg}!`
                : `⚔️ โจมตีเข้าเป้า! เลือดบอสลด -1 (เหลือ ${bs.hp}/${bs.maxHp})`;
              if (bs.hp <= 0) {
                submitExam(false);
                return;
              }
            } else if (shielded) {
              bs.lastEventType = 'idle';
              bs.lastEvent = '🛡️ โล่กันคอมโบช่วยบล็อกการสวนกลับของบอสไว้ได้ ไม่เสียหัวใจ!';
            } else {
              bs.playerHp = Math.max(0, bs.playerHp - 1);
              bs.lastEventType = 'damage';
              bs.lastEvent = `👹 ${session.boss.name} โจมตีสวนกลับ! เสียหัวใจ 1 ดวง (เหลือ ${bs.playerHp}/${bs.playerMaxHp} ❤️)`;
              if (bs.playerHp <= 0) {
                submitExam(false);
                return;
              }
            }
          }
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

    wireHighlightLegend(container, () => renderActiveQuestion());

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

    // Forensic Autopsy Calculations
    const avgSecPerQ = total > 0 ? Math.round((session.elapsedSec || 0) / total) : 0;
    const slowQs = [];
    const blindSpots = []; // confident 'sure' but got it WRONG!
    const confStats = {
      sure: { right: 0, wrong: 0 },
      unsure: { right: 0, wrong: 0 },
      guess: { right: 0, wrong: 0 }
    };
    session.questions.forEach((q, idx) => {
      const isRight = session.answers[idx] === q.answerIndex;
      const sec = session.timeSpentByQ?.[idx] || 0;
      if (sec >= 120) slowQs.push({ idx, sec, q });
      const c = session.confidence?.[idx];
      if (c && confStats[c]) {
        if (isRight) confStats[c].right += 1;
        else confStats[c].wrong += 1;
        if (c === 'sure' && !isRight) blindSpots.push({ idx, q });
      }
    });
    const rankForecast = est200 >= 170
      ? '💎 ระดับท็อป 1% — มีโอกาสสูงมากที่จะขึ้นบัญชีลำดับต้นๆ และบรรจุรอบแรก!'
      : est200 >= 160
        ? '🏆 ถึงเป้าหมาย 80%+ แล้ว! รักษาจังหวะและเก็บจุดบอดให้ทะลุ 170+/200!'
        : est200 >= 120
          ? '👍 ผ่านเกณฑ์ 60% แล้ว แต่ต้องอุดรอยรั่วในหมวดที่ต่ำกว่า 80% ให้แน่นขึ้น'
          : '💪 ยังต่ำกว่าเกณฑ์ 60% — แนะนำกลับไปอ่านสรุปไฮไลท์สีและลุยคิว SRS ทันที';

    const totalConfTagged = confStats.sure.right + confStats.sure.wrong + confStats.unsure.right + confStats.unsure.wrong + confStats.guess.right + confStats.guess.wrong;

    const bossOutcomeHtml = session.boss && session.bossState ? `
      <div class="card" style="border-left:5px solid ${session.bossState.outcome === 'victory' ? 'var(--success)' : 'var(--danger)'}; background:${session.bossState.outcome === 'victory' ? 'var(--success-bg)' : 'var(--danger-bg)'};">
        <div class="row-between">
          <div>
            <h3 class="card-title" style="font-size:1.2rem;">
              ${session.bossState.outcome === 'victory'
                ? `👑 ชัยชนะเด็ดขาด! ปราบ ${escapeHtml(session.boss.name)} สำเร็จแล้ว!`
                : `💀 พ่ายแพ้ต่อ ${escapeHtml(session.boss.name)} — หัวใจหมดก่อนปราบบอส!`}
            </h3>
            <p style="font-size:0.92rem; margin-top:6px;">
              ${escapeHtml(session.bossState.outcome === 'victory' ? session.boss.defeatQuote : session.boss.taunt)}
            </p>
          </div>
          <div class="row-wrap" style="gap:8px;">
            <button class="btn btn-danger btn-sm" id="res-retry-boss">🔄 ท้าดวลบอสอีกรอบ</button>
            <button class="btn btn-gold btn-sm" id="res-go-rpg-bosses">👹 กลับสู่ Boss Arena</button>
          </div>
        </div>
      </div>
    ` : '';

    container.innerHTML = `
      <div class="stack-md">
        ${bossOutcomeHtml}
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

        <div class="card" style="border-left:4px solid #7C3AED;">
          <div class="row-between" style="margin-bottom:10px;">
            <h3 class="card-title">🩺 รายงานชันสูตรกระดาษคำตอบ (Forensic Exam Autopsy)</h3>
            <span class="badge badge-gold">เฉลี่ย ${avgSecPerQ} วินาที/ข้อ (เกณฑ์ 100 ข้อ/3 ชม. = 108 วิ/ข้อ)</span>
          </div>
          <div class="tip-callout" style="margin-bottom:12px;">🎯 <strong>ประเมินโอกาสสอบติดจากคะแนนชุดนี้:</strong> ${rankForecast}</div>
          <div class="grid-3" style="gap:10px;">
            <div class="subject-row">
              <strong>⏱️ การบริหารเวลา</strong>
              <div style="font-size:0.86rem; color:var(--text-secondary);">
                ใช้เวลารวม ${formatSeconds(session.elapsedSec)} • เฉลี่ย <strong>${avgSecPerQ} วิ/ข้อ</strong>
                ${slowQs.length > 0 ? `<br><span style="color:var(--danger);">⚠️ มี ${slowQs.length} ข้อที่ใช้เวลาเกิน 2 นาที (ข้อ ${slowQs.map(x => x.idx + 1).join(', ')})</span>` : '<br><span style="color:var(--success);">✅ ไม่มีข้อใดจมเวลาเกิน 2 นาที!</span>'}
              </div>
            </div>
            <div class="subject-row">
              <strong>🚨 จุดบอดอันตราย (มั่นใจแต่ผิด)</strong>
              <div style="font-size:0.86rem; color:var(--text-secondary);">
                ${totalConfTagged === 0
                  ? 'รอบหน้าลองกดปุ่ม "มั่นใจ/ลังเล/เดา" เพื่อตรวจหาจุดบอดที่เข้าใจผิด!'
                  : blindSpots.length > 0
                    ? `<span style="color:var(--danger); font-weight:700;">พบ ${blindSpots.length} ข้อที่คุณมั่นใจชัวร์แต่ตอบผิด!</span> (ข้อ ${blindSpots.map(x => x.idx + 1).join(', ')}) — ต้องรีบอ่านเฉลยด่วน!`
                    : '<span style="color:var(--success);">✅ เยี่ยมมาก! ข้อที่คุณมั่นใจชัวร์ตอบถูก 100%</span>'}
              </div>
            </div>
            <div class="subject-row">
              <strong>🎲 สรุปตามความมั่นใจ</strong>
              <div style="font-size:0.84rem; color:var(--text-secondary);">
                💪 มั่นใจ: ถูก ${confStats.sure.right}/${confStats.sure.right + confStats.sure.wrong}<br>
                🤔 ลังเล: ถูก ${confStats.unsure.right}/${confStats.unsure.right + confStats.unsure.wrong} • 🎲 เดา: ถูก ${confStats.guess.right}/${confStats.guess.right + confStats.guess.wrong}
              </div>
            </div>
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
                    📜 ${escapeHtml(q.citation)} — ${highlightLegalText(q.explanation)}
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
    container.querySelector('#res-retry-boss')?.addEventListener('click', () => {
      if (session.boss) startBossSession(session.boss.id);
    });
    container.querySelector('#res-go-rpg-bosses')?.addEventListener('click', () => {
      navigate('rpg', { tab: 'bosses' });
    });
  }

  // Handle deep-linked quick start from dashboard or RPG Boss Arena
  if (params.autoMode === 'boss' && params.bossId) {
    startBossSession(params.bossId);
  } else if (params.autoMode === 'srs') {
    const qs = allQuestions.filter(q => srsIds.includes(q.id)).slice(0, 25);
    if (qs.length > 0) {
      startSession({
        label: `🧠 คิวทบทวนตามเส้นโค้งการลืม SRS (${qs.length} ข้อ)`,
        mode: 'srs',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    } else {
      showToast('เยี่ยมมาก! ไม่มีข้อสอบค้างในคิวทบทวน SRS วันนี้แล้ว');
      renderSetup();
    }
  } else if (params.autoMode === 'nemesis') {
    const qs = allQuestions.filter(q => nemesisIds.includes(q.id));
    if (qs.length > 0) {
      startSession({
        label: `💀 ซ่อมข้อปราบเซียนที่ผิดซ้ำ (${qs.length} ข้อ)`,
        mode: 'nemesis',
        questions: qs,
        instantFeedback: true,
        timeLimitSec: 0
      });
    } else {
      showToast('ยังไม่มีข้อที่ตอบผิดซ้ำ ≥ 2 ครั้ง!');
      renderSetup();
    }
  } else if (params.autoMode === 'curatedA' || params.autoMode === 'curatedB' || params.autoMode === 'curatedC') {
    const letter = params.autoMode.slice(-1);
    startSession({
      label: `📄 ชุดเก็งสอบจริง Set ${letter} (100 ข้อ: หมวด 1=40 / หมวด 2=60 • 180 นาที)`,
      mode: 'official',
      questions: buildCuratedMockSet(letter),
      instantFeedback: false,
      timeLimitSec: 180 * 60
    });
  } else if (params.autoMode === 'official100') {
    startSession({
      label: 'สอบจำลองสัดส่วนจริงชุดใหญ่ ภาค ข. 200 คะแนน (100 ข้อ: หมวด 1=40 / หมวด 2=60)',
      mode: 'official',
      questions: buildProportionalExamQuestions(100),
      instantFeedback: false,
      timeLimitSec: 180 * 60
    });
  } else if (params.autoMode === 'official50') {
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
