import json
rows=[]
for l in open('/downloads/repo/tools-i18n/ui.tsv',encoding='utf-8'):
    l=l.rstrip('\n')
    if not l.strip(): continue
    a,b=l.split('\t',1)
    rows.append((a,b))
out=['/* Devori UI strings: Arabic (site copy) to English. Generated from tools-i18n/ui.tsv */',
     'window.DVI18N_UI = {']
out.append(',\n'.join('%s: %s' % (json.dumps(a,ensure_ascii=False), json.dumps(b,ensure_ascii=False)) for a,b in rows))
out.append('};')
open('/downloads/repo/assets/i18n-ui.js','w',encoding='utf-8').write('\n'.join(out)+'\n')
print('entries',len(rows))
