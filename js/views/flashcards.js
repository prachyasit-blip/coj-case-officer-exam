import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import {
  getAllFlashcards,
  getState,
  getDueFlashcardIds,
  setFlashcardStatus,
  addCustomFlashcard,
  deleteCustomFlashcard
} from '../storage.js';
import { escapeHtml, openModal, closeModal, showToast, speakThai, stopSpeech, isSpeechSupported, getTodayKey } from '../utils.js';

let keyListener = null;

export function detachFlashcardKeys() {
  if (keyListener) {
    window.removeEventListener('keydown', keyListener);
    keyListener = null;
  }
}

export function renderFlashcards(container, { params = {} } = {}) {
  detachFlashcardKeys();
  let subjectFilter = 'all';
  let statusFilter = params.filter === 'due' ? 'due' : 'all'; // all | due | unmastered | mastered
  let currentIndex = 0;
  let flipped = false;

  function openAddCardModal() {
    openModal('➕ สร้าง Flashcard ใหม่', `
      <form id="add-fc-form">
        <div class="form-group">
          <label class="form-label">หมวดวิชา</label>
          <select name="subjectId" class="select" required>
            ${SUBJECTS.map(s => `<option value="${s.id}">${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">ด้านหน้า (คำถาม / ประเด็นกฎหมาย) *</label>
          <textarea name="front" class="textarea" required placeholder="เช่น อายุความฟ้องคดีสินค้าไม่ปลอดภัยคือกี่ปี?"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">ด้านหลัง (คำตอบ / ตัวบทหลัก) *</label>
          <textarea name="back" class="textarea" required placeholder="เช่น 3 ปีนับแต่รู้ หรือ 10 ปีนับแต่วันขาย"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">อ้างอิงมาตรา</label>
          <input name="citation" class="input" placeholder="เช่น พ.ร.บ.สินค้าไม่ปลอดภัย ม.12">
        </div>
        <div class="row-between">
          <button type="button" class="btn btn-outline" id="cancel-fc-btn">ยกเลิก</button>
          <button type="submit" class="btn btn-gold">💾 บันทึกการ์ด</button>
        </div>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#cancel-fc-btn')?.addEventListener('click', closeModal);
      modalEl.querySelector('#add-fc-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        addCustomFlashcard({
          subjectId: fd.get('subjectId'),
          front: String(fd.get('front')).trim(),
          back: String(fd.get('back')).trim(),
          citation: String(fd.get('citation') || 'การ์ดส่วนตัว').trim()
        });
        closeModal();
        showToast('สร้าง Flashcard ใหม่เรียบร้อยแล้ว!');
        currentIndex = 0;
        flipped = false;
        render();
      });
    });
  }

  function getDeck() {
    const state = getState();
    const dueSet = new Set(getDueFlashcardIds());
    return getAllFlashcards().filter(c => {
      if (subjectFilter !== 'all' && c.subjectId !== subjectFilter) return false;
      const st = state.flashcardStatus[c.id] || 'new';
      if (statusFilter === 'due' && !dueSet.has(c.id)) return false;
      if (statusFilter === 'unmastered' && st === 'mastered') return false;
      if (statusFilter === 'mastered' && st !== 'mastered') return false;
      return true;
    });
  }

  function render() {
    const state = getState();
    const allCards = getAllFlashcards();
    const dueIds = getDueFlashcardIds();
    const deck = getDeck();
    if (currentIndex >= deck.length) currentIndex = Math.max(0, deck.length - 1);

    const card = deck[currentIndex];
    const masteredTotal = allCards.filter(c => state.flashcardStatus[c.id] === 'mastered').length;
    const learningTotal = allCards.filter(c => state.flashcardStatus[c.id] === 'learning').length;

    container.innerHTML = `
      <div class="stack-md">
        <!-- Controls & Stats -->
        <div class="card">
          <div class="row-between" style="margin-bottom:14px;">
            <div>
              <h2 class="card-title">🃏 Flashcards ทบทวนมาตราสำคัญ</h2>
              <p style="font-size:0.86rem; color:var(--text-muted);">
                จำแม่นแล้ว <strong>${masteredTotal}/${allCards.length} ใบ</strong> • กำลังทบทวน ${learningTotal} ใบ • ใช้คีย์บอร์ด <kbd>Space</kbd> พลิกการ์ด / <kbd>←</kbd> <kbd>→</kbd> เปลี่ยนใบ
              </p>
            </div>
            <button class="btn btn-gold btn-sm" id="btn-add-fc">➕ สร้างการ์ดใหม่</button>
          </div>
          <div class="grid-2" style="gap:12px;">
            <select id="fc-subject-filter" class="select">
              <option value="all">ทุกหมวดวิชา (${allCards.length} ใบ)</option>
              ${SUBJECTS.map(s => `<option value="${s.id}" ${subjectFilter === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
            </select>
            <select id="fc-status-filter" class="select">
              <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>แสดงทั้งหมด</option>
              <option value="due" ${statusFilter === 'due' ? 'selected' : ''}>🔥 ถึงรอบทบทวน SRS วันนี้ (${dueIds.length} ใบ)</option>
              <option value="unmastered" ${statusFilter === 'unmastered' ? 'selected' : ''}>เฉพาะใบที่ยังไม่แม่น (แนะนำ)</option>
              <option value="mastered" ${statusFilter === 'mastered' ? 'selected' : ''}>เฉพาะใบที่จำแม่นแล้ว</option>
            </select>
          </div>
        </div>

        ${!card ? `
          <div class="card" style="text-align:center; padding:48px 20px;">
            <div style="font-size:2.4rem; margin-bottom:8px;">🎉</div>
            <h3 class="card-title">ไม่มีการ์ดค้างในตัวกรองนี้แล้ว!</h3>
            <p style="color:var(--text-muted); margin:8px 0 16px;">ลองเปลี่ยนตัวกรองเป็น "แสดงทั้งหมด" หรือสร้างการ์ดเพิ่มเองได้เลย</p>
            <button class="btn btn-outline" id="fc-reset-filter">แสดงการ์ดทั้งหมด</button>
          </div>
        ` : (() => {
          const sub = getSubjectById(card.subjectId);
          const status = state.flashcardStatus[card.id] || 'new';
          const srsInfo = state.flashcardSrs?.[card.id];
          const today = getTodayKey();
          const srsBadge = srsInfo?.nextReviewDate
            ? (srsInfo.nextReviewDate <= today
              ? '<span class="badge badge-danger">🔥 ถึงรอบทบทวนวันนี้</span>'
              : `<span class="badge">🧠 รอบถัดไป: อีก ${srsInfo.interval} วัน</span>`)
            : '';
          const statusLabel = status === 'mastered'
            ? '<span class="badge badge-success">จำแม่นแล้ว</span>'
            : status === 'learning'
              ? '<span class="badge badge-warning">กำลังทบทวน</span>'
              : '<span class="badge">การ์ดใหม่</span>';
          return `
            <div class="flashcard-stage" id="fc-touch-stage">
              <div class="row-between" style="margin-bottom:10px;">
                <span style="font-weight:600; color:var(--text-secondary);">ใบที่ ${currentIndex + 1} / ${deck.length}</span>
                <div class="row-wrap" style="gap:8px;">
                  ${isSpeechSupported() ? `<button class="btn btn-outline btn-sm" id="btn-tts-fc">🎧 ฟังเสียง</button>` : ''}
                  ${srsBadge}
                  ${statusLabel}
                  ${card.isCustom ? `<button class="btn btn-ghost btn-sm" id="btn-del-fc" style="color:var(--danger);">ลบการ์ดนี้</button>` : ''}
                </div>
              </div>

              <div class="flashcard-inner ${flipped ? 'flipped' : ''}" id="fc-card-box">
                <div class="flashcard-face flashcard-front">
                  <div class="row-between">
                    <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                    <span class="badge">คำถาม</span>
                  </div>
                  <div class="flashcard-content">${escapeHtml(card.front)}</div>
                  <div class="flashcard-hint">👆 คลิกที่การ์ด หรือกด Spacebar เพื่อเปิดดูคำตอบและมาตราอ้างอิง</div>
                </div>

                <div class="flashcard-face flashcard-back">
                  <div class="row-between">
                    <span class="badge badge-gold">📜 ${escapeHtml(card.citation)}</span>
                    <span class="badge" style="background:rgba(255,255,255,0.12); color:#fff;">คำตอบ</span>
                  </div>
                  <div class="flashcard-content">${escapeHtml(card.back)}</div>
                  <div class="flashcard-hint">ให้คะแนนความจำด้านล่างเพื่อจัดคิวทบทวน</div>
                </div>
              </div>

              <div class="card" style="margin-top:16px;">
                <div class="row-between" style="gap:10px;">
                  <button class="btn btn-outline" id="fc-prev" ${currentIndex === 0 ? 'disabled' : ''}>← ก่อนหน้า</button>
                  <div class="row-wrap" style="justify-content:center;">
                    <button class="btn btn-danger btn-sm" data-rate="new">😓 ยังจำไม่ได้</button>
                    <button class="btn btn-outline btn-sm" data-rate="learning">🤔 พอจำได้</button>
                    <button class="btn btn-success btn-sm" data-rate="mastered">✅ แม่นแล้ว!</button>
                  </div>
                  <button class="btn btn-primary" id="fc-next" ${currentIndex >= deck.length - 1 ? 'disabled' : ''}>ถัดไป →</button>
                </div>
              </div>
            </div>
          `;
        })()}
      </div>
    `;

    container.querySelector('#fc-subject-filter')?.addEventListener('change', (e) => {
      subjectFilter = e.target.value;
      currentIndex = 0;
      flipped = false;
      render();
    });

    container.querySelector('#fc-status-filter')?.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      currentIndex = 0;
      flipped = false;
      render();
    });

    container.querySelector('#btn-add-fc')?.addEventListener('click', openAddCardModal);
    container.querySelector('#fc-reset-filter')?.addEventListener('click', () => {
      subjectFilter = 'all';
      statusFilter = 'all';
      currentIndex = 0;
      flipped = false;
      render();
    });

    container.querySelector('#fc-card-box')?.addEventListener('click', () => {
      flipped = !flipped;
      container.querySelector('#fc-card-box')?.classList.toggle('flipped', flipped);
    });

    // Touch swipe left/right on mobile
    const touchStage = container.querySelector('#fc-touch-stage');
    if (touchStage) {
      let startX = 0;
      touchStage.addEventListener('touchstart', (e) => {
        startX = e.changedTouches[0]?.clientX || 0;
      }, { passive: true });
      touchStage.addEventListener('touchend', (e) => {
        const endX = e.changedTouches[0]?.clientX || 0;
        const dx = endX - startX;
        if (Math.abs(dx) > 55) {
          stopSpeech();
          if (dx < 0 && currentIndex < deck.length - 1) {
            currentIndex += 1;
            flipped = false;
            render();
          } else if (dx > 0 && currentIndex > 0) {
            currentIndex -= 1;
            flipped = false;
            render();
          }
        }
      }, { passive: true });
    }

    container.querySelector('#btn-tts-fc')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!card) return;
      const text = flipped ? `${card.back}. อ้างอิง ${card.citation}` : card.front;
      speakThai(text);
    });

    container.querySelector('#fc-prev')?.addEventListener('click', () => {
      stopSpeech();
      if (currentIndex > 0) {
        currentIndex -= 1;
        flipped = false;
        render();
      }
    });

    container.querySelector('#fc-next')?.addEventListener('click', () => {
      stopSpeech();
      if (currentIndex < deck.length - 1) {
        currentIndex += 1;
        flipped = false;
        render();
      }
    });

    container.querySelectorAll('[data-rate]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!card) return;
        const status = btn.dataset.rate;
        setFlashcardStatus(card.id, status);
        const msg = status === 'mastered' ? 'ยอดเยี่ยม! บันทึกว่าจำแม่นแล้ว' : status === 'learning' ? 'บันทึกไว้ในกลุ่มทบทวนซ้ำ' : 'เก็บไว้ทบทวนใหม่อีกครั้ง';
        showToast(msg);
        flipped = false;
        if (currentIndex < deck.length - 1) currentIndex += 1;
        render();
      });
    });

    container.querySelector('#btn-del-fc')?.addEventListener('click', () => {
      if (!card || !confirm('ลบ Flashcard ส่วนตัวใบนี้ใช่หรือไม่?')) return;
      deleteCustomFlashcard(card.id);
      showToast('ลบการ์ดเรียบร้อยแล้ว');
      flipped = false;
      render();
    });
  }

  keyListener = (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      flipped = !flipped;
      container.querySelector('#fc-card-box')?.classList.toggle('flipped', flipped);
    } else if (e.code === 'ArrowRight') {
      const deck = getDeck();
      if (currentIndex < deck.length - 1) {
        currentIndex += 1;
        flipped = false;
        render();
      }
    } else if (e.code === 'ArrowLeft') {
      if (currentIndex > 0) {
        currentIndex -= 1;
        flipped = false;
        render();
      }
    }
  };
  window.addEventListener('keydown', keyListener);

  render();
}
