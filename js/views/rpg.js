import {
  getRpgOverview,
  claimDailyQuest,
  claimMainQuest,
  claimAchievement,
  upgradeRpgSkill,
  buyRpgShopItem,
  equipRpgCosmetic,
  useRpgInventoryItem,
  toggleRpgSfx,
  recordMiniGameScore
} from '../storage.js';
import { getBossesList, getSkillsList, getShopList, playSfx } from '../rpg.js';
import { BLITZ_TRAPS } from '../../data/blitzTraps.js';
import { KEY_NUMBERS } from '../../data/summaries.js';
import { LAW_LOOKUP } from '../../data/lawLookup.js';
import { SUBJECTS, getSubjectById } from '../../data/syllabus.js';
import { escapeHtml, shuffleArray, showToast } from '../utils.js';

let miniTimerId = null;

export function stopRpgTimers() {
  if (miniTimerId) {
    clearInterval(miniTimerId);
    miniTimerId = null;
  }
}

export function renderRpg(container, { params = {}, navigate }) {
  stopRpgTimers();
  let activeTab = params.tab || 'quests'; // quests | bosses | blitz | sniper | skills | shop

  // Mini-game states
  let blitzSubject = 'all';
  let blitzSession = null;

  let sniperDeck = 'mixed'; // numbers | laws | mixed
  let sniperSession = null;

  function startBlitz(timed = true) {
    stopRpgTimers();
    const pool = blitzSubject === 'all'
      ? BLITZ_TRAPS
      : BLITZ_TRAPS.filter(t => t.subjectId === blitzSubject);
    const items = shuffleArray(pool);
    if (!items.length) {
      showToast('ยังไม่มีประโยคจุดหลอกในหมวดนี้');
      return;
    }
    blitzSession = {
      timed,
      items: timed ? items : items.slice(0, Math.min(15, items.length)),
      idx: 0,
      timeLeft: timed ? 60 : 0,
      score: 0,
      correct: 0,
      wrong: 0,
      combo: 0,
      bestCombo: 0,
      lastFeedback: null, // { isRight, item, pickedTrue }
      mistakes: [],
      finished: false,
      rewardResult: null
    };
    if (timed) {
      miniTimerId = setInterval(() => {
        if (!blitzSession || blitzSession.finished) {
          stopRpgTimers();
          return;
        }
        blitzSession.timeLeft -= 1;
        const el = container.querySelector('#blitz-timer-text');
        if (el) el.textContent = `${blitzSession.timeLeft} วิ`;
        if (blitzSession.timeLeft <= 0) {
          finishBlitz();
        }
      }, 1000);
    }
    render();
  }

  function finishBlitz() {
    if (!blitzSession || blitzSession.finished) return;
    stopRpgTimers();
    blitzSession.finished = true;
    blitzSession.rewardResult = recordMiniGameScore(
      'blitz',
      blitzSession.score,
      blitzSession.correct,
      blitzSession.bestCombo
    );
    render();
  }

  function buildSniperQuestions(deckKind) {
    const out = [];
    if (deckKind === 'numbers' || deckKind === 'mixed') {
      const allNums = KEY_NUMBERS.map(k => k.number);
      KEY_NUMBERS.forEach(item => {
        const distractors = shuffleArray(allNums.filter(n => n !== item.number)).slice(0, 3);
        const options = shuffleArray([item.number, ...distractors]);
        out.push({
          kind: 'ตัวเลข / ระยะเวลา',
          prompt: item.label,
          answer: item.number,
          options,
          ref: item.ref
        });
      });
    }
    if (deckKind === 'laws' || deckKind === 'mixed') {
      const allCodes = LAW_LOOKUP.map(l => l.code);
      LAW_LOOKUP.forEach(item => {
        const distractors = shuffleArray(allCodes.filter(c => c !== item.code)).slice(0, 3);
        const options = shuffleArray([item.code, ...distractors]);
        out.push({
          kind: 'เลขมาตราหลัก',
          prompt: `${item.title}: ${item.summary}`,
          answer: item.code,
          options,
          ref: item.trap
        });
      });
    }
    return shuffleArray(out);
  }

  function startSniper(timed = true) {
    stopRpgTimers();
    const items = buildSniperQuestions(sniperDeck);
    sniperSession = {
      timed,
      items: timed ? items : items.slice(0, Math.min(15, items.length)),
      idx: 0,
      timeLeft: timed ? 60 : 0,
      score: 0,
      correct: 0,
      wrong: 0,
      combo: 0,
      bestCombo: 0,
      lastFeedback: null,
      mistakes: [],
      finished: false,
      rewardResult: null
    };
    if (timed) {
      miniTimerId = setInterval(() => {
        if (!sniperSession || sniperSession.finished) {
          stopRpgTimers();
          return;
        }
        sniperSession.timeLeft -= 1;
        const el = container.querySelector('#sniper-timer-text');
        if (el) el.textContent = `${sniperSession.timeLeft} วิ`;
        if (sniperSession.timeLeft <= 0) {
          finishSniper();
        }
      }, 1000);
    }
    render();
  }

  function finishSniper() {
    if (!sniperSession || sniperSession.finished) return;
    stopRpgTimers();
    sniperSession.finished = true;
    sniperSession.rewardResult = recordMiniGameScore(
      'sniper',
      sniperSession.score,
      sniperSession.correct,
      sniperSession.bestCombo
    );
    render();
  }

  function render() {
    const { rpg, levelInfo, quests, bossesDefeatedCount } = getRpgOverview();
    const bosses = getBossesList();
    const skills = getSkillsList();
    const shopItems = getShopList();

    const activeSkills = skills.filter(s => s.type === 'active');
    const passiveSkills = skills.filter(s => s.type === 'passive');
    const consumables = shopItems.filter(i => i.kind === 'consumable');
    const cosmetics = shopItems.filter(i => i.kind === 'cosmetic');

    let tabBody = '';

    if (activeTab === 'quests') {
      tabBody = `
        <div class="stack-md">
          <!-- Daily Quests -->
          <section class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">🌅 เควสรายวัน (Daily Quests — รีเซ็ตทุกวันใหม่)</h3>
                <p style="font-size:0.86rem; color:var(--text-muted); margin-top:2px;">ทำภารกิจประจำวันให้ครบแล้วกดรับโบนัส XP & เหรียญตราชั่ง!</p>
              </div>
              <span class="badge badge-gold">สำเร็จ ${quests.daily.filter(q => q.done).length}/${quests.daily.length}</span>
            </div>
            <div class="grid-2">
              ${quests.daily.map(q => {
                const pct = Math.min(100, Math.round((q.cur / q.target) * 100));
                return `
                  <div class="rpg-quest-card ${q.claimable ? 'claimable' : ''} ${q.claimed ? 'claimed' : ''}">
                    <div class="row-between">
                      <strong>${q.icon} ${escapeHtml(q.title)}</strong>
                      <span class="badge ${q.claimed ? 'badge-success' : q.claimable ? 'badge-gold' : ''}">
                        ${q.claimed ? '✅ รับแล้ว' : `${q.cur}/${q.target}`}
                      </span>
                    </div>
                    <div style="font-size:0.86rem; color:var(--text-secondary);">${escapeHtml(q.desc)}</div>
                    <div class="progress-track"><div class="progress-fill ${q.done ? '' : 'gold'}" style="width:${pct}%; ${q.done ? 'background:var(--success);' : ''}"></div></div>
                    <div class="row-between" style="margin-top:4px;">
                      <span style="font-size:0.82rem; font-weight:600; color:var(--gold-600);">รางวัล: +${q.rewardXp} XP • +${q.rewardGold} 💰</span>
                      ${q.claimable
                        ? `<button class="btn btn-gold btn-sm rpg-pulse-btn" data-claim-daily="${q.id}">🎁 รับรางวัล!</button>`
                        : q.claimed
                          ? `<span style="font-size:0.8rem; color:var(--success); font-weight:600;">เสร็จสมบูรณ์</span>`
                          : `<button class="btn btn-outline btn-sm" data-quest-go="${q.id}">ไปทำเลย →</button>`}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <!-- Main Campaign Quests (8 Chapters) -->
          <section class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">🗺️ เควสเนื้อเรื่องหลัก 8 บท (พิชิตครบ 4 ขา & กฎหมายศาลยุติธรรม)</h3>
                <p style="font-size:0.86rem; color:var(--text-muted); margin-top:2px;">อ่านสรุป + ฝึกทำข้อสอบแต่ละวิชาให้ผ่านเกณฑ์ เพื่อปลดล็อกรางวัลใหญ่บทละ +250 XP!</p>
              </div>
              <span class="badge badge-gold">ผ่านแล้ว ${quests.main.filter(q => q.done).length}/8 บท</span>
            </div>
            <div class="grid-2">
              ${quests.main.map(q => {
                const pct = Math.min(100, Math.round(((q.summaryRead ? 10 : 0) + Math.min(20, q.correct)) / 30 * 100));
                return `
                  <div class="rpg-quest-card ${q.claimable ? 'claimable' : ''} ${q.claimed ? 'claimed' : ''}" style="border-left:4px solid ${q.color};">
                    <div class="row-between">
                      <strong>${q.icon} ${escapeHtml(q.title)}</strong>
                      <span class="badge ${q.claimed ? 'badge-success' : q.claimable ? 'badge-gold' : ''}">
                        ${q.claimed ? '🏅 เคลียร์แล้ว' : `${pct}%`}
                      </span>
                    </div>
                    <div style="font-size:0.84rem; color:var(--text-secondary);">
                      ${q.summaryRead ? '✅' : '⬜'} อ่านสรุปวิชานี้จบ • ${q.correct >= q.targetCorrect || (q.answered >= 15 && q.accuracy >= 80) ? '✅' : '⬜'} ตอบถูก ${q.correct}/${q.targetCorrect} ข้อ (แม่น ${q.accuracy}%)
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%; background:${q.color};"></div></div>
                    <div class="row-between" style="margin-top:4px;">
                      <span style="font-size:0.82rem; font-weight:600; color:var(--gold-600);">+${q.rewardXp} XP • +${q.rewardGold} 💰</span>
                      <div class="row-wrap" style="gap:6px;">
                        ${q.claimable
                          ? `<button class="btn btn-gold btn-sm rpg-pulse-btn" data-claim-main="${q.id}">🎁 รับรางวัลบทนี้!</button>`
                          : `
                            <button class="btn btn-outline btn-sm" data-main-read="${q.id}">📖 อ่านสรุป</button>
                            <button class="btn btn-primary btn-sm" data-main-prac="${q.id}">⚔️ ฝึกเลย</button>
                          `}
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <!-- Achievements -->
          <section class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">🏆 เหรียญตราความสำเร็จ (${quests.achievements.filter(a => a.done).length}/${quests.achievements.length})</h3>
                <p style="font-size:0.86rem; color:var(--text-muted); margin-top:2px;">ปลดล็อกเหรียญตราเพื่อรับ XP และเหรียญตราชั่งโบนัสก้อนใหญ่</p>
              </div>
            </div>
            <div class="grid-3">
              ${quests.achievements.map(a => {
                const pct = Math.min(100, Math.round((a.cur / a.target) * 100));
                return `
                  <div class="rpg-quest-card ${a.claimable ? 'claimable' : ''} ${a.claimed ? 'claimed' : ''}">
                    <div class="row-between">
                      <span style="font-size:1.35rem;">${a.icon}</span>
                      <span class="badge ${a.claimed ? 'badge-success' : a.claimable ? 'badge-gold' : ''}">${a.claimed ? '✓ รับแล้ว' : `${a.cur}/${a.target}`}</span>
                    </div>
                    <strong style="font-size:0.95rem;">${escapeHtml(a.title)}</strong>
                    <div style="font-size:0.82rem; color:var(--text-secondary); flex:1;">${escapeHtml(a.desc)}</div>
                    <div class="progress-track"><div class="progress-fill gold" style="width:${pct}%;"></div></div>
                    <div class="row-between" style="margin-top:4px;">
                      <span style="font-size:0.78rem; font-weight:600; color:var(--gold-600);">+${a.rewardXp} XP / +${a.rewardGold} 💰</span>
                      ${a.claimable ? `<button class="btn btn-gold btn-sm rpg-pulse-btn" data-claim-ach="${a.id}">🎁 รับ</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        </div>
      `;
    } else if (activeTab === 'bosses') {
      tabBody = `
        <div class="stack-md">
          <div class="card" style="border-left:4px solid var(--danger);">
            <div class="row-between">
              <div>
                <h3 class="card-title">👹 สนามศึกปราบบอสประจำ 8 วิชา (Boss Battle Arena)</h3>
                <p style="font-size:0.88rem; color:var(--text-secondary); margin-top:4px;">
                  กติกา: ดวลโจทย์คัดเน้น 10 ข้อประจำวิชา • คุณมี <strong>❤️ 3 หัวใจ</strong> • ตอบถูกโจมตีบอส (คอมโบ ≥ 3 ติด <strong>💥 CRITICAL HIT!</strong>) • กดใช้สกิล <strong>✂️ ตัดช้อยส์ / 📜 เนตรตัวบท / 🛡️ โล่กันคอมโบ / 🧪 น้ำยาฟื้น HP</strong> ได้จริง!
                </p>
              </div>
              <span class="badge badge-gold" style="font-size:0.9rem;">🏆 ปราบแล้ว ${bossesDefeatedCount} / ${bosses.length} บอส</span>
            </div>
          </div>

          <div class="grid-2">
            ${bosses.map(b => {
              const record = rpg.bossesDefeated?.[b.id];
              return `
                <article class="rpg-boss-card ${record ? 'defeated' : ''}" style="border-top:4px solid ${b.color};">
                  <div class="row-between">
                    <div style="display:flex; align-items:center; gap:12px;">
                      <div class="rpg-boss-avatar" style="background:${b.color}18; border-color:${b.color};">${b.icon}</div>
                      <div>
                        <h4 class="card-title" style="font-size:1.05rem;">${escapeHtml(b.name)}</h4>
                        <div style="font-size:0.82rem; color:var(--text-muted);">${escapeHtml(b.subtitle)}</div>
                      </div>
                    </div>
                    ${record
                      ? `<span class="badge badge-success">👑 ปราบแล้ว (${record.count} ครั้ง)</span>`
                      : `<span class="badge badge-danger">🔥 ยังไม่ถูกปราบ</span>`}
                  </div>
                  <div class="rpg-boss-taunt">${escapeHtml(record ? b.defeatQuote : b.taunt)}</div>
                  <div class="row-between" style="margin-top:4px;">
                    <div style="font-size:0.82rem; color:var(--text-secondary);">
                      🎯 ${b.questionCount} ข้อ • ❤️ ${b.playerHp} HP • รางวัล: <strong style="color:var(--gold-600);">+${b.rewardXp} XP / +${b.rewardGold} 💰</strong>
                    </div>
                    <button class="btn ${record ? 'btn-outline' : 'btn-danger'} btn-sm" data-fight-boss="${b.id}">
                      ${record ? '⚔️ ดวลล้างตา' : '⚔️ ท้าดวลบอส!'}
                    </button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (activeTab === 'blitz') {
      if (!blitzSession) {
        tabBody = `
          <div class="card" style="border-top:4px solid #EA580C;">
            <div class="row-between" style="margin-bottom:10px;">
              <div>
                <h3 class="card-title">⚡ ด่านจับผิดตัวบท: ถูก vs ผิด (Speed Blitz ${BLITZ_TRAPS.length} ประโยค)</h3>
                <p style="font-size:0.9rem; color:var(--text-secondary); margin-top:4px;">
                  ฝึกสายตาจับคำหลอกตัวบท (<code>ต้อง/อาจ</code>, <code>โมฆะ/ฟ้องไม่ได้</code>, <code>6 เดือน/3 ปี</code>, <code>ปธ.ฎีกา/ปธ.อุทธรณ์</code>) ภายใน 3 วินาที! เล่นวนทุกวันจะไม่โดนหลอกในห้องสอบแน่นอน
                </p>
              </div>
              <span class="badge badge-gold">🏆 สถิติสูงสุด: ${rpg.bestBlitzScore || 0} แต้ม</span>
            </div>
            <div class="form-group" style="max-width:380px;">
              <label class="form-label">เลือกหมวดวิชา</label>
              <select id="blitz-subject-select" class="select">
                <option value="all">ทุกวิชา (${BLITZ_TRAPS.length} ประโยคจุดหลอก)</option>
                ${SUBJECTS.map(s => `<option value="${s.id}" ${blitzSubject === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.shortName)}</option>`).join('')}
              </select>
            </div>
            <div class="row-wrap" style="gap:10px;">
              <button class="btn btn-danger btn-lg" id="btn-start-blitz-60">⚡ เริ่ม Speed Blitz 60 วินาที!</button>
              <button class="btn btn-gold btn-lg" id="btn-start-blitz-15">🧠 ฝึกจับผิด 15 ข้อ (ไม่จับเวลา)</button>
            </div>
          </div>
        `;
      } else if (blitzSession.finished) {
        const totalDone = blitzSession.correct + blitzSession.wrong;
        const pct = totalDone > 0 ? Math.round((blitzSession.correct / totalDone) * 100) : 0;
        tabBody = `
          <div class="stack-md">
            <div class="hero-banner">
              <div>
                <div class="hero-badge">⚡ จบด่านจับผิดตัวบท Speed Blitz!</div>
                <h2 class="hero-title">คะแนนรวม: ${blitzSession.score} แต้ม (${blitzSession.correct}/${totalDone} ข้อ • ${pct}%)</h2>
                <p class="hero-desc">🔥 คอมโบสูงสุดในรอบนี้: ${blitzSession.bestCombo} ข้อรวด • สถิติสูงสุดตลอดกาล: ${rpg.bestBlitzScore || 0} แต้ม</p>
              </div>
              <div class="row-wrap">
                <button class="btn btn-gold" id="btn-blitz-again">🔄 ลุยอีกรอบ!</button>
                <button class="btn btn-outline" id="btn-blitz-menu" style="background:rgba(255,255,255,0.12); color:#fff;">เปลี่ยนโหมด</button>
              </div>
            </div>
            ${blitzSession.mistakes.length > 0 ? `
              <div class="card">
                <h3 class="card-title" style="margin-bottom:12px;">⚠️ จุดหลอกที่พลาดในรอบนี้ (${blitzSession.mistakes.length} ข้อ — อ่านซ้ำจะได้ไม่พลาดอีก!)</h3>
                <div class="stack-sm">
                  ${blitzSession.mistakes.map(m => `
                    <div class="trap-card">
                      <div class="trap-wrong"><strong>ประโยคโจทย์:</strong> ${escapeHtml(m.statement)} — <em>(ความจริงคือ: ${m.isTrue ? '✅ ถูกต้อง' : '❌ ผิด/มีจุดหลอก'})</em></div>
                      <div class="trap-right"><strong>📜 เฉลย:</strong> ${escapeHtml(m.correction)} <span style="opacity:0.75;">(${escapeHtml(m.citation)})</span></div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : `<div class="card" style="text-align:center; padding:28px;"><h3>🏆 สมบูรณ์แบบ! จับผิดไม่พลาดเลยสักข้อเดียว!</h3></div>`}
          </div>
        `;
      } else {
        const cur = blitzSession.items[blitzSession.idx];
        const sub = getSubjectById(cur.subjectId);
        const fb = blitzSession.lastFeedback;
        tabBody = `
          <div class="card minigame-arena">
            <div class="row-between" style="margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid var(--border-color);">
              <div class="row-wrap" style="gap:8px;">
                <span class="badge" style="background:${sub.color}18; color:${sub.color};">${sub.icon} ${escapeHtml(sub.shortName)}</span>
                <span class="badge badge-gold">แต้ม: ${blitzSession.score}</span>
                <span class="badge badge-success">ถูก ${blitzSession.correct}</span>
                ${blitzSession.combo >= 2 ? `<span class="badge badge-danger rpg-combo-pill">🔥 ${blitzSession.combo} COMBO</span>` : ''}
              </div>
              <div class="row-wrap" style="gap:8px;">
                ${blitzSession.timed
                  ? `<span class="badge badge-danger" style="font-size:0.95rem;">⏱️ <strong id="blitz-timer-text">${blitzSession.timeLeft} วิ</strong></span>`
                  : `<span class="badge">ข้อ ${blitzSession.idx + 1}/${blitzSession.items.length}</span>`}
                <button class="btn btn-outline btn-sm" id="btn-blitz-quit">จบเกม</button>
              </div>
            </div>

            <div class="minigame-prompt">
              “${escapeHtml(cur.statement)}”
            </div>

            ${!fb ? `
              <div class="grid-2" style="gap:14px; margin-top:18px;">
                <button class="btn btn-success btn-lg blitz-choice-btn" id="btn-blitz-true">✅ ถูกต้องตามกฎหมาย</button>
                <button class="btn btn-danger btn-lg blitz-choice-btn" id="btn-blitz-false">❌ ผิด! มีจุดหลอก</button>
              </div>
            ` : `
              <div class="explanation-box" style="border-left-color:${fb.isRight ? 'var(--success)' : 'var(--danger)'};">
                <div class="row-between">
                  <strong>${fb.isRight ? '✅ เยี่ยม! จับทางได้เป๊ะ!' : `❌ โดนหลอก! ประโยคนี้ความจริงคือ "${cur.isTrue ? 'ถูกต้อง' : 'ผิด/มีจุดหลอก'}"`}</strong>
                  <span class="explanation-citation">📜 ${escapeHtml(cur.citation)}</span>
                </div>
                <p>${escapeHtml(cur.correction)}</p>
                <button class="btn btn-gold" id="btn-blitz-next" style="align-self:flex-end;">ข้อถัดไป →</button>
              </div>
            `}
          </div>
        `;
      }
    } else if (activeTab === 'sniper') {
      if (!sniperSession) {
        tabBody = `
          <div class="card" style="border-top:4px solid #2563EB;">
            <div class="row-between" style="margin-bottom:10px;">
              <div>
                <h3 class="card-title">🎯 สไนเปอร์ตัวเลข & มาตรา (Number & Citation Sniper)</h3>
                <p style="font-size:0.9rem; color:var(--text-secondary); margin-top:4px;">
                  ด่านฝึกยิงเป้าจำ <strong>${KEY_NUMBERS.length} ตัวเลข/ระยะเวลาสำคัญ</strong> และ <strong>${LAW_LOOKUP.length} มาตราหลัก</strong> ให้แม่นระดับปฏิกิริยาอัตโนมัติ ไม่มีวันจำ 15/30/60/90 วันสลับกันอีก!
                </p>
              </div>
              <span class="badge badge-gold">🏆 สถิติสูงสุด: ${rpg.bestSniperScore || 0} แต้ม</span>
            </div>
            <div class="form-group" style="max-width:420px;">
              <label class="form-label">เลือกชุดเป้าหมาย</label>
              <select id="sniper-deck-select" class="select">
                <option value="mixed" ${sniperDeck === 'mixed' ? 'selected' : ''}>⚡ คละรวมทั้งตัวเลขและมาตรา (${KEY_NUMBERS.length + LAW_LOOKUP.length} เป้าหมาย)</option>
                <option value="numbers" ${sniperDeck === 'numbers' ? 'selected' : ''}>🔢 เฉพาะตัวเลข ระยะเวลา & อายุความ (${KEY_NUMBERS.length} จุด)</option>
                <option value="laws" ${sniperDeck === 'laws' ? 'selected' : ''}>📜 เฉพาะเลขมาตราหลัก (${LAW_LOOKUP.length} มาตรา)</option>
              </select>
            </div>
            <div class="row-wrap" style="gap:10px;">
              <button class="btn btn-primary btn-lg" id="btn-start-sniper-60">🎯 เริ่ม Speed Sniper 60 วินาที!</button>
              <button class="btn btn-gold btn-lg" id="btn-start-sniper-15">🧠 ฝึกสไนเปอร์ 15 ข้อ (ไม่จับเวลา)</button>
            </div>
          </div>
        `;
      } else if (sniperSession.finished) {
        const totalDone = sniperSession.correct + sniperSession.wrong;
        const pct = totalDone > 0 ? Math.round((sniperSession.correct / totalDone) * 100) : 0;
        tabBody = `
          <div class="stack-md">
            <div class="hero-banner">
              <div>
                <div class="hero-badge">🎯 จบด่านสไนเปอร์ตัวเลข & มาตรา!</div>
                <h2 class="hero-title">คะแนนรวม: ${sniperSession.score} แต้ม (${sniperSession.correct}/${totalDone} ข้อ • ${pct}%)</h2>
                <p class="hero-desc">🔥 คอมโบสูงสุด: ${sniperSession.bestCombo} ข้อรวด • สถิติสูงสุดตลอดกาล: ${rpg.bestSniperScore || 0} แต้ม</p>
              </div>
              <div class="row-wrap">
                <button class="btn btn-gold" id="btn-sniper-again">🔄 ยิงเป้าอีกรอบ!</button>
                <button class="btn btn-outline" id="btn-sniper-menu" style="background:rgba(255,255,255,0.12); color:#fff;">เปลี่ยนชุดเป้าหมาย</button>
              </div>
            </div>
            ${sniperSession.mistakes.length > 0 ? `
              <div class="card">
                <h3 class="card-title" style="margin-bottom:12px;">🎯 เป้าหมายที่ยิงพลาดในรอบนี้ (${sniperSession.mistakes.length} จุด)</h3>
                <div class="stack-sm">
                  ${sniperSession.mistakes.map(m => `
                    <div class="trap-card">
                      <div class="trap-wrong"><strong>โจทย์:</strong> ${escapeHtml(m.prompt)}</div>
                      <div class="trap-right"><strong>✅ คำตอบที่ถูก:</strong> ${escapeHtml(m.answer)} <span style="opacity:0.78;">(${escapeHtml(m.ref)})</span></div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : `<div class="card" style="text-align:center; padding:28px;"><h3>🎯 แม่นดุจจับวาง! ยิงเข้าเป้า 100% ทุกข้อ!</h3></div>`}
          </div>
        `;
      } else {
        const cur = sniperSession.items[sniperSession.idx];
        const fb = sniperSession.lastFeedback;
        tabBody = `
          <div class="card minigame-arena">
            <div class="row-between" style="margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid var(--border-color);">
              <div class="row-wrap" style="gap:8px;">
                <span class="badge badge-info">🎯 ${escapeHtml(cur.kind)}</span>
                <span class="badge badge-gold">แต้ม: ${sniperSession.score}</span>
                <span class="badge badge-success">ถูก ${sniperSession.correct}</span>
                ${sniperSession.combo >= 2 ? `<span class="badge badge-danger rpg-combo-pill">🔥 ${sniperSession.combo} COMBO</span>` : ''}
              </div>
              <div class="row-wrap" style="gap:8px;">
                ${sniperSession.timed
                  ? `<span class="badge badge-danger" style="font-size:0.95rem;">⏱️ <strong id="sniper-timer-text">${sniperSession.timeLeft} วิ</strong></span>`
                  : `<span class="badge">ข้อ ${sniperSession.idx + 1}/${sniperSession.items.length}</span>`}
                <button class="btn btn-outline btn-sm" id="btn-sniper-quit">จบเกม</button>
              </div>
            </div>

            <div class="minigame-prompt">${escapeHtml(cur.prompt)}</div>

            <div class="grid-2" style="gap:10px; margin-top:16px;">
              ${cur.options.map((opt, i) => {
                let cls = 'btn btn-outline sniper-opt-btn';
                if (fb) {
                  if (opt === cur.answer) cls = 'btn btn-success sniper-opt-btn';
                  else if (opt === fb.picked && !fb.isRight) cls = 'btn btn-danger sniper-opt-btn';
                }
                return `<button class="${cls}" data-sniper-opt="${i}" ${fb ? 'disabled' : ''}>${escapeHtml(opt)}</button>`;
              }).join('')}
            </div>

            ${fb ? `
              <div class="explanation-box" style="margin-top:14px; border-left-color:${fb.isRight ? 'var(--success)' : 'var(--danger)'};">
                <div class="row-between">
                  <strong>${fb.isRight ? '🎯 เข้าเป้าเต็มๆ!' : `❌ พลาดเป้า! คำตอบที่ถูกคือ: ${escapeHtml(cur.answer)}`}</strong>
                  <button class="btn btn-gold btn-sm" id="btn-sniper-next">ข้อถัดไป →</button>
                </div>
                <div style="font-size:0.88rem; color:var(--text-secondary);">📜 ${escapeHtml(cur.ref)}</div>
              </div>
            ` : ''}
          </div>
        `;
      }
    } else if (activeTab === 'skills') {
      const renderSkillCard = (sk) => {
        const lv = rpg.skills[sk.id] || 0;
        const isMax = lv >= sk.maxLevel;
        const canUp = !isMax && (rpg.skillPoints || 0) >= 1;
        return `
          <div class="rpg-skill-card ${lv > 0 ? 'unlocked' : ''}">
            <div class="row-between">
              <div style="display:flex; align-items:center; gap:10px;">
                <span style="font-size:1.6rem;">${sk.icon}</span>
                <div>
                  <h4 class="card-title" style="font-size:1rem;">${escapeHtml(sk.name)}</h4>
                  <div class="rpg-skill-pips">
                    ${[1, 2, 3].map(n => `<span class="skill-pip ${lv >= n ? 'filled' : ''}"></span>`).join('')}
                    <span style="font-size:0.78rem; color:var(--text-muted); margin-left:6px;">Lv.${lv}/${sk.maxLevel}</span>
                  </div>
                </div>
              </div>
              <span class="badge ${sk.type === 'active' ? 'badge-danger' : 'badge-info'}">${sk.type === 'active' ? 'Active กดใช้จริง' : 'Passive ติดตัว'}</span>
            </div>
            <p style="font-size:0.88rem; color:var(--text-secondary);">${escapeHtml(sk.desc)}</p>
            <div class="rpg-skill-levels">
              ${sk.levels.map((txt, idx) => `
                <div class="skill-lv-line ${lv === idx + 1 ? 'current' : lv > idx + 1 ? 'passed' : ''}">
                  ${lv >= idx + 1 ? '✅' : '○'} Lv.${idx + 1}: ${escapeHtml(txt)}
                </div>
              `).join('')}
            </div>
            <button class="btn ${canUp ? 'btn-gold' : 'btn-outline'} btn-sm" data-upgrade-skill="${sk.id}" ${!canUp ? 'disabled' : ''}>
              ${isMax ? '🌟 เลเวลสูงสุดแล้ว' : canUp ? `⬆️ อัปเกรดเป็น Lv.${lv + 1} (ใช้ 1 SP)` : '🔒 ต้องการ 1 แต้มสกิล (SP)'}
            </button>
          </div>
        `;
      };

      tabBody = `
        <div class="stack-md">
          <div class="card" style="background:var(--gold-100); border-color:rgba(200,155,60,0.45);">
            <div class="row-between">
              <div>
                <h3 class="card-title">⚡ แต้มสกิลคงเหลือ: <strong style="color:var(--gold-600); font-size:1.2rem;">${rpg.skillPoints || 0} SP</strong></h3>
                <p style="font-size:0.86rem; color:var(--text-secondary); margin-top:2px;">ทุกครั้งที่เลเวลอัปจะได้รับ +1 SP อัตโนมัติ (สกิลสาย Active กดใช้ได้จริงในโหมดฝึกหัดและศึกบอส แต่ปิดในโหมดสอบจำลอง 200 คะแนนเพื่อวัดฝีมือจริง)</p>
              </div>
            </div>
          </div>

          <section class="stack-sm">
            <h3 class="card-title">🔥 สายสกิลต่อสู้ในสนามฝึก & ศึกบอส (Active Battle Skills)</h3>
            <div class="grid-3">${activeSkills.map(renderSkillCard).join('')}</div>
          </section>

          <section class="stack-sm">
            <h3 class="card-title">✨ สายสกิลติดตัวถาวร (Passive Mastery Skills)</h3>
            <div class="grid-3">${passiveSkills.map(renderSkillCard).join('')}</div>
          </section>
        </div>
      `;
    } else if (activeTab === 'shop') {
      tabBody = `
        <div class="stack-md">
          <div class="card">
            <div class="row-between">
              <div>
                <h3 class="card-title">🎒 กระเป๋าไอเท็ม & ร้านค้าตราชั่ง</h3>
                <p style="font-size:0.86rem; color:var(--text-muted); margin-top:2px;">
                  กระเป๋าปัจจุบัน: 🧪 น้ำยาฟื้น HP <strong>×${rpg.inventory['item-potion'] || 0}</strong> • ✂️ ตั๋วตัดช้อยส์ <strong>×${rpg.inventory['item-5050'] || 0}</strong> • ⚡ ยาเร่ง XP x2 <strong>×${rpg.inventory['item-xp2x'] || 0}</strong>
                  ${rpg.xp2xRemaining > 0 ? `<span class="badge badge-gold" style="margin-left:8px;">⚡ XP x2 กำลังทำงาน (เหลือ ${rpg.xp2xRemaining} ข้อ!)</span>` : ''}
                </p>
              </div>
              <div class="row-wrap" style="gap:8px;">
                <span class="badge badge-gold" style="font-size:0.95rem;">💰 ${rpg.gold || 0} เหรียญ</span>
                ${(rpg.inventory['item-xp2x'] || 0) > 0 ? `<button class="btn btn-gold btn-sm" id="btn-drink-xp2x">⚡ ดื่มยา XP x2 เลย!</button>` : ''}
              </div>
            </div>
          </div>

          <section class="stack-sm">
            <h3 class="card-title">🧪 ไอเท็มช่วยต่อสู้ (ใช้ได้ในโหมดฝึก & ศึกบอส)</h3>
            <div class="grid-3">
              ${consumables.map(item => {
                const owned = rpg.inventory[item.id] || 0;
                const canAfford = (rpg.gold || 0) >= item.price;
                return `
                  <div class="rpg-skill-card">
                    <div class="row-between">
                      <span style="font-size:1.8rem;">${item.icon}</span>
                      <span class="badge">มีในกระเป๋า: ${owned}</span>
                    </div>
                    <h4 class="card-title" style="font-size:1rem;">${escapeHtml(item.name)}</h4>
                    <p style="font-size:0.86rem; color:var(--text-secondary); flex:1;">${escapeHtml(item.desc)}</p>
                    <button class="btn ${canAfford ? 'btn-gold' : 'btn-outline'} btn-sm" data-buy-item="${item.id}" ${!canAfford ? 'disabled' : ''}>
                      💰 ซื้อ (${item.price} เหรียญ)
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <section class="stack-sm">
            <h3 class="card-title">👑 ฉายาเกียรติยศประดับการ์ดตัวละคร</h3>
            <div class="grid-2">
              ${cosmetics.map(item => {
                const isOwned = (rpg.ownedCosmetics || []).includes(item.id);
                const isEquipped = rpg.equippedTitle === item.badgeText;
                const canAfford = (rpg.gold || 0) >= item.price;
                return `
                  <div class="rpg-skill-card ${isEquipped ? 'unlocked' : ''}">
                    <div class="row-between">
                      <span style="font-size:1.5rem;">${item.icon}</span>
                      <span class="badge ${isEquipped ? 'badge-success' : isOwned ? 'badge-gold' : ''}">
                        ${isEquipped ? '✅ กำลังสวมใส่' : isOwned ? 'เป็นเจ้าของแล้ว' : `${item.price} 💰`}
                      </span>
                    </div>
                    <h4 class="card-title" style="font-size:1rem;">${escapeHtml(item.name)}</h4>
                    <p style="font-size:0.86rem; color:var(--text-secondary); flex:1;">${escapeHtml(item.desc)}</p>
                    ${isOwned
                      ? `<button class="btn ${isEquipped ? 'btn-outline' : 'btn-primary'} btn-sm" data-equip-cosmetic="${item.id}">${isEquipped ? 'ถอดฉายา' : '✨ สวมใส่ฉายานี้'}</button>`
                      : `<button class="btn ${canAfford ? 'btn-gold' : 'btn-outline'} btn-sm" data-buy-item="${item.id}" ${!canAfford ? 'disabled' : ''}>💰 ปลดล็อก (${item.price} เหรียญ)</button>`}
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="stack-md">
        <!-- Hero RPG Profile Banner -->
        <section class="rpg-hero-banner">
          <div class="rpg-hero-left">
            <div class="rpg-hero-avatar" style="border-color:${levelInfo.rank.color};">
              <span>${levelInfo.rank.icon}</span>
              <span class="rpg-lv-tag">Lv.${levelInfo.level}</span>
            </div>
            <div style="flex:1; min-width:220px;">
              <div class="row-wrap" style="gap:8px; margin-bottom:4px;">
                <span class="badge badge-gold">⚔️ ยศปัจจุบัน</span>
                ${rpg.equippedTitle ? `<span class="badge" style="background:rgba(255,255,255,0.16); color:#FDE68A;">${escapeHtml(rpg.equippedTitle)}</span>` : ''}
                ${rpg.xp2xRemaining > 0 ? `<span class="badge" style="background:#EA580C; color:#fff;">⚡ XP x2 (เหลือ ${rpg.xp2xRemaining} ข้อ)</span>` : ''}
              </div>
              <h2 class="hero-title" style="font-size:1.35rem; margin-bottom:6px;">${escapeHtml(levelInfo.rank.title)}</h2>
              <div class="row-between" style="font-size:0.84rem; opacity:0.9; margin-bottom:5px;">
                <span>ค่าประสบการณ์ (XP): <strong>${levelInfo.currentXp} / ${levelInfo.nextLevelXp} XP</strong></span>
                <span>อีก ${levelInfo.nextLevelXp - levelInfo.currentXp} XP → Lv.${levelInfo.level + 1}</span>
              </div>
              <div class="progress-track" style="height:10px; background:rgba(255,255,255,0.18);">
                <div class="progress-fill gold" style="width:${levelInfo.percent}%;"></div>
              </div>
            </div>
          </div>

          <div class="rpg-hero-stats">
            <div class="rpg-stat-pill"><span>💰 เหรียญ</span><strong>${rpg.gold || 0}</strong></div>
            <div class="rpg-stat-pill"><span>⚡ แต้ม SP</span><strong>${rpg.skillPoints || 0}</strong></div>
            <div class="rpg-stat-pill"><span>🔥 คอมโบสูงสุด</span><strong>${rpg.bestCombo || 0}</strong></div>
            <div class="rpg-stat-pill"><span>👹 ปราบบอส</span><strong>${bossesDefeatedCount}/${bosses.length}</strong></div>
            <button class="btn btn-outline btn-sm" id="rpg-toggle-sfx" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.28);">
              ${rpg.sfxEnabled ? '🔊 เสียง: เปิด' : '🔇 เสียง: ปิด'}
            </button>
          </div>
        </section>

        <!-- Sub-tabs (6 RPG Modes) -->
        <div class="tabs">
          <button class="tab-btn ${activeTab === 'quests' ? 'active' : ''}" data-rpg-tab="quests">
            📋 เควส ${quests.claimableCount > 0 ? `<span class="badge badge-danger" style="margin-left:4px;">${quests.claimableCount}</span>` : ''}
          </button>
          <button class="tab-btn ${activeTab === 'bosses' ? 'active' : ''}" data-rpg-tab="bosses">
            👹 ศึกบอส (${bossesDefeatedCount}/${bosses.length})
          </button>
          <button class="tab-btn ${activeTab === 'blitz' ? 'active' : ''}" data-rpg-tab="blitz">
            ⚡ จับผิดตัวบท (${BLITZ_TRAPS.length})
          </button>
          <button class="tab-btn ${activeTab === 'sniper' ? 'active' : ''}" data-rpg-tab="sniper">
            🎯 สไนเปอร์ตัวเลข
          </button>
          <button class="tab-btn ${activeTab === 'skills' ? 'active' : ''}" data-rpg-tab="skills">
            ⚡ สกิล ${rpg.skillPoints > 0 ? `<span class="badge badge-gold" style="margin-left:4px;">+${rpg.skillPoints}</span>` : ''}
          </button>
          <button class="tab-btn ${activeTab === 'shop' ? 'active' : ''}" data-rpg-tab="shop">
            🎒 ร้านค้า (${rpg.gold || 0} 💰)
          </button>
        </div>

        ${tabBody}
      </div>
    `;

    // Wire events
    container.querySelectorAll('[data-rpg-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopRpgTimers();
        activeTab = btn.dataset.rpgTab;
        render();
      });
    });

    container.querySelector('#rpg-toggle-sfx')?.addEventListener('click', () => {
      const on = toggleRpgSfx();
      showToast(on ? 'เปิดเสียงเอฟเฟกต์เกม RPG แล้ว 🔊' : 'ปิดเสียงเอฟเฟกต์แล้ว 🔇');
      render();
    });

    // Quests & Bosses & Skills & Shop handlers
    container.querySelectorAll('[data-claim-daily]').forEach(btn => {
      btn.addEventListener('click', () => { claimDailyQuest(btn.dataset.claimDaily); render(); });
    });
    container.querySelectorAll('[data-quest-go]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.questGo;
        if (id === 'dq-flash-5') navigate('flashcards');
        else if (id === 'dq-daily-drill') navigate('exam', { autoMode: 'daily' });
        else navigate('exam');
      });
    });
    container.querySelectorAll('[data-claim-main]').forEach(btn => {
      btn.addEventListener('click', () => { claimMainQuest(btn.dataset.claimMain); render(); });
    });
    container.querySelectorAll('[data-main-read]').forEach(btn => {
      btn.addEventListener('click', () => navigate('notes', { subjectId: btn.dataset.mainRead }));
    });
    container.querySelectorAll('[data-main-prac]').forEach(btn => {
      btn.addEventListener('click', () => navigate('exam', { autoMode: 'subject', subjectId: btn.dataset.mainPrac }));
    });
    container.querySelectorAll('[data-claim-ach]').forEach(btn => {
      btn.addEventListener('click', () => { claimAchievement(btn.dataset.claimAch); render(); });
    });
    container.querySelectorAll('[data-fight-boss]').forEach(btn => {
      btn.addEventListener('click', () => navigate('exam', { autoMode: 'boss', bossId: btn.dataset.fightBoss }));
    });
    container.querySelectorAll('[data-upgrade-skill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = upgradeRpgSkill(btn.dataset.upgradeSkill);
        if (!res.ok) showToast(res.reason);
        render();
      });
    });
    container.querySelectorAll('[data-buy-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = buyRpgShopItem(btn.dataset.buyItem);
        if (!res.ok) showToast(res.reason);
        render();
      });
    });
    container.querySelectorAll('[data-equip-cosmetic]').forEach(btn => {
      btn.addEventListener('click', () => {
        equipRpgCosmetic(btn.dataset.equipCosmetic);
        showToast('อัปเดตฉายาบนการ์ดตัวละครแล้ว!');
        render();
      });
    });
    container.querySelector('#btn-drink-xp2x')?.addEventListener('click', () => {
      if (useRpgInventoryItem('item-xp2x')) render();
    });

    // Speed Blitz handlers
    container.querySelector('#blitz-subject-select')?.addEventListener('change', (e) => {
      blitzSubject = e.target.value;
    });
    container.querySelector('#btn-start-blitz-60')?.addEventListener('click', () => startBlitz(true));
    container.querySelector('#btn-start-blitz-15')?.addEventListener('click', () => startBlitz(false));
    container.querySelector('#btn-blitz-again')?.addEventListener('click', () => startBlitz(blitzSession?.timed ?? true));
    container.querySelector('#btn-blitz-menu')?.addEventListener('click', () => { blitzSession = null; render(); });
    container.querySelector('#btn-blitz-quit')?.addEventListener('click', () => finishBlitz());

    const handleBlitzPick = (pickedTrue) => {
      if (!blitzSession || blitzSession.lastFeedback) return;
      const item = blitzSession.items[blitzSession.idx];
      const isRight = pickedTrue === item.isTrue;
      if (isRight) {
        blitzSession.correct += 1;
        blitzSession.combo += 1;
        if (blitzSession.combo > blitzSession.bestCombo) blitzSession.bestCombo = blitzSession.combo;
        const pts = blitzSession.combo >= 5 ? 20 : blitzSession.combo >= 3 ? 15 : 10;
        blitzSession.score += pts;
        playSfx(blitzSession.combo >= 3 ? 'combo' : 'correct', rpg.sfxEnabled, blitzSession.combo);
      } else {
        blitzSession.wrong += 1;
        blitzSession.combo = 0;
        blitzSession.mistakes.push(item);
        playSfx('wrong', rpg.sfxEnabled);
      }
      blitzSession.lastFeedback = { isRight, item, pickedTrue };
      render();
    };
    container.querySelector('#btn-blitz-true')?.addEventListener('click', () => handleBlitzPick(true));
    container.querySelector('#btn-blitz-false')?.addEventListener('click', () => handleBlitzPick(false));
    container.querySelector('#btn-blitz-next')?.addEventListener('click', () => {
      if (!blitzSession) return;
      blitzSession.lastFeedback = null;
      blitzSession.idx += 1;
      if (blitzSession.idx >= blitzSession.items.length) {
        finishBlitz();
      } else {
        render();
      }
    });

    // Number Sniper handlers
    container.querySelector('#sniper-deck-select')?.addEventListener('change', (e) => {
      sniperDeck = e.target.value;
    });
    container.querySelector('#btn-start-sniper-60')?.addEventListener('click', () => startSniper(true));
    container.querySelector('#btn-start-sniper-15')?.addEventListener('click', () => startSniper(false));
    container.querySelector('#btn-sniper-again')?.addEventListener('click', () => startSniper(sniperSession?.timed ?? true));
    container.querySelector('#btn-sniper-menu')?.addEventListener('click', () => { sniperSession = null; render(); });
    container.querySelector('#btn-sniper-quit')?.addEventListener('click', () => finishSniper());

    container.querySelectorAll('[data-sniper-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!sniperSession || sniperSession.lastFeedback) return;
        const cur = sniperSession.items[sniperSession.idx];
        const picked = cur.options[Number(btn.dataset.sniperOpt)];
        const isRight = picked === cur.answer;
        if (isRight) {
          sniperSession.correct += 1;
          sniperSession.combo += 1;
          if (sniperSession.combo > sniperSession.bestCombo) sniperSession.bestCombo = sniperSession.combo;
          const pts = sniperSession.combo >= 5 ? 20 : sniperSession.combo >= 3 ? 15 : 10;
          sniperSession.score += pts;
          playSfx(sniperSession.combo >= 3 ? 'combo' : 'correct', rpg.sfxEnabled, sniperSession.combo);
        } else {
          sniperSession.wrong += 1;
          sniperSession.combo = 0;
          sniperSession.mistakes.push(cur);
          playSfx('wrong', rpg.sfxEnabled);
        }
        sniperSession.lastFeedback = { isRight, picked };
        render();
      });
    });

    container.querySelector('#btn-sniper-next')?.addEventListener('click', () => {
      if (!sniperSession) return;
      sniperSession.lastFeedback = null;
      sniperSession.idx += 1;
      if (sniperSession.idx >= sniperSession.items.length) {
        finishSniper();
      } else {
        render();
      }
    });
  }

  render();
}
