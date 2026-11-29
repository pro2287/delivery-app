/* ============================================================
   مندوب — منطق التطبيق (Vanilla JS — من غير أي مكتبات)
   ============================================================
   - بيشتغل أوفلاين بالكامل: كل البيانات بتتحفظ على الموبايل
     الأول (IndexedDB، ولو فشل يبقى localStorage)، وبعدين
     بتتزامن مع Supabase لما النت يرجع والإعدادات تبقى موجودة.
   - ده مش تطبيق شركة ولا تطبيق عميل: مفيش عميل بيكتب حاجة هنا.
     المندوب هو اللي بيسجل الطرود وبيعلّم عليها بنفسه، لنفسه
     وللمشرف/الأدمن بتاعه.
   - الحسابات: إسلام هو الأدمن الوحيد (بيتعمل لوحده أول مرة،
     ESLAM / 2287 — وغيّر كلمة السر من الإعدادات)، والباقي
     مستخدمين عاديين من غير اختيار دور عند التسجيل. كل مستخدم
     يقدر يضيف مستخدم تحته، وبيشوف شغله وشغل اللي تحته بس.
     الأدمن بيشوف الكل. اللي بيظهر في التطبيق هو الاسم بس
     (مش اسم المستخدم).
   - كلمات السر بتتخزن كهاش SHA-256 — ده حل تجريبي (demo-grade)
     بس، والمصادقة الحقيقية بتيجي من Supabase Auth لما يتوصل.
   - GPS: التتبع شغال والمشوار مفتوح بس (foreground). الـ PWA
     مبيقدرش يتتبع GPS في الخلفية بشكل موثوق لما المتصفح يتقفل
     أو الموبايل ينام — عشان كده فيه بديل بعدّاد العربية وإدخال
     يدوي، ومصدر المسافة بيظهر في التقرير.
   - حساب التكلفة: صافي المكسب = إجمالي الأجر − بنزين − صيانة
     − إهلاك − مصاريف مشوار. البنزين بيتحسب من الكيلومترات
     (مش من مجموع التعبئات) عشان ميتخصمش مرتين. الصيانة بتتحسب
     لكل كم بطريقة الفترة (إجمالي الصيانة ÷ الكيلومترات في نفس
     الفترة) وبتتخصم كده، مش كمصروف يومي مباشر.
   - الأسعار (بنزين نوفمبر 2026: 92 = 22.25، 95 = 24.00،
     80 = 20.75، ديزل = 20.50 جنيه/لتر) لقطات تاريخية قابلة
     للتعديل — مش أسعار ثابتة. أجر الطرد بيتحدد من المشغّل،
     ومفيش سعر مخترع هنا.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- أدوات مساعدة ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>\"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmt(n) {
    if (n == null || isNaN(n)) return '—';
    return Number(n).toLocaleString('ar-EG', { maximumFractionDigits: 2 });
  }
  function fmtInt(n) {
    if (n == null || isNaN(n)) return '0';
    return Number(n).toLocaleString('ar-EG', { maximumFractionDigits: 0 });
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dateStr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function addDaysISO(iso, days) {
    var d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + days); return dateStr(d);
  }
  function niceDate(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T00:00:00');
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function niceTime(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function uid() {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }
  function num(v, def) {
    var n = parseFloat(v);
    return isNaN(n) ? (def || 0) : n;
  }

  // هاش كلمة السر (تجريبي): SHA-256 لو متاح، وإلا هاش بسيط.
  function hashPassword(pw) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pw))).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      });
    }
    var h = 5381; var s = String(pw);
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return Promise.resolve('fallback-' + h.toString(16));
  }

  function normalizePhone(p) {
    if (!p) return '';
    var s = String(p).replace(/[\s\-()]/g, '');
    s = s.replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
    if (s.indexOf('0020') === 0) s = '+20' + s.slice(4);
    return s;
  }
  function telLink(p) { var n = normalizePhone(p); return n ? 'tel:' + n : ''; }
  function waLink(p) {
    var n = normalizePhone(p).replace(/^\+/, '').replace(/^0/, '20');
    return n ? 'https://wa.me/' + n : '';
  }
  function mapsQuery(p) {
    var q = [p.address, p.landmark, p.district, p.governorate].filter(Boolean).join('، ');
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q || p.recipient_name);
  }
  function haversineKm(a, b) {
    var R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  /* ============================================================
     طبقة البيانات المحلية — IndexedDB مع بديل localStorage
     (نفس نمط محصولي، مخازن مختلفة)
     ============================================================ */
  var DB_NAME = 'delivery-courier';
  var DB_VERSION = 2;
  var STORES = ['users', 'parcels', 'assignments', 'events', 'expenses', 'fuel', 'trips', 'settings', 'outbox'];
  var LS_PREFIX = 'dc_ls_';
  var SESSION_KEY = 'dc_session_user_id';

  var idb = null, idbFailed = false;

  function idbOpen() {
    return new Promise(function (resolve) {
      if (idb) return resolve(idb);
      if (idbFailed || !('indexedDB' in window)) return resolve(null);
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { idbFailed = true; return resolve(null); }
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        STORES.forEach(function (s) { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); });
      };
      req.onsuccess = function (e) { idb = e.target.result; resolve(idb); };
      req.onerror = function () { idbFailed = true; resolve(null); };
      req.onblocked = function () { idbFailed = true; resolve(null); };
    });
  }
  function lsRead(store) {
    try { return JSON.parse(localStorage.getItem(LS_PREFIX + store) || '[]'); } catch (e) { return []; }
  }
  function lsWrite(store, rows) {
    try { localStorage.setItem(LS_PREFIX + store, JSON.stringify(rows)); } catch (e) { /* مساحة ممتلئة */ }
  }
  function dbPut(store, record) {
    return idbOpen().then(function (db) {
      if (db) {
        return new Promise(function (resolve) {
          var tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).put(record);
          tx.oncomplete = function () { resolve(record); };
          tx.onerror = function () {
            var rows = lsRead(store).filter(function (r) { return r.id !== record.id; });
            rows.push(record); lsWrite(store, rows); resolve(record);
          };
        });
      }
      var rows = lsRead(store).filter(function (r) { return r.id !== record.id; });
      rows.push(record); lsWrite(store, rows);
      return record;
    });
  }
  function dbGetAll(store) {
    return idbOpen().then(function (db) {
      if (db) {
        return new Promise(function (resolve) {
          var req = db.transaction(store, 'readonly').objectStore(store).getAll();
          req.onsuccess = function () { resolve(req.result || []); };
          req.onerror = function () { resolve(lsRead(store)); };
        });
      }
      return lsRead(store);
    });
  }
  function dbGet(store, id) {
    return dbGetAll(store).then(function (rows) {
      for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === String(id)) return rows[i];
      return null;
    });
  }
  function dbDelete(store, id) {
    return idbOpen().then(function (db) {
      if (db) {
        return new Promise(function (resolve) {
          var tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).delete(id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      }
      lsWrite(store, lsRead(store).filter(function (r) { return String(r.id) !== String(id); }));
      return true;
    });
  }
  function dbClearAll() {
    return Promise.all(STORES.map(function (s) {
      return idbOpen().then(function (db) {
        if (db) return new Promise(function (res) { var tx = db.transaction(s, 'readwrite'); tx.objectStore(s).clear(); tx.oncomplete = function () { res(true); }; tx.onerror = function () { res(false); }; });
        lsWrite(s, []); return true;
      });
    }));
  }

  /* ---------- قائمة انتظار المزامنة (outbox) ---------- */
  function enqueueOutbox(table, record) {
    var item = { id: uid(), table: table, record: record, created_at: new Date().toISOString() };
    return dbPut('outbox', item).then(updateSyncBadge);
  }
  function saveRecord(store, record) {
    record.updated_at = new Date().toISOString();
    return dbPut(store, record).then(function (r) { enqueueOutbox(store, r); return r; });
  }

  /* ---------- الجلسة والمستخدم الحالي ---------- */
  var currentUser = null;
  function getSessionId() { try { return localStorage.getItem(SESSION_KEY) || ''; } catch (e) { return ''; } }
  function setSessionId(id) { try { if (id) localStorage.setItem(SESSION_KEY, id); else localStorage.removeItem(SESSION_KEY); } catch (e) {} }

  var ROLE_LABEL = { main_admin: 'الأدمن الرئيسي', admin: 'أدمن', courier: '' };
  // النموذج النهائي للحسابات (28 نوفمبر 2026): إسلام هو الأدمن
  // الوحيد، والباقي كلهم مستخدمين عاديين — مفيش "أدمن فرعي" ولا
  // اختيار دور عند التسجيل. كل مستخدم يقدر يضيف مستخدم تحته،
  // وبيشوف شغله وشغل اللي تحته بس. الأدمن بيشوف الكل.
  var STATUS_LABEL = {
    pending: 'مستلم', assigned: 'متوزع', delivered: 'اتسلم ✓', failed: 'فشل ✗',
    rejected: 'مرفوضة ✗',
    rescheduled: 'اتأجل', returned: 'رجع', handed: 'اتسلم لمندوب'
  };

  /* ---------- نصوص الواجهة القابلة للتعديل (الأدمن الرئيسي بس) ----------
     كل الكتابات اللي في الواجهة بتتقرا من الكائن ده. الأدمن الرئيسي
     بيعدّلها من شاشة "تعديل الواجهة"، وبتتحفظ محليًا في مخزن settings
     (id = 'ui_text') وبتتزامن لاحقًا عبر جدول app_settings في Supabase.
     أسباب الرفض = 5 بالظبط + "غير ذلك" — ممنوع تزويد القايمة من الكود. */
  var DEFAULT_UI_TEXT = {
    app_name: 'مندوب',
    tagline: 'استلم • سلّم • علّم • احسب فلوسك',
    shipments_label: 'شحنات اليوم',
    shipments_title: '📦 شحنات اليوم',
    pending_label: 'الحاجات المعلّقة',
    pending_title: '⏳ الحاجات المعلّقة',
    reports_label: 'حساب اليوم والتقارير',
    reports_title: '💰 حساب اليوم والتقارير',
    costs_label: 'تكاليفي',
    money_title: '💵 تقرير الفلوس',
    rejected_title: '❌ تقرير المرفوضات',
    daily_title: '📅 تقرير يومي',
    monthly_title: '🗓️ تقرير شهري',
    rejection_reasons: [
      { key: 'refused_customer', label: 'العميل رفض الاستلام', icon: '🙅' },
      { key: 'damaged', label: 'المنتج مكسور أو تالف', icon: '📦' },
      { key: 'not_available', label: 'العميل مش موجود', icon: '🚪' },
      { key: 'late', label: 'تأخر الموعد', icon: '⏰' },
      { key: 'wrong_address', label: 'العنوان غلط أو ناقص', icon: '📍' }
    ],
    rejection_other_label: 'غير ذلك'
  };
  var uiText = JSON.parse(JSON.stringify(DEFAULT_UI_TEXT));
  var selectedRejectReason = '', selectedRejectCustom = '';

  function loadUiText() {
    return dbGet('settings', 'ui_text').then(function (rec) {
      if (rec && rec.value) {
        try {
          var parsed = JSON.parse(rec.value);
          uiText = Object.assign(JSON.parse(JSON.stringify(DEFAULT_UI_TEXT)), parsed);
          if (!Array.isArray(uiText.rejection_reasons) || uiText.rejection_reasons.length !== 5) {
            uiText.rejection_reasons = DEFAULT_UI_TEXT.rejection_reasons;
          }
          // ترحيل الاسم: نسخة قديمة حفظت اسم التطبيق "دليفري المندوب" —
          // الاسم الجديد "مندوب" (لو المستخدم غيّر الاسم بنفسه لحاجة تانية، بتفضل زي ما هي)
          if (uiText.app_name === 'دليفري المندوب') {
            uiText.app_name = 'مندوب';
            saveUiText();
          }
        } catch (e) { /* قيمة تالفة — ارجع للافتراضي */ }
      }
      applyUiText();
      return uiText;
    });
  }
  function saveUiText() {
    var rec = { id: 'ui_text', key: 'ui_text', value: JSON.stringify(uiText), updated_at: new Date().toISOString() };
    return dbPut('settings', rec).then(function (r) {
      enqueueOutbox('app_settings', rec);
      applyUiText();
      return r;
    });
  }
  function applyUiText() {
    document.title = uiText.app_name;
    var nameEl = $('#app-name'); if (nameEl) nameEl.textContent = uiText.app_name;
    var tagEl = $('#app-tagline'); if (tagEl) tagEl.textContent = uiText.tagline;
    var lName = $('#landing-name'); if (lName) lName.textContent = uiText.app_name;
    var lTag = $('#landing-tagline'); if (lTag) lTag.textContent = uiText.tagline;
    $$('[data-ui-key]').forEach(function (el) {
      var k = el.dataset.uiKey;
      if (uiText[k]) el.textContent = uiText[k];
    });
  }
  function rejectionLabel(key, custom) {
    if (!key) return '';
    if (key === 'other') return (uiText.rejection_other_label || 'غير ذلك') + (custom ? ' — ' + custom : '');
    var found = null;
    (uiText.rejection_reasons || []).forEach(function (r) { if (r.key === key) found = r; });
    if (found) return found.label;
    return FAILURE_LABEL[key] || key; // توافق مع أحداث قديمة
  }
  function parcelDay(p) {
    return p.delivery_date || (p.created_at || '').slice(0, 10);
  }
  var FAILURE_LABEL = {
    not_available: 'محدش موجود', unreachable: 'العميل مش بيرد', wrong_address: 'العنوان ناقص / غلط',
    refused: 'العميل رفض', cod_not_ready: 'فلوس التحصيل مش جاهزة', closed: 'المكان مقفول',
    out_of_area: 'برّه النطاق', damaged: 'الطرد تالف', reschedule_request: 'طلب ميعاد تاني'
  };
  var CAT_LABEL = {
    oil: '🛢️ زيت', tyre: '🛞 كاوتش', repair: '🔧 تصليح', service: '🧰 صيانة',
    toll: '🛣️ كارتة', parking: '🅿️ ركنة', phone: '📱 تليفون', handover: '💸 تسليم فلوس', other: '🍔 مصروف تاني'
  };
  var MAINT_CATS = ['oil', 'tyre', 'repair', 'service'];
  var OTHER_CATS = ['toll', 'parking', 'phone', 'other'];

  /* ---------- المنوفية: المراكز والقرى الرسمية ----------
     القوائم من البوابة الإلكترونية لمحافظة المنوفية وويكيبيديا
     العربية (التقسيم الإداري لكل مركز) — "غير ذلك" بتغطي أي قرية
     ناقصة. القرى بتتخزن محليًا فالفورم بيشتغل أوفلاين. */
  var MONUFIA_CENTERS = ['السادات', 'شبين الكوم', 'تلا', 'منوف', 'الشهداء', 'أشمون', 'قويسنا', 'الباجور', 'بركة السبع', 'سرس الليان'];
  var MONUFIA_VILLAGES = {
    'السادات': ['مدينة السادات', 'الخطاطبة البلد', 'الخطاطبة المحطة', 'أبو نشابة', 'الأخماس', 'الجيار', 'الطرانة', 'منشأة سرور', 'كفر داود', 'السلام'],
    'شبين الكوم': ['مدينة شبين الكوم', 'إصطباري', 'شبرا خلفون', 'الدلتون', 'الراهب', 'كفر العجايزة', 'العسالتة', 'ميت مسعود', 'كفر دقماق', 'البتانون', 'الكوم الأخضر', 'كفر طنبدي', 'ميت موسى', 'بتبس', 'السكرية', 'المصيلحة', 'ميت خلف', 'زوير', 'سلكا', 'ميت الموز', 'بخاتي', 'منشأة بخاتي', 'كفر الشيخ خليل', 'طنبدي', 'كفر البتانون', 'الماي', 'دكما', 'شنوفة', 'منشأة شنوان', 'مليج', 'حصة مليج', 'ميت عافية', 'شبرا باص', 'منشأة الشريكين', 'منشأة عصام', 'شنوان', 'كفر شنوان'],
    'تلا': ['مدينة تلا', 'صفط جدام', 'جدام', 'بمم', 'الكمايشة', 'شبرا بتوش', 'كفر السادات', 'كفر العلوي', 'ميت الكرام', 'بابل', 'زنارة', 'كفر قرشوم', 'كوم الشيخ عبيد', 'منشأة محمد', 'بروى', 'كوم مازن', 'كفر محمد', 'زاوية بمم', 'قشطوخ', 'البندارية', 'كفر الشيخ شحاتة', 'طوخ دلكة', 'منية طوخ دلكة', 'كفر عسكر', 'كفر السكرية', 'سماليج', 'كفر سماليج', 'كفر جنزور', 'كفر ربيع', 'كمشيش', 'كفر صناديد', 'كفر العرب البحري', 'كفر الشرفا الغربي', 'زرقان', 'كفر زرقان', 'طنوب', 'كفر طنوب', 'ميت أبو الكوم', 'كفر ميت أبو الكوم', 'طبلوها', 'كفر طبلوها', 'القلشي', 'كفر القلشي', 'كفر بتبس', 'كفر حمام', 'منشأة السلام', 'منشأة الطوخي', 'المصارية'],
    'منوف': ['مدينة منوف', 'منشأة سلطان', 'تتا', 'غمرين', 'منشأة غمرين', 'سنجرج', 'كفر سنجرج', 'طملاي', 'شبشير طملاي', 'برهيم', 'زاوية رزين', 'سدود', 'فيشا الكبرى', 'كفر فيشا', 'الحامول', 'دمليج', 'كفر دمليج', 'كفر السنابسة', 'صنصفط', 'دبركي', 'شبرا بلولة', 'كفر شبرا بلولة', 'كمشيش', 'جزي', 'هيت', 'سروهيت', 'ميت ربيعة', 'كفر رماح', 'الكوم الأحمر', 'العامرة', 'كفر العامرة', 'بهواش', 'بلمشت', 'كفر بلمشت', 'لبيشة', 'كفر سليمان سلامة', 'كفر العشري', 'الأميرة'],
    'الشهداء': ['مدينة الشهداء', 'دنشواي', 'أبو كلس', 'دناصور', 'أبشادي', 'كفر عشما', 'عشما', 'العراقية', 'كفر الجلابطة', 'سلامون بحري', 'سلامون قبلي', 'زاوية الناعورة', 'نادر', 'جزيرة الحجر', 'منشأة السادات', 'كفر دنشواي', 'زاوية البقلي', 'عمروس', 'بشتامي', 'ساحل الجوابر', 'شمياطس', 'كفر الجمالة', 'سرسموس', 'كفر سرسموس', 'دراجيل', 'كفر السوالمية', 'كفر الشبع', 'كفر حجازي'],
    'أشمون': ['مدينة أشمون', 'أبو رقبة', 'أبو عوالى', 'الأنجب', 'الحلواصى', 'البرانية', 'الخور', 'الغنامية', 'الفرعونية', 'القناطرين', 'الكوادى', 'النعناعية', 'براشيم', 'بوهة شطانوف', 'جريس', 'دروة', 'دلهوم', 'رملة الأنجب', 'ساقية أبو شعرة', 'ساقية المنقدى', 'سبك الأحد', 'سمادون', 'سملاى', 'سنتريس', 'سهواج', 'شطانوف', 'شعشاع', 'شما', 'شنشور', 'شنواى', 'شوشاى', 'صراوة', 'طليا', 'طهواى', 'قورص', 'كفر أبو رقبة', 'كفر أبو محمود', 'كفر الحما', 'كفر السيد', 'كفر الطراينة', 'كفر الغريب', 'كفر الفرعونية', 'كفر صراوة', 'كفر قورص', 'كفر عون', 'كفر منصور', 'كوم عياد', 'لبيشة', 'مجيريا', 'محلة سبك', 'منشأة جريس', 'منيل جويدة', 'منيل دويب', 'منيل عمروس', 'مونسة', 'كفر مجاهد', 'كفر عطا', 'كفر شطانوف', 'كفر الشيخ سرحان', 'كفر البدارنة', 'سمان', 'منيل عروس'],
    'قويسنا': ['مدينة قويسنا', 'إبنهس', 'أجهور الرمل', 'أشليم', 'أم خنان', 'بجيرم', 'برة العجوز', 'بقسا', 'بني غريان', 'دملو', 'دمهوج', 'الرمالي', 'شبرا قبالة', 'شبرا بخوم', 'شرانيس', 'شمنديل', 'طه شبرا', 'العجايزة', 'منشأة أبو ذكري', 'عرب الرمل', 'قويسنا البلد', 'كفر إبنهس', 'كفر أبو الحسن', 'كفر أشليم', 'كفر الأكرم', 'كفر السلامية', 'كفر الشيخ إبراهيم', 'كفر العرب القبلي', 'كفر المنشى', 'كفر بني غريان', 'كفر زين الدين', 'كفر طه شبرا', 'كفر ميت العبسي', 'كفر ميت سراج', 'كفر هلال', 'كفر وهب', 'كفور الرمل', 'مصطاى', 'منشأة الشهيد عبد المنعم رياض', 'منشية العرب', 'منشأة دملو', 'ميت أبو شيخة', 'ميت العبسي', 'ميت العز', 'ميت القصرى', 'ميت بره', 'ميت سراج', 'كفر عبده', 'كفر أبشيش', 'منشأة أم خنان'],
    'الباجور': ['مدينة الباجور', 'سبك الضحاك', 'إبخاص', 'القرنين', 'كفر القرنين', 'منشأة سيف', 'البرانقة', 'كفر سبك', 'مناوهلة', 'كفر مناوهلة', 'كوم الضبع', 'المقاطع', 'الأطارشة', 'المنشأة الجديدة', 'إسطنها', 'أبشيش', 'تلبنت أبشيش', 'منشأة مسجد الخضر', 'ميت الوسطى', 'بهناي', 'بير شمس', 'الكتامية', 'أسريجة', 'كفر محمود', 'جروان', 'زاوية جروان', 'شبرا زنجي', 'كفر شبرا زنجي', 'بي العرب', 'أبو سنيطة', 'كفر سنجلف القديم', 'كفر الغنامية', 'مشيرف', 'مسجد الخضر', 'ميت البيضا', 'العطف', 'كفر الخضرة', 'الخضرة', 'سمان', 'ميت عفيف', 'كفر الدوار', 'الجزيرة الشرقية', 'فيشا الصغرى', 'كفر سنجلف الجديد', 'تلوانة', 'قلتى الكبرى', 'كفر الباجور', 'سنجلف'],
    'بركة السبع': ['مدينة بركة السبع', 'ديا الكوم', 'طنبشا', 'طوخ طنبشا', 'كفر عليم', 'هورين', 'كفر هورين', 'كفر نفرة البحري', 'كفر الشيخ طعيمة', 'أبجول', 'الحلامشة', 'كلابشو', 'أبو مشهور', 'كفر هلال', 'كفر الحمادية', 'ميت فارس', 'ميت أم صالح', 'كفر مليج', 'الغوري', 'الدبايبة', 'شنتنا الحجر', 'جنزور', 'منشأة الرافعي', 'الروضة', 'الشهيد فكري'],
    'سرس الليان': ['مدينة سرس الليان']
  };
  /* إجمالي مبلغ الشحنة — اللي المفروض يستلمه من العميل. الطرود
     القديمة مفيهاش total_amount، فبنرجع لـ cod_amount. */
  function totalOf(p) { return num(p.total_amount != null && p.total_amount !== '' ? p.total_amount : p.cod_amount); }
  /* اسم القرية للعرض: "غير ذلك" بتعرض الاسم المكتوب يدوي */
  function villageLabel(p) {
    if (!p) return '';
    if (p.village === 'other') return p.village_custom || 'قرية تانية';
    return p.village || p.district || '';
  }

  /* ---------- شجرة المستخدمين: مين يشوف مين ----------
     الأدمن الوحيد (إسلام) بيشوف الكل. أي مستخدم تاني بيشوف
     شغله وشغل المستخدمين اللي تحته بس (من الشجرة). */
  function descendantsOf(users, rootId) {
    var out = [rootId], queue = [rootId];
    while (queue.length) {
      var cur = queue.shift();
      users.forEach(function (u) { if (u.parent_id === cur && out.indexOf(u.id) === -1) { out.push(u.id); queue.push(u.id); } });
    }
    return out;
  }
  function isMainAdmin(u) { return !!u && u.role === 'main_admin'; }
  function isAdmin(u) { return !!u && (u.role === 'main_admin' || u.role === 'admin'); }
  function visibleUserIds(me, users) {
    if (!me) return [];
    if (isAdmin(me)) return users.map(function (u) { return u.id; });
    return descendantsOf(users, me.id); // أنا + اللي تحتي
  }
  function visibleParcels(me, users, parcels) {
    if (!me) return [];
    if (isAdmin(me)) return parcels;
    var ids = visibleUserIds(me, users);
    return parcels.filter(function (p) {
      return ids.indexOf(p.assigned_to) !== -1 || ids.indexOf(p.created_by) !== -1 || ids.indexOf(p.handed_to) !== -1;
    });
  }
  // أي مستخدم مسجّل دخول يقدر يعمل حساب لحد تحته — مفيش دور
  // بيتختار عند التسجيل، والفرق بس في اللي بيعمله (بيوصّل
  // بنفسه ولا بيسلّم للي تحته)، مش في لافتة على الحساب.
  function canCreateRole(me, role) {
    return !!me;
  }
  function canAssign(me) { return !!me; }

  /* ---------- إعدادات المركبة والتكاليف ---------- */
  var FUEL_PRICES = { '92': 22.25, '95': 24.00, '80': 20.75, 'diesel': 20.50 };
  var DEFAULT_KML = { motorcycle: 30, car: 15 };

  function defaultVehicle(user) {
    var vt = (user && user.vehicle_type) || 'motorcycle';
    return {
      id: 'vehicle_' + (user ? user.id : 'default'),
      user_id: user ? user.id : null,
      vehicle_type: vt,
      fuel_type: '92',
      fuel_price_per_litre: FUEL_PRICES['92'],
      km_per_litre: DEFAULT_KML[vt] || 30,
      purchase_price: null, resale_value: null, lifetime_km: null,
      monthly_depreciation: null, fee_per_parcel: 0
    };
  }
  function getVehicleSettings(userId) {
    return dbGet('settings', 'vehicle_' + userId).then(function (rec) {
      if (rec) return rec;
      return dbGetAll('users').then(function (users) {
        var u = null;
        users.forEach(function (x) { if (x.id === userId) u = x; });
        return defaultVehicle(u);
      });
    });
  }
  function saveVehicleSettings(rec) { return dbPut('settings', rec).then(function (r) { enqueueOutbox('vehicle_settings', r); return r; }); }

  /* ---------- تعلّم كم/لتر من التعبئات ---------- */
  function learnedKmL(fuelLogs) {
    var logs = fuelLogs.filter(function (f) { return f.odometer_km != null && f.litres > 0; })
      .sort(function (a, b) { return a.odometer_km - b.odometer_km; });
    if (logs.length < 2) return null;
    var totalKm = 0, totalL = 0;
    for (var i = 1; i < logs.length; i++) {
      var dKm = logs[i].odometer_km - logs[i - 1].odometer_km;
      if (dKm > 0 && dKm < 2000) { totalKm += dKm; totalL += logs[i].litres; }
    }
    if (totalL <= 0 || totalKm <= 0) return null;
    return { kml: totalKm / totalL, km: totalKm, litres: totalL, points: logs.length };
  }

  /* ---------- كيلومترات اليوم ومصدرها ---------- */
  var DISTANCE_SOURCE_LABEL = { gps: 'GPS', odometer: 'فرق العداد', manual: 'يدوي', planned: 'مخططة', areas: 'تقدير بالمناطق' };
  function dayKmInfo(trips) {
    var km = 0, by = {};
    (trips || []).forEach(function (t) {
      var d = num(t.distance_km); km += d;
      var k = t.distance_source || 'manual';
      by[k] = (by[k] || 0) + d;
    });
    var parts = Object.keys(by).map(function (k) { return (DISTANCE_SOURCE_LABEL[k] || k) + ': ' + fmt(by[k]) + ' كم'; });
    return { km: km, bySource: by, label: parts.join('، ') };
  }

  /* ---------- تكلفة البنزين الفعلية لكل كم — "التعبئة بتتقسم على الأيام" ----------
     بناخد آخر دورة تعبئة مكتملة (من تعبئة للتعبئة اللي بعدها):
     - بالعداد: مبلغ التعبئة الأولى ÷ الكيلومترات بين قراءتي العداد.
     - بالمشاوير: مبلغ التعبئة الأولى ÷ الكيلومترات اللي اتسجلت بين التعبئتين.
     ليه مش "مبلغ آخر تعبئة ÷ الكيلومترات من ساعتها"؟ لأن التانك لسه فيه
     بنزين — القسمة دي بتحمّل أول يوم تمن التانك كله. الدورة المكتملة هي
     الرقم الصح، وبيتطبق على الأيام اللي بعدها لحد التعبئة الجاية.
     لو لسه مفيش دورتين (تعبئة واحدة بس)، بنرجع null والتقرير بيستخدم
     تقدير السعر ÷ كم/لتر — فاليوم اللي فيه كيلومترات من غير تعبئة
     بيظهر فيه تكلفة بنزين برضه، مش صفر. */
  function actualFuelPerKm(userId, fuelLogs, trips) {
    var logs = (fuelLogs || []).filter(function (f) { return f.user_id === userId && num(f.amount) > 0; })
      .sort(function (a, b) { return String(a.logged_at).localeCompare(String(b.logged_at)); });
    if (logs.length < 2) return null;
    var last = logs[logs.length - 1], prev = logs[logs.length - 2];
    var kmBetween = null, method = '';
    if (prev.odometer_km != null && last.odometer_km != null) {
      kmBetween = num(last.odometer_km) - num(prev.odometer_km);
      method = 'odometer';
    } else {
      var from = new Date((prev.logged_at || '').slice(0, 10) + 'T00:00:00').getTime();
      var to = new Date((last.logged_at || '').slice(0, 10) + 'T00:00:00').getTime();
      kmBetween = 0;
      (trips || []).forEach(function (t) {
        if (t.user_id !== userId) return;
        var day = new Date((t.started_at || '').slice(0, 10) + 'T00:00:00').getTime();
        if (day >= from && day <= to) kmBetween += num(t.distance_km);
      });
      method = 'trips';
    }
    if (!(kmBetween > 0)) return null;
    return {
      perKm: num(prev.amount) / kmBetween, method: method,
      note: 'من تعبئة ' + fmtInt(prev.amount) + ' جنيه ÷ ' + fmt(kmBetween) + ' كم لحد التعبئة اللي بعدها'
    };
  }

  /* ---------- حساب التكلفة ---------- */
  // بيرجع تفصيلة التكلفة لمسافة معينة، مع مصدر كل رقم.
  function costBreakdown(vehicle, km, maintPerKm, otherExpenses, days, fuelPerKmOverride) {
    var kml = vehicle.km_per_litre || DEFAULT_KML[vehicle.vehicle_type] || 30;
    var price = vehicle.fuel_price_per_litre || FUEL_PRICES['92'];
    // لو فيه تكلفة فعلية من التعبئات (actualFuelPerKm) بتتغلب على التقدير
    var fuelPerKm = (fuelPerKmOverride != null && fuelPerKmOverride > 0) ? fuelPerKmOverride : price / kml;
    var fuel = km * fuelPerKm;
    var maint = (maintPerKm != null) ? km * maintPerKm : 0;
    var deprPerKm = null, depr = 0, deprNote = '';
    if (vehicle.purchase_price && vehicle.resale_value != null && vehicle.lifetime_km) {
      deprPerKm = (vehicle.purchase_price - vehicle.resale_value) / vehicle.lifetime_km;
      depr = km * deprPerKm;
      deprNote = 'لكل كم';
    } else if (vehicle.monthly_depreciation) {
      depr = (vehicle.monthly_depreciation / 30) * (days || 1);
      deprNote = 'حصة يومية من الإهلاك الشهري';
    }
    return {
      km: km, kml: kml, price: price, fuelPerKm: fuelPerKm, fuel: fuel, fuelMethod: (fuelPerKmOverride != null && fuelPerKmOverride > 0) ? 'actual' : 'estimate',
      maintPerKm: maintPerKm, maint: maint,
      deprPerKm: deprPerKm, depr: depr, deprNote: deprNote,
      other: otherExpenses || 0,
      total: fuel + maint + depr + (otherExpenses || 0)
    };
  }
  function maintenancePerKm(expenses, trips, days) {
    var since = new Date(); since.setDate(since.getDate() - (days || 30));
    var maintSum = 0;
    expenses.forEach(function (e) {
      if (MAINT_CATS.indexOf(e.category) !== -1 && new Date(e.expense_date + 'T00:00:00') >= since) maintSum += num(e.amount);
    });
    var km = 0;
    trips.forEach(function (t) { if (new Date(t.started_at) >= since) km += num(t.distance_km); });
    if (km <= 0) return { perKm: null, maintSum: maintSum, km: km };
    return { perKm: maintSum / km, maintSum: maintSum, km: km };
  }

  /* ============================================================
     التنقل بين الشاشات
     ============================================================ */
  var currentScreen = 'home';
  var parcelsFilter = 'today';
  var reportRange = 'day';
  var reportTab = 'daily'; // daily | monthly | rejected | money
  var reportRunToken = 0; // آخر تشغيل تقرير بس هو اللي يكتب النتيجة (عشان تشغيل قديم متأخر ما يكتبش فوق تشغيل أحدث)
  var lastReportText = '';
  var lastReportRows = [];
  var currentParcelId = null;
  var selectedAssign = {};

  function showScreen(name) {
    // الأدمن مشرف بس: شاشات التوصيل والمركبة والتكاليف مش بتاعته.
    // بس "تسجيل طرد جديد" مسموحة له — هو اللي بيستلم الشحنات من الشركة
    // ويسجّلها بنفسه وبعدين يوزّعها على المناديب (دي شغلته مش توصيل).
    if (currentUser && isAdmin(currentUser) &&
        ['costs', 'trip', 'fuel', 'expenses', 'vehicle', 'scan'].indexOf(name) !== -1) {
      name = 'home';
    }
    // من غير دخول: الصفحة الرئيسية والتسجيل وإنشاء الحساب بس
    if (!currentUser && ['home', 'shipments', 'pending', 'costs', 'edit-ui', 'parcels', 'parcel-add', 'parcel-detail', 'scan', 'assign', 'users', 'user-add', 'trip', 'fuel', 'expenses', 'vehicle', 'reports', 'settings', 'my-parcels', 'account', 'admin'].indexOf(name) !== -1) {
      name = 'landing';
    }
    currentScreen = name;
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.dataset.screen === name); });
    $$('.bottom-nav button').forEach(function (b) { b.classList.toggle('active', b.dataset.goto === name); });
    var nav = $('.bottom-nav');
    if (nav) nav.style.display = (currentUser && ['landing', 'login', 'register'].indexOf(name) === -1) ? '' : 'none';
    var navAdmin = $('#nav-admin');
    if (navAdmin) navAdmin.hidden = !(currentUser && isAdmin(currentUser));
    // تاب admin للأدمن بس — غيره بيرجع للرئيسية
    if (name === 'admin' && !(currentUser && isAdmin(currentUser))) name = 'home';
    window.scrollTo(0, 0);
    stopScan();
    if (name === 'home') renderDashboard();
    if (name === 'my-parcels') { renderMyParcels(); initTripBox(); }
    if (name === 'account') renderAccount();
    if (name === 'admin') renderAdmin();
    if (name === 'shipments') renderShipments();
    if (name === 'pending') renderPending();
    if (name === 'costs') applyUiText();
    if (name === 'edit-ui') renderEditUi();
    if (name === 'parcel-add') initParcelForm();
    if (name === 'parcels') renderParcels();
    if (name === 'parcel-detail') renderParcelDetail();
    if (name === 'assign') renderAssign();
    if (name === 'users') renderUsers();
    if (name === 'user-add') renderUserAdd();
    if (name === 'trip') renderTrip();
    if (name === 'fuel') renderFuel();
    if (name === 'expenses') renderExpenses();
    if (name === 'vehicle') renderVehicle();
    if (name === 'reports') renderReports();
    if (name === 'settings') renderSettings();
    if (name === 'scan') renderScan();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-goto]');
    if (t) { e.preventDefault(); showScreen(t.dataset.goto); }
  });

  /* ============================================================
     المزامنة (Supabase — اختياري) وحالة الاتصال
     ============================================================ */
  var supabaseClient = null;
  function loadSupabaseLib() {
    return new Promise(function (resolve) {
      if (window.supabase) return resolve(window.supabase);
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
      s.onload = function () { resolve(window.supabase); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
  }
  function supabaseConfigured() {
    return !!(window.DELIVERY_CONFIGURED && window.DELIVERY_CONFIG && window.DELIVERY_CONFIG.supabaseUrl);
  }

  // الأعمدة المسموح مزامنتها لكل جدول في Supabase (مطابقة لـ supabase/schema.sql).
  // أي حقل محلي زيادة (مثل _route_order) مبيتبعتش عشان الـ upsert ميفشلش.
  var SYNC_COLUMNS = {
    users: ['id', 'username', 'display_name', 'password_hash', 'role', 'parent_id', 'phone', 'vehicle_type', 'active', 'created_at'],
    parcels: ['id', 'awb', 'recipient_name', 'recipient_phone', 'address', 'landmark', 'district', 'governorate', 'village', 'village_custom', 'lat', 'lng', 'parcel_value', 'cod_amount', 'total_amount', 'fee', 'status', 'failure_reason', 'rejection_reason', 'rejection_custom', 'delivery_date', 'received_date', 'assigned_to', 'handed_to', 'created_by', 'created_at', 'updated_at'],
    assignments: ['id', 'parcel_id', 'from_user_id', 'to_user_id', 'assigned_at'],
    events: ['id', 'parcel_id', 'user_id', 'status', 'failure_reason', 'rejection_reason', 'rejection_custom', 'cod_collected', 'note', 'photo_data', 'lat', 'lng', 'event_at', 'synced_at'],
    expenses: ['id', 'user_id', 'category', 'amount', 'note', 'receipt_photo', 'expense_date', 'created_at'],
    fuel: ['id', 'user_id', 'litres', 'amount', 'price_per_litre', 'odometer_km', 'fuel_type', 'logged_at'],
    trips: ['id', 'user_id', 'vehicle_type', 'started_at', 'ended_at', 'distance_km', 'distance_source', 'odometer_start', 'odometer_end', 'created_at'],
    vehicle_settings: ['user_id', 'vehicle_type', 'fuel_type', 'fuel_price_per_litre', 'km_per_litre', 'purchase_price', 'resale_value', 'lifetime_km', 'monthly_depreciation', 'fee_per_parcel', 'updated_at'],
    app_settings: ['key', 'value', 'updated_at']
  };
  // delivery_events هو اسم الجدول في السحابة، و events هو اسم المخزن المحلي
  function sanitizeForSync(table, record) {
    if (table === 'app_settings') {
      return { key: record.key || 'ui_text', value: record.value || '', updated_at: record.updated_at };
    }
    var supaTable = table === 'events' ? 'delivery_events' : table;
    var cols = SYNC_COLUMNS[supaTable] || SYNC_COLUMNS[table];
    if (!cols) return null;
    var out = {};
    cols.forEach(function (c) { if (record[c] !== undefined) out[c] = record[c]; });
    // vehicle_settings مفتاحها user_id مش id المحلي
    if (table === 'vehicle_settings' && !out.user_id && record.user_id) out.user_id = record.user_id;
    return out;
  }
  function updateSyncBadge() {
    var badge = $('#sync-status');
    if (!badge) return Promise.resolve();
    return dbGetAll('outbox').then(function (items) {
      var pending = items.length;
      if (!navigator.onLine) {
        badge.textContent = pending ? ('أوفلاين • ' + fmtInt(pending) + ' بانتظار المزامنة') : 'أوفلاين';
        badge.dataset.state = 'offline';
      } else if (!supabaseConfigured()) {
        badge.textContent = pending ? ('وضع محلي • ' + fmtInt(pending) + ' محفوظة') : 'وضع محلي';
        badge.dataset.state = 'local';
      } else {
        badge.textContent = pending ? ('متصل • ' + fmtInt(pending) + ' بانتظار المزامنة') : 'متصل ✓';
        badge.dataset.state = pending ? 'syncing' : 'online';
      }
      var note = $('#offline-note');
      if (note) note.classList.toggle('is-offline', !navigator.onLine);
    });
  }
  /* المزامنة التلقائية: كل تغيير أوفلاين بيدخل الـ outbox، وأول ما
     النت يرجع التطبيق بيزامن لوحده من غير ما المستخدم يطلب —
     من غير تنبيهات مزعجة (silent). الشارة في الهيدر بتوضح العدد
     اللي لسه مستني. لو Supabase مش متوصّل أصلًا، مفيش حاجة تتزامن
     والبيانات بتفضل محلية — وده مذكور في README صراحة. */
  function syncOutbox(opts) {
    opts = opts || {};
    var silent = !!opts.silent;
    updateSyncBadge();
    if (!supabaseConfigured() || !navigator.onLine) {
      if (!silent && !supabaseConfigured()) alert('المزامنة السحابية مش متوصلة لسه — التطبيق شغال في الوضع المحلي، والبيانات محفوظة على موبايلك. وصّل Supabase من الإعدادات (شوف README).');
      return Promise.resolve(false);
    }
    return loadSupabaseLib().then(function (lib) {
      if (!lib) { if (!silent) alert('مقدرتش أحمّل مكتبة Supabase — اتأكد من النت وحاول تاني.'); return false; }
      if (!supabaseClient) supabaseClient = lib.createClient(window.DELIVERY_CONFIG.supabaseUrl, window.DELIVERY_CONFIG.supabaseAnonKey);
      return dbGetAll('outbox').then(function (items) {
        if (!items.length) { alert('مفيش حاجة بانتظار المزامنة — كل حاجة متزامنة.'); return true; }
        var chain = Promise.resolve(0);
        items.forEach(function (item) {
          chain = chain.then(function (done) {
            // حوّل السجل المحلي لأعمدة Supabase بس: الحقول المحلية
            // الزيادة (مثل _route_order و updated_at) ملهاش أعمدة
            // في السحابة ولو اتبعتت الـ upsert هيفشل.
            var rec = sanitizeForSync(item.table, item.record);
            if (!rec) return done; // سجل محلي بس — متزامنش
            var supaTable = item.table === 'events' ? 'delivery_events' : item.table;
            return supabaseClient.from(supaTable).upsert(rec).then(function (res) {
              if (!res.error) return dbDelete('outbox', item.id).then(function () { return done + 1; });
              return done;
            }).catch(function () { return done; });
          });
        });
        return chain.then(function (done) {
          updateSyncBadge();
          if (!silent) alert('اتزامن ' + done + ' من ' + items.length + ' سجل. لو فيه حاجة فشلت، هتفضل في قائمة الانتظار وتتحاول تاني.');
          return done === items.length;
        });
      });
    });
  }
  window.addEventListener('online', function () {
    updateSyncBadge();
    if (supabaseConfigured()) syncOutbox({ silent: true }); // النت رجع — زامن لوحدك
  });
  window.addEventListener('offline', updateSyncBadge);
  // محاولة تلقائية كل دقيقة لما النت شغال — عشان التعديلات توصل
  // للمشرف والمناديب من غير ما حد يضغط زرار.
  setInterval(function () {
    if (navigator.onLine && supabaseConfigured()) syncOutbox({ silent: true });
  }, 60000);

  /* ---------- تثبيت PWA + Service Worker + فحص التحديثات ----------
     التطبيق بيفحص وجود نسخة جديدة على كل فتحة وكل 5 دقائق. لو فيه
     نسخة جديدة، بيظهر بانر "تحديث جديد — حدّث" — مفيش نسخة قديمة
     بتتخدم في صمت أيام. الضغط على "حدّث" بيبعت SKIP_WAITING للـ
     Service Worker وبيعاد تحميل الصفحة بالنسخة الجديدة. */
  function checkForAppUpdate(registration) {
    if (!registration || !registration.update) return;
    registration.update().catch(function () {});
  }
  function showUpdateBanner(registration) {
    var banner = $('#update-banner');
    if (!banner) return;
    banner.hidden = false;
    var btn = $('#update-btn');
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        if (registration && registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        else window.location.reload();
      });
    }
  }
  var swRegistration = null;
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        swRegistration = reg;
        checkForAppUpdate(reg);
        setInterval(function () { checkForAppUpdate(reg); }, 5 * 60 * 1000);
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(reg);
          });
        });
        if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg);
      }).catch(function () { /* فتح مباشر للملف — الـ SW بيحتاج خادم */ });
    });
    navigator.serviceWorker.addEventListener('controllerchange', function () { window.location.reload(); });
  }

  /* ---------- تثبيت PWA + Service Worker ---------- */
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferredPrompt = e;
    var b = $('#install-btn'); if (b) b.hidden = false;
  });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'install-btn' && deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () { deferredPrompt = null; $('#install-btn').hidden = true; });
    }
  });
  // (تسجيل الـ Service Worker وفحص التحديثات فوق في بلوك المزامنة)

  /* ============================================================
     المصادقة: إعداد أول مرة + دخول
     ============================================================ */
  function loadCurrentUser() {
    var sid = getSessionId();
    if (!sid) return Promise.resolve(null);
    return dbGet('users', sid).then(function (u) { currentUser = u; return u; });
  }

  /* ---------- حساب الأدمن الوحيد — بيتعمل مرة واحدة بس ----------
     أول ما التطبيق يفتح وأول مرة ومفيش حسابات خالص، حساب الأدمن
     (إسلام / islam) بيتعمل لوحده من غير أي خطوة من المستخدم —
     اللي واقف عليه بس إنه يدخل ويغيّر كلمة السر من الإعدادات.
     الأدمن مشرف بس: ما بيلفش بموتوسيكل ولا عربية ولا بيوصّل. */
  function ensureMainAdmin() {
    return dbGetAll('users').then(function (users) {
      if (!users.length) {
        return createUserRecord({ name: 'ESLAM', username: 'ESLAM', password: '2287', role: 'main_admin', vehicle: null, active: true }).then(function () {
          return dbGetAll('users');
        });
      }
      // ترحيل: نسخة قديمة عملت الأدمن islam/islam — حوّله لـ ESLAM/2287
      // (ومتسيبش حساب أدمن تاني وراه، وislam/islam ميدخلش تاني).
      var old = null, clash = null;
      users.forEach(function (u) {
        if (u.role === 'main_admin' && normalizeUsername(u.username) === 'islam') old = u;
        else if (normalizeUsername(u.username) === 'eslam' && u.role !== 'main_admin') clash = u;
      });
      if (!old) return users;
      var chain = Promise.resolve();
      if (clash) {
        // حد تاني واخد اسم ESLAM بالصدفة — اديله اسم مميز بالأرقام الأول
        chain = chain.then(function () {
          clash.username = suggestUsername('eslam', users);
          clash.updated_at = new Date().toISOString();
          return saveRecord('users', clash);
        });
      }
      return chain.then(function () {
        return hashPassword('2287').then(function (h) {
          old.username = 'ESLAM'; old.display_name = 'ESLAM'; old.password_hash = h;
          old.active = true; old.updated_at = new Date().toISOString();
          return saveRecord('users', old);
        });
      }).then(function () { return dbGetAll('users'); });
    });
  }

  function boot() {
    return loadUiText().then(function () {
      return ensureMainAdmin().then(function (users) {
        return loadCurrentUser().then(function (me) {
          if (me) { showScreen('home'); updateSyncBadge(); return; }
          // مش مسجّل دخول: الصفحة الرئيسية (الاسم + رسمة + زرارين بس)
          showScreen('landing'); updateSyncBadge();
        });
      });
    });
  }

  /* ---------- تطبيع اسم المستخدم (عشان محدش يتلغبط) ----------
     المقارنة بتتم على الشكل المطبّع، والاسم الظاهر (display_name)
     بيفضل زي ما اتكتب بالظبط:
     - إنجليزي: مش فارق كابيتال ولا سمول (Islam = islam = ISLAM).
     - عربي: أ / إ / آ / ٱ = ا، ة = ه، ى = ي، ؤ = و، ئ = ي،
       وبيتشال التشكيل كله (فتحة/ضمة/كسرة/تنوين/شدة/سكون/مدة)
       والمدّة (ـ). فـ "إسلام" = "اسلام" = "إسلآم".
     - عربي أو إنجليزي — الاتنين متاحين، مفيش إجبار على لغة. */
  function normalizeUsername(u) {
    var s = String(u == null ? '' : u).trim().toLowerCase();
    var map = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ة': 'ه', 'ى': 'ي', 'ؤ': 'و', 'ئ': 'ي' };
    s = s.replace(/[أإآٱةىؤئ]/g, function (c) { return map[c]; });
    s = s.replace(/[\u064B-\u0655\u0670\u0640]/g, '');
    return s;
  }

  function doLogin(username, password, msgEl) {
    return dbGetAll('users').then(function (users) {
      var u = null;
      var want = normalizeUsername(username);
      users.forEach(function (x) { if (normalizeUsername(x.username) === want) u = x; });
      if (!u) { msgEl.textContent = 'اسم المستخدم مش موجود.'; msgEl.className = 'form-msg err'; return false; }
      if (u.active === false) { msgEl.textContent = 'حسابك لسه متفعلش — الأدمن (إسلام) هيفعّله ويحطك تحت حد، وبعدها ادخل تاني.'; msgEl.className = 'form-msg err'; return false; }
      return hashPassword(password).then(function (h) {
        if (h !== u.password_hash) { msgEl.textContent = 'كلمة السر غلط.'; msgEl.className = 'form-msg err'; return false; }
        setSessionId(u.id); currentUser = u;
        msgEl.textContent = ''; showScreen('home');
        return true;
      });
    });
  }

  /* اقتراح اسم مستخدم مميز لو الاسم متاخد: islam2، islam3… */
  function suggestUsername(base, users) {
    var taken = {};
    users.forEach(function (u) { taken[normalizeUsername(u.username)] = true; });
    var b = normalizeUsername(base);
    if (!taken[b]) return b;
    for (var n = 2; n < 1000; n++) { if (!taken[b + n]) return b + n; }
    return b + Date.now().toString().slice(-4);
  }

  function createUserRecord(data) {
    return hashPassword(data.password).then(function (h) {
      var rec = {
        id: uid(), username: String(data.username).trim(), display_name: data.name,
        password_hash: h, role: data.role || 'courier', parent_id: data.parent_id || null,
        phone: data.phone || '', vehicle_type: (data.vehicle === null ? null : (data.vehicle || 'motorcycle')),
        active: (data.active === undefined ? true : !!data.active),
        created_at: new Date().toISOString()
      };
      return saveRecord('users', rec).then(function () { return rec; });
    });
  }

  /* ---------- بيانات تجريبية (للتجربة بس — بتتمسح من الإعدادات) ---------- */
  function seedDemo() {
    return dbGetAll('users').then(function (users) {
      // الأدمن الرئيسي بيتعمل لوحده أول ما التطبيق يفتح، فالتجريبي بيشتغل
      // حتى لو حساب الأدمن موجود — بس لو فيه أي حسابات تانية، لازم تمسح الأول
      var onlyAdmin = users.length === 1 && users[0].role === 'main_admin';
      if (users.length && !onlyAdmin) { alert('فيه حسابات موجودة أصلًا — امسح كل البيانات من الإعدادات الأول لو عايز تبدأ بالتجريبي.'); return false; }
      var islam, omar, mohamed;
      var head = Promise.resolve();
      if (onlyAdmin) { islam = users[0]; }
      else {
        head = head.then(function () {
          return createUserRecord({ name: 'ESLAM', username: 'ESLAM', password: '2287', role: 'main_admin', vehicle: null, active: true });
        }).then(function (u) { islam = u; });
      }
      return head
        .then(function () { return createUserRecord({ name: 'عمر', username: 'omar', password: 'omar123', role: 'courier', parent_id: islam.id, vehicle: 'motorcycle' }); })
        .then(function (u) { omar = u; return createUserRecord({ name: 'محمد', username: 'mohamed', password: 'mohamed123', role: 'courier', parent_id: islam.id, vehicle: 'car' }); })
        .then(function (u) {
          mohamed = u;
          var districts = ['شبين الكوم', 'تلا', 'منوف', 'أشمون', 'قويسنا'];
          var villages = { 'شبين الكوم': 'مليج', 'تلا': 'كفر ربيع', 'منوف': 'منشأة سلطان', 'أشمون': 'شما', 'قويسنا': 'إبنهس' };
          var names = ['أحمد علي', 'سارة حسن', 'محمود إبراهيم', 'منى عبد الله', 'كريم سعيد', 'هند محمد', 'يوسف أحمد', 'نورا خالد', 'عمر فاروق', 'ليلى سمير',
            'طارق حسن', 'أمينة علي', 'حسن مصطفى', 'رنا أحمد', 'إبراهيم سيد', 'فاطمة علي', 'مصطفى كمال', 'دنيا محمد', 'شريف عادل', 'آية حسن'];
          var chain = Promise.resolve();
          names.forEach(function (nm, i) {
            chain = chain.then(function () {
              var to = i < 10 ? omar : mohamed;
              var cod = 200 + (i * 37) % 800;
              var parcel = {
                id: uid(), awb: 'AWB' + (1000 + i), recipient_name: nm,
                recipient_phone: '010' + String(10000000 + i * 12345).slice(0, 8),
                address: 'شارع ' + (i + 1) + '، عمارة ' + (i + 2) + '، الدور ' + ((i % 5) + 1) + '، شقة ' + ((i % 10) + 1),
                landmark: i % 2 ? 'جنب الجامع' : 'قدام الصيدلية',
                district: districts[i % districts.length], governorate: 'المنوفية',
                village: villages[districts[i % districts.length]], village_custom: '',
                lat: null, lng: null,
                parcel_value: cod + 100, cod_amount: cod, total_amount: cod, fee: 25,
                status: 'assigned', failure_reason: '', rejection_reason: '', rejection_custom: '',
                delivery_date: todayISO(), received_date: todayISO(),
                assigned_to: to.id, handed_to: to.id,
                created_by: islam.id, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
              };
              return saveRecord('parcels', parcel).then(function () {
                return saveRecord('assignments', { id: uid(), parcel_id: parcel.id, from_user_id: islam.id, to_user_id: to.id, assigned_at: new Date().toISOString() });
              });
            });
          });
          return chain.then(function () {
            // 3 طرود متسلمة لعمر وطرد مرفوض (تجريبي) عشان التقرير والمعلّق يبقى فيهم أرقام
            return dbGetAll('parcels');
          }).then(function (parcels) {
            var omarParcels = parcels.filter(function (p) { return p.assigned_to === omar.id; }).slice(0, 3);
            var chain2 = Promise.resolve();
            omarParcels.forEach(function (p) {
              chain2 = chain2.then(function () {
                p.status = 'delivered'; p.updated_at = new Date().toISOString();
                return saveRecord('parcels', p).then(function () {
                  return saveRecord('events', {
                    id: uid(), parcel_id: p.id, user_id: omar.id, status: 'delivered', failure_reason: '', rejection_reason: '', rejection_custom: '',
                    cod_collected: p.cod_amount, note: 'تجريبي', photo_data: '', lat: null, lng: null,
                    event_at: new Date().toISOString(), synced_at: null
                  });
                });
              });
            });
            // طرد رابع لعمر مرفوض بسبب "العميل رفض الاستلام" — يظهر في المعلّق
            var rejectedOne = parcels.filter(function (p) { return p.assigned_to === omar.id; })[3];
            if (rejectedOne) {
              chain2 = chain2.then(function () {
                rejectedOne.status = 'rejected';
                rejectedOne.failure_reason = 'refused_customer';
                rejectedOne.rejection_reason = 'refused_customer';
                rejectedOne.rejection_custom = '';
                rejectedOne.updated_at = new Date().toISOString();
                return saveRecord('parcels', rejectedOne).then(function () {
                  return saveRecord('events', {
                    id: uid(), parcel_id: rejectedOne.id, user_id: omar.id, status: 'rejected',
                    failure_reason: 'refused_customer', rejection_reason: 'refused_customer', rejection_custom: '',
                    cod_collected: 0, note: 'تجريبي', photo_data: '', lat: null, lng: null,
                    event_at: new Date().toISOString(), synced_at: null
                  });
                });
              });
            }
            return chain2;
          }).then(function () {
            setSessionId(islam.id); currentUser = islam;
            alert('البيانات التجريبية جاهزة ✅\n\nدخول الأدمن: ESLAM / 2287\nدخول عمر: omar / omar123\nدخول محمد: mohamed / mohamed123\n\nفيه 20 طرد: 10 لعمر و10 لمحمد، و3 من طرود عمر متعلمين "اتسلم".');
            showScreen('home');
            return true;
          });
        });
    });
  }

  /* ---------- الصفحة الرئيسية: اللوجو + التاريخ فوق + إجماليات اليوم ----------
     يوم بيوم (مش شهر بشهر): التاريخ فوق، وإجماليات شحنات اليوم اللي
     ضافها: مسجلة / مسلمة / معلقة (لسه ما اتحددش مؤجلة ولا مرفوضة) /
     مرفوضة / مؤجلة + المفروض تستلم كام النهاردة (إجمالي مبالغ الشحنات).
     مفيش زرار "إضافة شحنة" هنا — الإضافة من تاب "إضافة شحنة" تحت. */
  var dashDate = todayISO();
  var dashRenderToken = 0; // آخر رسم للوحة بس هو اللي يكتب (عشان رسم قديم متأخر ما يكتبش فوق رسم أحدث)
  function renderDashboard() {
    if (!currentUser) return;
    applyUiText();
    var token = ++dashRenderToken;
    var d = $('#dash-date');
    if (d) { if (!d.value) d.value = dashDate; dashDate = d.value; shipmentsDate = dashDate; }
    var line = $('#dash-date-line');
    if (line) {
      var dd = new Date(dashDate + 'T00:00:00');
      line.textContent = '📅 اليوم: ' + dd.getDate() + '/' + (dd.getMonth() + 1) + '/' + dd.getFullYear() + ' — ' + niceDate(dashDate);
    }
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      if (token !== dashRenderToken) return; // رسم أحدث بدأ — متكتبش فوقه
      var users = all[0], parcels = all[1], events = all[2];
      var mine = visibleParcels(currentUser, users, parcels);
      var list = mine.filter(function (p) { return parcelDay(p) === dashDate; });
      var delivered = list.filter(function (p) { return p.status === 'delivered'; });
      var rejected = list.filter(function (p) { return p.status === 'rejected'; });
      var rescheduled = list.filter(function (p) { return p.status === 'rescheduled'; });
      var pending = list.filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; });
      var returned = list.filter(function (p) { return p.status === 'returned'; });
      // المفروض تستلم: إجمالي مبالغ شحنات اليوم (من غير اللي رجع للشركة)
      var toCollect = 0;
      list.forEach(function (p) { if (p.status !== 'returned') toCollect += totalOf(p); });
      // اتحصّل فعلًا: من أحداث التسليم في اليوم ده
      var collected = 0;
      events.forEach(function (e) {
        if (e.status === 'delivered' && (e.event_at || '').slice(0, 10) === dashDate &&
            mine.some(function (p) { return p.id === e.parcel_id; })) collected += num(e.cod_collected);
      });
      // مقابل التوصيل: عن اللي اتسلم فعلًا في اليوم ده
      var feesDelivered = 0;
      delivered.forEach(function (p) { feesDelivered += num(p.fee); });
      var stats = $('#dash-stats');
      if (stats) stats.innerHTML =
        '<div class="stat"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">شحنة مسجلة</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">مسلمة ✓</div></div>' +
        '<div class="stat amber"><div class="num">' + fmtInt(pending.length) + '</div><div class="lbl">معلقة ⏳</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">مرفوضة ✗</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">مؤجلة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(toCollect) + '</div><div class="lbl">جنيه — المفروض تستلم</div></div>';
      var money = $('#dash-money');
      if (money) money.innerHTML =
        '<div class="kv"><span>المفروض تستلم النهاردة</span><b>' + fmt(toCollect) + ' جنيه</b></div>' +
        '<div class="kv"><span>اتحصّل فعلًا من العملاء</span><b>' + fmt(collected) + ' جنيه</b></div>' +
        '<div class="kv"><span>مقابل التوصيل عن اللي اتسلم (' + delivered.length + ' شحنة)</span><b>' + fmt(feesDelivered) + ' جنيه</b></div>' +
        '<div class="kv"><span>رجّع للشركة</span><b>' + fmtInt(returned.length) + ' شحنة</b></div>' +
        (pending.length
          ? '<p class="note">لسه معلّق <b>' + pending.length + ' شحنة</b> — افتح «شحناتي» وعلّم عليها.</p>'
          : (list.length ? '<p class="note ok">✅ كل شحنات اليوم ده مخلصة.</p>' : '<p class="muted">مفيش شحنات في التاريخ ده.</p>'));
    });
  }


  /* ---------- شحنات اليوم: اختار التاريخ ودخّل الشحنات ---------- */
  var shipmentsDate = todayISO();
  function renderShipments() {
    if (!currentUser) return;
    var d = $('#ship-date');
    if (d) { if (!d.value) d.value = shipmentsDate; shipmentsDate = d.value; }
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]), events = all[2];
      var list = parcels.filter(function (p) { return parcelDay(p) === shipmentsDate; });
      list.sort(function (a, b) {
        var ra = (a._route_order == null ? 9999 : a._route_order);
        var rb = (b._route_order == null ? 9999 : b._route_order);
        if (ra !== rb) return ra - rb;
        var dd = String(a.district || '').localeCompare(String(b.district || ''), 'ar');
        return dd !== 0 ? dd : String(a.created_at).localeCompare(String(b.created_at));
      });
      var delivered = list.filter(function (p) { return p.status === 'delivered'; }).length;
      var rejected = list.filter(function (p) { return p.status === 'rejected'; }).length;
      var remaining = list.filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; }).length;
      var codToCollect = 0; list.forEach(function (p) { if (p.status !== 'delivered' && p.status !== 'returned') codToCollect += totalOf(p); });
      $('#ship-summary').innerHTML =
        '<div class="stat"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">شحنة في اليوم ده</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(delivered) + '</div><div class="lbl">اتسلم ✓</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(rejected) + '</div><div class="lbl">مرفوضة ✗</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(remaining) + '</div><div class="lbl">باقي</div></div>';
      var ul = $('#ship-list');
      ul.innerHTML = list.map(function (p) { return parcelCard(p, users); }).join('');
      $('#ship-empty').style.display = list.length ? 'none' : '';
      $$('#ship-list li').forEach(function (li) {
        li.addEventListener('click', function () { currentParcelId = li.dataset.parcelId; showScreen('parcel-detail'); });
      });
    });
  }

  /* ---------- الحاجات المعلّقة: كل طرد لسه مخلصش ----------
     - اللي لا اتسلم ولا اترفض (ناقص): اختيارات على كل طرد — اتسلم /
       مرفوضة (سبب إجباري من الـ 5 أسباب + غير ذلك) / تأجيل لبكرة / إرجاع.
     - المرفوضة: سبب الرفض + مصيرها (لسه معلّقة لحد ما ترجع الشركة). */
  var pendingReject = {}; // parcelId -> { reason, custom }
  var pendingRenderToken = 0; // آخر رسم للمعلّق بس هو اللي يكتب (عشان رسم قديم متأخر ما يكتبش فوق رسم أحدث)
  function renderPending() {
    if (!currentUser) return;
    var token = ++pendingRenderToken;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      if (token !== pendingRenderToken) return; // رسم أحدث بدأ — متكتبش فوقه
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]);
      // الناقص الأول (مستلم/متوزع ولسه مخلصش)، وبعدين المرفوضة
      var list = parcels.filter(function (p) { return p.status === 'pending' || p.status === 'assigned' || p.status === 'rejected'; });
      list.sort(function (a, b) {
        var ra = a.status === 'rejected' ? 1 : 0, rb = b.status === 'rejected' ? 1 : 0;
        if (ra !== rb) return ra - rb;
        if (ra) return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
        return String(a.delivery_date || '').localeCompare(String(b.delivery_date || '')) ||
          String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });
      var ul = $('#pending-list');
      ul.innerHTML = list.map(function (p) {
        var reason = rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom);
        var isRejected = p.status === 'rejected';
        var head = '<li><div class="title">' + esc(p.recipient_name) + ' ' + parcelStatusBadge(p) + '</div>' +
          '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + ' — ' + esc(p.address) + (p.landmark ? ' • 📍 ' + esc(p.landmark) : '') + '</div>' +
          '<div>إجمالي المبلغ: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه • مقابل التوصيل: ' + fmtInt(p.fee) + ' جنيه</div>';
        if (isRejected) {
          return head +
            '<div>سبب الرفض: <b>' + esc(reason || '—') + '</b></div>' +
            '<div>المصير: <b>لسه معلّقة — ما رجعتش للشركة</b></div>' +
            '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-green" data-return-company="' + p.id + '">↩️ تم الإعادة للشركة</button>' +
            '<button type="button" class="btn btn-secondary" data-open-parcel="' + p.id + '">فتح الطرد</button>' +
            '</div></li>';
        }
        // ناقص — اختيارات على كل طرد
        var st = pendingReject[p.id] || {};
        var reasonBtns = (uiText.rejection_reasons || []).map(function (r) {
          return '<button type="button" class="reason-btn" data-pending-reason="' + p.id + ':' + esc(r.key) + '" aria-pressed="' + String(st.reason === r.key) + '"><span class="ico">' + esc(r.icon || '❌') + '</span>' + esc(r.label) + '</button>';
        }).join('') +
          '<button type="button" class="reason-btn other" data-pending-reason="' + p.id + ':other" aria-pressed="' + String(st.reason === 'other') + '"><span class="ico">✏️</span>' + esc(uiText.rejection_other_label || 'غير ذلك') + '</button>';
        return head +
          '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-green" data-quick-delivered="' + p.id + '">✅ اتسلم</button>' +
          '<button type="button" class="btn btn-danger" data-quick-reject="' + p.id + '">❌ مرفوضة</button>' +
          '<button type="button" class="btn btn-orange" data-quick-reschedule="' + p.id + '">🕐 تأجيل لليوم التالي</button>' +
          '<button type="button" class="btn btn-secondary" data-quick-return="' + p.id + '">↩️ إرجاع للشركة</button>' +
          '<button type="button" class="btn btn-secondary" data-open-parcel="' + p.id + '">فتح الطرد</button>' +
          '</div>' +
          '<div class="pending-reject-box" data-reject-box="' + p.id + '"' + (st.open ? '' : ' hidden') + ' style="margin-top:10px">' +
          '<p class="muted">سبب الرفض — اختار واحد (إجباري):</p>' +
          '<div class="reason-grid">' + reasonBtns + '</div>' +
          '<div' + (st.reason === 'other' ? '' : ' hidden') + ' data-custom-wrap="' + p.id + '">' +
          '<label>اكتب السبب بنفسك</label>' +
          '<input type="text" data-custom-input="' + p.id + '" value="' + esc(st.custom || '') + '">' +
          '</div>' +
          '<p class="form-msg" data-reject-msg="' + p.id + '" role="status" aria-live="polite"></p>' +
          '<button type="button" class="btn btn-danger btn-block" data-confirm-reject="' + p.id + '">❌ تأكيد الرفض</button>' +
          '</div></li>';
      }).join('');
      $('#pending-empty').style.display = list.length ? 'none' : '';
      $$('#pending-list [data-return-company]').forEach(function (btn) {
        btn.addEventListener('click', function () { returnToCompany(btn.dataset.returnCompany); });
      });
      $$('#pending-list [data-open-parcel]').forEach(function (btn) {
        btn.addEventListener('click', function () { currentParcelId = btn.dataset.openParcel; showScreen('parcel-detail'); });
      });
      $$('#pending-list [data-quick-delivered]').forEach(function (btn) {
        btn.addEventListener('click', function () { quickMark(btn.dataset.quickDelivered, 'delivered'); });
      });
      $$('#pending-list [data-quick-reschedule]').forEach(function (btn) {
        btn.addEventListener('click', function () { quickMark(btn.dataset.quickReschedule, 'rescheduled'); });
      });
      $$('#pending-list [data-quick-return]').forEach(function (btn) {
        btn.addEventListener('click', function () { quickMark(btn.dataset.quickReturn, 'returned'); });
      });
      $$('#pending-list [data-quick-reject]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.dataset.quickReject;
          pendingReject[id] = pendingReject[id] || {};
          pendingReject[id].open = !pendingReject[id].open;
          renderPending();
        });
      });
      $$('#pending-list [data-pending-reason]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.dataset.pendingReason.split(':');
          var id = parts[0], key = parts[1];
          pendingReject[id] = pendingReject[id] || { open: true };
          pendingReject[id].reason = key;
          if (key !== 'other') pendingReject[id].custom = '';
          renderPending();
        });
      });
      $$('#pending-list [data-custom-input]').forEach(function (inp) {
        inp.addEventListener('input', function () {
          var id = inp.dataset.customInput;
          pendingReject[id] = pendingReject[id] || {};
          pendingReject[id].custom = inp.value;
        });
      });
      $$('#pending-list [data-confirm-reject]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.dataset.confirmReject;
          var st = pendingReject[id] || {};
          var msg = $('[data-reject-msg="' + id + '"]');
          if (!st.reason) { if (msg) { msg.textContent = 'اختار سبب الرفض الأول — إجباري.'; msg.className = 'form-msg err'; } return; }
          if (st.reason === 'other' && !(st.custom || '').trim()) { if (msg) { msg.textContent = 'اكتب سبب الرفض بنفسك — إجباري مع "غير ذلك".'; msg.className = 'form-msg err'; } return; }
          delete pendingReject[id];
          quickReject(id, st.reason, (st.custom || '').trim());
        });
      });
    });
  }
  // تعليم سريع من شاشة المعلّق: اتسلم / تأجيل لبكرة / إرجاع — من غير صور ولا ملاحظات
  function quickMark(parcelId, status) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: status,
        failure_reason: '', rejection_reason: '', rejection_custom: '',
        cod_collected: status === 'delivered' ? num(p.cod_amount) : 0,
        note: '', photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.status = status;
      if (status === 'rescheduled') p.delivery_date = addDaysISO(parcelDay(p), 1);
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { renderPending(); renderDashboard(); renderMyParcels(); });
  }
  // رفض سريع من شاشة المعلّق — السبب إجباري (من الـ 5 أسباب + غير ذلك)
  function quickReject(parcelId, reasonKey, reasonCustom) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'rejected',
        failure_reason: reasonKey, rejection_reason: reasonKey, rejection_custom: reasonCustom || '',
        cod_collected: 0, note: '', photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.status = 'rejected';
      p.failure_reason = reasonKey; p.rejection_reason = reasonKey; p.rejection_custom = reasonCustom || '';
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { renderPending(); renderDashboard(); renderMyParcels(); });
  }
  function returnToCompany(parcelId) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      p.status = 'returned'; p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () {
        return saveRecord('events', {
          id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'returned',
          failure_reason: p.failure_reason || '', rejection_reason: p.rejection_reason || '', rejection_custom: p.rejection_custom || '',
          cod_collected: 0, note: 'تم الإعادة للشركة', photo_data: '', lat: null, lng: null,
          event_at: new Date().toISOString(), synced_at: null
        });
      });
    }).then(function () { renderPending(); renderDashboard(); renderMyParcels(); });
  }

  /* ============================================================
     الطرود: قايمة + إضافة + تفاصيل وتعليم
     ============================================================ */
  function parcelStatusBadge(p) {
    return '<span class="badge ' + p.status + '">' + (STATUS_LABEL[p.status] || p.status) + '</span>';
  }
  function parcelCard(p, users) {
    var assignee = '';
    if (p.assigned_to) {
      var u = null; users.forEach(function (x) { if (x.id === p.assigned_to) u = x; });
      if (u) assignee = ' • مع: ' + esc(u.display_name);
    }
    return '<li data-parcel-id="' + p.id + '" style="cursor:pointer">' +
      '<div class="title">' + esc(p.recipient_name) + ' ' + parcelStatusBadge(p) + '</div>' +
      '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + ' — ' + esc(p.address) + (p.landmark ? ' • 📍 ' + esc(p.landmark) : '') + '</div>' +
      '<div class="meta">📞 ' + esc(p.recipient_phone || '—') + (p.awb ? ' • #' + esc(p.awb) : '') + assignee + '</div>' +
      '<div>إجمالي المبلغ: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه</div>' +
      '</li>';
  }

  function renderParcels() {
    if (!currentUser) return;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]);
      var list = parcels.slice();
      if (parcelsFilter === 'today') list = list.filter(function (p) { return parcelDay(p) === todayISO(); });
      else if (parcelsFilter !== 'all') list = list.filter(function (p) { return p.status === parcelsFilter; });
      // الترتيب الافتراضي: ترتيب الطريق المحفوظ أولًا (لو اترتب بالدور)،
      // وبعدين بالمنطقة ثم بالترتيب اللي اتسجل بيه
      list.sort(function (a, b) {
        var ra = (a._route_order == null ? 9999 : a._route_order);
        var rb = (b._route_order == null ? 9999 : b._route_order);
        if (ra !== rb) return ra - rb;
        var d = String(a.district || '').localeCompare(String(b.district || ''), 'ar');
        return d !== 0 ? d : String(a.created_at).localeCompare(String(b.created_at));
      });
      $('#parcels-count').textContent = 'المعروض: ' + list.length + ' طرد (من إجمالي ' + parcels.length + ' طرد ظاهر لك)';
      var ul = $('#parcels-list');
      ul.innerHTML = list.map(function (p) { return parcelCard(p, users); }).join('');
      $('#parcels-empty').style.display = list.length ? 'none' : '';
      $$('#parcels-list li').forEach(function (li) {
        li.addEventListener('click', function () { currentParcelId = li.dataset.parcelId; showScreen('parcel-detail'); });
      });
    });
  }

  function renderParcelDetail() {
    if (!currentUser || !currentParcelId) return Promise.resolve();
    return Promise.all([dbGet('parcels', currentParcelId), dbGetAll('users'), dbGetAll('events')]).then(function (all) {
      var p = all[0], users = all[1], events = all[2].filter(function (e) { return e.parcel_id === currentParcelId; });
      if (!p) { $('#parcel-detail').innerHTML = '<p class="note bad">الطرد مش موجود.</p>'; return; }
      var assignee = '—';
      if (p.assigned_to) { var u = null; users.forEach(function (x) { if (x.id === p.assigned_to) u = x; }); if (u) assignee = esc(u.display_name); }
      var attempts = events.filter(function (e) { return e.status === 'failed'; }).length;
      var html = '<div class="card">' +
        '<div class="title" style="font-size:22px;font-weight:bold">' + esc(p.recipient_name) + ' ' + parcelStatusBadge(p) + '</div>' +
        '<div class="kv"><span>رقم الشحنة</span><b>' + esc(p.awb || '—') + '</b></div>' +
        '<div class="kv"><span>التليفون</span><b>' + esc(p.recipient_phone || '—') + '</b></div>' +
        '<div class="kv"><span>العنوان</span><span>' + esc(p.address) + '</span></div>' +
        '<div class="kv"><span>العلامة المميزة</span><span>' + esc(p.landmark || '—') + '</span></div>' +
        '<div class="kv"><span>المركز</span><span>' + esc(p.district || '—') + '</span></div>' +
        '<div class="kv"><span>القرية</span><span>' + esc(villageLabel(p) || '—') + '</span></div>' +
        '<div class="kv"><span>تاريخ الاستلام من الشركة</span><span>' + niceDate(p.received_date || parcelDay(p)) + '</span></div>' +
        '<div class="kv"><span>تاريخ التسليم للعميل</span><span>' + niceDate(parcelDay(p)) + '</span></div>' +
        '<div class="kv"><span>مع مين دلوقتي</span><span>' + assignee + '</span></div>' +
        '<div class="kv"><span>محاولات فاشلة</span><b>' + attempts + ' من 3</b></div>' +
        '<div style="margin-top:10px">إجمالي مبلغ الشحنة: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه<br>مقابل التوصيل: <span class="big">' + fmtInt(p.fee) + '</span> جنيه</div>' +
        '<div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
        '<label for="pd-fee-edit" style="margin:0">غيّر مقابل التوصيل:</label>' +
        '<input type="number" id="pd-fee-edit" min="0" step="1" inputmode="numeric" value="' + num(p.fee) + '" style="max-width:120px">' +
        '<button type="button" class="btn btn-secondary" id="pd-fee-save">💾 حفظ مقابل التوصيل</button>' +
        '<span id="pd-fee-msg" class="form-msg" role="status" aria-live="polite"></span></div>' +
        '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">' +
        (p.recipient_phone ? '<a class="btn btn-green" href="' + telLink(p.recipient_phone) + '">📞 اتصل بالعميل</a>' : '') +
        (p.recipient_phone ? '<a class="btn btn-secondary" href="' + waLink(p.recipient_phone) + '" target="_blank" rel="noopener">💬 واتساب</a>' : '') +
        '<a class="btn btn-secondary" href="' + mapsQuery(p) + '" target="_blank" rel="noopener">🗺️ جوجل مابس</a>' +
        '</div></div>';
      $('#parcel-detail').innerHTML = html;
      $('#pd-cod').value = p.cod_amount || '';
      // تعديل مقابل التوصيل من تفاصيل الطرد — الرسالة بعد إعادة الرسم عشان متتمسحش
      var feeSave = $('#pd-fee-save');
      if (feeSave) feeSave.addEventListener('click', function () {
        var v = num($('#pd-fee-edit').value, 0);
        if (v < 0) v = 0;
        p.fee = v; p.updated_at = new Date().toISOString();
        saveRecord('parcels', p).then(function () {
          return renderParcelDetail();
        }).then(function () {
          var m = $('#pd-fee-msg'); if (m) { m.textContent = '✅ اتحفظ: مقابل التوصيل ' + fmt(v) + ' جنيه.'; m.className = 'form-msg ok'; }
        });
      });
      // شبكة أسباب الرفض: 5 أسباب بالظبط + "غير ذلك" (بتتقرا من نصوص الواجهة)
      renderReasonGrid();
      $('#parcel-history').innerHTML = events.length ? '<div class="card"><h3>سجل الطرد</h3>' + events.slice().reverse().map(function (e) {
        var who = ''; users.forEach(function (x) { if (x.id === e.user_id) who = x.display_name; });
        return '<div class="kv"><span>' + (STATUS_LABEL[e.status] || e.status) + ((e.status === 'rejected' || e.status === 'failed') ? ' — ' + esc(rejectionLabel(e.rejection_reason || e.failure_reason, e.rejection_custom)) : '') + ' • ' + esc(who) + '</span><b>' + niceDate((e.event_at || '').slice(0, 10)) + ' ' + niceTime(e.event_at) + '</b></div>' +
          (e.cod_collected ? '<div class="meta">اتحصّل: ' + fmtInt(e.cod_collected) + ' جنيه</div>' : '') +
          (e.photo_data ? '<div><img src="' + e.photo_data + '" alt="صورة إثبات" style="max-width:100%;border-radius:12px;margin-top:8px"></div>' : '');
      }).join('') + '</div>' : '';
    });
  }

  function compressPhoto(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve('');
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 800, w = img.width, h = img.height;
        if (w > max || h > max) { var r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }

  /* شبكة أسباب الرفض — 5 أسباب بالظبط + غير ذلك (بتتقرا من نصوص الواجهة
     اللي الأدمن الرئيسي بيعدّلها، فالأزرار بتتولد ديناميكيًا). */
  function renderReasonGrid() {
    var grid = $('#pd-reason-grid');
    if (!grid) return;
    selectedRejectReason = ''; selectedRejectCustom = '';
    var wrap = $('#pd-reason-custom-wrap'); if (wrap) wrap.hidden = true;
    var custom = $('#pd-reason-custom'); if (custom) custom.value = '';
    var html = (uiText.rejection_reasons || []).map(function (r) {
      return '<button type="button" class="reason-btn" data-reason="' + esc(r.key) + '" aria-pressed="false"><span class="ico">' + esc(r.icon || '❌') + '</span>' + esc(r.label) + '</button>';
    }).join('');
    html += '<button type="button" class="reason-btn other" data-reason="other" aria-pressed="false"><span class="ico">✏️</span>' + esc(uiText.rejection_other_label || 'غير ذلك') + '</button>';
    grid.innerHTML = html;
    $$('#pd-reason-grid .reason-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#pd-reason-grid .reason-btn').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        btn.setAttribute('aria-pressed', 'true');
        selectedRejectReason = btn.dataset.reason;
        var w = $('#pd-reason-custom-wrap');
        if (w) w.hidden = selectedRejectReason !== 'other';
      });
    });
  }

  function markParcel(status) {
    var msg = $('#pd-msg');
    if (status === 'rejected') {
      if (!selectedRejectReason) { msg.textContent = 'اختار سبب الرفض الأول — إجباري.'; msg.className = 'form-msg err'; return; }
      if (selectedRejectReason === 'other' && !($('#pd-reason-custom').value || '').trim()) {
        msg.textContent = 'اكتب سبب الرفض بنفسك — إجباري مع "غير ذلك".'; msg.className = 'form-msg err'; return;
      }
    }
    var cod = num($('#pd-cod').value, 0);
    if (status === 'delivered' && cod <= 0 && currentParcelId) {
      // تحصيل صفر مسموح (طرد مدفوع مقدمًا) — بس أكّد للمستخدم
      if (!confirm('التحصيل اللي اتكتب صفر — يعني الطرد ده مدفوع مقدمًا ومفيش فلوس تتلم؟')) return;
    }
    dbGet('parcels', currentParcelId).then(function (p) {
      if (!p) return;
      var photoInput = $('#pd-photo');
      var file = photoInput && photoInput.files && photoInput.files[0];
      return compressPhoto(file).then(function (photo) {
        var reasonKey = status === 'rejected' ? selectedRejectReason : '';
        var reasonCustom = status === 'rejected' && selectedRejectReason === 'other' ? ($('#pd-reason-custom').value || '').trim() : '';
        var ev = {
          id: uid(), parcel_id: p.id, user_id: currentUser.id, status: status,
          failure_reason: reasonKey, rejection_reason: reasonKey, rejection_custom: reasonCustom,
          cod_collected: status === 'delivered' ? cod : 0,
          note: $('#pd-note').value || '', photo_data: photo || '', lat: null, lng: null,
          event_at: new Date().toISOString(), synced_at: null
        };
        // GPS لحظة الفعل (لو متاح) — مش لحظة المزامنة
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(function (pos) {
            ev.lat = pos.coords.latitude; ev.lng = pos.coords.longitude;
            saveRecord('events', ev);
          }, function () { saveRecord('events', ev); }, { timeout: 4000 });
        } else { saveRecord('events', ev); }
        p.status = status;
        if (reasonKey) { p.failure_reason = reasonKey; p.rejection_reason = reasonKey; p.rejection_custom = reasonCustom; }
        if (status === 'rescheduled') {
          // تأجيل لليوم التالي: الطرد بيتنقل لتاريخ بكرة
          p.delivery_date = addDaysISO(parcelDay(p), 1);
        }
        p.updated_at = new Date().toISOString();
        return saveRecord('parcels', p).then(function () {
          var label = status === 'rejected' ? 'مرفوضة' : (STATUS_LABEL[status] || status);
          msg.textContent = '✅ اتسجل: ' + label + (status === 'rejected' ? ' — هتلاقيها في «الحاجات المعلّقة»' : status === 'rescheduled' ? ' — اتنقلت لبكرة' : '');
          msg.className = 'form-msg ok';
          if (navigator.vibrate) navigator.vibrate(80);
          setTimeout(function () { showScreen(status === 'rejected' ? 'pending' : 'shipments'); }, 700);
        });
      });
    });
  }

  /* ---------- مسح الباركود ---------- */
  var scanStream = null, scanRaf = null, scanLastCode = '', scanLastAt = 0;
  function stopScan() {
    if (scanRaf) cancelAnimationFrame(scanRaf);
    scanRaf = null;
    if (scanStream) { scanStream.getTracks().forEach(function (t) { t.stop(); }); scanStream = null; }
    var v = $('#scan-video'); if (v) v.srcObject = null;
  }
  function renderScan() {
    if (!currentUser) return;
    dbGetAll('users').then(function (users) {
      return dbGetAll('parcels').then(function (parcels) {
        var mine = visibleParcels(currentUser, users, parcels);
        $('#scan-total').textContent = mine.length;
        var today = todayISO();
        var scanned = mine.filter(function (p) { return (p.created_at || '').slice(0, 10) === today; }).length;
        $('#scan-count').textContent = scanned;
      });
    });
  }
  function handleScannedCode(code) {
    var now = Date.now();
    if (code === scanLastCode && now - scanLastAt < 3000) return; // تجاهل التكرار السريع
    scanLastCode = code; scanLastAt = now;
    if (navigator.vibrate) navigator.vibrate(120);
    $('#scan-msg').textContent = 'اتمسح: ' + code + ' — بندوّر عليه…';
    dbGetAll('parcels').then(function (parcels) {
      var p = null;
      parcels.forEach(function (x) { if (String(x.awb || '').trim().toLowerCase() === String(code).trim().toLowerCase()) p = x; });
      var ul = $('#scan-results');
      if (!p) {
        $('#scan-msg').textContent = '⚠️ الرقم ده مش موجود في الطرود — ممكن تسجله كطرد جديد من «سجّل طرد جديد».';
        $('#scan-msg').className = 'form-msg err';
        return;
      }
      $('#scan-msg').textContent = '✅ لقيته: ' + p.recipient_name + ' — ' + (STATUS_LABEL[p.status] || p.status);
      $('#scan-msg').className = 'form-msg ok';
      dbGetAll('users').then(function (users) {
        ul.innerHTML = parcelCard(p, users) + ul.innerHTML;
        var li = ul.querySelector('li');
        if (li) li.addEventListener('click', function () { currentParcelId = p.id; stopScan(); showScreen('parcel-detail'); });
      });
      renderScan();
    });
  }
  function startScan() {
    var video = $('#scan-video'), status = $('#scan-status');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.textContent = 'الكاميرا مش متاحة في المتصفح ده — اكتب الرقم يدوي تحت.'; return;
    }
    if (!('BarcodeDetector' in window)) {
      status.textContent = 'المتصفح ده مش بيدعم مسح الباركود تلقائي — الكاميرا هتشتغل للتصوير، واكتب الرقم يدوي تحت.';
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (stream) {
      scanStream = stream; video.srcObject = stream; video.play();
      status.textContent = 'الكاميرا شغالة — وجّهها للباركود…';
      var detector = ('BarcodeDetector' in window) ? new BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a'] }) : null;
      if (!detector) return;
      var loop = function () {
        if (!scanStream) return;
        detector.detect(video).then(function (codes) {
          if (codes && codes.length && codes[0].rawValue) handleScannedCode(codes[0].rawValue);
        }).catch(function () {});
        scanRaf = requestAnimationFrame(loop);
      };
      loop();
    }).catch(function () { status.textContent = 'مقدرتش أفتح الكاميرا — اتأكد من الإذن، أو اكتب الرقم يدوي.'; });
  }

  /* ---------- توزيع الطرود (تسليم لمستخدم تحتك) ----------
     أي مستخدم يقدر يسلّم طرود للي تحته — مش للأدمن بس. */
  function renderAssign() {
    if (!currentUser) return;
    $('#assign-btn').disabled = false;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], parcels = all[1];
      var ids = visibleUserIds(currentUser, users);
      var targets = users.filter(function (u) { return ids.indexOf(u.id) !== -1 && u.id !== currentUser.id; });
      var sel = $('#assign-to');
      sel.innerHTML = targets.map(function (u) { return '<option value="' + u.id + '">' + esc(u.display_name) + '</option>'; }).join('') || '<option value="">مفيش حد تحتك لسه — اعمل حساب لحد تحتك الأول</option>';
      var mine = visibleParcels(currentUser, users, parcels).filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; });
      $('#assign-count').textContent = 'اختار من الطرود الجاهزة (' + mine.length + ') — اللي متعلم عليه هيتسلم للمندوب المختار.';
      var ul = $('#assign-list');
      ul.innerHTML = mine.map(function (p) {
        var checked = selectedAssign[p.id] ? 'checked' : '';
        return '<li><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">' +
          '<input type="checkbox" data-assign-id="' + p.id + '" ' + checked + ' style="width:28px;height:28px;min-height:28px">' +
          '<span><span class="title">' + esc(p.recipient_name) + '</span> ' + parcelStatusBadge(p) + '<br>' +
          '<span class="meta">' + esc(p.district || '') + ' — ' + esc(p.address) + '</span><br>' +
          'إجمالي المبلغ: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه</span></label></li>';
      }).join('');
      $('#assign-empty').style.display = mine.length ? 'none' : '';
      $$('#assign-list input[type=checkbox]').forEach(function (cb) {
        cb.addEventListener('change', function () { selectedAssign[cb.dataset.assignId] = cb.checked; });
      });
    });
  }

  /* ---------- المستخدمون / الشجرة ----------
     اللي بيظهر جوه التطبيق هو الاسم بس (مش اسم المستخدم) — مثلًا
     "إسلام" بس، حتى لو اسم المستخدم islam2. الأدمن بيشوف الكل
     وعدد الكل، وكل مستخدم بيشوف اللي تحته بس. الحسابات الجديدة
     اللي اتعملت من برّه بتظهر للأدمن مستنية التفعيل. */
  function renderUsers() {
    if (!currentUser) return;
    dbGetAll('users').then(function (users) {
      var ids = visibleUserIds(currentUser, users);
      var visible = users.filter(function (u) { return ids.indexOf(u.id) !== -1; });
      var note = $('#users-note');
      if (note) {
        note.textContent = isMainAdmin(currentUser)
          ? 'انت الأدمن الرئيسي وشايف الكل: ' + users.length + ' مستخدم. كل واحد بيشوف شغله وشغل اللي تحته بس.'
          : (currentUser.role === 'admin'
            ? 'انت أدمن وشايف الكل: ' + users.length + ' مستخدم. كل واحد بيشوف شغله وشغل اللي تحته بس.'
            : 'انت شايف ' + visible.length + ' من اللي تحتك — كل واحد بيشوف شغله وشغل اللي تحته بس.');
      }
      // حسابات مستنية التفعيل: إسمها واسم المستخدم (واللي تحته لو اتحدد)،
      // زرار "فعّل" يخلّيه نشط ويضيفه تحت المستخدم الحالي
      var pendingEl = $('#users-pending');
      if (pendingEl) {
        var pending = users.filter(function (u) { return u.active === false; });
        if (pending.length) {
          var pendHtml = '<h3>⏳ حسابات مستنية التفعيل</h3>';
          pending.forEach(function (u) {
            var under = users.find(function (x) { return x.id === u.parent_id; });
            pendHtml += '<div class="kv"><span>' + esc(u.display_name) + ' <small>(' + esc(u.username) + ')' + (under ? ' — تحت ' + esc(under.display_name) : '') + '</small></span>' +
              '<button type="button" class="btn btn-green" data-activate-user="' + u.id + '" style="min-height:44px">فعّل</button></div>';
          });
          pendHtml += '<p class="muted">اللي يتعمل حساب من برّه بيستنى التفعيل هنا — فعّله وحطه تحت حد من شاشة «الناس المسجلة».</p>';
          pendingEl.innerHTML = pendHtml;
        } else {
          pendingEl.innerHTML = '';
        }
      }
      $$('#users-pending [data-activate-user]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          dbGet('users', btn.dataset.activateUser).then(function (u) {
            if (!u) return;
            u.active = true; u.parent_id = currentUser.id; u.updated_at = new Date().toISOString();
            return saveRecord('users', u);
          }).then(function () { renderUsers(); renderAdmin(); });
        });
      });
      $('#users-tree').innerHTML = userTreeHtml(users, visible) || '<p class="empty-state">مفيش مستخدمين ظاهرين لك.</p>';
      bindAdminButtons($('#users-tree'));
      var addBtn = $('#users-add-btn');
      if (addBtn) addBtn.style.display = '';
    });
  }

  /* ---------- ترقية مستخدم لأدمن / تنزيل أدمن لمستخدم عادي ----------
     للأدمن الرئيسي بس. الأدمن المشارك بيشوف كل حاجة زي الأدمن الرئيسي
     (كل المستخدمين والطرود والتقارير) بس مشرف بس — مفيش توصيل مفروض
     عليه. مستحيل تنزيل الأدمن الرئيسي (ESLAM)، ومستحيل تنزيل آخر
     أدمن (لازم يفضل أدمن واحد على الأقل). */
  function promoteToAdmin(userId) {
    if (!isMainAdmin(currentUser)) { alert('الترقية للأدمن الرئيسي بس.'); return; }
    dbGet('users', userId).then(function (u) {
      if (!u) return;
      if (u.role === 'main_admin') { alert('ده الأدمن الرئيسي أصلًا.'); return; }
      if (u.role === 'admin') { alert('ده أدمن أصلًا.'); return; }
      u.role = 'admin'; u.active = true; u.updated_at = new Date().toISOString();
      return saveRecord('users', u);
    }).then(function () {
      alert('✅ بقى أدمن — هيشوف كل المستخدمين والطرود والتقارير زيك، ومش هيلف ولا يوصّل.');
      renderUsers();
    });
  }
  function demoteAdmin(userId) {
    if (!isMainAdmin(currentUser)) { alert('التنزيل للأدمن الرئيسي بس.'); return; }
    dbGetAll('users').then(function (users) {
      var u = null; users.forEach(function (x) { if (x.id === userId) u = x; });
      if (!u) return;
      if (u.role === 'main_admin') { alert('⛔ مستحيل تشيل الأدمن الرئيسي (ESLAM).'); return; }
      if (u.role !== 'admin') { alert('ده مش أدمن أصلًا.'); return; }
      var adminCount = users.filter(function (x) { return x.role === 'main_admin' || x.role === 'admin'; }).length;
      if (adminCount <= 1) { alert('⛔ مستحيل — لازم يفضل أدمن واحد على الأقل.'); return; }
      u.role = 'courier'; u.updated_at = new Date().toISOString();
      return saveRecord('users', u);
    }).then(function () {
      alert('✅ رجع مستخدم عادي — بقى يشوف شغله وشغل اللي تحته بس.');
      renderUsers();
    });
  }
  function renderUserAdd() {
    if (!currentUser) return;
    var m = $('#user-msg'); if (m) { m.textContent = ''; m.className = 'form-msg'; }
    var s = $('#user-suggest'); if (s) s.textContent = '';
  }

  /* ---------- فورم إضافة شحنة: محافظة ← مركز ← قرية ---------- */
  function fillSelect(el, items, placeholder) {
    if (!el) return;
    el.innerHTML = (placeholder ? '<option value="" disabled selected>' + placeholder + '</option>' : '') +
      items.map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join('');
  }
  /* بحث القرى: بيصفّي قايمة القرى حسب اللي اتكتب (بنفس تطبيع العربي
     بتاع اليوزرنيم: أ/إ/آ→ا، ة→ه، ى→ي، من غير تشكيل) — ولو مش عايز
     تكتب، القايمة كلها موجودة وتقدر تقلّب فيها لحد ما تلاقيها.
     "غير ذلك" بتفضل في الآخر على طول. */
  function fillVillageOptions(selectEl, center, query) {
    if (!selectEl) return;
    var vs = MONUFIA_VILLAGES[center] || [];
    var q = normalizeUsername(query || '');
    var filtered = vs.filter(function (v) { return !q || normalizeUsername(v).indexOf(q) !== -1; });
    selectEl.innerHTML = '<option value="" disabled selected>اختار القرية</option>' +
      filtered.map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join('') +
      '<option value="other">غير ذلك</option>';
  }
  function initParcelForm() {
    if (!currentUser) return;
    var gov = $('#p-governorate'); if (gov) gov.value = 'المنوفية';
    var centerSel = $('#p-center'), villageSel = $('#p-village');
    fillSelect(centerSel, MONUFIA_CENTERS, 'اختار المركز');
    if (centerSel && !centerSel.dataset.bound) {
      centerSel.dataset.bound = '1';
      centerSel.addEventListener('change', function () {
        fillVillageOptions(villageSel, centerSel.value, ($('#p-village-search') || {}).value || '');
        var w = $('#p-village-custom-wrap'); if (w) w.hidden = true;
      });
    }
    var vsearch = $('#p-village-search');
    if (vsearch && !vsearch.dataset.bound) {
      vsearch.dataset.bound = '1';
      vsearch.addEventListener('input', function () {
        if (centerSel.value) fillVillageOptions(villageSel, centerSel.value, vsearch.value);
      });
    }
    if (villageSel && !villageSel.dataset.bound) {
      villageSel.dataset.bound = '1';
      villageSel.addEventListener('change', function () {
        var w = $('#p-village-custom-wrap');
        if (w) w.hidden = villageSel.value !== 'other';
      });
    }
    var rd = $('#p-received-date'); if (rd && !rd.value) rd.value = shipmentsDate || todayISO();
    var dd = $('#p-delivery-date'); if (dd && !dd.value) dd.value = shipmentsDate || todayISO();
  }

  // تأجيل لتاريخ معين (من شحناتي): الحالة مؤجلة + التاريخ الجديد
  function quickPostponeTo(parcelId, dateISO) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'rescheduled',
        failure_reason: '', rejection_reason: '', rejection_custom: '',
        cod_collected: 0, note: 'اتأجلت لـ ' + dateISO, photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.status = 'rescheduled'; p.delivery_date = dateISO; p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { renderMyParcels(); renderDashboard(); });
  }

  /* ---------- شحناتي: قايمة كل شحناتي — رقم + اسم + تليفون + الحالة ----------
     الرقم ترتيب التسجيل (1، 2، 3...). دوس على الحالة تختار: تم التسليم /
     مؤجل (بتاريخ) / مرفوض (بسبب). اللي اتسلم بيتحسب في فلوس اليوم. */
  /* في "شحناتي" الحالة اللي لسه ما اتحددتش بتتقال "معلقة" — مش "مستلم"
     (الاسم القديم بتاع pending كان معناه "استلمها من الشركة"). */
  function myParcelStatusBadge(p) {
    if (p.status === 'pending' || p.status === 'assigned') return '<span class="badge st-pending">معلقة ⏳</span>';
    return parcelStatusBadge(p);
  }
  var myParcelsAction = {}; // parcelId -> { mode, reason, custom }
  function renderMyParcels() {
    if (!currentUser) return;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]);
      parcels.sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); });
      var countEl = $('#my-parcels-count');
      if (countEl) countEl.textContent = 'عندك ' + parcels.length + ' شحنة — دوس على الحالة عشان تعلّم عليها.';
      var ul = $('#my-parcels-list');
      ul.innerHTML = parcels.map(function (p, i) {
        var n = i + 1;
        var isDone = p.status === 'delivered' || p.status === 'returned';
        var st = myParcelsAction[p.id] || {};
        var head = '<li data-parcel-id="' + p.id + '">' +
          '<div class="title">#' + n + ' — ' + esc(p.recipient_name) + ' ' + myParcelStatusBadge(p) + '</div>' +
          '<div class="meta">📞 ' + esc(p.recipient_phone || '—') + (p.awb ? ' • رقم الشحنة: ' + esc(p.awb) : '') + '</div>' +
          '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + '، ' + esc(p.governorate || 'المنوفية') + '</div>' +
          '<div>إجمالي المبلغ: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه • مقابل التوصيل: ' + fmtInt(p.fee) + ' جنيه</div>';
        if (p.status === 'rejected') {
          head += '<div>سبب الرفض: <b>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + '</b></div>';
        }
        if (isDone) return head + '</li>';
        var box = '';
        if (st.mode === 'postpone') {
          box = '<div style="margin-top:10px"><label>اتأجلت لإمتى؟</label>' +
            '<input type="date" data-postpone-date="' + p.id + '" value="' + addDaysISO(parcelDay(p), 1) + '">' +
            '<button type="button" class="btn btn-orange btn-block" data-confirm-postpone="' + p.id + '">🕐 تأكيد التأجيل</button></div>';
        } else if (st.mode === 'reject') {
          var reasonBtns = (uiText.rejection_reasons || []).map(function (r) {
            return '<button type="button" class="reason-btn" data-my-reason="' + p.id + ':' + esc(r.key) + '" aria-pressed="' + String(st.reason === r.key) + '"><span class="ico">' + esc(r.icon || '❌') + '</span>' + esc(r.label) + '</button>';
          }).join('') +
            '<button type="button" class="reason-btn other" data-my-reason="' + p.id + ':other" aria-pressed="' + String(st.reason === 'other') + '"><span class="ico">✏️</span>' + esc(uiText.rejection_other_label || 'غير ذلك') + '</button>';
          box = '<div style="margin-top:10px"><p class="muted">سبب الرفض — اختار واحد (إجباري):</p>' +
            '<div class="reason-grid">' + reasonBtns + '</div>' +
            '<div' + (st.reason === 'other' ? '' : ' hidden') + '><label>اكتب السبب بنفسك</label>' +
            '<input type="text" data-my-custom="' + p.id + '" value="' + esc(st.custom || '') + '"></div>' +
            '<p class="form-msg" data-my-reject-msg="' + p.id + '" role="status" aria-live="polite"></p>' +
            '<button type="button" class="btn btn-danger btn-block" data-confirm-my-reject="' + p.id + '">❌ تأكيد الرفض</button></div>';
        }
        return head +
          '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-green" data-my-delivered="' + p.id + '">✅ تم التسليم</button>' +
          '<button type="button" class="btn btn-orange" data-my-postpone="' + p.id + '">🕐 مؤجل</button>' +
          '<button type="button" class="btn btn-danger" data-my-reject="' + p.id + '">❌ مرفوض</button>' +
          '<button type="button" class="btn btn-secondary" data-my-open="' + p.id + '">فتح الشحنة</button>' +
          '</div>' + box + '</li>';
      }).join('');
      $('#my-parcels-empty').style.display = parcels.length ? 'none' : '';
      $$('#my-parcels-list [data-my-delivered]').forEach(function (b) { b.addEventListener('click', function () { quickMark(b.dataset.myDelivered, 'delivered'); }); });
      $$('#my-parcels-list [data-my-open]').forEach(function (b) { b.addEventListener('click', function () { currentParcelId = b.dataset.myOpen; showScreen('parcel-detail'); }); });
      $$('#my-parcels-list [data-my-postpone]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.myPostpone; myParcelsAction[id] = { mode: (myParcelsAction[id] && myParcelsAction[id].mode === 'postpone') ? '' : 'postpone' }; renderMyParcels(); }); });
      $$('#my-parcels-list [data-my-reject]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.myReject; myParcelsAction[id] = { mode: (myParcelsAction[id] && myParcelsAction[id].mode === 'reject') ? '' : 'reject' }; renderMyParcels(); }); });
      $$('#my-parcels-list [data-confirm-postpone]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.confirmPostpone; var inp = $('[data-postpone-date="' + id + '"]'); var dt = inp && inp.value; if (!dt) return; delete myParcelsAction[id]; quickPostponeTo(id, dt); }); });
      $$('#my-parcels-list [data-my-reason]').forEach(function (b) { b.addEventListener('click', function () { var parts = b.dataset.myReason.split(':'); var id = parts[0]; myParcelsAction[id] = myParcelsAction[id] || { mode: 'reject' }; myParcelsAction[id].reason = parts[1]; if (parts[1] !== 'other') myParcelsAction[id].custom = ''; renderMyParcels(); }); });
      $$('#my-parcels-list [data-my-custom]').forEach(function (inp) { inp.addEventListener('input', function () { var id = inp.dataset.myCustom; myParcelsAction[id] = myParcelsAction[id] || {}; myParcelsAction[id].custom = inp.value; }); });
      $$('#my-parcels-list [data-confirm-my-reject]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.confirmMyReject; var st = myParcelsAction[id] || {}; var msg = $('[data-my-reject-msg="' + id + '"]'); if (!st.reason) { if (msg) { msg.textContent = 'اختار سبب الرفض الأول — إجباري.'; msg.className = 'form-msg err'; } return; } if (st.reason === 'other' && !(st.custom || '').trim()) { if (msg) { msg.textContent = 'اكتب سبب الرفض بنفسك.'; msg.className = 'form-msg err'; } return; } delete myParcelsAction[id]; quickReject(id, st.reason, (st.custom || '').trim()); }); });
    });
  }

  /* ---------- حسابي: تحليل المبالغ المستلمة لليوم ----------
     كان المفروض تسلّم كام شحنة بكام، وسلّمت كام بكام، واتأجل كام بكام،
     واترفض كام بكام وأسباب الرفض — كلها من إجمالي مبلغ الشحنة. */
  var accountDate = todayISO();
  function renderAccount() {
    if (!currentUser) return;
    var d = $('#account-date');
    if (d) { if (!d.value) d.value = accountDate; accountDate = d.value; }
    var out = $('#account-output');
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2];
      var mine = visibleParcels(currentUser, users, parcels);
      var list = mine.filter(function (p) { return parcelDay(p) === accountDate; });
      function sum(arr) { var s = 0; arr.forEach(function (p) { s += totalOf(p); }); return s; }
      var delivered = list.filter(function (p) { return p.status === 'delivered'; });
      var rescheduled = list.filter(function (p) { return p.status === 'rescheduled'; });
      var rejected = list.filter(function (p) { return p.status === 'rejected'; });
      var pending = list.filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; });
      var collected = 0;
      events.forEach(function (e) {
        if (e.status === 'delivered' && (e.event_at || '').slice(0, 10) === accountDate &&
            mine.some(function (p) { return p.id === e.parcel_id; })) collected += num(e.cod_collected);
      });
      var byReason = {};
      rejected.forEach(function (p) { var k = p.rejection_reason || p.failure_reason || 'other'; byReason[k] = (byReason[k] || 0) + 1; });
      var label = niceDate(accountDate);
      out.innerHTML =
        '<h3>تحليل يوم ' + label + '</h3>' +
        '<div class="stat-grid">' +
        '<div class="stat"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">شحنة كان المفروض تتسلم</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(sum(list)) + '</div><div class="lbl">جنيه إجمالي المبالغ</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">اتسلمت ✓</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(sum(delivered)) + '</div><div class="lbl">جنيه من اللي اتسلم</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">اتأجلت</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(sum(rescheduled)) + '</div><div class="lbl">جنيه مؤجلة</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">اترفضت ✗</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(sum(rejected)) + '</div><div class="lbl">جنيه مرفوضة</div></div>' +
        '</div>' +
        '<div class="kv"><span>المفروض تستلم النهاردة</span><b>' + fmt(sum(list)) + ' جنيه</b></div>' +
        '<div class="kv"><span>اتحصّل فعلًا من العملاء</span><b>' + fmt(collected) + ' جنيه</b></div>' +
        '<div class="kv"><span>لسه معلّقة (لا مؤجلة ولا مرفوضة)</span><b>' + fmtInt(pending.length) + ' شحنة • ' + fmt(sum(pending)) + ' جنيه</b></div>' +
        '<h3>أسباب الرفض</h3>' +
        (Object.keys(byReason).length
          ? Object.keys(byReason).map(function (k) { return '<div class="kv"><span>' + esc(rejectionLabel(k, '')) + '</span><b>' + byReason[k] + ' شحنة</b></div>'; }).join('')
          : '<p class="muted">مفيش مرفوضات في اليوم ده.</p>');
    });
  }

  /* ---------- شجرة المستخدمين (مشتركة بين شاشة المستخدمين وتاب admin) ---------- */
  function userTreeHtml(users, visible) {
    var byParent = {};
    visible.forEach(function (u) {
      var k = u.parent_id || 'root';
      if (!isAdmin(currentUser) && u.id === currentUser.id) k = 'root';
      (byParent[k] = byParent[k] || []).push(u);
    });
    function treeHtml(parentId, depth) {
      var kids = byParent[parentId] || [];
      if (!kids.length) return '';
      return '<ul class="list' + (depth ? ' tree' : '') + '">' + kids.map(function (u) {
        var me = u.id === currentUser.id ? ' (انت)' : '';
        var badge = u.role === 'main_admin' ? ' • الأدمن الرئيسي' : (u.role === 'admin' ? ' • أدمن' : '');
        var adminBtns = '';
        if (isMainAdmin(currentUser) && u.id !== currentUser.id) {
          if (u.role === 'courier') adminBtns = ' <button type="button" class="btn btn-secondary" data-promote-user="' + u.id + '" style="min-height:40px;padding:4px 10px">⭐ خليه أدمن</button>';
          else if (u.role === 'admin') adminBtns = ' <button type="button" class="btn btn-secondary" data-demote-user="' + u.id + '" style="min-height:40px;padding:4px 10px">⬇️ شيل الأدمن</button>';
        }
        return '<li><div class="title">' + esc(u.display_name) + me + badge + '</div>' +
          (adminBtns ? '<div style="margin:4px 0 8px">' + adminBtns + '</div>' : '') +
          treeHtml(u.id, depth + 1) + '</li>';
      }).join('') + '</ul>';
    }
    return treeHtml('root', 0);
  }
  function bindAdminButtons(container) {
    if (!container || container.dataset.adminBound) return;
    container.dataset.adminBound = '1';
    container.addEventListener('click', function (e) {
      var pr = e.target.closest('[data-promote-user]');
      var dm = e.target.closest('[data-demote-user]');
      if (pr) promoteToAdmin(pr.dataset.promoteUser);
      else if (dm) demoteAdmin(dm.dataset.demoteUser);
    });
  }

  /* ---------- تحليل كل مندوب (اليوم) ---------- */
  function perUserStats(userId, parcels, dateISO) {
    var mine = parcels.filter(function (p) { return p.assigned_to === userId || p.created_by === userId || p.handed_to === userId; });
    var day = mine.filter(function (p) { return !dateISO || parcelDay(p) === dateISO; });
    function sum(arr) { var s = 0; arr.forEach(function (p) { s += totalOf(p); }); return s; }
    function f(st) { return day.filter(function (p) { return p.status === st; }); }
    var pend = day.filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; });
    return {
      total: mine.length,
      delivered: f('delivered').length, deliveredAmt: sum(f('delivered')),
      pending: pend.length, pendingAmt: sum(pend),
      rejected: f('rejected').length, rejectedAmt: sum(f('rejected')),
      rescheduled: f('rescheduled').length
    };
  }

  /* ---------- admin: المستخدمين + تحليل كل مندوب ----------
     ليه الأدمن ممكن ميشوفش حد تحته؟ لأن مفيش حد مسجّل تحته أصلًا:
     الحسابات الجديدة بتتعمل parent_id = null ومستنية التفعيل،
     وبتظهر هنا في "حسابات مستنية التفعيل" — والأدمن بيفعّلها
     وبيحط كل واحد تحت حد. الشجرة بتعرض كل المستخدمين الظاهرين
     للأدمن (visibleUserIds = الكل). */
  function renderAdmin() {
    if (!currentUser || !isAdmin(currentUser)) return;
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], parcels = all[1];
      var ids = visibleUserIds(currentUser, users);
      var visible = users.filter(function (u) { return ids.indexOf(u.id) !== -1; });
      var pendEl = $('#admin-pending');
      if (pendEl) {
        var pending = users.filter(function (u) { return u.active === false; });
        pendEl.innerHTML = pending.length
          ? '<div class="card"><h3>⏳ حسابات مستنية التفعيل (' + pending.length + ')</h3>' +
            pending.map(function (u) {
              return '<div class="kv"><span>👤 ' + esc(u.display_name) + '</span><button type="button" class="btn btn-green" data-admin-activate="' + u.id + '" style="min-height:44px">فعّل</button></div>';
            }).join('') +
            '<p class="muted">اللي يعمل حساب من برّه بيستنى التفعيل هنا.</p></div>'
          : '';
        $$('#admin-pending [data-admin-activate]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            dbGet('users', btn.dataset.adminActivate).then(function (u) {
              if (!u) return;
              u.active = true; u.parent_id = currentUser.id; u.updated_at = new Date().toISOString();
              return saveRecord('users', u);
            }).then(function () { renderAdmin(); });
          });
        });
      }
      var treeEl = $('#admin-users-tree');
      if (treeEl) treeEl.innerHTML = userTreeHtml(users, visible) || '<p class="empty-state">مفيش مستخدمين غيرك لسه — اللي يعمل حساب من برّه هيظهر هنا مستني التفعيل.</p>';
      bindAdminButtons(treeEl);
      var perEl = $('#admin-per-user');
      if (perEl) {
        var today = todayISO();
        perEl.innerHTML = visible.filter(function (u) { return u.id !== currentUser.id; }).map(function (u) {
          var s = perUserStats(u.id, parcels, today);
          return '<div class="kv"><span>👤 ' + esc(u.display_name) + '<br><small>إجمالي شحناته: ' + s.total + ' • مسلّم: ' + s.delivered + ' • معلّق: ' + s.pending + ' • مرفوض: ' + s.rejected + ' • مؤجل: ' + s.rescheduled + '</small></span><b>' + fmt(s.deliveredAmt) + ' جنيه اتسلّم</b></div>';
        }).join('') || '<p class="muted">مفيش مناديب تحتك لسه.</p>';
      }
    });
  }

  /* ============================================================
     المشاوير (GPS — والموبايل مفتوح بس) + العداد + يدوي
     ============================================================ */
  var activeTrip = null, gpsWatchId = null, gpsLast = null, gpsTimer = null, tripStartTs = 0;
  function renderTrip() {
    if (!currentUser) return;
    dbGetAll('trips').then(function (trips) {
      var today = todayISO();
      var mine = trips.filter(function (t) { return t.user_id === currentUser.id && (t.started_at || '').slice(0, 10) === today; });
      var info = dayKmInfo(mine);
      var sumEl = $('#trips-today-summary');
      if (sumEl) sumEl.textContent = info.km > 0 ? 'مسافة النهاردة: ' + fmt(info.km) + ' كم (' + info.label + ')' : 'لسه مفيش مسافة متسجلة النهاردة.';
      $('#trips-list').innerHTML = mine.slice().reverse().map(function (t) {
        return '<li><div class="title">' + fmt(t.distance_km) + ' كم</div>' +
          '<div class="meta">المصدر: ' + ({ gps: 'GPS (والموبايل مفتوح)', odometer: 'فرق العداد', manual: 'إدخال يدوي', planned: 'مسافة مخططة', areas: 'تقدير بالمناطق' })[t.distance_source] + (t.areas && t.areas.length ? ' (' + t.areas.map(esc).join('، ') + ')' : '') + ' • ' + niceTime(t.started_at) + (t.ended_at ? ' ← ' + niceTime(t.ended_at) : '') + ' • ' + (t.vehicle_type === 'car' ? '🚗 عربية' : '🏍️ موتوسيكل') + '</div></li>';
      }).join('');
      $('#trips-empty').style.display = mine.length ? 'none' : '';
    });
    renderAreasSection();
    if (!activeTrip) {
      $('#trip-live-km').textContent = '0.0';
      $('#trip-live-time').textContent = '0:00';
      $('#trip-status').textContent = 'مفيش مشوار شغال دلوقتي.';
      $('#trip-start-btn').disabled = false; $('#trip-end-btn').disabled = true;
    }
  }
  function startTrip() {
    if (!navigator.geolocation) { alert('المتصفح ده مش بيدعم GPS — استخدم العداد أو الإدخال اليدوي تحت.'); return; }
    tripStartTs = Date.now();
    activeTrip = { id: uid(), user_id: currentUser.id, vehicle_type: currentUser.vehicle_type || 'motorcycle', started_at: new Date().toISOString(), ended_at: null, distance_km: 0, distance_source: 'gps', odometer_start: null, odometer_end: null, created_at: new Date().toISOString() };
    gpsLast = null;
    $('#trip-status').textContent = 'المشوار شغال — خلّي التطبيق مفتوح قدامك عشان الـ GPS يتتبع. (مفيش تتبع في الخلفية في الـ PWA)';
    $('#trip-start-btn').disabled = true; $('#trip-end-btn').disabled = false;
    gpsWatchId = navigator.geolocation.watchPosition(function (pos) {
      var p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (pos.coords.accuracy && pos.coords.accuracy > 60) return; // تجاهل قراءات ضعيفة الدقة
      if (gpsLast) {
        var d = haversineKm(gpsLast, p);
        if (d > 0.01) activeTrip.distance_km += d; // تجاهل الاهتزاز أقل من 10 متر
      }
      gpsLast = p;
      $('#trip-live-km').textContent = fmt(activeTrip.distance_km);
    }, function () { $('#trip-status').textContent = '⚠️ الـ GPS مش شغال — اتأكد من الإذن، أو كمّل بالعداد/يدوي.'; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 });
    gpsTimer = setInterval(function () {
      var s = Math.floor((Date.now() - tripStartTs) / 1000);
      $('#trip-live-time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }, 1000);
  }
  function endTrip() {
    if (!activeTrip) return;
    if (gpsWatchId != null) navigator.geolocation.clearWatch(gpsWatchId);
    if (gpsTimer) clearInterval(gpsTimer);
    gpsWatchId = null; gpsTimer = null;
    activeTrip.ended_at = new Date().toISOString();
    activeTrip.distance_km = Math.round(activeTrip.distance_km * 100) / 100;
    var trip = activeTrip; activeTrip = null;
    saveRecord('trips', trip).then(function () {
      alert('المشوار اتحفظ ✅ المسافة: ' + fmt(trip.distance_km) + ' كم (مصدر: GPS).');
      renderTrip();
    });
  }

  /* ---------- تقدير المسافة بالمناطق (اختياري) ----------
     كل مندوب بيسجّل مرة واحدة تقدير الكيلومترات لكل منطقة بيلف فيها
     (مثلًا: مدينة نصر 30 كم)، وبعدها كل يوم يعلّم على المناطق اللي
     لف فيها والتطبيق بيجمعها كمشوار بمصدر "areas". التقديرات محلية
     على موبايلك بس لحد دلوقتي (مفيش جدول ليها في Supabase لسه). */
  function getAreaEstimates(userId) {
    return dbGet('settings', 'areas_' + userId).then(function (rec) { return (rec && rec.areas) || []; });
  }
  function saveAreaEstimates(userId, areas) {
    return dbPut('settings', { id: 'areas_' + userId, user_id: userId, areas: areas, updated_at: new Date().toISOString() });
  }
  function renderAreasSection() {
    if (!currentUser) return;
    Promise.all([dbGetAll('parcels'), getAreaEstimates(currentUser.id)]).then(function (all) {
      var parcels = all[0], areas = all[1];
      var mine = parcels.filter(function (p) { return p.created_by === currentUser.id || p.assigned_to === currentUser.id || p.handed_to === currentUser.id; });
      var districts = {};
      mine.forEach(function (p) { if (p.district) districts[p.district] = true; });
      var dl = $('#area-districts');
      if (dl) dl.innerHTML = Object.keys(districts).map(function (d) { return '<option value="' + esc(d) + '">'; }).join('');
      var list = $('#areas-list');
      if (list) {
        list.innerHTML = areas.length ? areas.map(function (a) {
          return '<label style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" data-area-name="' + esc(a.name) + '" data-area-km="' + a.km + '" style="width:28px;height:28px;min-height:28px"><span><span class="title">' + esc(a.name) + '</span> — <span class="big">' + fmt(a.km) + '</span> كم</span></label>';
        }).join('') : '<p class="muted">لسه مسجّلتش تقدير لأي منطقة — ضيف منطقة وتقديرها من تحت (مرة واحدة بس).</p>';
      }
    });
  }

  /* ============================================================
     البنزين — تعليم كم/لتر
     ============================================================ */
  function renderFuel() {
    if (!currentUser) return;
    getVehicleSettings(currentUser.id).then(function (v) {
      var priceEl = $('#f-price'); if (priceEl && !priceEl.value) priceEl.value = v.fuel_price_per_litre || 22.25;
      var typeEl = $('#f-type'); if (typeEl) typeEl.value = v.fuel_type || '92';
    });
    Promise.all([dbGetAll('fuel'), dbGetAll('trips')]).then(function (all) {
      var logs = all[0].filter(function (f) { return f.user_id === currentUser.id; }).sort(function (a, b) { return String(b.logged_at).localeCompare(String(a.logged_at)); });
      var learned = learnedKmL(logs);
      var actual = actualFuelPerKm(currentUser.id, all[0], all[1]);
      $('#fuel-learned').innerHTML = (learned ?
        '<h3>استهلاكك الحقيقي (متعلَّم من التعبئات)</h3><div class="money">' + fmt(learned.kml) + ' <small>كم/لتر</small></div><p class="muted">من ' + learned.points + ' تعبئة بعدّاد، إجمالي ' + fmtInt(learned.km) + ' كم ÷ ' + fmt(learned.litres) + ' لتر. الرقم ده هو اللي بيتحسب بيه البنزين في التقرير.</p>' :
        '<h3>استهلاكك الحقيقي</h3><p class="muted">لسه متعلمناش استهلاكك — سجّل تعبئتين على الأقل بقراءة العداد، والتطبيق هيحسب كم/لتر لوحده. لحد ما يحصل ده، بيستخدم الرقم اللي في إعدادات المركبة.</p>') +
        (actual
          ? '<p class="note ok">⛽ تكلفة البنزين الفعلية: <b>' + fmt(actual.perKm) + ' جنيه/كم</b> (' + esc(actual.note) + ') — التعبئة بتتقسم على أيامك لحد التعبئة الجاية، وده اللي بيتحسب بيه البنزين في التقرير.</p>'
          : '<p class="muted">لسه مفيش دورتين تعبئة عشان نحسب تكلفة البنزين من فلوسك الفعلية — سجّل تعبئة تانية والتطبيق هيحسبها لوحده. لحد ما يحصل ده، التقرير بيستخدم تقدير السعر ÷ الاستهلاك.</p>');
      $('#fuel-list').innerHTML = logs.slice(0, 20).map(function (f) {
        return '<li><div class="title">' + fmt(f.litres) + ' لتر • ' + fmtInt(f.amount) + ' جنيه</div><div class="meta">' + niceDate((f.logged_at || '').slice(0, 10)) + ' ' + niceTime(f.logged_at) + (f.odometer_km != null ? ' • العداد: ' + fmtInt(f.odometer_km) + ' كم' : '') + ' • ' + esc(f.fuel_type || '') + '</div></li>';
      }).join('');
      $('#fuel-empty').style.display = logs.length ? 'none' : '';
    });
  }

  /* ============================================================
     المصاريف
     ============================================================ */
  function renderExpenses() {
    if (!currentUser) return;
    var d = $('#e-date'); if (d && !d.value) d.value = todayISO();
    dbGetAll('expenses').then(function (all) {
      var today = todayISO();
      var mine = all.filter(function (e) { return e.user_id === currentUser.id && e.expense_date === today; });
      $('#expenses-list').innerHTML = mine.slice().reverse().map(function (e) {
        return '<li><div class="title">' + (CAT_LABEL[e.category] || e.category) + ' — <span class="big">' + fmtInt(e.amount) + '</span> جنيه</div><div class="meta">' + esc(e.note || '') + '</div></li>';
      }).join('');
      $('#expenses-empty').style.display = mine.length ? 'none' : '';
    });
  }

  /* ============================================================
     المركبة والتكاليف
     ============================================================ */
  function renderVehicle() {
    if (!currentUser) return;
    getVehicleSettings(currentUser.id).then(function (v) {
      $('#v-type').value = v.vehicle_type;
      $('#v-fuel-type').value = v.fuel_type;
      $('#v-price').value = v.fuel_price_per_litre;
      $('#v-kml').value = v.km_per_litre || '';
      $('#v-fee').value = v.fee_per_parcel || '';
      $('#v-purchase').value = v.purchase_price || '';
      $('#v-resale').value = v.resale_value || '';
      $('#v-lifetime').value = v.lifetime_km || '';
      $('#v-monthly-dep').value = v.monthly_depreciation || '';
      return dbGetAll('fuel').then(function (logs) {
        var learned = learnedKmL(logs.filter(function (f) { return f.user_id === currentUser.id; }));
        $('#v-kml-note').textContent = learned ? 'التطبيق اتعلم من تعبئاتك: ' + fmt(learned.kml) + ' كم/لتر — لو وافقت، اكتب الرقم ده في الخانة فوق.' : 'لسه مفيش تعبئات بعدّاد كفاية عشان نتعلم — الرقم الافتراضي: موتوسيكل 30 كم/لتر، عربية صغيرة 15 كم/لتر.';
        var bd = costBreakdown(v, 100, null, 0, 1);
        $('#vehicle-summary').innerHTML = '<h3>تكلفتك لكل 100 كم (حسب إعداداتك الحالية)</h3>' +
          '<div class="kv"><span>بنزين (100 كم)</span><b>' + fmt(bd.fuel) + ' جنيه</b></div>' +
          '<div class="kv"><span>بنزين لكل كم</span><b>' + fmt(bd.fuelPerKm) + ' جنيه/كم</b></div>' +
          '<div class="kv"><span>إهلاك لكل كم</span><b>' + (bd.deprPerKm != null ? fmt(bd.deprPerKm) + ' جنيه/كم' : (v.monthly_depreciation ? fmt(v.monthly_depreciation / 30) + ' جنيه/يوم (من الشهري)' : '— حدد أرقام الإهلاك فوق')) + '</b></div>' +
          '<p class="muted">الصيانة لكل كم بتتحسب من مصاريفك الفعلية (آخر 30 يوم ÷ كيلومترات نفس الفترة) وبتظهر في التقرير — مش رقم ثابت هنا.</p>';
      });
    });
  }

  /* ============================================================
     التقارير — حساب اليوم / الأسبوع + اللي المفروض يجيبوا فلوس
     ============================================================ */
  function renderReports() {
    if (!currentUser) return;
    applyUiText();
    var d = $('#report-date'); if (d && !d.value) d.value = todayISO();
    var m = $('#report-month'); if (m && !m.value) m.value = todayISO().slice(0, 7);
    var mw = $('#report-month-wrap'); if (mw) mw.hidden = reportTab !== 'monthly';
    $$('#report-tabs .chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.tab === reportTab)); });
    dbGetAll('users').then(function (users) {
      var ids = visibleUserIds(currentUser, users);
      var scope = $('#report-scope');
      var cur = scope.value;
      scope.innerHTML = '<option value="me">أنا بس (' + esc(currentUser.display_name) + ')</option>' +
        (currentUser.role !== 'courier' ? '<option value="team">كل اللي تحتي</option>' : '') +
        ids.filter(function (id) { return id !== currentUser.id; }).map(function (id) {
          var u = null; users.forEach(function (x) { if (x.id === id) u = x; });
          return u ? '<option value="' + u.id + '">' + esc(u.display_name) + '</option>' : '';
        }).join('');
      if (cur) scope.value = cur;
    });
    runReport();
  }

  function runReport() {
    if (!currentUser) return;
    var token = ++reportRunToken;
    if (reportTab === 'monthly') return runMonthlyReport(token);
    if (reportTab === 'rejected') return runRejectedReport(token);
    if (reportTab === 'money') return runMoneyReport(token);
    return runDailyReport(token);
  }

  function runDailyReport(token) {
    if (!currentUser) return;
    var dateISO = $('#report-date').value || todayISO();
    var scope = $('#report-scope').value || 'me';
    var days = 1;
    var fromISO = dateISO;
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events'), dbGetAll('trips'), dbGetAll('expenses'), dbGetAll('fuel')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2], trips = all[3], expenses = all[4], fuelLogs = all[5];
      var targetIds;
      if (scope === 'me') targetIds = [currentUser.id];
      else if (scope === 'team') targetIds = visibleUserIds(currentUser, users);
      else targetIds = [scope];
      var inRange = function (iso) { return iso && iso.slice(0, 10) >= fromISO && iso.slice(0, 10) <= dateISO; };
      var evs = events.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && inRange(e.event_at); });
      var delivered = evs.filter(function (e) { return e.status === 'delivered'; });
      var failed = evs.filter(function (e) { return e.status === 'failed' || e.status === 'rejected'; });
      var rescheduled = evs.filter(function (e) { return e.status === 'rescheduled'; });
      var returned = evs.filter(function (e) { return e.status === 'returned'; });
      var codCollected = 0; delivered.forEach(function (e) { codCollected += num(e.cod_collected); });
      var myTrips = trips.filter(function (t) { return targetIds.indexOf(t.user_id) !== -1 && inRange(t.started_at); });
      var km = 0; myTrips.forEach(function (t) { km += num(t.distance_km); });
      var myExpenses = expenses.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && e.expense_date >= fromISO && e.expense_date <= dateISO; });
      var otherExp = 0, handovers = 0;
      myExpenses.forEach(function (e) {
        if (e.category === 'handover') handovers += num(e.amount);
        else if (OTHER_CATS.indexOf(e.category) !== -1) otherExp += num(e.amount);
        // مصاريف الصيانة مش بتتخصم مباشرة — بتتخصم لكل كم (طريقة الفترة)
      });
      // أجر: من الطرد نفسه، ولو صفر من إعدادات صاحبه
      var gross = 0, feeMissing = 0;
      delivered.forEach(function (e) {
        var p = null; parcels.forEach(function (x) { if (x.id === e.parcel_id) p = x; });
        var fee = p ? num(p.fee) : 0;
        if (fee > 0) gross += fee; else feeMissing++;
      });
      // تكاليف المركبة: بنحسبها لصاحب التقرير (أنا) — لو النطاق فريق، بنجمع لكل واحد بإعداداته
      var kmInfo = dayKmInfo(myTrips);
      var costPromises = targetIds.map(function (uid) {
        return getVehicleSettings(uid).then(function (v) {
          var learned = learnedKmL(fuelLogs.filter(function (f) { return f.user_id === uid; }));
          if (learned) v = Object.assign({}, v, { km_per_litre: learned.kml });
          var uTrips = myTrips.filter(function (t) { return t.user_id === uid; });
          var uKm = 0; uTrips.forEach(function (t) { uKm += num(t.distance_km); });
          var uExp = myExpenses.filter(function (e) { return e.user_id === uid; });
          var maint = maintenancePerKm(uExp, trips.filter(function (t) { return t.user_id === uid; }), 30);
          var uOther = 0; uExp.forEach(function (e) { if (OTHER_CATS.indexOf(e.category) !== -1) uOther += num(e.amount); });
          var actual = actualFuelPerKm(uid, fuelLogs, trips);
          return { bd: costBreakdown(v, uKm, maint.perKm, uOther, days, actual ? actual.perKm : null), actual: actual };
        });
      });
      Promise.all(costPromises).then(function (costs) {
        var fuel = 0, maint = 0, depr = 0, other = 0, fuelNote = '';
        costs.forEach(function (c) { fuel += c.bd.fuel; maint += c.bd.maint; depr += c.bd.depr; other += c.bd.other; if (c.actual && !fuelNote) fuelNote = c.actual.note + ' = ' + fmt(c.actual.perKm) + ' جنيه/كم'; });
        var fuelMethod = fuelNote ? 'actual' : 'estimate';
        var net = gross - fuel - maint - depr - other;
        var codToRemit = codCollected - handovers;
        var visible = visibleParcels(currentUser, users, parcels);
        var missing = visible.filter(function (p) { return (p.status === 'pending' || p.status === 'assigned') && parcelDay(p) <= dateISO; });
        var received = visible.filter(function (p) { return parcelDay(p) === dateISO; });
        // المفروض تستلم اليوم: إجمالي تحصيل شحنات اليوم (من غير اللي رجع للشركة)
        var toCollectDay = 0;
        received.forEach(function (p) { if (p.status !== 'returned') toCollectDay += totalOf(p); });
        var label = niceDate(dateISO);
        var html = '<div class="card"><h3>تقرير يومي — ' + label + '</h3>' +
          '<div class="stat-grid">' +
          '<div class="stat"><div class="num">' + fmtInt(received.length) + '</div><div class="lbl">استلمت شحنة</div></div>' +
          '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">اتسلم ✓</div></div>' +
          '<div class="stat red"><div class="num">' + fmtInt(failed.length) + '</div><div class="lbl">مرفوضة ✗</div></div>' +
          '<div class="stat amber"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">اتأجل لبكرة</div></div>' +
          '</div>' +
          '<div class="kv"><span>رجّع للشركة</span><b>' + fmtInt(returned.length) + ' طرد</b></div>' +
          '<div class="kv"><span>لسه مخلصش (باقي)</span><b>' + fmtInt(missing.length) + ' طرد</b></div>' +
          '<div style="text-align:center;margin:8px 0"><div class="muted">صافي مكسبك</div><div class="money ' + (net >= 0 ? 'pos' : 'neg') + '">' + fmtInt(net) + ' <small>جنيه</small></div></div>' +
          '<table class="report">' +
          '<tr><td>إجمالي مقابل التوصيل (' + delivered.length + ' طرد متسلم)</td><td class="num">' + fmt(gross) + '</td></tr>' +
          '<tr><td>بنزين (' + fmt(km) + ' كم' + (kmInfo.label ? ' — ' + kmInfo.label : '') + ')</td><td class="num">' + (km === 0 ? '—' : '− ' + fmt(fuel)) + '</td></tr>' +
          '<tr><td>صيانة (لكل كم — طريقة الفترة)</td><td class="num">− ' + fmt(maint) + '</td></tr>' +
          '<tr><td>إهلاك (الاهلاك) — سطر لوحده</td><td class="num">− ' + fmt(depr) + '</td></tr>' +
          '<tr><td>مصاريف مشوار (كارتة / ركنة / تليفون / غيره)</td><td class="num">− ' + fmt(other) + '</td></tr>' +
          '<tr class="total"><td>الصافي</td><td class="num">' + fmt(net) + '</td></tr>' +
          '</table>' +
          (feeMissing ? '<p class="note">⚠️ فيه ' + feeMissing + ' طرد متسلم من غير مقابل توصيل متسجل — حدد مقابل توصيل الطرد في «مركبتي والتكاليف» أو في الطرد نفسه، عشان الحساب يبقى صح.</p>' : '') +
          (km === 0 ? '<p class="note">مفيش بيانات بنزين/مسافة اليوم — سجّل مشوار من «مشوار جديد» (GPS أو يدوي أو بالمناطق)، أو سجّل تعبئة من «بنزين»، والتقرير هيحسب البنزين لوحده. باقي التقرير شغال عادي.</p>' :
            '<p class="muted">طريقة حساب البنزين: ' + (fuelMethod === 'actual' ? 'من تعبئاتك الفعلية — ' + esc(fuelNote) + '، وبتتقسم على الأيام لحد التعبئة الجاية.' : 'تقديري من سعر اللتر والاستهلاك — سجّل تعبئة تانية عشان نحسبها من فلوسك الفعلية.') + '</p>') +
          '<h3>التحصيل (COD)</h3>' +
          '<div class="kv"><span>المفروض تستلم اليوم (إجمالي تحصيل شحنات اليوم)</span><b>' + fmt(toCollectDay) + ' جنيه</b></div>' +
          '<div class="kv"><span>اتحصّل من العملاء</span><b>' + fmt(codCollected) + ' جنيه</b></div>' +
          '<div class="kv"><span>اتسلّم للي فوقك (تسليم فلوس)</span><b>' + fmt(handovers) + ' جنيه</b></div>' +
          '<div class="kv"><span><b>المفروض يورّد (لسه معاك)</b></span><b>' + fmt(codToRemit) + ' جنيه</b></div>' +
          '<h3>الناقص</h3>' +
          '<p>لسه متسلمش: <b>' + missing.length + ' طرد</b> (مستلم أو متوزع ولسه مخلصش). ' + (missing.length ? 'راجع قايمة «شحنات اليوم».' : 'مفيش ناقص — كل الطرود مخلصة. 🎉') + '</p>' +
          '</div>';
        lastReportText = 'تقرير يومي ' + label + '\nاستلمت: ' + received.length + ' شحنة\nاتسلم: ' + delivered.length + '\nمرفوضة: ' + failed.length + '\nاتأجل لبكرة: ' + rescheduled.length + '\nرجع للشركة: ' + returned.length + '\nباقي: ' + missing.length + '\nالمفروض تستلم: ' + fmt(toCollectDay) + ' جنيه\nالصافي: ' + fmt(net) + ' جنيه\nاتحصّل: ' + fmt(codCollected) + ' جنيه — المفروض يورّد: ' + fmt(codToRemit) + ' جنيه';
        lastReportRows = [['تقرير يومي', label, 'استلمت', received.length], ['تقرير يومي', label, 'اتسلم', delivered.length], ['تقرير يومي', label, 'مرفوضة', failed.length], ['تقرير يومي', label, 'اتأجل', rescheduled.length], ['تقرير يومي', label, 'رجع للشركة', returned.length], ['تقرير يومي', label, 'المفروض تستلم (جنيه)', Math.round(toCollectDay)], ['تقرير يومي', label, 'الصافي (جنيه)', Math.round(net)], ['تقرير يومي', label, 'اتحصّل (جنيه)', Math.round(codCollected)], ['تقرير يومي', label, 'المفروض يورّد (جنيه)', Math.round(codToRemit)]];
        if (token !== reportRunToken) return; // تشغيل أحدث بدأ — متكتبش فوقه
        $('#report-output').innerHTML = html;

        // لكل مندوب تحتك: المفروض يجيب كام
        var teamIds = visibleUserIds(currentUser, users).filter(function (id) { return id !== currentUser.id; });
        if (!teamIds.length || currentUser.role === 'courier') {
          $('#report-per-courier').innerHTML = '<p class="muted">مفيش مناديب تحتك — انت بتشوف حسابك بس.</p>';
          return;
        }
        var rows = teamIds.map(function (uid) {
          var u = null; users.forEach(function (x) { if (x.id === uid) u = x; });
          if (!u) return '';
          var uDel = events.filter(function (e) { return e.user_id === uid && e.status === 'delivered' && inRange(e.event_at); });
          var uCod = 0; uDel.forEach(function (e) { uCod += num(e.cod_collected); });
          var uHand = 0; myExpenses.forEach(function (e) { if (e.user_id === uid && e.category === 'handover') uHand += num(e.amount); });
          var uGross = 0; uDel.forEach(function (e) { var p = null; parcels.forEach(function (x) { if (x.id === e.parcel_id) p = x; }); uGross += p ? num(p.fee) : 0; });
          return '<div class="kv"><span>👤 ' + esc(u.display_name) + ' — سلّم ' + uDel.length + ' طرد • مقابل توصيله ' + fmt(uGross) + ' جنيه</span><b>يجيب لك: ' + fmt(uCod - uHand) + ' جنيه</b></div>';
        }).join('');
        $('#report-per-courier').innerHTML = rows || '<p class="muted">مفيش بيانات لمناديب تحتك في الفترة دي.</p>';
      });
    });
  }

  /* ---------- حساب تكاليف مشترك للتقارير (بنزين + صيانة + إهلاك) ---------- */
  function computeCostsFor(targetIds, trips, expenses, fuelLogs, days, allTrips) {
    var promises = targetIds.map(function (uid) {
      return getVehicleSettings(uid).then(function (v) {
        var learned = learnedKmL(fuelLogs.filter(function (f) { return f.user_id === uid; }));
        if (learned) v = Object.assign({}, v, { km_per_litre: learned.kml });
        var uTrips = trips.filter(function (t) { return t.user_id === uid; });
        var uKm = 0; uTrips.forEach(function (t) { uKm += num(t.distance_km); });
        var uExp = expenses.filter(function (e) { return e.user_id === uid; });
        var maint = maintenancePerKm(uExp, (allTrips || trips).filter(function (t) { return t.user_id === uid; }), 30);
        var uOther = 0; uExp.forEach(function (e) { if (OTHER_CATS.indexOf(e.category) !== -1) uOther += num(e.amount); });
        var actual = actualFuelPerKm(uid, fuelLogs, allTrips || trips);
        return { bd: costBreakdown(v, uKm, maint.perKm, uOther, days, actual ? actual.perKm : null), actual: actual };
      });
    });
    return Promise.all(promises).then(function (costs) {
      var out = { fuel: 0, maint: 0, depr: 0, other: 0, km: 0, fuelMethod: 'estimate', fuelNote: '' };
      costs.forEach(function (c) {
        out.fuel += c.bd.fuel; out.maint += c.bd.maint; out.depr += c.bd.depr; out.other += c.bd.other; out.km += c.bd.km;
        if (c.actual) { out.fuelMethod = 'actual'; if (!out.fuelNote) out.fuelNote = c.actual.note + ' = ' + fmt(c.actual.perKm) + ' جنيه/كم'; }
      });
      return out;
    });
  }
  function perCourierMoney(users, events, parcels, expenses, fromISO, toISO) {
    return users.map(function (u) {
      var uDel = events.filter(function (e) { return e.user_id === u.id && e.status === 'delivered' && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO; });
      var uCod = 0; uDel.forEach(function (e) { uCod += num(e.cod_collected); });
      var uHand = 0; expenses.forEach(function (e) { if (e.user_id === u.id && e.category === 'handover' && e.expense_date >= fromISO && e.expense_date <= toISO) uHand += num(e.amount); });
      var uGross = 0; uDel.forEach(function (e) { var p = null; parcels.forEach(function (x) { if (x.id === e.parcel_id) p = x; }); uGross += p ? num(p.fee) : 0; });
      return { user: u, delivered: uDel.length, cod: uCod, handed: uHand, gross: uGross, toRemit: uCod - uHand };
    });
  }

  /* ---------- تقرير شهري ---------- */
  function runMonthlyReport(token) {
    if (!currentUser) return;
    var month = $('#report-month').value || todayISO().slice(0, 7);
    var fromISO = month + '-01';
    var d = new Date(month + '-01T00:00:00'); d.setMonth(d.getMonth() + 1); d.setDate(0);
    var toISO = dateStr(d);
    var scope = $('#report-scope').value || 'me';
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events'), dbGetAll('trips'), dbGetAll('expenses'), dbGetAll('fuel')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2], trips = all[3], expenses = all[4], fuelLogs = all[5];
      var targetIds = scope === 'me' ? [currentUser.id] : scope === 'team' ? visibleUserIds(currentUser, users) : [scope];
      var inRange = function (iso) { return iso && iso.slice(0, 10) >= fromISO && iso.slice(0, 10) <= toISO; };
      var evs = events.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && inRange(e.event_at); });
      var delivered = evs.filter(function (e) { return e.status === 'delivered'; });
      var rejected = evs.filter(function (e) { return e.status === 'rejected' || e.status === 'failed'; });
      var rescheduled = evs.filter(function (e) { return e.status === 'rescheduled'; });
      var returned = evs.filter(function (e) { return e.status === 'returned'; });
      var visible = visibleParcels(currentUser, users, parcels);
      var received = visible.filter(function (p) { return parcelDay(p) >= fromISO && parcelDay(p) <= toISO; });
      var codCollected = 0; delivered.forEach(function (e) { codCollected += num(e.cod_collected); });
      var gross = 0; delivered.forEach(function (e) { var p = null; parcels.forEach(function (x) { if (x.id === e.parcel_id) p = x; }); gross += p ? num(p.fee) : 0; });
      var myTrips = trips.filter(function (t) { return targetIds.indexOf(t.user_id) !== -1 && inRange(t.started_at); });
      var myExpenses = expenses.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && e.expense_date >= fromISO && e.expense_date <= toISO; });
      computeCostsFor(targetIds, myTrips, myExpenses, fuelLogs, 30, trips).then(function (costs) {
        var net = gross - costs.fuel - costs.maint - costs.depr - costs.other;
        var handovers = 0; myExpenses.forEach(function (e) { if (e.category === 'handover') handovers += num(e.amount); });
        var perCourier = perCourierMoney(users.filter(function (u) { return targetIds.indexOf(u.id) !== -1; }), events, parcels, expenses, fromISO, toISO);
        var monthName = new Date(month + '-01T00:00:00').toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
        var html = '<div class="card"><h3>🗓️ تقرير شهري — ' + monthName + '</h3>' +
          '<div class="stat-grid">' +
          '<div class="stat"><div class="num">' + fmtInt(received.length) + '</div><div class="lbl">استلمت شحنة</div></div>' +
          '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">اتسلم ✓</div></div>' +
          '<div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">مرفوضة ✗</div></div>' +
          '<div class="stat amber"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">اتأجل</div></div>' +
          '</div>' +
          '<div style="text-align:center;margin:8px 0"><div class="muted">صافي مكسب الشهر</div><div class="money ' + (net >= 0 ? 'pos' : 'neg') + '">' + fmtInt(net) + ' <small>جنيه</small></div></div>' +
          '<table class="report">' +
          '<tr><td>إجمالي مقابل التوصيل (' + delivered.length + ' طرد)</td><td class="num">' + fmt(gross) + '</td></tr>' +
          '<tr><td>بنزين (' + fmt(costs.km) + ' كم)</td><td class="num">' + (costs.km === 0 ? '—' : '− ' + fmt(costs.fuel)) + '</td></tr>' +
          '<tr><td>صيانة</td><td class="num">− ' + fmt(costs.maint) + '</td></tr>' +
          '<tr><td>إهلاك</td><td class="num">− ' + fmt(costs.depr) + '</td></tr>' +
          '<tr><td>مصاريف مشوار</td><td class="num">− ' + fmt(costs.other) + '</td></tr>' +
          '<tr class="total"><td>الصافي</td><td class="num">' + fmt(net) + '</td></tr>' +
          '</table>' +
          (costs.km === 0 ? '<p class="note">مفيش بيانات بنزين/مسافة في الشهر ده — سجّل مشاويرك (GPS أو يدوي أو بالمناطق) والتقرير هيحسب البنزين لوحده.</p>' :
            '<p class="muted">طريقة حساب البنزين: ' + (costs.fuelMethod === 'actual' ? 'من تعبئاتك الفعلية — ' + esc(costs.fuelNote) + '.' : 'تقديري من سعر اللتر والاستهلاك.') + '</p>') +
          '<div class="kv"><span>اتحصّل من العملاء</span><b>' + fmt(codCollected) + ' جنيه</b></div>' +
          '<div class="kv"><span>اتسلّم للي فوقك</span><b>' + fmt(handovers) + ' جنيه</b></div>' +
          '<div class="kv"><span><b>المفروض يورّد</b></span><b>' + fmt(codCollected - handovers) + ' جنيه</b></div>' +
          '<h3>لكل مندوب في الشهر</h3>' +
          (perCourier.map(function (r) {
            return '<div class="kv"><span>👤 ' + esc(r.user.display_name) + ' — سلّم ' + r.delivered + ' طرد • مقابل توصيله ' + fmt(r.gross) + ' جنيه</span><b>يجيب: ' + fmt(r.toRemit) + ' جنيه</b></div>';
          }).join('') || '<p class="muted">مفيش بيانات.</p>') +
          '</div>';
        lastReportText = 'تقرير شهري ' + monthName + '\nاستلمت: ' + received.length + '\nاتسلم: ' + delivered.length + '\nمرفوضة: ' + rejected.length + '\nاتأجل: ' + rescheduled.length + '\nرجع: ' + returned.length + '\nالصافي: ' + fmt(net) + ' جنيه\nاتحصّل: ' + fmt(codCollected) + ' جنيه';
        lastReportRows = [['تقرير شهري', monthName, 'استلمت', received.length], ['تقرير شهري', monthName, 'اتسلم', delivered.length], ['تقرير شهري', monthName, 'مرفوضة', rejected.length], ['تقرير شهري', monthName, 'الصافي (جنيه)', Math.round(net)], ['تقرير شهري', monthName, 'اتحصّل (جنيه)', Math.round(codCollected)]];
        if (token !== reportRunToken) return;
        $('#report-output').innerHTML = html;
        renderPerCourierBlock(users, events, parcels, expenses, fromISO, toISO);
      });
    });
  }

  /* ---------- تقرير المرفوضات ---------- */
  function runRejectedReport(token) {
    if (!currentUser) return;
    var dateISO = $('#report-date').value || todayISO();
    var month = dateISO.slice(0, 7);
    var fromISO = month + '-01';
    var d = new Date(month + '-01T00:00:00'); d.setMonth(d.getMonth() + 1); d.setDate(0);
    var toISO = dateStr(d);
    var scope = $('#report-scope').value || 'me';
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2];
      var targetIds = scope === 'me' ? [currentUser.id] : scope === 'team' ? visibleUserIds(currentUser, users) : [scope];
      var visible = visibleParcels(currentUser, users, parcels);
      // المرفوضة في الشهر: حالتها مرفوضة، أو اترفضت في الشهر ده وبعدين رجعت للشركة
      // (عشان مصيرها يظهر: لسه معلّقة ولا رجعت)
      var rejectedEventIds = {};
      events.forEach(function (e) {
        if ((e.status === 'rejected' || e.status === 'failed') && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO) {
          rejectedEventIds[e.parcel_id] = e;
        }
      });
      var rejected = visible.filter(function (p) {
        return rejectedEventIds[p.id] ||
          ((p.status === 'rejected' || p.status === 'failed') && parcelDay(p) >= fromISO && parcelDay(p) <= toISO);
      });
      var stillPending = rejected.filter(function (p) { return p.status !== 'returned'; }).length;
      var returnedBack = rejected.filter(function (p) { return p.status === 'returned'; }).length;
      var byReason = {};
      rejected.forEach(function (p) {
        var k = p.rejection_reason || p.failure_reason || 'other';
        byReason[k] = (byReason[k] || 0) + 1;
      });
      var monthName = new Date(month + '-01T00:00:00').toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
      var html = '<div class="card"><h3>❌ تقرير المرفوضات — ' + monthName + '</h3>' +
        '<div class="stat-grid"><div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">طرد مرفوض</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(stillPending) + '</div><div class="lbl">لسه معلّقة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(returnedBack) + '</div><div class="lbl">رجعت للشركة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(visible.filter(function (p) { return parcelDay(p) >= fromISO && parcelDay(p) <= toISO; }).length) + '</div><div class="lbl">إجمالي شحنات الشهر</div></div></div>' +
        '<h3>الأسباب</h3>' +
        (Object.keys(byReason).map(function (k) {
          return '<div class="kv"><span>' + esc(rejectionLabel(k, '')) + '</span><b>' + byReason[k] + ' طرد</b></div>';
        }).join('') || '<p class="muted">مفيش مرفوضات في الشهر ده. 🎉</p>') +
        '<h3>الطرود المرفوضة وسبب كل واحدة ومصيرها</h3>' +
        (rejected.map(function (p) {
          var who = '';
          if (p.assigned_to) { var u = null; users.forEach(function (x) { if (x.id === p.assigned_to) u = x; }); if (u) who = ' • مع: ' + esc(u.display_name); }
          var fate = p.status === 'returned' ? '✅ رجعت للشركة' : '⏳ لسه معلّقة — ما رجعتش للشركة';
          return '<div class="kv"><span>📦 ' + esc(p.recipient_name) + ' — ' + esc(p.district || '') + who + '<br><small>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + ' • ' + niceDate(parcelDay(p)) + '<br>المصير: ' + fate + '</small></span><b>' + fmtInt(totalOf(p)) + ' جنيه</b></div>';
        }).join('') || '<p class="muted">مفيش مرفوضات.</p>') +
        '</div>';
      lastReportText = 'تقرير المرفوضات ' + monthName + ' — ' + rejected.length + ' طرد (لسه معلّقة: ' + stillPending + '، رجعت للشركة: ' + returnedBack + ')\n' + rejected.map(function (p) { return p.recipient_name + ' — ' + rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom) + ' — ' + (p.status === 'returned' ? 'رجعت للشركة' : 'لسه معلّقة'); }).join('\n');
      lastReportRows = rejected.map(function (p) { return ['تقرير المرفوضات', monthName, p.recipient_name, rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom), p.status === 'returned' ? 'رجعت للشركة' : 'لسه معلّقة', totalOf(p)]; });
      if (token !== reportRunToken) return;
      $('#report-output').innerHTML = html;
      $('#report-per-courier').innerHTML = '<p class="muted">تقرير المرفوضات بس — شوف التقرير اليومي أو الشهري لحساب المناديب.</p>';
    });
  }

  /* ---------- تقرير الفلوس ---------- */
  function runMoneyReport(token) {
    if (!currentUser) return;
    var dateISO = $('#report-date').value || todayISO();
    var scope = $('#report-scope').value || 'me';
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events'), dbGetAll('trips'), dbGetAll('expenses'), dbGetAll('fuel')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2], trips = all[3], expenses = all[4], fuelLogs = all[5];
      var targetIds = scope === 'me' ? [currentUser.id] : scope === 'team' ? visibleUserIds(currentUser, users) : [scope];
      var visible = visibleParcels(currentUser, users, parcels);
      function moneyFor(fromISO, toISO, label) {
        var evs = events.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO; });
        var delivered = evs.filter(function (e) { return e.status === 'delivered'; });
        var received = visible.filter(function (p) { return parcelDay(p) >= fromISO && parcelDay(p) <= toISO; });
        var toCollect = 0; received.forEach(function (p) { toCollect += totalOf(p); });
        var collected = 0; delivered.forEach(function (e) { collected += num(e.cod_collected); });
        var gross = 0, feePer = 0;
        delivered.forEach(function (e) { var p = null; parcels.forEach(function (x) { if (x.id === e.parcel_id) p = x; }); gross += p ? num(p.fee) : 0; });
        if (delivered.length) feePer = gross / delivered.length;
        var myTrips = trips.filter(function (t) { return targetIds.indexOf(t.user_id) !== -1 && (t.started_at || '').slice(0, 10) >= fromISO && (t.started_at || '').slice(0, 10) <= toISO; });
        var myExpenses = expenses.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && e.expense_date >= fromISO && e.expense_date <= toISO; });
        var handovers = 0; myExpenses.forEach(function (e) { if (e.category === 'handover') handovers += num(e.amount); });
        var days = Math.max(1, Math.round((new Date(toISO) - new Date(fromISO)) / 86400000) + 1);
        return computeCostsFor(targetIds, myTrips, myExpenses, fuelLogs, days, trips).then(function (costs) {
          var net = gross - costs.fuel - costs.maint - costs.depr - costs.other;
          return { label: label, received: received.length, toCollect: toCollect, collected: collected, toRemit: collected - handovers, delivered: delivered.length, feePer: feePer, gross: gross, costs: costs, net: net };
        });
      }
      var month = dateISO.slice(0, 7);
      var md = new Date(month + '-01T00:00:00'); md.setMonth(md.getMonth() + 1); md.setDate(0);
      var monthTo = dateStr(md);
      Promise.all([moneyFor(dateISO, dateISO, 'اليوم ' + niceDate(dateISO)), moneyFor(month + '-01', monthTo, 'الشهر')]).then(function (parts) {
        function moneyCard(m) {
          return '<div class="card"><h3>💵 ' + m.label + '</h3>' +
            '<div class="stat-grid">' +
            '<div class="stat"><div class="num">' + fmtInt(m.received) + '</div><div class="lbl">أوردر مستلم</div></div>' +
            '<div class="stat green"><div class="num">' + fmtInt(m.delivered) + '</div><div class="lbl">أوردر اتسلم</div></div>' +
            '<div class="stat"><div class="num">' + fmtInt(m.toCollect) + '</div><div class="lbl">جنيه المفروض تتلم</div></div>' +
            '<div class="stat"><div class="num">' + fmtInt(m.collected) + '</div><div class="lbl">جنيه اتلمت فعلًا</div></div>' +
            '</div>' +
            '<div class="kv"><span>إجمالي المفروض يستلمه من العملاء</span><b>' + fmt(m.toCollect) + ' جنيه</b></div>' +
            '<div class="kv"><span>مقابل التوصيل على الأوردر الواحد (متوسط)</span><b>' + fmt(m.feePer) + ' جنيه</b></div>' +
            '<div class="kv"><span>إجمالي مقابل التوصيل (' + m.delivered + ' أوردر)</span><b>' + fmt(m.gross) + ' جنيه</b></div>' +
            '<div class="kv"><span>بنزين (' + fmt(m.costs.km) + ' كم)</span><b>' + (m.costs.km === 0 ? 'مفيش بيانات' : '− ' + fmt(m.costs.fuel) + ' جنيه') + '</b></div>' +
            (m.costs.km === 0 ? '<p class="note">مفيش بيانات بنزين/مسافة في الفترة دي.</p>' :
              '<p class="muted">البنزين: ' + (m.costs.fuelMethod === 'actual' ? 'من تعبئاتك الفعلية — ' + esc(m.costs.fuelNote) + '.' : 'تقديري من سعر اللتر والاستهلاك.') + '</p>') +
            '<div class="kv"><span>صيانة</span><b>− ' + fmt(m.costs.maint) + ' جنيه</b></div>' +
            '<div class="kv"><span>إهلاك</span><b>− ' + fmt(m.costs.depr) + ' جنيه</b></div>' +
            '<div class="kv"><span>مصاريف مشوار</span><b>− ' + fmt(m.costs.other) + ' جنيه</b></div>' +
            '<div class="kv"><span><b>صافي فلوسك</b></span><b>' + fmt(m.net) + ' جنيه</b></div>' +
            '<div class="kv"><span>لسه معاك تورّد</span><b>' + fmt(m.toRemit) + ' جنيه</b></div></div>';
        }
        var html = moneyCard(parts[0]) + moneyCard(parts[1]);
        lastReportText = parts.map(function (m) { return m.label + ': استلم ' + m.received + ' أوردر بإجمالي ' + fmt(m.toCollect) + ' جنيه — مقابل توصيلك ' + fmt(m.feePer) + ' جنيه/أوردر — إجمالي مقابل التوصيل ' + fmt(m.gross) + ' جنيه — الصافي ' + fmt(m.net) + ' جنيه'; }).join('\n');
        lastReportRows = parts.map(function (m) { return ['تقرير الفلوس', m.label, m.received, m.delivered, Math.round(m.toCollect), Math.round(m.collected), Math.round(m.gross), Math.round(m.net)]; });
        if (token !== reportRunToken) return;
        $('#report-output').innerHTML = html;
        renderPerCourierBlock(users, events, parcels, expenses, dateISO, dateISO);
      });
    });
  }

  /* بلوك "اللي المفروض يجيبوا لك فلوس" — مشترك بين التقارير */
  function renderPerCourierBlock(users, events, parcels, expenses, fromISO, toISO) {
    var teamIds = visibleUserIds(currentUser, users).filter(function (id) { return id !== currentUser.id; });
    if (!teamIds.length || currentUser.role === 'courier') {
      $('#report-per-courier').innerHTML = '<p class="muted">مفيش مناديب تحتك — انت بتشوف حسابك بس.</p>';
      return;
    }
    var rows = teamIds.map(function (uid) {
      var u = null; users.forEach(function (x) { if (x.id === uid) u = x; });
      if (!u) return '';
      var uDel = events.filter(function (e) { return e.user_id === uid && e.status === 'delivered' && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO; });
      var uCod = 0; uDel.forEach(function (e) { uCod += num(e.cod_collected); });
      var uHand = 0; expenses.forEach(function (e) { if (e.user_id === uid && e.category === 'handover' && e.expense_date >= fromISO && e.expense_date <= toISO) uHand += num(e.amount); });
      var uGross = 0; uDel.forEach(function (e) { var p = null; parcels.forEach(function (x) { if (x.id === e.parcel_id) p = x; }); uGross += p ? num(p.fee) : 0; });
      return '<div class="kv"><span>👤 ' + esc(u.display_name) + ' — سلّم ' + uDel.length + ' طرد • مقابل توصيله ' + fmt(uGross) + ' جنيه</span><b>يجيب لك: ' + fmt(uCod - uHand) + ' جنيه</b></div>';
    }).join('');
    $('#report-per-courier').innerHTML = rows || '<p class="muted">مفيش بيانات لمناديب تحتك في الفترة دي.</p>';
  }

  /* ============================================================
     الإعدادات
     ============================================================ */
  /* ---------- تعديل الواجهة (الأدمن الرئيسي بس) ---------- */
  function renderEditUi() {
    if (!currentUser) return;
    if (!isMainAdmin(currentUser)) {
      $('#edit-ui-form').innerHTML = '<p class="note bad">الصفحة دي للأدمن الرئيسي بس.</p>';
      return;
    }
    var fields = [
      ['app_name', 'اسم التطبيق'], ['tagline', 'الجملة اللي تحت الاسم'],
      ['shipments_label', 'زرار شحنات اليوم (الرئيسية)'], ['shipments_title', 'عنوان شاشة شحنات اليوم'],
      ['pending_label', 'زرار الحاجات المعلّقة'], ['pending_title', 'عنوان شاشة المعلّق'],
      ['reports_label', 'زرار التقارير'], ['reports_title', 'عنوان شاشة التقارير'],
      ['costs_label', 'زرار تكاليفي'],
      ['daily_title', 'عنوان التقرير اليومي'], ['monthly_title', 'عنوان التقرير الشهري'],
      ['rejected_title', 'عنوان تقرير المرفوضات'], ['money_title', 'عنوان تقرير الفلوس'],
      ['rejection_other_label', 'زرار "غير ذلك" (سبب الرفض)']
    ];
    var html = fields.map(function (f) {
      return '<div><label for="ui-' + f[0] + '">' + f[1] + '</label>' +
        '<input type="text" id="ui-' + f[0] + '" name="' + f[0] + '" value="' + esc(uiText[f[0]] || '') + '"></div>';
    }).join('');
    html += '<h3>أسباب الرفض الخمسة (بالظبط — متزودش ولا تنقّص)</h3>';
    html += (uiText.rejection_reasons || []).map(function (r, i) {
      return '<div><label for="ui-reason-' + i + '">السبب ' + (i + 1) + ' ' + esc(r.icon || '') + '</label>' +
        '<input type="text" id="ui-reason-' + i + '" name="reason-' + i + '" data-reason-key="' + esc(r.key) + '" value="' + esc(r.label) + '"></div>';
    }).join('');
    html += '<p id="edit-ui-msg2" class="form-msg" role="status" aria-live="polite"></p>' +
      '<button type="submit" class="btn btn-block">💾 احفظ كتابات الواجهة</button>';
    var form = $('#edit-ui-form');
    form.innerHTML = html;
    form.onsubmit = function (e) {
      e.preventDefault();
      fields.forEach(function (f) {
        var el = $('#ui-' + f[0]);
        if (el && el.value.trim()) uiText[f[0]] = el.value.trim();
      });
      (uiText.rejection_reasons || []).forEach(function (r, i) {
        var el = $('#ui-reason-' + i);
        if (el && el.value.trim()) r.label = el.value.trim();
      });
      saveUiText().then(function () {
        var m = $('#edit-ui-msg'); if (m) { m.textContent = '✅ اتحفظت واتطبقت فورًا — افتح الرئيسية وهتلاقي الكتابات الجديدة.'; m.className = 'form-msg ok'; }
      });
    };
  }

  function renderSettings() {
    if (!currentUser) return;
    var editCard = $('#edit-ui-card'); if (editCard) editCard.hidden = !isMainAdmin(currentUser);
    dbGetAll('users').then(function (users) {
      var countLine = '';
      if (isAdmin(currentUser)) {
        countLine = '<div class="kv"><span>عدد المستخدمين الكلي (الكل ظاهر لك)</span><b>' + users.length + ' مستخدم</b></div>';
      } else {
        countLine = '<div class="kv"><span>المستخدمين اللي تحتك</span><b>' + visibleUserIds(currentUser, users).length + ' مستخدم</b></div>';
      }
      $('#account-info').innerHTML =
        '<div class="kv"><span>الاسم</span><span>' + esc(currentUser.display_name) + '</span></div>' +
        '<div class="kv"><span>اسم المستخدم</span><b>' + esc(currentUser.username) + '</b></div>' +
        '<div class="kv"><span>انت مين هنا</span><span>' + (isMainAdmin(currentUser) ? 'الأدمن الرئيسي — بتتابع الكل' : (currentUser.role === 'admin' ? 'أدمن — بتتابع الكل' : 'مستخدم — بتشوف شغلك وشغل اللي تحتك')) + '</span></div>' +
        (isAdmin(currentUser) ? '' : '<div class="kv"><span>المركبة</span><span>' + (currentUser.vehicle_type === 'car' ? '🚗 عربية' : '🏍️ موتوسيكل') + '</span></div>') +
        countLine;
    });
    dbGetAll('outbox').then(function (items) {
      $('#sync-card').innerHTML =
        '<h3>المزامنة السحابية (Supabase)</h3>' +
        (supabaseConfigured()
          ? '<p class="note ok">✅ Supabase متوصّل — المزامنة شغالة لما النت يرجع.</p>'
          : '<p class="note">⚠️ <b>وضع محلي فقط:</b> Supabase مش متوصّل لسه — البيانات على موبايلك بس، ونفس الحساب على موبايل تاني مش هيشوف نفس البيانات لحد ما توصّله. الطريقة في README (مشروع مجاني + schema.sql + حط الـ URL والـ key في config.js).</p>') +
        '<p>بانتظار المزامنة: <b>' + items.length + ' سجل</b> • الحالة: ' + (navigator.onLine ? 'متصل بالنت' : 'أوفلاين') + '</p>' +
        '<button type="button" class="btn btn-block" id="sync-now-btn">🔄 زامن دلوقتي</button>';
      var b = $('#sync-now-btn');
      if (b) b.addEventListener('click', function () { syncOutbox().then(function () { renderSettings(); }); });
    });
  }

  function exportCSV() {
    Promise.all([dbGetAll('parcels'), dbGetAll('events'), dbGetAll('expenses'), dbGetAll('fuel'), dbGetAll('trips')]).then(function (all) {
      var parcels = all[0], events = all[1], expenses = all[2], fuel = all[3], trips = all[4];
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
      var lines = ['نوع,التاريخ,البيان,المبلغ,الحالة'];
      parcels.forEach(function (p) { lines.push(['طرد', (p.created_at || '').slice(0, 10), p.recipient_name + ' - ' + p.district, totalOf(p), STATUS_LABEL[p.status] || p.status].map(q).join(',')); });
      events.forEach(function (e) { lines.push(['حدث', (e.event_at || '').slice(0, 10), e.status, e.cod_collected, ''].map(q).join(',')); });
      expenses.forEach(function (e) { lines.push(['مصروف', e.expense_date, CAT_LABEL[e.category] || e.category, e.amount, ''].map(q).join(',')); });
      fuel.forEach(function (f) { lines.push(['بنزين', (f.logged_at || '').slice(0, 10), f.litres + ' لتر', f.amount, ''].map(q).join(',')); });
      trips.forEach(function (t) { lines.push(['مشوار', (t.started_at || '').slice(0, 10), t.distance_km + ' كم (' + t.distance_source + ')', '', ''].map(q).join(',')); });
      var blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'delivery-' + todayISO() + '.csv'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    });
  }

  /* ============================================================
     ترتيب الطريق + روابط جوجل مابس
     ============================================================ */
  function orderRoute() {
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0];
      var list = visibleParcels(currentUser, users, all[1]).filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; });
      if (!list.length) { alert('مفيش طرود جاهزة للترتيب.'); return; }
      // أقرب جار: لو فيه إحداثيات، رتّب من أقرب نقطة للتانية؛ لو مفيش، رتّب بالمنطقة.
      var withCoords = list.filter(function (p) { return p.lat != null && p.lng != null; });
      var ordered;
      if (withCoords.length >= 2) {
        ordered = nearestNeighborChain(withCoords)
          .concat(list.filter(function (p) { return p.lat == null || p.lng == null; }));
      } else {
        ordered = list.slice().sort(function (a, b) {
          var d = String(a.district || '').localeCompare(String(b.district || ''), 'ar');
          if (d) return d;
          return String(villageLabel(a)).localeCompare(String(villageLabel(b)), 'ar');
        });
      }
      // احفظ الترتيب كوقت إنشاء معدل (عشان القايمة تعرضه بالترتيب ده)
      var chain = Promise.resolve();
      ordered.forEach(function (p, i) {
        chain = chain.then(function () {
          var copy = Object.assign({}, p);
          copy._route_order = i;
          return dbPut('parcels', copy);
        });
      });
      chain.then(function () {
        alert('اترتّب ' + ordered.length + ' طرد بالدور ✅ — ' + (withCoords.length >= 2 ? 'بأقرب جار من الإحداثيات.' : 'بالمنطقة (مفيش إحداثيات كفاية لأقرب جار).'));
        renderParcels();
      });
    });
  }
  function openAllInMaps() {
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var list = visibleParcels(currentUser, all[0], all[1]).filter(function (p) { return p.status === 'pending' || p.status === 'assigned'; }).slice(0, 10);
      if (!list.length) { alert('مفيش طرود جاهزة.'); return; }
      // جوجل مابس بيقبل لحد 10 نقاط في رابط الاتجاهات — بنفتح أول 10
      var origin = 'موقعي الحالي';
      var dest = list[list.length - 1].address + ' ' + (list[list.length - 1].district || '');
      var waypoints = list.slice(0, -1).map(function (p) { return p.address + ' ' + (p.district || ''); }).join('|');
      var url = 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(origin) +
        '&destination=' + encodeURIComponent(dest) +
        (waypoints ? '&waypoints=' + encodeURIComponent(waypoints) : '') +
        '&travelmode=driving';
      window.open(url, '_blank');
    });
  }

  /* ---------- رتّب لي رحلتي: التطبيق يرتّب + رتّب لنفسك ----------
     شحنات النهاردة اللي لسه مخلصتش بس. الترتيب التلقائي من مكانك:
     نفس القرية الأول، بعدين نفس المركز، بعدين المراكز التانية — ولو
     فيه إحداثيات، أقرب جار جوّه كل مجموعة. الاتجاه: من الأقرب للأبعد
     أو العكس. "رتّب لنفسك": دوس على الشحنة تاخد رقم، ودوس تاني تلغيه. */

  /* أقرب جار: سلسلة من أقرب نقطة للتانية، بتبدأ من أول واحدة */
  function nearestNeighborChain(list) {
    if (list.length < 2) return list.slice();
    var ordered = [list[0]], rest = list.slice(1), cur = list[0];
    while (rest.length) {
      var best = null, bestD = Infinity, bestI = -1;
      rest.forEach(function (p, i) { var d = haversineKm(cur, p); if (d < bestD) { bestD = d; best = p; bestI = i; } });
      ordered.push(best); rest.splice(bestI, 1); cur = best;
    }
    return ordered;
  }
  /* قرب الشحنة من مكانك: 0 نفس القرية، 1 نفس المركز، 2 مركز تاني */
  function tripTier(p, center, village) {
    if (p.district === center && villageLabel(p) === village) return 0;
    if (p.district === center) return 1;
    return 2;
  }
  function orderByProximity(list, center, village) {
    var tiers = [[], [], []];
    list.forEach(function (p) { tiers[tripTier(p, center, village)].push(p); });
    var ordered = [];
    tiers.forEach(function (group) {
      var withCoords = group.filter(function (p) { return p.lat != null && p.lng != null; });
      if (withCoords.length >= 2) {
        ordered = ordered.concat(nearestNeighborChain(withCoords))
          .concat(group.filter(function (p) { return p.lat == null || p.lng == null; }));
      } else {
        ordered = ordered.concat(group);
      }
    });
    return ordered;
  }
  /* مكان البداية للرحلة: القرية والمركز اللي اختارهم، أو "موقعي الحالي" */
  function tripOriginText() {
    var center = ($('#trip-center') || {}).value || '';
    var village = ($('#trip-village') || {}).value || '';
    if (center && village) {
      var v = village === 'other' ? ((($('#trip-village-custom') || {}).value || '').trim()) : village;
      if (v) return v + '، ' + center + '، المنوفية';
    }
    return 'موقعي الحالي';
  }
  /* رابط جوجل مابس بالدور: من مكان البداية → الشحنات بالترتيب (أول 10) */
  function buildMapsUrl(ordered, originText) {
    var stops = ordered.slice(0, 10);
    var dest = stops[stops.length - 1];
    var destQ = dest.address + ' ' + villageLabel(dest) + ' ' + (dest.district || '') + '، المنوفية';
    var waypoints = stops.slice(0, -1).map(function (p) { return p.address + ' ' + villageLabel(p) + ' ' + (p.district || '') + '، المنوفية'; }).join('|');
    return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(originText) +
      '&destination=' + encodeURIComponent(destQ) +
      (waypoints ? '&waypoints=' + encodeURIComponent(waypoints) : '') + '&travelmode=driving';
  }
  function tripStepsHtml(ordered) {
    return '<ol class="trip-list">' + ordered.map(function (p) {
      return '<li><b>' + esc(p.recipient_name) + '</b> — ' + esc(villageLabel(p)) + '، ' + esc(p.district || '') +
        '<br><small>' + esc(p.address) + (p.recipient_phone ? ' • 📞 ' + esc(p.recipient_phone) : '') + '</small></li>';
    }).join('') + '</ol>';
  }

  var tripDirection = 'near'; // 'near' = من الأقرب للأبعد، 'far' = من الأبعد للأقرب
  /* التطبيق يرتّب: من مكانك، بالاتجاه اللي اختاره */
  function arrangeMyTrip() {
    var msg = $('#trip-msg'), out = $('#my-trip-output'), link = $('#my-trip-maps-link');
    var center = ($('#trip-center') || {}).value || '';
    var village = ($('#trip-village') || {}).value || '';
    var villageCustom = '';
    if (village === 'other') villageCustom = ($('#trip-village-custom') || {}).value.trim();
    if (!center || !village || (village === 'other' && !villageCustom)) {
      if (msg) { msg.textContent = 'اختار المركز والقرية الأول.'; msg.className = 'form-msg err'; }
      return;
    }
    var startVillage = village === 'other' ? villageCustom : village;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var mine = visibleParcels(currentUser, all[0], all[1]);
      var today = todayISO();
      var list = mine.filter(function (p) { return (p.status === 'pending' || p.status === 'assigned') && parcelDay(p) === today; });
      if (!list.length) {
        if (msg) { msg.textContent = ''; msg.className = 'form-msg'; }
        out.innerHTML = '<p class="muted">مفيش شحنات جاهزة للترتيب النهاردة.</p>';
        if (link) link.hidden = true;
        return;
      }
      var ordered = orderByProximity(list, center, startVillage);
      if (tripDirection === 'far') ordered = ordered.slice().reverse();
      var chain = Promise.resolve();
      ordered.forEach(function (p, i) {
        chain = chain.then(function () { var copy = Object.assign({}, p); copy._route_order = i; return dbPut('parcels', copy); });
      });
      return chain.then(function () {
        var dirLabel = tripDirection === 'far' ? 'من الأبعد للأقرب' : 'من الأقرب للأبعد';
        if (msg) { msg.textContent = '✅ اترتّبت ' + ordered.length + ' شحنة (' + dirLabel + ') — من ' + startVillage + '، ' + center + '.'; msg.className = 'form-msg ok'; }
        out.innerHTML = '<h3>رحلة النهاردة — ' + dirLabel + '</h3>' + tripStepsHtml(ordered);
        if (ordered.length > 10) out.innerHTML += '<p class="muted">اللينك فيه أول 10 شحنات بس (حد جوجل مابس).</p>';
        if (link) { link.href = buildMapsUrl(ordered, startVillage + '، ' + center + '، المنوفية'); link.hidden = false; }
        renderMyParcels();
      });
    });
  }

  /* رتّب لنفسك: دوس على الشحنة تاخد رقم، ودوس تاني تلغي رقمها */
  var manualOrder = []; // parcel ids بالترتيب اللي دوس عليه
  function renderManualTrip() {
    var ul = $('#manual-trip-list');
    if (!ul) return;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var mine = visibleParcels(currentUser, all[0], all[1]);
      var today = todayISO();
      var list = mine.filter(function (p) { return (p.status === 'pending' || p.status === 'assigned') && parcelDay(p) === today; });
      manualOrder = manualOrder.filter(function (id) { return list.some(function (p) { return p.id === id; }); });
      var empty = $('#manual-trip-empty');
      if (empty) empty.style.display = list.length ? 'none' : '';
      ul.innerHTML = list.map(function (p) {
        var idx = manualOrder.indexOf(p.id);
        var num = idx === -1 ? '' : '<span class="badge st-delivered">' + (idx + 1) + '</span> ';
        return '<li data-manual-parcel="' + p.id + '" style="cursor:pointer">' +
          '<div class="title">' + num + esc(p.recipient_name) + '</div>' +
          '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + '</div>' +
          '<div class="meta">' + esc(p.address) + '</div></li>';
      }).join('');
      $$('#manual-trip-list [data-manual-parcel]').forEach(function (li) {
        li.addEventListener('click', function () {
          var id = li.dataset.manualParcel;
          var i = manualOrder.indexOf(id);
          if (i === -1) manualOrder.push(id); else manualOrder.splice(i, 1);
          renderManualTrip();
        });
      });
    });
  }
  function saveManualTrip() {
    var msg = $('#manual-trip-msg'), out = $('#manual-trip-output'), link = $('#manual-trip-maps-link');
    if (!manualOrder.length) {
      if (msg) { msg.textContent = 'دوس على شحنة الأول عشان تترقّم.'; msg.className = 'form-msg err'; }
      return;
    }
    dbGetAll('parcels').then(function (parcels) {
      var byId = {};
      parcels.forEach(function (p) { byId[p.id] = p; });
      var ordered = manualOrder.map(function (id) { return byId[id]; }).filter(Boolean);
      var chain = Promise.resolve();
      ordered.forEach(function (p, i) {
        chain = chain.then(function () { var copy = Object.assign({}, p); copy._route_order = i; return dbPut('parcels', copy); });
      });
      return chain.then(function () {
        if (msg) { msg.textContent = '✅ الترتيب اتحفظ: ' + ordered.length + ' شحنة.'; msg.className = 'form-msg ok'; }
        out.innerHTML = '<h3>رحلتك بالترتيب اللي اخترته</h3>' + tripStepsHtml(ordered);
        if (ordered.length > 10) out.innerHTML += '<p class="muted">اللينك فيه أول 10 شحنات بس (حد جوجل مابس).</p>';
        if (link) { link.href = buildMapsUrl(ordered, tripOriginText()); link.hidden = false; }
        renderMyParcels();
      });
    });
  }
  function clearManualTrip() {
    manualOrder = [];
    var out = $('#manual-trip-output'), link = $('#manual-trip-maps-link'), msg = $('#manual-trip-msg');
    if (out) out.innerHTML = '';
    if (link) link.hidden = true;
    if (msg) { msg.textContent = ''; msg.className = 'form-msg'; }
    renderManualTrip();
  }

  /* صندوق الرحلة في "شحناتي": مكان البداية + بحث القرى + الاتجاه + الزرارين */
  function initTripBox() {
    if (!currentUser) return;
    var gov = $('#trip-governorate'); if (gov) gov.value = 'المنوفية';
    var centerSel = $('#trip-center'), villageSel = $('#trip-village');
    fillSelect(centerSel, MONUFIA_CENTERS, 'اختار المركز');
    if (centerSel && !centerSel.dataset.bound) {
      centerSel.dataset.bound = '1';
      centerSel.addEventListener('change', function () {
        fillVillageOptions(villageSel, centerSel.value, ($('#trip-village-search') || {}).value || '');
        var w = $('#trip-village-custom-wrap'); if (w) w.hidden = true;
      });
    }
    var vsearch = $('#trip-village-search');
    if (vsearch && !vsearch.dataset.bound) {
      vsearch.dataset.bound = '1';
      vsearch.addEventListener('input', function () {
        if (centerSel.value) fillVillageOptions(villageSel, centerSel.value, vsearch.value);
      });
    }
    if (villageSel && !villageSel.dataset.bound) {
      villageSel.dataset.bound = '1';
      villageSel.addEventListener('change', function () {
        var w = $('#trip-village-custom-wrap');
        if (w) w.hidden = villageSel.value !== 'other';
      });
    }
    var nearBtn = $('#trip-dir-near'), farBtn = $('#trip-dir-far');
    function setDir(d) {
      tripDirection = d;
      if (nearBtn) nearBtn.setAttribute('aria-pressed', String(d === 'near'));
      if (farBtn) farBtn.setAttribute('aria-pressed', String(d === 'far'));
    }
    if (nearBtn && !nearBtn.dataset.bound) { nearBtn.dataset.bound = '1'; nearBtn.addEventListener('click', function () { setDir('near'); }); }
    if (farBtn && !farBtn.dataset.bound) { farBtn.dataset.bound = '1'; farBtn.addEventListener('click', function () { setDir('far'); }); }
    var btn = $('#my-trip-btn');
    if (btn && !btn.dataset.bound) { btn.dataset.bound = '1'; btn.addEventListener('click', arrangeMyTrip); }
    var toggle = $('#manual-trip-toggle');
    if (toggle && !toggle.dataset.bound) {
      toggle.dataset.bound = '1';
      toggle.addEventListener('click', function () {
        var area = $('#manual-trip-area');
        if (!area) return;
        area.hidden = !area.hidden;
        if (!area.hidden) renderManualTrip();
      });
    }
    var saveBtn = $('#manual-trip-save');
    if (saveBtn && !saveBtn.dataset.bound) { saveBtn.dataset.bound = '1'; saveBtn.addEventListener('click', saveManualTrip); }
    var clearBtn = $('#manual-trip-clear');
    if (clearBtn && !clearBtn.dataset.bound) { clearBtn.dataset.bound = '1'; clearBtn.addEventListener('click', clearManualTrip); }
  }

  /* ============================================================
     ربط النماذج والأزرار
     ============================================================ */
  function bindForms() {
    // حساب الأدمن بيتعمل لوحده أول مرة (شوف ensureMainAdmin) —
    // مفيش شاشة إعداد أول مرة، واللي واقف عليه بس إنه يغيّر كلمة السر.
    var ds2 = $('#demo-seed-btn-2'); if (ds2) ds2.addEventListener('click', seedDemo);

    // دخول
    $('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      doLogin($('#login-username').value, $('#login-password').value, $('#login-msg'));
    });

    // إنشاء حساب جديد: الاسم + اسم المستخدم + كلمة السر بس — من غير إيميل
    $('#register-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#register-msg'), sug = $('#register-suggest');
      var name = $('#r-name').value.trim(), username = $('#r-username').value.trim(), pw = $('#r-password').value;
      if (!name || !username || pw.length < 4) { msg.textContent = 'املا الاسم واسم المستخدم، وكلمة السر 4 حروف على الأقل.'; msg.className = 'form-msg err'; return; }
      dbGetAll('users').then(function (users) {
        var dup = users.some(function (u) { return normalizeUsername(u.username) === normalizeUsername(username); });
        if (dup) {
          var alt = suggestUsername(username, users);
          msg.textContent = 'اسم المستخدم ده متاخد — جرّب واحد تاني.'; msg.className = 'form-msg err';
          sug.innerHTML = 'متاح: <b>' + esc(alt) + '</b> — <button type="button" class="btn btn-secondary" id="register-use-suggest">استخدم ' + esc(alt) + '</button>';
          var b = $('#register-use-suggest');
          if (b) b.addEventListener('click', function () { $('#r-username').value = alt; sug.textContent = ''; msg.textContent = ''; });
          return;
        }
        sug.textContent = '';
        // الحساب الجديد بيستنى التفعيل: الأدمن بيفعّله ويحطه تحت حد
        return createUserRecord({ name: name, username: username, password: pw, role: 'courier', parent_id: null, active: false }).then(function () {
          msg.textContent = '✅ حسابك اتعمل يا ' + name + ' — استنى الأدمن (إسلام) يفعّله ويحطك تحت حد، وبعدها ادخل بنفس اسم المستخدم وكلمة السر.'; msg.className = 'form-msg ok';
          e.target.reset();
          setTimeout(function () { showScreen('landing'); }, 1500);
        });
      });
    });

    // إضافة شحنة: محافظة ← مركز ← قرية ← عنوان ← مستلم ← مبلغ
    $('#parcel-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#parcel-msg');
      var name = $('#p-name').value.trim(), address = $('#p-address').value.trim();
      var total = num($('#p-total').value, null);
      if (!name || !address) { msg.textContent = 'اسم المستلم والعنوان إجباري.'; msg.className = 'form-msg err'; return; }
      if (total == null || total < 0) { msg.textContent = 'اكتب إجمالي مبلغ الشحنة.'; msg.className = 'form-msg err'; return; }
      var center = $('#p-center').value, village = $('#p-village').value;
      var villageCustom = '';
      if (village === 'other') {
        villageCustom = $('#p-village-custom').value.trim();
        if (!villageCustom) { msg.textContent = 'اكتب اسم القرية بنفسك.'; msg.className = 'form-msg err'; return; }
      }
      var receivedDate = $('#p-received-date').value || todayISO();
      var deliveryDate = $('#p-delivery-date').value || receivedDate;
      getVehicleSettings(currentUser.id).then(function (v) {
        var parcel = {
          id: uid(),
          awb: $('#p-awb').value.trim(),
          recipient_name: name,
          recipient_phone: normalizePhone($('#p-phone').value),
          address: address,
          landmark: $('#p-landmark').value.trim(),
          district: center,
          governorate: 'المنوفية',
          village: village, village_custom: villageCustom,
          lat: $('#p-lat').value ? num($('#p-lat').value) : null,
          lng: $('#p-lng').value ? num($('#p-lng').value) : null,
          parcel_value: total, cod_amount: total, total_amount: total,
          fee: $('#p-fee').value ? num($('#p-fee').value) : num(v.fee_per_parcel),
          status: 'pending', failure_reason: '', rejection_reason: '', rejection_custom: '',
          received_date: receivedDate,
          delivery_date: deliveryDate,
          assigned_to: null, handed_to: null,
          created_by: currentUser.id,
          created_at: new Date().toISOString(), updated_at: new Date().toISOString()
        };
        return saveRecord('parcels', parcel).then(function () {
          msg.textContent = '✅ الشحنة اتسجلت.'; msg.className = 'form-msg ok';
          e.target.reset();
          setTimeout(function () { showScreen('my-parcels'); }, 600);
        });
      });
    });

    // تعليم الطرد
    $('#pd-delivered').addEventListener('click', function () { markParcel('delivered'); });
    $('#pd-rejected').addEventListener('click', function () { markParcel('rejected'); });
    $('#pd-rescheduled').addEventListener('click', function () { markParcel('rescheduled'); });
    $('#pd-returned').addEventListener('click', function () { markParcel('returned'); });

    // تحليلات اليوم: تغيير التاريخ (وبيتزامن مع تاريخ شحنات اليوم)
    $('#dash-date').addEventListener('change', function () {
      dashDate = $('#dash-date').value || todayISO();
      shipmentsDate = dashDate;
      renderDashboard();
    });

    // شحنات اليوم: تغيير التاريخ + ترتيب + مابس
    $('#ship-date').addEventListener('change', function () { shipmentsDate = $('#ship-date').value || todayISO(); renderShipments(); });
    var ad = $('#account-date'); if (ad) ad.addEventListener('change', function () { accountDate = ad.value || todayISO(); renderAccount(); });
    $('#ship-order-btn').addEventListener('click', orderRoute);
    $('#ship-maps-btn').addEventListener('click', openAllInMaps);

    // فلترة الطرود
    $$('#parcels-filter .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $$('#parcels-filter .chip').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
        chip.setAttribute('aria-pressed', 'true');
        parcelsFilter = chip.dataset.filter;
        renderParcels();
      });
    });
    $('#order-route-btn').addEventListener('click', orderRoute);
    $('#maps-all-btn').addEventListener('click', openAllInMaps);

    // مسح باركود
    $('#scan-start-btn').addEventListener('click', startScan);
    $('#scan-stop-btn').addEventListener('click', function () { stopScan(); $('#scan-status').textContent = 'الكاميرا وقفت.'; });
    $('#scan-manual-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = $('#scan-manual').value.trim();
      if (code) handleScannedCode(code);
    });

    // توزيع
    $('#assign-btn').addEventListener('click', function () {
      var toId = $('#assign-to').value;
      var msg = $('#assign-msg');
      var chosen = Object.keys(selectedAssign).filter(function (id) { return selectedAssign[id]; });
      if (!toId) { msg.textContent = 'اختار مندوب الأول.'; msg.className = 'form-msg err'; return; }
      if (!chosen.length) { msg.textContent = 'علّم على طرد واحد على الأقل.'; msg.className = 'form-msg err'; return; }
      var chain = Promise.resolve();
      chosen.forEach(function (pid) {
        chain = chain.then(function () {
          return dbGet('parcels', pid).then(function (p) {
            if (!p) return;
            p.status = 'assigned'; p.assigned_to = toId; p.handed_to = toId; p.updated_at = new Date().toISOString();
            return saveRecord('parcels', p).then(function () {
              return saveRecord('assignments', { id: uid(), parcel_id: pid, from_user_id: currentUser.id, to_user_id: toId, assigned_at: new Date().toISOString() });
            });
          });
        });
      });
      chain.then(function () {
        selectedAssign = {};
        msg.textContent = '✅ اتسلّم ' + chosen.length + ' طرد للمندوب — وهيتحسب له آخر اليوم.'; msg.className = 'form-msg ok';
        setTimeout(function () { showScreen('parcels'); }, 700);
      });
    });

    // إضافة مستخدم لحد تحتك: الاسم + اسم المستخدم + كلمة السر بس —
    // بيتعمل مفعّل على طول وتحتك انت، من غير اختيار دور ولا إيميل.
    $('#user-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#user-msg'), sug = $('#user-suggest');
      var name = $('#u-name').value.trim(), username = $('#u-username').value.trim(), pw = $('#u-password').value;
      if (!name || !username || pw.length < 4) { msg.textContent = 'املا الاسم واسم المستخدم، وكلمة السر 4 حروف على الأقل.'; msg.className = 'form-msg err'; return; }
      dbGetAll('users').then(function (users) {
        var dup = users.some(function (u) { return normalizeUsername(u.username) === normalizeUsername(username); });
        if (dup) {
          var alt = suggestUsername(username, users);
          msg.textContent = 'اسم المستخدم ده موجود أصلًا — اختار واحد تاني.'; msg.className = 'form-msg err';
          sug.innerHTML = 'متاح: <b>' + esc(alt) + '</b> — <button type="button" class="btn btn-secondary" id="user-use-suggest">استخدم ' + esc(alt) + '</button>';
          var b = $('#user-use-suggest');
          if (b) b.addEventListener('click', function () { $('#u-username').value = alt; sug.textContent = ''; msg.textContent = ''; });
          return;
        }
        sug.textContent = '';
        return createUserRecord({ name: name, username: username, password: pw, role: 'courier', parent_id: currentUser.id, active: true }).then(function () {
          msg.textContent = '✅ الحساب اتعمل — بعت اسم المستخدم وكلمة السر للشخص ده.'; msg.className = 'form-msg ok';
          e.target.reset();
          setTimeout(function () { showScreen('users'); }, 700);
        });
      });
    });

    // غيّر كلمة السر (للي مسجّل دخول — الأدمن وغيره)
    $('#password-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#password-msg');
      var cur = $('#pw-current').value, nw = $('#pw-new').value, cf = $('#pw-confirm').value;
      if (!cur || nw.length < 4) { msg.textContent = 'كلمة السر الجديدة 4 حروف على الأقل.'; msg.className = 'form-msg err'; return; }
      if (nw !== cf) { msg.textContent = 'تأكيد كلمة السر مش مطابق للجديدة.'; msg.className = 'form-msg err'; return; }
      hashPassword(cur).then(function (h) {
        if (h !== currentUser.password_hash) { msg.textContent = 'كلمة السر الحالية غلط.'; msg.className = 'form-msg err'; return; }
        return hashPassword(nw).then(function (nh) {
          currentUser.password_hash = nh;
          return saveRecord('users', currentUser).then(function () {
            msg.textContent = '✅ كلمة السر اتغيّرت — دخّل بيها المرة الجاية.'; msg.className = 'form-msg ok';
            e.target.reset();
          });
        });
      });
    });

    // مشوار
    $('#trip-start-btn').addEventListener('click', startTrip);
    $('#trip-end-btn').addEventListener('click', endTrip);
    $('#trip-odo-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#trip-msg');
      var odoS = num($('#trip-odo-start').value, null), odoE = num($('#trip-odo-end').value, null), manual = num($('#trip-manual-km').value, null);
      var km = null, source = 'manual';
      if (odoS != null && odoE != null && odoE > odoS) { km = odoE - odoS; source = 'odometer'; }
      else if (manual != null && manual > 0) { km = manual; source = 'manual'; }
      if (km == null || km <= 0) { msg.textContent = 'اكتب قراءة عداد بداية ونهاية (والنهاية أكبر)، أو مسافة يدوي.'; msg.className = 'form-msg err'; return; }
      var trip = {
        id: uid(), user_id: currentUser.id, vehicle_type: currentUser.vehicle_type || 'motorcycle',
        started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
        distance_km: Math.round(km * 100) / 100, distance_source: source,
        odometer_start: odoS, odometer_end: odoE, created_at: new Date().toISOString()
      };
      saveRecord('trips', trip).then(function () {
        msg.textContent = '✅ المشوار اتحفظ: ' + fmt(trip.distance_km) + ' كم (مصدر: ' + (source === 'odometer' ? 'فرق العداد' : 'يدوي') + ').'; msg.className = 'form-msg ok';
        e.target.reset(); renderTrip();
      });
    });

    // تقدير المسافة بالمناطق: إضافة تقدير منطقة + حفظ مسافة النهاردة
    $('#area-add-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#area-add-msg');
      var name = $('#area-name').value.trim(), km = num($('#area-km').value, null);
      if (!name || km == null || km <= 0) { msg.textContent = 'اكتب اسم المنطقة وتقدير المسافة بالكيلومتر.'; msg.className = 'form-msg err'; return; }
      getAreaEstimates(currentUser.id).then(function (areas) {
        var found = false;
        areas.forEach(function (a) { if (a.name === name) { a.km = km; found = true; } });
        if (!found) areas.push({ name: name, km: km });
        return saveAreaEstimates(currentUser.id, areas);
      }).then(function () {
        msg.textContent = '✅ تقدير المنطقة اتحفظ.'; msg.className = 'form-msg ok';
        e.target.reset(); renderTrip();
      });
    });
    $('#areas-save-btn').addEventListener('click', function () {
      var msg = $('#areas-msg');
      var boxes = $$('#areas-list input[type=checkbox]:checked');
      var total = 0, names = [];
      boxes.forEach(function (b) { total += num(b.dataset.areaKm); names.push(b.dataset.areaName); });
      if (!boxes.length || total <= 0) { msg.textContent = 'علّم على منطقة واحدة على الأقل من اللي مسجّلها فوق.'; msg.className = 'form-msg err'; return; }
      var trip = {
        id: uid(), user_id: currentUser.id, vehicle_type: currentUser.vehicle_type || 'motorcycle',
        started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
        distance_km: Math.round(total * 100) / 100, distance_source: 'areas', areas: names,
        odometer_start: null, odometer_end: null, created_at: new Date().toISOString()
      };
      saveRecord('trips', trip).then(function () {
        msg.textContent = '✅ مسافة النهاردة اتحفظت: ' + fmt(trip.distance_km) + ' كم من المناطق (' + names.join('، ') + ').'; msg.className = 'form-msg ok';
        renderTrip();
      });
    });

    // بنزين
    $('#fuel-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#fuel-msg');
      var litres = num($('#f-litres').value, null), amount = num($('#f-amount').value, null), price = num($('#f-price').value, null);
      if ((litres == null || litres <= 0) && (amount == null || amount <= 0)) { msg.textContent = 'اكتب اللترات أو المبلغ (أو الاتنين).'; msg.className = 'form-msg err'; return; }
      if (litres && amount && !price) price = amount / litres;
      if (amount && price && !litres) litres = amount / price;
      var rec = {
        id: uid(), user_id: currentUser.id,
        litres: litres ? Math.round(litres * 100) / 100 : null,
        amount: amount ? Math.round(amount) : null,
        price_per_litre: price || null,
        odometer_km: $('#f-odometer').value ? num($('#f-odometer').value) : null,
        fuel_type: $('#f-type').value,
        logged_at: new Date().toISOString()
      };
      saveRecord('fuel', rec).then(function () {
        msg.textContent = '✅ التعبئة اتسجلت.'; msg.className = 'form-msg ok';
        e.target.reset(); renderFuel();
      });
    });

    // مصروف
    $$('#expense-cats .cat-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#expense-cats .cat-btn').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        btn.setAttribute('aria-pressed', 'true');
        $('#e-cat').value = btn.dataset.cat;
      });
    });
    $('#expense-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#expense-msg');
      var amount = num($('#e-amount').value, null);
      if (amount == null || amount <= 0) { msg.textContent = 'اكتب المبلغ.'; msg.className = 'form-msg err'; return; }
      var photoInput = $('#e-photo');
      var file = photoInput && photoInput.files && photoInput.files[0];
      compressPhoto(file).then(function (photo) {
        var rec = {
          id: uid(), user_id: currentUser.id, category: $('#e-cat').value,
          amount: amount, note: $('#e-note').value.trim(), receipt_photo: photo || '',
          expense_date: $('#e-date').value || todayISO(), created_at: new Date().toISOString()
        };
        return saveRecord('expenses', rec).then(function () {
          msg.textContent = '✅ المصروف اتسجل.'; msg.className = 'form-msg ok';
          e.target.reset(); $('#e-date').value = todayISO();
          $$('#expense-cats .cat-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cat === 'other')); });
          $('#e-cat').value = 'other';
          renderExpenses();
        });
      });
    });

    // مركبة
    $('#vehicle-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#vehicle-msg');
      getVehicleSettings(currentUser.id).then(function (v) {
        v.vehicle_type = $('#v-type').value;
        v.fuel_type = $('#v-fuel-type').value;
        v.fuel_price_per_litre = num($('#v-price').value, FUEL_PRICES[$('#v-fuel-type').value]);
        v.km_per_litre = $('#v-kml').value ? num($('#v-kml').value) : (DEFAULT_KML[v.vehicle_type] || 30);
        v.fee_per_parcel = num($('#v-fee').value);
        v.purchase_price = $('#v-purchase').value ? num($('#v-purchase').value) : null;
        v.resale_value = $('#v-resale').value ? num($('#v-resale').value) : null;
        v.lifetime_km = $('#v-lifetime').value ? num($('#v-lifetime').value) : null;
        v.monthly_depreciation = $('#v-monthly-dep').value ? num($('#v-monthly-dep').value) : null;
        v.updated_at = new Date().toISOString();
        return saveVehicleSettings(v).then(function () {
          // حدّث نوع المركبة في حساب المستخدم نفسه
          return dbGet('users', currentUser.id).then(function (u) {
            if (u) { u.vehicle_type = v.vehicle_type; currentUser = u; return saveRecord('users', u); }
          });
        }).then(function () {
          msg.textContent = '✅ إعدادات المركبة اتحفظت.'; msg.className = 'form-msg ok';
          renderVehicle();
        });
      });
    });
    $('#v-type').addEventListener('change', function () {
      var vt = $('#v-type').value;
      var kml = $('#v-kml');
    });
    $('#v-fuel-type').addEventListener('change', function () {
      var p = $('#v-price');
      if (FUEL_PRICES[$('#v-fuel-type').value]) p.value = FUEL_PRICES[$('#v-fuel-type').value];
    });

    // تقارير: تبويبات (يومي / شهري / مرفوضات / فلوس) + نسخ + CSV
    $('#report-run-btn').addEventListener('click', runReport);
    $('#report-date').addEventListener('change', runReport);
    $('#report-scope').addEventListener('change', runReport);
    $$('#report-tabs .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        reportTab = chip.dataset.tab;
        renderReports();
      });
    });
    $('#report-month').addEventListener('change', runReport);
    $('#report-copy-btn').addEventListener('click', function () {
      var text = lastReportText || 'لسه مفيش تقرير معروض — اضغط «اعرض التقرير» الأول.';
      function done() { alert('✅ التقرير اتنسخ — تقدر تلصقه في واتساب أو أي مكان.'); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { prompt('انسخ التقرير:', text); });
      } else { prompt('انسخ التقرير:', text); }
    });
    $('#report-csv-btn').addEventListener('click', function () {
      if (!lastReportRows.length) { alert('لسه مفيش تقرير معروض — اضغط «اعرض التقرير» الأول.'); return; }
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
      var lines = ['نوع التقرير,الفترة,البيان,العدد/القيمة,ملاحظة'];
      lastReportRows.forEach(function (r) { lines.push(r.map(q).join(',')); });
      var blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'report-' + reportTab + '-' + todayISO() + '.csv'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    });

    // إعدادات
    $('#sync-status').addEventListener('click', function () { syncOutbox().then(function () { updateSyncBadge(); }); });
    $('#logout-btn').addEventListener('click', function () {
      setSessionId(''); currentUser = null; stopScan();
      showScreen('landing');
    });
    $('#export-csv-btn').addEventListener('click', exportCSV);
    $('#reset-demo-btn').addEventListener('click', function () {
      if (!confirm('هتمسح كل البيانات من الموبايل ده نهائيًا (مستخدمين وطرود ومصاريف) — متأكد؟')) return;
      dbClearAll().then(function () {
        setSessionId(''); currentUser = null;
        alert('اتمسح كل حاجة — هتبدأ من الأول.');
        ensureMainAdmin().then(function () { showScreen('landing'); });
      });
    });
  }

  /* ---------- تشغيل التطبيق ---------- */
  bindForms();
  boot();
})();
