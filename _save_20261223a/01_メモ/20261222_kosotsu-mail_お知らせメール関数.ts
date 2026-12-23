// kosotsu-mail：高卒部の「成績のお知らせ」ができたことを、保護者にメールで知らせる（ko12・12/22）
//   ・メールには成績を書かない（「できました。高卒部のページで見てください」だけ）。中身は保護者の高卒部のページ（kosotsu_report_letters）
//   ・呼べるのはスタッフだけ（呼んだ人のログインで fit_is_staff を確かめる）
//   ・{ letters: [id...] }：宛先は DB（kr_mail_targets＝保護者のメール登録）からだけ。画面から宛先は渡さない。送った記録は kosotsu_report_mails
//   ・{ test_to: "メール", title }：スタッフが自分あてに試しに送る（同じ文面・成績は入らない）
//   ・送り元は f i t の Gmail（先輩図鑑と同じ Secrets：GMAIL_USER と GMAIL_APP_PASSWORD）
import nodemailer from "npm:nodemailer@6.9.16";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const PAGE = "https://app.fit-ehime.com/kosotsu.html#report";
const mailText = (stu: string, title: string) => `${stu} さんの保護者さま

f i t 高卒部です。
「${title}」の成績のお知らせができました。

下のページを開いてログインし、「📨 成績のお知らせ」からご覧ください。
${PAGE}
（fitアプリの保護者ホーム →「🎓 高卒部のページ」からも開けます）

※ このメールは送信専用です。返信しても届きません。ご不明な点は f i t までお問い合わせください。

f i t 高卒部`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") || "";
    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const rest = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(`${url}/rest/v1/${path}`, {
        ...init,
        headers: { apikey: anon, Authorization: auth, "Content-Type": "application/json", ...(init.headers || {}) },
      });
      if (!r.ok) throw new Error(`${path.split("?")[0]}: ${await r.text()}`);
      const t = await r.text(); return t ? JSON.parse(t) : null;
    };
    const isStaff = await rest("rpc/fit_is_staff", { method: "POST", body: "{}" });
    if (isStaff !== true) return out({ ok: false, error: "not_allowed" }, 403);

    const body = await req.json().catch(() => ({}));
    const user = Deno.env.get("GMAIL_USER"), pass = Deno.env.get("GMAIL_APP_PASSWORD");
    if (!user || !pass) return out({ ok: false, error: "mail_not_set" }, 500);
    const tr = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    const from = `"f i t 高卒部" <${user}>`;
    const staffId = String(body.staff_id || "").slice(0, 40);

    if (body.test_to) {
      const to = String(body.test_to).trim();
      if (!/^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(to) || to.length > 200) return out({ ok: false, error: "bad_email" }, 400);
      await tr.sendMail({ from, to, subject: "【f i t 高卒部】成績のお知らせができました（試し）", text: mailText("（生徒の名前）", String(body.title || "成績のお知らせ").slice(0, 60)) });
      return out({ ok: true, sent: 1, failed: 0 });
    }

    const ids = (Array.isArray(body.letters) ? body.letters : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200);
    if (!ids.length) return out({ ok: false, error: "no_letters" }, 400);
    const rows = await rest("rpc/kr_mail_targets", { method: "POST", body: JSON.stringify({ p_letters: ids }) }) || [];
    let sent = 0, failed = 0; const logs: unknown[] = []; const done = new Set<string>();
    for (const m of rows) {
      const key = m.letter_id + "|" + String(m.email).toLowerCase(); if (done.has(key)) continue; done.add(key);
      try {
        await tr.sendMail({ from, to: m.email, subject: `【f i t 高卒部】${m.student_name} さんの成績のお知らせ`, text: mailText(m.student_name, m.title) });
        sent++; logs.push({ letter_id: m.letter_id, parent_id: m.parent_id, email: m.email, ok: true, created_by: staffId || null });
      } catch (e) {
        failed++; logs.push({ letter_id: m.letter_id, parent_id: m.parent_id, email: m.email, ok: false, error: String((e as Error).message || e).slice(0, 200), created_by: staffId || null });
      }
    }
    if (logs.length) await rest("kosotsu_report_mails", { method: "POST", body: JSON.stringify(logs), headers: { Prefer: "return=minimal" } });
    return out({ ok: failed === 0, sent, failed, targets: rows.length });
  } catch (e) {
    return out({ ok: false, error: String((e as Error).message || e).slice(0, 300) }, 500);
  }
});
