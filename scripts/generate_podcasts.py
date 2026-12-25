import asyncio
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import edge_tts

PROJECT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_DIR / 'data'
AUDIO_DIR = PROJECT_DIR / 'audio'
CACHE_DIR = Path(tempfile.gettempdir()) / 'coj_podcast_neural_v3'

VOICE_FEMALE = 'th-TH-PremwadeeNeural'  # คุณแพร (Microsoft Studio Neural Female)
VOICE_MALE = 'th-TH-NiwatNeural'        # คุณนิวัฒน์ (Microsoft Studio Neural Male)
SPEECH_RATE = '-5%'                     # จังหวะช้าลงเล็กน้อย คมชัด ฟังง่ายตอนออกกำลังกาย

# ==================== JS DATA EXTRACTOR ====================
def extract_js_export(filepath: Path, var_name: str):
    text = filepath.read_text(encoding='utf-8')
    lines = [line for line in text.splitlines() if not line.lstrip().startswith('//')]
    cleaned = '\n'.join(lines)

    pattern = rf'(?:export\s+)?const\s+{re.escape(var_name)}\s*=\s*'
    m = re.search(pattern, cleaned)
    if not m:
        raise ValueError(f'Could not find {var_name} in {filepath}')
    start = m.end()
    open_ch = cleaned[start]
    close_ch = ']' if open_ch == '[' else '}'
    depth = 0
    in_str = None
    escaped = False
    end = start
    for i in range(start, len(cleaned)):
        ch = cleaned[i]
        if in_str:
            if escaped:
                escaped = False
            elif ch == '\\':
                escaped = True
            elif ch == in_str:
                in_str = None
            continue
        if ch in ("'", '"', '`'):
            in_str = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    return js_literal_to_python(cleaned[start:end])


def js_literal_to_python(js_code: str):
    out = []
    i = 0
    n = len(js_code)
    while i < n:
        ch = js_code[i]
        if ch in ("'", '"'):
            quote = ch
            i += 1
            buf = []
            while i < n:
                c = js_code[i]
                if c == '\\' and i + 1 < n:
                    nxt = js_code[i + 1]
                    if nxt == "'":
                        buf.append("'")
                    elif nxt == '"':
                        buf.append('\\"')
                    elif nxt == 'n':
                        buf.append('\\n')
                    elif nxt == 't':
                        buf.append('\\t')
                    elif nxt == '\\':
                        buf.append('\\\\')
                    else:
                        buf.append(nxt)
                    i += 2
                    continue
                if c == quote:
                    i += 1
                    break
                if c == '"' and quote == "'":
                    buf.append('\\"')
                elif c == '\n':
                    buf.append('\\n')
                else:
                    buf.append(c)
                i += 1
            out.append('"' + ''.join(buf) + '"')
        elif ch == '/' and i + 1 < n and js_code[i + 1] == '/':
            while i < n and js_code[i] != '\n':
                i += 1
        elif ch.isalpha() or ch == '_':
            j = i
            while j < n and (js_code[j].isalnum() or js_code[j] == '_'):
                j += 1
            word = js_code[i:j]
            k = j
            while k < n and js_code[k] in ' \t\r\n':
                k += 1
            if k < n and js_code[k] == ':':
                out.append(f'"{word}"')
            else:
                out.append(word)
            i = j
        else:
            out.append(ch)
            i += 1
    json_str = re.sub(r',\s*([\]}])', r'\1', ''.join(out))
    return json.loads(json_str)


