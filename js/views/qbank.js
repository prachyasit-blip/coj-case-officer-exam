import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import {
  getAllQuestions,
  getState,
  getWrongQuestionIds,
  toggleBookmark,
  addCustomQuestion,
  deleteCustomQuestion
} from '../storage.js';
import {
  escapeHtml,
  openModal,
  closeModal,
  showToast,
  THAI_OPTION_LABELS,
  highlightLegalText,
  renderHighlightLegend,
  wireHighlightLegend
} from '../utils.js';

export function renderQBank(container) {
  let searchQuery = '';
  let subjectFilter = 'all';
  let statusFilter = 'all'; // all | bookmarked | wrong | custom
  let showAllAnswers = false;
  const revealedSet = new Set();

  function openAddQuestionModal() {
    openModal('➕ เพิ่มข้อสอบใหม่ลงคลังส่วนตัว', `
      <form id="add-q-form">
        <div class="grid-2" style="gap:12px;">
          <div class="form-group">
            <label class="form-label">หมวดวิชา</label>
            <select name="subjectId" class="select" required>
              ${SUBJECTS.map(s => `<option value="${s.id}">${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">ระดับความยาก</label>
            <select name="difficulty" class="select">
              <option value="easy">พื้นฐาน</option>
              <option value="medium" selected>ปานกลาง</option>
              <option value="hard">ยาก / จุดหลอก</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">โจทย์คำถาม *</label>
          <textarea name="question" class="textarea" required placeholder="พิมพ์คำถามข้อสอบ..."></textarea>
        </div>
        <div class="grid-2" style="gap:10px;">
          <div class="form-group">
            <label class="form-label">ตัวเลือก ก. *</label>
            <input name="opt0" class="input" required placeholder="ตัวเลือก ก.">
          </div>
          <div class="form-group">
            <label class="form-label">ตัวเลือก ข. *</label>
            <input name="opt1" class="input" required placeholder="ตัวเลือก ข.">
          </div>
          <div class="form-group">
            <label class="form-label">ตัวเลือก ค. *</label>
            <input name="opt2" class="input" required placeholder="ตัวเลือก ค.">
          </div>
          <div class="form-group">
            <label class="form-label">ตัวเลือก ง. *</label>
            <input name="opt3" class="input" required placeholder="ตัวเลือก ง.">
          </div>
        </div>
        <div class="grid-2" style="gap:12px;">
          <div class="form-group">
            <label class="form-label">คำตอบที่ถูกต้อง *</label>
            <select name="answerIndex" class="select" required>
              <option value="0">ข้อ ก.</option>
              <option value="1">ข้อ ข.</option>
              <option value="2">ข้อ ค.</option>
              <option value="3">ข้อ ง.</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">อ้างอิงมาตรา / พ.ร.บ.</label>
            <input name="citation" class="input" placeholder="เช่น พ.ร.บ.วิธีพิจารณาคดีผู้บริโภค ม.4">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">คำอธิบายเฉลย</label>
          <textarea name="explanation" class="textarea" placeholder="อธิบายเหตุผลและหลักกฎหมาย..."></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">จุดหลอกที่ออกสอบบ่อย (ไม่บังคับ)</label>
          <input name="tip" class="input" placeholder="เช่น ระวังสลับประธาน ก.บ.ศ. กับ ก.ศ.">
        </div>
        <div class="row-between" style="margin-top:14px;">
          <button type="button" class="btn btn-outline" id="cancel-add-q">ยกเลิก</button>
          <button type="submit" class="btn btn-gold">💾 บันทึกข้อสอบลงคลัง</button>
        </div>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#cancel-add-q')?.addEventListener('click', closeModal);
      modalEl.querySelector('#add-q-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        addCustomQuestion({
          subjectId: fd.get('subjectId'),
          difficulty: fd.get('difficulty'),
          question: String(fd.get('question')).trim(),
          options: [
            String(fd.get('opt0')).trim(),
            String(fd.get('opt1')).trim(),
            String(fd.get('opt2')).trim(),
            String(fd.get('opt3')).trim()
          ],
          answerIndex: Number(fd.get('answerIndex')),
          citation: String(fd.get('citation') || 'ข้อสอบเพิ่มเติมส่วนตัว').trim(),
          explanation: String(fd.get('explanation') || 'บันทึกโดยผู้ใช้').trim(),
          tip: String(fd.get('tip') || '').trim()
        });
        closeModal();
        showToast('เพิ่มข้อสอบใหม่ลงคลังเรียบร้อยแล้ว!');
        render();
      });
    });
  }

  function renderShell() {
    container.innerHTML = `
      <div class="stack-md">
        <!-- Toolbar -->
        <div class="card">
          <div class="row-between" style="margin-bottom:14px;">
            <div>
              <h2 class="card-title" id="qbank-count">📝 คลังข้อสอบทั้งหมด</h2>
              <p style="font-size:0.86rem; color:var(--text-muted);">ค้นหาตามมาตรา คำสำคัญ กรองข้อที่เคยผิด หรือเพิ่มข้อสอบเก่าของคุณเองลงคลังได้ไม่จำกัด</p>
            </div>
            <div class="row-wrap">
              <button class="btn btn-outline btn-sm" id="toggle-all-ans-btn">👁️ เปิดเฉลยทั้งหมด</button>
              <button class="btn btn-gold btn-sm" id="open-add-q-btn">➕ เพิ่มข้อสอบเอง</button>
            </div>
          </div>

          <div class="grid-3" style="gap:12px;">
            <input id="qbank-search" class="input" value="${escapeHtml(searchQuery)}" placeholder="🔍 ค้นหาคำถาม, มาตรา, เช่น มาตรา 25, ก.ศ., วาจา...">
            <select id="qbank-subject" class="select">
              <option value="all">ทุกหมวดวิชา (${SUBJECTS.length} วิชา)</option>
              ${SUBJECTS.map(s => `<option value="${s.id}" ${subjectFilter === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
            </select>
            <select id="qbank-status" class="select">
              <option value="all">ทุกสถานะ</option>
              <option value="bookmarked">⭐ เฉพาะข้อที่บุ๊กมาร์ก</option>
              <option value="wrong">❌ เฉพาะข้อที่เคยตอบผิด</option>
              <option value="custom">✍️ เฉพาะข้อสอบที่ฉันเพิ่มเอง</option>
            </select>
          </div>
          <div id="qbank-hl-legend"></div>
        </div>

        <!-- Question Cards Container -->
        <div id="qbank-list"></div>
      </div>
    `;

    container.querySelector('#qbank-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderList();
    });

    container.querySelector('#qbank-subject')?.addEventListener('change', (e) => {
      subjectFilter = e.target.value;
      renderList();
    });

    container.querySelector('#qbank-status')?.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      renderList();
    });

    container.querySelector('#toggle-all-ans-btn')?.addEventListener('click', () => {
      showAllAnswers = !showAllAnswers;
      renderList();
    });

    container.querySelector('#open-add-q-btn')?.addEventListener('click', openAddQuestionModal);
    renderList();
  }

  function render() {
    renderList();
  }

  function renderList() {
    const state = getState();
    const allQuestions = getAllQuestions();
    const wrongSet = new Set(getWrongQuestionIds());
    const bookmarkSet = new Set(state.bookmarkedQuestions);

    const filtered = allQuestions.filter(q => {
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      if (statusFilter === 'bookmarked' && !bookmarkSet.has(q.id)) return false;
      if (statusFilter === 'wrong' && !wrongSet.has(q.id)) return false;
      if (statusFilter === 'custom' && !q.isCustom) return false;
      if (searchQuery) {
        const hay = `${q.question} ${q.citation} ${q.explanation} ${q.options.join(' ')}`.toLowerCase();
        if (!hay.includes(searchQuery.toLowerCase())) return false;
      }
      return true;
    });

    const countEl = container.querySelector('#qbank-count');
    if (countEl) countEl.textContent = `📝 คลังข้อสอบทั้งหมด (${filtered.length} / ${allQuestions.length} ข้อ)`;

    const toggleBtn = container.querySelector('#toggle-all-ans-btn');
    if (toggleBtn) toggleBtn.textContent = showAllAnswers ? '🙈 ซ่อนเฉลยทั้งหมด' : '👁️ เปิดเฉลยทั้งหมด';

    const statusSelect = container.querySelector('#qbank-status');
    if (statusSelect) {
      statusSelect.options[1].textContent = `⭐ เฉพาะข้อที่บุ๊กมาร์ก (${bookmarkSet.size})`;
      statusSelect.options[2].textContent = `❌ เฉพาะข้อที่เคยตอบผิด (${wrongSet.size})`;
    }

    const listEl = container.querySelector('#qbank-list');
    if (!listEl) return;

    const legendHost = container.querySelector('#qbank-hl-legend');
    if (legendHost) {
      legendHost.innerHTML = renderHighlightLegend(true);
      wireHighlightLegend(legendHost, () => renderList());
    }

    listEl.innerHTML = filtered.length === 0 ? `
      <div class="card" style="text-align:center; padding:40px 20px; color:var(--text-muted);">
        <div style="font-size:2.2rem; margin-bottom:8px;">🔎</div>
        <div>ไม่พบข้อสอบที่ตรงกับเงื่อนไขการค้นหา</div>
      </div>
    ` : `
      <div class="stack-sm">
        ${filtered.map((q, i) => {
          const sub = getSubjectById(q.subjectId);
          const isRevealed = showAllAnswers || revealedSet.has(q.id);
          const isBm = bookmarkSet.has(q.id);
          const stat = state.questionStats[q.id];
          const note = state.questionNotes[q.id];
          return `
            <article class="card">
              <div class="row-between" style="margin-bottom:10px;">
                <div class="row-wrap" style="gap:8px;">
                  <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                  ${q.isCustom ? '<span class="badge badge-gold">เพิ่มเอง</span>' : ''}
                  ${stat ? (stat.lastCorrect
                    ? '<span class="badge badge-success">เคยตอบถูก</span>'
                    : '<span class="badge badge-danger">เคยตอบผิด</span>') : ''}
                </div>
                <div class="row-wrap" style="gap:6px;">
                  <button class="btn btn-outline btn-sm" data-bm-id="${q.id}">${isBm ? '⭐ บุ๊กมาร์กแล้ว' : '☆ บุ๊กมาร์ก'}</button>
                  ${q.isCustom ? `<button class="btn btn-ghost btn-sm" data-del-q="${q.id}" style="color:var(--danger);">ลบ</button>` : ''}
                </div>
              </div>

              <div style="font-weight:600; font-size:1.03rem; margin-bottom:12px;">
                ${i + 1}. ${highlightLegalText(q.question)}
              </div>

              <div class="stack-sm" style="gap:6px; margin-bottom:12px;">
                ${q.options.map((opt, idx) => {
                  const isAns = isRevealed && idx === q.answerIndex;
                  return `
                    <div style="padding:8px 12px; border-radius:8px; border:1px solid ${isAns ? 'var(--success)' : 'var(--border-color)'}; background:${isAns ? 'var(--success-bg)' : 'var(--bg-app)'};">
                      <strong>${THAI_OPTION_LABELS[idx]}.</strong> ${escapeHtml(opt)} ${isAns ? '✅' : ''}
                    </div>
                  `;
                }).join('')}
              </div>

              <div class="row-between">
                <button class="btn btn-outline btn-sm" data-reveal-id="${q.id}">
                  ${isRevealed ? 'ซ่อนเฉลยและคำอธิบาย' : 'ดูเฉลยและมาตราอ้างอิง'}
                </button>
                <span style="font-size:0.83rem; color:var(--text-muted);">📜 ${escapeHtml(q.citation)}</span>
              </div>

              ${isRevealed ? `
                <div class="explanation-box">
                  <div class="explanation-citation">เฉลยข้อ ${THAI_OPTION_LABELS[q.answerIndex]}. — ${escapeHtml(q.citation)}</div>
                  <p>${highlightLegalText(q.explanation)}</p>
                  ${q.tip ? `<div class="tip-callout">💡 <strong>จุดหลอกที่ออกสอบบ่อย:</strong> ${highlightLegalText(q.tip)}</div>` : ''}
                  ${note ? `<div style="font-size:0.88rem; color:var(--info);">📝 โน้ตของคุณ: ${escapeHtml(note)}</div>` : ''}
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `;

    listEl.querySelectorAll('[data-reveal-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.revealId;
        if (revealedSet.has(id)) revealedSet.delete(id);
        else revealedSet.add(id);
        renderList();
      });
    });

    listEl.querySelectorAll('[data-bm-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const added = toggleBookmark(btn.dataset.bmId);
        showToast(added ? 'บุ๊กมาร์กข้อสอบแล้ว' : 'ยกเลิกบุ๊กมาร์กแล้ว');
        renderList();
      });
    });

    listEl.querySelectorAll('[data-del-q]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!confirm('ลบข้อสอบส่วนตัวข้อนี้ใช่หรือไม่?')) return;
        deleteCustomQuestion(btn.dataset.delQ);
        showToast('ลบข้อสอบเรียบร้อยแล้ว');
        renderList();
      });
    });
  }

  renderShell();
}
