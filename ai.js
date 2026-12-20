/* رفيق AI — ويدجت شات داخل منصة رفيق البكالوريا
   ملف مستقل: بيتحمّل بسطر <script src="ai.js" defer></script> قبل </body>.
   بيكلم Appwrite Function اسمها rafiq-ai (المفتاح محفوظ في متغيرات الدالة، مش في الصفحة). */
(function () {
  if (window.RAFIQ_AI_READY) return;
  window.RAFIQ_AI_READY = true;

  var AI_API = window.RAFIQ_AI_API || 'https://fra.cloud.appwrite.io/v1/functions/rafiq-ai/executions';
  var AI_FN = /\/functions\/[^\/]+\/executions/.test(AI_API);
  var AW_PROJECT = (window.RAFIQ_APPWRITE_CONFIG && window.RAFIQ_APPWRITE_CONFIG.projectId) || '6b26e63900092135eea6';

  /* لو الرابط دالة Appwrite: بنغلّف الطلب جوه body وبنطلب تنفيذ متزامن.
     لو رابط خدمة عادية: بنبعت الرسائل على طول. */
  function askAI(messages) {
    var payload = { messages: messages, model: (modelSel && modelSel.value) || 'fast' };
    if (!AI_FN) {
      return fetch(AI_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
      });
    }
    return fetch(AI_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Appwrite-Project': AW_PROJECT },
      body: JSON.stringify({ body: JSON.stringify(payload), async: false, method: 'POST', path: '/' })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        var inner = {};
        if (j && typeof j.responseBody === 'string' && j.responseBody) {
          try { inner = JSON.parse(j.responseBody); } catch (e) { inner = { reply: j.responseBody }; }
        }
        var code = (j && j.responseStatusCode) || 0;
        return { ok: r.ok && code < 400 && !!inner.reply, j: inner };
      });
    });
  }
  var STORE = 'rafiq.ai.v1';
  var MAX_KEEP = 40;

  var state = { open: false, busy: false, msgs: [] };

  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || '[]');
    if (Array.isArray(saved)) state.msgs = saved.slice(-MAX_KEEP);
  } catch (e) {}

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state.msgs.slice(-MAX_KEEP))); } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function linkify(t) {
    return esc(t).replace(/\n/g, '<br>');
  }

  var css = '' +
    '#rafiq-ai-btn{position:fixed;inset-inline-end:14px;bottom:calc(78px + env(safe-area-inset-bottom));z-index:70;' +
    'display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:999px;padding:10px 16px;' +
    'background:linear-gradient(180deg,var(--gold-light),var(--gold));color:#171307;font-weight:800;font-size:13.5px;' +
    'box-shadow:0 14px 30px -14px rgba(0,0,0,.7);cursor:pointer}' +
    '#rafiq-ai-btn .dot-ai{width:8px;height:8px;border-radius:50%;background:#171307;opacity:.55}' +
    '#rafiq-ai{position:fixed;inset-inline-end:10px;bottom:calc(78px + env(safe-area-inset-bottom));z-index:71;' +
    'width:min(420px,calc(100vw - 20px));height:min(72vh,600px);display:none;flex-direction:column;' +
    'background:var(--bg-2);border:1px solid var(--line);border-radius:18px;overflow:hidden;' +
    'box-shadow:0 26px 60px -24px rgba(0,0,0,.85);direction:rtl;text-align:right}' +
    '#rafiq-ai.on{display:flex}' +
    '.rai-head{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line-soft);' +
    'background:linear-gradient(180deg,var(--g14),transparent)}' +
    '.rai-head b{font-size:15px;color:var(--gold-light)}' +
    '.rai-head span{font-size:11.5px;color:var(--muted);display:block;margin-top:2px}' +
    '.rai-x{margin-inline-start:auto;border:0;background:transparent;color:var(--muted);font-size:22px;line-height:1;cursor:pointer;padding:2px 6px}' +
    '.rai-body{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;font-size:14px}' +
    '.rai-msg{max-width:92%;padding:9px 12px;border-radius:14px;line-height:1.7;word-break:break-word}' +
    '.rai-msg.u{align-self:flex-start;background:var(--g16);border:1px solid var(--line);color:var(--text)}' +
    '.rai-msg.a{align-self:flex-end;background:var(--card);border:1px solid var(--line-soft);color:var(--text)}' +
    '.rai-chips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px}' +
    '.rai-chip{border:1px solid var(--line);background:transparent;color:var(--gold-light);border-radius:999px;' +
    'padding:6px 11px;font-size:12px;cursor:pointer;font-family:inherit}' +
    '.rai-foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line-soft);align-items:flex-end;background:var(--bg-2)}' +
    '.rai-in{flex:1;resize:none;min-height:42px;max-height:110px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);' +
    'background:var(--card);color:var(--text);font-family:inherit;font-size:14px;outline:none}' +
    '.rai-send{border:0;border-radius:12px;padding:11px 16px;background:linear-gradient(180deg,var(--gold-light),var(--gold));' +
    'color:#171307;font-weight:800;font-size:13.5px;cursor:pointer;font-family:inherit}' +
    '.rai-send[disabled]{opacity:.5;cursor:default}' +
    '.rai-modelbar{display:flex;align-items:center;gap:8px;justify-content:flex-end;padding:6px 12px 0;font-size:12px;opacity:.85}' +
    '.rai-model{border:1px solid var(--line);border-radius:9px;background:var(--card);color:inherit;padding:4px 8px;font:inherit;font-size:12px;max-width:100%}' +
    '.rai-plan{border:1px solid var(--line);border-radius:14px;overflow:hidden;margin-top:8px;background:var(--bg)}' +
    '.rai-plan h4{margin:0;padding:10px 12px;font-size:13.5px;color:var(--gold-light);border-bottom:1px solid var(--line-soft)}' +
    '.rai-plan table{width:100%;border-collapse:collapse;font-size:12.5px}' +
    '.rai-plan th,.rai-plan td{padding:7px 8px;border-bottom:1px solid var(--line-soft);text-align:right;vertical-align:top}' +
    '.rai-plan th{color:var(--muted);font-weight:600;font-size:11.5px}' +
    '.rai-plan td b{color:var(--gold-light)}' +
    '.rai-plan .lec{color:var(--muted);font-size:11.5px;line-height:1.6}' +
    '.rai-plan .acts{display:flex;gap:8px;padding:10px 12px;flex-wrap:wrap}' +
    '.rai-plan .acts button{border:1px solid var(--line);background:transparent;color:var(--gold-light);border-radius:10px;' +
    'padding:7px 12px;font-size:12px;cursor:pointer;font-family:inherit}' +
    '.rai-plan .note{padding:8px 12px;font-size:11.5px;color:var(--muted);line-height:1.7;border-top:1px solid var(--line-soft)}' +
    '.rai-typing{font-size:12px;color:var(--muted)}' +
    '#rafiq-ai-print{display:none}' +
    '@media print{html.rai-printing body>*{display:none!important}html.rai-printing #rafiq-ai-print{display:block!important;' +
    'position:static;background:#fff;color:#000;font-family:inherit;padding:12px}html.rai-printing #rafiq-ai-print table{width:100%;border-collapse:collapse}' +
    'html.rai-printing #rafiq-ai-print th,html.rai-printing #rafiq-ai-print td{border:1px solid #999;padding:6px;font-size:12px;text-align:right}' +
    'html.rai-printing #rafiq-ai-print h2{font-size:18px;margin:0 0 4px}html.rai-printing #rafiq-ai-print p{margin:2px 0 10px;font-size:12px}}' +
    '@media (max-width:420px){#rafiq-ai{inset-inline:8px;width:auto}}';

  var styleEl = document.createElement('style');
  styleEl.id = 'rafiq-ai-css';
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  var btn = document.createElement('button');
  btn.id = 'rafiq-ai-btn';
  btn.type = 'button';
  btn.innerHTML = '<span class="dot-ai"></span> مساعد رفيق';
  document.body.appendChild(btn);

  var panel = document.createElement('section');
  panel.id = 'rafiq-ai';
  panel.setAttribute('aria-label', 'مساعد رفيق');
  panel.innerHTML =
    '<div class="rai-head"><div><b>مساعد رفيق</b><span>اسأل في أي مادة، أو قول محاضراتك وأنا أبنيلك خطة المتراكم</span></div>' +
    '<button class="rai-x" type="button" aria-label="قفل">×</button></div>' +
    '<div class="rai-body" id="rai-body"></div>' +
    '<div class="rai-chips" id="rai-chips"></div>' +
    '<div class="rai-modelbar"><label for="rai-model">الموديل</label>' +
    '<select id="rai-model" class="rai-model">' +
      '<option value="fast">سريع — Gemini 3.5 Flash Lite</option>' +
      '<option value="smart">أدق — Gemini 3 Flash</option>' +
      '<option value="groq">Groq — gpt-oss-120b</option>' +
    '</select></div>' +
    '<div class="rai-foot"><textarea class="rai-in" id="rai-in" rows="1" placeholder="اكتب سؤالك…"></textarea>' +
    '<button class="rai-send" id="rai-send" type="button">ابعت</button></div>';
  document.body.appendChild(panel);

  var printBox = document.createElement('div');
  printBox.id = 'rafiq-ai-print';
  document.body.appendChild(printBox);

  var body = panel.querySelector('#rai-body');
  var input = panel.querySelector('#rai-in');
  var sendBtn = panel.querySelector('#rai-send');
  var chips = panel.querySelector('#rai-chips');
  var modelSel = panel.querySelector('#rai-model');
  var MODEL_KEY = 'rafiq.ai.model';
  try {
    var savedModel = localStorage.getItem(MODEL_KEY);
    if (savedModel === 'fast' || savedModel === 'smart' || savedModel === 'groq') modelSel.value = savedModel;
  } catch (e) {}
  modelSel.addEventListener('change', function () {
    try { localStorage.setItem(MODEL_KEY, modelSel.value); } catch (e) {}
  });

  var CHIPS = [
    { label: 'ابني خطة المتراكم', text: 'عايز تبنيلي خطة المتراكم' },
    { label: 'المنصة فيها إيه؟', text: 'المنصة فيها إيه؟' },
    { label: 'إزاي أذاكر؟', text: 'إزاي أذاكر صح؟' },
    { label: 'الشهادة', text: 'إزاي أطلب شهادة؟' }
  ];

  chips.innerHTML = CHIPS.map(function (c, i) {
    return '<button class="rai-chip" type="button" data-i="' + i + '">' + esc(c.label) + '</button>';
  }).join('');

  chips.addEventListener('click', function (e) {
    var b = e.target.closest('.rai-chip');
    if (!b) return;
    var c = CHIPS[Number(b.getAttribute('data-i'))];
    if (c) send(c.text);
  });

  function renderPlan(plan) {
    if (!plan || !plan.days || !plan.days.length) return '';
    var rows = plan.days.map(function (d) {
      var lec = d.items.map(function (x) { return esc(x.subject) + ' ' + x.lecture; }).join(' · ');
      return '<tr><td><b>' + esc(d.weekday) + '</b><div class="lec">' + esc(d.label) + '</div></td>' +
        '<td>' + d.lectures + '</td><td>' + d.hours + ' س</td><td class="lec">' + lec + '</td></tr>';
    }).join('');
    var notes = (plan.notes || []).map(function (n) { return '<div class="note">' + esc(n) + '</div>'; }).join('');
    return '<div class="rai-plan" data-plan="' + esc(JSON.stringify(plan)) + '">' +
      '<h4>خطة المتراكم — ' + esc(plan.startDate) + ' ← ' + esc(plan.endDate) + ' · ' + plan.totalLectures + ' محاضرة · ' + plan.totalHours + ' ساعة</h4>' +
      '<table><thead><tr><th>اليوم</th><th>محاضرات</th><th>ساعات</th><th>التفاصيل</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      notes +
      '<div class="acts"><button type="button" class="rai-pdf">نزّل PDF</button>' +
      '<button type="button" class="rai-go">افتح خطة المتراكم</button></div></div>';
  }

  function bubble(m) {
    var el = document.createElement('div');
    el.className = 'rai-msg ' + (m.role === 'user' ? 'u' : 'a');
    el.innerHTML = linkify(m.text) + (m.plan ? renderPlan(m.plan) : '');
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
    return el;
  }

  function paint() {
    body.innerHTML = '';
    if (!state.msgs.length) {
      state.msgs.push({
        role: 'assistant',
        text: 'أهلًا 👋 أنا مساعد رفيق. اسألني في أي درس، أو قوللي محاضراتك وتاريخ اللي عايز تخلص فيه وأنا أبنيلك خطة المتراكم.'
      });
      save();
    }
    state.msgs.forEach(bubble);
  }

  function typing(on) {
    var t = document.getElementById('rai-typing');
    if (on && !t) {
      var el = document.createElement('div');
      el.id = 'rai-typing';
      el.className = 'rai-typing';
      el.textContent = 'رفيق بيكتب…';
      body.appendChild(el);
      body.scrollTop = body.scrollHeight;
    } else if (!on && t) { t.remove(); }
  }

  function send(text) {
    text = String(text || '').trim();
    if (!text || state.busy) return;
    state.msgs.push({ role: 'user', text: text });
    bubble({ role: 'user', text: text });
    save();
    input.value = '';
    autoGrow();

    /* سؤال الشهادة: رد ثابت من عندنا — الخدمة لسه بترد إنها على واتساب وده اتغير */
    if (/شهاد/.test(text)) {
      state.busy = true;
      sendBtn.disabled = true;
      typing(true);
      setTimeout(function () {
        typing(false);
        var cm = { role: 'assistant', text: 'الشهادة بتتطلع من صفحة الشهادة على المنصة على طول — ادخل قسم الشهادة، اختار المادة، واضغط استخراج' };
        state.msgs.push(cm);
        save();
        bubble(cm);
        state.busy = false;
        sendBtn.disabled = false;
      }, 450);
      return;
    }

    state.busy = true;
    sendBtn.disabled = true;
    typing(true);

    var history = state.msgs.slice(-10).map(function (m) { return { role: m.role, text: m.text }; });

    askAI(history).then(function (out) {
      typing(false);
      var j = out.j || {};
      var reply = j.reply || (out.ok ? 'معلش، مجاش رد. جرب تاني.' : 'المساعد مش متاح دلوقتي. جرب تاني بعد شوية.');
      var m = { role: 'assistant', text: reply, plan: j.plan || null };
      state.msgs.push(m);
      save();
      bubble(m);
    }).catch(function () {
      typing(false);
      var m = { role: 'assistant', text: 'مش قادر أوصل للمساعد دلوقتي — اتأكد من النت وجرب تاني.' };
      state.msgs.push(m);
      save();
      bubble(m);
    }).then(function () {
      state.busy = false;
      sendBtn.disabled = false;
    });
  }

  function autoGrow() {
    input.style.height = 'auto';
    input.style.height = Math.min(110, input.scrollHeight) + 'px';
  }

  function openPanel() {
    state.open = true;
    panel.classList.add('on');
    if (!body.childNodes.length) paint();
    setTimeout(function () { input.focus(); }, 60);
  }
  function closePanel() { state.open = false; panel.classList.remove('on'); }

  btn.addEventListener('click', function () { state.open ? closePanel() : openPanel(); });
  panel.querySelector('.rai-x').addEventListener('click', closePanel);
  sendBtn.addEventListener('click', function () { send(input.value); });
  input.addEventListener('input', autoGrow);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); }
  });

  panel.addEventListener('click', function (e) {
    var pdf = e.target.closest('.rai-pdf');
    if (pdf) {
      var card = pdf.closest('.rai-plan');
      var plan = JSON.parse(card.getAttribute('data-plan') || 'null');
      if (plan) printPlan(plan);
      return;
    }
    if (e.target.closest('.rai-go')) {
      closePanel();
      location.hash = '#plan';
    }
  });

  function printPlan(plan) {
    var rows = plan.days.map(function (d) {
      var lec = d.items.map(function (x) { return x.subject + ' ' + x.lecture; }).join(' · ');
      return '<tr><td>' + esc(d.weekday) + '<br><small>' + esc(d.label) + '</small></td><td>' + d.lectures +
        '</td><td>' + d.hours + '</td><td>' + esc(lec) + '</td></tr>';
    }).join('');
    printBox.innerHTML = '<h2>خطة المتراكم — رفيق البكالوريا</h2>' +
      '<p>' + esc(plan.startDate) + ' ← ' + esc(plan.endDate) + ' · ' + plan.totalLectures + ' محاضرة · ' + plan.totalHours + ' ساعة</p>' +
      '<table><thead><tr><th>اليوم</th><th>محاضرات</th><th>ساعات</th><th>التفاصيل</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (plan.notes && plan.notes.length ? '<p>' + plan.notes.map(esc).join(' ')+ '</p>' : '');
    document.documentElement.classList.add('rai-printing');
    window.print();
    setTimeout(function () { document.documentElement.classList.remove('rai-printing'); }, 1200);
  }

  window.RAFIQ_AI = { open: openPanel, close: closePanel, ask: function (t) { openPanel(); send(t); }, api: AI_API };
})();
