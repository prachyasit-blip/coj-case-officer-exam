export const RPG_RANKS = [
  { minLevel: 1, icon: '🌱', title: 'นิสิตฝึกหัดแห่งศาลยุติธรรม', color: '#16A34A' },
  { minLevel: 3, icon: '📜', title: 'ผู้ช่วยสืบค้นตัวบท', color: '#0D9488' },
  { minLevel: 5, icon: '⚖️', title: 'ว่าที่เจ้าพนักงานคดี', color: '#2563EB' },
  { minLevel: 8, icon: '🛡️', title: 'เจ้าพนักงานคดีปฏิบัติการ (ระดับต้น)', color: '#4F46E5' },
  { minLevel: 11, icon: '⚔️', title: 'เจ้าพนักงานคดีชำนาญการ', color: '#7C3AED' },
  { minLevel: 15, icon: '🏛️', title: 'ขุนพลผู้พิทักษ์ 4 ขากฎหมาย', color: '#B45309' },
  { minLevel: 19, icon: '👑', title: 'เจ้าพนักงานคดีชำนาญการพิเศษ', color: '#C89B3C' },
  { minLevel: 23, icon: '🌟', title: 'มหาบัณฑิตตราชั่งทอง', color: '#D97706' },
  { minLevel: 27, icon: '🔥', title: 'จอมยุทธ์พิชิตภาค ข. 80%+', color: '#DC2626' },
  { minLevel: 30, icon: '💎', title: 'ตำนานอันดับ 1 บัญชีศาลยุติธรรม', color: '#0284C7' }
];

export const RPG_SKILLS = [
  {
    id: 'fiftyFifty',
    type: 'active',
    icon: '✂️',
    name: 'ตัดช้อยส์ลวง (50/50 Verdict)',
    maxLevel: 3,
    desc: 'กดใช้ขณะทำข้อสอบโหมดฝึกหรือสู้บอส เพื่อตัดตัวลวงที่ผิดออก 2 ข้อทันที!',
    levels: ['ใช้ได้ 1 ครั้ง/ด่าน', 'ใช้ได้ 2 ครั้ง/ด่าน', 'ใช้ได้ 3 ครั้ง/ด่าน'],
    chargesByLevel: [0, 1, 2, 3]
  },
  {
    id: 'lawVision',
    type: 'active',
    icon: '📜',
    name: 'เนตรตัวบท (Law Vision)',
    maxLevel: 3,
    desc: 'กดใช้เพื่อเปิดดูชื่อกฎหมายและเลขมาตราอ้างอิงเป็นคำใบ้ก่อนเลือกคำตอบ!',
    levels: ['ใช้ได้ 2 ครั้ง/ด่าน', 'ใช้ได้ 4 ครั้ง/ด่าน', 'ใช้ได้ 6 ครั้ง/ด่าน'],
    chargesByLevel: [0, 2, 4, 6]
  },
  {
    id: 'comboShield',
    type: 'active',
    icon: '🛡️',
    name: 'โล่กันคอมโบ (Combo Shield)',
    maxLevel: 3,
    desc: 'ทำงานอัตโนมัติเมื่อตอบผิด! ป้องกันไม่ให้ Combo แตก และบล็อกดาเมจบอสไม่ให้เสียหัวใจ!',
    levels: ['ป้องกันได้ 1 ครั้ง/ด่าน', 'ป้องกันได้ 2 ครั้ง/ด่าน', 'ป้องกันได้ 3 ครั้ง/ด่าน'],
    chargesByLevel: [0, 1, 2, 3]
  },
  {
    id: 'xpSurge',
    type: 'passive',
    icon: '⚡',
    name: 'ปัญญาเร่งสปีด (XP Surge)',
    maxLevel: 3,
    desc: 'เพิ่มโบนัส XP ถาวรจากการตอบข้อสอบ อ่านสรุป ท่อง Flashcards และปราบบอส',
    levels: ['โบนัส XP +10%', 'โบนัส XP +20%', 'โบนัส XP +35%'],
    bonusByLevel: [0, 0.1, 0.2, 0.35]
  },
  {
    id: 'comboMaster',
    type: 'passive',
    icon: '🔥',
    name: 'จิตวิญญาณคอมโบ (Combo Master)',
    maxLevel: 3,
    desc: 'ตอบถูกติดกันได้ตัวคูณ XP แรงขึ้น และตี Critical บอสแรงขึ้นเมื่อติดคอมโบ!',
    levels: ['โบนัสคอมโบ +15%', 'โบนัสคอมโบ +30%', 'โบนัสคอมโบ +50%'],
    bonusByLevel: [0, 0.15, 0.3, 0.5]
  },
  {
    id: 'goldFortune',
    type: 'passive',
    icon: '💰',
    name: 'ขุมทรัพย์ตราชั่ง (Gold Fortune)',
    maxLevel: 3,
    desc: 'รับเหรียญตราชั่งเพิ่มจากทุกกิจกรรม เพื่อเอาไปซื้อไอเท็มและฉายาในร้านค้าเร็วขึ้น',
    levels: ['เหรียญเพิ่ม +20%', 'เหรียญเพิ่ม +40%', 'เหรียญเพิ่ม +60%'],
    bonusByLevel: [0, 0.2, 0.4, 0.6]
  }
];

