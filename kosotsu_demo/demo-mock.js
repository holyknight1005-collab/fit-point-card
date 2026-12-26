/* 高卒部デモ：本物のデータベースにはつながず、ブラウザの中の見本データで動かす。
   ページの script より先に読み込み、window.fetch を差しかえる。 */
(function () {
  'use strict';
  var SB = 'https://bqdvmfskpnlshqljwhqz.supabase.co';
  var realFetch = window.fetch.bind(window);
  var DB_KEY = 'fit_demo_db_v16';
  var FB = '6b1d0c3e-0000-4000-8000-000000000b20';
  var G1 = '6b1d0c3e-0000-4000-8000-000000000c01', G2 = '6b1d0c3e-0000-4000-8000-000000000c02';
  var SET_K = '6b1d0c3e-4a2f-4e8b-9c51-202612190a01', SET_B = '6b1d0c3e-4a2f-4e8b-9c51-202612190a02', SET_E = '6b1d0c3e-4a2f-4e8b-9c51-202612240a03';

  // ---- どの役で見ているか（window.name → localStorage の順）
  var ROLES = { student: ['student', 'u1'], parent: ['parent', 'pa1'], staff: ['staff', 'st1'] };
  // 本物の fitアプリと同じサイトに置くので、ページの localStorage は fitdemo_ をつけた別の場所にしまう（本物のログインにさわらない）
  var MEMLS = {};
  window.fitDemoLS = {
    getItem: function (k) { try { var v = localStorage.getItem('fitdemo_' + k); return v; } catch (e) { return k in MEMLS ? MEMLS[k] : null; } },
    setItem: function (k, v) { try { localStorage.setItem('fitdemo_' + k, String(v)); } catch (e) { MEMLS[k] = String(v); } },
    removeItem: function (k) { try { localStorage.removeItem('fitdemo_' + k); } catch (e) { delete MEMLS[k]; } }
  };
  function store(k, v) { if (v === undefined) return window.fitDemoLS.getItem(k); window.fitDemoLS.setItem(k, v); }
  function sstore(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }
  var role = null;
  var m = /fitdemo:(student|parent|staff)/.exec(window.name || '');
  if (m) role = m[1];
  var uq = /[?&]role=(student|parent|staff)\b/.exec(location.search);   // kosotsu.html?role=student#mine で、その役の画面をじかに開ける
  if (uq) role = uq[1];
  if (!role) role = store('fit_demo_role');
  if (!ROLES[role]) role = 'student';
  window.name = 'fitdemo:' + role;
  store('fit_demo_role', role);
  store('fit_session_v1', JSON.stringify({ access_token: 'demo', refresh_token: 'demo', expires_at: Math.floor(Date.now() / 1000) + 86400 * 30, kind: ROLES[role][0], account_id: ROLES[role][1] }));
  window.FIT_DEMO_ROLE = role;

  // ---- 日付（日本時間）
  function jst(d) { return new Date((d || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10); }
  var today = jst();
  function add(d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function wd(d) { return new Date(d + 'T00:00:00Z').getUTCDay(); }
  var seq = 0;
  function uid() { seq++; return 'dm' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 6); }
  function nowIso() { return new Date().toISOString(); }
  // 決まった並びの乱数（毎回同じ見本になる）
  var rs = 20261223;
  function rnd() { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; }
  function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

  // ---- 単語・問題セット（words.json）
  var W = { words: [], kanji: [], kobun: [], bunpo: [] };
  var wordsReady = realFetch('words.json').then(function (r) { return r.json(); }).then(function (j) { W = j; buildItems(); }).catch(function () {});
  var ITEM = {};   // id → {en, ja, no}
  function buildItems() {
    db.eitango_words = W.words.map(function (w) { var o = { id: 'w' + w[0], book_id: FB, no: w[0], en: w[1], ja: w[2], stage: w[3], note: null }; ITEM[o.id] = o; return o; });
    db.asa_items = W.kanji.map(function (k) { var o = { id: 'k' + k[0], set_id: SET_K, no: k[0], question: k[1], answer: k[2], choices: [], explain: null, unit: null }; ITEM[o.id] = { en: o.question, ja: o.answer, no: o.no }; return o; })
      .concat(W.kobun.map(function (k) { var o = { id: 'b' + k[0], set_id: SET_B, no: k[0], question: k[1], answer: k[2], choices: [], explain: null, unit: null }; ITEM[o.id] = { en: o.question, ja: o.answer, no: o.no }; return o; }))
      .concat((W.bunpo || []).map(function (k) { var o = { id: 'e' + k[0], set_id: SET_E, no: k[0], question: k[1], answer: k[2], choices: k[3], alts: k[4], explain: k[5], unit: k[6] }; ITEM[o.id] = { en: o.question, ja: o.answer, no: o.no, alts: o.alts, explain: o.explain }; return o; }));
    if (!db._wrongFilled) fillWrong();
  }

  // ---- 見本データ
  var db = null;
  try { var saved = sstore(DB_KEY); if (saved) { var p = JSON.parse(saved); if (p && p._day === today) db = p; } } catch (e) { db = null; }
  if (!db) db = seed();
  function save() { try { var c = {}; for (var k in db) if (k !== 'eitango_words' && k !== 'asa_items') c[k] = db[k]; sstore(DB_KEY, JSON.stringify(c)); } catch (e) {} }
  window.fitDemoReset = function () { try { sessionStorage.removeItem(DB_KEY); } catch (e) {} };

  // ---- 模試の見本：1年分を計算で作る（合計・設問の点の合計・判定が、たがいに合うように）
  function seedMoshi(d) {
    var ms = 7; function mr() { ms = (ms * 48271) % 2147483647; return ms / 2147483647; }
    function mi(a, b) { return a + Math.floor(mr() * (b - a + 1)); }
    var EX = [['e1', '第1回 全統共テ模試', '河合', '共テ', '2026-05-10'], ['e2', '第1回 全統記述模試', '河合', '記述', '2026-05-24'], ['e0', '第2回 全統共テ模試', '河合', '共テ', '2026-08-20'], ['e4', '第2回 全統記述模試', '河合', '記述', '2026-09-06'], ['e5', '第3回 全統共テ模試', '河合', '共テ', '2026-10-15'], ['e6', '第3回 ベネッセ・駿台 共テ模試', '進研', '共テ', '2026-11-08'], ['e7', '全統プレ共通テスト', '河合', '共テ', '2026-11-22']];
    d.moshi_exams = EX.map(function (e) { return { id: e[0], school_year: 2026, name: e[1], company: e[2], kind: e[3], exam_date: e[4], pages_per_student: e[2] === '進研' ? 2 : 0, created_at: e[4] }; });
    d.moshi_results = []; d.moshi_scores = []; d.moshi_prefs = [];
    // 科目：名前・系・満点・全国平均・標準偏差・設問（内容と配点）
    var Q = {
      'リーディング': [['短い文書の読み取り', 6], ['概要・要点の把握', 12], ['短い文章の概要把握', 9], ['文章の論理展開の把握', 12], ['複数の素材からの情報整理', 16], ['物語文の概要把握', 12], ['説明文の概要・論旨', 16], ['論点整理・アウトライン', 17]],
      'リスニング': [['短い発話の理解', 25], ['短い対話とイラスト', 16], ['短い対話の要点', 18], ['説明を聞いて図表を完成', 12], ['講義の内容とメモ', 15], ['会話の意見の把握', 14]],
      '数学ⅠA': [['図形と計量・2次関数', 30], ['データの分析', 30], ['図形の性質', 20], ['場合の数と確率', 20]],
      '数学ⅡBC': [['三角関数', 15], ['指数関数・対数関数', 15], ['微分法・積分法', 22], ['数列', 16], ['ベクトル', 16], ['平面上の曲線と複素数平面', 16]],
      '国語': [['現代文（評論）', 45], ['現代文（小説）', 45], ['実用的な文章', 20], ['古文', 45], ['漢文', 45]],
      '物理': [['小問集合', 25], ['力学', 25], ['電磁気', 25], ['波・原子', 25]],
      '化学': [['物質の状態と平衡', 20], ['物質の変化と平衡', 20], ['無機物質', 20], ['有機化合物・高分子', 20], ['総合問題', 20]],
      '地理': [['自然環境と防災', 17], ['資源と産業', 17], ['都市・人口', 17], ['生活文化', 17], ['地誌', 16], ['地域調査', 16]],
      '情報Ⅰ': [['情報社会と情報デザイン', 20], ['コンピュータのしくみ', 30], ['プログラミング', 25], ['データの活用', 25]],
      '英語': [['長文読解①', 60], ['長文読解②', 60], ['文法・語法', 30], ['英作文', 50]],
      '数学': [['小問集合', 50], ['微分法・積分法', 50], ['ベクトル・複素数平面', 50], ['確率・数列', 50]]
    };
    var KT = [['リーディング', 'eng', 100, 56, 19], ['リスニング', 'eng', 100, 57, 17], ['数学ⅠA', 'math', 100, 54, 19], ['数学ⅡBC', 'math', 100, 50, 21], ['国語', 'jpn', 200, 109, 27], ['物理', 'sci', 100, 48, 21], ['化学', 'sci', 100, 45, 20], ['地理', 'soc', 100, 52, 15], ['情報Ⅰ', 'info', 100, 55, 17]];
    var KJ = [['英語', 'eng', 200, 84, 34], ['数学', 'math', 200, 72, 36], ['物理', 'sci', 100, 38, 18], ['化学', 'sci', 100, 40, 17]];
    // 生徒：はじめの力・1年の伸び・得意不得意・志望校（大学・学部・学科・日程・共テの満点・教科ごとの配点［英 数 国 理 社 情］・ボーダー得点率・二次の満点・二次のボーダー偏差値）
    var U = {
      A: ['見本大学', '工学部', '機械工学科', '前', [200, 200, 200, 200, 100, 100], 0.62, 700, 52.5], A2: ['見本大学', '工学部', '機械工学科', '後', [200, 200, 100, 200, 0, 50], 0.68, 400, 55],
      B: ['見本県立大学', '理学部', '数理科学科', '前', [100, 150, 100, 100, 0, 50], 0.57, 300, 50], C: ['架空工業大学', '情報工学部', null, '前', [200, 200, 100, 200, 0, 50], 0.6, 600, 52.5],
      D: ['架空医科大学', '医学部', '医学科', '前', [200, 200, 200, 200, 100, 50], 0.78, 800, 62.5], E: ['見本教育大学', '教育学部', '理数コース', '前', [200, 200, 200, 100, 100, 50], 0.52, 400, 47.5], F: ['架空薬科大学', '薬学部', null, '前', [200, 200, 100, 200, 0, 50], 0.67, 600, 57.5]
    };
    var ST = {
      u1: { kana: 'ミホン タロウ', b: 48.5, g: 6.5, o: [3, 0, -1, -1, 3, -2, -3, 5, 0], p: ['A', 'B', 'C', 'A2'] }, u2: { kana: 'ミホン ハナコ', b: 55, g: 5, o: [2, 1, 0, -1, 3, -1, 0, 1, 1], p: ['F', 'A', 'B'] },
      u3: { kana: 'ミホン ジロウ', b: 47, g: 0.5, o: [-2, -1, 1, 1, -3, 3, 1, 2, 0], p: ['C', 'E', 'B'] }, u4: { kana: 'ミホン サクラ', b: 62, g: 3, o: [2, 3, 1, 0, 0, -1, 1, -2, 2], p: ['D', 'F', 'A'] },
      u5: { kana: 'ミホン ケン', b: 42, g: 8, o: [-1, -3, 2, 1, -2, 2, 0, 1, 3], p: ['E', 'B', 'C'] }, u6: { kana: 'ミホン アオイ', b: 52, g: 2, o: [4, 5, -4, -4, 4, -2, -1, 3, 0], p: ['A', 'E', 'B', 'A2'] }
    };
    var LV = function (v) { return v >= 62 ? 'S' : v >= 56 ? 'A' : v >= 50 ? 'B' : v >= 44 ? 'C' : 'D'; };
    var r1 = function (x) { return Math.round(x * 10) / 10; };
    var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
    // 順位（正規分布のおよその割合）
    var rankOf = function (dev, n) { var z = (dev - 50) / 10; return clamp(Math.round(n / (1 + Math.exp(1.7 * z))), 1, n); };
    var CUT = [0.05, 0.02, -0.02, -0.06];   // ボーダーとの差（得点率）→ A B C D
    var judge = function (diff, cut) { for (var i = 0; i < 4; i++) if (diff >= cut[i]) return 'ABCD'[i]; return 'E'; };
    // 点を設問に分ける（合計がぴったり合う）
    function split(score, max, qs) {
      var r = score / max, got = qs.map(function (q) { return clamp(Math.round(q[1] * clamp(r + (mr() - 0.5) * 0.5, 0, 1)), 0, q[1]); });
      var diff = score - got.reduce(function (a, b) { return a + b; }, 0);
      for (var k = 0; diff !== 0 && k < 3000; k++) { var i = k % qs.length, s = diff > 0 ? 1 : -1; if (got[i] + s >= 0 && got[i] + s <= qs[i][1]) { got[i] += s; diff -= s; } }
      return got;
    }
    Object.keys(ST).forEach(function (sid) {
      var st = ST[sid], hist = [], lastQ = {}, niDev = 50;
      EX.forEach(function (e, ei) {
        if (sid === 'u5' && e[0] === 'e1') return;   // 途中から入った生徒（はじめの1回は受けていない）
        var kt = e[3] === '共テ', sk = e[2] === '進研', SB2 = kt ? KT : KJ, n = kt ? 214360 - ei * 6210 : 98240 - ei * 3105, rows = [];
        SB2.forEach(function (s, i) {
          var off = kt ? st.o[i] : [st.o[0], (st.o[2] + st.o[3]) / 2, st.o[5], st.o[6]][i];
          var dev = clamp(st.b + st.g * ei / 6 + off + (mr() - 0.5) * 4, 30, 78), sc = clamp(Math.round(s[3] + (dev - 50) / 10 * s[4]), 0, s[2]); dev = r1(50 + (sc - s[3]) / s[4] * 10);
          rows.push({ name: s[0], grp: s[1], score: sc, max: s[2], deviation: dev, level: LV(dev), nat_avg: s[3], nat_rank: rankOf(dev, n), nat_total: n, gen_avg: r1(s[3] - 1.2), sotsu_avg: r1(s[3] + s[2] * 0.045) });
        });
        var sum = rows.reduce(function (a, b) { return a + b.score; }, 0), mx = rows.reduce(function (a, b) { return a + b.max; }, 0), av = SB2.reduce(function (a, b) { return a + b[3]; }, 0), td = r1(50 + (sum - av) / (kt ? 145 : 88) * 10);
        var tot = { name: kt ? (sk ? '6－8理系' : '総合（6教科8科目 理系）') : '英数理総合', grp: 'tot', score: sum, max: mx, deviation: td, level: LV(td), nat_avg: av, nat_rank: rankOf(td, Math.round(n * 0.4)), nat_total: Math.round(n * 0.4), gen_avg: r1(av - 9), sotsu_avg: r1(av + 41) };
        if (!kt) niDev = r1((rows[0].deviation + rows[1].deviation * 2 + rows[2].deviation + rows[3].deviation) / 5);
        var by = {}; rows.forEach(function (x) { by[x.name] = x; });
        var rate = kt ? [(by['リーディング'].score + by['リスニング'].score) / 200, (by['数学ⅠA'].score + by['数学ⅡBC'].score) / 200, by['国語'].score / 200, (by['物理'].score + by['化学'].score) / 200, by['地理'].score / 100, by['情報Ⅰ'].score / 100] : null;
        var prefs = st.p.map(function (k, pi) {
          var u = U[k], w = u[4], kmax = w.reduce(function (a, b) { return a + b; }, 0), sc = u[3] + (sk ? '期' : '');
          var o = { rank: pi + 1, univ: sk ? u[0].replace('大学', '大') : u[0], faculty: sk ? u[1].replace('学部', '') : u[1], dept: u[2], schedule: sc, capacity: [60, 25, 80, 12, 45][pi % 5] };
          var all = mi(180, 420), fst = Math.round(all * 0.4), ndiff = niDev - u[7], nj = judge(ndiff, [5, 2.5, -1, -4]);
          if (kt) {
            var bd = Math.round(kmax * u[5]), subs = ['英語', '数学', '国語', '理科', sk ? '歴公' : '地歴公民', '情報'].map(function (nm, i) { return w[i] ? { sec: '共テ', name: nm, avg_dev: r1(50 + (u[5] - 0.53) * 60 + (mr() - 0.5) * 3), score: Math.round(w[i] * rate[i]), max: w[i], judgment: judge(rate[i] - u[5], CUT) } : null; }).filter(Boolean);
            var my = subs.reduce(function (a, b) { return a + b.score; }, 0), df = my / kmax - u[5], kj = judge(df, CUT), kd = r1(50 + (my / kmax - 0.53) / 0.145 * 10);
            var th = CUT.map(function (c) { return Math.ceil(kmax * (u[5] + c)); }), pos = clamp(0.5 - df * 4, 0.02, 0.98), idx = 'ABCDE'.indexOf(kj), nidx = 'ABCDE'.indexOf(nj);
            o.my_score = my; o.my_max = kmax; o.subjects = subs;
            if (sk) {
              var tj = 'ABCDE'[Math.round((idx + nidx) / 2)], dk = [u[7] + 5, u[7] + 2, u[7] - 2, u[7] - 6].map(Math.round), nneed = nidx > 0 ? Math.max(1, Math.round(([5, 2.5, -1, -4][nidx - 1] - ndiff) / 100 * u[6] * 1.6)) : 0;
              o.judgment = tj; o.border = null; o.rank_first = '学科内 ' + Math.max(1, Math.round(fst * pos)) + '位/' + fst; o.rank_all = '学部内 ' + Math.max(1, Math.round(all * pos)) + '位/' + all;
              o.kyo = { judgment: kj, score: my, max: kmax, dev: kd, note: idx > 0 ? kmax + '点中あと' + (th[idx - 1] - my) + '点で' + 'ABCD'[idx - 1] : null };
              o.ni = { judgment: nj, max: u[6], dev: niDev, note: nidx > 0 ? u[6] + '点中あと' + nneed + '点で' + 'ABCD'[nidx - 1] : null };
              var avgd = r1((kd + niDev) / 2); o.total = { judgment: tj, dev: avgd }; o.criteria = { A: dk[0], B: dk[1], C: dk[2], D: dk[3] };
              [['数学', 0.5, 1], ['理科', 0.5, 2]].forEach(function (z) { var rr = z[2] === 1 ? rate[1] : rate[3]; o.subjects.push({ sec: '二次', name: z[0], score: Math.round(u[6] * z[1] * clamp(rr - 0.12, 0, 1)), max: u[6] * z[1], judgment: nj }); });
            } else {
              o.judgment = kj; o.border = bd; o.rank_first = '第1志望者 ' + Math.max(1, Math.round(fst * pos)) + '/' + fst; o.rank_all = '総志望者 ' + Math.max(1, Math.round(all * pos)) + '/' + all;
              o.avg_first = String(Math.round(bd * 0.97)); o.avg_all = String(Math.round(bd * 0.95)); o.kyo = { judgment: kj, score: my, max: kmax }; o.ni = { judgment: nj, dev: niDev, border_rank: u[7] };
              o.total = { judgment: 'ABCDE'[Math.round((idx + nidx) / 2)] }; o.criteria = { A: th[0], B: th[1], C: th[2], D: th[3] };
              o.dist = [1, 3, 7, 13, 21, 28, 31, 27, 19, 12, 6, 2].map(function (v) { return Math.max(0, v + mi(-2, 2)); });
            }
          } else {
            o.judgment = nj; o.my_score = null; o.my_max = null; o.border = null; o.rank_first = '第1志望者 ' + Math.max(1, Math.round(fst * clamp(0.5 - ndiff / 18, 0.02, 0.98))) + '/' + fst; o.rank_all = '総志望者 ' + Math.max(1, Math.round(all * clamp(0.5 - ndiff / 18, 0.02, 0.98))) + '/' + all;
            o.ni = { judgment: nj, dev: niDev, border_rank: u[7] }; o.criteria = { A: u[7] + 5, B: u[7] + 2.5, C: u[7] - 1, D: u[7] - 4 }; o.subjects = rows.map(function (x) { return { sec: '二次', name: x.name, score: x.score, max: x.max, judgment: judge(x.deviation - u[7], [5, 2.5, -1, -4]) }; });
          }
          return o;
        });
        // 設問別（点の合計は科目の点と同じ）
        var qs = rows.map(function (x) {
          var def = Q[x.name], qd = def, sc = split(x.score, x.max, qd), a = x.nat_avg / x.max, worst = -1, wv = 9;
          var rr = qd.map(function (q, i) {
            var na = r1(q[1] * clamp(a + (mr() - 0.5) * 0.16, 0.1, 0.95)), diff = r1(sc[i] - na), z = diff / q[1]; if (z < wv) { wv = z; worst = i; }
            var pk = x.name + i, past = (lastQ[pk] || []).slice(-2); (lastQ[pk] = lastQ[pk] || []).push(moMd(e[4]) + ' ' + sc[i] + '/' + q[1]);
            return { no: String(i + 1), title: q[0], score: sc[i], max: q[1], nat_avg: na, level_avg: r1(clamp(q[1] * (x.score / x.max) + (mr() - 0.5) * 2, 0, q[1])), diff: diff, rate_diff: (z > 0 ? '+' : '') + Math.round(z * 100) + '%', mark: z >= 0.1 ? '○' : z <= -0.1 ? '▼' : '', past: past };
          });
          return { subject: x.name, level: x.level, rows: rr, advice: '「' + qd[worst][0] + '」がいちばん点を取りやすい所です。間違えた問題を解き直してから、次の範囲へ進みましょう。（見本の文）' };
        });
        var marks = kt ? rows.map(function (x) { var m = { 'リーディング': 44, 'リスニング': 37, '国語': 38, '地理': 30, '化学': 28, '物理': 22 }[x.name] || 26, ok = Math.round(m * x.score / x.max), a = [], i, j, t; for (i = 0; i < m; i++) a.push(i < ok ? '○' : i === m - 1 && x.score / x.max < 0.6 ? 'N' : '×'); for (i = m - 1; i > 0; i--) { j = Math.floor(mr() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return { subject: x.name, result: a.join('') }; }) : [];
        var main = { head: { exam_name: e[1], company: e[2], kind: e[3], exam_date: e[4], kana: st.kana, course_note: kt ? '地歴公民：地理／理科：物理・化学' : '理科：物理・化学' }, subjects: rows.concat([tot]), prefs: prefs,
          kansan: kt && !sk ? [{ name: '6教科8科目 理系（1000点）', score: sum, max: 1000 }, { name: '英数国（600点）', score: rows.slice(0, 5).reduce(function (a, b) { return a + b.score; }, 0), max: 600 }] : [],
          shidai: !kt ? [{ name: '英数理', deviation: td }, { name: '英数', deviation: r1((rows[0].deviation + rows[1].deviation) / 2) }] : [],
          trend: hist.filter(function (h) { return h.kind === e[3]; }).reduce(function (a, h) { return a.concat(h.rows.map(function (x) { return { exam: h.name, subject: x.grp === 'tot' ? '総合' : x.name, score: x.score, deviation: x.deviation }; })); }, []) };
        if (sk) { var u0 = U[st.p[0]], base = Math.round(1000 * u0[5]) + 24, prev = hist.filter(function (h) { return h.kind === '共テ'; }).slice(-2); main.pass_avg = [{ course: '6－8理系', unit: '点', rows: prev.concat([{ rows: rows.concat([tot]), date: e[4] }]).map(function (h, i, l) { return { exam: '3年' + (+h.date.slice(5, 7)) + '月', avg: base - (l.length - 1 - i) * 14, mine: h.rows[h.rows.length - 1].score }; }) }, { course: '数英理系', unit: '偏差値', rows: hist.filter(function (h) { return h.kind === '記述'; }).map(function (h) { return { exam: '3年' + (+h.date.slice(5, 7)) + '月', avg: u0[7] + 2.4, mine: h.rows[h.rows.length - 1].deviation }; }) }]; }
        var det = { questions: qs, marks: marks, markcheck: sk ? { 'マークミス': 'なし', '無解答': (sid === 'u5' ? '数学ⅡBC に2か所' : '数学ⅡBC に1か所'), '見直しの目安': '数学は大問ごとに時間を決める' } : {} };
        hist.push({ name: e[1], kind: e[3], date: e[4], rows: rows.concat([tot]) });
        var rid = 'r' + sid + e[0], chk = sid === 'u6' && e[0] === 'e7';   // 1人だけ「確認待ち」（スタッフの確認の画面の見本）
        d.moshi_results.push({ id: rid, exam_id: e[0], student_id: sid, status: chk ? 'check' : 'saved', data: { main: main, detail: det }, unclear: chk ? ['物理の偏差値'] : [], kana_name: st.kana, total_score: sum, total_max: mx, total_dev: td, created_at: e[4] });
        if (chk) return;
        rows.concat([tot]).forEach(function (x, i) { d.moshi_scores.push({ id: uid(), result_id: rid, exam_id: e[0], student_id: sid, subject: x.grp === 'tot' ? '総合' : x.name, grp: x.grp, score: x.score, max: x.max, deviation: x.deviation, sort_order: i }); });
        prefs.forEach(function (p) { d.moshi_prefs.push({ id: uid(), result_id: rid, exam_id: e[0], student_id: sid, rank: p.rank, label: [p.univ, p.faculty, p.dept].filter(Boolean).join(' ') + '（' + p.schedule + '）', univ: p.univ, faculty: p.faculty, dept: p.dept, schedule: p.schedule, judgment: p.judgment, my_score: p.my_score, my_max: p.my_max, border: p.border }); });
      });
    });
    function moMd(s) { return (+s.slice(5, 7)) + '/' + (+s.slice(8, 10)); }
  }

  function seed() {
    var d = { _day: today };
    d.staff = [{ id: 'st1', name: '見本 先生', staff_id: 's1', is_active: true, role: 'admin' }, { id: 'st2', name: '見本 担任', staff_id: 's2', is_active: true }];
    d.staff_permissions = [{ staff_id: 's1', is_manager: true }];
    var S = [['u1', '見本 太郎', 'みほん たろう'], ['u2', '見本 花子', 'みほん はなこ'], ['u3', '見本 次郎', 'みほん じろう'], ['u4', '見本 さくら', 'みほん さくら'], ['u5', '見本 健', 'みほん けん'], ['u6', '見本 あおい', 'みほん あおい']];
    d.students = S.map(function (s) { return { id: s[0], name: s[1], name_kana: s[2], school: '高卒', grade: null, is_active: true, school_detail: s[0] === 'u2' || s[0] === 'u6' ? '見本高校／MEDiT（医系）' : '見本高校／合格徹底理系' }; });
    d.kosotsu_homeroom = [{ student_id: 'u1', staff_id: 'st1' }, { student_id: 'u2', staff_id: 'st1' }, { student_id: 'u3', staff_id: 'st2' }, { student_id: 'u4', staff_id: 'st2' }, { student_id: 'u5', staff_id: 'st1' }, { student_id: 'u6', staff_id: 'st2' }];
    d.parent_accounts = [{ id: 'pa1', name: '見本 太郎さんの保護者', login_id: 'demo-hogosha', is_active: true }];
    d.parent_students = [{ parent_id: 'pa1', student_id: 'u1' }];

    // 時間割
    d.class_master = [{ id: 'c1', name: '英語読解(卒)', category: 'kosotsu', division: '高校部', teacher_staff_id: 'st1', color: '#d9822b', is_active: true }, { id: 'c2', name: '理系数学(卒)', category: 'kosotsu', division: '高校部', teacher_staff_id: 'st2', color: '#5b8fd9', is_active: true }, { id: 'c3', name: '現代文(卒)', category: 'kosotsu', division: '高校部', teacher_staff_id: 'st1', color: '#4aa36c', is_active: true }, { id: 'c4', name: '物理(卒)', category: 'kosotsu', division: '高校部', teacher_staff_id: 'st2', color: '#a35bd9', is_active: true }, { id: 'c5', name: '共通テスト対策英語', category: 'common_test', division: '高校部', teacher_staff_id: 'st1', is_active: true }, { id: 'c6', name: 'ハイレベル国語', category: 'normal', division: '高校部', teacher_staff_id: 'st2', is_active: true }, { id: 'c7', name: '英語(高2)', category: 'normal', division: '高校部', teacher_staff_id: 'st1', is_active: true }];
    d.class_sessions = [];
    var ctN = 0;
    for (var i = -40; i < 60; i++) {
      var day = add(today, i), w = wd(day), mo = +day.slice(5, 7);
      if (w === 1 || w === 3) d.class_sessions.push({ id: uid(), class_master_id: 'c1', session_date: day, period: 1, start_time: '10:20', end_time: '11:50', room: '中教室A', cycle_month: mo, cycle_no: Math.ceil(+day.slice(8) / 7) });
      if (w !== 0 && w !== 5) d.class_sessions.push({ id: uid(), class_master_id: 'c2', session_date: day, period: 3, start_time: '14:20', end_time: '15:50', room: '大教室' });
      if (w === 2 || w === 4) d.class_sessions.push({ id: uid(), class_master_id: 'c3', session_date: day, period: 2, start_time: '12:30', end_time: '13:30', room: '1F' });
      if (w === 6) d.class_sessions.push({ id: uid(), class_master_id: 'c4', session_date: day, period: 4, start_time: '16:10', end_time: '17:40', room: '中教室B' });
      if (w === 2 || w === 6) { d.class_sessions.push({ id: uid(), class_master_id: 'c5', session_date: day, period: 5, start_time: '18:00', end_time: '19:30', room: '大教室' }); }
      if (w === 3) d.class_sessions.push({ id: uid(), class_master_id: 'c6', session_date: day, period: 6, start_time: '19:50', end_time: '21:20', room: '1F' });
      if (w === 1) d.class_sessions.push({ id: uid(), class_master_id: 'c7', session_date: day, period: 5, start_time: '18:00', end_time: '19:30', room: '2F' });
      if (i === 3) d.class_sessions.push({ id: uid(), class_master_id: 'c2', session_date: day, period: 4, start_time: '16:30', end_time: '17:40', room: '大教室', is_makeup: true });
    }
    d.class_enrollments = [{ student_id: 'u1', class_master_id: 'c1', ended_on: null }, { student_id: 'u1', class_master_id: 'c2', ended_on: null }, { student_id: 'u1', class_master_id: 'c3', ended_on: null }, { student_id: 'u1', class_master_id: 'c5', ended_on: null }];
    d.period_time_overrides = [];
    d.events = [{ id: 'e1', title: 'fit閉館（大晦日 4限〜）', event_date: '2026-12-31', blocks_class: true, period_from: 4, all_day: false, scope: 'all' }, { id: 'e2', title: 'fit閉館（元日）', event_date: '2027-01-01', blocks_class: true, all_day: true, scope: 'all' }, { id: 'e3', title: '共通テスト本番', event_date: '2027-01-16', end_date: '2027-01-17', blocks_class: false, target_schools: '高卒', scope: 'all' }];

    // ko37: ビデオ補習（休んだ授業・予約・報告）
    var past = d.class_sessions.filter(function (x) { return x.session_date < today && x.session_date > add(today, -21) && !x.is_makeup; }).sort(function (a, b) { return b.session_date.localeCompare(a.session_date); });
    var nth = function (c, n) { return past.filter(function (x) { return x.class_master_id === c; })[n]; };
    d.session_attendance = []; d.video_makeups = []; d.attendance_appeals = [];
    [['u1', 'c5', 0, 'absent'], ['u1', 'c2', 1, 'absent'], ['u1', 'c1', 1, 'absent', 'reported'], ['u1', 'c3', 2, 'makeup', 'approved'], ['u2', 'c5', 0, 'absent'], ['u3', 'c5', 0, 'absent'], ['u3', 'c2', 2, 'absent', 'reserved']].forEach(function (z) {
      var x = nth(z[1], z[2]); if (!x) return;
      d.session_attendance.push({ id: uid(), student_id: z[0], class_master_id: z[1], session_date: x.session_date, period: x.period, status: z[3] });
      if (z[4]) d.video_makeups.push({ id: uid(), student_id: z[0], class_master_id: z[1], session_date: x.session_date, status: z[4], reflection: z[4] === 'reported' ? '段落ごとの要点の取り方がわかりました。最後の設問をもう一度やり直します。' : null });
    });

    // お知らせ
    d.kosotsu_news = [
      { id: 'n1', title: '年末年始の開館について', body: '12/31 は 15:45 で閉館します。\n1/1 は閉館です。1/2 からはいつも通りです。', important: true, target: 'all', target_ids: [], to_parents: true, created_by_name: '見本 先生', created_at: add(today, -2) + 'T01:00:00Z', deleted_at: null },
      { id: 'n2', title: '共通テストの受験票を確認しよう', body: '受験票が届いたら、写真と名前を確認して担任に見せてください。', important: false, target: 'all', target_ids: [], to_parents: false, created_by_name: '見本 担任', created_at: add(today, -5) + 'T03:00:00Z', deleted_at: null },
      { id: 'n3', title: '冬期講習の時間割', body: '冬期講習の授業は「時間割」に入っています。', important: false, target: 'all', target_ids: [], to_parents: false, created_by_name: '見本 先生', created_at: add(today, -9) + 'T03:00:00Z', deleted_at: null }];
    d.kosotsu_news_reads = [{ news_id: 'n2', student_id: 'u1', read_at: add(today, -4) + 'T03:00:00Z' }, { news_id: 'n1', student_id: 'u2', read_at: add(today, -1) + 'T03:00:00Z' }, { news_id: 'n3', student_id: 'u1', read_at: add(today, -8) + 'T03:00:00Z' }];
    d.kosotsu_news_preads = [];

    // 入退室・連絡
    d.checkins = [{ id: 'ci0', student_id: 'u1', checkin_date: today, created_at: today + 'T23:51:00Z', checkout_time: null }, { id: 'ci1', student_id: 'u2', checkin_date: today, created_at: today + 'T23:40:00Z', checkout_time: null }, { id: 'ci2', student_id: 'u3', checkin_date: today, created_at: add(today, -1) + 'T23:52:00Z', checkout_time: null }, { id: 'ci3', student_id: 'u4', checkin_date: today, created_at: add(today, -1) + 'T23:58:00Z', checkout_time: null }];
    d.checkins.forEach(function (c) { c.created_at = add(today, -1) + c.created_at.slice(10); });
    d.kosotsu_contacts = [{ id: 'k1', student_id: 'u5', contact_date: today, kind: 'absent', reason: '発熱のため', sender: 'parent', created_at: add(today, -1) + 'T22:00:00Z' }, { id: 'k2', student_id: 'u6', contact_date: today, kind: 'late', reason: '通院のため', at_time: '11:00', sender: 'student', created_at: add(today, -1) + 'T23:30:00Z' }];
    // 4週間分の入退室（金曜は休み）。たまに遅刻・欠席の連絡
    ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].forEach(function (sid, si) {
      for (var j2 = -27; j2 <= -1; j2++) {
        var dd2 = add(today, j2), ww = wd(dd2); if (ww === 5) continue;
        var r2 = rnd();
        if (r2 < 0.05) { d.kosotsu_contacts.push({ id: uid(), student_id: sid, contact_date: dd2, kind: 'absent', reason: ['体調不良のため', '通院のため', '発熱のため'][ri(0, 2)], sender: rnd() < 0.8 ? 'parent' : 'student', created_at: add(dd2, -1) + 'T22:30:00Z' }); continue; }
        var late2 = r2 > 0.93, inMin = late2 ? ri(560, 640) : ri(505, 538), outMin = ri(1170, 1285);
        if (late2) d.kosotsu_contacts.push({ id: uid(), student_id: sid, contact_date: dd2, kind: 'late', reason: '電車が遅れたため', at_time: '10:00', sender: si === 0 && j2 === -6 ? 'student' : 'parent', created_at: add(dd2, -1) + 'T23:40:00Z' });
        var hm = function (m) { var x = m - 540; var t = new Date(Date.parse(dd2 + 'T00:00:00Z') + x * 60000); return t.toISOString(); };
        d.checkins.push({ id: uid(), student_id: sid, checkin_date: dd2, created_at: hm(inMin), checkout_time: hm(outMin), stay_minutes: outMin - inMin });
      }
    });
    // 昨年の共テ（生徒情報シートから入れたもの）と今年の自己採点（見本）
    d.student_exams = []; d.student_exam_scores = [];
    [['u1', [58, 62, 48, 41, 118, 52, 47, 61, 70]], ['u2', [71, 66, 63, 55, 132, 60, 58, 70, 74]], ['u3', [49, 55, 39, 33, 101, 41, 40, 52, 61]]].forEach(function (x, i) {
      var id = 'se' + i; d.student_exams.push({ id: id, student_id: x[0], exam_type: 'kyotsu', exam_name: '2026年 共通テスト（自己採点・前年度）', exam_date: '2026-01-18', status: 'saved', created_at: '2026-04-10' });
      ['リーディング', 'リスニング', '数学I・A', '数学II・B・C', '国語', '物理', '化学', '地理探究', '情報I'].forEach(function (sub, k) { d.student_exam_scores.push({ id: uid(), exam_id: id, subject: sub, score: x[1][k], sort_order: k }); });
    });
    d.kosotsu_notices = []; d.kosotsu_notice_settings = [{ key: 'main', value: { deadline: '09:00' } }];

    // ko35: 寮生の帰宅（u1〜u5 が寮生・u4 は実家）
    d.kosotsu_dorm_members = ['u1', 'u2', 'u3', 'u4', 'u5'].map(function (x) { return { student_id: x }; });
    d.ry_reports = [{ sid: 'u2', d: today, home_at: today + 'T00:46:00Z' }];
    d.ry_aways = [{ sid: 'u4', from: today, until: add(today, 2), place: 'home', note: null }];
    // ko39: 今朝の起床（u1 はまだ・u5 は起床の報告なし）とこの6日の記録
    d.ry_wakes = [{ sid: 'u2', d: today, woke_at: add(today, -1) + 'T21:41:00Z', tries: 1 }, { sid: 'u3', d: today, woke_at: add(today, -1) + 'T23:12:00Z', tries: 3 }];
    for (var wi = 1; wi <= 6; wi++) { if (wi === 4) continue; d.ry_wakes.push({ sid: 'u1', d: add(today, -wi), woke_at: add(today, -wi - 1) + 'T21:' + (30 + wi * 4) + ':00Z', tries: 1 }); d.ry_reports.push({ sid: 'u1', d: add(today, -wi), home_at: add(today, -wi) + 'T12:' + (40 + wi) + ':00Z' }); }
    d.kosotsu_contacts.push({ id: uid(), student_id: 'u3', contact_date: add(today, 2), kind: 'late', at_time: '10:30', reason: '通院のため', sender: 'parent', created_at: today + 'T01:00:00Z', seen_at: null });
    [3, 4, 5].forEach(function (k) { d.kosotsu_contacts.push({ id: uid(), student_id: 'u1', contact_date: add(today, k), kind: 'absent', at_time: null, reason: '家族の用事で帰省', sender: 'parent', created_at: today + 'T02:00:00Z', seen_at: null, batch_id: 'demo-batch-1' }); });
    d.ry_set = { enabled: true, cutoff: '22:00', wake: '08:00' }; d.ry_mails = [{ id: 'st1', tanto: true, mail: 'demo@example.com' }];

    // 学習計画
    var mon = today.slice(0, 7) + '-01';
    d.kp_plans = [{ id: 'kp1', student_id: 'u1', month: mon, is_published: true, interview_date: add(today, -14), made_by_name: '見本 先生', talk_note: '英単語は毎朝のテストで9割をめざす。数学は計算をていねいに。', goals: { '英語': { mark: '150' }, '数学': { mark: '140' }, '国語': { mark: '130' }, '理科': { mark: '130' }, '情報': { mark: '60' } }, ratio: {}, created_at: add(today, -14) + 'T08:00:00Z' }];
    d.kp_plan_items = [
      { id: 'ki1', plan_id: 'kp1', subject: '英語', material: 'fit単語', how: '朝テストの範囲を前の日に1周', due_date: add(today, 7), amount: '毎日100語', sort_order: 1 },
      { id: 'ki2', plan_id: 'kp1', subject: '数学', material: '共テ対策問題集 ⅠA', how: '1日2題・まちがえた所はノートに', due_date: add(today, 10), amount: '40題', sort_order: 2 },
      { id: 'ki3', plan_id: 'kp1', subject: '国語', material: '古文単語（fit古単）', how: '「じぶんで練習」で50語ずつ', due_date: add(today, 5), amount: '200語', sort_order: 3 }];
    d.kp_reports = [];   // ko40: 週ごとの記録（u1 は今週まだ）
    [[14, 70, 40, 100, ''], [7, 100, 40, 70, '数列の例題に時間がかかった']].forEach(function (w, i) { ['ki1', 'ki2', 'ki3'].forEach(function (k, n) { d.kp_reports.push({ id: 'kr' + i + n, plan_id: 'kp1', item_id: k, student_id: 'u1', progress: w[n + 1], comment: n === 0 ? w[4] || null : null, created_at: add(today, -w[0]) + 'T12:00:00Z', checked_at: i ? null : add(today, -13) + 'T03:00:00Z', checked_by_name: i ? null : '見本 先生', reply: !i && n === 0 ? 'この調子でいきましょう' : null }); }); });
    d.pk = { show: true, start: today.slice(0, 7) + '-01' }; d.pk_add = [{ id: 'p1', sid: 'u1', d: add(today, -5), kind: 'homework', by_name: '見本 先生' }, { id: 'p2', sid: 'u3', d: add(today, -2), kind: 'doze', by_name: '見本 先生' }];
    // ko41: 保護者の相談（pa1 は返事ずみ＝新しい相談を試せる。待っているのは別の保護者の1件）
    d.cs = { on: true, rows: [
      { id: 'cs1', student_id: 'u2', parent_id: 'pa2', parent_name: '見本の保護者', topic: 'course', want: 'call', body: '併願の私立をどこにするか、家で話がまとまりません。\n一度お話しできますか。平日は18時より後だと助かります。', created_at: add(today, -1) + 'T10:20:00Z', reply: null, done_by: null, done_at: null },
      { id: 'cs2', student_id: 'u1', parent_id: 'pa1', parent_name: '見本 太郎さんの保護者', topic: 'study', want: 'app', body: '家ではあまり勉強の話をしません。f i t ではどんな様子でしょうか。', created_at: add(today, -6) + 'T11:05:00Z', reply: '毎日、朝から自習室で勉強しています。数学の計算が前より正確になってきました。\n次の面談でも、くわしくお話しします。', done_by: '見本 先生', done_at: add(today, -5) + 'T05:30:00Z' }] };
    d.kp_templates = [{ id: 't1', name: '共テ直前（理系）', items: [] }]; d.kp_settings = [];
    // ko30: プロフィール（u1 は紙から f i t が入れた見本・u2 の家は「本人からでもよい」）
    d.kp_student_info = [{ student_id: 'u1', section: 'exam', data: { choices: [{ kind: '国公立', rank: 1, univ: '見本大学', faculty: '工学部', dept: '機械工学科' }, { kind: '国公立', rank: 2, univ: '見本県立大学', faculty: '工学部', dept: null }], safety: '見本私立大学 理工学部（共テ利用）', required_subjects: ['英語', '数学ⅠA', '数学ⅡBC', '物理', '化学', '国語'], last_year: [{ univ: '見本大学', faculty: '工学部', dept: '機械工学科', result: '不合格' }, { univ: '見本私立大学', faculty: '理工学部', dept: null, result: '合格' }], kyotsu: { items: [], total: null, total_max: null } }, filled_on: add(today, -20), updated_at: add(today, -20) + 'T03:00:00Z', updated_by: '見本 先生' }, { student_id: 'u1', section: 'person', data: { kana: 'みほん たろう', birthday: '2007-05-03', high_school: '見本高校', hobby: 'サッカー観戦' }, filled_on: add(today, -20), updated_at: add(today, -20) + 'T03:00:00Z', updated_by: '見本 先生' }];
    d.kosotsu_family_profile = [{ student_id: 'u2', phone_model: 'iPhone 13', phone_color: '白', phone_case: '黒い手帳型', phone_photo: null, parent_tel: '090-0000-0000', tel_note: '平日の昼は母', contact_from: 'either', filled_by: 'parent', updated_at: add(today, -3) + 'T10:00:00Z', updated_by: '保護者' }];

    // 模試・自己採点
    // 模試（ko33デモ）：高卒生6人 × 1年分7回。大学も数字も架空。成績表と同じ形（成績・設問別・志望校・マーク・推移）で全部入れる
    seedMoshi(d);
    d.kosotsu_selfscores = [];
    [['u1', [72, 74, 61, 55, 135, 64, 60, 70, 78]], ['u2', [80, 72, 70, 66, 140, 71, 66, 75, 82]]].forEach(function (x) {
      [['リーディング', 100], ['リスニング', 100], ['数学ⅠA', 100], ['数学ⅡBC', 100], ['国語', 200], ['物理', 100], ['化学', 100], ['地理総合，地理探究', 100], ['情報Ⅰ', 100]].forEach(function (s2, k) { d.kosotsu_selfscores.push({ id: uid(), student_id: x[0], exam_year: 2027, subject: s2[0], score: x[1][k], max_score: s2[1], entered_by: 'student', updated_at: today + 'T03:00:00Z' }); });
    });
    d.kosotsu_report_rounds = [{ id: 'rd1', school_year: 2026, name: '12月の報告', until_date: null, created_at: add(today, -10) }];
    d.kosotsu_report_comments = [{ id: 'c1', round_id: 'rd1', student_id: 'u1', done: true, life_now: '毎日9時前に入室できています。', life_plan: 'この調子で。', study_now: '英単語の点が安定してきました。', study_plan: '数学の計算を毎日。' }];
    d.student_interviews = [
      { id: 'iv1', student_id: 'u1', interview_date: add(today, -14), interviewer: 's1', note: '英単語は朝テストで9割に近づいてきた。数学の計算ミスが多いので、毎日の計算テストを大事にする。生活リズムはよい。', student_note: '数学は計算をていねいに。英単語はこの調子で。', share_to_parent: true, current_worry: '数学の点が安定しない', career: '見本大学 工学部（前期）が第1志望', study_advice: '共テ対策問題集ⅠAを1日2題、間違えた所はノートに', small_goal: '次の模試で数学ⅠA 60点', created_at: add(today, -14) + 'T08:00:00Z' },
      { id: 'iv2', student_id: 'u1', interview_date: add(today, -45), interviewer: 's2', note: '入塾後はじめての面談。朝の入室は毎日できている。英語の長文に時間がかかる。', student_note: null, share_to_parent: false, current_worry: '長文を読むのが遅い', career: '理系・国公立', study_advice: '毎日1題、時間を計って長文', small_goal: '朝テスト 毎回40点以上', created_at: add(today, -45) + 'T08:00:00Z' },
      { id: 'iv3', student_id: 'u2', interview_date: add(today, -10), interviewer: 's1', note: '模試の判定が上がってきた。体調に気をつける。', student_note: null, share_to_parent: false, current_worry: '', career: '見本県立大学', study_advice: '', small_goal: '', created_at: add(today, -10) + 'T08:00:00Z' }];
    d.kosotsu_report_letters = []; d.kosotsu_report_mails = []; d.kosotsu_parent_emails = [];

    // 朝テスト
    d.eitango_books = [{ id: FB, name: 'fit単語', owner_type: 'shared', is_active: true, sort_order: 0, created_at: '2026-12-22' }];
    d.asa_sets = [{ id: SET_K, name: 'fit漢字 書き取り', subject: 'kanji', note: null, is_active: true, sort_order: 1, created_at: '2026-12-19' }, { id: SET_B, name: 'fit古単', subject: 'kobun', note: null, is_active: true, sort_order: 2, created_at: '2026-12-22' }, { id: SET_E, name: 'fit英文法', subject: '英語', note: null, is_active: true, sort_order: 3, created_at: '2026-12-24' }];
    d.asa_groups = [{ id: G1, name: '基本組', book_id: FB, start_no: 432, sort_order: 1, is_active: true }, { id: G2, name: '1900組', book_id: FB, start_no: 866, sort_order: 2, is_active: true }];
    d.asa_group_members = [{ student_id: 'u1', group_id: G1 }, { student_id: 'u3', group_id: G1 }, { student_id: 'u5', group_id: G1 }, { student_id: 'u2', group_id: G2 }, { student_id: 'u4', group_id: G2 }, { student_id: 'u6', group_id: G2 }];
    d.asa_assignments = []; d.asa_memory = []; d.asa_deliveries = []; d.asa_results = [];

    var groups = { };
    groups[G1] = { mem: ['u1', 'u3', 'u5'], no: 432, lv: { u1: 0.86, u3: 0.74, u5: 0.8 } };
    groups[G2] = { mem: ['u2', 'u4', 'u6'], no: 866, lv: { u2: 0.93, u4: 0.88, u6: 0.82 } };
    // レベル判定（28日前）
    var pd = add(today, -28);
    var place = { id: 'dplace', test_date: pd, start_time: '09:30', end_time: '10:00', subject: 'eitango', book_id: FB, q_type: 'en2ja', range_lo: 432, range_hi: 865, num_q: 50, time_limit_sec: 300, pass_score: null, placement: true, mode: 'app', is_trial: false, target_ids: [], created_at: pd + 'T00:00:00Z' };
    d.asa_deliveries.push(place);
    [['u1', 38], ['u2', 47], ['u3', 33], ['u4', 46], ['u5', 40], ['u6', 45]].forEach(function (x) { d.asa_results.push({ id: uid(), delivery_id: 'dplace', student_id: x[0], score: x[1], total: 50, passed: null, started_at: pd + 'T00:30:00Z', finished_at: pd + 'T00:35:00Z', duration_sec: 280, wrong: [] }); });
    var kk = 1, ck = 0;
    for (var j = -27; j <= 0; j++) {
      var dd = add(today, j), w2 = wd(dd); if (w2 === 5) continue;
      var isToday = j === 0;
      var st = isToday ? '00:00' : '09:30', en = isToday ? '23:59' : '10:00';
      Object.keys(groups).forEach(function (gid) {
        var g = groups[gid]; var lo = g.no, hi = g.no + 99; g.no += 100; if (gid === G1 && g.no > 865) g.no = 432; if (gid === G2 && g.no > 2765) g.no = 866;
        var id = uid();
        d.asa_deliveries.push({ id: id, test_date: dd, start_time: st, end_time: en, subject: 'eitango', book_id: FB, q_type: 'en2ja', range_lo: lo, range_hi: hi, num_q: 50, time_limit_sec: 300, pass_score: 45, mode: w2 === 0 ? 'paper' : 'app', is_trial: false, group_id: gid, target_ids: g.mem.slice(), plan_id: null, created_at: dd + 'T00:00:00Z' });
        if (isToday) return;
        g.mem.forEach(function (sid) {
          if (rnd() < 0.07) return;
          if (sid === 'u1' && j >= -2) return;   // 見本：太郎は前の日の単語テストをまだ受けていない（あとから受ける）
          var base = g.lv[sid] + (j + 27) * 0.002, sc = Math.max(20, Math.min(50, Math.round(50 * (base + (rnd() - 0.5) * 0.14))));
          d.asa_results.push({ id: uid(), delivery_id: id, student_id: sid, score: sc, total: 50, passed: sc >= 45, started_at: dd + 'T00:30:00Z', finished_at: dd + 'T00:35:00Z', duration_sec: ri(200, 300), wrong: { _fill: [lo, hi, 50 - sc] } });
        });
      });
      if (w2 === 2 || w2 === 4 || isToday) {
        var cid = uid(), items = []; for (var q = 0; q < 20; q++) items.push(q < 10 ? { op: '+', a: ri(1000, 9999), b: ri(1000, 9999) } : { op: '×', a: ri(100, 999), b: ri(10, 99) });
        d.asa_deliveries.push({ id: cid, test_date: dd, start_time: st, end_time: en, subject: 'calc', num_q: 20, calc_answer: 'self', calc_spec: [{ op: '+', d1: 4, d2: 4, n: 10 }, { op: '×', d1: 3, d2: 2, n: 10 }], calc_items: items, time_limit_sec: 150, pass_score: 16, mode: 'app', is_trial: false, target_ids: null, created_at: dd + 'T00:00:00Z' });
        if (!isToday) ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].forEach(function (sid, x) { if (rnd() < 0.08) return; var sc = Math.max(8, Math.min(20, 13 + x % 3 + ck % 4 + ri(-2, 2))); d.asa_results.push({ id: uid(), delivery_id: cid, student_id: sid, score: sc, total: 20, passed: sc >= 16, started_at: dd + 'T00:20:00Z', finished_at: dd + 'T00:23:00Z', solve_sec: ri(110, 150), wrong: [], paper_check: ck % 3 === 0 && x === 0 ? 'ok' : null }); });
        ck++;
      }
      if (isToday) d.asa_deliveries.push({ id: uid(), test_date: dd, start_time: st, end_time: en, subject: 'set', set_id: SET_E, q_type: 'en2ja', range_lo: 1, range_hi: 20, num_q: 20, n_choices: 5, time_limit_sec: 480, pass_score: 16, mode: 'app', is_trial: false, target_ids: null, plan_id: null, created_at: dd + 'T00:00:00Z' });
      if (w2 === 3) {
        var kid = uid(), klo = kk, khi = kk + 19; kk += 20;
        d.asa_deliveries.push({ id: kid, test_date: dd, start_time: st, end_time: en, subject: 'set', set_id: SET_K, q_type: 'self', range_lo: klo, range_hi: khi, num_q: 20, time_limit_sec: 480, pass_score: 16, mode: 'app', is_trial: false, target_ids: null, plan_id: null, created_at: dd + 'T00:00:00Z' });
        if (!isToday) ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].forEach(function (sid) { if (rnd() < 0.08) return; var sc = ri(12, 20); d.asa_results.push({ id: uid(), delivery_id: kid, student_id: sid, score: sc, total: 20, passed: sc >= 16, started_at: dd + 'T00:20:00Z', finished_at: dd + 'T00:28:00Z', wrong: [] }); });
      }
    }
    // 曜日の表（金曜は休み）
    d.asa_week_plan = []; var so = 0;
    [1, 2, 3, 4, 6, 0].forEach(function (wday) {
      Object.keys(groups).forEach(function (gid) { d.asa_week_plan.push({ id: uid(), weekday: wday, sort_order: ++so, group_id: gid, template: { subject: 'eitango', book_id: FB, q_type: 'en2ja', num_q: 50, time_limit_sec: 300, pass_score: 45, mode: wday === 0 ? 'paper' : 'app', start_time: '09:30', end_time: '10:00', n_choices: 5 }, next_lo: groups[gid].no, step: 100, is_active: true, last_date: today, created_at: '2026-12-22' }); });
      if (wday === 2 || wday === 4) d.asa_week_plan.push({ id: uid(), weekday: wday, sort_order: ++so, group_id: null, template: { subject: 'calc', num_q: 20, calc_answer: 'self', calc_spec: [{ op: '+', d1: 4, d2: 4, n: 10 }, { op: '×', d1: 3, d2: 2, n: 10 }], time_limit_sec: 150, pass_score: 16, mode: 'app', start_time: '09:30', end_time: '10:00' }, next_lo: null, step: null, is_active: true, last_date: today, created_at: '2026-12-22' });
      if (wday === 3) d.asa_week_plan.push({ id: uid(), weekday: wday, sort_order: ++so, group_id: null, template: { subject: 'set', set_id: SET_K, q_type: 'self', num_q: 20, time_limit_sec: 480, pass_score: 16, mode: 'app', start_time: '09:30', end_time: '10:00' }, next_lo: kk, step: 20, is_active: true, last_date: today, created_at: '2026-12-22' });
    });
    // 再テスト（3日前の基本組で届かなかった人）
    var three = d.asa_deliveries.filter(function (x) { return x.group_id === G1 && x.test_date <= add(today, -3) && x.test_date >= add(today, -6); })[0];
    if (three) {
      var low = d.asa_results.filter(function (r) { return r.delivery_id === three.id && r.score < 45; }).map(function (r) { return r.student_id; });
      if (low.length) d.asa_deliveries.push(Object.assign({}, three, { id: 'dretest', retest_of: three.id, start_time: '17:00', end_time: '21:30', target_ids: low, plan_id: null, mode: 'app' }));
    }
    return d;
  }

  // 間違えた単語を、本の言葉で埋める（words.json を読んでから）
  function fillWrong() {
    if (!W.words.length) return;
    db.asa_results.forEach(function (r) {
      if (!r.wrong || !r.wrong._fill) return;
      var f = r.wrong._fill, out = [], seen = {};
      for (var i = 0; i < f[2] && i < 30; i++) { var no = f[0] + Math.floor(rnd() * (f[1] - f[0] + 1)); if (seen[no]) continue; seen[no] = 1; var w = ITEM['w' + no]; if (!w) continue; out.push({ id: w.id, no: no, en: w.en, ja: w.ja, dir: 'en2ja', ans: '' }); }
      r.wrong = out;
      if (r.finished_at.slice(0, 10) < add(today, -6) && rnd() < 0.85) out.forEach(function (w) { if (rnd() < 0.85) db.asa_memory.push({ id: uid(), student_id: r.student_id, item_id: w.id, level: 4, right_count: 4, wrong_count: 1, last_at: add(today, -1) + 'T10:00:00Z', due_at: add(today, 6) + 'T10:00:00Z' }); });
    });
    db._wrongFilled = true; save();
  }

  // ---- REST のまね
  function val(v) { return v; }
  function cmp(a, b) { if (typeof a === 'number' && !isNaN(+b)) return a - (+b); a = String(a); return a < b ? -1 : a > b ? 1 : 0; }
  function test(r, k, v) {
    var neg = false; if (v.indexOf('not.') === 0) { neg = true; v = v.slice(4); }
    var x = r[k], ok, mm;
    if ((mm = /^eq\.(.*)$/.exec(v))) ok = x != null && String(x) === decodeURIComponent(mm[1]);
    else if ((mm = /^neq\.(.*)$/.exec(v))) ok = x == null || String(x) !== decodeURIComponent(mm[1]);
    else if ((mm = /^in\.\((.*)\)$/.exec(v))) { var a = mm[1].split(',').map(function (s) { return decodeURIComponent(s.replace(/^"|"$/g, '')); }); ok = x != null && a.indexOf(String(x)) >= 0; }
    else if ((mm = /^gte\.(.*)$/.exec(v))) ok = x != null && cmp(x, mm[1]) >= 0;
    else if ((mm = /^gt\.(.*)$/.exec(v))) ok = x != null && cmp(x, mm[1]) > 0;
    else if ((mm = /^lte\.(.*)$/.exec(v))) ok = x != null && cmp(x, mm[1]) <= 0;
    else if ((mm = /^lt\.(.*)$/.exec(v))) ok = x != null && cmp(x, mm[1]) < 0;
    else if (v === 'is.null') ok = x == null;
    else if (v === 'is.true') ok = x === true;
    else if (v === 'is.false') ok = x === false;
    else if ((mm = /^i?like\.(.*)$/.exec(v))) { var re = new RegExp('^' + decodeURIComponent(mm[1]).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$', 'i'); ok = x != null && re.test(String(x)); }
    else if ((mm = /^cs\.\{(.*)\}$/.exec(v))) ok = Array.isArray(x) && mm[1].split(',').every(function (s) { return x.indexOf(s) >= 0; });
    else ok = true;
    return neg ? !ok : ok;
  }
  function splitTop(s) { var out = [], dep = 0, cur = ''; for (var i = 0; i < s.length; i++) { var c = s[i]; if (c === '(') dep++; if (c === ')') dep--; if (c === ',' && dep === 0) { out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; }
  function orTest(r, expr) {   // "a.gte.x,and(b.is.null,c.gte.y)"
    return splitTop(expr).some(function (p) {
      var mm = /^and\((.*)\)$/.exec(p); if (mm) return splitTop(mm[1]).every(function (q) { return one(r, q); });
      return one(r, p);
    });
    function one(r, q) { var i = q.indexOf('.'); return test(r, q.slice(0, i), q.slice(i + 1)); }
  }
  var SKIP = { select: 1, order: 1, limit: 1, offset: 1, on_conflict: 1, columns: 1 };
  function filt(rows, qs) {
    qs.forEach(function (p) {
      var k = p[0], v = p[1]; if (SKIP[k]) return;
      if (k === 'or') { var e = v.replace(/^\(|\)$/g, ''); rows = rows.filter(function (r) { return orTest(r, e); }); return; }
      if (k === 'and') { var e2 = v.replace(/^\(|\)$/g, ''); rows = rows.filter(function (r) { return splitTop(e2).every(function (q) { var i = q.indexOf('.'); return test(r, q.slice(0, i), q.slice(i + 1)); }); }); return; }
      rows = rows.filter(function (r) { return test(r, k, v); });
    });
    return rows;
  }
  function order(rows, o) {
    if (!o) return rows;
    var keys = o.split(',').map(function (s) { var a = s.split('.'); return { k: a[0], desc: a.indexOf('desc') > 0 }; });
    return rows.slice().sort(function (a, b) {
      for (var i = 0; i < keys.length; i++) { var k = keys[i].k, x = a[k], y = b[k]; if (x == y) continue; if (x == null) return 1; if (y == null) return -1; var c = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x) < String(y) ? -1 : 1; return keys[i].desc ? -c : c; }
      return 0;
    });
  }
  function project(rows, sel, table) {
    if (!sel || sel === '*') return rows.map(function (r) { return Object.assign({}, r); });
    var parts = splitTop(sel), plain = [], emb = [];
    parts.forEach(function (p) { var mm = /^([a-z_]+)\((.*)\)$/.exec(p); if (mm) emb.push(mm); else plain.push(p); });
    return rows.map(function (r) {
      var o = {};
      if (plain.indexOf('*') >= 0) Object.assign(o, r); else plain.forEach(function (c) { var al = /^(\w+):(.+)$/.exec(c), path = (al ? al[2] : c).split('->'), v = path.reduce(function (a, k) { return a == null ? null : a[k]; }, r); o[al ? al[1] : path[path.length - 1]] = v === undefined ? null : v; });
      emb.forEach(function (e) { var t = e[1], fk = table.replace(/s$/, '') + '_id'; if (table === 'kp_reports') { var pk = t === 'kp_plans' ? r.plan_id : r.item_id; o[t] = (db[t] || []).filter(function (x) { return x.id === pk; })[0] || null; if (t === 'kp_plans' && o[t]) o[t] = project([o[t]], e[2], t)[0]; return; } if (table === 'kp_plans') fk = 'plan_id'; if (t === 'kp_plan_notes') { o[t] = (db[t] || []).filter(function (x) { return x.plan_id === r.id; })[0] || null; return; } o[t] = (db[t] || []).filter(function (x) { return x[fk] === r.id; }); });
      return o;
    });
  }
  function J(body, status, headers) { return new Response(body === undefined ? '' : JSON.stringify(body), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}) }); }
  function getHeader(init, input, name) { try { var h = new Headers((init && init.headers) || (input && typeof input !== 'string' ? input.headers : undefined)); return h.get(name); } catch (e) { return null; } }

  // ---- RPC
  function me() { return ROLES[role]; }
  var PEND = {};
  function delivery(id) { return db.asa_deliveries.filter(function (x) { return x.id === id; })[0]; }
  function whoKey() { var r = me(); return r[0] === 'student' ? { student_id: r[1] } : { staff_id: 's1' }; }
  function myRes(did) { var w = whoKey(); return db.asa_results.filter(function (r) { return r.delivery_id === did && (w.student_id ? r.student_id === w.student_id : r.staff_id === w.staff_id) && r.finished_at; })[0]; }
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  function calcAns(q) { var a = +q.a, b = +q.b; return q.op === '+' ? a + b : q.op === '-' ? a - b : q.op === '×' ? a * b : Math.round(a / b); }
  // ko35: 寮生の帰宅（SQL ry1 のまね。デモの1日は0時で切りかわる）
  function ryRow(sid, d) {
    var ci = db.checkins.filter(function (c) { return c.student_id === sid && c.checkin_date === d; }), l = ci[ci.length - 1];
    var r = db.ry_reports.filter(function (x) { return x.sid === sid && x.d === d; })[0] || {}, a = db.ry_aways.filter(function (x) { return x.sid === sid && x.from <= d && x.until > d; })[0];
    return { student_id: sid, name: db.students.filter(function (s) { return s.id === sid; })[0].name, in_at: ci[0] ? ci[0].created_at : null, out_at: l ? l.checkout_time : null, home_at: r.home_at || null, confirmed_at: r.confirmed_at || null, confirmed_by: r.confirmed_by || null, memo: r.memo || null,
      away_place: a ? a.place : null, away_note: a ? a.note : null, away_until: a ? a.until : null, state: r.home_at ? 'home' : r.confirmed_at ? 'confirmed' : a ? 'away' : ci.length ? 'missing' : 'off' };
  }
  function pkSum(r) { return r.reduce(function (a, x) { return a + x.points; }, 0); }
  function pkRows(sid) {
    var days = {}, out = []; db.checkins.forEach(function (c) { if (c.student_id === sid && c.checkin_date >= db.pk.start && !days[c.checkin_date]) days[c.checkin_date] = c; });
    Object.keys(days).forEach(function (d) { if (new Date(d + 'T00:00:00Z').getUTCDay() === 5) return; var t = new Date(new Date(days[d].created_at).getTime() + 9 * 3600e3).toISOString().slice(11, 16), told = db.kosotsu_contacts.some(function (k) { return k.student_id === sid && k.contact_date === d && k.sender !== 'student'; }); if (t <= '09:00') out.push({ d: d, kind: 'intime', points: 1, memo: t + ' 入室' }); else if (!told) out.push({ d: d, kind: 'late', points: -1, memo: t + ' 入室' }); });
    db.pk_add.forEach(function (x) { if (x.sid === sid && x.d >= db.pk.start) out.push({ id: x.id, d: x.d, kind: x.kind, points: -1, memo: null, by_name: x.by_name }); });
    return out.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
  }
  function ryWk(sid, d, mk) { var w = db.ry_wakes.filter(function (x) { return x.sid === sid && x.d === d; })[0]; if (!w && mk) { w = { sid: sid, d: d, tries: 0 }; db.ry_wakes.push(w); } return w || {}; }
  function ryWakeRow(sid, d) {
    var w = ryWk(sid, d), r = ryRow(sid, d), aw = db.ry_aways.some(function (x) { return x.sid === sid && x.from < d && x.until >= d; });
    return { student_id: sid, name: r.name, woke_at: w.woke_at || null, tries: w.tries || 0, in_at: r.in_at, state: w.woke_at ? 'up' : sid === 'u1' && d === today ? 'missing' /* 見本：まだの人 */ : db.kosotsu_contacts.some(function (c) { return c.student_id === sid && c.contact_date === d && c.kind === 'absent' && !c.canceled_at; }) ? 'off' : r.in_at ? 'came' : aw ? 'away' : 'missing' };
  }
  function ryWakeMe(sid) {
    if (!db.kosotsu_dorm_members.some(function (m) { return m.student_id === sid; })) return { dorm: false };
    var x = ryWakeRow(sid, today), days = [];
    for (var i = 0; i < 7; i++) { var d = add(today, -i), r = ryRow(sid, d); days.push({ d: d, woke_at: ryWk(sid, d).woke_at || null, home_at: r.home_at, confirmed_at: r.confirmed_at, away: r.state === 'away' }); }
    return { dorm: true, woke_at: x.woke_at, state: x.state, date: today, cutoff: db.ry_set.wake, can: true, over: false, days: days };
  }
  function ryRep(sid, d) { var r = db.ry_reports.filter(function (x) { return x.sid === sid && x.d === d; })[0]; if (!r) { r = { sid: sid, d: d }; db.ry_reports.push(r); } return r; }
  function ryOver(d) { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16) >= d + 'T' + db.ry_set.cutoff; }
  function ryMe(sid) { if (!db.kosotsu_dorm_members.some(function (m) { return m.student_id === sid; })) return { dorm: false }; return Object.assign(ryRow(sid, today), { dorm: true, date: today, cutoff: db.ry_set.cutoff, over: ryOver(today) }); }
  function ryOff(sid) { db.ry_aways = db.ry_aways.filter(function (a) { return a.sid !== sid; }); }
  var RPC = {
    ry_me: function (a) { return ryMe(a.p_sid); },
    ry_report: function () { var s = me()[1], r = ryRep(s, today); r.home_at = r.home_at || nowIso(); ryOff(s); return ryMe(s); },
    ry_report_undo: function () { ryRep(me()[1], today).home_at = null; return ryMe(me()[1]); },
    ry_away: function (a) { if (a.p_until <= today) throw 'bad date'; ryOff(a.p_sid); db.ry_aways.push({ sid: a.p_sid, from: today, until: a.p_until, place: a.p_place, note: a.p_note }); return ryMe(a.p_sid); },
    ry_away_cancel: function (a) { ryOff(a.p_sid); return ryMe(a.p_sid); },
    ry_list: function (a) { var d = a.p_date || today; return { date: d, today: today, cutoff: db.ry_set.cutoff, enabled: db.ry_set.enabled, over: ryOver(d), check: null, rows: db.kosotsu_dorm_members.map(function (m) { return ryRow(m.student_id, d); }) }; },
    ry_confirm: function (a) { var r = ryRep(a.p_sid, a.p_date); r.confirmed_at = a.p_on ? nowIso() : null; r.confirmed_by = a.p_on ? '見本 先生' : null; r.memo = a.p_memo || null; return null; },
    ry_set_member: function (a) { db.kosotsu_dorm_members = db.kosotsu_dorm_members.filter(function (m) { return m.student_id !== a.p_sid; }); if (a.p_on) db.kosotsu_dorm_members.push({ student_id: a.p_sid }); return null; },
    ry_receivers: function () { return { mine: (db.ry_mails.filter(function (m) { return m.id === 'st1'; })[0] || {}).mail || null, admin: true, staff: db.staff.map(function (s) { var m = db.ry_mails.filter(function (x) { return x.id === s.id; })[0] || {}; return { id: s.id, name: s.name, tanto: !!m.tanto, mail: !!m.mail, homeroom: db.kosotsu_homeroom.some(function (h) { return h.staff_id === s.id; }) }; }) }; },
    ry_my_mail: function (a) { var m = db.ry_mails.filter(function (x) { return x.id === 'st1'; })[0]; if (!m) db.ry_mails.push(m = { id: 'st1' }); m.mail = a.p_email; return null; },
    ry_set_tanto: function (a) { var m = db.ry_mails.filter(function (x) { return x.id === a.p_staff; })[0]; if (!m) db.ry_mails.push(m = { id: a.p_staff }); m.tanto = a.p_on; return null; },
    ry_set_settings: function (a) { db.ry_set = Object.assign(db.ry_set, { enabled: a.p_enabled, cutoff: a.p_cutoff }); return null; },
    // ko39: 起床（SQL ry2 のまね。デモでは時間に関係なく押せる）
    // ko40: ポイント（SQL pk1 のまね）
    pk_me: function () { var r = pkRows(me()[1]); return db.pk.show ? { show: true, start: db.pk.start, total: pkSum(r), month: pkSum(r), rows: r } : { show: false }; },
    pk_list: function () { return { admin: true, show: db.pk.show, start: db.pk.start, rows: db.students.map(function (s) { var r = pkRows(s.id), n = function (k) { return r.filter(function (x) { return x.kind === k; }).length; }; return { id: s.id, name: s.name, total: pkSum(r), month: pkSum(r), intime: n('intime'), late: n('late'), doze: n('doze'), homework: n('homework') }; }) }; },
    pk_one: function (a) { return pkRows(a.p_sid); },
    pk_add: function (a) { if (a.p_date > today || a.p_date < db.pk.start) throw 'bad date'; var id = uid(); db.pk_add.push({ id: id, sid: a.p_sid, d: a.p_date, kind: a.p_kind, by_name: '見本 先生' }); return id; },
    pk_cancel: function (a) { db.pk_add = db.pk_add.filter(function (x) { return x.id !== a.p_id; }); return null; },
    pk_set: function (a) { db.pk = { show: a.p_show, start: a.p_start }; return null; },
    // ko41: 保護者の相談（SQL md1 の③のまね）
    cs_me: function (a) { var p = me()[1]; if (me()[0] !== 'parent' || !db.parent_students.some(function (x) { return x.parent_id === p && x.student_id === a.p_sid; })) throw 'not allowed'; return { on: db.cs.on, rows: db.cs.rows.filter(function (x) { return x.student_id === a.p_sid && x.parent_id === p; }).sort(function (x, y) { return x.created_at < y.created_at ? 1 : -1; }).map(function (x) { return { id: x.id, topic: x.topic, want: x.want, body: x.body, created_at: x.created_at, reply: x.reply, done_by: x.done_by, done_at: x.done_at }; }) }; },
    cs_add: function (a) { var p = me()[1], b = String(a.p_body || '').trim(); RPC.cs_me(a); if (!db.cs.on) throw 'consult off'; if (db.cs.rows.some(function (x) { return x.student_id === a.p_sid && x.parent_id === p && !x.done_at; })) throw 'waiting'; if (!b || b.length > 600) throw 'violates check constraint'; db.cs.rows.push({ id: uid(), student_id: a.p_sid, parent_id: p, parent_name: db.parent_accounts.filter(function (x) { return x.id === p; })[0].name, topic: a.p_topic, want: a.p_want, body: b, created_at: nowIso(), reply: null, done_by: null, done_at: null }); return null; },
    cs_list: function () { if (me()[0] !== 'staff') throw 'staff only'; return { on: db.cs.on, admin: true, rows: db.cs.rows.map(function (x) { var o = Object.assign({ name: db.students.filter(function (s) { return s.id === x.student_id; })[0].name }, x); delete o.parent_id; return o; }).sort(function (x, y) { return !x.done_at !== !y.done_at ? (x.done_at ? 1 : -1) : !x.done_at ? (x.created_at < y.created_at ? -1 : 1) : (x.created_at < y.created_at ? 1 : -1); }) }; },
    cs_done: function (a) { if (me()[0] !== 'staff') throw 'not allowed'; var x = db.cs.rows.filter(function (r) { return r.id === a.p_id; })[0]; if (!x) throw 'not allowed'; if (x.done_at) throw 'already done'; x.reply = String(a.p_reply || '').trim() || null; x.done_at = nowIso(); x.done_by = '見本 先生'; return null; },
    cs_set: function (a) { if (me()[0] !== 'staff') throw 'admin only'; db.cs.on = !!a.p_on; return null; },
    ry_wake_me: function () { return ryWakeMe(me()[1]); },
    ry_wake_start: function () { var w = ryWk(me()[1], today, true); w.q = [0, 0, 0].map(function () { return 12 + Math.floor(Math.random() * 87); }); return { q: w.q }; },
    ry_wake_answer: function (a) { var w = ryWk(me()[1], today, true); if (!w.q) throw 'no question'; w.tries = (w.tries || 0) + 1; if (a.p_answer === w.q[0] + w.q[1] + w.q[2]) { w.woke_at = nowIso(); return { ok: true, me: ryWakeMe(me()[1]) }; } return { ok: false, q: RPC.ry_wake_start().q }; },
    ry_wake_list: function (a) { var d = a.p_date || today; return { date: d, today: today, cutoff: db.ry_set.wake, over: true, rows: db.kosotsu_dorm_members.map(function (m) { return ryWakeRow(m.student_id, d); }) }; },
    ry_set_wake: function (a) { if (!/^(0[5-9]|1[01]):[0-5]\d$/.test(a.p_cutoff)) throw 'bad time'; db.ry_set.wake = a.p_cutoff; return null; },
    kn_medit_sids: function () { return db.students.filter(function (s) { return /medit/i.test(s.school_detail || ''); }).map(function (s) { return s.id; }); },   // ko41（SQL md1 のまね）
    ry_checkin_notice: function () { return { on: !!db.ry_set.cn, live: false }; },
    ry_set_checkin_notice: function (a) { db.ry_set.cn = a.p_on; return null; },
    kn_contact_add_range: function (a) { var b = uid(), n = 0; for (var d = a.p_from; d <= a.p_to; d = add(d, 1)) { if (new Date(d + 'T00:00:00Z').getUTCDay() === 5 && RPC.kn_medit_sids().indexOf(a.p_sid) < 0) continue; n++; db.kosotsu_contacts.push({ id: uid(), student_id: a.p_sid, contact_date: d, kind: 'absent', at_time: null, reason: a.p_reason, sender: me()[0] === 'parent' ? 'parent' : 'student', created_at: nowIso(), batch_id: b }); } if (!n) throw 'no days'; return n; },
    fit_my_students: function () { var r = me(); if (r[0] === 'student') return db.students.filter(function (s) { return s.id === r[1]; }); if (r[0] === 'parent') { var ids = db.parent_students.filter(function (x) { return x.parent_id === r[1]; }).map(function (x) { return x.student_id; }); return db.students.filter(function (s) { return ids.indexOf(s.id) >= 0; }); } return []; },
    kn_my_kosotsu: function () { return RPC.fit_my_students(); },
    kw_parent_kids: function () { return RPC.fit_my_students(); },
    kp_staff_can: function () { return true; },
    kn_check_now: function () { return 0; },
    kn_off_dates: function () { return []; },   // SQL md2 のまね
    kn_deadline: function () { return '09:00'; },
    fit_touch_checkin: function () { return null; },
    fit_award_points: function () { return null; },
    kn_contact_add: function (a) { var id = uid(); db.kosotsu_contacts.push({ id: id, student_id: a.p_sid, contact_date: a.p_date, kind: a.p_kind, at_time: a.p_time || null, reason: a.p_reason, sender: me()[0] === 'parent' ? 'parent' : 'student', created_at: nowIso() }); return id; },
    kn_contact_cancel: function (a) { db.kosotsu_contacts = db.kosotsu_contacts.filter(function (x) { return x.id !== a.p_id; }); return null; },
    asa_calc_level: function () { return 4; },
    kr_mail_targets: function () { return []; },
    asa_review_stats: function (a) {
      return (a.p_sids || []).map(function (sid) {
        var gm = db.asa_group_members.filter(function (x) { return x.student_id === sid; })[0], g = gm && db.asa_groups.filter(function (x) { return x.id === gm.group_id; })[0];
        var last = db.asa_deliveries.filter(function (d) { return gm && d.group_id === gm.group_id && d.test_date <= today; }).sort(function (x, y) { return x.test_date < y.test_date ? 1 : -1; })[0];
        var since = add(today, -60), items = {};
        db.asa_results.forEach(function (r) { if (r.student_id !== sid || !r.finished_at || r.finished_at.slice(0, 10) < since || !Array.isArray(r.wrong)) return; r.wrong.forEach(function (w) { if (w && w.id) items[w.id] = r.finished_at; }); });
        var tot = 0, done = 0, due = 0, nowS = nowIso();
        Object.keys(items).forEach(function (id) { tot++; var m = db.asa_memory.filter(function (x) { return x.student_id === sid && x.item_id === id; })[0]; if (m && m.level >= 4 && m.last_at >= items[id]) done++; else if (!m || m.last_at < items[id] || (m.due_at && m.due_at <= nowS)) due++; });
        return { student_id: sid, group_name: g ? g.name : null, last_lo: last ? last.range_lo : null, last_hi: last ? last.range_hi : null, last_date: last ? last.test_date : null, rv_total: tot, rv_done: done, rv_due: due };
      });
    },
    asa_start: function (a) {
      var d = delivery(a.p_delivery); if (!d) throw 'not_found';
      var r = myRes(d.id); if (r) return { status: 'done', result: r };
      var w = whoKey();
      if (w.student_id && d.target_ids && d.target_ids.length && d.target_ids.indexOf(w.student_id) < 0) throw 'not_retest';
      var key = d.id + ':' + (w.student_id || w.staff_id), p = PEND[key];
      if (!p) { var qs = d.subject === 'calc' ? (d.calc_items || []) : (a.p_questions || []); p = PEND[key] = { questions: qs, started_at: nowIso() }; }
      return { status: 'started', questions: p.questions, started_at: p.started_at, now: nowIso(), time_limit_sec: d.time_limit_sec };
    },
    asa_finish: function (a) {
      var d = delivery(a.p_delivery); var w = whoKey(); var key = d.id + ':' + (w.student_id || w.staff_id), p = PEND[key] || { questions: [], started_at: nowIso() };
      var ans = a.p_answers || {}, score = 0, wrong = [], qs = p.questions;
      qs.forEach(function (q, i) {
        if (d.subject === 'calc') { var v = ans[i]; var ok = d.calc_answer === 'input' ? String(v) === String(calcAns(q)) : (v === true || v === 'true'); if (ok) score++; return; }
        var it = ITEM[q.id] || {}, v2 = ans[q.id], good;
        if (q.dir === 'self') good = v2 === 'true' || v2 === true;
        else if (q.dir === 'en2ja' || q.dir === 'input') good = norm(v2) === norm(it.ja) || (q.dir === 'input' && (it.alts || []).some(function (x) { return norm(x) === norm(v2); }));
        else good = norm(v2) === norm(it.en);
        if (good) score++; else if (d.subject !== 'calc') wrong.push({ id: q.id, no: it.no, en: it.en, ja: it.ja, dir: q.dir, ans: v2 == null ? '' : String(v2), explain: it.explain || null });
      });
      var total = qs.length, dur = Math.max(1, Math.round((Date.now() - new Date(p.started_at).getTime()) / 1000));
      var lt = (function () { var t = new Date(Date.now() + 9 * 3600e3).toISOString(); return t.slice(0, 10) > d.test_date || (t.slice(0, 10) === d.test_date && t.slice(11, 16) > String(d.end_time || '23:59').slice(0, 5)); })();
      var row = Object.assign({ id: uid(), taken_later: lt, delivery_id: d.id, score: score, total: total, passed: d.pass_score != null ? score >= d.pass_score : null, started_at: p.started_at, finished_at: nowIso(), duration_sec: dur, wrong: d.subject === 'calc' ? [] : wrong, solve_sec: ans.solve_sec || null }, w);
      db.asa_results.push(row); delete PEND[key]; save();
      return row;
    }
  };

  function kpMove() {   // SQL kp2 のまね：面談メモをスタッフだけの表へ
    db.kp_plan_notes = db.kp_plan_notes || [];
    (db.kp_plans || []).forEach(function (p) { if (!p.talk_note) return; var n = db.kp_plan_notes.filter(function (x) { return x.plan_id === p.id; })[0]; if (!n) db.kp_plan_notes.push(n = { plan_id: p.id, note: null }); n.note = !n.note || p.talk_note.indexOf(n.note) >= 0 ? p.talk_note : n.note.indexOf(p.talk_note) >= 0 ? n.note : n.note + '\n' + p.talk_note; p.talk_note = null; });
  }
  kpMove();
  var FILES = {};
  async function handle(url, init, input) {
    await wordsReady;
    var u = new URL(url), meth = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (u.pathname.indexOf('/auth/v1/') === 0) return J({ access_token: 'demo', refresh_token: 'demo', expires_in: 86400 * 30, expires_at: Math.floor(Date.now() / 1000) + 86400 * 30 });
    if (u.pathname.indexOf('/storage/v1/object/') === 0) {   // ko30: 写真は開いている間だけ（保存しない）
      var key = u.pathname.replace('/storage/v1/object/authenticated/', '').replace('/storage/v1/object/', '');
      if (meth === 'POST' || meth === 'PUT') { FILES[key] = init.body; return J({ Key: key }); }
      if (meth === 'DELETE') { delete FILES[key]; return J({}); }
      return FILES[key] ? new Response(FILES[key], { status: 200 }) : J({ message: 'not found' }, 404);
    }
    if (u.pathname.indexOf('/functions/v1/') === 0) return J({ ok: false, error: 'デモでは使えません（見本のデータだけで動いています）' }, 200);
    var body = init && init.body ? (function () { try { return JSON.parse(init.body); } catch (e) { return null; } })() : null;
    var mm = /^\/rest\/v1\/rpc\/([a-z_0-9]+)/.exec(u.pathname);
    if (mm) {
      var fn = RPC[mm[1]];
      if (!fn) return J(null);
      try { var out = fn(body || {}); save(); return J(out === undefined ? null : out); }
      catch (e) { return J({ message: String(e), code: 'P0001' }, 400); }
    }
    var t = u.pathname.split('/').pop(); var qs = []; u.searchParams.forEach(function (v, k) { qs.push([k, v]); });
    db[t] = db[t] || [];
    if (meth === 'GET' || meth === 'HEAD') {
      var rows = order(filt(db[t], qs), u.searchParams.get('order'));
      var off = +(u.searchParams.get('offset') || 0), lim = u.searchParams.get('limit');
      var rg = getHeader(init, input, 'Range'); if (rg) { var m2 = /(\d+)-(\d+)/.exec(rg); if (m2) { off = +m2[1]; lim = +m2[2] - +m2[1] + 1; } }
      rows = rows.slice(off, lim != null ? off + (+lim) : undefined);
      return J(project(rows, u.searchParams.get('select'), t), 200, { 'Content-Range': off + '-' + (off + rows.length - 1) + '/*' });
    }
    if (meth === 'POST') {
      var arr = Array.isArray(body) ? body : [body || {}];
      var ins = arr.map(function (x) { return Object.assign({ id: uid(), created_at: nowIso() }, x); });
      var oc = u.searchParams.get('on_conflict');
      var pref = getHeader(init, input, 'Prefer') || '';
      if (oc || /merge-duplicates/.test(pref)) {
        var ks = (oc || 'id').split(',');
        ins.forEach(function (x) { var i = -1; db[t].forEach(function (r, k) { if (ks.every(function (c) { return r[c] === x[c]; })) i = k; }); if (i >= 0) Object.assign(db[t][i], x); else db[t].push(x); });
      } else db[t].push.apply(db[t], ins);
      if (t === 'kp_plans') kpMove();
      save();
      return J(ins, 201);
    }
    if (meth === 'PATCH') { var hit = filt(db[t], qs); hit.forEach(function (r) { Object.assign(r, body || {}); }); if (t === 'kp_plans') kpMove(); save(); return J(hit, 200); }
    if (meth === 'DELETE') { var del = filt(db[t], qs); db[t] = db[t].filter(function (r) { return del.indexOf(r) < 0; }); save(); return J(del, 200); }
    return J(null);
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (url.indexOf(SB) === 0) return handle(url, init, typeof input === 'string' ? null : input);
    return realFetch(input, init);
  };

  // ---- デモの帯
  var ROLE_JP = { student: '生徒（見本 太郎）', parent: '保護者（見本 太郎さんの保護者）', staff: 'スタッフ（見本 先生）' };
  function bar() {
    if (document.getElementById('fit-demo-bar')) return;
    var b = document.createElement('div'); b.id = 'fit-demo-bar';
    b.innerHTML = '<b>デモ</b><span>' + ROLE_JP[role] + 'で見ています・見本のデータ</span><a href="index.html">役をかえる</a>';
    var s = document.createElement('style');
    s.textContent = '#fit-demo-bar{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2147483000;display:flex;gap:10px;align-items:center;background:#2b2118;color:#fff;font:600 13px/1.3 "Noto Sans JP",sans-serif;padding:8px 8px 8px 14px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:calc(100vw - 20px)}#fit-demo-bar b{white-space:nowrap;flex:none;background:#f08a24;border-radius:999px;padding:2px 9px}#fit-demo-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#fit-demo-bar a{color:#2b2118;background:#fff;border-radius:999px;padding:7px 12px;text-decoration:none;white-space:nowrap}body{padding-bottom:64px}';
    document.head.appendChild(s); document.body.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bar); else bar();
})();
