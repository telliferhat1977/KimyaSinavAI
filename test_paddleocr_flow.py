import requests, json, os, fitz

print('=== STEP 1: Health Check ===')
r = requests.get('http://127.0.0.1:8765/health')
print(r.json())

print('\n=== STEP 2: Creating test PDF ===')
doc = fitz.open()
page = doc.new_page()
page.insert_text((72, 72), 'Merhaba Dunya')
page.insert_text((72, 144), 'Test metni')
doc.save('test.pdf')
doc.close()
print('test.pdf created')

print('\n=== STEP 3: OCR Processing ===')
payload = {
    'file_path': os.path.abspath('test.pdf'),
    'pages': [1]
}
r = requests.post('http://127.0.0.1:8765/ocr', json=payload)
result = r.json()
print(json.dumps(result, indent=2, ensure_ascii=False))

print('\n=== VERIFICATION ===')
pages = result.get('pages', [])
assert len(pages) == 1, f'Expected 1 page, got {len(pages)}'
p = pages[0]
assert p['text'], 'Text is empty'
assert p['confidence'] > 0, 'Confidence is 0'
assert len(p.get('blocks', [])) > 0, 'No blocks found'
assert all('bbox' in b and len(b['bbox']) == 4 for b in p['blocks']), 'Invalid bbox format'
print('All assertions passed!')
print(f'  - Text contains {len(p["text"])} characters')
print(f'  - Confidence: {p["confidence"]}')
print(f'  - Blocks: {len(p["blocks"])}')

# Cleanup
os.remove('test.pdf')