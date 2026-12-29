// RB-SUPPORT-CF-V3 — دعم طلاب رفيق البكالوريا على Cloudflare Pages Functions (Workers)
// الطالب يبعت مشكلته، Workers AI يرد بالعامية المصرية، ولو المشكلة محتاجة
// تدخل الإدارة (حساب/بيانات/عطل ما يتحلش بخطوات) بنرجّع escalate=true
// وساعتها بس الواجهة بتظهر شاشة إرسال المشكلة للإدارة.
// لو ربط Workers AI (env.AI) مش متفعّل على مشروع Pages أو وقع، بنرد
// بإجابات جاهزة لأشهر الأسئلة بدل ما الدعم يقف، والتصعيد بيبقى للحالات
// اللي محتاجة إدارة فعلًا بس.

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const SYSTEM = [
  "انت مساعد دعم منصة «رفيق البكالوريا»، منصة مجانية لطلاب تانية بكالوريا في مصر (كل المسارات: طب وعلوم الحياة، هندسة وعلوم الحاسب، الأعمال، الآداب والفنون؛ عربي ولغات).",
  "رد بالعامية المصرية البسيطة، قصير وواضح، وخطوات مرقمة لو الحل خطوات.",
  "المنصة فيها: تنظيم مذاكرة وجدول، خطة تعويض المتراكم، مؤقت مذاكرة، كروت مراجعة، ملخصات، تقييمات أسبوعية وملفات كاملة، امتحانات إلكترونية، فرق مذاكرة (3-5 أعضاء) ولوحة شرف، شهادة تقدير بتتطلب من صفحة الشهادة وبتتراجع في لوحة التحكم، كورسات، خلفيات طبيعية من صفحة «حسابي»، وبوت تليجرام @RafiqAlBaccalorya_bot فيه التقييمات ملفات PDF.",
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

// إجابات جاهزة لأشهر الأسئلة — بتشتغل حتى لو Workers AI مش مربوط
const FAQ = [
  {
    keys: ["تأكيد", "تاكيد", "لينك التأكيد", "مش وصل", "موصلش", "spam", "سبام", "ايميل التأكيد", "إيميل التأكيد"],
    reply: "بعد ما تعمل حساب بيتبعت لك لينك تأكيد على إيميلك، لازم تدوس عليه الأول وبعدين تسجل دخول. لو ما لقتهوش بص في Spam / الرسائل غير المرغوبة. واتأكد إنك كاتب الإيميل صح.",
    escalate: false
  },
  {
    keys: ["نسيت كلمة السر", "نسيت الباسورد", "كلمة السر", "الباسورد", "مش عارف ادخل", "مش عارف أدخل", "تسجيل الدخول", "اسجل دخول", "أسجل دخول", "اعمل حساب", "أعمل حساب", "حساب جديد"],
    reply: "تقدر تسجل دخول بالإيميل وكلمة السر أو بحساب جوجل من صفحة تسجيل الدخول. لو نسيت كلمة السر دوس «نسيت كلمة السر؟» وهيتبعت لك لينك على إيميلك. ولو لسه عامل حساب جديد، أكّد إيميلك من اللينك اللي اتبعت لك الأول (بص في Spam لو ما لقتهوش).",
    escalate: false
  },
  {
    keys: ["خلفية", "خلفيه", "خلفيات", "صورة من تليفوني", "اغير الشكل", "أغير الشكل"],
    reply: "من صفحة «حسابي» انزل لقسم «الخلفية»: هتلاقي صور طبيعية جاهزة تدوس عليها تتطبق على طول، أو دوس «اختار صورة من تليفونك» وحط صورتك. الخلفية بتتحفظ على جهازك وتفضل موجودة لما ترجع، و«الخلفية الافتراضية» بترجع الشكل الأصلي.",
    escalate: false
  },
  {
    keys: ["تقييم", "تقييمات", "ملف كامل", "الملف الكامل"],
    reply: "التقييمات موجودة في قسم «التقييمات» مرتبة حسب المادة والأسبوع، وفيه ملف كامل مجمع لكل مادة. اختار قسمك (عربي أو لغات) ومسارك وهتلاقي موادك. وكمان تقدر تنزّلها ملفات PDF من بوت تليجرام @RafiqAlBaccalorya_bot.",
    escalate: false
  },
  {
    keys: ["ملخص", "ملخصات", "مراجعة", "كروت"],
    reply: "الملخصات وكروت المراجعة موجودة في المنصة حسب المادة والدرس. ادخل المادة اللي عايز تراجعها وهتلاقي الملخص والكروت بتاعتها، والملف بينزّل بس لما تدوس تحميل وبيتفتح من تليفونك وقت ما تحب.",
    escalate: false
  },
  {
    keys: ["شهادة", "شهاده"],
    reply: "اطلب الشهادة من صفحة «شهادة تقدير» في حسابك: اكتب اسمك واختار المادة وابعت الطلب، والإدارة بتراجعه من لوحة التحكم. أول ما يتقبل هتقدر تنزّل الشهادة صورة باسمك.",
    escalate: false
  },
  {
    keys: ["فريق", "فرق", "لوحة الشرف", "نقاط", "ترتيب"],
    reply: "تقدر تعمل فريق مذاكرة من 3 لـ 5 أعضاء وتتنافسوا على النقاط في لوحة الشرف. نقاطك بتزيد من المذاكرة والامتحانات والجلسات، وترتيبك بيظهر في لوحة الشرف.",
    escalate: false
  },
  {
    keys: ["تحميل", "بينزل", "مش بينزل", "الملف مش بيفتح", "pdf", "تطبيق", "apk", "انزل التطبيق", "أنزل التطبيق"],
    reply: "الملفات بتنزّل بس لما تدوس زر التحميل، والملف ما بيفتحش لوحده — افتحه من تليفونك وقت ما تحب. لو التحميل وقف، اتأكد من النت وجرّب تاني، ولو بتستخدم التطبيق حدّث الصفحة. التطبيق نفسه بينزّل من زر «حمّل التطبيق» في الصفحة الرئيسية.",
    escalate: false
  },
  {
    keys: ["تليجرام", "البوت", "بوت"],
    reply: "بوت رفيق البكالوريا على تليجرام: @RafiqAlBaccalorya_bot — فيه التقييمات ملفات PDF مرتبة عربي ولغات وبعدين المسار بتاعك، وكل يوم بينزل عليه سؤال جديد.",
    escalate: false
  },
  {
    keys: ["كورس", "كورسات", "أمن سيبراني", "امن سيبراني"],
    reply: "قسم «كورسات» في المنصة فيه كورس أمن سيبراني مجاني كامل 15 فيديو، مفتوح لكل الطلاب. ادخل القسم وابدأ من أول فيديو.",
    escalate: false
  },
  {
    keys: ["متراكم", "جدول", "خطة", "مؤقت", "بومودورو", "تنظيم"],
    reply: "المنصة فيها جدول مذاكرة وخطة تعويض للمتراكم ومؤقت مذاكرة. ابدأ من الصفحة الرئيسية وحط موادك ووقتك، والخطة هتتظبط على اللي فاضل لك.",
    escalate: false
  },
  {
    keys: ["حسابي اتحذف", "حساب اتحذف", "حذف حسابي", "حسابي مقفول", "بياناتي غلط", "اسمي غلط", "مساري غلط", "شهادتي متأخرة", "ملف بايظ", "الملف بايظ"],
    reply: "دي مشكلة محتاجة إدارة المنصة نفسها. ابعتها من الشاشة اللي هتظهر لك وهتوصلهم في لوحة التحكم على طول.",
    escalate: true
  }
];

function faqAnswer(message) {
  const m = message.toLowerCase();
  for (const item of FAQ) {
    for (const k of item.keys) {
      if (m.indexOf(k.toLowerCase()) !== -1) return item;
    }
  }
  return null;
}

export async function onRequestPost(context) {
  let body;
  try { body = await context.request.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
  const message = String((body && body.message) || "").trim().slice(0, 1500);
  if (message.length < 2) return json({ error: "empty" }, 400);

  const aiBound = !!(context.env && context.env.AI);

  if (aiBound) {
    const messages = [{ role: "system", content: SYSTEM }]
      .concat(cleanHistory(body.history))
      .concat([{ role: "user", content: message }]);
    try {
      const out = await context.env.AI.run(MODEL, {
        messages: messages,
        max_tokens: 500,
        temperature: 0.3
      });
      // Workers AI ممكن يرجّع response كـ object جاهز {reply, escalate}
      // مش نص — String(object) كانت بتطلع "[object Object]" للطالب.
      let reply = "", escalate = false;
      const cand = out && (out.response != null ? out.response
        : (out.result != null ? out.result : out.text));
      function takeObject(o) {
        if (!o || typeof o !== "object") return false;
        if (typeof o.reply === "string" && o.reply.trim()) {
          reply = o.reply.trim();
          escalate = o.escalate === true;
          return true;
        }
        const inner = o.response != null ? o.response
          : (o.result != null ? o.result
          : (o.text != null ? o.text
          : (o.message && o.message.content != null ? o.message.content : o.content)));
        if (typeof inner === "string" && inner.trim()) { reply = inner.trim(); return true; }
        if (inner && typeof inner === "object") return takeObject(inner);
        return false;
      }
      if (typeof cand === "string") {
        const raw = cand.trim();
        reply = raw;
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
      } else if (cand && typeof cand === "object") {
        if (!takeObject(cand)) reply = "";
      }
      if (reply === "[object Object]") reply = "";
      if (reply) {
        return json({ reply: reply.slice(0, 2000), escalate: escalate, ai: true });
      }
    } catch (e) { /* نكمل بالإجابات الجاهزة تحت */ }
  }

  // Workers AI مش مربوط أو وقع: رد جاهز لأشهر الأسئلة،
  // وتصعيد بس لو المشكلة محتاجة إدارة أو مش معروفة.
  const faq = faqAnswer(message);
  if (faq) {
    return json({ reply: faq.reply, escalate: faq.escalate, ai: false });
  }
  return json({
    reply: "مش متأكد من حل المشكلة دي. ابعتها لإدارة المنصة من الشاشة اللي هتظهر لك وهتوصلهم في لوحة التحكم.",
    escalate: true, ai: false
  });
}

export async function onRequestGet(context) {
  return json({
    ok: true,
    service: "rafiq-support",
    version: "RB-SUPPORT-CF-V3",
    aiBound: !!(context && context.env && context.env.AI)
  });
}
