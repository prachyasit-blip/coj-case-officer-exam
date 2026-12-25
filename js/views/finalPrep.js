import { CONFUSABLE_PAIRS } from '../../data/confusablePairs.js';
import { INTERVIEW_QUESTIONS } from '../../data/interviewPartC.js';
import { KEY_NUMBERS } from '../../data/summaries.js';
import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import {
  getAllQuestions,
  getState,
  getNemesisQuestionIds,
  getWrongQuestionIds,
  awardRpgReward
} from '../storage.js';
import { playSfx } from '../rpg.js';
import {
  escapeHtml,
  formatSeconds,
  shuffleArray,
  showToast,
  highlightLegalText,
  renderHighlightLegend,
  wireHighlightLegend
} from '../utils.js';

let interviewTimerId = null;

export function stopFinalPrepTimers() {
  if (interviewTimerId) {
    clearInterval(interviewTimerId);
    interviewTimerId = null;
  }
}

const INTERVIEW_CATEGORIES = [
  'แรงจูงใจ & ตัวตน',
  'บทบาทหน้างาน & การไกล่เกลี่ย',
  'นโยบาย ปธ.ศาลฎีกา 2569 & ศาลดิจิทัล',
  'จริยธรรม & สถานการณ์กดดัน',
  'ความรู้กฎหมายประยุกต์เฉพาะหน้า'
];

const CRAM_UPDATES_2570 = [
  {
    badge: 'อัปเดต ปธ.ศาลฎีกา 2569–2570',
    text: 'คนที่ 52 (1 ต.ค. 69): นายวีระพงศ์ สุดาวงศ์ — "องค์กรที่พร้อมรับความท้าทาย เพื่อความยุติธรรมสำหรับทุกคน" (3 เสาหลัก + Therapeutic Justice) | คำแนะนำคดีทุจริตฯ 10 ธ.ค. 69 มี 15 ข้อ (สอดคล้อง รธน. ม.63)'
  },
  {
    badge: 'ป.พ.พ. แก้ใหม่ (2564 & 2568)',
    text: 'ดอกเบี้ย ม.7 = 3% / ผิดนัด ม.224 = 5% / ม.224/1 คิดเฉพาะงวดที่ผิดนัด (ฝ่าฝืน=โมฆะ) • กฎหมายสมรสเท่าเทียม ฉบับที่ 24 (มีผล 23 ม.ค. 68): คู่สมรส/บุคคลสองคน อายุหมั้น-สมรส 18 ปีบริบูรณ์ (แต่บรรลุนิติภาวะยัง 20 ปี!)'
  },
  {
    badge: 'พ.ร.บ.ศาลแขวง 2499 & ป.วิ.อ.',
    text: 'ศาลแขวง: จับตัวนำส่งศาลใน 48 ชม. • ผัดฟ้องคราวละไม่เกิน 6 วัน ไม่เกิน 5 ครั้ง รวมไม่เกิน 30 วัน (คราว 4–5 ต้องไต่สวน) • ฟ้องด้วยวาจาได้เมื่อจำเลยรับสารภาพ (ม.20) • พ้นกำหนดต้องขออนุญาต อสส. (ม.9)'
  },
  {
    badge: 'พ.ร.บ.ละเมิดเจ้าหน้าที่ 2539',
    text: 'ทำละเมิดในหน้าที่ (ม.5): ฟ้องหน่วยงานของรัฐ ห้ามฟ้องตัวเจ้าหน้าที่โดยตรง! • รัฐไล่เบี้ยเจ้าหน้าที่ได้เฉพาะจงใจหรือประมาทเลินเล่ออย่างร้ายแรง (ม.8) และห้ามนำหลักลูกหนี้ร่วมมาใช้ • อายุความไล่เบี้ย 1 ปี/2 ปี (ม.9–10)'
  },
  {
    badge: 'งานหน้างานเจ้าพนักงานคดี (EM / ศาลชำนัญพิเศษ / e-Court)',
    text: 'ประเมินความเสี่ยงปล่อยชั่วคราว (Risk Assessment) + กำไล EM ลดการวางหลักทรัพย์ • ผิดสัญญาประกันปรับนายประกันตาม ป.วิ.อ. ม.119 • ศาลชำนัญพิเศษ 5 ศาล (แรงงาน/ภาษี/IP&IT/ล้มละลาย 1M-2M-ฟื้นฟู 10M/เยาวชน ≤15-18 ปี) อุทธรณ์ต่อศาลอุทธรณ์คดีชำนัญพิเศษ • แชทไลน์/สลิปใช้เป็นหลักฐานได้ตาม พ.ร.บ.ธุรกรรมอิเล็กทรอนิกส์'
  }
];

