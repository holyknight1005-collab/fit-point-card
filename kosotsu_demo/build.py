# 高卒部デモを作る：上の kosotsu.html・asatest.html をコピーして、見本データのしかけ（demo-mock.js）を入れる。
# 本物のページを直したら、python3 kosotsu_demo/build.py をもう一度走らせる。
import os, re
here = os.path.dirname(os.path.abspath(__file__))
for name, desc in [('kosotsu', '高卒部のページのデモ。見本のデータで生徒・保護者・スタッフの画面を動かせる。'),
                   ('asatest', '朝テスト（fit単語テスト・計算・漢字）のデモ。見本のデータでテストを受けたり得点表を見たりできる。')]:
    s = open(os.path.join(here, '..', name + '.html'), encoding='utf-8').read()
    s = s.replace('<head>', '<head>\n<script src="demo-mock.js"></script>', 1)
    s = re.sub(r'<title>(.*?)</title>', lambda m: '<title>デモ ' + m.group(1) + '</title>\n<meta name="robots" content="noindex">\n<meta name="claude:search" content="' + desc + '">', s, count=1)
    s = re.sub(r'\blocalStorage\b', 'fitDemoLS', s)   # 本物のログイン（fit_session_v1 など）にさわらない
    open(os.path.join(here, name + '.html'), 'w', encoding='utf-8').write(s)
print('ok')