export const RPG_BOSSES = [
  {
    id: 'boss-constitution',
    subjectId: 'constitution',
    icon: '🏛️',
    name: 'ผู้พิทักษ์ปราการรัฐธรรมนูญ',
    subtitle: 'บอสหมวด รธน. 2560 (ม.28–29, 188–196)',
    taunt: '“เจ้าแยกศาล 4 ประเภทกับองค์คณะ 9-9-30 ได้แม่นจริงหรือ?”',
    defeatQuote: '“ยอดเยี่ยม! เสาหลักแห่งความเป็นอิสระของตุลาการเป็นของเจ้าแล้ว!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 280,
    rewardGold: 180,
    color: '#1D4ED8'
  },
  {
    id: 'boss-court-org',
    subjectId: 'court-org',
    icon: '👹',
    name: 'จอมมารมาตรา 25 ศาลแขวง',
    subtitle: 'บอสหมวด พระธรรมนูญศาลยุติธรรม',
    taunt: '“คดีโทษ 3 ปี ข้าจะจำคุกคนเดียว 1 ปี... เจ้ากล้าค้านข้าไหม!”',
    defeatQuote: '“ไม่นะ! เจ้าแม่นทั้ง ม.24–27 และเกณฑ์ 6 เดือน/1 หมื่น ข้ายอมแพ้!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 300,
    rewardGold: 200,
    color: '#0F766E'
  },
  {
    id: 'boss-court-admin',
    subjectId: 'court-admin',
    icon: '🦅',
    name: 'พญาครุฑสามคณะกรรมการ',
    subtitle: 'บอสหมวด ก.ต. / ก.บ.ศ. / ก.ศ. & ระเบียบการลา',
    taunt: '“ใครคือประธาน ก.ศ.? ลาพักผ่อนสะสมได้กี่วัน? ตอบพลาดโดนหักพลัง!”',
    defeatQuote: '“เจ้าแยก ก.ต.-ก.บ.ศ.-ก.ศ. และวินัย 5 สถานได้คมกริบไร้ที่ติ!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 280,
    rewardGold: 180,
    color: '#7C3AED'
  },
  {
    id: 'boss-consumer-proc',
    subjectId: 'consumer-proc',
    icon: '🐉',
    name: 'มังกรค่าเสียหายเชิงลงโทษ 5 เท่า',
    subtitle: 'บอสหมวด พ.ร.บ.วิธีพิจารณาคดีผู้บริโภค 2551',
    taunt: '“ฟ้องด้วยวาจา ม.20 หรือกลับภาระพิสูจน์ ม.29 เจ้าจะผ่านด่านหัวใจงานคดีได้ไหม!”',
    defeatQuote: '“สมกับเป็นว่าที่เจ้าพนักงานคดี! พลังแห่ง ม.3–44 สยบข้าลงได้อย่างงดงาม!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 320,
    rewardGold: 220,
    color: '#C89B3C'
  },
  {
    id: 'boss-consumer-sub',
    subjectId: 'consumer-substantive',
    icon: '🧪',
    name: 'โกเลมสินค้าอันตราย & สัญญาไม่เป็นธรรม',
    subtitle: 'บอสหมวด สินค้าไม่ปลอดภัย & ข้อสัญญาฯ',
    taunt: '“หลัก Strict Liability กับอายุความสารสะสม 3/10 ปี คือกับดักของข้า!”',
    defeatQuote: '“เจ้าเจาะทะลุทั้ง ม.7 ข้อยกเว้น และ ม.4 บังคับเท่าที่เป็นธรรมได้หมด!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 300,
    rewardGold: 200,
    color: '#D97706'
  },
  {
    id: 'boss-civil-code',
    subjectId: 'civil-code',
    icon: '⚔️',
    name: 'อัศวินดอกเบี้ยผิดนัด ม.224/1',
    subtitle: 'บอสหมวด ป.พ.พ. ครบขาแพ่ง บรรพ 1–6',
    taunt: '“โมฆะ vs ฟ้องไม่ได้ ดอกเบี้ย 3%/5% สมรส 18 ปี มรดก... ลองรับดาบขาแพ่งดู!”',
    defeatQuote: '“ครบเครื่องทั้ง 6 บรรพ! ขาแพ่งของเจ้าแข็งแกร่งระดับท็อปแล้ว!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 320,
    rewardGold: 220,
    color: '#0284C7'
  },
  {
    id: 'boss-proc',
    subjectId: 'civil-crim-proc',
    icon: '⚡',
    name: 'ราชันย์สามประมวล (วิ.พ. / วิ.อ. / ป.อ.)',
    subtitle: 'บอสหมวด ป.วิ.แพ่ง + ป.วิ.อาญา + ป.อ.',
    taunt: '“ปิดหมาย 15+15 ฝากขัง 48/84 วัน บทตัดพยาน ม.226 และ ป.อ. ม.157 พร้อมหรือยัง!”',
    defeatQuote: '“ครบทั้ง 4 ขาอย่างแท้จริง! ไม่มีกับดักวิธีพิจารณาความใดหลอกเจ้าได้อีก!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 340,
    rewardGold: 240,
    color: '#DC2626'
  },
  {
    id: 'boss-corruption',
    subjectId: 'corruption-rules',
    icon: '👑',
    name: 'จักรพรรดิไต่สวนคดีทุจริตฯ 2569',
    subtitle: 'บอสหมวด วิ.ทุจริตฯ & นโยบาย ปธ.ศาลฎีกาคนที่ 52',
    taunt: '“หนีหยุดอายุความ ม.13 คำแนะนำ 10 ธ.ค. 69 ทั้ง 15 ข้อ... จงพิสูจน์ว่าเจ้าอัปเดตจริง!”',
    defeatQuote: '“คารวะในความแม่นยำ! เจ้าพร้อมทะลุ 80%+ สนามสอบศาลยุติธรรมแล้ว!”',
    questionCount: 10,
    playerHp: 3,
    rewardXp: 350,
    rewardGold: 250,
    color: '#059669'
  }
];

