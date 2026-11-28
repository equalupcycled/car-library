#!/usr/bin/env python3
"""Export /workspace/car-library/car_library.sqlite into compact JSON shards.

  public/data/index.json         makes + a compact model/year index (search, filters)
  public/data/makes/<slug>.json  full detail for one make (lazy-loaded by the app)
  public/data/sources.json       source registry
"""
import json, re, sqlite3, sys, os, shutil, unicodedata
DB = sys.argv[1] if len(sys.argv) > 1 else '/workspace/car-library/car_library.sqlite'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'data')
os.makedirs(os.path.join(OUT, 'makes'), exist_ok=True)
for f in os.listdir(os.path.join(OUT, 'makes')): os.remove(os.path.join(OUT, 'makes', f))

db = sqlite3.connect(DB); db.row_factory = sqlite3.Row
def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-') or 'x'
def nz(v):
    return None if v is None or v == '' else v
def split(v):
    return [x for x in (v or '').split(',') if x]

CONF = ['high', 'medium', 'low']
CLASSES = ['car', 'wagon', 'SUV', 'pickup', 'van', 'minivan']
src = {r['source_id']: dict(r) for r in db.execute('select * from sources')}
src_code = {k: v['code'] for k, v in src.items()}

makes = list(db.execute('select * from makes order by name'))
used_slugs = {}
make_info, midx = [], {}
for i, mk in enumerate(makes):
    s = slug(mk['name']); n = used_slugs.get(s, 0); used_slugs[s] = n + 1
    if n: s += f'-{n+1}'
    midx[mk['make_id']] = i
    make_info.append(dict(id=mk['make_id'], slug=s, name=mk['name'], parent=nz(mk['parent_company']), country=nz(mk['country_of_origin'])))

# trims / specs / refs per model_year
trims = {}
for t in db.execute('select * from trims order by trim_id'):
    trims.setdefault(t['model_year_id'], []).append(t)
specs = {}
for r in db.execute('select * from model_year_specs'):
    specs.setdefault(r['model_year_id'], []).append(r)
refs = {}
for r in db.execute('select * from model_year_sources order by rowid'):
    refs.setdefault(r['model_year_id'], []).append(r)

by_make = {}
index_models = []
years_by_model = {}
rows = db.execute('''select my.*, m.make_id from model_years my join models m using(model_id) order by m.make_id, m.name, my.year''')
for my in rows:
    years_by_model.setdefault(my['model_id'], []).append(my)

stats_total = dict(models=0, years=0, trims=0)
for m in db.execute('select * from models order by make_id, name'):
    ys = years_by_model.get(m['model_id'], [])
    if not ys: continue
    yl = []
    flat = []
    for my in ys:
        mid = my['model_year_id']
        # sources: EPA ids grouped, others kept with detail
        epa_ids, other = [], []
        for r in refs.get(mid, []):
            code = src_code[r['source_id']]
            if code == 'EPA':
                mm = re.search(r'(\d+)', r['detail'] or '')
                if mm: epa_ids.append(int(mm.group(1)))
            elif code == 'VPIC':
                mm = re.search(r'Model_ID (\d+) \(([^)]*)\)', r['detail'] or '')
                other.append(['VPIC', f'Model_ID {mm.group(1)} ({mm.group(2)})' if mm else (r['detail'] or '')])
            else:
                d = r['detail'] or ''
                if code == 'CCDB':
                    a, _, u = d.rpartition(' | ')
                    other.append(['CCDB', a, u] if u.startswith('http') else ['CCDB', d])
                else:
                    other.append([code, d])
        tl = []
        for t in trims.get(mid, []):
            tl.append([nz(t['variant']), nz(t['series']), nz(t['body_style']), nz(t['engine']), nz(t['horsepower']), nz(t['wheelbase']),
                       nz(t['drive']), nz(t['transmission']), nz(t['fuel']), nz(t['epa_class']), t['epa_id'], nz(t['source_url']), nz(t['alt_fuel_type'])])
        sp = {}; spd = []
        for r in specs.get(mid, []):
            sp.setdefault(r['kind'], [])
            if r['value'] not in sp[r['kind']]: sp[r['kind']].append(r['value'])
            if r['detail'] and r['detail'] not in spd: spd.append(r['detail'])
        y = dict(y=my['year'], c=nz(my['vehicle_class']), z=nz(my['size_class']), b=nz(my['body_styles']), cf=my['confidence'],
                 s=split(my['sources']), n=nz(my['notes']), us=nz(my['us_market_note']), w=nz(my['wikipedia_articles']),
                 ew=nz(my['engines_wiki']), vt=nz(my['vehicle_types']),
                 sp=sp or None, spd=spd or None, ep=sorted(set(epa_ids)) or None, rf=other or None, t=tl or None)
        yl.append({k: v for k, v in y.items() if v is not None})
        flat += [my['year'], CLASSES.index(my['vehicle_class']) if my['vehicle_class'] in CLASSES else -1, CONF.index(my['confidence']) if my['confidence'] in CONF else -1]
        stats_total['years'] += 1; stats_total['trims'] += len(tl)
    md = dict(id=m['model_id'], n=m['name'], ln=nz(m['model_line']), f=m['first_year'], l=m['last_year'], w=nz(m['wikipedia_article']),
              b=nz(m['body_styles']), e=nz(m['engines']), ly=nz(m['layout']), sz=nz(m['size_class']), a=nz(m['assembly']), ys=yl)
    by_make.setdefault(m['make_id'], []).append({k: v for k, v in md.items() if v is not None})
    ys_years = [my['year'] for my in ys]
    index_models.append([midx[m['make_id']], m['model_id'], m['name'], nz(m['model_line']) or m['name'], min(ys_years), max(ys_years), flat])
    stats_total['models'] += 1

# per-make shards
for mk in makes:
    i = midx[mk['make_id']]
    mods = by_make.get(mk['make_id'], [])
    info = make_info[i]
    info['nm'] = len(mods); info['ny'] = sum(len(x['ys']) for x in mods)
    info['f'] = min((x['ys'][0]['y'] for x in mods), default=None); info['l'] = max((x['ys'][-1]['y'] for x in mods), default=None)
    shard = dict(make=info['name'], parent=info['parent'], country=info['country'], models=mods)
    with open(os.path.join(OUT, 'makes', info['slug'] + '.json'), 'w') as f:
        json.dump(shard, f, separators=(',', ':'), ensure_ascii=False)
make_info = [m for m in make_info if m['nm']]
# re-index models after dropping empty makes
remap = {}
for new, m in enumerate(make_info): remap[m['id']] = new
old2id = {i: mk['make_id'] for i, mk in enumerate(makes)}
for row in index_models: row[0] = remap[old2id[row[0]]]
index = dict(
    makes=[[m['slug'], m['name'], m['parent'], m['country'], m['nm'], m['ny'], m['f'], m['l']] for m in make_info],
    models=index_models, classes=CLASSES, conf=CONF,
    totals=dict(makes=len(make_info), **stats_total),
    built=__import__('datetime').date.today().isoformat())
with open(os.path.join(OUT, 'index.json'), 'w') as f:
    json.dump(index, f, separators=(',', ':'), ensure_ascii=False)
with open(os.path.join(OUT, 'sources.json'), 'w') as f:
    json.dump([dict(code=s['code'], name=s['name'], url=s['url'], notes=s['notes']) for s in src.values()], f, indent=1, ensure_ascii=False)
print(index['totals'])
