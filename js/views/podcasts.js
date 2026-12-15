import { PODCAST_PARTS } from '../../data/podcasts.js';
import { escapeHtml, formatSeconds, showToast } from '../utils.js';

const POS_STORAGE_KEY = 'coj_podcast_positions_v1';

function loadPositions() {
  try {
    return JSON.parse(localStorage.getItem(POS_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePosition(partId, sec) {
  try {
    const map = loadPositions();
    map[partId] = Math.floor(sec);
    localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

let audioEl = null;
let currentPartId = PODCAST_PARTS[0]?.id || 'part1';
let playbackRate = 1.0;
let autoNext = true;

function getOrCreateAudio() {
  if (!audioEl) {
    audioEl = document.getElementById('global-podcast-audio');
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.id = 'global-podcast-audio';
      audioEl.preload = 'metadata';
      document.body.appendChild(audioEl);
    }
  }
  return audioEl;
}

function updateMediaSession(part, audio, onSwitchPart) {
  if (!('mediaSession' in navigator) || !part) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: part.title,
      artist: 'สอบติดเจ้าพนักงานคดี ศาลยุติธรรม (คุณแพร & คุณนิวัฒน์)',
      album: part.badge,
      artwork: [
        { src: './assets/icon.svg', sizes: '512x512', type: 'image/svg+xml' }
      ]
    });
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('seekbackward', () => {
      audio.currentTime = Math.max(0, audio.currentTime - 15);
    });
    navigator.mediaSession.setActionHandler('seekforward', () => {
      audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 15);
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      const idx = PODCAST_PARTS.findIndex(p => p.id === part.id);
      if (idx >= 0 && idx < PODCAST_PARTS.length - 1) {
        onSwitchPart(PODCAST_PARTS[idx + 1].id, true);
      }
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      const idx = PODCAST_PARTS.findIndex(p => p.id === part.id);
      if (idx > 0) {
        onSwitchPart(PODCAST_PARTS[idx - 1].id, true);
      }
    });
  } catch {}
}

export function renderPodcasts(container) {
  const audio = getOrCreateAudio();
  const totalSec = PODCAST_PARTS.reduce((acc, p) => acc + (p.durationSec || 0), 0);
  const totalHours = (totalSec / 3600).toFixed(1);

  function getCurrentPart() {
    return PODCAST_PARTS.find(p => p.id === currentPartId) || PODCAST_PARTS[0];
  }

  function loadPart(partId, autoplay = false, seekSec = null) {
    const part = PODCAST_PARTS.find(p => p.id === partId);
    if (!part) return;
    const changing = currentPartId !== partId || !audio.src.endsWith(part.filename);
    currentPartId = partId;

    if (changing) {
      audio.src = part.src;
      audio.playbackRate = playbackRate;
      const savedPos = seekSec !== null ? seekSec : (loadPositions()[part.id] || 0);
      audio.onloadedmetadata = () => {
        if (savedPos > 3 && savedPos < (audio.duration || Infinity) - 5) {
          audio.currentTime = savedPos;
        }
        syncProgressUi();
      };
    } else if (seekSec !== null) {
      audio.currentTime = seekSec;
    }

    updateMediaSession(part, audio, loadPart);
    if (autoplay) {
      audio.play().catch(() => {});
    }
    render();
  }

  function syncProgressUi() {
    const cur = audio.currentTime || 0;
    const dur = audio.duration || getCurrentPart()?.durationSec || 0;
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;

    const curEl = container.querySelector('#pod-cur-time');
    const durEl = container.querySelector('#pod-dur-time');
    const seekEl = container.querySelector('#pod-seek-range');
    const playBtn = container.querySelector('#pod-play-btn');

    if (curEl) curEl.textContent = formatSeconds(cur);
    if (durEl) durEl.textContent = formatSeconds(dur);
    if (seekEl && !seekEl.matches(':active')) seekEl.value = String(pct);
    if (playBtn) playBtn.textContent = audio.paused ? '▶️ เล่นพอดแคสต์' : '⏸️ หยุดชั่วคราว';

    // Highlight active chapter
    const part = getCurrentPart();
    if (part?.chapters?.length) {
      let activeIdx = 0;
      for (let i = 0; i < part.chapters.length; i++) {
        if (cur >= part.chapters[i].startSec - 1) activeIdx = i;
      }
      container.querySelectorAll('[data-chap-idx]').forEach(el => {
        el.classList.toggle('active', Number(el.dataset.chapIdx) === activeIdx);
      });
    }
  }

  // Bind audio events safely (replace handlers to avoid duplicates)
  audio.ontimeupdate = () => {
    if (currentPartId && audio.currentTime > 0) {
      if (Math.floor(audio.currentTime) % 5 === 0) {
        savePosition(currentPartId, audio.currentTime);
      }
    }
    syncProgressUi();
  };
  audio.onplay = syncProgressUi;
  audio.onpause = () => {
    if (currentPartId) savePosition(currentPartId, audio.currentTime);
    syncProgressUi();
  };
  audio.onended = () => {
    savePosition(currentPartId, 0);
    if (autoNext) {
      const idx = PODCAST_PARTS.findIndex(p => p.id === currentPartId);
      if (idx >= 0 && idx < PODCAST_PARTS.length - 1) {
        showToast(`จบ ${PODCAST_PARTS[idx].badge} — เล่นพาร์ทถัดไปอัตโนมัติ!`);
        loadPart(PODCAST_PARTS[idx + 1].id, true, 0);
        return;
      }
    }
    syncProgressUi();
  };

  function render() {
    const part = getCurrentPart();
    if (!part) {
      container.innerHTML = `<div class="card">กำลังเตรียมไฟล์เสียงพอดแคสต์...</div>`;
      return;
    }

    const savedPositions = loadPositions();
    const isPlayingThis = !audio.paused && audio.src.endsWith(part.filename);

    container.innerHTML = `
      <div class="stack-md">
        <!-- Workout Podcast Hero Player -->
        <section class="podcast-player-card">
          <div class="row-between" style="margin-bottom:10px;">
            <div class="row-wrap" style="gap:8px;">
              <span class="hero-badge" style="margin-bottom:0;">🎧 พอดแคสต์ 2 เสียง (คุณแพร & คุณนิวัฒน์) • สูตรจำ Active Recall</span>
              <span class="badge" style="background:rgba(255,255,255,0.12); color:#fff;">รวม ${PODCAST_PARTS.length} พาร์ท • ~${totalHours} ชม.</span>
            </div>
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.84rem; color:rgba(255,255,255,0.85); cursor:pointer;">
              <input type="checkbox" id="pod-autonext-cb" ${autoNext ? 'checked' : ''} style="accent-color:var(--gold-400);">
              เล่นต่อพาร์ทถัดไปอัตโนมัติ
            </label>
          </div>

          <div style="font-size:0.84rem; color:var(--gold-400); font-weight:600;">${escapeHtml(part.badge)}</div>
          <h2 class="hero-title" style="font-size:1.32rem; margin:4px 0 6px;">${escapeHtml(part.title)}</h2>
          <p class="hero-desc" style="margin-bottom:16px;">${escapeHtml(part.description)}</p>

          <!-- Seek Bar -->
          <div class="pod-seek-wrap">
            <span id="pod-cur-time" class="pod-time">00:00</span>
            <input type="range" id="pod-seek-range" class="pod-range" min="0" max="100" step="0.1" value="0" aria-label="ตำแหน่งเวลาเสียง">
            <span id="pod-dur-time" class="pod-time">${formatSeconds(part.durationSec)}</span>
          </div>

          <!-- Big Workout Controls -->
          <div class="row-between" style="margin-top:14px; gap:12px;">
            <div class="row-wrap" style="gap:8px;">
              <button class="btn btn-outline btn-sm" id="pod-back-15" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.25);">⏪ -15 วิ</button>
              <button class="btn btn-gold btn-lg" id="pod-play-btn">${isPlayingThis ? '⏸️ หยุดชั่วคราว' : '▶️ เล่นพอดแคสต์'}</button>
              <button class="btn btn-outline btn-sm" id="pod-fwd-15" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.25);">+15 วิ ⏩</button>
              <a class="btn btn-outline btn-sm" href="${escapeHtml(part.src)}" download="${escapeHtml(part.filename)}" style="background:rgba(255,255,255,0.08); color:#fff; border-color:rgba(255,255,255,0.25);">⬇️ โหลด MP3 (${part.sizeMB} MB)</a>
            </div>

            <div class="row-wrap" style="gap:6px;">
              <span style="font-size:0.8rem; color:rgba(255,255,255,0.75);">ความเร็ว:</span>
              ${[0.9, 1.0, 1.15, 1.25, 1.5].map(r => `
                <button class="pill ${playbackRate === r ? 'active' : ''}" data-pod-rate="${r}" style="${playbackRate === r ? 'background:var(--gold-400); color:#091326; border-color:var(--gold-400);' : 'background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.2);'}">${r}x</button>
              `).join('')}
            </div>
          </div>

          <div style="margin-top:12px; font-size:0.82rem; color:rgba(255,255,255,0.72);">
            💡 <strong>ทิปฟังตอนออกกำลังกาย:</strong> เล่นต่อเนื่องตอนล็อกหน้าจอมือถือและควบคุมจากหูฟังบลูทูธได้ • งานวิจัยแนะนำความเร็ว <strong>1.0x – 1.25x</strong> เพื่อความจำสูงสุด!
          </div>
        </section>

        <!-- Two Columns: Playlist (4 Parts) & Chapter Jump -->
        <div class="grid-2" style="align-items:start;">
          <section class="card">
            <div class="card-header">
              <h3 class="card-title">🎙️ รายการพอดแคสต์ทั้งหมด (${PODCAST_PARTS.length} พาร์ท)</h3>
              <span class="badge badge-gold">จำตำแหน่งค้างไว้ให้อัตโนมัติ</span>
            </div>
            <div class="stack-sm">
              ${PODCAST_PARTS.map(p => {
                const isSel = p.id === part.id;
                const savedSec = savedPositions[p.id] || 0;
                return `
                  <div class="podcast-item ${isSel ? 'active' : ''}" data-select-part="${p.id}">
                    <div class="row-between" style="margin-bottom:4px;">
                      <span class="badge ${isSel ? 'badge-gold' : ''}">${escapeHtml(p.badge)}</span>
                      <span style="font-size:0.82rem; color:var(--text-muted);">⏱️ ${formatSeconds(p.durationSec)} • ${p.sizeMB} MB</span>
                    </div>
                    <div style="font-weight:600; font-size:0.96rem; margin-bottom:4px;">${escapeHtml(p.title)}</div>
                    <div class="row-between" style="font-size:0.82rem; color:var(--text-muted);">
                      <span>${savedSec > 5 ? `ฟังค้างไว้ที่ ${formatSeconds(savedSec)}` : `${p.chapters.length} บทย่อย`}</span>
                      <div class="row-wrap" style="gap:6px;">
                        <a href="${escapeHtml(p.src)}" download="${escapeHtml(p.filename)}" class="btn btn-ghost btn-sm" onclick="event.stopPropagation()">⬇️ MP3</a>
                        <button class="btn ${isSel ? 'btn-gold' : 'btn-outline'} btn-sm" data-play-part="${p.id}">${isSel && isPlayingThis ? '⏸️ กำลังเล่น' : '▶️ เปิดฟัง'}</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h3 class="card-title">📑 สารบัญข้ามช่วงใน ${escapeHtml(part.badge)}</h3>
              <span class="badge">${part.chapters.length} ช่วง</span>
            </div>
            <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:12px;">คลิกที่หัวข้อใดก็ได้เพื่อกระโดดข้ามไปฟังช่วงนั้นได้ทันที</p>
            <div class="stack-sm">
              ${part.chapters.map((ch, idx) => `
                <button class="chapter-btn" data-chap-idx="${idx}" data-chap-sec="${ch.startSec}">
                  <span class="badge badge-gold" style="flex-shrink:0;">${formatSeconds(ch.startSec)}</span>
                  <span style="text-align:left; flex:1;">${escapeHtml(ch.title)}</span>
                </button>
              `).join('')}
            </div>
          </section>
        </div>
      </div>
    `;

    // Wire events
    container.querySelector('#pod-play-btn')?.addEventListener('click', () => {
      if (!audio.src || !audio.src.endsWith(part.filename)) {
        loadPart(part.id, true);
        return;
      }
      if (audio.paused) {
        audio.playbackRate = playbackRate;
        updateMediaSession(part, audio, loadPart);
        audio.play().catch(() => showToast('แตะปุ่มเล่นอีกครั้งเพื่อเริ่มเสียง'));
      } else {
        audio.pause();
      }
    });

    container.querySelector('#pod-back-15')?.addEventListener('click', () => {
      audio.currentTime = Math.max(0, (audio.currentTime || 0) - 15);
      syncProgressUi();
    });

    container.querySelector('#pod-fwd-15')?.addEventListener('click', () => {
      const dur = audio.duration || part.durationSec || 0;
      audio.currentTime = Math.min(dur, (audio.currentTime || 0) + 15);
      syncProgressUi();
    });

    container.querySelector('#pod-seek-range')?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      const dur = audio.duration || part.durationSec || 0;
      if (dur > 0) {
        if (!audio.src || !audio.src.endsWith(part.filename)) {
          loadPart(part.id, false, (pct / 100) * dur);
        } else {
          audio.currentTime = (pct / 100) * dur;
        }
      }
    });

    container.querySelector('#pod-autonext-cb')?.addEventListener('change', (e) => {
      autoNext = e.target.checked;
    });

    container.querySelectorAll('[data-pod-rate]').forEach(btn => {
      btn.addEventListener('click', () => {
        playbackRate = Number(btn.dataset.podRate);
        audio.playbackRate = playbackRate;
        showToast(`ปรับความเร็วเสียงเป็น ${playbackRate}x`);
        render();
      });
    });

    container.querySelectorAll('[data-select-part]').forEach(el => {
      el.addEventListener('click', () => loadPart(el.dataset.selectPart, false));
    });

    container.querySelectorAll('[data-play-part]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.dataset.playPart;
        if (pid === currentPartId && !audio.paused && audio.src.endsWith(part.filename)) {
          audio.pause();
        } else {
          loadPart(pid, true);
        }
      });
    });

    container.querySelectorAll('[data-chap-sec]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sec = Number(btn.dataset.chapSec);
        loadPart(part.id, true, sec);
      });
    });

    syncProgressUi();
  }

  render();
}
