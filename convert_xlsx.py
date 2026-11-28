"""한국은행 2023 투입산출표(생산자가격) 엑셀 → 웹앱용 JSON 변환
사용: python tools/convert_xlsx.py <엑셀이 있는 폴더> <출력 폴더(기본 data)>
입력 파일(폴더 안): _표__2023연장_투입산출표_생산자가격_{기본부문,통합소분류,통합중분류,통합대분류}.xlsx, _표_상품분류.xlsx
"""
import openpyxl, json, re, os, sys
src = sys.argv[1] if len(sys.argv) > 1 else '.'
out = sys.argv[2] if len(sys.argv) > 2 else 'data'
LEVELS = {'b': '기본부문', 's': '통합소분류', 'm': '통합중분류', 'l': '통합대분류'}
clean = lambda s: re.sub(r'\s+', ' ', str(s).replace('\u3000', ' ')).strip() if s is not None else ''
def rnd(v):
    if isinstance(v, float):
        if v == 0: return 0
        return float('%.6g' % v) if abs(v) < 1000 else round(v)
    return v
meta = {}
for key, name in LEVELS.items():
    wb = openpyxl.load_workbook(os.path.join(src, f'_표__2023연장_투입산출표_생산자가격_{name}.xlsx'), read_only=True, data_only=True)
    os.makedirs(f'{out}/{key}', exist_ok=True)
    sheets = []
    for k, ws in enumerate(wb.worksheets):
        rows = list(ws.iter_rows(values_only=True))
        cc = [clean(x) for x in rows[4][2:]]; cn = [clean(x) for x in rows[5][2:]]
        while cc and cc[-1] == '' and cn[-1] == '': cc.pop(); cn.pop()   # 빈 열 제거
        body = [r for r in rows[6:] if r[0] is not None]
        d = {'colCodes': cc, 'colNames': cn, 'rowCodes': [clean(r[0]) for r in body], 'rowNames': [clean(r[1]) for r in body],
             'data': [[rnd(v) for v in r[2:2 + len(cc)]] for r in body]}
        json.dump(d, open(f'{out}/{key}/sheet{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        title = clean(rows[0][0]).replace('투입산출표_', '').replace('(2023년 가격)', '')
        sheets.append({'id': k, 'title': title, 'sheet': ws.title, 'rows': len(body), 'cols': len(cc)})
    # ---- 산업 프로파일 (총거래표 + 생산유발계수표에서 계산) ----
    T = json.load(open(f'{out}/{key}/sheet0.json', encoding='utf-8')); L = json.load(open(f'{out}/{key}/sheet6.json', encoding='utf-8'))
    col = {c: j for j, c in enumerate(T['colCodes'])}; row = {c: i for i, c in enumerate(T['rowCodes'])}
    inds = T['colCodes'][:col['9090']]
    lrow = {c: i for i, c in enumerate(L['rowCodes'])}; lcol = {c: j for j, c in enumerate(L['colCodes'])}
    prof = []
    for c in inds:
        i, j = row[c], col[c]; g = lambda r, cc: T['data'][row[r]][col[cc]] or 0
        out_ = T['data'][i][col['9310']] or 0; ex = T['data'][i][col['9140']] or 0; im = T['data'][i][col['9329']] or 0
        sup = T['data'][i][col['9390']] or 0; mid_d = T['data'][i][col['9090']] or 0
        tin = T['data'][row['9790']][j] or 0; mid = T['data'][row['9590']][j] or 0; va = T['data'][row['9690']][j] or 0; w = T['data'][row['9610']][j] or 0
        prof.append({'code': c, 'name': T['rowNames'][i], 'out': out_, 'ex': ex, 'im': im, 'supply': sup, 'midDemand': mid_d, 'tin': tin, 'mid': mid, 'va': va, 'wage': w,
          'infl': L['data'][lrow['9801']][lcol[c]], 'sens': L['data'][lrow[c]][lcol['9802']]})
    tot = {k2: sum(p[k2] for p in prof) for k2 in ['out', 'ex', 'im', 'supply', 'tin', 'mid', 'va', 'wage']}
    print(key, name, 'sectors', len(inds), '| 수출률 %.1f%% 수입률 %.1f%% 부가가치율 %.1f%% 중간투입률 %.1f%% 피용자보수/부가가치 %.1f%%' % (
        tot['ex'] / tot['out'] * 100, tot['im'] / tot['supply'] * 100, tot['va'] / tot['tin'] * 100, tot['mid'] / tot['tin'] * 100, tot['wage'] / tot['va'] * 100))
    json.dump(prof, open(f'{out}/{key}/profile.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    meta[key] = {'name': name, 'n': len(inds), 'sheets': sheets}
# ---- 분류 대응표 (기본부문 → 소·중·대분류) ----
wb = openpyxl.load_workbook(os.path.join(src, '_표_상품분류.xlsx'), read_only=True, data_only=True)
rows = list(wb.worksheets[0].iter_rows(min_row=4, values_only=True))
cur = [None] * 3; mp = []; seen = {}
for r in rows:
    if r[0] is None: continue
    for k in range(3):
        if r[2 + 2 * k] is not None: cur[k] = (clean(r[2 + 2 * k]), clean(r[3 + 2 * k]))
    mp.append({'b': clean(r[0]), 'bn': clean(r[1]), 's': cur[0][0], 'sn': cur[0][1], 'm': cur[1][0], 'mn': cur[1][1], 'l': cur[2][0], 'ln': cur[2][1]})
basic = {p['code'] for p in json.load(open(f'{out}/b/profile.json', encoding='utf-8'))}
mp = [p for p in mp if p['b'] in basic]   # 합계·최종수요 행(9xxx) 제외
json.dump(mp, open(f'{out}/map.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for lv in 'sml':
    codes = {p['code'] for p in json.load(open(f'{out}/{lv}/profile.json', encoding='utf-8'))}
    miss = {p[lv] for p in mp} - codes; print('map', lv, 'unique', len({p[lv] for p in mp}), 'missing in table:', sorted(miss)[:10])
basic = {p['code'] for p in json.load(open(f'{out}/b/profile.json', encoding='utf-8'))}
print('map rows', len(mp), 'basic not in map', sorted(basic - {p['b'] for p in mp})[:10], 'map not in basic', sorted({p['b'] for p in mp} - basic)[:10])
json.dump(meta, open(f'{out}/meta.json', 'w', encoding='utf-8'), ensure_ascii=False)