export const DAILY_QUEST_DEFS = [
  {
    id: 'dq-answer-10',
    icon: '⚔️',
    title: 'วอร์มอัพหน้าบัลลังก์',
    desc: 'ตอบข้อสอบถูกวันนี้ให้ครบ 10 ข้อ (โหมดใดก็ได้)',
    target: 10,
    metric: 'todayCorrect',
    rewardXp: 100,
    rewardGold: 60
  },
  {
    id: 'dq-flash-5',
    icon: '🃏',
    title: 'ปลุกความจำตัวบท',
    desc: 'ทบทวนและประเมิน Flashcards วันนี้ให้ครบ 5 ใบ',
    target: 5,
    metric: 'todayFlashcards',
    rewardXp: 80,
    rewardGold: 50
  },
  {
    id: 'dq-combo-5',
    icon: '🔥',
    title: 'คอมโบไร้พ่าย 5 ข้อรวด',
    desc: 'ตอบข้อสอบถูกติดต่อกัน 5 ข้อรวดในวันนี้',
    target: 5,
    metric: 'todayBestCombo',
    rewardXp: 120,
    rewardGold: 70
  },
  {
    id: 'dq-daily-drill',
    icon: '⚡',
    title: 'พิชิตภารกิจ 10 ข้อประจำวัน',
    desc: 'ทำโหมด "ท้าดวล 10 ข้อประจำวัน" ให้จบ 1 รอบ',
    target: 1,
    metric: 'todayDailyDone',
    rewardXp: 150,
    rewardGold: 90
  }
];