const CRAM_TOP_TRAPS = [
  '❌ ประธาน ก.ศ. คือประธานศาลฎีกา → ✅ ที่ถูกคือ "ประธานศาลอุทธรณ์" (ปธ.ศาลฎีกาเป็นประธาน ก.ต. และ ก.บ.ศ.)',
  '❌ คดีโทษไม่เกิน 3 ปี ผู้พิพากษาคนเดียวลงโทษจำคุก 1 ปีได้ → ✅ ไม่ได้! คนเดียวลงโทษเกิน 6 เดือน หรือปรับเกิน 10,000 บาทไม่ได้ (ม.25(5))',
  '❌ สินค้าไม่ปลอดภัยค่าเสียหายเชิงลงโทษสั่งได้ 5 เท่า → ✅ ไม่ใช่! สินค้าไม่ปลอดภัย ม.11 สูงสุด 2 เท่าเท่านั้น (5 เท่าเมื่อ ≤50,000 มีเฉพาะ พ.ร.บ.วิ.ผู้บริโภค ม.42!)',
  '❌ ข้อสัญญาไม่เป็นธรรมตกเป็นโมฆะทั้งฉบับ → ✅ ไม่โมฆะ! ให้มีผลบังคับเท่าที่เป็นธรรม ม.4 (เว้นแต่ยกเว้นความรับผิดชีวิตร่างกาย ม.8 ว.1 = อ้างไม่ได้เลย!)',
  '❌ คิดดอกเบี้ยเงินกู้เกิน 15% ศาลลดเหลือ 15% → ✅ ผิด! ข้อตกลงดอกเบี้ยตกเป็นโมฆะทั้งหมด (แต่เจ้าหนี้ยังเรียกคืนเงินต้นได้ ม.654)',
  '❌ เช่าอสังหาฯ เกิน 3 ปีไม่จดทะเบียนตกเป็นโมฆะ → ✅ ไม่โมฆะ! แต่ฟ้องร้องบังคับคดีได้เพียง 3 ปี (ม.538) ส่วนเช่าซื้อไม่ทำหนังสือ = โมฆะ (ม.572)!',
  '❌ พ่อแม่ถูกบุตรตัดสิทธิรับมรดก → ✅ ผิด! ม.1630 ว.2 บิดามารดาไม่ถูกผู้สืบสันดานตัดสิทธิ ได้ส่วนแบ่งเสมือนบุตรอีก 1 คน',
  '❌ คดีทุจริตฯ จำเลยหนีให้ทนายยื่นอุทธรณ์แทนได้ → ✅ ไม่ได้! จำเลยต้องมาแสดงตนต่อเจ้าพนักงานศาลขณะยื่นอุทธรณ์/ฎีกา และระหว่างหนีไม่นับอายุความ (ม.13)',
  '❌ ปิดหมาย 15 วันนับตั้งแต่วันปิดหมายเลย → ✅ นับระยะเวลา ม.193/3 ไม่นับวันแรก และหากวันสุดท้ายตรงวันหยุดราชการให้เลื่อนเป็นวันเริ่มทำงานใหม่ถัดไป (ม.193/8)!',
  '❌ ที่ดิน น.ส.3 ครอบครองปรปักษ์ 10 ปีได้กรรมสิทธิ์ → ✅ ไม่ได้! ครอบครองปรปักษ์ ม.1382 ใช้เฉพาะที่ดินมีโฉนด (น.ส.3 มีแค่สิทธิครอบครอง แย่งการครอบครองใน 1 ปี ม.1375!)'
];

