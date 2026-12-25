import {
  getRpgOverview,
  claimDailyQuest,
  claimMainQuest,
  claimAchievement,
  upgradeRpgSkill,
  buyRpgShopItem,
  equipRpgCosmetic,
  useRpgInventoryItem,
  toggleRpgSfx
} from '../storage.js';
import { getBossesList, getSkillsList, getShopList } from '../rpg.js';
import { escapeHtml, showToast } from '../utils.js';

export function renderRpg(container, { params = {}, navigate }) {
  let activeTab = params.tab || 'quests'; // quests | bosses | skills | shop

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

        <!-- Sub-tabs -->
        <div class="tabs">
          <button class="tab-btn ${activeTab === 'quests' ? 'active' : ''}" data-rpg-tab="quests">
            📋 กระดานเควส ${quests.claimableCount > 0 ? `<span class="badge badge-danger" style="margin-left:4px;">${quests.claimableCount}</span>` : ''}
          </button>
          <button class="tab-btn ${activeTab === 'bosses' ? 'active' : ''}" data-rpg-tab="bosses">
            👹 ศึกปราบบอส (${bossesDefeatedCount}/${bosses.length})
          </button>
          <button class="tab-btn ${activeTab === 'skills' ? 'active' : ''}" data-rpg-tab="skills">
            ⚡ สายสกิล ${rpg.skillPoints > 0 ? `<span class="badge badge-gold" style="margin-left:4px;">+${rpg.skillPoints} SP</span>` : ''}
          </button>
          <button class="tab-btn ${activeTab === 'shop' ? 'active' : ''}" data-rpg-tab="shop">
            🎒 ร้านค้าตราชั่ง (${rpg.gold || 0} 💰)
          </button>
        </div>

        ${tabBody}
      </div>
    `;

    // Wire events
    container.querySelectorAll('[data-rpg-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.rpgTab;
        render();
      });
    });

    container.querySelector('#rpg-toggle-sfx')?.addEventListener('click', () => {
      const on = toggleRpgSfx();
      showToast(on ? 'เปิดเสียงเอฟเฟกต์เกม RPG แล้ว 🔊' : 'ปิดเสียงเอฟเฟกต์แล้ว 🔇');
      render();
    });

    container.querySelectorAll('[data-claim-daily]').forEach(btn => {
      btn.addEventListener('click', () => {
        claimDailyQuest(btn.dataset.claimDaily);
        render();
      });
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
      btn.addEventListener('click', () => {
        claimMainQuest(btn.dataset.claimMain);
        render();
      });
    });

    container.querySelectorAll('[data-main-read]').forEach(btn => {
      btn.addEventListener('click', () => navigate('notes', { subjectId: btn.dataset.mainRead }));
    });

    container.querySelectorAll('[data-main-prac]').forEach(btn => {
      btn.addEventListener('click', () => navigate('exam', { autoMode: 'subject', subjectId: btn.dataset.mainPrac }));
    });

    container.querySelectorAll('[data-claim-ach]').forEach(btn => {
      btn.addEventListener('click', () => {
        claimAchievement(btn.dataset.claimAch);
        render();
      });
    });

    container.querySelectorAll('[data-fight-boss]').forEach(btn => {
      btn.addEventListener('click', () => {
        navigate('exam', { autoMode: 'boss', bossId: btn.dataset.fightBoss });
      });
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
  }

  render();
}
