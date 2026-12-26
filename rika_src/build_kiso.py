# 生物基礎（rika_biokiso.json）・化学基礎（rika_chemkiso.json）を作る： python3 rika_src/build_kiso.py
# 問題は rika_bio.json・rika_chem.json の段階から、基礎の範囲だけを写す。足りない所は biokiso_src.txt・chemkiso_src.txt に書く
# 生物・化学の問題を直したら、もう一度走らせる。kiso_map.json は「もとの番号 → 新しい番号」。生徒の記録と結びつくので消さない
import json, os, re
from build_chigaku import parse, die, BASE
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, '..')
rd = lambda p: json.load(open(p, encoding='utf-8'))
# (分野, 単元の名前, 段階)。'+名' は src に書いた新しい段階
SPEC = {
 'bio': ('biokiso', [
  ('k1', '生物の特徴', 'b00s1 b00s2 b00s3 b00s4 b00s5 b00s6'),
  ('k2', '遺伝子とそのはたらき', 'b07s1 b07s2 b07s3 b07s4 b07s5 b07s6 b08s1 b08s2 b08s3 b08s6 b09s1 b09s3 b09s4 +bunka'),
  ('k3', '体内環境の調節', 'b13s1 b12s1 b12s2 b12s3 b12s4 b12s5 b12s6'),
  ('k4', '免疫', 'b14s1 b14s2 b14s3 b14s4 b14s5 b14s6'),
  ('k5', '植生とバイオーム', 'b18s1 b18s2 b18s3 b18s4 b18s5 b18s6'),
  ('k6', '生態系とその保全', 'b19s1 b19s2 b20s6 +fukugen +hozen')],
  # この言葉が入った問題は、専門の「生物」の範囲なので写さない
  r"[53]′|向きは？|ポリメラーゼ|ラギング|プロモーター|アンチコドン|スプライシング|イントロン|解離曲線|ヘモグロビンが酸素|可変部|H鎖|ニッチ|減数|生産力|トル様"),
 'chem': ('chemkiso', [
  ('k1', '物質と原子', 'r01s3 r01s4 r01s7 r01s5 r01s6'),
  ('k2', '周期表とイオン', 'r02s1 r02s2 r02s3 r02s4 r02s19 r01s2 r02s20'),
  ('k3', '化学結合', 'r02s5 r02s6 r02s7 r02s8 r02s9 r02s10 r02s11 r02s12 r02s14 r02s15 r02s16'),
  ('k4', '物質量と濃度', ' '.join(f'r03s{i}' for i in range(1, 16))),
  ('k5', '化学反応式と量的関係', 'r01s1 ' + ' '.join(f'r04s{i}' for i in range(1, 10))),
  ('k6', '酸と塩基', ' '.join(f'r05s{i}' for i in range(1, 10))),
  ('k7', '酸化と還元', ' '.join(f'r06s{i}' for i in range(1, 11)) + ' r06s12 r06s13 r06s14 r06s15')],
  None)}
def src(f):   # {段階: {n, s, items:[(L,q,dn)]}}。「#A b08s2」は写した段階に足す問題、「#N 名 見出し|要点」は新しい段階
    S = {}; cur = None
    if not os.path.exists(f): return S
    for l in open(f, encoding='utf-8').read().splitlines():
        if not l.strip(): continue
        if l[:2] == '#A': cur = S[l[3:].strip()] = dict(items=[]); c = dict.fromkeys('1234', 0); continue
        if l[:2] == '#N':
            h, pt = l[3:].split('|'); k, n = h.split(' ', 1); cur = S['+' + k] = dict(n=n, s=pt, items=[]); c = dict.fromkeys('1234', 0); continue
        cur['items'].append(parse(l, c))
    return S