export function renderFinalPrep(container, { params = {}, navigate }) {
  stopFinalPrepTimers();
  let activeTab = params.tab || 'cram'; // cram | pairs | interview

  // Pairs state
  let pairSubject = 'all';
  const pairAnswers = {}; // pairId -> pickedIndex
  let pairQuiz = null; // { items, idx, score, correct, picked, finished }

  // Interview state
  let ivCategory = 'all';
  const ivExpanded = new Set();
  let mockIv = null; // { items, idx, timeLeft, running, showGuide, checks }

  function startPairQuiz() {
    const items = shuffleArray(CONFUSABLE_PAIRS).slice(0, Math.min(10, CONFUSABLE_PAIRS.length));
    pairQuiz = { items, idx: 0, correct: 0, picked: null, finished: false };
    render();
  }

  function startMockInterview() {
    stopFinalPrepTimers();
    const picked = [];
    INTERVIEW_CATEGORIES.forEach(cat => {
      const pool = shuffleArray(INTERVIEW_QUESTIONS.filter(q => q.category === cat));
      if (pool[0]) picked.push(pool[0]);
    });
    mockIv = {
      items: picked.length ? picked : shuffleArray(INTERVIEW_QUESTIONS).slice(0, 5),
      idx: 0,
      timeLeft: 120,
      running: false,
      showGuide: false,
      checks: { fluent: false, lawRef: false, calm: false }
    };
    render();
  }

  function toggleMockIvTimer() {
    if (!mockIv) return;
    if (mockIv.running) {
      stopFinalPrepTimers();
      mockIv.running = false;
      render();
      return;
    }
    mockIv.running = true;
    interviewTimerId = setInterval(() => {
      if (!mockIv || !mockIv.running) {
        stopFinalPrepTimers();
        return;
      }
      mockIv.timeLeft = Math.max(0, mockIv.timeLeft - 1);
      const el = container.querySelector('#iv-timer-display');
      if (el) el.textContent = formatSeconds(mockIv.timeLeft);
      if (mockIv.timeLeft <= 0) {
        stopFinalPrepTimers();
        mockIv.running = false;
        playSfx('quest', getState().rpg?.sfxEnabled !== false);
        showToast('หมดเวลา 2 นาทีแล้ว! ลองเปิดดูแนวตอบ A+ ด้านล่างเพื่อประเมินตัวเองครับ');
        render();
      }
    }, 1000);
    render();
  }

  function render() {
    const state = getState();
    const allQ = getAllQuestions();
    const qMap = new Map(allQ.map(q => [q.id, q]));

    let bodyHtml = '';

    // ==================== TAB 1: 15-MIN CRAM SHEET ====================
    if (activeTab === 'cram') {
      const nemIds = getNemesisQuestionIds();
      const wrongIds = getWrongQuestionIds();
      const personalFocusIds = [...new Set([...nemIds, ...wrongIds])].slice(0, 10);
      const personalQs = personalFocusIds.map(id => qMap.get(id)).filter(Boolean);

      bodyHtml = `
        <div class="stack-md">
          <div class="hero-banner">
            <div>
              <div class="hero-badge">🔥 โหมดอัดโค้งสุดท้าย 15 นาทีก่อนเข้าห้องสอบ (Ultra-Cram 1 หน้าจบ)</div>
              <h2 class="hero-title" style="font-size:1.35rem;">คัมภีร์สแกนด่วนหน้าห้องสอบ • พิมพ์ A4 พกติดตัวได้ทันที</h2>
              <p class="hero-desc">
                รวมเฉพาะแก่นที่ออกสอบซ้ำ 100%: ข้อที่คุณเคยพลาดส่วนตัว + อัปเดตสดใหม่ 2568–2570 + Top 24 ตัวเลขสำคัญ + 10 คำหลอกตกม้าตาย
              </p>
            </div>
            <div class="row-wrap">
              <button class="btn btn-gold" id="btn-print-cram">🖨️ พิมพ์ชีท A4 / บันทึก PDF</button>
              <button class="btn btn-outline" id="btn-cram-to-pairs" style="background:rgba(255,255,255,0.12); color:#fff;">⚖️ ดู 25 คู่แฝดห้ามสับสน</button>
            </div>
          </div>

          ${renderHighlightLegend()}

          <!-- Section A: Personal Blind Spots -->
          <section class="card" style="border-left:4px solid var(--danger);">
            <div class="row-between" style="margin-bottom:10px;">
              <div>
                <h3 class="card-title">💀 จุดบอดส่วนตัวของคุณ (ข้อที่เคยตอบผิด/ผิดซ้ำล่าสุด: ${personalQs.length} ข้อ)</h3>
                <p style="font-size:0.84rem; color:var(--text-muted);">อ่านทวนตรงนี้ก่อนเข้าห้องสอบเพื่อปิดจุดเสียคะแนนที่เคยพลาด!</p>
              </div>
              ${personalQs.length > 0 ? `<button class="btn btn-danger btn-sm" id="btn-cram-drill-wrong">🎯 ฝึกซ่อมข้อเหล่านี้เลย</button>` : ''}
            </div>
            ${personalQs.length === 0 ? `
              <div style="padding:14px; border-radius:10px; background:var(--success-bg); font-size:0.9rem;">
                ✅ ยังไม่มีข้อผิดค้างในระบบ! เมื่อคุณเริ่มทำข้อสอบและมีข้อที่พลาด ระบบจะดึงข้อนั้นมาสรุปไว้ให้ทวนหน้าห้องสอบที่นี่โดยอัตโนมัติ
              </div>
            ` : `
              <div class="stack-sm">
                ${personalQs.map((q, idx) => `
                  <div class="subject-row" style="border-left:3px solid var(--danger);">
                    <div style="font-weight:600; font-size:0.92rem;">${idx + 1}. ${highlightLegalText(q.question)}</div>
                    <div style="font-size:0.88rem; color:var(--success); font-weight:600;">✅ เฉลย: ${highlightLegalText(q.options[q.answerIndex])}</div>
                    <div style="font-size:0.83rem; color:var(--text-secondary);">📜 ${escapeHtml(q.citation)} — ${highlightLegalText(q.tip || q.explanation)}</div>
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Section B: Fresh 2568-2570 Updates & Courtroom Must-Knows -->
          <section class="card">
            <h3 class="card-title" style="margin-bottom:12px;">🆕 สรุปกฎหมายอัปเดต 2568–2570 & ประเด็นหน้างานเจ้าพนักงานคดี (ห้ามพลาด!)</h3>
            <div class="stack-sm">
              ${CRAM_UPDATES_2570.map(u => `
                <div class="subject-row" style="border-left:4px solid var(--gold-500);">
                  <span class="badge badge-gold" style="align-self:flex-start;">${escapeHtml(u.badge)}</span>
                  <div style="font-size:0.92rem; line-height:1.65;">${highlightLegalText(u.text)}</div>
                </div>
              `).join('')}
            </div>
          </section>

          <!-- Section C: Top 10 Classic Traps -->
          <section class="card">
            <h3 class="card-title" style="margin-bottom:12px;">⚠️ 10 กับดักสลับคำที่คนสอบตกม้าตายบ่อยที่สุด</h3>
            <div class="stack-sm">
              ${CRAM_TOP_TRAPS.map((t, idx) => `
                <div class="subject-row" style="padding:10px 14px; font-size:0.9rem;">
                  <strong>${idx + 1}.</strong> ${highlightLegalText(t)}
                </div>
              `).join('')}
            </div>
          </section>

          <!-- Section D: Top 24 Must-Know Numbers -->
          <section class="card">
            <h3 class="card-title" style="margin-bottom:12px;">🔢 ตัวเลข ระยะเวลา อายุความ & องค์คณะออกสอบซ้ำ 100% (Top 24 จาก ${KEY_NUMBERS.length} จุด)</h3>
            <div class="grid-2" style="gap:10px;">
              ${KEY_NUMBERS.slice(0, 24).map(n => `
                <div class="cram-num-row">
                  <strong class="cram-num-val">${escapeHtml(n.number)}</strong>
                  <div style="font-size:0.84rem; color:var(--text-secondary);">${highlightLegalText(n.label)} <span style="opacity:0.75;">(${escapeHtml(n.ref)})</span></div>
                </div>
              `).join('')}
            </div>
          </section>
        </div>
      `;
    }

    // ==================== TAB 2: 25 CONFUSABLE PAIRS ====================
    else if (activeTab === 'pairs') {
      if (pairQuiz) {
        if (pairQuiz.finished) {
          const pct = Math.round((pairQuiz.correct / pairQuiz.items.length) * 100);
          bodyHtml = `
            <div class="hero-banner">
              <div>
                <div class="hero-badge">⚖️ จบควิซแยกคู่แฝดกฎหมาย!</div>
                <h2 class="hero-title">แยกได้แม่น: ${pairQuiz.correct} / ${pairQuiz.items.length} คู่ (${pct}%)</h2>
                <p class="hero-desc">${pct >= 80 ? '🏆 สุดยอด! แยกคู่แฝดได้คมกริบ ไม่สับสนในห้องสอบแน่นอน!' : '💪 ลองทวนคู่ที่ยังไม่แม่นด้านล่างแล้วสุ่มเล่นอีกรอบครับ'}</p>
              </div>
              <div class="row-wrap">
                <button class="btn btn-gold" id="btn-pq-again">🔄 สุ่มควิซใหม่ 10 คู่</button>
                <button class="btn btn-outline" id="btn-pq-exit" style="background:rgba(255,255,255,0.12); color:#fff;">กลับหน้า 25 คู่แฝด</button>
              </div>
            </div>
          `;
        } else {
          const p = pairQuiz.items[pairQuiz.idx];
          const qc = p.quickCheck;
          const isAnswered = pairQuiz.picked !== null;
          const isRight = pairQuiz.picked === qc.answer;
          bodyHtml = `
            <div class="card minigame-arena">
              <div class="row-between" style="margin-bottom:12px;">
                <span class="badge badge-gold">⚖️ ควิซแยกคู่แฝด • ข้อที่ ${pairQuiz.idx + 1} / ${pairQuiz.items.length}</span>
                <div class="row-wrap" style="gap:8px;">
                  <span class="badge badge-success">ถูกแล้ว ${pairQuiz.correct}</span>
                  <button class="btn btn-outline btn-sm" id="btn-pq-exit">ออกจากควิซ</button>
                </div>
              </div>
              <div style="font-size:0.86rem; color:var(--text-muted); margin-bottom:6px;">ประเด็นคู่แฝด: ${escapeHtml(p.title)}</div>
              <div class="minigame-prompt">${highlightLegalText(qc.q)}</div>
              <div class="grid-2" style="gap:12px; margin-top:16px;">
                ${qc.options.map((opt, idx) => {
                  let cls = 'btn btn-outline sniper-opt-btn';
                  if (isAnswered) {
                    if (idx === qc.answer) cls = 'btn btn-success sniper-opt-btn';
                    else if (idx === pairQuiz.picked) cls = 'btn btn-danger sniper-opt-btn';
                  }
                  return `<button class="${cls}" data-pq-opt="${idx}" ${isAnswered ? 'disabled' : ''}>${escapeHtml(opt)}</button>`;
                }).join('')}
              </div>
              ${isAnswered ? `
                <div class="explanation-box" style="margin-top:14px; border-left-color:${isRight ? 'var(--success)' : 'var(--danger)'};">
                  <div class="row-between">
                    <strong>${isRight ? '✅ แยกคู่แฝดได้เป๊ะ!' : '❌ เกือบแล้ว! จำสูตรแยกนี้ไว้เลย:'}</strong>
                    <button class="btn btn-gold btn-sm" id="btn-pq-next">${pairQuiz.idx < pairQuiz.items.length - 1 ? 'ข้อถัดไป →' : 'ดูผลคะแนน ✓'}</button>
                  </div>
                  <p>${highlightLegalText(qc.explain)}</p>
                  <div class="tip-callout">🧠 <strong>สูตรแยก:</strong> ${highlightLegalText(p.goldenRule)}</div>
                </div>
              ` : ''}
            </div>
          `;
        }
      } else {
        const filtered = CONFUSABLE_PAIRS.filter(p => pairSubject === 'all' || p.subjectId === pairSubject);
        bodyHtml = `
          <div class="stack-md">
            <div class="card">
              <div class="row-between" style="margin-bottom:12px;">
                <div>
                  <h3 class="card-title">⚖️ 25 คู่แฝดกฎหมายห้ามสับสน (Confusable Pairs Trainer)</h3>
                  <p style="font-size:0.86rem; color:var(--text-muted); margin-top:2px;">เทียบซ้าย-ขวาเห็นจุดต่างใน 5 วินาที พร้อมควิซทดสอบแยกคู่แฝดทุกคู่!</p>
                </div>
                <button class="btn btn-gold" id="btn-start-pair-quiz">⚡ โหมดควิซสุ่มแยกคู่แฝด (10 คู่)</button>
              </div>
              <div class="row-between" style="gap:12px; flex-wrap:wrap;">
                <select id="pair-subject-filter" class="select" style="max-width:340px;">
                  <option value="all">ทุกหมวดวิชา (${CONFUSABLE_PAIRS.length} คู่แฝด)</option>
                  ${SUBJECTS.map(s => `<option value="${s.id}" ${pairSubject === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
                </select>
                <span class="badge">กำลังแสดง ${filtered.length} / ${CONFUSABLE_PAIRS.length} คู่</span>
              </div>
              ${renderHighlightLegend(true)}
            </div>

            <div class="stack-md">
              ${filtered.map((p, i) => {
                const sub = getSubjectById(p.subjectId);
                const picked = pairAnswers[p.id];
                const answered = picked !== undefined;
                return `
                  <article class="card pair-card">
                    <div class="row-between" style="margin-bottom:10px;">
                      <h4 class="card-title" style="font-size:1.05rem;">คู่ที่ ${i + 1}: ${escapeHtml(p.title)}</h4>
                      <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                    </div>
                    <div class="grid-2 pair-compare-grid">
                      <div class="pair-col pair-left">
                        <div class="pair-col-head">🟦 ${escapeHtml(p.leftTitle)}</div>
                        <ul>
                          ${p.leftPoints.map(pt => `<li>${highlightLegalText(pt)}</li>`).join('')}
                        </ul>
                      </div>
                      <div class="pair-col pair-right">
                        <div class="pair-col-head">🟧 ${escapeHtml(p.rightTitle)}</div>
                        <ul>
                          ${p.rightPoints.map(pt => `<li>${highlightLegalText(pt)}</li>`).join('')}
                        </ul>
                      </div>
                    </div>
                    <div class="tip-callout" style="margin-top:10px;">🧠 <strong>สูตรแยกไม่ให้จำสลับ:</strong> ${highlightLegalText(p.goldenRule)}</div>
                    <div class="pair-mini-quiz">
                      <div style="font-size:0.88rem; font-weight:600; margin-bottom:8px;">⚡ เช็กความแม่น: ${highlightLegalText(p.quickCheck.q)}</div>
                      <div class="row-wrap" style="gap:8px;">
                        ${p.quickCheck.options.map((opt, idx) => {
                          let cls = 'btn btn-outline btn-sm';
                          if (answered) {
                            if (idx === p.quickCheck.answer) cls = 'btn btn-success btn-sm';
                            else if (idx === picked) cls = 'btn btn-danger btn-sm';
                          }
                          return `<button class="${cls}" data-pair-id="${p.id}" data-pair-opt="${idx}">${escapeHtml(opt)}</button>`;
                        }).join('')}
                      </div>
                      ${answered ? `<div style="margin-top:8px; font-size:0.86rem; color:var(--text-secondary);">${picked === p.quickCheck.answer ? '✅ ถูกต้อง! ' : '❌ เฉลย: '}${highlightLegalText(p.quickCheck.explain)}</div>` : ''}
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }
    }

    // ==================== TAB 3: PART C INTERVIEW SIMULATOR ====================
    else if (activeTab === 'interview') {
      if (mockIv) {
        const cur = mockIv.items[mockIv.idx];
        bodyHtml = `
          <div class="stack-md">
            <div class="card" style="border-top:4px solid var(--gold-500);">
              <div class="row-between" style="margin-bottom:12px;">
                <div class="row-wrap" style="gap:8px;">
                  <span class="badge badge-gold">🎙️ จำลองห้องสัมภาษณ์ ภาค ค. • คำถามที่ ${mockIv.idx + 1} / ${mockIv.items.length}</span>
                  <span class="badge badge-info">${escapeHtml(cur.category)}</span>
                </div>
                <button class="btn btn-outline btn-sm" id="btn-iv-exit">กลับคลัง 25 คำถาม</button>
              </div>

              <div class="minigame-prompt" style="text-align:left; font-size:1.15rem;">
                “${escapeHtml(cur.question)}”
              </div>

              <div class="row-between" style="margin-top:16px; padding:14px 16px; border-radius:12px; background:var(--navy-900); color:#fff; flex-wrap:wrap; gap:10px;">
                <div>
                  <div style="font-size:0.78rem; opacity:0.8;">⏱️ เวลาซ้อมพูดตอบออกเสียง (แนะนำ 60–120 วินาที)</div>
                  <div id="iv-timer-display" style="font-family:var(--font-heading); font-size:1.7rem; font-weight:700; color:var(--gold-400);">${formatSeconds(mockIv.timeLeft)}</div>
                </div>
                <div class="row-wrap" style="gap:8px;">
                  <button class="btn btn-gold btn-sm" id="btn-iv-timer-toggle">${mockIv.running ? '⏸️ หยุดชั่วคราว' : '▶️ เริ่มจับเวลาพูด'}</button>
                  <button class="btn btn-outline btn-sm" id="btn-iv-timer-reset" style="background:rgba(255,255,255,0.1); color:#fff;">🔄 รีเซ็ต 02:00</button>
                  <button class="btn btn-primary btn-sm" id="btn-iv-toggle-guide">${mockIv.showGuide ? '🙈 ซ่อนแนวตอบ A+' : '👁️ เปิดดูแนวตอบ A+'}</button>
                </div>
              </div>

              ${mockIv.showGuide ? `
                <div class="explanation-box" style="margin-top:14px;">
                  <div><strong>🎯 สิ่งที่กรรมการต้องการประเมิน:</strong> ${escapeHtml(cur.intent)}</div>
                  <div><strong>🧩 โครงสร้างตอบ (STAR Guide):</strong> ${escapeHtml(cur.starGuide)}</div>
                  <div style="padding:12px 14px; border-radius:10px; background:var(--bg-surface); border:1px solid var(--border-color); margin:6px 0;">
                    <strong>🏆 ตัวอย่างคำตอบเกรด A+:</strong><br>
                    <span style="color:var(--text-secondary);">${highlightLegalText(cur.sampleAnswer)}</span>
                  </div>
                  <div class="row-wrap" style="gap:6px;">
                    <strong style="font-size:0.85rem;">🔑 คีย์เวิร์ดเรียกคะแนน:</strong>
                    ${cur.keywords.map(k => `<span class="badge badge-success">${escapeHtml(k)}</span>`).join('')}
                  </div>
                  <div class="trap-wrong" style="margin-top:6px;">${escapeHtml(cur.redFlags)}</div>
                </div>
              ` : ''}

              <div class="row-between" style="margin-top:16px; padding-top:12px; border-top:1px solid var(--border-color);">
                <button class="btn btn-outline" id="btn-iv-prev" ${mockIv.idx === 0 ? 'disabled' : ''}>← ข้อก่อนหน้า</button>
                <button class="btn btn-gold" id="btn-iv-next">${mockIv.idx < mockIv.items.length - 1 ? 'คำถามถัดไป →' : '🎉 จบการซ้อมสัมภาษณ์!'}</button>
              </div>
            </div>
          </div>
        `;
      } else {
        const filtered = INTERVIEW_QUESTIONS.filter(q => ivCategory === 'all' || q.category === ivCategory);
        bodyHtml = `
          <div class="stack-md">
            <div class="hero-banner">
              <div>
                <div class="hero-badge">🎤 ติวเข้ม ภาค ค. (100 คะแนน) • สัมภาษณ์เจ้าพนักงานคดี ศาลยุติธรรม</div>
                <h2 class="hero-title" style="font-size:1.32rem;">คลัง ${INTERVIEW_QUESTIONS.length} คำถามสัมภาษณ์จริง + แนวตอบเกรด A+ & โหมดซ้อมพูดจับเวลา</h2>
                <p class="hero-desc">ผ่านภาค ข. เกิน 80% แล้ว ต้องปิดเกม ภาค ค. ให้ได้คะแนนสัมภาษณ์สูงเพื่อขึ้นบัญชีอันดับต้นๆ และบรรจุรอบแรก!</p>
              </div>
              <button class="btn btn-gold btn-lg" id="btn-start-mock-iv">🎙️ เริ่มจำลองห้องสัมภาษณ์ (5 ข้อ • 2 นาที/ข้อ)</button>
            </div>

            <div class="filter-pills">
              <button class="pill ${ivCategory === 'all' ? 'active' : ''}" data-iv-cat="all">ทุกหมวด (${INTERVIEW_QUESTIONS.length})</button>
              ${INTERVIEW_CATEGORIES.map(c => `<button class="pill ${ivCategory === c ? 'active' : ''}" data-iv-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
            </div>

            <div class="stack-sm">
              ${filtered.map((q, idx) => {
                const open = ivExpanded.has(q.id);
                return `
                  <article class="card">
                    <div class="row-between" style="gap:10px;">
                      <div>
                        <span class="badge badge-gold" style="margin-bottom:6px;">${escapeHtml(q.category)}</span>
                        <h4 class="card-title" style="font-size:1.03rem;">${idx + 1}. ${escapeHtml(q.question)}</h4>
                      </div>
                      <button class="btn ${open ? 'btn-outline' : 'btn-primary'} btn-sm" data-iv-expand="${q.id}">
                        ${open ? 'ซ่อนแนวตอบ' : '👁️ ดูแนวตอบ A+'}
                      </button>
                    </div>
                    ${open ? `
                      <div class="explanation-box" style="margin-top:12px;">
                        <div><strong>🎯 กรรมการกำลังวัดอะไร:</strong> ${escapeHtml(q.intent)}</div>
                        <div><strong>🧩 โครงสร้างตอบ (STAR):</strong> ${escapeHtml(q.starGuide)}</div>
                        <div style="padding:12px 14px; border-radius:10px; background:var(--bg-surface); border:1px solid var(--border-color); margin:6px 0;">
                          <strong>🏆 ตัวอย่างคำตอบเกรด A+:</strong><br>
                          <span style="color:var(--text-secondary);">${highlightLegalText(q.sampleAnswer)}</span>
                        </div>
                        <div class="row-wrap" style="gap:6px;">
                          <strong style="font-size:0.85rem;">🔑 คีย์เวิร์ดเรียกคะแนน:</strong>
                          ${q.keywords.map(k => `<span class="badge badge-success">${escapeHtml(k)}</span>`).join('')}
                        </div>
                        <div class="trap-wrong" style="margin-top:6px;">${escapeHtml(q.redFlags)}</div>
                      </div>
                    ` : ''}
                  </article>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }
    }

    container.innerHTML = `
      <div class="stack-md">
        <div class="tabs">
          <button class="tab-btn ${activeTab === 'cram' ? 'active' : ''}" data-fp-tab="cram">🔥 อัด 15 นาทีหน้าห้องสอบ</button>
          <button class="tab-btn ${activeTab === 'pairs' ? 'active' : ''}" data-fp-tab="pairs">⚖️ 25 คู่แฝดห้ามสับสน</button>
          <button class="tab-btn ${activeTab === 'interview' ? 'active' : ''}" data-fp-tab="interview">🎤 ติวสัมภาษณ์ ภาค ค. (${INTERVIEW_QUESTIONS.length})</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    // Tab switching
    container.querySelectorAll('[data-fp-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopFinalPrepTimers();
        activeTab = btn.dataset.fpTab;
        render();
      });
    });

    wireHighlightLegend(container, () => render());

    // Cram handlers
    container.querySelector('#btn-print-cram')?.addEventListener('click', () => window.print());
    container.querySelector('#btn-cram-to-pairs')?.addEventListener('click', () => { activeTab = 'pairs'; render(); });
    container.querySelector('#btn-cram-drill-wrong')?.addEventListener('click', () => navigate('exam', { autoMode: 'wrong' }));

    // Pairs handlers
    container.querySelector('#pair-subject-filter')?.addEventListener('change', (e) => {
      pairSubject = e.target.value;
      render();
    });
    container.querySelector('#btn-start-pair-quiz')?.addEventListener('click', startPairQuiz);
    container.querySelector('#btn-pq-again')?.addEventListener('click', startPairQuiz);
    container.querySelector('#btn-pq-exit')?.addEventListener('click', () => { pairQuiz = null; render(); });

    container.querySelectorAll('[data-pair-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.pairId;
        const optIdx = Number(btn.dataset.pairOpt);
        const pair = CONFUSABLE_PAIRS.find(x => x.id === pid);
        const firstTry = pairAnswers[pid] === undefined;
        pairAnswers[pid] = optIdx;
        if (pair) {
          const ok = optIdx === pair.quickCheck.answer;
          playSfx(ok ? 'correct' : 'wrong', getState().rpg?.sfxEnabled !== false);
          if (firstTry && ok) {
            awardRpgReward({ baseXp: 15, baseGold: 8, floatLabel: '⚖️ แยกคู่แฝดเป๊ะ!', sfx: 'correct' });
          }
        }
        render();
      });
    });

    container.querySelectorAll('[data-pq-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!pairQuiz || pairQuiz.picked !== null) return;
        const optIdx = Number(btn.dataset.pqOpt);
        pairQuiz.picked = optIdx;
        const cur = pairQuiz.items[pairQuiz.idx];
        const ok = optIdx === cur.quickCheck.answer;
        if (ok) pairQuiz.correct += 1;
        playSfx(ok ? 'correct' : 'wrong', getState().rpg?.sfxEnabled !== false);
        render();
      });
    });

    container.querySelector('#btn-pq-next')?.addEventListener('click', () => {
      if (!pairQuiz) return;
      pairQuiz.picked = null;
      pairQuiz.idx += 1;
      if (pairQuiz.idx >= pairQuiz.items.length) {
        pairQuiz.finished = true;
        awardRpgReward({
          baseXp: pairQuiz.correct * 15,
          baseGold: pairQuiz.correct * 8,
          floatLabel: `⚖️ จบควิซคู่แฝด (${pairQuiz.correct}/${pairQuiz.items.length})!`,
          sfx: 'quest'
        });
      }
      render();
    });

    // Interview handlers
    container.querySelector('#btn-start-mock-iv')?.addEventListener('click', startMockInterview);
    container.querySelector('#btn-iv-exit')?.addEventListener('click', () => {
      stopFinalPrepTimers();
      mockIv = null;
      render();
    });
    container.querySelector('#btn-iv-timer-toggle')?.addEventListener('click', toggleMockIvTimer);
    container.querySelector('#btn-iv-timer-reset')?.addEventListener('click', () => {
      stopFinalPrepTimers();
      if (mockIv) { mockIv.running = false; mockIv.timeLeft = 120; render(); }
    });
    container.querySelector('#btn-iv-toggle-guide')?.addEventListener('click', () => {
      if (mockIv) { mockIv.showGuide = !mockIv.showGuide; render(); }
    });
    container.querySelector('#btn-iv-prev')?.addEventListener('click', () => {
      stopFinalPrepTimers();
      if (mockIv && mockIv.idx > 0) {
        mockIv.idx -= 1;
        mockIv.timeLeft = 120;
        mockIv.running = false;
        mockIv.showGuide = false;
        render();
      }
    });
    container.querySelector('#btn-iv-next')?.addEventListener('click', () => {
      stopFinalPrepTimers();
      if (!mockIv) return;
      if (mockIv.idx < mockIv.items.length - 1) {
        mockIv.idx += 1;
        mockIv.timeLeft = 120;
        mockIv.running = false;
        mockIv.showGuide = false;
        render();
      } else {
        awardRpgReward({ baseXp: 120, baseGold: 70, floatLabel: '🎤 ซ้อมสัมภาษณ์ ภาค ค. จบครบ 5 ข้อ!', sfx: 'quest' });
        showToast('เยี่ยมมาก! ซ้อมสัมภาษณ์ ภาค ค. ครบ 5 หมวดแล้ว (+120 XP)');
        mockIv = null;
        render();
      }
    });

    container.querySelectorAll('[data-iv-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        ivCategory = btn.dataset.ivCat;
        render();
      });
    });

    container.querySelectorAll('[data-iv-expand]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ivExpand;
        if (ivExpanded.has(id)) ivExpanded.delete(id);
        else ivExpanded.add(id);
        render();
      });
    });
  }

  render();
}
