# 地学基礎の小テストのデータ（rika_chigaku.json）を作る： python3 rika_src/build_chigaku.py
# 書き方（chigaku_src1.txt・chigaku_src2.txt）
#  #B 本 分野 名前 ／ #S 段階の番号 段階名|要点
#  1|流れ|問|答|選択肢;…|解説   1i|流れ|問|数字|解説   1m|流れ|問|答;…|選択肢;…|解説
#  2・3|問|答|選択肢;…|解説|下の質問   2i・3i|問|数字|解説|下の質問   2m|問|答;…|選択肢;…|解説|下の質問
#  2t|題|文;文;文|101|a…;b…;c…|下の質問   2o・3o|題|問|正しい順;…|解説|下の質問   3b|題|問|答|選択肢;…|解説|下の質問
#  4|問|答|選択肢;…|解説   4i|問|数字|解説 （下の質問だけに出る。番号 61〜）
# 生徒の記録は「g01s1-3」のような番号につく。公開したあとは順番を変えず、段の最後に足す
import json, os
H = os.path.dirname(os.path.abspath(__file__)); BASE = {'1': 0, '2': 20, '3': 40, '4': 60}
D = dict(subj='chigaku', groups=[['kotai', '固体地球'], ['chiso', '地層と歴史'], ['taiki', '大気と海洋'], ['uchu', '宇宙']], units=[], books=[])
# 覚える系テキストのページ（覚1〜18）。PAGE[単元][段階−1]＝ページ
PAGE = {'g01': [1, 1, 1, 1], 'g02': [2, 2, 2, 3], 'g03': [4, 4, 4], 'g04': [5, 5, 6, 6], 'g05': [7, 7, 8, 8], 'g06': [9, 9, 10, 10], 'g07': [11, 11, 12, 12], 'g08': [13, 13, 13, 14], 'g09': [15, 15], 'g10': [16, 16], 'g11': [17, 17, 17], 'g12': [18, 18, 18]}
TITLE = ['地球の形と内部', '境界の種類・ホットスポット', '断層・褶曲・変成岩', '地震', '火山とマグマ', '火成岩と鉱物', '風化・運搬・堆積岩', '地層の読み方', '化石・先カンブリア時代', '古生代・中生代・新生代', '大気の層・雲のでき方', '熱のつりあいと風', '海洋とエルニーニョ', '日本の四季', '環境と災害', '太陽', '太陽系', '宇宙の始まり・銀河・距離']
def die(m, l): raise SystemExit(f'{m}\n  {l}')
def order(t, o, e): return dict(k='order', s=t, o=o, a=list(range(len(o))), sep='→', v=1, e=e)
def parse(l, c):   # 1行 → (レベル, 問題, 下の質問)。c＝レベルごとの数
    x = l.split('|'); L, k = x[0][0], x[0][1:]; x = x[1:]; c[L] += 1; n = BASE[L] + c[L]; q = dict(n=n)
    if L in '23': q['v'] = int(L)
    dn = x.pop() if L in '23' else ''
    if L == '1': q['w'] = x.pop(0)
    need = {'': 4, 'i': 3, 'm': 4, 't': 4, 'o': 4, 'b': 5}[k]
    if len(x) != need: die(f'欄の数が {len(x)}（{need} のはず）', l)
    if k == '': q.update(s=x[0], a=x[1], c=x[2].split(';'), e=x[3])
    elif k == 'i': q.update(t='i', s=x[0], a=x[1], e=x[2]); float(x[1])
    elif k == 'm': q.update(t='m', s=x[0], a=x[1].split(';'), c=x[2].split(';'), e=x[3])
    elif k == 't':
        o = x[1].split(';'); a = [int(v) for v in x[2]]; e = x[3].split(';')
        if not len(o) == len(a) == len(e) == 3: die('正誤の数', l)
        q.update(t='b', s=x[0], st=[dict(k='tf', s='次の a〜c は、それぞれ正しい？ 誤り？', o=o, a=a, e='\n'.join(e))])
    elif k == 'o': q.update(t='b', s=x[0], st=[order(x[1], x[2].split(';'), x[3])])
    elif k == 'b': q.update(t='b', s=x[0], st=[dict(k='one', s=x[1], o=[x[2]] + x[3].split(';'), a=0, e=x[4])])
    if 'c' in q:
        al = (q['a'] if isinstance(q['a'], list) else [q['a']]) + q['c']
        if len(set(al)) != len(al): die('同じ選択肢', l)
    return L, q, dn

def main():
    for f in ('chigaku_src1.txt', 'chigaku_src2.txt'):
        for l in open(os.path.join(H, f), encoding='utf-8').read().splitlines():
            if not l.strip(): continue
            if l.startswith('#B'):
                _, b, g, n = l.split(' ', 3); B = dict(id=b, n=n, st=[], p=[]); D['books'].append(B); continue
            if l.startswith('#S'):
                h, pt = l[3:].split('|'); no, n = h.split(' ', 1); no = int(no); pg = PAGE[B['id']][no - 1]
                U = dict(id=f'{B["id"]}s{no}', g=g, hid=1, n=n, s=pt, pick=10, no=pg, lv=[[], [], []], dn={}, q=[]); c = dict.fromkeys('1234', 0)
                D['units'].append(U); B['st'].append(U['id']); B['p'] += [] if any(p[0] == pg for p in B['p']) else [[pg, TITLE[pg - 1], []]]; continue
            L, q, dn = parse(l, c); n = q['n']
            U['q'].append(q); code = f'{U["id"]}-{n}'
            if L != '4': U['lv'][int(L) - 1].append(code)
            if dn: U['dn'][code] = [f'{U["id"]}-{d}' for d in dn.split(',')]
    codes = {f'{u["id"]}-{q["n"]}' for u in D['units'] for q in u['q']}
    for u in D['units']:
        if not all(u['lv']): die('レベルが空', u['id'])
        for a, L in u['dn'].items():
            for d in L:
                if d not in codes or d == a: die('下の質問の番号', f'{a} → {d}')
        used = {d for L in u['dn'].values() for d in L}
        for q in u['q']:
            if q['n'] > 60 and f'{u["id"]}-{q["n"]}' not in used: die('使っていない下の質問', f'{u["id"]}-{q["n"]}')
    json.dump(D, open(os.path.join(H, '..', 'rika_chigaku.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(D['books']), '単元', len(D['units']), '段階', len(codes), '問')

if __name__ == '__main__': main()
