export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatSeconds(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatThaiDate(isoDateStr) {
  if (!isoDateStr) return '-';
  const d = new Date(isoDateStr);
  if (Number.isNaN(d.getTime())) return isoDateStr;
  return d.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2800);
}

export function openModal(title, bodyHtml, onMount) {
  const overlay = document.getElementById('modal-overlay');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  if (!overlay || !titleEl || !bodyEl) return;
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  overlay.hidden = false;
  if (typeof onMount === 'function') onMount(bodyEl);
}

export function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay) overlay.hidden = true;
}

export const THAI_OPTION_LABELS = ['ก', 'ข', 'ค', 'ง'];

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeech() {
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakThai(text, onEnd) {
  if (!isSpeechSupported()) {
    showToast('เบราว์เซอร์นี้ไม่รองรับการอ่านออกเสียง');
    return false;
  }
  window.speechSynthesis.cancel();
  const clean = String(text || '').replace(/[#*•]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'th-TH';
  utter.rate = 1.0;
  const voices = window.speechSynthesis.getVoices() || [];
  const thaiVoice = voices.find(v => (v.lang || '').toLowerCase().startsWith('th'));
  if (thaiVoice) utter.voice = thaiVoice;
  utter.onend = () => { if (typeof onEnd === 'function') onEnd(); };
  utter.onerror = () => { if (typeof onEnd === 'function') onEnd(); };
  window.speechSynthesis.speak(utter);
  return true;
}

// ==================== 4-COLOR SMART LEGAL HIGHLIGHTER ====================
const HL_STORAGE_KEY = 'coj_highlight_prefs_v1';

const DEFAULT_HL_PREFS = {
  enabled: true,
  critical: true,
  number: true,
  statute: true,
  concept: true
};

export function getHighlightPrefs() {
  try {
    const raw = localStorage.getItem(HL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HL_PREFS };
    return { ...DEFAULT_HL_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_HL_PREFS };
  }
}

export function updateHighlightPrefs(patch) {
  const next = { ...getHighlightPrefs(), ...patch };
  try {
    localStorage.setItem(HL_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

const HL_RULES = [
  {
    type: 'critical',
    // 🔴 จำขึ้นใจ! ข้อยกเว้น / ข้อห้าม / ผลทางกฎหมายรุนแรง
    pattern: '(?:ตกเป็นโมฆะทั้งหมด|ตกเป็นโมฆะ|เป็นโมฆะทั้งหมด|เป็นโมฆะ|ไม่เป็นโมฆะ|เป็นโมฆียะ|โมฆียะ|โมฆะ|ฟ้องร้องบังคับคดีไม่ได้|ฟ้องร้องให้บังคับคดีหาได้ไม่|ห้ามฟ้องตัวเจ้าหน้าที่(?:โดยตรง)?|ห้ามมิให้|ห้ามไม่ให้|ห้ามตั้งศาลเฉพาะกิจ|ห้ามย้ายผู้พิพากษา|ห้ามนำหลักลูกหนี้ร่วม|ห้ามนำไปสืบ|ห้ามรับฟังเด็ดขาด|ศาลยก(?:อายุความ)?ขึ้นอ้างเองไม่ได้|เป็นที่สุด|เว้นแต่|ข้อยกเว้น(?:สำคัญ)?|ประมาทเลินเล่ออย่างร้ายแรง|โดยทุจริต|หลุดพ้น(?:เฉพาะ)?|จำเลยต้องมาแสดงตน|ไม่ถูกผู้สืบสันดานตัดสิทธิ|ไม่ถูกบุตรตัดสิทธิ|ไม่มีสิทธิรับบำเหน็จบำนาญ|มีสิทธิรับบำเหน็จบำนาญ|สั่งเปลี่ยนผลคำพิพากษาไม่ได้)'
  },
  {
    type: 'number',
    // 🟡 ตัวเลข / ระยะเวลา / อายุความ / ทุนทรัพย์ / อัตราโทษ / ดอกเบี้ย
    pattern: '(?:(?:ไม่เกิน|ตั้งแต่|กว่า|เกิน|อย่างน้อย|อย่างสูง|ภายใน|รวมไม่เกิน|คราวละไม่เกิน)?\\s*(?:\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(?:บาท|วันทำการ|วัน|ชั่วโมง|ชม\\.|เดือน|ปีบริบูรณ์|ปี|เท่า|คน|ครั้ง|คราว|ผัด|สถาน|ลำดับ|ข้อ|วาระ|%|เปอร์เซ็นต์)|ร้อยละ\\s*\\d+(?:\\.\\d+)?(?:\\s*ต่อปี)?|คนที่\\s*5[0-2]|15\\+15|9-9-30|1\\s*/\\s*10\\s*ปี|3\\s*/\\s*10\\s*ปี|6\\s*เดือน|48\\s*ชั่วโมง|1/2|2/3|3\\s*ใน\\s*4)'
  },
  {
    type: 'statute',
    // 🔵 เลขมาตรา / องค์กรศาล / ตำแหน่งสำคัญ
    pattern: '(?:(?:มาตรา|ม\\.)\\s*\\d+(?:/\\d+)?(?:\\s*(?:ทวิ|ตรี|จัตวา|เบญจ|ฉ|สัตต))?(?:\\s*(?:วรรค(?:หนึ่ง|สอง|สาม|สี่|ท้าย|\\d+)|ว\\.\\d+|\\(\\d+\\)))?|ก\\.ต\\.|ก\\.บ\\.ศ\\.|ก\\.ศ\\.|ป\\.ป\\.ช\\.|ป\\.ป\\.ท\\.|สคบ\\.|ประธานศาลฎีกา|ประธานศาลอุทธรณ์|ศาลอุทธรณ์คดีชำนัญพิเศษ|ศาลฎีกาแผนกคดีอาญาของผู้ดำรงตำแหน่งทางการเมือง|คณะกรรมการวินิจฉัยชี้ขาดอำนาจหน้าที่ระหว่างศาล|เจ้าพนักงานคดี(?:ปฏิบัติการ)?|อัยการสูงสุด|ศาลรัฐธรรมนูญ|ศาลปกครอง|ศาลแขวง|ศาลจังหวัด)'
  },
  {
    type: 'concept',
    // 🟢 หลักกฎหมาย / สิทธิประโยชน์ / สูตรสำคัญ
    pattern: '(?:ระบบไต่สวน(?:เต็มรูปแบบ)?|ระบบกล่าวหา|Strict Liability|Reverse Burden of Proof|Class Action|Opt-out|Confidentiality|Therapeutic Justice|Value-based Confiscation|Piercing the Corporate Veil|Pure Economic Loss|Non-Compete(?: Clause)?|Contra Proferentem|กลับภาระการพิสูจน์|พิพากษาเกินคำขอได้|ฟ้องด้วยวาจา|ยกเว้นค่าฤชาธรรมเนียม|ค่าเสียหาย(?:เชิงลงโทษ|เพื่อการลงโทษ)|เจาะม่านนิติบุคคล|ครอบครองปรปักษ์|สมรสเท่าเทียม|ลาภมิควรได้|รับช่วงสิทธิ|สินสมรส|สินส่วนตัว|ไกล่เกลี่ยก่อนฟ้อง|รอการลงโทษ|สันนิษฐานว่า(?:เป็นผู้)?บริสุทธิ์|ไม่นับวันแรก|วันเริ่มทำงานใหม่|ผัดฟ้องฝากขัง|ผัดฟ้อง|ฝากขัง|บังคับ(?:ได้เพียง)?เท่าที่เป็นธรรม|ดุลยภาพแห่งสิทธิ|นิติกรรมอำพราง|สำคัญผิดในสาระสำคัญ|สำคัญผิดในคุณสมบัติ|มรดกแทนที่|พินัยกรรมแบบเขียนเองทั้งฉบับ|พินัยกรรมแบบธรรมดา)'
  }
];

export function highlightLegalText(text = '') {
  const escaped = escapeHtml(text);
  const prefs = getHighlightPrefs();
  if (!prefs.enabled) return escaped;

  const activeRules = HL_RULES.filter(r => prefs[r.type]);
  if (!activeRules.length) return escaped;

  const combined = new RegExp(
    activeRules.map(r => `(?<${r.type}>${r.pattern})`).join('|'),
    'g'
  );

  return escaped.replace(combined, (match, ...args) => {
    const groups = args[args.length - 1];
    if (!groups) return match;
    for (const r of activeRules) {
      if (groups[r.type] !== undefined) {
        return `<mark class="hl hl-${r.type}">${match}</mark>`;
      }
    }
    return match;
  });
}

export function renderHighlightLegend(compact = false) {
  const p = getHighlightPrefs();
  const chips = [
    { key: 'critical', cls: 'hl-critical', label: '🔴 จำขึ้นใจ / ข้อยกเว้น / โมฆะ' },
    { key: 'number', cls: 'hl-number', label: '🟡 ตัวเลข / ระยะเวลา / อายุความ' },
    { key: 'statute', cls: 'hl-statute', label: '🔵 เลขมาตรา / องค์กรศาล' },
    { key: 'concept', cls: 'hl-concept', label: '🟢 หลักกฎหมาย / สิทธิสำคัญ' }
  ];
  return `
    <div class="hl-legend-bar ${compact ? 'compact' : ''}">
      <div class="hl-legend-chips">
        <button type="button" class="hl-toggle-btn ${p.enabled ? 'active' : ''}" data-hl-toggle="enabled" title="เปิดหรือปิดสีไฮไลท์ทั้งหมด">
          🖍️ ${p.enabled ? 'ไฮไลท์: เปิด' : 'ไฮไลท์: ปิด'}
        </button>
        ${p.enabled ? chips.map(c => `
          <button type="button" class="hl-chip ${c.cls} ${p[c.key] ? 'on' : 'off'}" data-hl-toggle="${c.key}" title="คลิกเพื่อเปิด/ปิดไฮไลท์สีนี้">
            ${c.label}
          </button>
        `).join('') : '<span style="font-size:0.8rem; color:var(--text-muted);">กดเปิดเพื่อไฮไลท์คำสำคัญแยกสีอัตโนมัติ</span>'}
      </div>
    </div>
  `;
}

export function wireHighlightLegend(rootEl, onChange) {
  if (!rootEl) return;
  rootEl.querySelectorAll('[data-hl-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.hlToggle;
      const cur = getHighlightPrefs();
      updateHighlightPrefs({ [key]: !cur[key] });
      if (typeof onChange === 'function') onChange();
    });
  });
}
