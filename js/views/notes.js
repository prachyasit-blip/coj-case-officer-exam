import { SUMMARIES, TARGET_80_STRATEGY, MNEMONIC_CHEATSHEET, COMPARISON_TABLES, KEY_NUMBERS } from '../../data/summaries.js';
import { LAW_LOOKUP } from '../../data/lawLookup.js';
import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import {
  getAllQuestions,
  getState,
  toggleSummaryRead,
  savePersonalNote,
  deletePersonalNote
} from '../storage.js';
import {
  escapeHtml,
  formatThaiDate,
  openModal,
  closeModal,
  showToast,
  speakThai,
  stopSpeech,
  isSpeechSupported,
  highlightLegalText,
  renderHighlightLegend,
  wireHighlightLegend
} from '../utils.js';

export function renderNotes(container, { params = {}, navigate }) {
  let activeTab = 'summaries'; // summaries | lookup | mnemonics | tables | numbers | my-notes
  let activeSubjectId = params.subjectId || SUMMARIES[0].subjectId;
  let summarySearch = '';
  let lookupQuery = '';
  let lookupSubject = 'all';
  let isSpeaking = false;

  function openNoteModal(existing = null) {
    openModal(existing ? '✏️ แก้ไขโน้ตส่วนตัว' : '➕ สร้างโน้ตสรุปส่วนตัว', `
      <form id="personal-note-form">
        <div class="form-group">
          <label class="form-label">หัวข้อโน้ต *</label>
          <input name="title" class="input" required value="${escapeHtml(existing?.title || '')}" placeholder="เช่น สรุปอายุความคดีผู้บริโภค & สินค้าไม่ปลอดภัย">
        </div>
        <div class="form-group">
          <label class="form-label">หมวดวิชา</label>
          <select name="subjectId" class="select">
            ${SUBJECTS.map(s => `<option value="${s.id}" ${existing?.subjectId === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">เนื้อหาสรุป *</label>
          <textarea name="content" class="textarea" style="min-height:170px;" required placeholder="จดมาตราสำคัญ สูตรจำ หรือจุดที่มักพลาด...">${escapeHtml(existing?.content || '')}</textarea>
        </div>
        <div class="row-between">
          <button type="button" class="btn btn-outline" id="cancel-note-btn">ยกเลิก</button>
          <button type="submit" class="btn btn-gold">💾 บันทึกโน้ต</button>
        </div>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#cancel-note-btn')?.addEventListener('click', closeModal);
      modalEl.querySelector('#personal-note-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        savePersonalNote({
          id: existing?.id,
          title: String(fd.get('title')).trim(),
          subjectId: fd.get('subjectId'),
          content: String(fd.get('content')).trim()
        });
        closeModal();
        showToast(existing ? 'อัปเดตโน้ตเรียบร้อยแล้ว' : 'บันทึกโน้ตใหม่เรียบร้อยแล้ว');
        render();
      });
    });
  }

  function renderLookupCards(listEl, countEl) {
    const filtered = LAW_LOOKUP.filter(item => {
      if (lookupSubject !== 'all' && item.subjectId !== lookupSubject) return false;
      if (lookupQuery) {
        const hay = `${item.code} ${item.title} ${item.summary} ${item.trap}`.toLowerCase();
        if (!hay.includes(lookupQuery.toLowerCase())) return false;
      }
      return true;
    });
    if (countEl) countEl.textContent = `📜 คลังค้นหามาตราฉบับพกพา (${filtered.length} / ${LAW_LOOKUP.length} มาตราหลัก)`;
    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML = `<div class="card" style="text-align:center; padding:34px; color:var(--text-muted);">ไม่พบมาตราที่ตรงกับคำค้นหา "${escapeHtml(lookupQuery)}"</div>`;
      return;
    }

    listEl.innerHTML = `
      <div class="grid-2">
        ${filtered.map(item => {
          const sub = getSubjectById(item.subjectId);
          return `
            <article class="law-card">
              <div class="row-between">
                <span class="badge badge-gold">${escapeHtml(item.code)}</span>
                <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
              </div>
              <h4 class="card-title" style="font-size:1rem; margin-top:4px;">${escapeHtml(item.title)}</h4>
              <p style="font-size:0.92rem; color:var(--text-secondary);">${highlightLegalText(item.summary)}</p>
              <div class="tip-callout" style="margin-top:4px;">⚠️ <strong>จุดหลอก:</strong> ${highlightLegalText(item.trap)}</div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function buildSummarySpeechText(summary) {
    const parts = [summary.title];
    if (summary.mentalModel) parts.push('วิธีทำความเข้าใจภาพรวม: ' + summary.mentalModel);
    if (summary.mnemonic) parts.push('สูตรจำรวบรัด: ' + summary.mnemonic.code);
    summary.sections.forEach(sec => {
      parts.push(sec.heading + '. ' + sec.points.join('. '));
    });
    return parts.join('. ');
  }

  function render() {
    stopSpeech();
    isSpeaking = false;
    const state = getState();
    const readCount = SUMMARIES.filter(s => state.readSummaries[s.id]).length;
    const canSpeak = isSpeechSupported();

    let bodyHtml = '';

    if (activeTab === 'summaries') {
      const currentSummary = SUMMARIES.find(s => s.subjectId === activeSubjectId) || SUMMARIES[0];
      const currentSub = getSubjectById(currentSummary.subjectId);
      const isRead = !!state.readSummaries[currentSummary.id];
      const subQCount = getAllQuestions().filter(q => q.subjectId === currentSummary.subjectId).length;
      const totalPoints = currentSummary.sections.reduce((acc, s) => acc + s.points.length, 0);

      bodyHtml = `
        <div class="stack-md">
          <div class="filter-pills">
            ${SUMMARIES.map(sum => {
              const sub = getSubjectById(sum.subjectId);
              const done = !!state.readSummaries[sum.id];
              return `
                <button class="pill ${sum.subjectId === activeSubjectId ? 'active' : ''}" data-sum-sub="${sum.subjectId}">
                  ${sub.icon} ${escapeHtml(sub.shortName)} ${done ? '✓' : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="card">
            <div class="row-between" style="margin-bottom:16px; padding-bottom:14px; border-bottom:1px solid var(--border-color);">
              <div>
                <div class="row-wrap" style="gap:8px; margin-bottom:6px;">
                  <span class="badge" style="background:${currentSub.color}18; color:${currentSub.color};">${currentSub.icon} ${escapeHtml(currentSub.shortName)}</span>
                  <span class="badge badge-gold">📚 ${currentSummary.sections.length} หัวข้อ • ${totalPoints} ประเด็นหลัก</span>
                  <span class="badge">⏱️ อ่านประมาณ ${currentSummary.readMinutes} นาที</span>
                  ${isRead ? '<span class="badge badge-success">✓ อ่านจบแล้ว</span>' : ''}
                </div>
                <h2 class="card-title" style="font-size:1.2rem;">${escapeHtml(currentSummary.title)}</h2>
              </div>
              <div class="row-wrap">
                ${canSpeak ? `<button class="btn btn-outline btn-sm" id="btn-tts-summary">🎧 ฟังเสียงสรุป</button>` : ''}
                <button class="btn btn-outline btn-sm" id="btn-print-sheet">🖨️ พิมพ์ / PDF</button>
                <button class="btn ${isRead ? 'btn-success' : 'btn-gold'} btn-sm" id="btn-toggle-read" data-sum-id="${currentSummary.id}">
                  ${isRead ? '✅ อ่านจบแล้ว' : '☑️ อ่านจบแล้ว'}
                </button>
                <button class="btn btn-outline btn-sm" id="btn-practice-this-sub">📝 ฝึกวิชานี้ (${subQCount} ข้อ)</button>
              </div>
            </div>

            ${currentSummary.mentalModel ? `
              <div class="mental-model-box">
                <div class="mental-model-title">💡 วิธีทำความเข้าใจง่ายๆ ก่อนท่องจำ (เจตนารมณ์กฎหมาย)</div>
                <p style="font-size:0.95rem;">${highlightLegalText(currentSummary.mentalModel)}</p>
              </div>
            ` : ''}

            ${renderHighlightLegend()}

            ${currentSummary.mnemonic ? `
              <div class="mnemonic-box">
                <div class="mnemonic-title">🧠 สูตรจำรวบรัดสำหรับห้องสอบ</div>
                <div class="mnemonic-formula">${escapeHtml(currentSummary.mnemonic.code)}</div>
                <ul style="margin:0; padding-left:20px; font-size:0.93rem; display:flex; flex-direction:column; gap:5px;">
                  ${currentSummary.mnemonic.breakdown.map(b => `<li>${escapeHtml(b)}</li>`).join('')}
                </ul>
              </div>
            ` : ''}

            ${currentSummary.flowchart?.length ? `
              <div style="margin-bottom:16px;">
                <h3 class="card-title" style="font-size:1rem; margin-bottom:10px;">🗺️ ผังลำดับขั้นตอนการทำงาน / การคิดวิเคราะห์ข้อสอบ</h3>
                <div class="flowchart-grid">
                  ${currentSummary.flowchart.map(f => `
                    <div class="flow-step">
                      <div class="flow-step-title">${escapeHtml(f.step)}</div>
                      <div style="font-size:0.88rem; color:var(--text-secondary);">${escapeHtml(f.detail)}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <div class="summary-toc">
              <div class="summary-toc-title">📑 สารบัญข้ามหัวข้อด่วนในวิชานี้</div>
              <div class="summary-toc-grid">
                ${currentSummary.sections.map((sec, idx) => `
                  <button type="button" class="toc-chip" data-jump-to="sum-sec-${idx}">${escapeHtml(sec.heading)}</button>
                `).join('')}
                ${currentSummary.examples?.length ? `<button type="button" class="toc-chip" data-jump-to="sum-examples">⚖️ ตัวอย่างคดีตุ๊กตา (${currentSummary.examples.length})</button>` : ''}
                ${currentSummary.traps?.length ? `<button type="button" class="toc-chip" data-jump-to="sum-traps">⚠️ กับดักข้อสอบ (${currentSummary.traps.length})</button>` : ''}
              </div>
            </div>

            <div id="sum-search-wrap" class="row-between" style="gap:12px; margin-bottom:12px; flex-wrap:wrap;">
              <h3 class="card-title" style="font-size:1rem;">📜 เนื้อหาหลักและมาตราที่ออกสอบครบถ้วน</h3>
              <input id="sum-inline-search" class="input" style="max-width:340px;" value="${escapeHtml(summarySearch)}" placeholder="🔍 ค้นหาคำ/มาตราในสรุปวิชานี้...">
            </div>

            <div id="sum-sections-list">
              ${currentSummary.sections.map((sec, idx) => `
                <div class="legal-section" id="sum-sec-${idx}" data-sec-idx="${idx}">
                  <h4>${escapeHtml(sec.heading)}</h4>
                  <ul>
                    ${sec.points.map(pt => `<li>${highlightLegalText(pt)}</li>`).join('')}
                  </ul>
                </div>
              `).join('')}
            </div>

            ${currentSummary.examples?.length ? `
              <div id="sum-examples" style="margin-top:20px;">
                <h3 class="card-title" style="font-size:1rem; margin-bottom:10px;">⚖️ ตัวอย่างคดีตุ๊กตาจริง & แนววินิจฉัยในห้องสอบ (${currentSummary.examples.length} กรณี)</h3>
                <div class="stack-sm">
                  ${currentSummary.examples.map((ex, idx) => `
                    <div class="case-example-card">
                      <div class="case-example-q">📌 กรณีศึกษาที่ ${idx + 1}: ${highlightLegalText(ex.case)}</div>
                      <div class="case-example-ans"><strong>✅ คำตอบ/แนววินิจฉัย:</strong> ${highlightLegalText(ex.answer)}</div>
                      <div class="case-example-reason">📜 <strong>หลักกฎหมาย:</strong> ${highlightLegalText(ex.reason)}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${currentSummary.traps?.length ? `
              <div id="sum-traps" style="margin-top:20px;">
                <h3 class="card-title" style="font-size:1rem; margin-bottom:10px;">⚠️ กับดักข้อสอบที่คนส่วนใหญ่มักจำสลับ (❌ ผิด vs ✅ ถูก)</h3>
                <div class="stack-sm">
                  ${currentSummary.traps.map(t => `
                    <div class="trap-card">
                      <div class="trap-wrong"><strong>❌ มักเข้าใจผิด:</strong> ${highlightLegalText(t.wrong)}</div>
                      <div class="trap-right"><strong>✅ ที่ถูกต้องตามกฎหมาย:</strong> ${highlightLegalText(t.right)}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    } else if (activeTab === 'lookup') {
      bodyHtml = `
        <div class="stack-md">
          <div class="card">
            <div class="row-between" style="margin-bottom:12px;">
              <div>
                <h3 class="card-title" id="lookup-count">📜 คลังค้นหามาตราฉบับพกพา (${LAW_LOOKUP.length} มาตราหลัก)</h3>
                <p style="font-size:0.86rem; color:var(--text-muted);">พิมพ์เลขมาตรา เช่น <code>ม.25</code>, <code>ม.42</code>, <code>ม.87</code>, <code>ม.157</code> หรือคำสำคัญ เช่น <code>ฝากขัง</code>, <code>โฆษณา</code>, <code>ก.ศ.</code></p>
              </div>
              <button class="btn btn-outline btn-sm" id="btn-print-sheet">🖨️ พิมพ์ / PDF</button>
            </div>
            <div class="grid-2" style="gap:12px; margin-bottom:10px;">
              <input id="lookup-search" class="input" value="${escapeHtml(lookupQuery)}" placeholder="🔍 พิมพ์เลขมาตราหรือคำค้นหา...">
              <select id="lookup-subject" class="select">
                <option value="all">ทุกหมวดวิชา (${SUBJECTS.length} วิชา)</option>
                ${SUBJECTS.map(s => `<option value="${s.id}" ${lookupSubject === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
              </select>
            </div>
            ${renderHighlightLegend(true)}
          </div>
          <div id="lookup-results"></div>
        </div>
      `;
    } else if (activeTab === 'mnemonics') {
      bodyHtml = `
        <div class="stack-md">
          <div class="hero-banner">
            <div style="width:100%;">
              <div class="row-between">
                <div class="hero-badge">🏆 แผนพิชิตภาค ข. เป้าหมาย ≥ ${TARGET_80_STRATEGY.targetPercent}% (${TARGET_80_STRATEGY.targetPoints}+ / ${TARGET_80_STRATEGY.totalPoints} คะแนน)</div>
                <button class="btn btn-gold btn-sm" id="btn-print-sheet">🖨️ พิมพ์คัมภีร์ A4 / PDF</button>
              </div>
              <h3 class="hero-title" style="font-size:1.3rem;">🎯 กลยุทธ์วางงบคะแนนและตัดช้อยส์ข้อสอบกฎหมายศาลยุติธรรม</h3>
              <div class="grid-2" style="margin:14px 0;">
                ${TARGET_80_STRATEGY.budget.map(b => `
                  <div style="padding:12px 14px; border-radius:12px; background:rgba(255,255,255,0.08); border:1px solid rgba(226,184,87,0.35);">
                    <div style="font-size:0.84rem; opacity:0.85;">${escapeHtml(b.part)}</div>
                    <div style="font-family:var(--font-heading); font-size:1.15rem; font-weight:700; color:var(--gold-400); margin:3px 0;">เป้า: ${escapeHtml(b.goal)}</div>
                    <div style="font-size:0.84rem; opacity:0.88;">${escapeHtml(b.reason)}</div>
                  </div>
                `).join('')}
              </div>
              <div style="background:rgba(9,19,38,0.45); border-radius:12px; padding:12px 16px;">
                <strong style="color:var(--gold-400);">⚡ 4 เทคนิคทำข้อสอบให้ได้เกิน 80% ในห้องสอบจริง:</strong>
                <ul style="margin:8px 0 0; padding-left:18px; font-size:0.9rem; display:flex; flex-direction:column; gap:6px; opacity:0.95;">
                  ${TARGET_80_STRATEGY.tactics.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
                </ul>
              </div>
            </div>
          </div>

          <div class="card">
            <h3 class="card-title">🧠 คัมภีร์สูตรจำ & วิธีแยกประเด็นไม่ให้จำสลับทั้ง ${SUBJECTS.length} วิชา (ครบ 4 ขา)</h3>
            <p style="font-size:0.88rem; color:var(--text-muted); margin-top:4px;">รวมเทคนิคจำสั้นๆ ครบทุก พ.ร.บ. สำหรับท่องซ้ำก่อนนอนหรือหน้าห้องสอบ</p>
          </div>
          <div class="stack-sm">
            ${MNEMONIC_CHEATSHEET.map((item, idx) => `
              <div class="mnemonic-box" style="margin-bottom:0;">
                <div class="row-between" style="margin-bottom:6px;">
                  <span class="badge badge-gold">สูตรที่ ${idx + 1} • ${escapeHtml(item.category)}</span>
                </div>
                <h4 class="card-title" style="font-size:1.05rem;">${escapeHtml(item.title)}</h4>
                <div class="mnemonic-formula">${escapeHtml(item.formula)}</div>
                <p style="font-size:0.93rem; color:var(--text-secondary);">💡 <strong>วิธีนำไปใช้ในห้องสอบ:</strong> ${escapeHtml(item.explain)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (activeTab === 'tables') {
      bodyHtml = `
        <div class="stack-md">
          <div class="row-between">
            <h3 class="card-title">⚖️ ตารางเปรียบเทียบจุดออกสอบบ่อย (${COMPARISON_TABLES.length} ชุด)</h3>
            <button class="btn btn-outline btn-sm" id="btn-print-sheet">🖨️ พิมพ์ตาราง / PDF</button>
          </div>
          ${COMPARISON_TABLES.map(tbl => `
            <div class="card">
              <h3 class="card-title" style="margin-bottom:14px;">⚖️ ${escapeHtml(tbl.title)}</h3>
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>${tbl.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
                  </thead>
                  <tbody>
                    ${tbl.rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } else if (activeTab === 'numbers') {
      bodyHtml = `
        <div class="stack-md">
          <div class="card">
            <div class="row-between">
              <div>
                <h3 class="card-title">🔢 รวมตัวเลข ระยะเวลา อายุความ และองค์คณะที่ออกสอบบ่อยที่สุด (${KEY_NUMBERS.length} จุด)</h3>
                <p style="font-size:0.88rem; color:var(--text-muted); margin-top:4px;">ใช้สแกนทบทวนก่อนเข้าห้องสอบ 15 นาที เก็บคะแนนจุดจำแม่นๆ แบบไม่สับสน</p>
              </div>
              <button class="btn btn-outline btn-sm" id="btn-print-sheet">🖨️ พิมพ์ชีท / PDF</button>
            </div>
          </div>
          <div class="grid-2">
            ${KEY_NUMBERS.map(item => `
              <div class="number-card">
                <div class="number-big">${escapeHtml(item.number)}</div>
                <div style="font-weight:500; margin-bottom:6px;">${escapeHtml(item.label)}</div>
                <div style="font-size:0.82rem; color:var(--text-muted);">📜 ${escapeHtml(item.ref)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (activeTab === 'my-notes') {
      bodyHtml = `
        <div class="stack-md">
          <div class="row-between">
            <div>
              <h3 class="card-title">✍️ สมุดโน้ตส่วนตัว (${state.personalNotes.length} เรื่อง)</h3>
              <p style="font-size:0.86rem; color:var(--text-muted);">บันทึกสรุปส่วนตัว สูตรท่องจำ หรือคำพิพากษาฎีกาสำคัญไว้ทบทวน</p>
            </div>
            <button class="btn btn-gold" id="btn-new-note">➕ สร้างโน้ตใหม่</button>
          </div>

          ${state.personalNotes.length === 0 ? `
            <div class="card" style="text-align:center; padding:36px; color:var(--text-muted);">ยังไม่มีโน้ตส่วนตัว กดปุ่ม "สร้างโน้ตใหม่" เพื่อเริ่มบันทึกได้เลย</div>
          ` : `
            <div class="grid-2">
              ${state.personalNotes.map(n => {
                const sub = getSubjectById(n.subjectId);
                return `
                  <article class="card" style="display:flex; flex-direction:column; gap:10px;">
                    <div class="row-between">
                      <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                      <span style="font-size:0.8rem; color:var(--text-muted);">${formatThaiDate(n.updatedAt)}</span>
                    </div>
                    <h4 class="card-title">${escapeHtml(n.title)}</h4>
                    <div style="white-space:pre-line; font-size:0.94rem; color:var(--text-secondary); flex:1;">${escapeHtml(n.content)}</div>
                    <div class="row-wrap" style="padding-top:10px; border-top:1px solid var(--border-color);">
                      <button class="btn btn-outline btn-sm" data-edit-note="${n.id}">✏️ แก้ไข</button>
                      <button class="btn btn-ghost btn-sm" data-del-note="${n.id}" style="color:var(--danger);">ลบ</button>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    }

    container.innerHTML = `
      <div>
        <div class="tabs">
          <button class="tab-btn ${activeTab === 'summaries' ? 'active' : ''}" data-note-tab="summaries">📖 สรุป ${SUBJECTS.length} วิชา (${readCount}/${SUMMARIES.length})</button>
          <button class="tab-btn ${activeTab === 'lookup' ? 'active' : ''}" data-note-tab="lookup">📜 ค้นหามาตรา (${LAW_LOOKUP.length})</button>
          <button class="tab-btn ${activeTab === 'mnemonics' ? 'active' : ''}" data-note-tab="mnemonics">🧠 สูตรจำ 80%+</button>
          <button class="tab-btn ${activeTab === 'tables' ? 'active' : ''}" data-note-tab="tables">⚖️ ตารางเทียบ (${COMPARISON_TABLES.length})</button>
          <button class="tab-btn ${activeTab === 'numbers' ? 'active' : ''}" data-note-tab="numbers">🔢 ตัวเลข (${KEY_NUMBERS.length})</button>
          <button class="tab-btn ${activeTab === 'my-notes' ? 'active' : ''}" data-note-tab="my-notes">✍️ โน้ต (${state.personalNotes.length})</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    container.querySelectorAll('[data-note-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.noteTab;
        render();
      });
    });

    container.querySelectorAll('[data-sum-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSubjectId = btn.dataset.sumSub;
        summarySearch = '';
        render();
      });
    });

    container.querySelectorAll('[data-jump-to]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = container.querySelector(`#${btn.dataset.jumpTo}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    container.querySelector('#sum-inline-search')?.addEventListener('input', (e) => {
      summarySearch = e.target.value.trim().toLowerCase();
      container.querySelectorAll('#sum-sections-list .legal-section').forEach(secEl => {
        const text = secEl.textContent.toLowerCase();
        secEl.style.display = !summarySearch || text.includes(summarySearch) ? '' : 'none';
      });
    });

    wireHighlightLegend(container, () => render());

    container.querySelector('#btn-print-sheet')?.addEventListener('click', () => {
      window.print();
    });

    container.querySelector('#btn-tts-summary')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (isSpeaking) {
        stopSpeech();
        isSpeaking = false;
        btn.textContent = '🎧 ฟังเสียงสรุป';
        btn.classList.remove('tts-playing');
        return;
      }
      const currentSummary = SUMMARIES.find(s => s.subjectId === activeSubjectId) || SUMMARIES[0];
      const ok = speakThai(buildSummarySpeechText(currentSummary), () => {
        isSpeaking = false;
        btn.textContent = '🎧 ฟังเสียงสรุป';
        btn.classList.remove('tts-playing');
      });
      if (ok) {
        isSpeaking = true;
        btn.textContent = '⏹️ หยุดอ่านเสียง';
        btn.classList.add('tts-playing');
      }
    });

    container.querySelector('#btn-toggle-read')?.addEventListener('click', (e) => {
      const nowRead = toggleSummaryRead(e.currentTarget.dataset.sumId);
      showToast(nowRead ? 'บันทึกว่าอ่านสรุปวิชานี้จบแล้ว!' : 'ยกเลิกสถานะอ่านจบแล้ว');
      render();
    });

    container.querySelector('#btn-practice-this-sub')?.addEventListener('click', () => {
      navigate('exam', { autoMode: 'subject', subjectId: activeSubjectId });
    });

    if (activeTab === 'lookup') {
      const listEl = container.querySelector('#lookup-results');
      const countEl = container.querySelector('#lookup-count');
      renderLookupCards(listEl, countEl);
      container.querySelector('#lookup-search')?.addEventListener('input', (e) => {
        lookupQuery = e.target.value;
        renderLookupCards(listEl, countEl);
      });
      container.querySelector('#lookup-subject')?.addEventListener('change', (e) => {
        lookupSubject = e.target.value;
        renderLookupCards(listEl, countEl);
      });
    }

    container.querySelector('#btn-new-note')?.addEventListener('click', () => openNoteModal(null));

    container.querySelectorAll('[data-edit-note]').forEach(btn => {
      btn.addEventListener('click', () => {
        const note = getState().personalNotes.find(n => n.id === btn.dataset.editNote);
        if (note) openNoteModal(note);
      });
    });

    container.querySelectorAll('[data-del-note]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!confirm('ลบโน้ตนี้ใช่หรือไม่?')) return;
        deletePersonalNote(btn.dataset.delNote);
        showToast('ลบโน้ตเรียบร้อยแล้ว');
        render();
      });
    });
  }

  render();
}