# ==================== THAI LEGAL PRONUNCIATION DICTIONARY ====================
PRONUNCIATION_MAP = [
    # English legal / IT terms -> clear spoken Thai
    (r'(?i)Strict\s+Liability', 'หลักความรับผิดโดยเคร่งครัด สตริกต์ ไลอะบิลิตี'),
    (r'(?i)Therapeutic\s+Justice', 'กระบวนการยุติธรรมเพื่อการเยียวยา เทอราพิวติก จัสติส'),
    (r'(?i)Class\s+Action', 'การดำเนินคดีแบบกลุ่ม คลาส แอ็กชัน'),
    (r'(?i)Active\s+Recall', 'การทบทวนแบบถามตอบ'),
    (r'(?i)Online\s+Mediation', 'การไกล่เกลี่ยออนไลน์'),
    (r'(?i)Online\s+Hearing', 'การพิจารณาคดีออนไลน์'),
    (r'(?i)Web\s+Conference', 'การประชุมทางจอภาพ'),
    (r'(?i)Value-based\s+Confiscation', 'การริบทรัพย์สินตามมูลค่า'),
    (r'(?i)Standard\s+Form\s+Contract', 'สัญญาสำเร็จรูป'),
    (r'(?i)Reverse\s+Burden\s+of\s+Proof', 'หลักกลับภาระการพิสูจน์'),
    (r'(?i)Component\s+Manufacturer', 'ผู้ผลิตส่วนประกอบของสินค้า'),
    (r'(?i)Piercing\s+the\s+Corporate\s+Veil', 'หลักการเจาะม่านนิติบุคคล'),
    (r'(?i)Non-Compete\s+Clause', 'ข้อตกลงห้ามแข่งขันทางการค้า'),
    (r'(?i)Contra\s+Proferentem', 'หลักตีความให้เป็นคุณแก่ฝ่ายที่ไม่ได้ร่างสัญญา'),
    (r'(?i)Presumption\s+of\s+Innocence', 'หลักสันนิษฐานว่าเป็นผู้บริสุทธิ์'),
    (r'(?i)Inquisitorial\s+System', 'ระบบไต่สวน'),
    (r'(?i)In\s+Dubio\s+Pro\s+Reo', 'หลักยกประโยชน์แห่งความสงสัยให้จำเลย'),
    (r'(?i)Exclusionary\s+Rule', 'บทตัดพยานหลักฐาน'),
    (r'(?i)Audi\s+Alteram\s+Partem', 'หลักการฟังความทั้งสองฝ่าย'),
    (r'(?i)Punitive\s+Damages', 'ค่าเสียหายเพื่อการลงโทษ'),
    (r'(?i)General\s+Jurisdiction', 'เขตอำนาจศาลทั่วไป'),
    (r'(?i)Pure\s+Economic\s+Loss', 'ความเสียหายทางเศรษฐกิจต่อตัวสินค้า'),
    (r'(?i)Manufacturing', 'ด้านการผลิต'),
    (r'(?i)Design', 'ด้านการออกแบบ'),
    (r'(?i)Warning', 'ด้านคำเตือน'),
    (r'(?i)Confidentiality', 'หลักการรักษาความลับ'),
    (r'(?i)Impartiality', 'หลักความเป็นกลาง'),
    (r'(?i)Opt-out', 'การขอออกจากกลุ่ม'),
    (r'(?i)e-Filing', 'ระบบ อี ไฟลิ่ง'),
    (r'(?i)CIOS', 'ระบบ ซี ไอ โอ เอส'),
    (r'(?i)D-Court', 'ระบบศาลดิจิทัล ดี คอร์ท'),
    (r'(?i)GFMIS', 'ระบบ จี เอฟ เอ็ม ไอ เอส'),
    (r'(?i)e-GP', 'ระบบ อี จี พี'),
    (r'(?i)ThaiD', 'แอป ไทยดี'),
    (r'(?i)\bOEM\b', 'ผู้รับจ้างผลิต โอ อี เอ็ม'),
    (r'(?i)\bBudget\b', 'งบประมาณ'),
    (r'(?i)\bStaff\b', 'บุคลากร'),
    (r'(?i)\bHard\b', 'ระดับยาก'),
    (r'(?i)\bEM\b', 'กำไลอีเอ็ม'),
    (r'(?i)\bCEO\b', 'ผู้บริหารสูงสุด'),
    (r'(?i)\bHR\b', 'ฝ่ายบุคคล'),
    (r'(?i)Hearsay', 'พยานบอกเล่า'),

    # Thai legal abbreviations -> crisp full spoken Thai
    (r'พ\.ร\.ป\.', 'พระราชบัญญัติประกอบรัฐธรรมนูญ '),
    (r'พ\.ร\.บ\.', 'พระราชบัญญัติ '),
    (r'พ\.ร\.ก\.', 'พระราชกำหนด '),
    (r'พ\.ร\.ฎ\.', 'พระราชกฤษฎีกา '),
    (r'ป\.วิ\.แพ่ง', 'ประมวลกฎหมายวิธีพิจารณาความแพ่ง '),
    (r'ป\.วิ\.พ\.', 'ประมวลกฎหมายวิธีพิจารณาความแพ่ง '),
    (r'ป\.วิ\.อาญา', 'ประมวลกฎหมายวิธีพิจารณาความอาญา '),
    (r'ป\.วิ\.อ\.', 'ประมวลกฎหมายวิธีพิจารณาความอาญา '),
    (r'ป\.พ\.พ\.', 'ประมวลกฎหมายแพ่งและพาณิชย์ '),
    (r'ป\.อ\.', 'ประมวลกฎหมายอาญา '),
    (r'รธน\.', 'รัฐธรรมนูญ '),
    (r'พ\.ศ\.', 'พุทธศักราช '),
    (r'ปธ\.ศาลฎีกา', 'ประธานศาลฎีกา '),
    (r'ปธ\.ฎีกา', 'ประธานศาลฎีกา '),
    (r'ปธ\.อุทธรณ์', 'ประธานศาลอุทธรณ์ '),
    (r'ก\.บ\.ศ\.', 'กอ บอ สอ '),
    (r'ก\.ศ\.', 'กอ สอ '),
    (r'ก\.ต\.', 'กอ ตอ '),
    (r'ก\.พ\.', 'กอ พอ '),
    (r'ป\.ป\.ช\.', 'ปอ ปอ ชอ '),
    (r'สคบ\.', 'สอ คอ บอ '),
    (r'มอก\.', 'มอ ออ กอ '),
    (r'ส\.ส\.', 'สอ สอ '),
    (r'ส\.ว\.', 'สอ วอ '),
    (r'ครม\.', 'คณะรัฐมนตรี '),
    (r'รมต\.', 'รัฐมนตรี '),
    (r'ผอ\.', 'ผู้อำนวยการ '),
    (r'อย\.', 'ออ ยอ '),
    (r'วิ\.ผู้บริโภค', 'วิธีพิจารณาคดีผู้บริโภค '),
    (r'วิ\.ทุจริตฯ?', 'วิธีพิจารณาคดีทุจริตและประพฤติมิชอบ '),
    (r'(?i)\bvs\.?\b', ' เทียบกับ '),
    (r'อสังหาฯ', 'อสังหาริมทรัพย์ '),
    (r'(?<!อ)สังหาฯ', 'สังหาริมทรัพย์ '),
    (r'น\.ส\.3', 'นอ สอ สาม '),
    (r'บรรพ\s*(\d+)\s*[–-]\s*(\d+)', r'บับ \1 ถึง \2 '),
    (r'บรรพ\s*(\d+)', r'บับ \1 '),
    (r'ทุกบรรพ', 'ทุกบับ'),
    (r'(\d+)\s*–\s*(\d+)', r'\1 ถึง \2'),
    (r'ศาลฯ', 'ศาลยุติธรรม '),
    (r'ฯลฯ', 'และอื่นๆ '),
    (r'ม\.(\d+)', r'มาตรา \1 '),
    (r'ว\.(\d+)', r'วรรค \1 '),
    (r'ต\.ค\.', 'ตุลาคม '),
    (r'ธ\.ค\.', 'ธันวาคม '),
    (r'ม\.ค\.', 'มกราคม '),
    (r'ก\.ย\.', 'กันยายน '),
    (r'พ\.ย\.', 'พฤศจิกายน '),
    (r'ด\.', 'เดือน '),
    (r'ชม\.', 'ชั่วโมง '),
    (r'จ\.', 'จังหวัด '),
    (r'นาย ก\.', 'นาย กอ '),
    (r'นาย ข\.', 'นาย ขอ '),
    (r'>>>|->|→', ' นั่นคือ '),
    (r'≤|<=', ' ไม่เกิน '),
    (r'≥|>=', ' ตั้งแต่ '),
    (r'>', ' เกิน '),
    (r'<', ' น้อยกว่า '),
    (r'&', ' และ '),
    (r'\+', ' บวก '),
    (r'=', ' เท่ากับ '),
    (r'%', ' เปอร์เซ็นต์ '),
    (r'\[[^\]]+\]', ''),
]

EMOJI_RE = re.compile(
    '['
    '\U0001F300-\U0001FAFF'
    '\u2600-\u27BF'
    '\uFE0F'
    ']+',
    flags=re.UNICODE
)

# Keep only Thai letters, digits, commas (for numbers like 300,000), and spaces!
SAFE_THAI_RE = re.compile(r'[^\u0E00-\u0E7F0-9A-Za-z,\s]')


