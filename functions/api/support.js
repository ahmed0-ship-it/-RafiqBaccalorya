// RB-SUPPORT-CF-V1 — دعم طلاب رفيق البكالوريا على Cloudflare Pages Functions (Workers)
// الطالب يبعت مشكلته، Workers AI يرد بالعامية المصرية، ولو المشكلة محتاجة
// تدخل الإدارة (حساب/بيانات/عطل ما يتحلش بخطوات) بنرجّع escalate=true
// وساعتها بس الواجهة بتظهر شاشة إرسال المشكلة للإدارة.

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const SYSTEM = [
  "انت مساعد دعم منصة «رفيق البكالوريا»، منصة مجانية لطلاب تانية بكالوريا في مصر (كل المسارات: طب وعلوم الحياة، هندسة وعلوم الحاسب، الأعمال، الآداب والفنون؛ عربي ولغات).",
  "رد بالعامية المصرية البسيطة، قصير وواضح، وخطوات مرقمة لو الحل خطوات.",
  "المنصة فيها: تنظيم مذاكرة وجدول، خطة تعويض المتراكم، مؤقت مذاكرة، كروت مراجعة، ملخصات، تقييمات أسبوعية وملفات كاملة، امتحانات إلكترونية، فرق مذاكرة (3-5 أعضاء) ولوحة شرف، شهادة تقدير بتتطلب من صفحة الشهادة وبتتراجع في لوحة التحكم، كورسات، خلفيات من صفحة «حسابي»، وبوت تليجرام @RafiqAlBaccalorya_bot فيه التقييمات ملفات PDF.",
  "تسجيل الدخول بالإيميل وكلمة السر أو جوجل، ولازم تأكيد الإيميل من اللينك اللي بيتبعت (يبص في Spam لو ما لقاهوش).",
  "ما تخترعش معلومات مش متأكد منها، وما تطلبش كلمة سر أو بيانات حساسة أبدًا، وما تذكرش أي رقم تليفون.",
  "لو المشكلة تقدر تحلها بخطوات واضحة، حلّها وخلّي escalate=false.",
  "لو المشكلة محتاجة تدخل الإدارة نفسها (حساب محذوف أو مقفول، بيانات غلط في حسابه، شهادة متأخرة، ملف بايظ فعلًا، عطل مش بيتحل بالخطوات، أو مش متأكد من الحل)، اشرح باختصار إنك هتوصلها للإدارة وخلّي escalate=true.",
  "رد بصيغة JSON بس من غير أي كلام برّه: {\"reply\":\"ردك للطالب\",\"escalate\":true أو false}"
].join("\n");

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function cleanHistory(h) {
  if (!Array.isArray(h)) return [];
  return h.slice(-8).filter(function (m) {
    return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
  }).map(function (m) {
    return { role: m.role, content: m.content.slice(0, 1000) };
  });
}

export async function onRequestPost(context) {
  let body;
  try { body = await context.request.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
  const message = String((body && body.message) || "").trim().slice(0, 1500);
  if (message.length < 2) return json({ error: "empty" }, 400);

  if (!context.env || !context.env.AI) {
    return json({
      reply: "مساعد الدعم بيجهّز دلوقتي. لو مشكلتك مستعجلة، ابعتها للإدارة من الشاشة اللي هتظهر لك.",
      escalate: true, ai: false
    });
  }

  const messages = [{ role: "system", content: SYSTEM }]
    .concat(cleanHistory(body.history))
    .concat([{ role: "user", content: message }]);

  try {
    const out = await context.env.AI.run(MODEL, {
      messages: messages,
      max_tokens: 500,
      temperature: 0.3
    });
    const raw = String((out && (out.response || out.result || out.text)) || "").trim();
    let reply = raw, escalate = false;
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        const parsed = JSON.parse(m[0]);
        if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
          reply = parsed.reply.trim();
          escalate = parsed.escalate === true;
        }
      } catch (e) { /* نستخدم النص الخام */ }
    }
    if (!reply) {
      return json({
        reply: "معلش، ما قدرتش أرد دلوقتي. ابعت مشكلتك للإدارة من الشاشة اللي هتظهر لك.",
        escalate: true, ai: true
      });
    }
    return json({ reply: reply.slice(0, 2000), escalate: escalate, ai: true });
  } catch (e) {
    return json({
      reply: "حصلت مشكلة عندي وأنا برد. ابعت مشكلتك للإدارة من الشاشة اللي هتظهر لك وهتوصلهم على طول.",
      escalate: true, ai: true
    });
  }
}

export async function onRequestGet() {
  return json({ ok: true, service: "rafiq-support" });
}
