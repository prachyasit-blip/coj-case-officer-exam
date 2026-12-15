import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import edge_tts

PROJECT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_DIR / 'data'
AUDIO_DIR = PROJECT_DIR / 'audio'

VOICE_FEMALE = 'th-TH-PremwadeeNeural'  # Host A: คุณแพร (เล่าภาพรวม ตั้งคำถาม ชี้จุดผิด)
VOICE_MALE = 'th-TH-NiwatNeural'        # Host B: คุณนิวัฒน์ (เจาะตัวบท เฉลย สูตรจำ)

# ==================== JS DATA EXTRACTOR ====================
def extract_js_export(filepath: Path, var_name: str):
    """Parse a clean JS exported array/object literal into Python data."""
    text = filepath.read_text(encoding='utf-8')
    # Remove single-line // comments outside strings
    lines = []
    for line in text.splitlines():
        if line.lstrip().startswith('//'):
            continue
        lines.append(line)
    cleaned = '\n'.join(lines)

    pattern = rf'(?:export\s+)?const\s+{re.escape(var_name)}\s*=\s*'
    m = re.search(pattern, cleaned)
    if not m:
        raise ValueError(f'Could not find {var_name} in {filepath}')
    start = m.end()
    # Find matching closing bracket/brace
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

    js_literal = cleaned[start:end]
    return js_literal_to_python(js_literal)


def js_literal_to_python(js_code: str):
    """Convert JS object/array literal with single-quoted strings & unquoted keys to Python via JSON."""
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
            # Peek next non-space char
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

    json_str = ''.join(out)
    # Strip trailing commas before ] or }
    json_str = re.sub(r',\s*([\]}])', r'\1', json_str)
    return json.loads(json_str)


