#!/usr/bin/env python3
"""Build the photo-search index from the live catalogue.

    python3 tools/imgindex.py --live

Reads assets/products.json (the same catalogue the shop renders), keeps only
products the shop is showing, and writes:

    assets/imgindex.json   one row per photo: file, product id, int8 scale
    assets/imgvecs.bin     512 int8 unit-vector components per photo, same order

Photos already in the index are kept as they are; only new ones are embedded.
A photo stored as a full https URL is downloaded for embedding only.
"""
import argparse
import io
import json
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL = os.path.join(ROOT, 'assets/models/mobileclip-s0/vision_model.onnx')
IDX = os.path.join(ROOT, 'assets/imgindex.json')
VEC = os.path.join(ROOT, 'assets/imgvecs.bin')
PRODUCTS = os.path.join(ROOT, 'assets/products.json')
DIM = 512


def load_session():
    import onnxruntime as ort
    so = ort.SessionOptions()
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    so.intra_op_num_threads = 1
    return ort.InferenceSession(MODEL, sess_options=so, providers=['CPUExecutionProvider'])


def preprocess(raw):
    import numpy as np
    from PIL import Image
    im = Image.open(io.BytesIO(raw)).convert('RGB')
    w, h = im.size
    s = 256.0 / min(w, h)
    nw, nh = max(256, int(round(w * s))), max(256, int(round(h * s)))
    im = im.resize((nw, nh), Image.BICUBIC)
    left, top = (nw - 256) // 2, (nh - 256) // 2
    im = im.crop((left, top, left + 256, top + 256))
    a = np.asarray(im, dtype='float32') / 255.0
    a = a.transpose(2, 0, 1)[None, ...]
    return a


def embed(sess, raw):
    import numpy as np
    out = sess.run(None, {'pixel_values': preprocess(raw)})[0].reshape(-1)
    n = float(np.linalg.norm(out)) or 1.0
    return out / n


def quantise(v):
    import numpy as np
    m = float(np.max(np.abs(v))) or 1.0
    s = m / 127.0
    q = np.clip(np.round(v / s), -127, 127).astype('int8')
    return q, round(s, 6)


def photo_bytes(photo):
    if photo.startswith('http://') or photo.startswith('https://'):
        with urllib.request.urlopen(photo, timeout=30) as r:
            return r.read()
    with open(os.path.join(ROOT, 'assets/photos', photo), 'rb') as f:
        return f.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--live', action='store_true', help='build from the live catalogue only')
    ap.add_argument('--limit', type=int, default=0)
    args = ap.parse_args()

    cat = json.load(open(PRODUCTS, encoding='utf-8'))
    rows = []
    seen = set()
    for p in cat['products']:
        if args.live and p.get('live') is False:
            continue
        photos = p.get('photos') or ([p['photo']] if p.get('photo') else [])
        for ph in photos:
            if not ph or ph in seen:
                continue
            seen.add(ph)
            rows.append({'f': ph, 'p': p['id']})
    if args.limit:
        rows = rows[:args.limit]
    print('catalogue photos: %d for %d products' % (len(rows), len({r['p'] for r in rows})))

    old = {}
    if os.path.exists(IDX) and os.path.exists(VEC):
        j = json.load(open(IDX, encoding='utf-8'))
        raw = open(VEC, 'rb').read()
        for i, r in enumerate(j['photos']):
            old[r['f']] = (raw[i * DIM:(i + 1) * DIM], r['s'])

    sess = None
    out_rows, out_vecs, made = [], [], 0
    for r in rows:
        f = r['f']
        if f in old:
            q, s = old[f]
        else:
            if sess is None:
                sess = load_session()
            try:
                v = embed(sess, photo_bytes(f))
            except Exception as e:
                print('skip %s (%s)' % (f, e))
                continue
            q, s = quantise(v)
            made += 1
            if made % 25 == 0:
                print('  embedded %d' % made)
        out_rows.append({'f': f, 'p': r['p'], 's': s})
        out_vecs.append(bytes(q))

    blob = b''.join(out_vecs)
    json.dump({'dim': DIM, 'photos': out_rows}, open(IDX, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    open(VEC, 'wb').write(blob)
    print('index: %d photos, %d products, %d newly embedded, %d bytes' % (
        len(out_rows), len({r['p'] for r in out_rows}), made, len(blob)))


if __name__ == '__main__':
    sys.exit(main())