MAPF = os.path.join(H, 'kiso_map.json'); MAP = rd(MAPF) if os.path.exists(MAPF) else {}
for base, (subj, books, ng) in SPEC.items():
    J = rd(os.path.join(R, f'rika_{base}.json')); U0 = {u['id']: u for u in J['units']}
    Q0 = {f'{u["id"]}-{q.get("n", i + 1)}': q for u in J['units'] for i, q in enumerate(u.get('q', []))}
    S = src(os.path.join(H, f'{subj}_src.txt')); M = MAP.setdefault(subj, {}); drop = []
    D = dict(subj=subj, groups=[], units=[], books=[])
    for bi, (g, name, steps) in enumerate(books, 1):
        b = f'k{bi:02d}'; D['groups'].append([g, name]); B = dict(id=b, n=f'{ {"bio": "生物基礎", "chem": "化学基礎"}[base]}{bi:02d} {name}', st=[], p=[]); D['books'].append(B)
        for si, k in enumerate(steps.split(), 1):
            # 段階の番号も、はじめに決めたものを使いつづける
            uid = M.setdefault('#' + k, f'{b}s{si}'); used = {int(v.split('-')[1]) for a, v in M.items() if a[0] != '#' and v.startswith(uid + '-')}
            def new(old, L):
                if old in M: return M[old]
                n = BASE[str(L)] + 1
                while n in used: n += 1
                used.add(n); M[old] = f'{uid}-{n}'; return M[old]
            u0 = U0.get(k); a = S.get(k, dict(items=[])); u = dict(id=uid, g=g, hid=1, n=re.sub('^(コラム|巻末資料) ', '', (u0 or a)['n']), s=(u0 or a)['s'], pick=10, no=si, lv=[[], [], []], dn={}, q=[])
            cp = {}
            def copy(old, L):
                q = Q0[old]
                if ng and re.search(ng, json.dumps({x: q[x] for x in q if x not in ('e', 'c', 'vr')}, ensure_ascii=False)): return drop.append((old, q['s'])) or None
                if old in cp: return cp[old]
                c = new(k + '/' + old, L); q = {x: v for x, v in q.items() if x not in ('p', 'n')}; q['n'] = int(c.split('-')[1])
                if q.get('vr') and ng: q['vr'] = [v for v in q['vr'] if not re.search(ng, json.dumps(v, ensure_ascii=False))]
                if not q.get('vr'): q.pop('vr', None)
                u['q'].append(q); cp[old] = c; return c
            if u0:
                for L, cs in enumerate(u0['lv'], 1):
                    for old in cs:
                        c = copy(old, L)
                        if c: u['lv'][L - 1].append(c)
            idx = {}   # src に書いた問題の番号 → 新しい番号
            for i, (L, q, dn) in enumerate(a['items']):
                c = new(f'{k}/new{L}-{q["n"]}', int(L)); idx[str(q['n'])] = c; q['n'] = int(c.split('-')[1]); u['q'].append(q)
                if L != '4': u['lv'][int(L) - 1].append(c)
            if u0:
                for old, L in u0.get('dn', {}).items():
                    if old in cp:
                        t = [x for x in (copy(d, 4) for d in L) if x and x != cp[old]]
                        if t: u['dn'][cp[old]] = t
            for L, q, dn in a['items']:   # 足した問題の下の質問。b＋番号 は、写した段階の何番目の Lv.1 か
                if dn: u['dn'][f'{uid}-{q["n"]}'] = [u['lv'][0][int(d[1:]) - 1] if d[0] == 'b' else idx[d] for d in dn.split(',')]
            if not all(u['lv']): print('レベルが空', k, u['n'], [len(x) for x in u['lv']])
            u['q'].sort(key=lambda q: q['n']); D['units'].append(u); B['st'].append(uid); B['p'].append([si, u['n'], []])
    codes = [f'{u["id"]}-{q["n"]}' for u in D['units'] for q in u['q']]; assert len(set(codes)) == len(codes)
    for u in D['units']:
        for L in u['dn'].values(): assert set(L) <= set(codes)
        assert set(sum(u['lv'], [])) <= set(codes)
    json.dump(D, open(os.path.join(R, f'rika_{subj}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(subj, len(D['books']), '単元', len(D['units']), '段階', sum(len(L) for u in D['units'] for L in u['lv']), '問 ＋下の質問', len(codes) - sum(len(L) for u in D['units'] for L in u['lv']))
    for d in dict(drop).items(): print('  写さない', *d)
json.dump(MAP, open(MAPF, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