# ==================== NATURAL THAI SPEECH CLEANER ====================
REPLACEMENTS = [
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
    (r'ก\.บ\.ศ\.', 'กอ บอ สอ '),
    (r'ก\.ศ\.', 'กอ สอ '),
    (r'ก\.ต\.', 'กอ ตอ '),
    (r'ก\.พ\.', 'กอ พอ '),
    (r'ป\.ป\.ช\.', 'ปอ ปอ ชอ '),
    (r'สคบ\.', 'สอ คอ บอ '),
    (r'มอก\.', 'มอ ออ กอ '),
    (r'ม\.(\d+)', r'มาตรา \1'),
    (r'ว\.(\d+)', r'วรรค \1'),
    (r'ต\.ค\.', 'ตุลาคม '),
    (r'ธ\.ค\.', 'ธันวาคม '),
    (r'ม\.ค\.', 'มกราคม '),
    (r'ก\.ย\.', 'กันยายน '),
    (r'พ\.ย\.', 'พฤศจิกายน '),
    (r'ด\.', 'เดือน '),
    (r'ชม\.', 'ชั่วโมง '),
    (r'จ\.', 'จังหวัด '),
    (r'>>>|->|→', ' นั่นคือ '),
    (r'≤|<=', ' ไม่เกิน '),
    (r'≥|>=', ' ตั้งแต่ '),
    (r'>', ' เกิน '),
    (r'<', ' น้อยกว่า '),
    (r'&', ' และ '),
    (r'\+', ' บวก '),
    (r'=', ' เท่ากับ '),
    (r'%', ' เปอร์เซ็นต์ '),
    (r'\|', ' '),
    (r'•', ' '),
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

SAFE_CHARS_RE = re.compile(r'[^\u0E00-\u0E7FA-Za-z0-9\s,\.]')


def clean_speech(text: str) -> str:
    s = str(text or '')
    s = EMOJI_RE.sub(' ', s)
    for pat, rep in REPLACEMENTS:
        s = re.sub(pat, rep, s)
    s = s.replace('\n', ' ')
    # Replace slashes between numbers or words with smooth space/คำว่า ต่อ or หรือ
    s = re.sub(r'(\d+)\s*/\s*(\d+)', r'\1 ทับ \2', s)
    s = s.replace('/', ' หรือ ')
    # Strip any remaining symbols/brackets/dashes that can trip Edge TTS SSML parser
    s = SAFE_CHARS_RE.sub(' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s


# ==================== PODCAST SCRIPT BUILDER ====================
def load_all_data():
    summaries = extract_js_export(DATA_DIR / 'summaries.js', 'SUMMARIES')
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
    questions = q_base + q_extra + q_mastery + q_pro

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


def add_subject_deep_dive(segments, chapter_markers, summary, flashcards, questions, max_questions=12):
    """Build a thorough dual-voice lecture + trap contrast + active-recall drill for one subject."""
    chapter_markers.append((len(segments), summary['title'].replace('สรุปเน้นออกสอบ: ', '')))

    # 1. Intro & Mental Model
    segments.append(('F', f"เข้าสู่หัวข้อ {summary['title']} กันนะคะ ก่อนจะจำตัวบทมาตรา เรามาทำความเข้าใจภาพรวมและเจตนารมณ์ของกฎหมายกันก่อนค่ะ"))
    if summary.get('mentalModel'):
        segments.append(('M', summary['mentalModel']))
    segments.append(('PAUSE', 0.8))

    # 2. Mnemonic
    if summary.get('mnemonic'):
        breakdown_text = ' '.join(f"ข้อที่ {i} {b}" for i, b in enumerate(summary['mnemonic']['breakdown'], 1))
        segments.append(('F', f"ทีนี้มาจำสูตรรวบรัดสำหรับใช้ในห้องสอบกันค่ะ สูตรนี้ท่องให้ขึ้นใจเลยนะคะ {summary['mnemonic']['code']}"))
        segments.append(('M', f"ขยายความสูตรจำให้เห็นภาพชัดๆ ครับ {breakdown_text}"))
        segments.append(('PAUSE', 0.8))

    # 3. Flowchart
    if summary.get('flowchart'):
        flow_text = ' '.join(f"{step['step']} {step['detail']}" for step in summary['flowchart'])
        segments.append(('F', f"เรามาไล่ลำดับขั้นตอนการทำงานและการคิดวิเคราะห์ข้อสอบทีละขั้นกันค่ะ {flow_text}"))
        segments.append(('PAUSE', 0.8))

    # 4. Detailed Legal Sections (alternating hosts per section)
    for s_idx, sec in enumerate(summary['sections']):
        host = 'M' if s_idx % 2 == 0 else 'F'
        pts_text = ' '.join(sec['points'])
        segments.append((host, f"หัวข้อ {sec['heading']} , {pts_text}"))
        segments.append(('PAUSE', 0.6))

    # 5. Contrasting Cases (Traps)
    if summary.get('traps'):
        segments.append(('F', "ระวังกับดักข้อสอบที่คนส่วนใหญ่มักจำสลับกันนะคะ ฟังเปรียบเทียบระหว่างสิ่งที่มักเข้าใจผิดกับสิ่งที่ถูกต้องตามกฎหมายค่ะ"))
        for idx, t in enumerate(summary['traps'], 1):
            segments.append(('F', f"กับดักที่ {idx} สิ่งที่คนมักเข้าใจผิดคือ {t['wrong']}"))
            segments.append(('M', f"แต่ที่ถูกต้องตามกฎหมายคือ {t['right']} ครับ"))
        segments.append(('PAUSE', 1.0))

    # 6. Active Recall Flashcards for this subject (ALL cards!)
    sub_fcs = [fc for fc in flashcards if fc['subjectId'] == summary['subjectId']]
    if sub_fcs:
        chapter_markers.append((len(segments), f"ถาม-ตอบทบทวนความจำ ({len(sub_fcs)} ข้อ)"))
        segments.append(('F', f"ต่อไปเป็นช่วงทบทวนความจำแบบถามตอบ Active Recall จำนวน {len(sub_fcs)} ข้อค่ะ ฟังคำถามแล้วลองนึกคำตอบในใจช่วงเว้นจังหวะก่อนฟังเฉลยนะคะ"))
        for i, fc in enumerate(sub_fcs, 1):
            segments.append(('F', f"คำถามที่ {i} , {fc['front']}"))
            segments.append(('PAUSE', 2.2))
            segments.append(('M', f"เฉลยครับ , {fc['back']} , อ้างอิง {fc['citation']}"))
            segments.append(('PAUSE', 0.6))

    # 7. Active Recall Exam Questions (prioritizing hard & scenario questions)
    sub_qs = [q for q in questions if q['subjectId'] == summary['subjectId']]
    # Prioritize hard & medium questions so we cover the highest-yield 80%+ exam items
    sub_qs_sorted = sorted(sub_qs, key=lambda q: 0 if q.get('difficulty') == 'hard' else 1 if q.get('difficulty') == 'medium' else 2)
    selected_qs = sub_qs_sorted[:max_questions]
    if selected_qs:
        chapter_markers.append((len(segments), f"ตะลุยโจทย์แนวข้อสอบจริง ({len(selected_qs)} ข้อ)"))
        segments.append(('M', f"ช่วงสุดท้ายของหมวดนี้ มาตะลุยแนวข้อสอบจริงและโจทย์อุทาหรณ์คัดเน้น {len(selected_qs)} ข้อครับ ฟังโจทย์แล้วลองคิดคำตอบในใจก่อนฟังเฉลยและจุดหลอกครับ"))
        for i, q in enumerate(selected_qs, 1):
            correct_opt = q['options'][q['answerIndex']]
            segments.append(('F', f"แนวข้อสอบข้อที่ {i} , {q['question']}"))
            segments.append(('PAUSE', 2.2))
            tip_part = f" จุดหลอกที่ออกสอบบ่อยคือ {q['tip']}" if q.get('tip') else ""
            segments.append(('M', f"คำตอบที่ถูกต้องคือ {correct_opt} , เหตุผลตาม {q['citation']} คือ {q['explanation']}{tip_part}"))
            segments.append(('PAUSE', 0.7))


def build_podcast_parts(data):
    sum_by_id = {s['subjectId']: s for s in data['summaries']}
    parts = []

    # ---- PART 1: หมวดที่ 1 เต็มระบบ (80 คะแนน) ----
    segs1, chaps1 = [], []
    segs1.append(('F', "สวัสดีค่ะ ยินดีต้อนรับสู่พอดแคสต์เสียงสรุป สอบติดเจ้าพนักงานคดี ศาลยุติธรรม ภาค ข. เป้าหมายคะแนนเกิน 80 เปอร์เซ็นต์ พาร์ทที่ 1 เจาะลึกหมวดที่ 1 เต็มระบบ 80 คะแนน ครอบคลุม รัฐธรรมนูญ 2560 พระธรรมนูญศาลยุติธรรม และพระราชบัญญัติระเบียบบริหารราชการศาลยุติธรรม รวมถึงระเบียบการลาและวินัยข้าราชการค่ะ"))
    segs1.append(('M', "พาร์ทนี้ถูกออกแบบมาตามหลักจิตวิทยาการเรียนรู้แบบ 2 เสียงสลับถามตอบ เพื่อให้คุณเปิดฟังระหว่างออกกำลังกาย วิ่ง หรือขับรถได้เพลินๆ โดยสมองจะจำมาตราและข้อยกเว้นได้แม่นขึ้นหลายเท่า พร้อมแล้วเริ่มกันเลยครับ"))
    segs1.append(('PAUSE', 1.0))

    for sid in ['constitution', 'court-org', 'court-admin']:
        add_subject_deep_dive(segs1, chaps1, sum_by_id[sid], data['flashcards'], data['questions'], max_questions=10)

    # Add Comparison Tables 1 & 2
    chaps1.append((len(segs1), "ตารางเปรียบเทียบ ก.ต./ก.บ.ศ./ก.ศ. และ ม.24-27"))
    segs1.append(('F', "ก่อนจบพาร์ทที่ 1 มาทบทวนตารางเปรียบเทียบสำคัญ 2 ชุดที่ออกสอบแทบทุกปีกันค่ะ"))
    for tbl in data['tables'][:2]:
        rows_txt = ' '.join(' , '.join(f"{h} คือ {c}" for h, c in zip(tbl['headers'], row)) for row in tbl['rows'])
        segs1.append(('M', f"{tbl['title']} , {rows_txt}"))
    segs1.append(('M', "จบพาร์ทที่ 1 หมวดกฎหมายองค์กรและระเบียบราชการ 80 คะแนนเรียบร้อยครับ ถ้าฟังซ้ำให้แม่นจุดนี้ เก็บได้เกิน 70 เต็ม 80 แน่นอน เจอกันต่อในพาร์ทที่ 2 ครับ"))

    parts.append({
        'id': 'part1',
        'filename': 'part1-court-org-80pts.mp3',
        'badge': 'PART 1 • หมวดที่ 1 (80 คะแนน)',
        'title': 'เจาะลึกหมวดที่ 1 เต็มระบบ: รธน. 2560 + พระธรรมนูญศาลฯ + ก.บ.ศ./ก.ศ. & ระเบียบการลา',
        'description': 'สรุปเจตนารมณ์ สูตรจำ ผังขั้นตอน ตารางเปรียบเทียบ ก.ต./ก.บ.ศ./ก.ศ. ม.24-27 พร้อมช่วงถาม-ตอบ Active Recall เว้นจังหวะคิดครบทุกประเด็นหมวดที่ 1',
        'segments': segs1,
        'chapters': chaps1
    })

    # ---- PART 2: หัวใจงานเจ้าพนักงานคดี (ผู้บริโภค + สินค้าไม่ปลอดภัย + สัญญาไม่เป็นธรรม) ----
    segs2, chaps2 = [], []
    segs2.append(('F', "ยินดีต้อนรับสู่พอดแคสต์ สอบติดเจ้าพนักงานคดี ศาลยุติธรรม พาร์ทที่ 2 เจาะลึกหัวใจสำคัญที่สุดของตำแหน่งเจ้าพนักงานคดี นั่นคือ พระราชบัญญัติวิธีพิจารณาคดีผู้บริโภค พุทธศักราช 2551 แผนกคดีซื้อขายออนไลน์ คดีแบบกลุ่ม พระราชบัญญัติสินค้าไม่ปลอดภัย และพระราชบัญญัติว่าด้วยข้อสัญญาที่ไม่เป็นธรรมค่ะ"))
    segs2.append(('M', "พาร์ทนี้คือแหล่งเก็บคะแนนก้อนใหญ่ที่สุดของหมวดที่ 2 เลยครับ ตั้งใจฟังช่วงถามตอบและสังเกตจุดหลอกระหว่างผู้บริโภคกับผู้ประกอบธุรกิจให้ดี เริ่มกันเลยครับ"))
    segs2.append(('PAUSE', 1.0))

    for sid in ['consumer-proc', 'consumer-substantive']:
        add_subject_deep_dive(segs2, chaps2, sum_by_id[sid], data['flashcards'], data['questions'], max_questions=15)

    chaps2.append((len(segs2), "ตารางเปรียบเทียบค่าเสียหายเชิงลงโทษ ม.42 vs ม.11"))
    segs2.append(('F', "ก่อนจบพาร์ทที่ 2 มาเน้นตารางเปรียบเทียบค่าเสียหายเชิงลงโทษที่คนสอบมักจำสลับกันนะคะ"))
    tbl4 = data['tables'][3]
    rows_txt = ' '.join(' , '.join(f"{h} คือ {c}" for h, c in zip(tbl4['headers'], row)) for row in tbl4['rows'])
    segs2.append(('M', f"{tbl4['title']} , {rows_txt}"))
    segs2.append(('M', "จบพาร์ทที่ 2 หัวใจงานเจ้าพนักงานคดีและกฎหมายคุ้มครองผู้บริโภคครบถ้วนแล้วครับ ฟังต่อในพาร์ทที่ 3 เรื่องวิธีพิจารณาความแพ่ง อาญา คดีทุจริต และอัปเดตนโยบายประธานศาลฎีกาคนที่ 52 กันเลยครับ"))

    parts.append({
        'id': 'part2',
        'filename': 'part2-consumer-case-officer.mp3',
        'badge': 'PART 2 • หัวใจงานเจ้าพนักงานคดี',
        'title': 'เจาะลึก พ.ร.บ.วิธีพิจารณาคดีผู้บริโภค + สินค้าไม่ปลอดภัย + ข้อสัญญาไม่เป็นธรรม',
        'description': 'เจาะทุกมาตราทอง ม.3, 4, 8, 11, 17, 18, 20, 25, 29, 39-44 แผนกซื้อขายออนไลน์ Class Action Strict Liability อายุความ 3/10 ปี พร้อมถาม-ตอบ Active Recall จัดเต็ม',
        'segments': segs2,
        'chapters': chaps2
    })

    # ---- PART 3: ป.วิ.แพ่ง / ป.วิ.อาญา / ป.อ. + คดีทุจริตฯ 2559 + อัปเดต 2569-2570 ----
    segs3, chaps3 = [], []
    segs3.append(('F', "ยินดีต้อนรับสู่พอดแคสต์ สอบติดเจ้าพนักงานคดี ศาลยุติธรรม พาร์ทที่ 3 เจาะลึกประมวลกฎหมายวิธีพิจารณาความแพ่ง วิธีพิจารณาความอาญา ประมวลกฎหมายอาญา พระราชบัญญัติวิธีพิจารณาคดีทุจริตและประพฤติมิชอบ พุทธศักราช 2559 และอัปเดตล่าสุด นโยบายประธานศาลฎีกาคนที่ 52 นายวีระพงศ์ สุดาวงศ์ และคำแนะนำคดีทุจริต 15 ข้อ ลงนาม 10 ธันวาคม 2569 ค่ะ"))
    segs3.append(('M', "พาร์ทนี้ครบทั้งประมวลกฎหมายหลักที่ใช้ทำงานจริงหน้าบัลลังก์ และอัปเดตสดใหม่ที่มีโอกาสออกสอบสูงมากในรอบมกราคม 2570 เริ่มฟังกันเลยครับ"))
    segs3.append(('PAUSE', 1.0))

    for sid in ['civil-crim-proc', 'corruption-rules']:
        add_subject_deep_dive(segs3, chaps3, sum_by_id[sid], data['flashcards'], data['questions'], max_questions=15)

    chaps3.append((len(segs3), "ตารางเทียบคดีแพ่ง-ผู้บริโภค-ทุจริต & ปธ.ศาลฎีกา 50-52"))
    for tbl in [data['tables'][2], data['tables'][4]]:
        rows_txt = ' '.join(' , '.join(f"{h} คือ {c}" for h, c in zip(tbl['headers'], row)) for row in tbl['rows'])
        segs3.append(('M', f"{tbl['title']} , {rows_txt}"))
    segs3.append(('M', "จบพาร์ทที่ 3 เรียบร้อยครับ ตอนนี้คุณเก็บเนื้อหาภาค ข. ครบทั้ง 7 วิชาแล้ว ต่อด้วยพาร์ทที่ 4 มาราธอนติวเข้มโค้งสุดท้าย 80 เปอร์เซ็นต์ได้เลยครับ"))

    parts.append({
        'id': 'part3',
        'filename': 'part3-procedure-corruption-2569.mp3',
        'badge': 'PART 3 • วิ.แพ่ง/อาญา + อัปเดต 2569–2570',
        'title': 'เจาะลึก ป.วิ.แพ่ง/อาญา/ป.อ. + คดีทุจริตฯ 2559 + นโยบาย ปธ.ศาลฎีกาคนที่ 52 & คำแนะนำ 10 ธ.ค. 69',
        'description': 'ครบทุกจุดออกสอบ ปิดหมาย 15+15 ฝากขัง 48/84 วัน ประกันตัว ม.108/1 พยาน ม.226-227/1 ระบบไต่สวน ลับหลัง ม.28 แสดงตน ม.42 และอัปเดตสดใหม่ 2569-2570',
        'segments': segs3,
        'chapters': chaps3
    })

    # ---- PART 4: มาราธอนติวเข้มโค้งสุดท้าย 80%+ (สูตรจำ + ตัวเลข + 32 มาตรา + ข้อยากคัดเน้น 35 ข้อ!) ----
    segs4, chaps4 = [], []
    segs4.append(('F', "ยินดีต้อนรับสู่พาร์ทที่ 4 มาราธอนติวเข้มโค้งสุดท้าย พิชิตคะแนนภาค ข. เกิน 80 เปอร์เซ็นต์ เหมาะสำหรับเปิดฟังวนตอนวิ่ง ออกกำลังกาย หรือช่วง 7 วันสุดท้ายก่อนเข้าห้องสอบจริงค่ะ"))
    segs4.append(('M', "พาร์ทนี้รวมทุกอย่างที่แยกคนได้ 65 เปอร์เซ็นต์ออกจากกลุ่มติดบัญชีต้นๆ 85 เปอร์เซ็นต์ ตั้งแต่กลยุทธ์ตัดช้อยส์ คัมภีร์สูตรจำ 8 สูตร ตัวเลขสำคัญ 14 จุด คลังมาตราหลัก 32 มาตรา ไปจนถึงตะลุยถามตอบข้อสอบระดับยากคัดเน้นครับ"))
    segs4.append(('PAUSE', 1.0))

    chaps4.append((len(segs4), "กลยุทธ์วางงบคะแนน 160+/200 & 4 เทคนิคตัดช้อยส์"))
    budget_txt = ' '.join(f"{b['part']} ตั้งเป้าที่ {b['goal']} เหตุผลคือ {b['reason']}" for b in data['strategy']['budget'])
    tactics_txt = ' '.join(data['strategy']['tactics'])
    segs4.append(('F', f"เริ่มด้วยแผนวางงบคะแนนภาค ข. เป้าหมาย 160 คะแนนขึ้นไปจากเต็ม 200 คะแนนค่ะ {budget_txt}"))
    segs4.append(('M', f"และนี่คือ 4 เทคนิคตัดช้อยส์ในห้องสอบจริงครับ {tactics_txt}"))
    segs4.append(('PAUSE', 1.0))

    chaps4.append((len(segs4), "คัมภีร์สูตรจำรวบรัด 8 สูตร ครบทั้ง 7 วิชา"))
    segs4.append(('F', "ต่อไปมาท่องคัมภีร์สูตรจำรวบรัดทั้ง 8 สูตรให้ขึ้นใจกันค่ะ"))
    for idx, mn in enumerate(data['mnemonics'], 1):
        segs4.append(('F', f"สูตรที่ {idx} หมวด {mn['category']} , {mn['title']}"))
        segs4.append(('M', f"สูตรจำคือ {mn['formula']} , วิธีใช้ในห้องสอบ {mn['explain']}"))
        segs4.append(('PAUSE', 0.7))

    chaps4.append((len(segs4), "รวม 14 ตัวเลข ระยะเวลา และอายุความห้ามพลาด"))
    segs4.append(('F', "ช่วงทบทวนความเร็วสูง 14 ตัวเลข ระยะเวลา อายุความ และองค์คณะที่ออกสอบบ่อยที่สุดค่ะ"))
    for idx, num in enumerate(data['numbers'], 1):
        segs4.append(('F', f"ตัวเลขที่ {idx} , {num['label']} , ตัวเลขที่ต้องจำคือเท่าไรคะ?"))
        segs4.append(('PAUSE', 1.8))
        segs4.append(('M', f"คำตอบคือ {num['number']} , อ้างอิง {num['ref']}"))
        segs4.append(('PAUSE', 0.5))

    chaps4.append((len(segs4), "สแกนคลัง 32 มาตราหลัก + จุดหลอก"))
    segs4.append(('F', "ต่อด้วยการสแกนคลัง 32 มาตราหลักพร้อมจุดหลอกที่ออกสอบบ่อยค่ะ"))
    for idx, law in enumerate(data['law_lookup'], 1):
        segs4.append(('M', f"มาตราชุดที่ {idx} , {law['code']} เรื่อง {law['title']} , หลักสำคัญคือ {law['summary']}"))
        segs4.append(('F', f"ระวังจุดหลอกคือ {law['trap']}"))
        segs4.append(('PAUSE', 0.5))

    hard_qs = [q for q in data['questions'] if q.get('difficulty') == 'hard'][:35]
    chaps4.append((len(segs4), f"มาราธอนถาม-ตอบข้อสอบระดับยาก 80%+ ({len(hard_qs)} ข้อ)"))
    segs4.append(('F', f"และช่วงไฮไลต์สุดท้าย ตะลุยถามตอบข้อสอบระดับยากและข้อยกเว้นมาตราทั้ง {len(hard_qs)} ข้อ ลองคิดคำตอบในช่วงเว้นจังหวะทุกข้อนะคะ"))
    for idx, q in enumerate(hard_qs, 1):
        ans = q['options'][q['answerIndex']]
        tip_part = f" จำจุดหลอกไว้ว่า {q['tip']}" if q.get('tip') else ""
        segs4.append(('F', f"ข้อยากที่ {idx} , {q['question']}"))
        segs4.append(('PAUSE', 2.2))
        segs4.append(('M', f"เฉลยคือ {ans} , อ้างอิง {q['citation']} , {q['explanation']}{tip_part}"))
        segs4.append(('PAUSE', 0.6))

    segs4.append(('M', "สุดยอดมากครับ คุณฟังติวเข้มโค้งสุดท้ายจบครบทั้งพาร์ทแล้ว ขอให้สอบผ่านภาค ข. เกิน 80 เปอร์เซ็นต์ ขึ้นบัญชีอันดับต้นๆ และได้บรรจุเป็นเจ้าพนักงานคดีปฏิบัติการ สำนักงานศาลยุติธรรมสมความตั้งใจนะครับ"))

    parts.append({
        'id': 'part4',
        'filename': 'part4-marathon-80plus-drill.mp3',
        'badge': 'PART 4 • มาราธอนโค้งสุดท้าย 80%+',
        'title': 'มาราธอนติวเข้ม 80%+: สูตรจำ 8 สูตร + 14 ตัวเลข + 32 มาตราหลัก + ตะลุยข้อยาก 35 ข้อ',
        'description': 'เปิดฟังวนก่อนสอบ! รวมกลยุทธ์ 160+/200 สูตรจำทั้งหมด สแกน 32 มาตราหลัก และยิงคำถามระดับยาก (Hard) พร้อมเว้นจังหวะคิดและเฉลยละเอียดทุกข้อ',
        'segments': segs4,
        'chapters': chaps4
    })

    return parts


import hashlib
from gtts import gTTS

CACHE_DIR = Path(tempfile.gettempdir()) / 'coj_podcast_tts_cache_v2'


def merge_consecutive_segments(segments, chapter_markers):
    """Merge adjacent segments from the same speaker to minimize TTS connections while preserving chapters."""
    chap_by_idx = {}
    for idx, title in chapter_markers:
        chap_by_idx[idx] = title

    merged = []
    new_chapters = []
    for idx, (kind, val) in enumerate(segments):
        is_chap_start = idx in chap_by_idx
        if is_chap_start:
            new_chapters.append((len(merged), chap_by_idx[idx]))
        if (
            not is_chap_start
            and kind in ('F', 'M')
            and merged
            and merged[-1][0] == kind
            and len(merged[-1][1]) + len(val) < 2200
        ):
            merged[-1] = (kind, merged[-1][1] + ' , ' + val)
        else:
            merged.append((kind, val))
    return merged, new_chapters


def split_safe_chunks(text: str, max_len: int = 2200):
    cleaned = clean_speech(text)
    if not cleaned:
        return []
    if len(cleaned) <= max_len:
        return [cleaned]
    chunks = []
    cur = ''
    for piece in re.split(r'(?<=[ ,\.?])', cleaned):
        if not piece:
            continue
        if len(cur) + len(piece) > max_len and cur:
            chunks.append(cur.strip())
            cur = piece
        else:
            cur += piece
    if cur.strip():
        chunks.append(cur.strip())
    return chunks


# ==================== SYNTHESIS & FFMPEG STITCHING ====================
def save_gtts_sync(text: str, out_path: Path):
    tts = gTTS(text=text, lang='th', slow=False)
    tts.save(str(out_path))


async def synthesize_segment(sem: asyncio.Semaphore, text: str, kind: str, out_path: Path):
    if out_path.exists() and out_path.stat().st_size > 200:
        return
    cleaned = clean_speech(text)
    if not cleaned:
        make_silence_mp3(0.3, out_path)
        return

    async with sem:
        if kind == 'F':
            # Host A (คุณแพร - Google Thai Female: crystal clear, zero WebSocket drops)
            for attempt in range(4):
                try:
                    await asyncio.to_thread(save_gtts_sync, cleaned, out_path)
                    if out_path.exists() and out_path.stat().st_size > 200:
                        await asyncio.sleep(0.1)
                        return
                except Exception as e:
                    if attempt == 3:
                        raise RuntimeError(f'gTTS failed for "{cleaned[:40]}": {e}') from e
                    await asyncio.sleep(2.0 * (attempt + 1))
        else:
            # Host B (คุณนิวัฒน์ - Microsoft Neural Male, with gTTS safety fallback)
            for attempt in range(3):
                try:
                    comm = edge_tts.Communicate(cleaned, voice=VOICE_MALE)
                    await comm.save(str(out_path))
                    if out_path.exists() and out_path.stat().st_size > 200:
                        await asyncio.sleep(0.15)
                        return
                except Exception as e:
                    if attempt == 2:
                        print(f'  [fallback gTTS] Niwat hiccup ({type(e).__name__}), using gTTS', flush=True)
                        await asyncio.to_thread(save_gtts_sync, cleaned, out_path)
                        return
                    await asyncio.sleep(2.5 * (attempt + 1))


def get_mp3_duration_sec(path: Path) -> float:
    cmd = [
        'ffprobe', '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        str(path)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return float(res.stdout.strip())


def make_silence_mp3(duration_sec: float, out_path: Path):
    if out_path.exists() and out_path.stat().st_size > 100:
        return
    cmd = [
        'ffmpeg', '-y', '-f', 'lavfi',
        '-i', 'anullsrc=r=24000:cl=mono',
        '-t', f'{duration_sec:.2f}',
        '-c:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1',
        str(out_path)
    ]
    subprocess.run(cmd, capture_output=True, check=True)


async def generate_part(part, work_root: Path):
    part_dir = work_root / part['id']
    part_dir.mkdir(parents=True, exist_ok=True)
    clips_dir = work_root / 'clips'
    clips_dir.mkdir(parents=True, exist_ok=True)

    segments, merged_chapters = merge_consecutive_segments(part['segments'], part['chapters'])
    chapter_map = {idx: title for idx, title in merged_chapters}

    # Pre-generate reusable silence files
    silence_cache = {}
    for kind, val in segments:
        if kind == 'PAUSE':
            key = f'{val:.2f}'
            if key not in silence_cache:
                sil_path = clips_dir / f'sil_{key}.mp3'
                make_silence_mp3(val, sil_path)
                silence_cache[key] = sil_path

    # Stream full blocks (<= 2200 chars) per connection
    sem = asyncio.Semaphore(4)
    tasks = []
    seg_files = []  # (orig_idx_or_None, fpath, known_dur)
    speech_count = 0

    for idx, (kind, val) in enumerate(segments):
        if kind == 'PAUSE':
            seg_files.append((idx, silence_cache[f'{val:.2f}'], float(val)))
        else:
            sub_chunks = split_safe_chunks(val, 2200)
            for c_i, chunk_txt in enumerate(sub_chunks):
                h = hashlib.sha1(f'{kind}|{chunk_txt}'.encode('utf-8')).hexdigest()[:16]
                out_file = clips_dir / f'{kind}_{h}.mp3'
                tasks.append(synthesize_segment(sem, chunk_txt, kind, out_file))
                seg_files.append((idx if c_i == 0 else None, out_file, None))
                speech_count += 1

    print(f"[{part['id']}] Synthesizing {speech_count} clips (Female gTTS + Male NiwatNeural)...", flush=True)
    done = 0
    batch_size = 16
    for i in range(0, len(tasks), batch_size):
        await asyncio.gather(*tasks[i:i + batch_size])
        done += len(tasks[i:i + batch_size])
        if done % 32 == 0 or done == speech_count:
            print(f"[{part['id']}] Progress: {done}/{speech_count} clips", flush=True)

    # Normalize every clip to uniform 24kHz mono MP3 so concat is 100% seamless
    norm_dir = part_dir / 'norm'
    norm_dir.mkdir(parents=True, exist_ok=True)
    concat_file = part_dir / 'concat.txt'
    chapters_out = []
    current_sec = 0.0
    lines = []

    for seq_i, (orig_idx, fpath, known_dur) in enumerate(seg_files):
        if orig_idx is not None and orig_idx in chapter_map:
            chapters_out.append({
                'title': chapter_map[orig_idx],
                'startSec': int(round(current_sec))
            })
        dur = known_dur if known_dur is not None else get_mp3_duration_sec(fpath)
        current_sec += dur
        escaped_path = str(fpath.resolve()).replace('\\', '/').replace("'", "'\\''")
        lines.append(f"file '{escaped_path}'")

    concat_file.write_text('\n'.join(lines), encoding='utf-8')

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    final_mp3 = AUDIO_DIR / part['filename']
    print(f"[{part['id']}] Stitching & leveling {len(lines)} clips -> {final_mp3.name}...", flush=True)

    cmd = [
        'ffmpeg', '-y', '-f', 'concat', '-safe', '0',
        '-i', str(concat_file),
        '-af', 'dynaudnorm=f=150:g=15',
        '-c:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1',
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
        '// Auto-generated by scripts/generate_podcasts.py\n'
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
        chars = sum(len(clean_speech(s[1])) for s in speech_segs)
        pauses = sum(s[1] for s in p['segments'] if s[0] == 'PAUSE')
        est_min = (chars / 1000.0) + (pauses / 60.0)
        print(f"  • {p['id']}: {len(speech_segs)} speech segments, {chars:,} Thai chars, ~{est_min:.1f} mins ({len(p['chapters'])} chapters)", flush=True)

    if dry_run:
        return

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    results = []
    for p in parts:
        meta = await generate_part(p, CACHE_DIR)
        results.append(meta)
        # Write progressive metadata after each part completes
        write_podcasts_js(results)


if __name__ == '__main__':
    asyncio.run(main())