def clean_speech(text: str) -> str:
    s = str(text or '')
    s = EMOJI_RE.sub(' ', s)
    for pat, rep in PRONUNCIATION_MAP:
        s = re.sub(pat, rep, s)
    # Remove stray Thai ฯ unless part of valid word like กรุงเทพฯ
    s = re.sub(r'กรุงเทพฯ', 'กรุงเทพมหานคร', s)
    s = s.replace('ฯ', '')
    # Slashes: 222/1 -> 222 ทับ 1, otherwise หรือ
    s = re.sub(r'(\d+)\s*/\s*(\d+)', r'\1 ทับ \2', s)
    s = s.replace('/', ' หรือ ')
    s = s.replace('\n', ' ')
    # Remove commas NOT between digits (so 300,000 stays 300,000, but stray commas don't cause glitches)
    s = re.sub(r'(?<!\d),(?!\d)', ' ', s)
    s = SAFE_THAI_RE.sub(' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s


def split_into_breath_phrases(text: str, max_len: int = 240):
    """Split a paragraph into clear, naturally paced spoken phrases separated by real pauses."""
    raw = str(text or '')
    # First split on explicit line breaks, pipes, bullet dots, or double-dashes
    rough_parts = re.split(r'\n+|\s*\|\s*|\s*•\s*|\s+—\s+|\s+–\s+', raw)
    phrases = []
    for part in rough_parts:
        cleaned = clean_speech(part)
        if not cleaned:
            continue
        if len(cleaned) <= max_len:
            phrases.append(cleaned)
        else:
            # Split gently at spaces near max_len
            words = cleaned.split(' ')
            cur = ''
            for w in words:
                if len(cur) + len(w) + 1 > max_len and cur:
                    phrases.append(cur.strip())
                    cur = w
                else:
                    cur = (cur + ' ' + w).strip()
            if cur.strip():
                phrases.append(cur.strip())
    return phrases


def add_spoken(segments, host: str, text: str, pause_after: float = 0.65, intra_pause: float = 0.55):
    """Add text as naturally paced phrases with REAL silence gaps between every phrase/line!"""
    phrases = split_into_breath_phrases(text, max_len=240)
    for i, ph in enumerate(phrases):
        segments.append((host, ph))
        if i < len(phrases) - 1:
            segments.append(('PAUSE', intra_pause))
    if phrases and pause_after > 0:
        segments.append(('PAUSE', pause_after))


# ==================== DATA LOADER ====================
def load_all_data():
    summaries_p1 = extract_js_export(DATA_DIR / 'summariesPart1.js', 'SUMMARIES_PART1')
    summaries_p2 = extract_js_export(DATA_DIR / 'summariesPart2.js', 'SUMMARIES_PART2')
    summaries = summaries_p1 + summaries_p2
    strategy = extract_js_export(DATA_DIR / 'summaries.js', 'TARGET_80_STRATEGY')
    mnemonics = extract_js_export(DATA_DIR / 'summaries.js', 'MNEMONIC_CHEATSHEET')
    tables = extract_js_export(DATA_DIR / 'summaries.js', 'COMPARISON_TABLES')
    numbers = extract_js_export(DATA_DIR / 'summaries.js', 'KEY_NUMBERS')
    law_lookup = extract_js_export(DATA_DIR / 'lawLookup.js', 'LAW_LOOKUP')
    flashcards = extract_js_export(DATA_DIR / 'flashcards.js', 'FLASHCARDS')

    q_base = extract_js_export(DATA_DIR / 'questions.js', 'BASE_QUESTIONS')
    q_extra = extract_js_export(DATA_DIR / 'questionsExtra.js', 'EXTRA_QUESTIONS')
    q_mastery = extract_js_export(DATA_DIR / 'questionsMastery.js', 'MASTERY_QUESTIONS')
    q_pro = extract_js_export(DATA_DIR / 'questionsPro.js', 'PRO_QUESTIONS')
    q_ccc = extract_js_export(DATA_DIR / 'questionsCivilCode.js', 'CIVIL_CODE_QUESTIONS')
    q_dp1 = extract_js_export(DATA_DIR / 'questionsDeepPart1.js', 'DEEP_PART1_QUESTIONS')
    q_dp2a = extract_js_export(DATA_DIR / 'questionsDeepPart2A.js', 'DEEP_PART2A_QUESTIONS')
    q_dp2b = extract_js_export(DATA_DIR / 'questionsDeepPart2B.js', 'DEEP_PART2B_QUESTIONS')
    questions = q_base + q_extra + q_mastery + q_pro + q_ccc + q_dp1 + q_dp2a + q_dp2b

    return {
        'summaries': summaries,
        'strategy': strategy,
        'mnemonics': mnemonics,
        'tables': tables,
        'numbers': numbers,
        'law_lookup': law_lookup,
        'flashcards': flashcards,
        'questions': questions
    }


def add_subject_deep_dive(segments, chapter_markers, summary, flashcards, questions, max_flashcards=8, max_questions=8):
    chapter_markers.append((len(segments), summary['title'].replace('สรุปเน้นออกสอบ: ', '')))

    # 1. Intro & Mental Model
    add_spoken(segments, 'F', f"เข้าสู่หัวข้อ {summary['title']} กันนะคะ", pause_after=0.7)
    add_spoken(segments, 'F', "ก่อนจะจำตัวบทมาตรา เรามาทำความเข้าใจภาพรวมและเจตนารมณ์ของกฎหมายกันก่อนค่ะ", pause_after=0.6)
    if summary.get('mentalModel'):
        add_spoken(segments, 'M', summary['mentalModel'], pause_after=1.0)

    # 2. Mnemonic
    if summary.get('mnemonic'):
        add_spoken(segments, 'F', "ทีนี้มาจำสูตรรวบรัดสำหรับใช้ในห้องสอบกันค่ะ ท่องให้ขึ้นใจเลยนะคะ", pause_after=0.6)
        add_spoken(segments, 'M', summary['mnemonic']['code'], pause_after=0.8)
        for idx, b in enumerate(summary['mnemonic']['breakdown'], 1):
            host = 'F' if idx % 2 == 1 else 'M'
            add_spoken(segments, host, f"ประเด็นที่ {idx} {b}", pause_after=0.7)
        segments.append(('PAUSE', 0.5))

    # 3. Flowchart
    if summary.get('flowchart'):
        add_spoken(segments, 'F', "เรามาไล่ลำดับขั้นตอนการทำงานและการคิดวิเคราะห์ข้อสอบทีละขั้นกันค่ะ", pause_after=0.7)
        for step in summary['flowchart']:
            add_spoken(segments, 'M', f"{step['step']} {step['detail']}", pause_after=0.75)
        segments.append(('PAUSE', 0.4))

    # 4. Detailed Legal Sections (every bullet has its own breath pause!)
    for sec in summary['sections']:
        add_spoken(segments, 'F', f"หัวข้อ {sec['heading']}", pause_after=0.75)
        for idx, pt in enumerate(sec['points']):
            host = 'M' if idx % 2 == 0 else 'F'
            add_spoken(segments, host, pt, pause_after=0.7)
        segments.append(('PAUSE', 0.5))

    # 5. Contrasting Traps
    if summary.get('traps'):
        add_spoken(segments, 'F', "ระวังกับดักข้อสอบที่คนส่วนใหญ่มักจำสลับกันนะคะ", pause_after=0.7)
        for idx, t in enumerate(summary['traps'], 1):
            add_spoken(segments, 'F', f"กับดักที่ {idx} สิ่งที่คนมักเข้าใจผิดคือ {t['wrong']}", pause_after=0.65)
            add_spoken(segments, 'M', f"แต่ที่ถูกต้องตามกฎหมายคือ {t['right']} ครับ", pause_after=0.9)

    # 6. Active Recall Flashcards
    sub_fcs = [fc for fc in flashcards if fc['subjectId'] == summary['subjectId']][:max_flashcards]
    if sub_fcs:
        chapter_markers.append((len(segments), f"ถาม-ตอบทบทวนความจำ ({len(sub_fcs)} ข้อ)"))
        add_spoken(segments, 'F', f"ต่อไปเป็นช่วงทบทวนความจำแบบถามตอบ จำนวน {len(sub_fcs)} ข้อค่ะ ลองนึกคำตอบในใจช่วงเว้นจังหวะก่อนฟังเฉลยนะคะ", pause_after=1.0)
        for i, fc in enumerate(sub_fcs, 1):
            add_spoken(segments, 'F', f"คำถามที่ {i} {fc['front']}", pause_after=2.6)
            add_spoken(segments, 'M', f"เฉลยครับ {fc['back']}", pause_after=0.55)
            add_spoken(segments, 'M', f"อ้างอิง {fc['citation']}", pause_after=0.9)

    # 7. Active Recall Hard/High-Yield Exam Questions
    sub_qs = [q for q in questions if q['subjectId'] == summary['subjectId']]
    sub_qs_sorted = sorted(sub_qs, key=lambda q: 0 if q.get('difficulty') == 'hard' else 1 if q.get('difficulty') == 'medium' else 2)
    selected_qs = sub_qs_sorted[:max_questions]
    if selected_qs:
        chapter_markers.append((len(segments), f"ตะลุยโจทย์แนวข้อสอบจริง ({len(selected_qs)} ข้อ)"))
        add_spoken(segments, 'M', f"ช่วงสุดท้ายของหมวดนี้ มาตะลุยแนวข้อสอบจริงคัดเน้น {len(selected_qs)} ข้อครับ ฟังโจทย์แล้วลองคิดคำตอบก่อนฟังเฉลยนะครับ", pause_after=1.0)
        for i, q in enumerate(selected_qs, 1):
            correct_opt = q['options'][q['answerIndex']]
            add_spoken(segments, 'F', f"แนวข้อสอบข้อที่ {i} {q['question']}", pause_after=2.6)
            add_spoken(segments, 'M', f"คำตอบที่ถูกต้องคือ {correct_opt}", pause_after=0.6)
            add_spoken(segments, 'M', f"เหตุผลตาม {q['citation']} คือ {q['explanation']}", pause_after=0.6)
            if q.get('tip'):
                add_spoken(segments, 'F', f"จุดหลอกที่ออกสอบบ่อยคือ {q['tip']}", pause_after=0.95)


def build_podcast_parts(data):
    sum_by_id = {s['subjectId']: s for s in data['summaries']}
    parts = []

    # ---- PART 1: หมวดที่ 1 เต็มระบบ (80 คะแนน) ----
    segs1, chaps1 = [], []
    add_spoken(segs1, 'F', "สวัสดีค่ะ ยินดีต้อนรับสู่พอดแคสต์เสียงสรุป สอบติดเจ้าพนักงานคดี ศาลยุติธรรม ภาค ข. เป้าหมายคะแนนเกิน 80 เปอร์เซ็นต์", pause_after=0.7)
    add_spoken(segs1, 'F', "พาร์ทที่ 1 เจาะลึกหมวดที่ 1 เต็มระบบ 80 คะแนน ครอบคลุมรัฐธรรมนูญ 2560 พระธรรมนูญศาลยุติธรรม และกฎหมายบริหารราชการศาลยุติธรรมค่ะ", pause_after=0.7)
    add_spoken(segs1, 'M', "พาร์ทนี้ใช้เสียงคู่ธรรมชาติ ปรับจังหวะพูดช้าชัด เว้นจังหวะหายใจทุกประโยค เพื่อให้ฟังเข้าใจง่ายระหว่างออกกำลังกายหรือขับรถครับ พร้อมแล้วเริ่มกันเลยครับ", pause_after=1.2)

    for sid in ['constitution', 'court-org', 'court-admin']:
        add_subject_deep_dive(segs1, chaps1, sum_by_id[sid], data['flashcards'], data['questions'], max_flashcards=7, max_questions=7)

    chaps1.append((len(segs1), "ตารางเปรียบเทียบ ก.ต./ก.บ.ศ./ก.ศ. และ ม.24-27"))
    add_spoken(segs1, 'F', "ก่อนจบพาร์ทที่ 1 มาทบทวนตารางเปรียบเทียบสำคัญ 2 ชุดที่ออกสอบแทบทุกปีกันค่ะ", pause_after=0.8)
    for tbl in data['tables'][:2]:
        add_spoken(segs1, 'M', tbl['title'], pause_after=0.7)
        for row in tbl['rows']:
            row_desc = ' '.join(f"{h} คือ {c}" for h, c in zip(tbl['headers'], row))
            add_spoken(segs1, 'F', row_desc, pause_after=0.75)
    add_spoken(segs1, 'M', "จบพาร์ทที่ 1 หมวดกฎหมายองค์กรและระเบียบราชการ 80 คะแนนเรียบร้อยครับ เจอกันต่อในพาร์ทที่ 2 ครับ", pause_after=1.0)

    parts.append({
        'id': 'part1',
        'filename': 'part1-court-org-80pts.mp3',
        'badge': 'PART 1 • หมวดที่ 1 (80 คะแนน)',
        'title': 'เจาะลึกหมวดที่ 1 เต็มระบบ: รธน. 2560 + พระธรรมนูญศาลฯ + ก.บ.ศ./ก.ศ. & ระเบียบการลา',
        'description': 'เสียงสตูดิโอ Neural ไทยแท้ 2 เสียง เว้นจังหวะหายใจชัดทุกประโยค ครบเจตนารมณ์ สูตรจำ ผังขั้นตอน ตารางเปรียบเทียบ และช่วงถาม-ตอบ Active Recall',
        'segments': segs1,
        'chapters': chaps1
    })

    # ---- PART 2: หัวใจงานเจ้าพนักงานคดี ----
    segs2, chaps2 = [], []
    add_spoken(segs2, 'F', "ยินดีต้อนรับสู่พอดแคสต์ สอบติดเจ้าพนักงานคดี ศาลยุติธรรม พาร์ทที่ 2 เจาะลึกหัวใจสำคัญที่สุดของตำแหน่งเจ้าพนักงานคดีค่ะ", pause_after=0.7)
    add_spoken(segs2, 'M', "พาร์ทนี้ครอบคลุมพระราชบัญญัติวิธีพิจารณาคดีผู้บริโภค พุทธศักราช 2551 แผนกคดีซื้อขายออนไลน์ คดีแบบกลุ่ม พระราชบัญญัติสินค้าไม่ปลอดภัย และพระราชบัญญัติว่าด้วยข้อสัญญาที่ไม่เป็นธรรมครับ เริ่มกันเลยครับ", pause_after=1.2)

    for sid in ['consumer-proc', 'consumer-substantive']:
        add_subject_deep_dive(segs2, chaps2, sum_by_id[sid], data['flashcards'], data['questions'], max_flashcards=10, max_questions=10)

    chaps2.append((len(segs2), "ตารางเปรียบเทียบค่าเสียหายเชิงลงโทษ ม.42 vs ม.11"))
    add_spoken(segs2, 'F', "ก่อนจบพาร์ทที่ 2 มาเน้นตารางเปรียบเทียบค่าเสียหายเชิงลงโทษที่คนสอบมักจำสลับกันนะคะ", pause_after=0.8)
    tbl4 = data['tables'][3]
    add_spoken(segs2, 'M', tbl4['title'], pause_after=0.7)
    for row in tbl4['rows']:
        row_desc = ' '.join(f"{h} คือ {c}" for h, c in zip(tbl4['headers'], row))
        add_spoken(segs2, 'F', row_desc, pause_after=0.75)
    add_spoken(segs2, 'M', "จบพาร์ทที่ 2 หัวใจงานเจ้าพนักงานคดีและกฎหมายคุ้มครองผู้บริโภคครบถ้วนแล้วครับ ฟังต่อในพาร์ทที่ 3 ได้เลยครับ", pause_after=1.0)

    parts.append({
        'id': 'part2',
        'filename': 'part2-consumer-case-officer.mp3',
        'badge': 'PART 2 • หัวใจงานเจ้าพนักงานคดี',
        'title': 'เจาะลึก พ.ร.บ.วิธีพิจารณาคดีผู้บริโภค + สินค้าไม่ปลอดภัย + ข้อสัญญาไม่เป็นธรรม',
        'description': 'เสียงสตูดิโอ Neural ไทยแท้ 2 เสียง เว้นจังหวะฟังสบาย เจาะทุกมาตราทอง ม.3, 4, 8, 11, 17, 18, 20, 25, 29, 39-44 ซื้อขายออนไลน์ Class Action และถาม-ตอบ',
        'segments': segs2,
        'chapters': chaps2
    })

    # ---- PART 3: ป.วิ.แพ่ง / ป.วิ.อาญา / ป.อ. + คดีทุจริตฯ + อัปเดต 2569-2570 ----
    segs3, chaps3 = [], []
    add_spoken(segs3, 'F', "ยินดีต้อนรับสู่พอดแคสต์ สอบติดเจ้าพนักงานคดี ศาลยุติธรรม พาร์ทที่ 3 ค่ะ", pause_after=0.7)
    add_spoken(segs3, 'M', "พาร์ทนี้เจาะลึกประมวลกฎหมายวิธีพิจารณาความแพ่ง อาญา ประมวลกฎหมายอาญา พระราชบัญญัติวิธีพิจารณาคดีทุจริตและประพฤติมิชอบ และอัปเดตล่าสุด นโยบายประธานศาลฎีกาคนที่ 52 นายวีระพงศ์ สุดาวงศ์ พร้อมคำแนะนำคดีทุจริต 15 ข้อ ลงนาม 10 ธันวาคม 2569 ครับ", pause_after=1.2)

    for sid in ['civil-crim-proc', 'corruption-rules']:
        add_subject_deep_dive(segs3, chaps3, sum_by_id[sid], data['flashcards'], data['questions'], max_flashcards=10, max_questions=10)

    chaps3.append((len(segs3), "ตารางเทียบคดีแพ่ง-ผู้บริโภค-ทุจริต & ปธ.ศาลฎีกา 50-52"))
    for tbl in [data['tables'][2], data['tables'][4]]:
        add_spoken(segs3, 'M', tbl['title'], pause_after=0.7)
        for row in tbl['rows']:
            row_desc = ' '.join(f"{h} คือ {c}" for h, c in zip(tbl['headers'], row))
            add_spoken(segs3, 'F', row_desc, pause_after=0.75)
    add_spoken(segs3, 'M', "จบพาร์ทที่ 3 เรียบร้อยครับ ต่อด้วยพาร์ทที่ 4 มาราธอนติวเข้มโค้งสุดท้าย 80 เปอร์เซ็นต์ได้เลยครับ", pause_after=1.0)

    parts.append({
        'id': 'part3',
        'filename': 'part3-procedure-corruption-2569.mp3',
        'badge': 'PART 3 • วิ.แพ่ง/อาญา + อัปเดต 2569–2570',
        'title': 'เจาะลึก ป.วิ.แพ่ง/อาญา/ป.อ. + คดีทุจริตฯ 2559 + นโยบาย ปธ.ศาลฎีกาคนที่ 52 & คำแนะนำ 10 ธ.ค. 69',
        'description': 'เสียงสตูดิโอ Neural ไทยแท้ 2 เสียง เว้นจังหวะฟังสบาย ครบปิดหมาย 15+15 ฝากขัง 48/84 วัน ประกันตัว พยาน ระบบไต่สวน และอัปเดตสดใหม่ 2569-2570',
        'segments': segs3,
        'chapters': chaps3
    })

    # ---- PART 4: มาราธอนติวเข้มโค้งสุดท้าย 80%+ ----
    segs4, chaps4 = [], []
    add_spoken(segs4, 'F', "ยินดีต้อนรับสู่พาร์ทที่ 4 มาราธอนติวเข้มโค้งสุดท้าย พิชิตคะแนนภาค ข. เกิน 80 เปอร์เซ็นต์ค่ะ", pause_after=0.7)
    add_spoken(segs4, 'M', "เหมาะสำหรับเปิดฟังวนตอนวิ่ง ออกกำลังกาย หรือ 7 วันสุดท้ายก่อนเข้าห้องสอบ รวมกลยุทธ์ 160 คะแนนขึ้นไป คัมภีร์สูตรจำ 8 สูตร ตัวเลขสำคัญ 14 จุด คลัง 32 มาตราหลัก และตะลุยข้อยาก 25 ข้อครับ", pause_after=1.2)

    chaps4.append((len(segs4), "กลยุทธ์วางงบคะแนน 160+/200 & 4 เทคนิคตัดช้อยส์"))
    add_spoken(segs4, 'F', "เริ่มด้วยแผนวางงบคะแนนภาค ข. เป้าหมาย 160 คะแนนขึ้นไปจากเต็ม 200 คะแนนค่ะ", pause_after=0.7)
    for b in data['strategy']['budget']:
        add_spoken(segs4, 'M', f"{b['part']} ตั้งเป้าที่ {b['goal']} เหตุผลคือ {b['reason']}", pause_after=0.8)
    add_spoken(segs4, 'F', "และนี่คือ 4 เทคนิคตัดช้อยส์ในห้องสอบจริงค่ะ", pause_after=0.7)
    for t in data['strategy']['tactics']:
        add_spoken(segs4, 'M', t, pause_after=0.8)

    chaps4.append((len(segs4), "คัมภีร์สูตรจำรวบรัด 8 สูตร ครบทั้ง 7 วิชา"))
    add_spoken(segs4, 'F', "ต่อไปมาท่องคัมภีร์สูตรจำรวบรัดทั้ง 8 สูตรให้ขึ้นใจกันค่ะ", pause_after=0.8)
    for idx, mn in enumerate(data['mnemonics'], 1):
        add_spoken(segs4, 'F', f"สูตรที่ {idx} หมวด {mn['category']} {mn['title']}", pause_after=0.6)
        add_spoken(segs4, 'M', f"สูตรจำคือ {mn['formula']}", pause_after=0.65)
        add_spoken(segs4, 'M', f"วิธีใช้ในห้องสอบ {mn['explain']}", pause_after=0.9)

    chaps4.append((len(segs4), "รวม 14 ตัวเลข ระยะเวลา และอายุความห้ามพลาด"))
    add_spoken(segs4, 'F', "ช่วงทบทวนความเร็วสูง 14 ตัวเลข ระยะเวลา อายุความ และองค์คณะที่ออกสอบบ่อยที่สุดค่ะ", pause_after=0.8)
    for idx, num in enumerate(data['numbers'], 1):
        add_spoken(segs4, 'F', f"ตัวเลขที่ {idx} {num['label']} ตัวเลขที่ต้องจำคือเท่าไรคะ", pause_after=2.2)
        add_spoken(segs4, 'M', f"คำตอบคือ {num['number']} อ้างอิง {num['ref']}", pause_after=0.8)

    chaps4.append((len(segs4), "สแกนคลัง 32 มาตราหลัก + จุดหลอก"))
    add_spoken(segs4, 'F', "ต่อด้วยการสแกนคลัง 32 มาตราหลักพร้อมจุดหลอกที่ออกสอบบ่อยค่ะ", pause_after=0.8)
    for idx, law in enumerate(data['law_lookup'], 1):
        add_spoken(segs4, 'M', f"มาตราชุดที่ {idx} {law['code']} เรื่อง {law['title']}", pause_after=0.55)
        add_spoken(segs4, 'M', f"หลักสำคัญคือ {law['summary']}", pause_after=0.6)
        add_spoken(segs4, 'F', f"ระวังจุดหลอกคือ {law['trap']}", pause_after=0.85)

    hard_qs = [q for q in data['questions'] if q.get('difficulty') == 'hard'][:25]
    chaps4.append((len(segs4), f"มาราธอนถาม-ตอบข้อสอบระดับยาก 80%+ ({len(hard_qs)} ข้อ)"))
    add_spoken(segs4, 'F', f"และช่วงไฮไลต์สุดท้าย ตะลุยถามตอบข้อสอบระดับยากคัดเน้น {len(hard_qs)} ข้อ ลองคิดคำตอบในช่วงเว้นจังหวะทุกข้อนะคะ", pause_after=1.0)
    for idx, q in enumerate(hard_qs, 1):
        ans = q['options'][q['answerIndex']]
        add_spoken(segs4, 'F', f"ข้อยากที่ {idx} {q['question']}", pause_after=2.6)
        add_spoken(segs4, 'M', f"เฉลยคือ {ans}", pause_after=0.55)
        add_spoken(segs4, 'M', f"อ้างอิง {q['citation']} {q['explanation']}", pause_after=0.6)
        if q.get('tip'):
            add_spoken(segs4, 'F', f"จำจุดหลอกไว้ว่า {q['tip']}", pause_after=0.95)

    add_spoken(segs4, 'M', "สุดยอดมากครับ คุณฟังติวเข้มโค้งสุดท้ายจบครบทั้ง 4 พาร์ทแล้ว ขอให้สอบผ่านภาค ข. เกิน 80 เปอร์เซ็นต์ ขึ้นบัญชีอันดับต้นๆ และได้บรรจุเป็นเจ้าพนักงานคดีปฏิบัติการ สำนักงานศาลยุติธรรมสมความตั้งใจนะครับ", pause_after=1.2)

    parts.append({
        'id': 'part4',
        'filename': 'part4-marathon-80plus-drill.mp3',
        'badge': 'PART 4 • มาราธอนโค้งสุดท้าย 80%+',
        'title': 'มาราธอนติวเข้ม 80%+: สูตรจำ 8 สูตร + 14 ตัวเลข + 32 มาตราหลัก + ตะลุยข้อยาก 25 ข้อ',
        'description': 'เสียงสตูดิโอ Neural ไทยแท้ 2 เสียง เว้นจังหวะหายใจชัดทุกบรรทัด เหมาะสำหรับเปิดฟังวนโค้งสุดท้ายก่อนเข้าห้องสอบจริง',
        'segments': segs4,
        'chapters': chaps4
    })

    # ---- PART 5: เจาะลึกประมวลกฎหมายแพ่งและพาณิชย์ (ครบขาแพ่ง บรรพ 1–6) ----
    segs5, chaps5 = [], []
    add_spoken(segs5, 'F', "ยินดีต้อนรับสู่พอดแคสต์ สอบติดเจ้าพนักงานคดี ศาลยุติธรรม พาร์ทที่ 5 ค่ะ พาร์ทนี้จัดเต็มเพื่อปิดจุดแข็งให้ครบทั้ง 4 ขากฎหมายหลักค่ะ", pause_after=0.7)
    add_spoken(segs5, 'M', "ครบทั้งประมวลกฎหมายแพ่งและพาณิชย์ อาญา วิแพ่ง และวิอาญา โดยพาร์ทที่ 5 นี้จะเจาะลึกประมวลกฎหมายแพ่งและพาณิชย์ครบทุกบรรพ ตั้งแต่บรรพ 1 ถึงบรรพ 6 นิติกรรม ดอกเบี้ยแก้ใหม่ 2564 ละเมิด เอกเทศสัญญา ค้ำประกัน จำนอง กฎหมายสมรสเท่าเทียม 18 ปี และมรดกครับ เริ่มกันเลยครับ", pause_after=1.2)

    add_subject_deep_dive(segs5, chaps5, sum_by_id['civil-code'], data['flashcards'], data['questions'], max_flashcards=20, max_questions=20)

    # Comparison Table #6 (แบบสัญญา & หลักฐานฟ้องร้อง)
    if len(data['tables']) >= 6:
        tbl6 = data['tables'][5]
        chaps5.append((len(segs5), "ตารางเทียบแบบสัญญา & หลักฐานฟ้องร้องใน ป.พ.พ."))
        add_spoken(segs5, 'F', "ต่อไปมาสรุปตารางเปรียบเทียบจุดที่ออกสอบบ่อยที่สุดในขาแพ่ง คือการแยกแบบสัญญาที่เป็นโมฆะ กับหลักฐานที่แค่ฟ้องบังคับคดีไม่ได้ค่ะ", pause_after=0.8)
        add_spoken(segs5, 'M', tbl6['title'], pause_after=0.7)
        for row in tbl6['rows']:
            row_desc = ' '.join(f"{h} คือ {c}" for h, c in zip(tbl6['headers'], row))
            add_spoken(segs5, 'F', row_desc, pause_after=0.75)

    # 8 Quick Laws for ป.พ.พ. + Mnemonic #9 + 4 Key Numbers
    ccc_laws = [law for law in data['law_lookup'] if law.get('subjectId') == 'civil-code']
    if ccc_laws:
        chaps5.append((len(segs5), f"สแกน {len(ccc_laws)} มาตราหลัก ป.พ.พ. + จุดหลอก"))
        add_spoken(segs5, 'F', f"ต่อด้วยการสแกน {len(ccc_laws)} มาตราทองของประมวลกฎหมายแพ่งและพาณิชย์พร้อมจุดหลอกที่ออกสอบบ่อยค่ะ", pause_after=0.8)
        for idx, law in enumerate(ccc_laws, 1):
            add_spoken(segs5, 'M', f"มาตราชุดที่ {idx} {law['code']} เรื่อง {law['title']}", pause_after=0.55)
            add_spoken(segs5, 'M', f"หลักสำคัญคือ {law['summary']}", pause_after=0.6)
            add_spoken(segs5, 'F', f"ระวังจุดหลอกคือ {law['trap']}", pause_after=0.85)

    ccc_nums = [n for n in data['numbers'] if 'ป.พ.พ.' in n.get('ref', '')]
    if ccc_nums:
        chaps5.append((len(segs5), f"ทบทวนตัวเลขสำคัญ ป.พ.พ. ({len(ccc_nums)} จุด)"))
        add_spoken(segs5, 'F', "ปิดท้ายด้วยทบทวนตัวเลขสำคัญและอายุความหลักในขาแพ่งแบบถามตอบเร็วกันค่ะ", pause_after=0.8)
        for idx, num in enumerate(ccc_nums, 1):
            add_spoken(segs5, 'F', f"ตัวเลขที่ {idx} {num['label']} ต้องจำเลขอะไรคะ", pause_after=2.2)
            add_spoken(segs5, 'M', f"คำตอบคือ {num['number']} อ้างอิง {num['ref']}", pause_after=0.8)

    add_spoken(segs5, 'M', "ยอดเยี่ยมมากครับ คุณเก็บครบประมวลกฎหมายแพ่งและพาณิชย์ทั้ง 6 บรรพ ครบทั้ง 4 ขากฎหมายหลักและกฎหมายเฉพาะศาลยุติธรรมครบทั้ง 5 พาร์ทแล้ว ขอให้สอบผ่านภาค ข. เกิน 80 เปอร์เซ็นต์สมความตั้งใจนะครับ", pause_after=1.2)

    parts.append({
        'id': 'part5',
        'filename': 'part5-civil-commercial-code.mp3',
        'badge': 'PART 5 • ป.พ.พ. (ครบขาแพ่ง บรรพ 1–6)',
        'title': 'เจาะลึก ป.พ.พ. ครบขาแพ่ง: นิติกรรม ดอกเบี้ยใหม่ 2564 ละเมิด เอกเทศสัญญา สมรสเท่าเทียม 18 ปี & มรดก',
        'description': 'เสียงสตูดิโอ Neural ไทยแท้ 2 เสียง เว้นจังหวะฟังสบาย ปิดครบ 4 ขากฎหมายหลัก พร้อม Flashcards 20 ข้อ โจทย์จริง 20 ข้อ ตารางเทียบแบบสัญญา และ 8 มาตราหลัก',
        'segments': segs5,
        'chapters': chaps5
    })

    return parts


# ==================== 100% MICROSOFT NEURAL SYNTHESIS ====================
def make_silence_mp3(duration_sec: float, out_path: Path):
    if out_path.exists() and out_path.stat().st_size > 100:
        return
    cmd = [
        'ffmpeg', '-y', '-f', 'lavfi',
        '-i', 'anullsrc=r=24000:cl=mono',
        '-t', f'{duration_sec:.2f}',
        '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '24000', '-ac', '1',
        str(out_path)
    ]
    subprocess.run(cmd, capture_output=True, check=True)


def get_mp3_duration_sec(path: Path) -> float:
    cmd = [
        'ffprobe', '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        str(path)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return float(res.stdout.strip())


async def synthesize_neural(sem: asyncio.Semaphore, text: str, kind: str, out_path: Path):
    if out_path.exists() and out_path.stat().st_size > 200:
        return
    cleaned = clean_speech(text)
    if not cleaned:
        make_silence_mp3(0.4, out_path)
        return

    primary_voice = VOICE_FEMALE if kind == 'F' else VOICE_MALE
    backup_voice = VOICE_MALE  # 100% Microsoft Neural fallback (never muffled gTTS!)

    async with sem:
        for attempt in range(4):
            voice = primary_voice if attempt < 3 else backup_voice
            try:
                comm = edge_tts.Communicate(cleaned, voice=voice, rate=SPEECH_RATE)
                await comm.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 200:
                    await asyncio.sleep(0.22)
                    return
            except Exception as e:
                wait_s = 2.0 * (attempt + 1)
                if attempt == 3:
                    raise RuntimeError(f'Neural TTS failed for "{cleaned[:40]}": {e}') from e
                await asyncio.sleep(wait_s)


async def generate_part(part, work_root: Path):
    part_dir = work_root / part['id']
    part_dir.mkdir(parents=True, exist_ok=True)
    clips_dir = work_root / 'clips'
    clips_dir.mkdir(parents=True, exist_ok=True)

    segments = part['segments']
    chapter_map = {idx: title for idx, title in part['chapters']}

    silence_cache = {}
    for kind, val in segments:
        if kind == 'PAUSE':
            key = f'{val:.2f}'
            if key not in silence_cache:
                sil_path = clips_dir / f'sil_{key}.mp3'
                make_silence_mp3(val, sil_path)
                silence_cache[key] = sil_path

    sem = asyncio.Semaphore(3)
    tasks = []
    seg_files = []
    speech_count = 0

    for idx, (kind, val) in enumerate(segments):
        if kind == 'PAUSE':
            seg_files.append((idx, silence_cache[f'{val:.2f}'], float(val)))
        else:
            h = hashlib.sha1(f'{kind}|{SPEECH_RATE}|{val}'.encode('utf-8')).hexdigest()[:16]
            out_file = clips_dir / f'{kind}_{h}.mp3'
            tasks.append(synthesize_neural(sem, val, kind, out_file))
            seg_files.append((idx, out_file, None))
            speech_count += 1

    print(f"[{part['id']}] Synthesizing {speech_count} crisp neural clips (Premwadee + Niwat, rate={SPEECH_RATE})...", flush=True)
    done = 0
    batch_size = 18
    for i in range(0, len(tasks), batch_size):
        await asyncio.gather(*tasks[i:i + batch_size])
        done += len(tasks[i:i + batch_size])
        if done % 54 == 0 or done == speech_count:
            print(f"[{part['id']}] Progress: {done}/{speech_count} clips", flush=True)

    concat_file = part_dir / 'concat.txt'
    chapters_out = []
    current_sec = 0.0
    lines = []

    for idx, fpath, known_dur in seg_files:
        if idx in chapter_map:
            chapters_out.append({
                'title': chapter_map[idx],
                'startSec': int(round(current_sec))
            })
        dur = known_dur if known_dur is not None else get_mp3_duration_sec(fpath)
        current_sec += dur
        escaped_path = str(fpath.resolve()).replace('\\', '/').replace("'", "'\\''")
        lines.append(f"file '{escaped_path}'")

    concat_file.write_text('\n'.join(lines), encoding='utf-8')

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    final_mp3 = AUDIO_DIR / part['filename']
    print(f"[{part['id']}] Stitching {len(lines)} clips (64kbps studio leveling) -> {final_mp3.name}...", flush=True)

    cmd = [
        'ffmpeg', '-y', '-f', 'concat', '-safe', '0',
        '-i', str(concat_file),
        '-af', 'highpass=f=80,dynaudnorm=f=150:g=15',
        '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '24000', '-ac', '1',
        str(final_mp3)
    ]
    subprocess.run(cmd, capture_output=True, check=True)

    real_dur = int(round(get_mp3_duration_sec(final_mp3)))
    size_mb = round(final_mp3.stat().st_size / (1024 * 1024), 2)
    print(f"[{part['id']}] DONE! Duration: {real_dur // 60}m {real_dur % 60:02d}s | Size: {size_mb} MB", flush=True)

    return {
        'id': part['id'],
        'badge': part['badge'],
        'title': part['title'],
        'description': part['description'],
        'src': f"./audio/{part['filename']}",
        'filename': part['filename'],
        'durationSec': real_dur,
        'sizeMB': size_mb,
        'chapters': chapters_out
    }


def write_podcasts_js(meta_list):
    out_path = DATA_DIR / 'podcasts.js'
    js_content = (
        '// Auto-generated by scripts/generate_podcasts.py (100% Microsoft Studio Neural + natural pauses)\n'
        'export const PODCAST_PARTS = '
        + json.dumps(meta_list, ensure_ascii=False, indent=2)
        + ';\n'
    )
    out_path.write_text(js_content, encoding='utf-8')
    print(f'Wrote {out_path}', flush=True)


async def main():
    dry_run = '--dry-run' in sys.argv
    only_parts = [a for a in sys.argv[1:] if a.startswith('part')]

    data = load_all_data()
    print(f"Loaded: {len(data['summaries'])} summaries, {len(data['flashcards'])} flashcards, {len(data['questions'])} questions, {len(data['law_lookup'])} laws", flush=True)

    parts = build_podcast_parts(data)
    if only_parts:
        parts = [p for p in parts if p['id'] in only_parts]

    for p in parts:
        speech_segs = [s for s in p['segments'] if s[0] != 'PAUSE']
        chars = sum(len(s[1]) for s in speech_segs)
        pauses = sum(s[1] for s in p['segments'] if s[0] == 'PAUSE')
        est_min = (chars / 820.0) + (pauses / 60.0)
        print(f"  • {p['id']}: {len(speech_segs)} breath-paced clips, {chars:,} chars, {pauses/60:.1f}m pauses, ~{est_min:.1f} mins ({len(p['chapters'])} chapters)", flush=True)

    if dry_run:
        return

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    # Preserve existing parts in data/podcasts.js when running selective parts (e.g. part5)
    existing_map = {}
    podcasts_js_path = DATA_DIR / 'podcasts.js'
    if only_parts and podcasts_js_path.exists():
        try:
            existing_list = extract_js_export(podcasts_js_path, 'PODCAST_PARTS')
            for item in existing_list:
                existing_map[item['id']] = item
        except Exception as e:
            print(f'Warning: could not load existing podcasts.js: {e}', flush=True)

    all_order = [p['id'] for p in build_podcast_parts(data)]
    for p in parts:
        meta = await generate_part(p, CACHE_DIR)
        existing_map[meta['id']] = meta
        ordered_results = [existing_map[pid] for pid in all_order if pid in existing_map]
        write_podcasts_js(ordered_results)


if __name__ == '__main__':
    asyncio.run(main())