export const ACHIEVEMENT_DEFS = [
  {
    id: 'ach-first-blood',
    icon: '🎯',
    title: 'ก้าวแรกสู่บัลลังก์',
    desc: 'ตอบข้อสอบถูกสะสมครบ 10 ข้อ',
    check: (ctx) => ({ cur: Math.min(10, ctx.stats.currentlyCorrect), target: 10 }),
    rewardXp: 100,
    rewardGold: 60
  },
  {
    id: 'ach-century',
    icon: '💯',
    title: 'นักรบ 100 ข้อ',
    desc: 'ฝึกทำข้อสอบไม่ซ้ำข้อครบ 100 ข้อ',
    check: (ctx) => ({ cur: Math.min(100, ctx.stats.answeredUnique), target: 100 }),
    rewardXp: 250,
    rewardGold: 150
  },
  {
    id: 'ach-master-400',
    icon: '🏆',
    title: 'พิชิตคลัง 400 ข้อสมบูรณ์',
    desc: 'ฝึกทำข้อสอบครบ 300 ข้อขึ้นไปในคลัง 400 ข้อ',
    check: (ctx) => ({ cur: Math.min(300, ctx.stats.answeredUnique), target: 300 }),
    rewardXp: 500,
    rewardGold: 350
  },
  {
    id: 'ach-reader-all',
    icon: '📚',
    title: 'เจ้าสำนักคัมภีร์ 8 วิชา',
    desc: 'อ่านสรุปเนื้อหาฉบับสมบูรณ์ครบทั้ง 8 วิชา',
    check: (ctx) => ({ cur: ctx.stats.readSummariesCount, target: 8 }),
    rewardXp: 400,
    rewardGold: 250
  },
  {
    id: 'ach-flash-30',
    icon: '🃏',
    title: 'ความจำเพชร 30 ใบ',
    desc: 'จำ Flashcards แม่นแล้วครบ 30 ใบ',
    check: (ctx) => ({ cur: Math.min(30, ctx.stats.masteredFlashcards), target: 30 }),
    rewardXp: 220,
    rewardGold: 120
  },
  {
    id: 'ach-combo-10',
    icon: '🔥',
    title: 'คอมโบสายฟ้า 10 ข้อรวด!',
    desc: 'ทำสถิติตอบถูกติดต่อกันสูงสุดถึง 10 ข้อรวด',
    check: (ctx) => ({ cur: Math.min(10, ctx.rpg.bestCombo || 0), target: 10 }),
    rewardXp: 220,
    rewardGold: 140
  },
  {
    id: 'ach-score-80',
    icon: '🌟',
    title: 'เกียรตินิยม 80%+',
    desc: 'สอบจำลองหรือฝึกทำได้คะแนน ≥ 80% อย่างน้อย 1 ครั้ง',
    check: (ctx) => ({ cur: ctx.state.examHistory.some(e => e.percent >= 80) ? 1 : 0, target: 1 }),
    rewardXp: 250,
    rewardGold: 160
  },
  {
    id: 'ach-boss-1',
    icon: '⚔️',
    title: 'นักล่าบอสหน้าใหม่',
    desc: 'เอาชนะบอสประจำวิชาใน Boss Arena ได้ 1 ตัว',
    check: (ctx) => ({ cur: Math.min(1, Object.keys(ctx.rpg.bossesDefeated || {}).length), target: 1 }),
    rewardXp: 200,
    rewardGold: 120
  },
  {
    id: 'ach-boss-4',
    icon: '🐉',
    title: 'ผู้พิชิต 4 ขาเจ้าแห่งบอส',
    desc: 'เอาชนะบอสประจำวิชาสะสมครบ 4 ตัว',
    check: (ctx) => ({ cur: Math.min(4, Object.keys(ctx.rpg.bossesDefeated || {}).length), target: 4 }),
    rewardXp: 400,
    rewardGold: 260
  },
  {
    id: 'ach-boss-all',
    icon: '👑',
    title: 'ผู้พิชิต 8 บอสศาลยุติธรรม',
    desc: 'ปราบบอสครบทั้ง 8 วิชาใน Boss Arena!',
    check: (ctx) => ({ cur: Object.keys(ctx.rpg.bossesDefeated || {}).length, target: 8 }),
    rewardXp: 800,
    rewardGold: 600
  },
  {
    id: 'ach-streak-7',
    icon: '📅',
    title: 'วินัยเหล็ก 7 วันติด',
    desc: 'เข้าฝึกต่อเนื่องครบ 7 วันติดกัน',
    check: (ctx) => ({ cur: Math.min(7, ctx.state.streakDays || 1), target: 7 }),
    rewardXp: 300,
    rewardGold: 200
  },
  {
    id: 'ach-skill-3',
    icon: '⚡',
    title: 'ปรมาจารย์สายสกิล',
    desc: 'อัปเกรดสกิลใดก็ได้รวมกันอย่างน้อย 3 เลเวล',
    check: (ctx) => {
      const sum = Object.values(ctx.rpg.skills || {}).reduce((a, b) => a + b, 0);
      return { cur: Math.min(3, sum), target: 3 };
    },
    rewardXp: 150,
    rewardGold: 100
  }
];

