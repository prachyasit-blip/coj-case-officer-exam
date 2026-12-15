import {
  getState,
  updateSettings,
  exportStateJson,
  importStateJson,
  resetAllProgress
} from '../storage.js';
import { escapeHtml, showToast } from '../utils.js';

export function renderSettings(container) {
  function render() {
    const state = getState();
    container.innerHTML = `
      <div class="stack-md" style="max-width:780px;">
        <!-- Exam Target Settings -->
        <div class="card">
          <h3 class="card-title" style="margin-bottom:14px;">🎯 ตั้งค่าเป้าหมายวันสอบ (เลือกด่วนหรือระบุเอง)</h3>
          <div class="row-wrap" style="margin-bottom:14px;">
            <span style="font-size:0.86rem; color:var(--text-muted);">วันเสาร์ที่คาดการณ์ (ม.ค. 2570):</span>
            <button type="button" class="pill ${state.examDate === '2027-01-16' ? 'active' : ''}" data-preset-date="2027-01-16">เสาร์ 16 ม.ค. 2570</button>
            <button type="button" class="pill ${state.examDate === '2027-01-23' ? 'active' : ''}" data-preset-date="2027-01-23">เสาร์ 23 ม.ค. 2570</button>
            <button type="button" class="pill ${state.examDate === '2027-01-30' ? 'active' : ''}" data-preset-date="2027-01-30">เสาร์ 30 ม.ค. 2570</button>
            <button type="button" class="pill ${!state.examDate ? 'active' : ''}" data-preset-date="">รอประกาศวันสอบ</button>
          </div>
          <form id="settings-form">
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label" for="set-exam-date">วันสอบเป้าหมาย (นับถอยหลังบนแถบด้านข้าง)</label>
                <input type="date" id="set-exam-date" name="examDate" class="input" value="${escapeHtml(state.examDate)}">
              </div>
              <div class="form-group">
                <label class="form-label" for="set-daily-goal">เป้าหมายเวลาอ่านหนังสือต่อวัน (นาที)</label>
                <input type="number" id="set-daily-goal" name="dailyGoalMinutes" class="input" min="15" max="600" step="15" value="${state.dailyGoalMinutes}">
              </div>
            </div>
            <button type="submit" class="btn btn-gold">💾 บันทึกการตั้งค่า</button>
          </form>
        </div>

        <!-- Backup & Restore -->
        <div class="card">
          <h3 class="card-title" style="margin-bottom:6px;">💾 สำรองข้อมูล & กู้คืนข้อมูล (Export / Import JSON)</h3>
          <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:16px;">
            ข้อมูลทั้งหมด (ประวัติคะแนน ข้อสอบที่เพิ่มเอง โน้ตส่วนตัว Flashcards และตารางอ่าน) ถูกบันทึกอัตโนมัติในเบราว์เซอร์ของคุณ สามารถส่งออกเป็นไฟล์ <code>.json</code> เพื่อเก็บสำรองหรือย้ายเครื่องได้ทุกเมื่อ
          </p>
          <div class="row-wrap">
            <button class="btn btn-primary" id="btn-export-json">⬇️ ส่งออกไฟล์สำรอง (.json)</button>
            <label class="btn btn-outline" style="cursor:pointer;">
              ⬆️ นำเข้าไฟล์สำรอง (.json)
              <input type="file" id="input-import-json" accept="application/json,.json" hidden>
            </label>
          </div>
        </div>

        <!-- Danger Zone -->
        <div class="card" style="border-color: var(--danger);">
          <h3 class="card-title" style="color:var(--danger); margin-bottom:6px;">⚠️ รีเซ็ตข้อมูลความคืบหน้าทั้งหมด</h3>
          <p style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:14px;">
            ล้างคะแนนสอบ ข้อสอบส่วนตัว Flashcards ส่วนตัว โน้ต และแผนอ่านหนังสือกลับไปเป็นค่าเริ่มต้น (แนะนำให้ส่งออกไฟล์สำรองก่อน)
          </p>
          <button class="btn btn-danger" id="btn-reset-all">🗑️ รีเซ็ตข้อมูลทั้งหมด</button>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-preset-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.presetDate;
        updateSettings({ examDate: val });
        showToast(val ? `ตั้งเป้าหมายวันสอบเป็น ${btn.textContent} แล้ว!` : 'เปลี่ยนเป็นโหมด "รอประกาศวันสอบ" แล้ว');
        render();
      });
    });

    container.querySelector('#settings-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      updateSettings({
        examDate: fd.get('examDate'),
        dailyGoalMinutes: Number(fd.get('dailyGoalMinutes'))
      });
      showToast('บันทึกเป้าหมายวันสอบเรียบร้อยแล้ว!');
      render();
    });

    container.querySelector('#btn-export-json')?.addEventListener('click', () => {
      const json = exportStateJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `สอบติดเจ้าพนักงานคดี-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('ดาวน์โหลดไฟล์สำรองข้อมูลเรียบร้อยแล้ว');
    });

    container.querySelector('#input-import-json')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          importStateJson(String(reader.result));
          showToast('นำเข้าไฟล์สำรองข้อมูลเรียบร้อยแล้ว!');
          render();
        } catch (err) {
          showToast('นำเข้าไม่สำเร็จ: ' + err.message);
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    container.querySelector('#btn-reset-all')?.addEventListener('click', () => {
      if (!confirm('ยืนยันรีเซ็ตข้อมูลความคืบหน้า ข้อสอบส่วนตัว และโน้ตทั้งหมดใช่หรือไม่?')) return;
      resetAllProgress();
      showToast('รีเซ็ตข้อมูลทั้งหมดกลับเป็นค่าเริ่มต้นแล้ว');
      render();
    });
  }

  render();
}
