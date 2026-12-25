/* 高卒部デモ：本物のデータベースにはつながず、ブラウザの中の見本データで動かす。
   ページの script より先に読み込み、window.fetch を差しかえる。 */
(function () {
  'use strict';
  var SB = 'https://bqdvmfskpnlshqljwhqz.supabase.co';
  var realFetch = window.fetch.bind(window);
  var DB_KEY = 'fit_demo_db_v9';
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

  function seed() {
    var d = { _day: today };
    d.staff = [{ id: 'st1', name: '見本 先生', staff_id: 's1', is_active: true, role: 'admin' }, { id: 'st2', name: '見本 担任', staff_id: 's2', is_active: true }];
    d.staff_permissions = [{ staff_id: 's1', is_manager: true }];
    var S = [['u1', '見本 太郎', 'みほん たろう'], ['u2', '見本 花子', 'みほん はなこ'], ['u3', '見本 次郎', 'みほん じろう'], ['u4', '見本 さくら', 'みほん さくら'], ['u5', '見本 健', 'みほん けん'], ['u6', '見本 あおい', 'みほん あおい']];
    d.students = S.map(function (s) { return { id: s[0], name: s[1], name_kana: s[2], school: '高卒', grade: null, is_active: true }; });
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

    // 学習計画
    var mon = today.slice(0, 7) + '-01';
    d.kp_plans = [{ id: 'kp1', student_id: 'u1', month: mon, is_published: true, interview_date: add(today, -14), made_by_name: '見本 先生', talk_note: '英単語は毎朝のテストで9割をめざす。数学は計算をていねいに。', goals: { '英語': { mark: '150' }, '数学': { mark: '140' }, '国語': { mark: '130' }, '理科': { mark: '130' }, '情報': { mark: '60' } }, ratio: {}, created_at: add(today, -14) + 'T08:00:00Z' }];
    d.kp_plan_items = [
      { id: 'ki1', plan_id: 'kp1', subject: '英語', material: 'fit単語', how: '朝テストの範囲を前の日に1周', due_date: add(today, 7), amount: '毎日100語', sort_order: 1 },
      { id: 'ki2', plan_id: 'kp1', subject: '数学', material: '共テ対策問題集 ⅠA', how: '1日2題・まちがえた所はノートに', due_date: add(today, 10), amount: '40題', sort_order: 2 },
      { id: 'ki3', plan_id: 'kp1', subject: '国語', material: '古文単語（fit古単）', how: '「じぶんで練習」で50語ずつ', due_date: add(today, 5), amount: '200語', sort_order: 3 }];
    d.kp_reports = [{ id: 'kr1', plan_id: 'kp1', item_id: 'ki1', student_id: 'u1', progress: 60, comment: '前の日の1周はできている', created_at: add(today, -2) + 'T12:00:00Z', checked_at: null, reply: null }];
    d.kp_templates = [{ id: 't1', name: '共テ直前（理系）', items: [] }]; d.kp_settings = [];
    // ko30: プロフィール（u1 は紙から塾が入れた見本・u2 の家は「本人からでもよい」）
    d.kp_student_info = [{ student_id: 'u1', section: 'exam', data: { choices: [{ kind: '国公立', rank: 1, univ: '見本大学', faculty: '工学部', dept: '機械工学科' }, { kind: '国公立', rank: 2, univ: '見本県立大学', faculty: '工学部', dept: null }], safety: '見本私立大学 理工学部（共テ利用）', required_subjects: ['英語', '数学ⅠA', '数学ⅡBC', '物理', '化学', '国語'], last_year: [{ univ: '見本大学', faculty: '工学部', dept: '機械工学科', result: '不合格' }, { univ: '見本私立大学', faculty: '理工学部', dept: null, result: '合格' }], kyotsu: { items: [], total: null, total_max: null } }, filled_on: add(today, -20), updated_at: add(today, -20) + 'T03:00:00Z', updated_by: '見本 先生' }, { student_id: 'u1', section: 'person', data: { kana: 'みほん たろう', birthday: '2007-05-03', high_school: '見本高校', hobby: 'サッカー観戦' }, filled_on: add(today, -20), updated_at: add(today, -20) + 'T03:00:00Z', updated_by: '見本 先生' }];
    d.kosotsu_family_profile = [{ student_id: 'u2', phone_model: 'iPhone 13', phone_color: '白', phone_case: '黒い手帳型', phone_photo: null, parent_tel: '090-0000-0000', tel_note: '平日の昼は母', contact_from: 'either', filled_by: 'parent', updated_at: add(today, -3) + 'T10:00:00Z', updated_by: '保護者' }];

    // 模試・自己採点
    // ko31: 河合2回・進研1回（大学も数字も架空）。志望校の欄は成績表と同じ形で results.data.main.prefs に
    d.moshi_exams = [{ id: 'e0', school_year: 2026, name: '第2回 全統共テ模試', company: '河合', kind: '共テ', exam_date: '2026-08-20', created_at: '2026-08-01' }, { id: 'e5', school_year: 2026, name: '第3回 全統共テ模試', company: '河合', kind: '共テ', exam_date: '2026-10-15', created_at: '2026-10-01' }, { id: 'e6', school_year: 2026, name: '第3回 ベネッセ・駿台 共テ模試', company: '進研', kind: '共テ', exam_date: '2026-11-08', created_at: '2026-11-01' }];
    d.moshi_results = []; d.moshi_scores = []; d.moshi_prefs = [];
    var kw = function (rank, u, f, sc, j, my, mx, bd) { return { rank: rank, univ: u, faculty: f, dept: null, schedule: sc, judgment: j, my_score: my, my_max: mx, border: bd, rank_first: '第1志望者 ' + ri(8, 40) + '/88', rank_all: '総志望者 ' + ri(50, 120) + '/214', kyo: { score: my, max: mx, judgment: j }, criteria: { A: bd + 30, B: bd + 15, C: bd - 10, D: bd - 30 }, subjects: [{ sec: '共テ', name: '英語', score: Math.round(my * 0.11), max: mx / 10 }, { sec: '共テ', name: '数学', score: Math.round(my * 0.19), max: mx / 5 }, { sec: '共テ', name: '理科', score: Math.round(my * 0.18), max: mx / 5 }] }; };
    var sk = function (rank, u, f, sc, j, ky, ni, dev) { return { rank: rank, univ: u, faculty: f, dept: null, schedule: sc, judgment: j, my_score: ky[1], my_max: ky[2], border: null, rank_first: '学科内 ' + ri(8, 40) + '位/96', rank_all: '学部内 ' + ri(50, 120) + '位/240', kyo: { score: ky[1], max: ky[2], judgment: ky[0], dev: ky[3], note: ky[4] }, ni: { score: ni[1], max: ni[2], judgment: ni[0], dev: ni[3], note: ni[4] }, total: { judgment: j, dev: dev }, criteria: { A: 62, B: 57, C: 53, D: 47 }, subjects: [{ sec: '共テ', name: '国語', score: 132, max: 200, judgment: 'C' }, { sec: '共テ', name: '数学', score: 128, max: 200, judgment: 'C' }, { sec: '共テ', name: '英語', score: 141, max: 200, judgment: 'B' }, { sec: '共テ', name: '理科', score: 98, max: 200, judgment: 'E' }, { sec: '共テ', name: '歴公', score: 74, max: 100, judgment: 'A' }, { sec: '共テ', name: '情報', score: 63, max: 100, judgment: 'C' }, { sec: '二次', name: '数学', score: 150, max: 400, judgment: 'D' }, { sec: '二次', name: '理科', score: 410, max: 800, judgment: 'C' }] }; };
    var M = { u1: [
      ['e0', [60, 55, 50, 48, 120, 40, 38, 60, 55], [52.1, 50.3, 48.0, 47.1, 55.0, 47.2, 46.0, 53.0, 50.1], [526, 51.0], [kw(1, '見本大学', '工学部', '前', 'D', 540, 1000, 610), kw(2, '見本県立大学', '理学部', '前', 'D', 270, 500, 300), kw(3, '架空工業大学', '情報工学部', '後', 'E', 380, 750, 470)]],
      ['e5', [72, 64, 61, 55, 128, 52, 47, 66, 60], [56.4, 53.8, 52.5, 51.2, 57.1, 51.0, 49.9, 55.2, 53.4], [605, 55.0], [kw(1, '見本大学', '工学部', '前', 'C', 604, 1000, 615), kw(2, '見本県立大学', '理学部', '前', 'B', 318, 500, 305), kw(3, '架空工業大学', '情報工学部', '前', 'D', 431, 750, 462)]],
      ['e6', [74, 67, 66, 62, 132, 51, 47, 74, 63], [57.8, 54.2, 54.0, 55.1, 56.2, 49.4, 48.2, 60.3, 54.0], [636, 55.6], [sk(1, '見本大', '工', '前期', 'C', ['C', 636, 1000, 55.1, '1000点中あと42点でB'], ['D', 560, 1200, 51.8, '1200点中あと68点でC'], 53.6), sk(2, '見本県立大', '理', '前期', 'B', ['B', 331, 500, 57.4, '500点中あと21点でA'], ['B', 170, 300, 56.0, '300点中あと12点でA'], 56.9)]]],
      u2: [['e5', [81, 74, 70, 66, 145, 63, 60, 72, 74], [61.0, 58.1, 57.0, 56.2, 60.0, 57.5, 56.8, 58.0, 59.1], [705, 60.4], [kw(1, '見本県立大学', '工学部', '前', 'A', 372, 500, 330)]]],
      u3: [['e0', [52, 50, 45, 41, 101, 44, 40, 55, 50], [47.0, 47.2, 45.9, 44.8, 47.7, 49.0, 47.0, 51.0, 48.2], [478, 46.8], [kw(1, '架空工業大学', '工学部', '前', 'C', 370, 750, 372)]], ['e5', [50, 48, 41, 39, 98, 42, 39, 52, 47], [45.0, 46.0, 43.8, 43.0, 46.6, 47.0, 45.8, 49.0, 46.1], [456, 44.9], [kw(1, '架空工業大学', '工学部', '前', 'D', 352, 750, 380)]]] };
    Object.keys(M).forEach(function (sid) { M[sid].forEach(function (x) {
      var rid = 'r' + sid + x[0], ps = x[4], pass = x[0] === 'e6' ? [{ course: '6－8理系', unit: '点', rows: [{ exam: '3年6月', avg: 640, mine: 541 }, { exam: '3年9月', avg: 652, mine: 588 }, { exam: '3年11月', avg: 671, mine: 636 }] }, { course: '数英理系', unit: '偏差値', rows: [{ exam: '3年7月', avg: 57.2, mine: 50.1 }, { exam: '3年10月', avg: 56.8, mine: 52.6 }] }] : null;
      d.moshi_results.push({ id: rid, exam_id: x[0], student_id: sid, status: 'saved', data: { main: { subjects: [], prefs: ps, pass_avg: pass } }, unclear: [], created_at: '2026-10-20' });
      [['リーディング', 'eng', 100], ['リスニング', 'eng', 100], ['数学ⅠA', 'math', 100], ['数学ⅡBC', 'math', 100], ['国語', 'jpn', 200], ['物理', 'sci', 100], ['化学', 'sci', 100], ['地理', 'soc', 100], ['情報Ⅰ', 'info', 100]].forEach(function (s, i) { d.moshi_scores.push({ id: uid(), result_id: rid, exam_id: x[0], student_id: sid, subject: s[0], grp: s[1], score: x[1][i], max: s[2], deviation: x[2][i], sort_order: i }); });
      d.moshi_scores.push({ id: uid(), result_id: rid, exam_id: x[0], student_id: sid, subject: '総合', grp: 'tot', score: x[3][0], max: 1000, deviation: x[3][1], sort_order: 9 });
      ps.forEach(function (p) { d.moshi_prefs.push({ id: uid(), result_id: rid, exam_id: x[0], student_id: sid, rank: p.rank, label: p.univ + ' ' + p.faculty + '（' + p.schedule + '）', univ: p.univ, faculty: p.faculty, dept: null, schedule: p.schedule, judgment: p.judgment, my_score: p.my_score, my_max: p.my_max, border: p.border }); });
    }); });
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
      emb.forEach(function (e) { var t = e[1], fk = table.replace(/s$/, '') + '_id'; if (table === 'kp_plans') fk = 'plan_id'; o[t] = (db[t] || []).filter(function (x) { return x[fk] === r.id; }); });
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
  var RPC = {
    fit_my_students: function () { var r = me(); if (r[0] === 'student') return db.students.filter(function (s) { return s.id === r[1]; }); if (r[0] === 'parent') { var ids = db.parent_students.filter(function (x) { return x.parent_id === r[1]; }).map(function (x) { return x.student_id; }); return db.students.filter(function (s) { return ids.indexOf(s.id) >= 0; }); } return []; },
    kn_my_kosotsu: function () { return RPC.fit_my_students(); },
    kw_parent_kids: function () { return RPC.fit_my_students(); },
    kp_staff_can: function () { return true; },
    kn_check_now: function () { return 0; },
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
      save();
      return J(ins, 201);
    }
    if (meth === 'PATCH') { var hit = filt(db[t], qs); hit.forEach(function (r) { Object.assign(r, body || {}); }); save(); return J(hit, 200); }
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
