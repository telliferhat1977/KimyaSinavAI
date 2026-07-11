"""
OCR Block Classifier
Classifies OCR text blocks into categories: header, soru_govdesi, alt_soru, sik, footer, gorsel_etiket, belirsiz
"""

import re
from typing import Optional, Literal

BlockType = Literal['header', 'soru_govdesi', 'alt_soru', 'sik', 'footer', 'gorsel_etiket', 'belirsiz']

# Header patterns - case insensitive
HEADER_PATTERNS = [
    r'^(ad\s*soyad|isim|sınıf|snf|numara|no|tarih|dönem|yazılı|yayın)',
]

# Footer patterns - URL patterns and page bottom region
FOOTER_PATTERNS = [
    r'www\.',  # www. pattern
    r'\.com(?:\.tr)?',  # .com or .com.tr
    r'www\.h2oyayinlari\.com',  # Specific publisher footer
    r'yayınları',  # Publisher references
]

# Compile header regex
HEADER_REGEX = re.compile(
    '|'.join(HEADER_PATTERNS),
    re.IGNORECASE | re.MULTILINE
)

# Compile footer regex
FOOTER_REGEX = re.compile(
    '|'.join(FOOTER_PATTERNS),
    re.IGNORECASE
)

# Visual label patterns (diagram/table indicators like "1 yönünde", "2 yönünde")
VISUAL_LABEL_PATTERN = re.compile(
    r'^[1-9]\s*(yönünde|yonuende|tarıdığında|doğrultusunda|yönlendirme)',
    re.IGNORECASE
)

# Image/diagram reference patterns (common OCR errors)
IMAGE_REF_PATTERNS = [
    r'diyagram',
    r'tablo',
    r'şekil',
    r'sekil',
    r'göresel',
    r'görsel',
]
IMAGE_REF_REGEX = re.compile(
    '|'.join(IMAGE_REF_PATTERNS),
    re.IGNORECASE
)

# Main question number pattern: "1." or "1)" at start
MAIN_QUESTION_PATTERN = re.compile(r'^\d+[\.\)]\s+')

# Sub-question pattern (LOWERCASE letters only): "a)", "b)", "c)", "a.", "b.", "c."
SUB_QUESTION_PATTERN = re.compile(r'^[a-z][\.\)]\s+')

# Choice pattern (UPPERCASE letters A-E): "A)", "B)", "C)", etc.
CHOICE_PATTERN = re.compile(r'^[A-E][\.\)]\s+', re.IGNORECASE)

# Open-ended answer line pattern: dotted/dashed lines (anywhere in line)
# More flexible - looks for 5+ dots/dashes/spaces anywhere in the line
OPEN_ENDED_PATTERN = re.compile(r'[.\- ]{5,}')


def classify_block(
    text: str,
    bbox: list,
    image_height: int,
) -> BlockType:
    """
    Classify an OCR block into a type.
    
    Rules:
    - If text matches header regex OR is in top 10% of page AND doesn't contain question number -> "header"
    - If text matches visual label patterns -> "gorsel_etiket"
    - If text matches footer patterns OR is in bottom 5% of page -> "footer"
    - Otherwise -> "belirsiz" (will be processed later)
    """
    text = text.strip()
    
    # Check for header patterns
    if HEADER_REGEX.match(text):
        return 'header'
    
    # Check if in top 10% of page and no question number
    y1 = bbox[1] if len(bbox) >= 2 else 0
    is_top_region = image_height > 0 and y1 < image_height * 0.10
    
    if is_top_region and not MAIN_QUESTION_PATTERN.match(text):
        return 'header'
    
    # Check for visual label patterns (diagram/table indicators) - BEFORE footer check
    # These patterns can appear anywhere on page, including bottom region
    if VISUAL_LABEL_PATTERN.match(text) or IMAGE_REF_REGEX.search(text):
        return 'gorsel_etiket'
    
    # Check for footer patterns (URL, website, publisher info)
    if FOOTER_REGEX.search(text):
        return 'footer'
    
    # Check if in bottom 5% of page (footer region)
    y2 = bbox[3] if len(bbox) >= 4 else image_height
    is_bottom_region = image_height > 0 and y2 > image_height * 0.95
    
    if is_bottom_region:
        return 'footer'
    
    return 'belirsiz'


def extract_question_number(text: str) -> Optional[int]:
    """Extract main question number from text like '1)', '2.', etc."""
    match = MAIN_QUESTION_PATTERN.match(text.strip())
    if match:
        # Extract the number
        num_str = re.match(r'^(\d+)', text.strip())
        if num_str:
            return int(num_str.group(1))
    return None


def extract_sub_question_letter(text: str) -> Optional[str]:
    """Extract sub-question letter (a, b, c) from text like 'a)', 'b.', etc."""
    match = SUB_QUESTION_PATTERN.match(text.strip())
    if match:
        letter = re.match(r'^([a-z])', text.strip(), re.IGNORECASE)
        if letter:
            return letter.group(1).lower()
    return None


def is_choice_pattern(text: str) -> bool:
    """Check if text starts with uppercase choice letter A-E."""
    return bool(CHOICE_PATTERN.match(text.strip()))


def has_open_ended_lines(text: str) -> bool:
    """Check if text contains open-ended answer lines (..............)."""
    lines = text.split('\n')
    for line in lines:
        # Use search instead of match - lines may have text before dots/dashes
        if OPEN_ENDED_PATTERN.search(line.strip()):
            return True
    return False


def detect_question_type(text: str) -> str:
    """
    Detect if a question block is 'acik_uclu' or 'coktan_secmeli'.
    
    Priority:
    1. Open-ended lines (..............) -> 'acik_uclu'
    2. Uppercase choices A-E -> 'coktan_secmeli'
    3. Otherwise -> 'belirsiz'
    """
    if has_open_ended_lines(text):
        return 'acik_uclu'
    
    # Check for at least 3 different uppercase choices (A, B, C, D, E pattern)
    choice_letters = set()
    lines = text.split('\n')
    prev_line_letter = None
    
    for line in lines:
        if CHOICE_PATTERN.match(line.strip()):
            letter_match = re.match(r'^([A-E])', line.strip(), re.IGNORECASE)
            if letter_match:
                letter = letter_match.group(1).upper()
                choice_letters.add(letter)
                if prev_line_letter and letter == chr(ord(prev_line_letter) + 1):
                    pass
                prev_line_letter = letter
    
    # If we have A, B, C (at least 3 sequential choices) -> coktan_secmeli
    if len(choice_letters) >= 3 and all(
        chr(ord('A') + i) in choice_letters for i in range(min(3, len(choice_letters)))
    ):
        return 'coktan_secmeli'
    
    return 'belirsiz'