export const SHOP_ITEMS = [
  {
    id: 'item-potion',
    kind: 'consumable',
    icon: '🧪',
    name: 'น้ำยาฟื้นพลังใจ (+1 HP)',
    desc: 'ใช้ฟื้นหัวใจ +1 ดวงทันทีระหว่างสู้บอสใน Boss Arena (กันพลาดเวลาโดนบอสตี!)',
    price: 80
  },
  {
    id: 'item-5050',
    kind: 'consumable',
    icon: '✂️',
    name: 'ตั๋วตัดช้อยส์ฉุกเฉิน',
    desc: 'เพิ่มโควตากดใช้ตัดช้อยส์ลวง 50/50 ได้ทันทีแม้สกิลหมดโควตา!',
    price: 70
  },
  {
    id: 'item-xp2x',
    kind: 'consumable',
    icon: '⚡',
    name: 'ยาเร่ง XP x2 (10 ข้อถัดไป)',
    desc: 'กดใช้เพื่อคูณ XP เป็น 2 เท่าในการตอบข้อสอบ 10 ข้อถัดไปทันที!',
    price: 120
  },
  {
    id: 'title-gold-scale',
    kind: 'cosmetic',
    icon: '⚖️',
    name: 'ฉายาพิเศษ: ผู้ถือตราชั่งทองคำ',
    badgeText: '⚖️ ผู้ถือตราชั่งทองคำ',
    desc: 'ติดฉายาสีทองสุดเท่ไว้บนการ์ดตัวละครใน Sidebar และ Dashboard',
    price: 180
  },
  {
    id: 'title-flame-80',
    kind: 'cosmetic',
    icon: '🔥',
    name: 'ฉายาพิเศษ: เปลวไฟพิชิต 80%+',
    badgeText: '🔥 เปลวไฟพิชิต 80%+',
    desc: 'ประดับฉายาสายลุยตัวจริง ประกาศเป้าหมายคะแนนภาค ข. เกิน 160/200',
    price: 240
  },
  {
    id: 'title-four-pillars',
    kind: 'cosmetic',
    icon: '🏛️',
    name: 'ฉายาพิเศษ: จอมยุทธ์ครบ 4 ขา',
    badgeText: '🏛️ จอมยุทธ์ครบ 4 ขา',
    desc: 'ฉายาเกียรติยศสำหรับผู้พิชิต ป.พ.พ. / ป.อ. / ป.วิ.แพ่ง / ป.วิ.อาญา',
    price: 320
  },
  {
    id: 'title-legend-1',
    kind: 'cosmetic',
    icon: '💎',
    name: 'ฉายาพิเศษ: ว่าที่อันดับ 1 บัญชีศาลฯ',
    badgeText: '💎 ว่าที่อันดับ 1 บัญชีศาลฯ',
    desc: 'ฉายาระดับตำนานสำหรับผู้เตรียมตัวพร้อมสูงสุดก่อนเข้าสนามสอบจริง',
    price: 450
  }
];
