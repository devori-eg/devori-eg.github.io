#!/usr/bin/env python3
"""Publish panel price changes into the catalogue.

assets/products.json is the only place a price is read from: the product page,
the grid cards and the buy bar all take the number from there. The admin panel
writes a price to the products table, and this script copies that number into
the catalogue, so one save in the panel ends up as one published price.

A catalogue row with no admin row keeps its published price. An admin row that
is not in the catalogue is left alone: those rows are not pages, and their
price comes from the panel directly.
"""
import io
import json
import sys
import urllib.request

API = 'https://fhxkxqmuhucsmydbicsn.supabase.co'
KEY = 'sb_publishable_U168ErbWs0fp0SvNoAPR3A_6TCQqtOL'
CAT = 'assets/products.json'
PAGE = 1000


def fetch_rows():
    out = []
    start = 0
    while True:
        req = urllib.request.Request(
            API + '/rest/v1/products?select=id,price&order=id',
            headers={
                'apikey': KEY,
                'Accept': 'application/json',
                'Range': '%d-%d' % (start, start + PAGE - 1),
                'Range-Unit': 'items',
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.load(resp)
        out.extend(batch)
        if len(batch) < PAGE:
            break
        start += PAGE
        if start > 40000:
            break
    return out


def main():
    rows = fetch_rows()
    if not rows:
        print('no rows came back from the panel; nothing to do')
        return 0
    want = {}
    for r in rows:
        price = r.get('price')
        if isinstance(price, int) and price > 0:
            want[r['id']] = price

    cat = json.load(io.open(CAT, encoding='utf-8'))
    changed = []
    for p in cat['products']:
        new = want.get(p['id'])
        if new is None or new == p.get('price'):
            continue
        changed.append((p['id'], p.get('price'), new))
        p['price'] = new
        p['priceText'] = '%d جنيه' % new

    if not changed:
        print('prices already in step (%d catalogue rows)' % len(cat['products']))
        return 0

    json.dump(cat, io.open(CAT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for pid, old, new in changed:
        print('%s: %s -> %s' % (pid, old, new))
    print('%d price(s) published' % len(changed))
    return 0


if __name__ == '__main__':
    sys.exit(main())
