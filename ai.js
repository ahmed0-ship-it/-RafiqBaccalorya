/* رفيق AI — ويدجت شات داخل منصة رفيق البكالوريا
   ملف مستقل: بيتحمّل بسطر <script src="ai.js" defer></script> قبل </body>.
   بيكلم Appwrite Function اسمها rafiq-ai (المفتاح محفوظ في متغيرات الدالة، مش في الصفحة).
   صوت: إدخال بالمايك (Web Speech API) + قراءة الردود (speechSynthesis).
   صور: المساعد بيرجّع مخططات SVG (خريطة ذهنية / خطوات / جدول مقارنة) بتترسم في الشات. */
(function () {
  if (window.RAFIQ_AI_READY) return;
  window.RAFIQ_AI_READY = true;

  var AI_API = window.RAFIQ_AI_API || 'https://fra.cloud.appwrite.io/v1/functions/rafiq-ai/executions';
  var AI_FN = /\/functions\/[^\/]+\/executions/.test(AI_API);
  var AW_PROJECT = (window.RAFIQ_APPWRITE_CONFIG && window.RAFIQ_APPWRITE_CONFIG.projectId) || '6b26e63900092135eea6';

  /* لو الرابط دالة Appwrite: بنغلّف الطلب جوه body وبنطلب تنفيذ متزامن.
     لو رابط خدمة عادية: بنبعت الرسائل على طول. */
  function askAI(messages) {
    var payload = { messages: messages, model: curModel || 'fast' };
    if (!AI_FN) {
      /* Supabase: الدالة بقت محتاجة توكن المستخدم — بنبعته من الجلسة المحفوظة */
      var tok = '';
      try { tok = (JSON.parse(localStorage.getItem('rafiq.sb.session') || '{}') || {}).access_token || ''; } catch (e) {}
      var hdrs = { 'Content-Type': 'application/json' };
      if (tok) hdrs['Authorization'] = 'Bearer ' + tok;
      if (window.RAFIQ_SUPABASE_CONFIG && window.RAFIQ_SUPABASE_CONFIG.anonKey) hdrs['apikey'] = window.RAFIQ_SUPABASE_CONFIG.anonKey;
      return fetch(AI_API, {
        method: 'POST',
        headers: hdrs,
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
  var RESET_KEY = 'rafiq.ai.resetAt';
  var MAX_KEEP = 40;

  var state = { open: false, busy: false, msgs: [] };

  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || '[]');
    try {
      var resetAt = parseInt(localStorage.getItem(RESET_KEY) || '0', 10) || 0;
      if (resetAt > 0) {
        saved = saved.filter(function (m) { return m && (m.at || 0) >= resetAt; });
        localStorage.setItem(STORE, JSON.stringify(saved));
      }
    } catch (e) {}
    if (Array.isArray(saved)) state.msgs = saved.slice(-MAX_KEEP);
  } catch (e) {}

  /* بينده عليها الكود لما يجيب صف المستخدم: لو الحساب اتعمل له تصفير بعد آخر رسالة، الرسائل القديمة تتشال */
  function setChatReset(stamp) {
    var v = parseInt(stamp, 10) || 0;
    if (!v) return;
    try { localStorage.setItem(RESET_KEY, String(v)); } catch (e) {}
    var kept = state.msgs.filter(function (m) { return m && (m.at || 0) >= v; });
    if (kept.length !== state.msgs.length) {
      state.msgs = kept;
      save();
      paint();
    }
  }
  window.RAFIQ_AI = window.RAFIQ_AI || {};
  window.RAFIQ_AI.setChatReset = setChatReset;
  window.RAFIQ_AI.clearChat = function () {
    state.msgs = [];
    try { localStorage.removeItem(STORE); } catch (e) {}
    paint();
  };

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
    '#rafiq-ai-btn{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;flex:0 0 40px;' +
    'border-radius:12px;border:1px solid var(--line-soft);background:var(--bg-2);color:var(--gold-light);cursor:pointer;padding:0}' +
    '#rafiq-ai-btn:hover{border-color:var(--gold);color:var(--gold)}' +
    '#rafiq-ai-btn svg{width:20px;height:20px;display:block}' +
    '#rafiq-ai-btn .dot-ai{display:none}' +
    '#rafiq-ai{position:fixed;inset-inline-end:10px;top:68px;z-index:71;' +
    'width:min(420px,calc(100vw - 20px));height:min(72vh,600px);max-height:calc(100vh - 80px);display:none;flex-direction:column;' +
    'background:var(--bg-2);border:1px solid var(--line);border-radius:18px;overflow:hidden;' +
    'box-shadow:0 26px 60px -24px rgba(0,0,0,.85);direction:rtl;text-align:right}' +
    '#rafiq-ai.on{display:flex}' +
    '.rai-head{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line-soft);' +
    'background:linear-gradient(180deg,var(--g14),transparent)}' +
    '.rai-head b{font-size:15px;color:var(--gold-light)}' +
    '.rai-head span{font-size:11.5px;color:var(--muted);display:block;margin-top:2px}' +
    '.rai-head-acts{display:flex;align-items:center;gap:6px;margin-inline-start:auto}' +
    '.rai-x{border:0;background:transparent;color:var(--muted);font-size:22px;line-height:1;cursor:pointer;padding:2px 6px}' +
    '.rai-body{flex:1;overflow-y:auto;padding:16px 12px;display:flex;flex-direction:column;gap:14px;font-size:14px}' +
    /* فقاعة الرسالة: زوايا 18px مع ضلع صغير ناحية صاحبها */
    '.rai-msg{position:relative;max-width:min(90%,640px);padding:12px 15px;border-radius:18px;line-height:1.8;' +
    'word-break:break-word;color:var(--text);box-shadow:0 10px 26px -20px rgba(0,0,0,.95)}' +
    /* رسالة المستخدم: ذهبي واضح على أسود */
    '.rai-msg.u{align-self:flex-start;border-start-start-radius:6px;' +
    'background:linear-gradient(180deg,rgba(201,162,39,.26),rgba(201,162,39,.15));border:1px solid rgba(201,162,39,.46)}' +
    /* رسالة المساعد: سطح أفتح من الخلفية بدرجة واضحة */
    '.rai-msg.a{align-self:flex-end;border-start-end-radius:6px;' +
    'background:var(--surface);border:1px solid rgba(255,255,255,.12)}' +
    '.rai-msg .rai-who{display:block;font-size:10.5px;letter-spacing:.2px;margin-bottom:5px;opacity:.75}' +
    '.rai-msg.u .rai-who{color:var(--gold-light)}' +
    '.rai-msg.a .rai-who{color:var(--muted)}' +
    '.rai-msg.a:has(.rai-fig){max-width:100%;width:100%}' +
    'html[data-theme="light"] .rai-msg.a{background:#fff;border-color:rgba(40,32,10,.14);box-shadow:0 10px 24px -20px rgba(0,0,0,.35)}' +
    'html[data-theme="light"] .rai-msg.u{background:linear-gradient(180deg,rgba(184,144,31,.18),rgba(184,144,31,.09));' +
    'border-color:rgba(184,144,31,.40)}' +
    '.rai-chips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px}' +
    '.rai-chip{border:1px solid var(--line);background:transparent;color:var(--gold-light);border-radius:999px;' +
    'padding:6px 11px;font-size:12px;cursor:pointer;font-family:inherit;min-height:34px}' +
    '.rai-foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line-soft);align-items:flex-end;background:var(--bg-2)}' +
    '.rai-in{flex:1;resize:none;min-height:42px;max-height:110px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);' +
    'background:var(--card);color:var(--text);font-family:inherit;font-size:14px;outline:none}' +
    '.rai-send{border:0;border-radius:12px;padding:11px 16px;background:linear-gradient(180deg,var(--gold-light),var(--gold));' +
    'color:#171307;font-weight:800;font-size:13.5px;cursor:pointer;font-family:inherit}' +
    '.rai-send[disabled]{opacity:.5;cursor:default}' +
    '.rai-ic{width:40px;height:40px;min-width:40px;border-radius:12px;border:1px solid var(--line);background:var(--card);' +
    'color:var(--gold-light);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}' +
    '.rai-ic svg{width:19px;height:19px;display:block;fill:none;stroke:currentColor;stroke-width:1.9;' +
    'stroke-linecap:round;stroke-linejoin:round}' +
    '.rai-ic.on{background:linear-gradient(180deg,var(--gold-light),var(--gold));color:#171307;border-color:transparent}' +
    '.rai-ic.rec{background:#c0392b;color:#fff;border-color:transparent;animation:rai-pulse 1.15s ease-out infinite}' +
    '@keyframes rai-pulse{0%,100%{box-shadow:0 0 0 0 rgba(192,57,43,.55)}50%{box-shadow:0 0 0 9px rgba(192,57,43,0)}}' +
    '.rai-modelbar{position:relative;display:flex;align-items:center;gap:8px;justify-content:flex-start;padding:6px 12px 0;font-size:12px}' +
    '.rai-mbtn{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;border:1px solid var(--line);border-radius:12px;' +
    'background:var(--card);color:inherit;font:inherit;padding:6px 10px;cursor:pointer;text-align:start}' +
    '.rai-mbtn:focus-visible{outline:2px solid var(--gold);outline-offset:2px}' +
    '.rai-mbtn .rai-mlogo{width:26px;height:26px;flex:0 0 26px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(212,175,55,.12)}' +
    '.rai-mbtn .rai-mlogo svg{width:18px;height:18px;display:block}' +
    '.rai-mtxt{display:flex;flex-direction:column;line-height:1.35;min-width:0;flex:1}' +
    '.rai-mtxt b{font-size:13px;font-weight:800;color:var(--text)}' +
    '.rai-mtxt small{font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.rai-mcaret{font-size:11px;color:var(--muted);transition:transform .15s}' +
    '.rai-mbtn[aria-expanded="true"] .rai-mcaret{transform:rotate(180deg)}' +
    '.rai-mlist{position:absolute;inset-inline:12px;bottom:calc(100% + 6px);z-index:80;background:var(--bg-2);' +
    'border:1px solid var(--line);border-radius:14px;box-shadow:0 22px 50px -20px rgba(0,0,0,.85);padding:6px;' +
    'max-height:min(58vh,300px);overflow:auto;direction:rtl;text-align:right}' +
    '.rai-mlist[hidden]{display:none}' +
    '.rai-mopt{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;border:0;border-radius:10px;' +
    'background:transparent;color:inherit;font:inherit;padding:6px 8px;cursor:pointer;text-align:start}' +
    '.rai-mopt:hover{background:rgba(255,255,255,.05)}' +
    '.rai-mopt[aria-selected="true"]{background:rgba(212,175,55,.14);box-shadow:inset 0 0 0 1px rgba(212,175,55,.45)}' +
    '.rai-mopt .rai-mlogo{width:26px;height:26px;flex:0 0 26px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(212,175,55,.12)}' +
    '.rai-mopt .rai-mlogo svg{width:18px;height:18px;display:block}' +
    '.rai-mopt .rai-mtxt b{font-size:12.5px;font-weight:700}' +
    '.rai-mopt .rai-mtxt small{font-size:11px;color:var(--muted)}' +
    '.rai-mcheck{width:18px;flex:0 0 18px;color:var(--gold);font-size:14px;font-weight:900;text-align:center;opacity:0}' +
    '.rai-mopt[aria-selected="true"] .rai-mcheck{opacity:1}' +
    /* ===== وضع الصفحة الكاملة ===== */
    '#rafiq-ai.rai-page{position:static;inset:auto;width:100%;max-width:900px;margin:0 auto;height:auto;' +
    'max-height:none;border:0;border-radius:0;background:transparent;box-shadow:none;display:flex}' +
    '#rafiq-ai.rai-page .rai-head{position:static;border-bottom:1px solid var(--line-soft);padding-inline:4px}' +
    '#view-assistant .page-head{display:none}' +
    'body.rai-page-open .topbar{position:fixed;top:0;inset-inline:0;z-index:60;background:var(--topbar-bg)}' +
    'body.rai-page-open{overflow:hidden;overscroll-behavior:none}' +
    'html.rai-page-open{overflow:hidden;overflow:clip;overscroll-behavior:none}' +
    'body.rai-page-open footer{display:none!important}' +
    '#rafiq-ai.rai-page .rai-foot{padding-bottom:calc(10px + env(safe-area-inset-bottom,0px))}' +


    '#rafiq-ai.rai-page{overflow:hidden;min-height:0;height:calc(100dvh - var(--rai-top,68px) - var(--rai-tab,0px));max-height:calc(100dvh - var(--rai-top,68px) - var(--rai-tab,0px))}' +
    /* شاشة قصيرة (لاندسكيب والكيبورد مفتوح): نخفي الشرائح واختيار الموديل عشان الخانة تلحق تلزق */
    'body.rai-tight #rafiq-ai.rai-page .rai-chips{display:none!important}' +
    'body.rai-tight #rafiq-ai.rai-page .rai-modelbar{display:none!important}' +
    /* مساحة أقل من كده (لاندسكيب + كيبورد): نخفي هيدر الصفحة كمان عشان الخانة تلحق */
    'body.rai-tight2 #rafiq-ai.rai-page .rai-head{display:none!important}' +
    '#rafiq-ai.rai-page .rai-body{overflow-y:auto;flex:1 1 auto;min-height:0;padding-inline:4px}' +
    '#rafiq-ai.rai-page .rai-chips{padding-inline:4px}' +
    '#rafiq-ai.rai-page .rai-modelbar{padding-inline:4px}' +
    '#rafiq-ai.rai-page .rai-foot{position:static;flex:0 0 auto;z-index:6;background:var(--bg);' +
    'border-top:1px solid var(--line-soft);padding-bottom:10px}' +
    '#rafiq-ai.rai-page .rai-x{display:none}' +
    '@media (min-width:860px){#rafiq-ai.rai-page{margin-top:8px}}' +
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
    '.rai-fig{margin-top:10px;border:1px solid var(--line-soft);border-radius:14px;background:var(--bg);overflow:hidden}' +
    '.rai-fig-t{padding:9px 12px;font-size:13px;font-weight:700;color:var(--gold-light);border-bottom:1px solid var(--line-soft)}' +
    '.rai-fig-svg{padding:6px;cursor:zoom-in}' +
    '.rai-fig-svg svg{width:100%;height:auto;display:block}' +
    '.rai-fig-acts{display:flex;gap:8px;padding:8px 10px;border-top:1px solid var(--line-soft);flex-wrap:wrap}' +
    '.rai-fig-acts button{border:1px solid var(--line);background:transparent;color:var(--gold-light);border-radius:9px;' +
    'padding:6px 11px;font-size:12px;cursor:pointer;font-family:inherit;min-height:34px}' +
    '#rai-lb{position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.85);display:none;align-items:center;justify-content:center;padding:12px}' +
    '#rai-lb.on{display:flex}' +
    '.rai-lb-in{background:var(--bg-2);border:1px solid var(--line);border-radius:16px;max-width:min(1040px,100%);' +
    'max-height:100%;overflow:auto;padding:10px;direction:rtl}' +
    '.rai-lb-svg{overflow:auto;max-height:74vh}' + '.rai-lb-svg svg{display:block;height:auto}' +
    '.rai-lb-acts{display:flex;gap:8px;padding-top:10px;justify-content:flex-end;flex-wrap:wrap}' +
    '.rai-lb-acts button{border:1px solid var(--line);background:transparent;color:var(--gold-light);border-radius:10px;' +
    'padding:8px 14px;font-size:12.5px;cursor:pointer;font-family:inherit;min-height:36px}' +
    '.rai-typing{font-size:12px;color:var(--muted)}' +
    '#rafiq-ai-print{display:none}' +
    '@media print{html.rai-printing body>*{display:none!important}html.rai-printing #rafiq-ai-print{display:block!important;' +
    'position:static;background:#fff;color:#000;font-family:inherit;padding:12px}html.rai-printing #rafiq-ai-print table{width:100%;border-collapse:collapse}' +
    'html.rai-printing #rafiq-ai-print th,html.rai-printing #rafiq-ai-print td{border:1px solid #999;padding:6px;font-size:12px;text-align:right}' +
    'html.rai-printing #rafiq-ai-print h2{font-size:18px;margin:0 0 4px}html.rai-printing #rafiq-ai-print p{margin:2px 0 10px;font-size:12px}}' +
    '@media (max-width:420px){#rafiq-ai{inset-inline:8px;width:auto}.rai-ic{width:38px;height:38px;min-width:38px}' +
    '.rai-send{padding:11px 12px}.rai-fig-acts button{padding:6px 9px}}';

  var styleEl = document.createElement('style');
  styleEl.id = 'rafiq-ai-css';
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  var ICON_MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/>' +
    '<path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  var ICON_SPK_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h3l5 4V5L7 9H4z"/>' +
    '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  var ICON_SPK_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h3l5 4V5L7 9H4z"/>' +
    '<path d="M16 9l5 6M21 9l-5 6"/></svg>';

  var ICON_AI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3.2c.42 3.1 1.9 5.3 5 6.5-3.1 1.2-4.58 3.4-5 6.5-.42-3.1-1.9-5.3-5-6.5 3.1-1.2 4.58-3.4 5-6.5z"/>' +
    '<path d="M17.6 15.4c.2 1.5.95 2.55 2.45 3.1-1.5.55-2.25 1.6-2.45 3.1-.2-1.5-.95-2.55-2.45-3.1 1.5-.55 2.25-1.6 2.45-3.1z"/>' +
    '<path d="M5.2 15.6c.16 1.2.76 2.04 1.96 2.48-1.2.44-1.8 1.28-1.96 2.48-.16-1.2-.76-2.04-1.96-2.48 1.2-.44 1.8-1.28 1.96-2.48z"/></svg>';

  var btn = document.createElement('button');
  btn.id = 'rafiq-ai-btn';
  btn.type = 'button';
  btn.className = 'icon-btn rafiq-ai-hbtn';
  btn.setAttribute('aria-label', 'مساعد رفيق');
  btn.setAttribute('title', 'مساعد رفيق');
  btn.innerHTML = ICON_AI;
  var bellWrap = document.querySelector('.notif-wrap');
  var topbar = document.querySelector('header.topbar') || document.querySelector('.topbar');
  if (bellWrap && bellWrap.parentNode) bellWrap.parentNode.insertBefore(btn, bellWrap);
  else if (topbar) topbar.appendChild(btn);
  else btn.hidden = true;   /* صفحة من غير هيدر: مفيش زرار عائم */
  var pageHost = document.getElementById('view-assistant');

  var panel = document.createElement('section');
  panel.id = 'rafiq-ai';
  panel.setAttribute('aria-label', 'مساعد رفيق');
  panel.innerHTML =
    '<div class="rai-head"><div><b>مساعد رفيق</b><span>اسأل في أي مادة، أو قول محاضراتك وأنا أبنيلك خطة المتراكم</span></div>' +
    '<div class="rai-head-acts">' +
    '<button class="rai-ic" id="rai-tts" type="button" aria-label="قراءة الردود بصوت" title="قراءة الردود بصوت">' + ICON_SPK_OFF + '</button>' +
    '<button class="rai-x" type="button" aria-label="قفل">×</button></div></div>' +
    '<div class="rai-body" id="rai-body"></div>' +
    '<div class="rai-chips" id="rai-chips"></div>' +
    '<div class="rai-modelbar" id="rai-modelbar">' +
      '<button type="button" class="rai-mbtn" id="rai-mbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="اختار الموديل">' +
        '<span class="rai-mlogo" id="rai-mlogo"></span>' +
        '<span class="rai-mtxt"><b id="rai-mlabel">سريع</b><small id="rai-mreal">Gemini 3.5 Flash Lite</small></span>' +
        '<span class="rai-mcaret">▲</span>' +
      '</button>' +
      '<div class="rai-mlist" id="rai-mlist" role="listbox" aria-label="الموديلات" hidden></div>' +
    '</div>' +
    '<div class="rai-foot"><button class="rai-ic" id="rai-mic" type="button" aria-label="اتكلم بالصوت" title="اتكلم بالصوت">' + ICON_MIC + '</button>' +
    '<textarea class="rai-in" id="rai-in" rows="1" placeholder="اكتب سؤالك…"></textarea>' +
    '<button class="rai-send" id="rai-send" type="button">ابعت</button></div>';
  if (pageHost) {
    pageHost.appendChild(panel);
    panel.classList.add('rai-page');
    btn.setAttribute('role', 'link');
    btn.setAttribute('tabindex', '0');
    btn.addEventListener('click', function () { location.hash = '#assistant'; });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); location.hash = '#assistant'; }
    });
  } else {
    document.body.appendChild(panel);
  }

  var printBox = document.createElement('div');
  printBox.id = 'rafiq-ai-print';
  document.body.appendChild(printBox);

  var lb = document.createElement('div');
  lb.id = 'rai-lb';
  lb.innerHTML = '<div class="rai-lb-in"><div class="rai-lb-svg" id="rai-lb-svg"></div>' +
    '<div class="rai-lb-acts"><button type="button" id="rai-lb-png">تحميل PNG</button>' +
    '<button type="button" id="rai-lb-svgdl">تحميل SVG</button>' +
    '<button type="button" id="rai-lb-x">قفل</button></div></div>';
  document.body.appendChild(lb);

  var body = panel.querySelector('#rai-body');
  var input = panel.querySelector('#rai-in');
  var sendBtn = panel.querySelector('#rai-send');
  var chips = panel.querySelector('#rai-chips');
  var modelBtn = panel.querySelector('#rai-mbtn');
  var modelList = panel.querySelector('#rai-mlist');
  var modelLogo = panel.querySelector('#rai-mlogo');
  var modelLabel = panel.querySelector('#rai-mlabel');
  var modelReal = panel.querySelector('#rai-mreal');
  var micBtn = panel.querySelector('#rai-mic');
  var footEl = panel.querySelector('.rai-foot');
  var ttsBtn = panel.querySelector('#rai-tts');
  var MODEL_KEY = 'rafiq.ai.model';
  var curModel = 'fast';
  /* شعارات inline عشان تشتغل أوفلاين */
  var LOGO_GEMINI = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<defs><linearGradient id="rai-gem" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#8ab4f8"/><stop offset=".5" stop-color="#c58af9"/><stop offset="1" stop-color="#f6aea9"/>' +
    '</linearGradient></defs>' +
    '<path fill="url(#rai-gem)" d="M12 2.2c.5 3.9 2.4 6.6 6.3 8.1-3.9 1.5-5.8 4.2-6.3 8.1-.5-3.9-2.4-6.6-6.3-8.1 3.9-1.5 5.8-4.2 6.3-8.1Z"/>' +
    '<path fill="url(#rai-gem)" opacity=".65" d="M18.6 15.4c.25 1.95 1.2 3.3 3.15 4.05-1.95.75-2.9 2.1-3.15 4.05-.25-1.95-1.2-3.3-3.15-4.05 1.95-.75 2.9-2.1 3.15-4.05Z" transform="translate(-1.6 -3.2) scale(.85)"/></svg>';
  var LOGO_GROQ = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="#f55036" d="M13.6 2 4.9 13.4h5.2L9.3 22l8.9-11.7h-5.3L13.6 2Z"/></svg>';
  var MODELS = [
    { v: 'fast', label: 'سريع', real: 'Gemini 3.5 Flash Lite', brand: 'gemini' },
    { v: 'smart', label: 'أدق', real: 'Gemini 3 Flash', brand: 'gemini' },
    { v: 'newest', label: 'أحدث', real: 'Gemini 3.8 Flash (تجريبي)', brand: 'gemini' },
    { v: 'groq', label: 'Groq', real: 'gpt-oss-120b', brand: 'groq' }
  ];
  function modelById(v) {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].v === v) return MODELS[i];
    return MODELS[0];
  }
  function modelLogoHTML(brand) { return brand === 'groq' ? LOGO_GROQ : LOGO_GEMINI; }
  MODELS.forEach(function (m) {
    var opt = document.createElement('button');
    opt.type = 'button';
    opt.className = 'rai-mopt';
    opt.setAttribute('role', 'option');
    opt.setAttribute('data-v', m.v);
    opt.innerHTML = '<span class="rai-mlogo">' + modelLogoHTML(m.brand) + '</span>' +
      '<span class="rai-mtxt"><b>' + m.label + '</b><small>' + m.real + '</small></span>' +
      '<span class="rai-mcheck">✓</span>';
    opt.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setModel(m.v);
      closeModelList();
    });
    modelList.appendChild(opt);
  });
  function setModel(v, silent) {
    var m = modelById(v);
    curModel = m.v;
    modelLogo.innerHTML = modelLogoHTML(m.brand);
    modelLabel.textContent = m.label;
    modelReal.textContent = m.real;
    Array.prototype.forEach.call(modelList.children, function (el) {
      el.setAttribute('aria-selected', el.getAttribute('data-v') === m.v ? 'true' : 'false');
    });
    if (!silent) { try { localStorage.setItem(MODEL_KEY, m.v); } catch (e) {} }
  }
  function openModelList() {
    modelList.hidden = false;
    modelBtn.setAttribute('aria-expanded', 'true');
    var sel = modelList.querySelector('[aria-selected="true"]');
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }
  function closeModelList() {
    modelList.hidden = true;
    modelBtn.setAttribute('aria-expanded', 'false');
  }
  modelBtn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    if (modelList.hidden) openModelList(); else closeModelList();
  });
  document.addEventListener('click', function (ev) {
    if (modelList.hidden) return;
    if (panel.contains(ev.target)) return;
    closeModelList();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !modelList.hidden) closeModelList();
  });
  (function () {
    var saved = null;
    try { saved = localStorage.getItem(MODEL_KEY); } catch (e) {}
    setModel(saved || 'fast', true);
  })();
  /* لو الصفحة عندها ختم تصفير الشات للحساب، نطبّقه أول ما نحمّل */
  try {
    if (window.RAFIQ && typeof window.RAFIQ.getChatReset === 'function') {
      setChatReset(window.RAFIQ.getChatReset());
    }
  } catch (e) {}

  /* ================= مخططات SVG ================= */
  function cv(n, fb) {
    try {
      var v = getComputedStyle(document.body).getPropertyValue(n).trim();
      return v || fb;
    } catch (e) { return fb; }
  }

  function pal() {
    return {
      gold: cv('--gold-light', '#e6c56a'),
      text: cv('--text', '#eaeaea'),
      muted: cv('--muted', '#9aa0a6'),
      line: cv('--line', '#3a3a3a'),
      card: cv('--card', '#1c1c1c')
    };
  }

  function tw(s, fs) { return String(s).length * fs * 0.56; }

  function wrapLines(s, fs, maxW) {
    var words = String(s || '').split(/\s+/), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (tw(t, fs) > maxW && cur) { lines.push(cur); cur = words[i]; }
      else cur = t;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function tspan(x, y, s, fs, weight, fill, anchor) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + fs + '" font-weight="' + (weight || 400) +
      '" fill="' + fill + '" text-anchor="' + (anchor || 'start') + '">' + esc(s) + '</text>';
  }

  function figMindmap(d, W) {
    var p = pal(), pad = 14;
    W = W || 780;
    var branches = (d.branches || []).slice(0, 6);
    var rootTxt = d.root || d.title || '';
    var rootW = Math.min(W - 2 * pad, Math.max(180, tw(rootTxt, 17) + 48));
    var rootH = 48, rootX = (W - rootW) / 2, rootY = pad;
    var one = W < 560;
    var colW = one ? W - 2 * pad : Math.min(340, (W - 3 * pad) / 2);
    var top = rootY + rootH + (one ? 22 : 26);
    var ys = { r: top, l: top };
    var out = [], cx = W / 2, cy = rootY + rootH;
    out.push('<rect x="' + rootX + '" y="' + rootY + '" rx="14" width="' + rootW + '" height="' + rootH +
      '" fill="' + p.gold + '" fill-opacity="0.16" stroke="' + p.gold + '"/>');
    out.push(tspan(cx, rootY + 31, rootTxt, 17, 800, p.gold, 'middle'));
    for (var i = 0; i < branches.length; i++) {
      var b = branches[i] || {};
      var items = (b.items || []).slice(0, 5);
      var labelLines = wrapLines(b.label || '', 15, colW - 34).slice(0, 2);
      var itemLines = [];
      for (var q = 0; q < items.length; q++) {
        itemLines = itemLines.concat(wrapLines(items[q], 12.5, colW - 50).slice(0, 2));
      }
      var bh = 16 + labelLines.length * 20 + (itemLines.length ? 8 + itemLines.length * 18 : 0) + 12;
      var maxW = 0, mi;
      for (mi = 0; mi < labelLines.length; mi++) maxW = Math.max(maxW, tw(labelLines[mi], 15));
      for (mi = 0; mi < itemLines.length; mi++) maxW = Math.max(maxW, tw(itemLines[mi], 12.5) + 16);
      var bw = one ? Math.min(colW, Math.max(210, maxW + 58)) : colW;
      var side = one ? 'r' : (i % 2 === 0 ? 'r' : 'l');
      var bx = one ? (W - pad - bw) : (side === 'r' ? W - colW - pad : pad);
      var by = ys[side];
      ys[side] = by + bh + (one ? 12 : 16);
      var toX = one ? cx : (side === 'r' ? bx : bx + colW);
      out.push(one
        ? '<path d="M' + cx + ' ' + cy + ' L' + cx + ' ' + (by - 4) + '" fill="none" stroke="' + p.line + '" stroke-width="1.3"/>'
        : '<path d="M' + cx + ' ' + cy + ' C' + cx + ' ' + (cy + 30) + ' ' + toX + ' ' + (by - 24) + ' ' + toX + ' ' + (by + 8) +
          '" fill="none" stroke="' + p.line + '" stroke-width="1.3"/>');
      out.push('<rect x="' + bx + '" y="' + by + '" rx="12" width="' + bw + '" height="' + bh +
        '" fill="' + p.card + '" stroke="' + p.line + '"/>');
      var ty = by + 25;
      for (var l1 = 0; l1 < labelLines.length; l1++) {
        out.push(tspan(bx + bw - 16, ty, labelLines[l1], 15, 700, p.gold, 'start'));
        ty += 20;
      }
      if (itemLines.length) ty += 4;
      for (var l2 = 0; l2 < itemLines.length; l2++) {
        out.push('<circle cx="' + (bx + bw - 11) + '" cy="' + (ty - 4) + '" r="2.2" fill="' + p.muted + '"/>');
        out.push(tspan(bx + bw - 20, ty, itemLines[l2], 12.5, 400, p.text, 'start'));
        ty += 18;
      }
    }
    var h = Math.max(ys.r, ys.l) + 6;
    return { w: W, h: h, body: out.join('') };
  }

  function figFlow(d, W) {
    var p = pal(), pad = 14;
    W = W || 720;
    var boxW = Math.min(470, W - 2 * pad), x = (W - boxW) / 2;
    var steps = (d.steps || []).slice(0, 8), out = [], y = pad;
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i] || {};
      var labelLines = wrapLines(s.label || '', 15, boxW - 76).slice(0, 2);
      var noteLines = s.note ? wrapLines(s.note, 12.5, boxW - 76).slice(0, 2) : [];
      var bh = 18 + labelLines.length * 20 + (noteLines.length ? noteLines.length * 18 + 4 : 0) + 14;
      out.push('<rect x="' + x + '" y="' + y + '" rx="12" width="' + boxW + '" height="' + bh +
        '" fill="' + p.card + '" stroke="' + p.line + '"/>');
      out.push('<circle cx="' + (x + boxW - 26) + '" cy="' + (y + bh / 2) + '" r="13" fill="' + p.gold +
        '" fill-opacity="0.18" stroke="' + p.gold + '"/>');
      out.push(tspan(x + boxW - 26, y + bh / 2 + 5, String(i + 1), 13, 700, p.gold, 'middle'));
      var ty = y + 27;
      for (var a = 0; a < labelLines.length; a++) {
        out.push(tspan(x + boxW - 52, ty, labelLines[a], 15, 700, p.text, 'start'));
        ty += 20;
      }
      for (var b2 = 0; b2 < noteLines.length; b2++) {
        out.push(tspan(x + boxW - 52, ty, noteLines[b2], 12.5, 400, p.muted, 'start'));
        ty += 18;
      }
      y += bh;
      if (i < steps.length - 1) {
        var mx = x + boxW / 2;
        out.push('<path d="M' + mx + ' ' + y + ' L' + mx + ' ' + (y + 22) + '" stroke="' + p.line + '" stroke-width="1.6"/>');
        out.push('<path d="M' + (mx - 5) + ' ' + (y + 15) + ' L' + mx + ' ' + (y + 23) + ' L' + (mx + 5) + ' ' + (y + 15) +
          '" fill="none" stroke="' + p.line + '" stroke-width="1.6"/>');
        y += 26;
      }
    }
    return { w: W, h: y + pad, body: out.join('') };
  }

  function figTable(d, W) {
    var p = pal();
    W = W || 720;
    var maxCols = W < 430 ? 3 : 4;
    var cols = (d.columns || []).slice(0, maxCols), rows = (d.rows || []).slice(0, 6);
    var n = Math.max(1, cols.length), cw = (W - 20) / n, x0 = 10, y = 14, out = [];
    var headLines = [], maxH = 1;
    for (var c = 0; c < n; c++) {
      var hl = wrapLines(cols[c] || '', 13.5, cw - 18).slice(0, 2);
      headLines.push(hl);
      if (hl.length > maxH) maxH = hl.length;
    }
    var hh = 14 + maxH * 18;
    out.push('<rect x="' + x0 + '" y="' + y + '" rx="10" width="' + (cw * n) + '" height="' + hh +
      '" fill="' + p.gold + '" fill-opacity="0.15" stroke="' + p.gold + '"/>');
    for (var c2 = 0; c2 < n; c2++) {
      var ty2 = y + 22;
      for (var h2 = 0; h2 < headLines[c2].length; h2++) {
        out.push(tspan(x0 + cw * c2 + cw - 12, ty2, headLines[c2][h2], 13.5, 800, p.gold, 'start'));
        ty2 += 18;
      }
    }
    y += hh;
    for (var r = 0; r < rows.length; r++) {
      var cells = rows[r] || [], lines = [], maxL = 1;
      for (var k = 0; k < n; k++) {
        var ls = wrapLines(cells[k] || '', 12.5, cw - 18).slice(0, 3);
        lines.push(ls);
        if (ls.length > maxL) maxL = ls.length;
      }
      var rh = 12 + maxL * 17;
      out.push('<rect x="' + x0 + '" y="' + y + '" width="' + (cw * n) + '" height="' + rh +
        '" fill="' + (r % 2 ? p.card : 'none') + '" stroke="' + p.line + '"/>');
      for (var k2 = 0; k2 < n; k2++) {
        var ty3 = y + 21;
        for (var l3 = 0; l3 < lines[k2].length; l3++) {
          out.push(tspan(x0 + cw * k2 + cw - 12, ty3, lines[k2][l3], 12.5, k2 === 0 ? 700 : 400, p.text, 'start'));
          ty3 += 17;
        }
      }
      y += rh;
    }
    return { w: W, h: y + 14, body: out.join('') };
  }

  function figWidth() {
    var w = 0;
    try { w = body ? body.clientWidth : 0; } catch (e) { w = 0; }
    if (!w) w = (window.innerWidth || 380) - 60;
    return Math.max(300, Math.min(780, w - 14));
  }

  function figBuild(d, W) {
    var t = String((d && d.type) || 'flow');
    W = W || figWidth();
    if (t === 'mindmap' || t === 'mind') return figMindmap(d || {}, W);
    if (t === 'table' || t === 'compare') return figTable(d || {}, W);
    return figFlow(d || {}, W);
  }

  function svgFor(d, W) {
    var f = figBuild(d, W);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f.w + ' ' + f.h + '" width="' + f.w +
      '" height="' + f.h + '" direction="rtl">' +
      '<style>text{font-family:Tahoma,Arial,sans-serif}</style>' + f.body + '</svg>';
  }

  function figCard(d) {
    if (!d) return '';
    return '<div class="rai-fig" data-fig="' + esc(JSON.stringify(d)) + '">' +
      (d.title ? '<div class="rai-fig-t">' + esc(d.title) + '</div>' : '') +
      '<div class="rai-fig-svg">' + svgFor(d) + '</div>' +
      '<div class="rai-fig-acts"><button type="button" class="rai-zoom">تكبير</button>' +
      '<button type="button" class="rai-dl">تحميل صورة</button></div></div>';
  }

  var lbFig = null;
  function openLb(d) {
    lbFig = d;
    var box = document.getElementById('rai-lb-svg');
    var avail = Math.max(300, (window.innerWidth || 900) - 70);
    var lw = Math.min(980, avail);
    box.innerHTML = svgFor(d, lw);
    var sv = box.querySelector('svg');
    if (sv) { sv.style.width = '100%'; sv.style.maxWidth = 'none'; }
    lb.classList.add('on');
  }
  function closeLb() { lb.classList.remove('on'); lbFig = null; }

  function downloadFig(d, kind) {
    if (!d) return;
    var svg = svgFor(d), name = String(d.title || 'rafiq-diagram').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    if (kind === 'svg') {
      var a1 = document.createElement('a');
      a1.href = url; a1.download = name + '.svg'; a1.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      return;
    }
    var img = new Image();
    img.onload = function () {
      var f = figBuild(d), scale = 2, c = document.createElement('canvas');
      c.width = Math.round(f.w * scale); c.height = Math.round(f.h * scale);
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#0f0e0b';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      var a2 = document.createElement('a');
      a2.href = c.toDataURL('image/png');
      a2.download = name + '.png';
      a2.click();
    };
    img.onerror = function () { URL.revokeObjectURL(url); };
    img.src = url;
  }

  /* ================= صوت ================= */
  var synth = window.speechSynthesis || null;
  var voices = [];
  var ttsOn = false;
  try { ttsOn = localStorage.getItem('rafiq.ai.tts') === '1'; } catch (e) {}

  function loadVoices() {
    if (!synth) return;
    try { voices = synth.getVoices() || []; } catch (e) { voices = []; }
  }
  loadVoices();
  if (synth && 'onvoiceschanged' in synth) synth.onvoiceschanged = loadVoices;

  function arVoice() {
    var ar = [];
    for (var i = 0; i < voices.length; i++) if (/^ar/i.test(voices[i].lang || '')) ar.push(voices[i]);
    for (var j = 0; j < ar.length; j++) if (/eg|egypt/i.test(ar[j].lang + ' ' + ar[j].name)) return ar[j];
    return ar[0] || null;
  }

  function speakable(t) {
    return String(t || '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[*_#>`~|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stopSpeak() {
    if (!synth) return;
    try { synth.cancel(); } catch (e) {}
  }

  function speak(t) {
    if (!synth || !ttsOn) return;
    var txt = speakable(t);
    if (!txt) return;
    stopSpeak();
    try {
      var u = new SpeechSynthesisUtterance(txt);
      var v = arVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'ar-EG'; }
      u.rate = 1; u.pitch = 1;
      synth.speak(u);
    } catch (e) {}
  }

  function paintTts() {
    ttsBtn.innerHTML = ttsOn ? ICON_SPK_ON : ICON_SPK_OFF;
    ttsBtn.classList.toggle('on', ttsOn);
    ttsBtn.setAttribute('aria-pressed', ttsOn ? 'true' : 'false');
  }
  paintTts();
  ttsBtn.addEventListener('click', function () {
    ttsOn = !ttsOn;
    try { localStorage.setItem('rafiq.ai.tts', ttsOn ? '1' : '0'); } catch (e) {}
    paintTts();
    if (!ttsOn) stopSpeak();
    else speak('قراءة الردود شغالة');
  });

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var rec = null, listening = false, micBase = '';

  function setMic(on) {
    listening = on;
    micBtn.classList.toggle('rec', on);
    micBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  if (!SR) {
    micBtn.style.display = 'none';
  } else {
    rec = new SR();
    rec.lang = 'ar-EG';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onstart = function () { setMic(true); };
    rec.onresult = function (e) {
      var txt = '';
      for (var i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
      input.value = (micBase ? micBase + ' ' : '') + txt.trim();
      autoGrow();
    };
    rec.onerror = function (e) {
      setMic(false);
      if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) {
        input.placeholder = 'الميكروفون مش مسموح — اسمح له من إعدادات المتصفح';
      } else if (e && e.error === 'no-speech') {
        input.placeholder = 'مسمعتش حاجة — جرب تاني';
      }
    };
    rec.onend = function () {
      setMic(false);
      if (!input.value.trim()) input.placeholder = 'اكتب سؤالك…';
      input.focus();
    };
    micBtn.addEventListener('click', function () {
      if (listening) { try { rec.stop(); } catch (e) {} return; }
      stopSpeak();
      micBase = input.value.trim();
      input.placeholder = 'اتكلم دلوقتي…';
      setTimeout(function () {
        if (!listening) {
          input.placeholder = 'الميكروفون مش متاح دلوقتي — اكتب سؤالك';
          setTimeout(function () {
            if (!listening && !input.value.trim()) input.placeholder = 'اكتب سؤالك…';
          }, 2600);
        }
      }, 1500);
      try { rec.start(); } catch (e) { setMic(false); input.placeholder = 'الميكروفون مش متاح دلوقتي — اكتب سؤالك'; }
    });
  }

  /* ================= الشات ================= */
  var CHIPS = [
    { label: 'ابني خطة المتراكم', text: 'عايز تبنيلي خطة المتراكم' },
    { label: 'ارسم خريطة ذهنية', text: 'ارسملي خريطة ذهنية عن أول درس' },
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
    var isUser = m.role === 'user';
    el.className = 'rai-msg ' + (isUser ? 'u' : 'a');
    el.innerHTML = '<span class="rai-who">' + (isUser ? 'أنت' : 'مساعد رفيق') + '</span>' +
      linkify(m.text) + (m.plan ? renderPlan(m.plan) : '') + (m.diagram ? figCard(m.diagram) : '');
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
    return el;
  }

  function paint() {
    body.innerHTML = '';
    if (!state.msgs.length) {
      state.msgs.push({
        role: 'assistant',
        text: 'أهلًا 👋 أنا مساعد رفيق. اسألني في أي درس، أو قوللي محاضراتك وتاريخ اللي عايز تخلص فيه وأنا أبنيلك خطة المتراكم. وتقدر تكلمني بالصوت من زرار المايك، وتخليني أرسملك مخطط للدرس.'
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
    stopSpeak();
    state.msgs.push({ role: 'user', text: text, at: Date.now() });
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
        speak(cm.text);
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
      var m = { role: 'assistant', text: reply, plan: j.plan || null, diagram: j.diagram || null };
      state.msgs.push(m);
      save();
      bubble(m);
      speak(reply);
    }).catch(function () {
      typing(false);
      var m = { role: 'assistant', text: 'مش قادر أوصل للمساعد دلوقتي — اتأكد من النت وجرب تاني.' };
      state.msgs.push(m);
      save();
      bubble(m);
      speak(m.text);
    }).then(function () {
      state.busy = false;
      sendBtn.disabled = false;
      kickPin(2000);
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
  function closePanel() {
    state.open = false;
    panel.classList.remove('on');
    stopSpeak();
    if (listening && rec) { try { rec.stop(); } catch (e) {} }
  }

  /* ===== الكيبورد على الموبايل: خانة الكتابة تلزق فوقه =====
     الطريقة: بنحسب آخر "شاشة ظاهرة" (آخر الكيبورد لما يكون مفتوح) من أكتر من مصدر،
     وبناخد الأصغر (يعني لو أي مصدر قال إن الشاشة اتقلّصت، بنمشي وراه)،
     وبعدين بنحسب ارتفاع العمود كل ما الرقم يتغيّر — في لوب مستمر، مش مرة واحدة.
     كده الحالة بتشتغل مع WebView اللي بيصغّر النافذة ومع اللي بيسيبها زي ما هي. */
  var pinRaf = 0, pinUntil = 0, pinTimer = 0, lastAvail = -1, lastVb = -1, closedH = 0, lastW = 0, pinShift = 0;

  /* آخر نقطة ظاهرة من الشاشة بإحداثيات الصفحة:
     أقل قيمة من النافذة، ومن ارتفاع المستند، ومن (visualViewport.height + offsetTop). */
  function visibleBottom() {
    var h = window.innerHeight || 0;
    var cands = [];
    if (h > 0) cands.push(h);
    var vv = window.visualViewport;
    if (vv && vv.height > 0) cands.push(Math.round(vv.height + (vv.offsetTop || 0)));
    var best = 0;
    for (var i = 0; i < cands.length; i++) { if (best === 0 || cands[i] < best) best = cands[i]; }
    return best || h || 0;
  }
  /* هل الكيبورد مفتوح؟ بنقارن بأكبر ارتفاع شاشة شفناه والكيبورد مقفول.
     الرقم ده بيستخدم بس لفرق 6px، مش لتحديد مكان الخانة. */
  /* ===== قرار "الكيبورد مفتوح ولا لأ" =====
     المشكلة اللي كانت بتخليها تشتغل مرة ومرة: أول قياس ممكن يوصل بعد ما الكيبورد
     فتح خلاص، فكان بيعتبر الارتفاع المصغّر هو "الارتفاع الأصلي" ويفضل فاكر إن
     الكيبورد مقفول. الحل: مرجع محفوظ على الجهاز + latching (مايفكّش غير لما الشاشة
     ترجع لحجمها الأصلي فعلًا). */
  var KB_BASE_KEY = 'rafiq.kb.base.v1';
  var kbLatch = false, kbClosedSince = 0;
  function loadKbBase() {
    try {
      var o = JSON.parse(localStorage.getItem(KB_BASE_KEY) || 'null');
      if (o && Math.abs((o.w || 0) - (window.innerWidth || 0)) < 40 && o.b > 300) return o.b;
    } catch (e) {}
    return 0;
  }
  function saveKbBase(b) {
    try { localStorage.setItem(KB_BASE_KEY, JSON.stringify({ w: window.innerWidth || 0, b: Math.round(b) })); } catch (e) {}
  }
  function kbIsOpen(vb) {
    if (!closedH) { closedH = loadKbBase() || 0; }
    var base = Math.max(closedH || 0, window.__raiBaseH || 0, 0);
    if (!base) { base = window.innerHeight || vb || 0; }
    /* الشاشة بقت أكبر من المرجع (شريط عنوان اتخفى) → المرجع يتحدّث */
    if (vb > base) { base = vb; closedH = base; window.__raiBaseH = base; saveKbBase(base); }
    var diff = base - vb;
    if (diff > 90) { kbLatch = true; kbClosedSince = 0; }
    else if (diff < 40) {
      kbLatch = false;
      /* بنحفظ المرجع بعد ما الشاشة تفضل مقفولة ٦٠٠ms (مش أثناء حركة الكيبورد) */
      if (!kbClosedSince) kbClosedSince = Date.now();
      else if (Date.now() - kbClosedSince > 600) { closedH = vb; window.__raiBaseH = vb; saveKbBase(vb); }
    }
    return kbLatch;
  }
  /* عمود الشات بياخد المسافة من فوقه لحد آخر الجزء الظاهر من الشاشة.
     (من غير fixed لأن أي transform في الأب بيكسره) */
  function syncHeaderPin() {
    var on = !!(pageHost && !pageHost.hidden && !pageHost.hasAttribute('hidden'));
    document.body.classList.toggle('rai-page-open', on);
    document.documentElement.classList.toggle('rai-page-open', on);
    var h = document.querySelector('header.topbar') || document.querySelector('.topbar');
    document.body.style.paddingTop = on && h ? Math.round(h.getBoundingClientRect().height) + 'px' : '';
  }
  /* شريط التابات السفلي ما يتحركش مع الكيبورد (لو ظاهر في صفحة تانية) */
  function pinTabBar() {
    var tb = document.querySelector('.tabbar');
    if (!tb) return;
    var shrink = Math.max(0, Math.round((closedH || window.innerHeight) - (window.innerHeight || 0)));
    tb.style.transform = shrink > 60 ? 'translateY(' + shrink + 'px)' : '';
  }
  function tabBarHeight() {
    var t = document.querySelector('.tabbar');
    if (!t) return 0;
    var r = t.getBoundingClientRect();
    return r.height > 4 ? Math.round(r.height) : 0;
  }
  function applyKeyboard() {
    if (!pageHost) return;
    syncHeaderPin();
    pinTabBar();
    /* تغيّر العرض = دوران أو نافذة اتغيّرت: نصفّر المرجع ونعيد الحساب من جديد */
    if (lastW && Math.abs(window.innerWidth - lastW) > 40) { closedH = 0; window.__raiBaseH = 0; }
    lastW = window.innerWidth;
    var vb = visibleBottom();
    var kbOpen = kbIsOpen(vb);
    /* أعلى العمود من غير تأثير التصحيح بتاعنا (pinShift) */
    var top = Math.round(panel.getBoundingClientRect().top - pinShift + (window.scrollY || 0));
    /* الكيبورد مقفول: الخانة تلزق في آخر الشاشة — مفتوح: 6px فوق الكيبورد */
    var inset = kbOpen ? 6 : (window.innerWidth < 860 ? tabBarHeight() : 14);
    var tbEl = document.querySelector('.tabbar');
    if (!tbEl || getComputedStyle(tbEl).display === 'none') inset = kbOpen ? 6 : 0;
    try {
      document.documentElement.style.setProperty('--rai-top', top + 'px');
      document.documentElement.style.setProperty('--rai-tab', (kbOpen ? 0 : tabBarHeight()) + 'px');
    } catch (e) {}
    var target = vb - inset;
    var avail = Math.max(60, Math.round(target - top));
    document.body.classList.toggle('rai-tight', kbOpen && avail < 420);
    document.body.classList.toggle('rai-tight2', kbOpen && avail < 260);
    if (Math.abs(avail - lastAvail) > 0.5 || Math.abs(vb - lastVb) > 0.5) {
      var wasClosed = lastVb < 0 || lastVb >= vb;
      lastAvail = avail;
      lastVb = vb;
      panel.style.height = avail + 'px';
      /* سقف مستقل عن حساباتنا: 100dvh بيتحرك مع الشاشة اللي المتصفح صغّرها،
         فلو أي إشارة وصلت متأخر العمود ما ينزلش تحت الكيبورد */
      panel.style.maxHeight = 'calc(100dvh - ' + top + 'px - ' + (kbOpen ? 0 : tabBarHeight()) + 'px)';
      /* أول ما الكيبورد يفتح، ننزّل الرسائل لآخرها */
      if (kbOpen && wasClosed && state.msgs.length) { try { body.scrollTop = body.scrollHeight; } catch (e) {} }
    }
    /* تصحيح أخير: لو العمود مش قادر يصغر أكتر من محتواه (شاشة قصيرة/لاندسكيب)،
       بنرفعه لفوق بمقدار الفرق — فالخانة تفضل ملزوقة في آخر الجزء الظاهر برضه */
    var naturalBottom = top + panel.offsetHeight;   /* offsetHeight مش بيتأثر بالـtransform */
    var shift = Math.round(target - naturalBottom);
    if (Math.abs(shift) > 1) {
      pinShift = shift;
      panel.style.transform = 'translateY(' + shift + 'px)';
    } else if (pinShift !== 0) {
      pinShift = 0;
      panel.style.transform = '';
    }
  }
  /* لوب مستمر: rAF في وقت الحركة، وفحص كل 400ms على طول الوقت —
     عشان يلتقط أي فتح/غلق/دوران حتى لو الـ WebView مبعتش أي event. */
  function pinTick() {
    pinRaf = 0;
    applyKeyboard();
    if (Date.now() < pinUntil) pinRaf = requestAnimationFrame(pinTick);
  }
  function kickPin(ms) {
    if (!pageHost) return;
    pinUntil = Math.max(pinUntil, Date.now() + (ms || 1200));
    if (!pinRaf) pinRaf = requestAnimationFrame(pinTick);
  }

  if (pageHost) {
    /* كل الإشارات المعروفة، وأي واحدة فيهم بتفتح نافذة متابعة سريعة */
    input.addEventListener('focus', function () { kickPin(2500); });
    input.addEventListener('blur', function () { kickPin(1500); });
    input.addEventListener('click', function () { kickPin(1200); });
    input.addEventListener('input', function () { kickPin(800); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', function () { kickPin(1500); });
      window.visualViewport.addEventListener('scroll', function () { kickPin(1500); });
    }
    window.addEventListener('resize', function () { kickPin(1500); });
    window.addEventListener('orientationchange', function () { closedH = 0; window.__raiBaseH = 0; kickPin(2500); });
    window.addEventListener('pageshow', function () { kickPin(1500); });
    /* شبكة أمان: بنجيب الخانة في مجال النظر بنفسنا — شغالة حتى لو مفيش أي API
       بيقول إن الكيبورد فتح (WebView بيعمل pan بدل ما يصغّر الصفحة) */
    function anchorInput() {
      if (!pageHost) return;
      var vb = visibleBottom();
      var r = input.getBoundingClientRect();
      if (r.bottom > vb - 2 || r.top < 4) {
        try { input.scrollIntoView({ block: 'end', inline: 'nearest' }); }
        catch (e) { try { input.scrollIntoView(false); } catch (e2) {} }
      }
      kickPin(1200);
    }
    var anchorT = 0;
    function anchorSoon() { clearTimeout(anchorT); anchorT = setTimeout(anchorInput, 60); }
    input.addEventListener('focus', function () {
      setTimeout(anchorInput, 120); setTimeout(anchorInput, 400); setTimeout(anchorInput, 800); setTimeout(anchorInput, 1400);
    });
    input.addEventListener('input', anchorSoon);
    /* أي سكرول للصفحة نفسها (مش لمنطقة الرسائل) بيترجّع صفر فورًا —
       إلا وقت الكتابة، ساعتها بنسيب المتصفح يزحّط الخانة في مجال النظر */
    function keepPinned() {
      if (!document.body.classList.contains('rai-page-open')) return;
      if (document.activeElement === input) { anchorSoon(); return; }
      if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) {
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        applyKeyboard();
      }
    }
    window.addEventListener('scroll', keepPinned, { passive: true });
    document.addEventListener('focusin', function () { kickPin(1500); keepPinned(); });
    [0, 120, 400, 900, 1600, 2600].forEach(function (t) { setTimeout(function () { kickPin(600); }, t); });
    window.addEventListener('load', function () { kickPin(1200); });
    window.addEventListener('hashchange', function () { syncHeaderPin(); kickPin(1500); });
    /* ===== تشخيص مؤقت: ?debug=1 في اللينك ===== */
    if (/[?&]debug=1/.test(location.search)) {
      var dbg = document.createElement('div');
      dbg.id = 'rai-debug';
      dbg.style.cssText = 'position:fixed;top:6px;left:6px;z-index:99999;pointer-events:none;' +
        'background:rgba(0,0,0,.82);color:#ffd764;font:11px/1.5 monospace;padding:5px 7px;' +
        'border:1px solid rgba(212,175,55,.6);border-radius:8px;direction:ltr;text-align:left;white-space:pre';
      document.body.appendChild(dbg);
      var dbgT = setInterval(function () {
        if (!document.body.contains(dbg)) { document.body.appendChild(dbg); }
        var vv = window.visualViewport;
        var r = input.getBoundingClientRect();
        var fr = panel.querySelector('.rai-foot');
        dbg.textContent =
          'innerH ' + window.innerHeight +
          '\nvv.h   ' + (vv ? Math.round(vv.height) : '-') +
          '\nvv.top ' + (vv ? Math.round(vv.offsetTop) : '-') +
          '\ninputB ' + Math.round(r.bottom) +
          '\nfootB  ' + (fr ? Math.round(fr.getBoundingClientRect().bottom) : '-') +
          '\nvb     ' + visibleBottom() +
          '\nshift  ' + pinShift;
      }, 200);
    }
    /* الفحص الدوري — بيشتغل طول ما الصفحة مفتوحة */
    pinTimer = setInterval(function () {
      if (pageHost && !pageHost.hidden && !pageHost.hasAttribute('hidden')) applyKeyboard();
    }, 400);
  }

  if (!pageHost) {
    btn.addEventListener('click', function () { state.open ? closePanel() : openPanel(); });
    panel.querySelector('.rai-x').addEventListener('click', closePanel);
  } else {
    /* في وضع الصفحة: الأيقونة بتنقل على #assistant، والبانل ظاهر دايمًا */
    state.open = true;
    panel.classList.add('on');
  }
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
      return;
    }
    var fig = e.target.closest('.rai-fig');
    if (fig) {
      var d = null;
      try { d = JSON.parse(fig.getAttribute('data-fig') || 'null'); } catch (err) { d = null; }
      if (!d) return;
      if (e.target.closest('.rai-dl')) { downloadFig(d, 'png'); return; }
      if (e.target.closest('.rai-zoom') || e.target.closest('.rai-fig-svg')) openLb(d);
    }
  });

  document.getElementById('rai-lb-x').addEventListener('click', closeLb);
  document.getElementById('rai-lb-png').addEventListener('click', function () { downloadFig(lbFig, 'png'); });
  document.getElementById('rai-lb-svgdl').addEventListener('click', function () { downloadFig(lbFig, 'svg'); });
  lb.addEventListener('click', function (e) { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && lb.classList.contains('on')) closeLb(); });

  var rsT = null;
  window.addEventListener('resize', function () {
    if (!state.open) return;
    clearTimeout(rsT);
    rsT = setTimeout(function () { if (state.open && state.msgs.length) paint(); }, 280);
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

  window.RAFIQ_AI = {
    open: openPanel,
    close: closePanel,
    setChatReset: setChatReset,
    /* للاختبار: بنحط حالة "المرجع" زي ما الصفحة بتبدأ من غير قياس */
    _kbSet: function (baseline, latched) { closedH = baseline || 0; kbLatch = !!latched; lastAvail = -1; lastVb = -1; return true; },
    _kbProbe: function () {
      var vv = window.visualViewport;
      return {
        baseline: closedH, latched: kbLatch, innerH: window.innerHeight,
        vvH: vv ? Math.round(vv.height) : null, vvTop: vv ? Math.round(vv.offsetTop) : null,
        visibleBottom: visibleBottom(), panelBottom: Math.round(panel.getBoundingClientRect().bottom),
        panelH: Math.round(panel.offsetHeight), shift: pinShift
      };
    },
    clearChat: function () { state.msgs = []; try { localStorage.removeItem(STORE); } catch (e) {} paint(); },
    ask: function (t) { openPanel(); send(t); },
    /* تذكير جوه المساعد: بيضيف رسالة تذكير جاهزة (من غير أي نداء للموديل) */
    remind: function (text, opts) {
      var m = { role: 'assistant', text: String(text || 'تذكير'), at: Date.now() };
      state.msgs.push(m);
      save();
      if (opts && opts.silent) {
        if (state.open) bubble(m);
      } else {
        openPanel();
        bubble(m);
        speak(m.text);
      }
      return true;
    },
    api: AI_API,
    voice: { supported: !!SR, tts: function (on) { ttsOn = !!on; paintTts(); if (!ttsOn) stopSpeak(); } }
  };
})();
