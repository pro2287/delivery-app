/* ============================================================
   مندوب — منطق التطبيق (Vanilla JS — من غير أي مكتبات)
   ============================================================
   - بيشتغل أوفلاين بالكامل: كل البيانات بتتحفظ على الموبايل
     الأول (IndexedDB، ولو فشل يبقى localStorage)، وبعدين
     بتتزامن مع Supabase لما النت يرجع والإعدادات تبقى موجودة.
   - ده مش تطبيق شركة ولا تطبيق عميل: مفيش عميل بيكتب حاجة هنا.
     المندوب هو اللي بيسجل الطرود وبيعلّم عليها بنفسه، لنفسه
     وللمشرف/الأدمن بتاعه.
   - الحسابات: إسلام هو الأدمن الوحيد (حسابه موجود على السيرفر،
     ومبيتعملش محليًا على متصفح جديد — الدخول من متصفح جديد
     بينزّله من السيرفر)، والباقي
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
  /* التاريخ بصيغة يوم/شهر/سنة (29/11/2026) — زي ما المستخدم عايزها بالظبط */
  function fmtDateDMY(iso) {
    if (!iso) return '';
    var p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return iso;
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  function niceTime(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function uid() {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }
  function num(v, def) {
    // فاضي = مش متدخّل أصلًا: رجّع الـ default زي ما هو (null يعني "مش موجود")
    if (v == null || String(v).trim() === '') return (def == null ? 0 : def);
    var n = parseFloat(v);
    return isNaN(n) ? (def == null ? 0 : def) : n;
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
  var DB_VERSION = 4; // v4: +مخزن login_events (محاولات الدخول — جولة 14، بند 84)
  var STORES = ['users', 'parcels', 'assignments', 'events', 'expenses', 'fuel', 'trips', 'settings', 'outbox', 'customers', 'login_events'];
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
  function enqueueOutbox(table, record, op) {
    var item = { id: uid(), table: table, record: record, op: op || 'upsert', created_at: new Date().toISOString() };
    return dbPut('outbox', item).then(updateSyncBadge);
  }
  function saveRecord(store, record) {
    record.updated_at = new Date().toISOString();
    return dbPut(store, record).then(function (r) { enqueueOutbox(store, r); return r; });
  }
  // مسح سجل محلي + طابور أمر مسح للسحابة (عشان المسح يوصل Supabase؛
  // والسحب بعد كده بيمسحه من باقي الأجهزة بالمقارنة).
  function deleteRecord(store, id) {
    return dbDelete(store, id).then(function () { return enqueueOutbox(store, { id: id }, 'delete'); });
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
    rescheduled: 'اتأجل', returned: 'مرتجع', handed: 'اتسلم لمندوب'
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
  /* أسباب المرتجع القديمة — لسه مستخدمة بس لاشتقاق ملاحظة
     شحنة 'returned' قديمة عند تطبيعها (جولة 13 — بند 76) */
  var RETURN_REASONS = [
    { key: 'no_answer', label: 'العميل ما ردّش' },
    { key: 'refused_customer', label: 'العميل رفض الاستلام' },
    { key: 'not_available', label: 'العميل مش موجود' },
    { key: 'wrong_address', label: 'العنوان غلط أو ناقص' },
    { key: 'damaged', label: 'المنتج مكسور أو تالف' }
  ];
  function returnLabel(key, custom) {
    if (!key) return '';
    if (key === 'other') return 'غير ذلك' + (custom ? ' — ' + custom : '');
    var found = null;
    RETURN_REASONS.forEach(function (r) { if (r.key === key) found = r; });
    if (found) return found.label;
    return rejectionLabel(key, custom);
  }
  function parcelDay(p) {
    return p.delivery_date || (p.created_at || '').slice(0, 10);
  }
  /* ---------- جولة 8 — بند 62: شحناتي باليوم ----------
     الشحنة تبع يوم بتاريخ تسليمها (parcelDay)، والمؤجلة تبع يوم التأجيل
     كمان (rescheduled_from) لحد ما ييجي يومها — ففي يوم التأجيل تظهر
     كمؤجلة، وفي يومها ترجع معلقة عادية (flipRescheduledDue بيقلبها
     pending تلقائي لما تاريخها ييجي). */
  /* جولة 15 — بند 13: المؤجلة بتفضل في اليومين — يوم تأجيلها الأصلي
     (rescheduled_from) ويومها الجديد (delivery_date) — من غير ما
     تتقيد بالحالة المخزنة (بعد قلبها لمعلقة لما يومها ييجي، أو بعد
     ما تتسلم/تترفض في يومها الجديد، لسه باينة في يوم التأجيل). */
  function parcelDayMatches(p, dayISO) {
    return parcelDay(p) === dayISO || p.rescheduled_from === dayISO;
  }
  /* ---------- جولة 10 — بند 70: الحالة المعروضة للمؤجلة ----------
     الحالة المخزنة بتفضل 'rescheduled' لحد ما القلب التلقائي
     (flipRescheduledDue) يقلبها pending لما يومها ييجي فعلاً.
     بس في العرض: المؤجلة اللي تاريخ تسليمها <= اليوم المعروض
     تتعامل كمعلقة عادية (في العدادات والفلترة والشارات)؛ واللي
     تاريخها لسه مجاش وتاريخ تأجيلها = اليوم المعروض تفضل مؤجلة. */
  /* ---------- رقم النسخة المعروض (بند 72) ----------
     العرض للمستخدم = MAJOR.MINOR — دلوقتي 1.23.
     - الـ MINOR بيزيد واحد مع كل جولة تعديلات (1.20، 1.21، 1.22، 1.23...).
     - بعد تعديلين-تلاتة، لما التطبيق يستقر، الـ MAJOR بيبقى 2
       والـ MINOR بيتصفّر (2.0)، وبعدها 2.1 و2.2 و2.3 وهكذا.
     - ده رقم عرض بس، ومفصول عن اسم الكاش الداخلي في sw.js
       (delivery-courier-v23) — مفيش قاعدة إنه يطابق الكاش. */
  var APP_MAJOR = 1;
  var APP_MINOR = 23;
  var APP_VERSION = APP_MAJOR + '.' + APP_MINOR; // اللي بيشوفه المستخدم: 1.22
  function parcelDisplayStatus(p, viewedDate) {
    // جولة 13 — بند 76: "مرتجع" مبقتش حالة — شحنة قديمة حالتها
    // 'returned' بتتعرض كمرفوضة (قضيتها مقفولة مرتجع للشركة).
    if (p.status === 'returned') return 'rejected';
    // جولة 15 — بند 13: يوم التأجيل الأصلي يغلب أي حالة لاحقة —
    // في يوم تأجيلها بتتعرض مؤجلة حتى لو اتسلمت/اترفضت في يومها الجديد.
    if (viewedDate && p.rescheduled_from && p.rescheduled_from === viewedDate) return 'rescheduled';
    if (p.status === 'rescheduled' && viewedDate && parcelDay(p) && parcelDay(p) <= viewedDate) return 'pending';
    return p.status;
  }
  /* ---------- جولة 13 — بند 76/77: قفل قضية المرفوضة ----------
     "مرتجع" مبقتش حالة مستقلة للشحنة — المرفوضة بس هي اللي ليها
     حالة، وقفل قضيتها حقل تابع ليها:
       rejection_outcome: null (مفتوحة) | 'returned' (مرتجع للشركة)
                          | 'other' (غير ذلك — مع نص في rejection_outcome_note)
     شحنة قديمة حالتها 'returned' بتتفسّر كمرفوضة مقفولة "مرتجع
     للشركة" (من غير ما تتمسح ومن غير ما تتغير بياناتها بصمت). */
  function isRejectedParcel(p) { return !!p && (p.status === 'rejected' || p.status === 'returned'); }
  function rejectionOutcomeOf(p) {
    if (!p) return null;
    if (p.rejection_outcome) return p.rejection_outcome;
    if (p.status === 'returned') return 'returned';
    return null;
  }
  function isRejectionClosed(p) { return !!rejectionOutcomeOf(p); }
  function rejectionOutcomeLabel(p) {
    var o = rejectionOutcomeOf(p);
    if (o === 'returned') return 'مرتجع للشركة';
    if (o === 'other') return 'غير ذلك' + (p.rejection_outcome_note ? ': ' + p.rejection_outcome_note : '');
    return 'مفتوحة';
  }
  /* تطبيع سجل شحنة قديم جاي من السحابة (أو من نسخة قديمة):
     'returned' → 'rejected' + outcome 'returned' — بيرجّع نسخة
     جديدة من غير ما يغيّر الأصل. */
  function normalizeParcelRecord(p) {
    if (!p || p.status !== 'returned') return p;
    var q = Object.assign({}, p);
    q.status = 'rejected';
    q.rejection_outcome = q.rejection_outcome || 'returned';
    if (!q.rejection_outcome_note && q.return_reason) q.rejection_outcome_note = returnLabel(q.return_reason, q.return_custom);
    return q;
  }
  /* ترحيل لمرة واحدة عند الفتح: أي شحنة محلية قديمة حالتها
     'returned' بتتحوّل لـ 'rejected' مقفولة مرتجع للشركة — وبتتزامن
     للسحابة عادي (saveRecord بيحطها في الـ outbox). */
  function migrateLegacyReturned() {
    return dbGetAll('parcels').then(function (parcels) {
      var legacy = parcels.filter(function (p) { return p.status === 'returned'; });
      if (!legacy.length) return 0;
      var chain = Promise.resolve();
      legacy.forEach(function (p) {
        chain = chain.then(function () {
          var q = normalizeParcelRecord(p);
          q.updated_at = new Date().toISOString();
          return saveRecord('parcels', q);
        });
      });
      return chain.then(function () { return legacy.length; });
    }).catch(function () { return 0; });
  }
  /* ---------- جولة 12 — بند 74: يوم التأجيل الأصلي ----------
     المؤجلة القديمة (من قبل ما يتسجّل rescheduled_from) ملهاش
     التاريخ على السجل — بيتجاب من حدث التأجيل نفسه (آخر حدث
     rescheduled للشحنة)، عشان يتكتب "(مؤجل من 29/11)" صح. */
  function rescheduledFromOf(p, events) {
    if (p.rescheduled_from) return p.rescheduled_from;
    var d = '';
    (events || []).forEach(function (e) { if (e.parcel_id === p.id && e.status === 'rescheduled') d = (e.event_at || '').slice(0, 10); });
    return d;
  }
  function flipRescheduledDue() {
    var today = todayISO();
    return dbGetAll('parcels').then(function (parcels) {
      var due = parcels.filter(function (p) { return p.status === 'rescheduled' && parcelDay(p) && parcelDay(p) <= today; });
      if (!due.length) return 0;
      var chain = Promise.resolve();
      due.forEach(function (p) {
        chain = chain.then(function () {
          p.status = 'pending'; p.updated_at = new Date().toISOString();
          return saveRecord('parcels', p);
        });
      });
      return chain.then(function () { return due.length; });
    });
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
  /* ---------- جولة 15 — دالة واحدة مشتركة للأرقام (بند 5) ----------
     "المفروض تستلم = المسلّم فقط" — أي رقم "فلوس معاك" في أي شاشة
     (الرئيسية / حسابي / التقارير) بيتحسب من المسلّم بس، حسب حالة
     العرض في اليوم المعروض. المرفوض والمؤجل ليهم سطور لوحدهم
     ومبيدخلوش في الفلوس اللي معاك. */
  function dayParcelMoney(list, dayISO) {
    var out = { total: 0, delivered: 0, rejected: 0, rescheduled: 0, pending: 0, deliveredCount: 0, rejectedCount: 0, rescheduledCount: 0, pendingCount: 0 };
    (list || []).forEach(function (p) {
      var amt = totalOf(p);
      var st = parcelDisplayStatus(p, dayISO);
      out.total += amt;
      if (st === 'delivered') { out.delivered += amt; out.deliveredCount++; }
      else if (st === 'rejected') { out.rejected += amt; out.rejectedCount++; }
      else if (st === 'rescheduled') { out.rescheduled += amt; out.rescheduledCount++; }
      else { out.pending += amt; out.pendingCount++; }
    });
    return out;
  }
  /* جمع "شحنة" (بند 7 — بيتستخدم في المرفوضات وأي عدّاد شحنات) */
  function pluralShipments(n) {
    n = Number(n) || 0;
    if (n === 1) return 'شحنة';
    if (n === 2) return 'شحنتين';
    if (n >= 3 && n <= 10) return 'شحنات';
    return 'شحنة';
  }
  /* ---------- جولة 15 — بند 9: التليفون المصري ----------
     أرقام بس، 11 رقم بيبدأ بـ 01 (بعد تطبيع الأرقام العربية و+20). */
  function isValidEgyptPhone(raw) {
    var p = normalizePhone(raw || '');
    if (p.indexOf('+20') === 0) p = '0' + p.slice(3);
    return /^01[0-9]{9}$/.test(p);
  }
  /* ---------- جولة 15 — بند 4: عداد المزامنة بيعدّ بيانات المستخدم بس ----------
     سجلات النظام مبتتعدّش: أدمن تلقائي (main_admin)، نصوص الواجهة
     (app_settings)، وأي سجل وهمي (is_demo). العدد نفسه بيتزامن عادي —
     اللي اتغيّر العرض بس، مش الرفع. */
  function isRealOutboxItem(it) {
    if (!it || !it.record) return true;
    var r = it.record;
    if (r.is_demo) return false;
    if (it.table === 'app_settings') return false;
    if (it.table === 'users' && r.role === 'main_admin') return false;
    return true;
  }
  function realOutboxCount(items) { return (items || []).filter(isRealOutboxItem).length; }
  /* ---------- جولة 15 — بند 6: تراجع 10 ثواني بعد التسليم ----------
     بعد "تم التسليم" من شحناتي/المعلّق/التفاصيل، زرار التراجع بيظهر
     في صف الشحنة المقفول لمدة 10 ثواني، وبعدها بيختفي لوحده. */
  var lastDeliveredUndo = { id: null, until: 0 };
  function armDeliveredUndo(parcelId) {
    lastDeliveredUndo = { id: parcelId, until: Date.now() + 10000 };
    setTimeout(function () {
      if (lastDeliveredUndo.id === parcelId) {
        lastDeliveredUndo = { id: null, until: 0 };
        if (currentScreen === 'my-parcels') renderMyParcels();
      }
    }, 10500);
  }
  function undoVisibleFor(parcelId) { return lastDeliveredUndo.id === parcelId && Date.now() < lastDeliveredUndo.until; }
  /* اسم القرية للعرض: "غير ذلك" بتعرض الاسم المكتوب يدوي */
  function villageLabel(p) {
    if (!p) return '';
    if (p.village === 'other') return p.village_custom || 'قرية تانية';
    return p.village || p.district || '';
  }

  /* ---------- عملاء محفوظين: بيتسجلوا لوحدهم من الشحنات ----------
     لما تسجّل عميل مرة (اسم + تليفون + عنوان) بيتحفظ، ولما تكتب
     تليفونه تاني في "إضافة شحنة" بيظهر لك وتختاره على طول. */
  var prefillCustomer = null;
  var currentCustomerReportId = null;
  var customersSearch = '';
  var customerActionId = null; // العميل اللي مفتوح له لوحة الاختيارين في "عملاء" (جولة 10 — بند 67)
  /* عناوين العميل كلها: الأساسي (address) + الإضافية (addresses) — من غير تكرار */
  function customerAddresses(c) {
    var out = [];
    if (c && c.address && String(c.address).trim()) out.push(String(c.address).trim());
    if (c && Array.isArray(c.addresses)) {
      c.addresses.forEach(function (a) {
        a = String(a || '').trim();
        if (a && out.indexOf(a) === -1) out.push(a);
      });
    }
    return out;
  }
  /* ---------- جولة 14 — بند 85: العملاء بقاعدة الشجرة زي الشحنات ----------
     كل واحد يشوف عملاءه هو + عملاء اللي تحته بس؛ زميله (مثلاً محمود)
     ميشوفش ولا يعدّل ولا يمسح عملاء غيره، والأدمن يشوف الكل.
     العميل اللي ملوش created_by (قديم) ظاهر للكل زي الأول.
     والعدّاد في "عملاء" لازم يساوي اللي في القايمة الظاهرة. */
  function customerIsVisible(c, ids) {
    return !c.created_by || ids.indexOf(c.created_by) !== -1;
  }
  function customerVisibleToMe(c) {
    if (!c || !currentUser) return Promise.resolve(false);
    if (isAdmin(currentUser)) return Promise.resolve(true);
    if (!c.created_by) return Promise.resolve(true);
    return dbGetAll('users').then(function (users) {
      return visibleUserIds(currentUser, users).indexOf(c.created_by) !== -1;
    });
  }
  function upsertCustomer(c) {
    var phone = normalizePhone(c.phone || '');
    if (!phone) return Promise.resolve(null);
    return Promise.all([dbGetAll('users'), dbGetAll('customers')]).then(function (all) {
      var ids = visibleUserIds(currentUser, all[0]);
      var allC = all[1];
      // المطابقة بالتليفون وسط عملائي الظاهرين بس — لو التليفون ده
      // بتاع عميل زميل (مش ظاهر لي)، بيتعمل لي سجل جديد من غير
      // ما يتعدّل سجل زميلي (جولة 14 — بند 85).
      var found = null;
      allC.forEach(function (x) { if (!found && normalizePhone(x.phone) === phone && customerIsVisible(x, ids)) found = x; });
      if (found) {
        found.name = c.name || found.name;
        found.district = c.district || found.district;
        found.village = c.village || found.village;
        found.village_custom = c.village_custom || found.village_custom;
        // العنوان الأساسي بيفضل زي ما هو — والعنوان الجديد (لو مختلف)
        // بيتضاف لقايمة العناوين من غير ما يضيّع القديم (جولة 10 — بند 67)
        var addrs = customerAddresses(found);
        if (c.address && String(c.address).trim() && addrs.indexOf(String(c.address).trim()) === -1) addrs.push(String(c.address).trim());
        found.address = addrs[0] || found.address || c.address || '';
        found.addresses = addrs;
        found.updated_at = new Date().toISOString();
        return saveRecord('customers', found);
      }
      var addr = String(c.address || '').trim();
      return saveRecord('customers', {
        id: uid(), name: c.name || '', phone: phone,
        address: addr, addresses: addr ? [addr] : [],
        district: c.district || '', village: c.village || '', village_custom: c.village_custom || '',
        governorate: 'المنوفية', created_by: currentUser ? currentUser.id : null,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString()
      });
    });
  }
  function findCustomersByPhone(q) {
    var nq = normalizePhone(q || '');
    if (!nq) return Promise.resolve([]);
    return Promise.all([dbGetAll('users'), dbGetAll('customers')]).then(function (all) {
      // الاقتراح في فورم الشحنة بيجيب عملائي الظاهرين بس (جولة 14 — بند 85)
      var ids = visibleUserIds(currentUser, all[0]);
      return all[1].filter(function (c) {
        if (!customerIsVisible(c, ids)) return false;
        var p = normalizePhone(c.phone); return p && (p === nq || p.indexOf(nq) === 0 || nq.indexOf(p) === 0);
      });
    });
  }
  function fillParcelFormFromCustomer(c) {
    if (!c) return;
    var nm = $('#p-name'); if (nm) nm.value = c.name || '';
    var ad = $('#p-address'); if (ad) ad.value = c.address || '';
    // العميل ليه أكتر من عنوان؟ اختار واحد منهم (جولة 10 — بند 67)
    var pick = $('#p-address-pick');
    if (pick) {
      var addrs = customerAddresses(c);
      if (addrs.length > 1) {
        pick.hidden = false;
        pick.innerHTML = '<p class="muted">العميل ده ليه أكتر من عنوان — اختار واحد:</p>' +
          addrs.map(function (a, i) {
            return '<button type="button" class="chip" data-pick-address="' + i + '" aria-pressed="' + String((c.address || '') === a) + '">' + esc(a) + '</button>';
          }).join('');
        $$('#p-address-pick [data-pick-address]').forEach(function (b) {
          b.addEventListener('click', function () {
            var a = addrs[Number(b.dataset.pickAddress)];
            if (ad && a) ad.value = a;
            $$('#p-address-pick [data-pick-address]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          });
        });
      } else pick.hidden = true;
    }
    var cs = $('#p-center');
    if (cs && c.district) { cs.value = c.district; cs.dispatchEvent(new Event('change')); }
    var vs = $('#p-village');
    if (vs) {
      if (c.village === 'other') {
        vs.value = 'other';
        var w = $('#p-village-custom-wrap'); if (w) w.hidden = false;
        var vc = $('#p-village-custom'); if (vc) vc.value = c.village_custom || '';
      } else if (c.village) {
        fillVillageOptions(vs, c.district, '');
        vs.value = c.village;
      }
    }
  }
  function renderCustomers() {
    if (!currentUser) return;
    Promise.all([dbGetAll('users'), dbGetAll('customers'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], customers = all[1], parcels = all[2];
      var ids = visibleUserIds(currentUser, users);
      var list = customers.filter(function (c) { return customerIsVisible(c, ids); });
      list.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ar'); });
      var q = customersSearch;
      if (q) list = list.filter(function (c) { return normalizeUsername([c.name, c.phone, c.address, villageLabel(c)].filter(Boolean).join(' ')).indexOf(normalizeUsername(q)) !== -1; });
      // جولة 14 — بند 85: العدّاد = عدد القايمة الظاهرة بالظبط (مش الكل)،
      // و"كام شحنة" لكل عميل بيعدّ شحناتي الظاهرة بس.
      var mine = visibleParcels(currentUser, users, parcels);
      var countEl = $('#customers-count');
      if (countEl) countEl.textContent = 'عندك ' + list.length + ' عميل محفوظ.';
      var ul = $('#customers-list');
      ul.innerHTML = list.map(function (c) {
        var cnt = mine.filter(function (p) { return normalizePhone(p.recipient_phone) === normalizePhone(c.phone); }).length;
        return '<li data-customer-id="' + c.id + '" style="cursor:pointer">' +
          '<div class="title">' + esc(c.name || '—') + '</div>' +
          '<div class="meta">📞 ' + esc(c.phone || '—') + ' • ' + cnt + ' شحنة</div>' +
          '<div class="meta">' + esc(villageLabel(c) + (c.district ? ' — ' + c.district : '')) + '</div>' +
          '<div class="meta">' + esc(c.address || '') + '</div>' +
          '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-secondary btn-sm" data-add-parcel-for="' + c.id + '">➕ إضافة شحنة</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-customer-report="' + c.id + '">📊 تقرير</button></div>' +
          (customerActionId === c.id
            ? '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-secondary btn-sm" data-customer-edit="' + c.id + '">✏️ تعديل بيانات العميل</button>' +
              '<button type="button" class="btn btn-danger btn-sm" data-customer-delete="' + c.id + '">🗑️ مسح العميل</button></div>'
            : '') + '</li>';
      }).join('');
      $('#customers-empty').style.display = list.length ? 'none' : '';
      $$('#customers-list [data-customer-id]').forEach(function (li) {
        li.addEventListener('click', function () {
          // الدوس على العميل يفتح اختيارين بس: تعديل بياناته أو مسحه —
          // مش بيفتح فورم الشحنة على طول (جولة 10 — بند 67)
          customerActionId = (customerActionId === li.dataset.customerId) ? null : li.dataset.customerId;
          renderCustomers();
        });
      });
      $$('#customers-list [data-customer-edit]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          openCustomerEdit(btn.dataset.customerEdit);
        });
      });
      $$('#customers-list [data-customer-delete]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          deleteCustomer(btn.dataset.customerDelete);
        });
      });
      $$('#customers-list [data-add-parcel-for]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var c = null; list.forEach(function (x) { if (x.id === btn.dataset.addParcelFor) c = x; });
          if (!c) return;
          prefillCustomer = c;
          showScreen('parcel-add');
        });
      });
      $$('#customers-list [data-customer-report]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var c = null; list.forEach(function (x) { if (x.id === btn.dataset.customerReport) c = x; });
          if (!c) return;
          currentCustomerReportId = c.id;
          showScreen('customer-report');
        });
      });
    });
  }

  /* ---------- تعديل بيانات عميل / مسحه (جولة 10 — بند 67) ----------
     الدوس على العميل في "عملاء" بيعرض اختيارين بس: تعديل بياناته أو
     مسحه. التعديل فيه الاسم والتليفون والمركز والقرية والعنوان +
     عناوين إضافية. المسح بيمسح سجل العميل بس — شحناته بتفضل في
     "شحناتي" والتقارير. */
  var editingCustomerId = null;
  function openCustomerEdit(customerId) {
    dbGet('customers', customerId).then(function (c) {
      if (!c) return;
      // جولة 14 — بند 85: زميل مينفعش يفتح تعديل عميل مش بتاعه
      return customerVisibleToMe(c).then(function (ok) {
        if (!ok) { alert('العميل ده مش بتاعك — مينفعش تعدّل عليه.'); return; }
        editingCustomerId = c.id;
        showScreen('customer-edit');
      });
    });
  }
  function renderCustomerEdit() {
    if (!currentUser || !editingCustomerId) return;
    dbGet('customers', editingCustomerId).then(function (c) {
      if (!c) { showScreen('customers'); return; }
      return customerVisibleToMe(c).then(function (ok) {
        if (!ok) { showScreen('customers'); return; }
        renderCustomerEditForm(c);
      });
    });
  }
  function renderCustomerEditForm(c) {
      var nm = $('#ce-name'); if (nm) nm.value = c.name || '';
      var ph = $('#ce-phone'); if (ph) ph.value = c.phone || '';
      var gv = $('#ce-governorate'); if (gv) gv.value = c.governorate || 'المنوفية';
      var cs = $('#ce-center'); if (cs) fillSelect(cs, MONUFIA_CENTERS, 'اختار المركز');
      if (cs) cs.value = c.district || '';
      var vs = $('#ce-village');
      if (vs) {
        fillVillageOptions(vs, c.district || '', '');
        if (c.village === 'other') {
          vs.value = 'other';
          var w = $('#ce-village-custom-wrap'); if (w) w.hidden = false;
          var vc = $('#ce-village-custom'); if (vc) vc.value = c.village_custom || '';
        } else if (c.village) {
          vs.value = c.village;
        }
      }
      var ad = $('#ce-address'); if (ad) ad.value = c.address || '';
      renderCustomerExtraAddresses(customerAddresses(c).slice(1));
      var msg = $('#customer-edit-msg'); if (msg) { msg.textContent = ''; msg.className = 'form-msg'; }
      bindCustomerEditFormOnce();
  }
  function renderCustomerExtraAddresses(extras) {
    var wrap = $('#ce-extra-addresses'); if (!wrap) return;
    wrap.innerHTML = extras.map(function (a, i) {
      return '<div style="display:flex;gap:6px;margin-bottom:6px"><input type="text" data-ce-extra="' + i + '" value="' + esc(a) + '" style="flex:1" placeholder="عنوان إضافي">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-ce-remove-extra="' + i + '" style="min-height:44px">✕</button></div>';
    }).join('');
    $$('#ce-extra-addresses [data-ce-remove-extra]').forEach(function (b) {
      b.addEventListener('click', function () {
        var vals = [];
        $$('#ce-extra-addresses [data-ce-extra]').forEach(function (inp, i) {
          if (i !== Number(b.dataset.ceRemoveExtra) && inp.value.trim()) vals.push(inp.value.trim());
        });
        renderCustomerExtraAddresses(vals);
      });
    });
  }
  function bindCustomerEditFormOnce() {
    var cs = $('#ce-center'), vs = $('#ce-village');
    if (cs && !cs.dataset.bound) {
      cs.dataset.bound = '1';
      cs.addEventListener('change', function () {
        fillVillageOptions(vs, cs.value, ($('#ce-village-search') || {}).value || '');
        var w = $('#ce-village-custom-wrap'); if (w) w.hidden = true;
      });
    }
    var vsearch = $('#ce-village-search');
    if (vsearch && !vsearch.dataset.bound) {
      vsearch.dataset.bound = '1';
      vsearch.addEventListener('input', function () {
        if (cs.value) fillVillageOptions(vs, cs.value, vsearch.value);
      });
    }
    if (vs && !vs.dataset.bound) {
      vs.dataset.bound = '1';
      vs.addEventListener('change', function () {
        var w = $('#ce-village-custom-wrap');
        if (w) w.hidden = vs.value !== 'other';
      });
    }
    var addBtn = $('#ce-add-address');
    if (addBtn && !addBtn.dataset.bound) {
      addBtn.dataset.bound = '1';
      addBtn.addEventListener('click', function () {
        var vals = [];
        $$('#ce-extra-addresses [data-ce-extra]').forEach(function (inp) { if (inp.value.trim()) vals.push(inp.value.trim()); });
        vals.push('');
        renderCustomerExtraAddresses(vals);
        var last = $$('#ce-extra-addresses [data-ce-extra]');
        if (last.length) last[last.length - 1].focus();
      });
    }
    var f = $('#customer-edit-form');
    if (f && !f.dataset.bound) {
      f.dataset.bound = '1';
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        saveCustomerEdit();
      });
    }
    var del = $('#customer-edit-delete');
    if (del && !del.dataset.bound) {
      del.dataset.bound = '1';
      del.addEventListener('click', function () { deleteCustomer(editingCustomerId); });
    }
  }
  function saveCustomerEdit() {
    if (!editingCustomerId) return;
    var msg = $('#customer-edit-msg');
    var name = ((($('#ce-name') || {}).value || '')).trim();
    var phone = normalizePhone((($('#ce-phone') || {}).value || ''));
    var address = ((($('#ce-address') || {}).value || '')).trim();
    if (!name || !phone || !address) {
      if (msg) { msg.textContent = 'كمّل الاسم ورقم التليفون والعنوان الأول.'; msg.className = 'form-msg err'; }
      return;
    }
    // جولة 15 — بند 9: التليفون أرقام بس، 11 رقم بيبدأ بـ 01
    if (!isValidEgyptPhone(phone)) {
      if (msg) { msg.textContent = 'رقم التليفون لازم ١١ رقم'; msg.className = 'form-msg err'; }
      return;
    }
    var extras = [];
    $$('#ce-extra-addresses [data-ce-extra]').forEach(function (inp) {
      var v = inp.value.trim();
      if (v && extras.indexOf(v) === -1 && v !== address) extras.push(v);
    });
    var addrs = [address].concat(extras);
    dbGet('customers', editingCustomerId).then(function (c) {
      if (!c) return null;
      // جولة 14 — بند 85: تأكيد تاني قبل الحفظ — العميل لازم يبقى ظاهر لي
      return customerVisibleToMe(c).then(function (ok) {
        if (!ok) { if (msg) { msg.textContent = 'العميل ده مش بتاعك — مينفعش تعدّل عليه.'; msg.className = 'form-msg err'; } return null; }
        c.name = name; c.phone = phone;
        c.governorate = ($('#ce-governorate') || {}).value || 'المنوفية';
        c.district = ($('#ce-center') || {}).value || '';
        c.village = ($('#ce-village') || {}).value || '';
        c.village_custom = c.village === 'other' ? ((($('#ce-village-custom') || {}).value || '').trim()) : '';
        c.address = address; c.addresses = addrs;
        c.updated_at = new Date().toISOString();
        return saveRecord('customers', c);
      });
    }).then(function (saved) {
      if (!saved) return;
      editingCustomerId = null;
      customerActionId = null;
      showScreen('customers');
    });
  }
  function deleteCustomer(customerId) {
    if (!customerId) return Promise.resolve(false);
    return dbGet('customers', customerId).then(function (c) {
      if (!c) return false;
      // جولة 14 — بند 85: زميل مينفعش يمسح عميل مش بتاعه
      return customerVisibleToMe(c).then(function (ok) {
        if (!ok) { alert('العميل ده مش بتاعك — مينفعش تمسحه.'); return false; }
        if (!confirm('همسح العميل "' + (c.name || '') + '"؟\nشحناته هتفضل موجودة في «شحناتي» والتقارير — اللي هيتمسح بيانات العميل بس.')) return false;
        return deleteRecord('customers', c.id).then(function () {
          if (editingCustomerId === c.id) editingCustomerId = null;
          customerActionId = null;
          showScreen('customers');
          return true;
        });
      });
    });
  }

  /* ---------- تقرير عميل واحد: كام مرة اتعاملت معاه + إجمالي شحناته ----------
     الافتراضي من بداية السنة لحد النهاردة، وممكن يختار فترة تانية (من إلى). */
  function showCustomerReport() {
    var y = new Date().getFullYear();
    var f = $('#customer-report-from'); if (f && !f.value) f.value = y + '-01-01';
    var t = $('#customer-report-to'); if (t && !t.value) t.value = todayISO();
    runCustomerReport();
  }
  function runCustomerReport() {
    if (!currentUser || !currentCustomerReportId) return;
    var fromISO = $('#customer-report-from').value || (new Date().getFullYear() + '-01-01');
    var toISO = $('#customer-report-to').value || todayISO();
    if (fromISO > toISO) { var t = fromISO; fromISO = toISO; toISO = t; }
    var out = $('#customer-report-output');
    Promise.all([dbGetAll('users'), dbGetAll('customers'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], customers = all[1], parcels = all[2], events = all[3];
      var c = null; customers.forEach(function (x) { if (x.id === currentCustomerReportId) c = x; });
      if (!c) { out.innerHTML = '<p class="muted">العميل ده مش موجود.</p>'; return; }
      // جولة 14 — بند 85: تقرير عميل مش بتاعي ميتفتحش أصلًا
      if (!customerIsVisible(c, visibleUserIds(currentUser, users))) { out.innerHTML = '<p class="muted">العميل ده مش بتاعك.</p>'; return; }
      var title = $('#customer-report-title');
      if (title) title.textContent = '📊 تقرير — ' + (c.name || 'عميل');
      var mine = visibleParcels(currentUser, users, parcels);
      var phone = normalizePhone(c.phone);
      var list = mine.filter(function (p) {
        if (normalizePhone(p.recipient_phone) !== phone) return false;
        var d = parcelDay(p); return (d >= fromISO && d <= toISO) || (p.status === 'rescheduled' && p.rescheduled_from && p.rescheduled_from >= fromISO && p.rescheduled_from <= toISO);
      });
      list.sort(function (a, b) { return String(parcelDay(a)).localeCompare(parcelDay(b)); });
      function sum(arr) { var t2 = 0; arr.forEach(function (p) { t2 += totalOf(p); }); return t2; }
      var delivered = list.filter(function (p) { return p.status === 'delivered'; });
      var rejected = list.filter(function (p) { return isRejectedParcel(p); });
      var rescheduled = list.filter(function (p) { return parcelDisplayStatus(p, toISO) === 'rescheduled'; });
      var pending = list.filter(function (p) { return parcelDisplayStatus(p, toISO) === 'pending' || p.status === 'assigned'; });
      var returnedBack = list.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
      var label = 'من ' + fmtDateDMY(fromISO) + ' إلى ' + fmtDateDMY(toISO);
      var firstDay = list.length ? fmtDateDMY(parcelDay(list[0])) : '—';
      var lastDay = list.length ? fmtDateDMY(parcelDay(list[list.length - 1])) : '—';
      var html = '<div class="card"><h3>👤 ' + esc(c.name || '—') + '</h3>' +
        '<p class="muted">📞 ' + esc(c.phone || '—') + ' • ' + esc(villageLabel(c) + (c.district ? ' — ' + c.district : '')) + '</p>' +
        '<p class="muted">الفترة: ' + esc(label) + '</p>' +
        '<div class="stat-grid">' +
        '<div class="stat"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">مرة اتعاملت معاه</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(sum(list)) + '</div><div class="lbl">جنيه إجمالي شحناته</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">اتسلمت ✓</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(sum(delivered)) + '</div><div class="lbl">جنيه اتسلم</div></div>' +
        '<div class="stat amber"><div class="num">' + fmtInt(pending.length) + '</div><div class="lbl">معلقة ⏳</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">اترفضت ✗</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">اتأجلت</div></div>' +
        '</div>' +
        '<div class="kv"><span>مرتجع للشركة (من المرفوضات)</span><b>' + fmtInt(returnedBack.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>أول شحنة في الفترة</span><b>' + esc(firstDay) + '</b></div>' +
        '<div class="kv"><span>آخر شحنة في الفترة</span><b>' + esc(lastDay) + '</b></div>' +
        '<div class="kv"><span>متوسط مبلغ الشحنة</span><b>' + fmt(list.length ? Math.round(sum(list) / list.length) : 0) + ' جنيه</b></div>' +
        '<div class="report-section"><h3>📋 شحناته (' + list.length + ')</h3>' +
        (list.length ? '<div style="overflow-x:auto"><table class="report report-table"><thead><tr><th>رقم الشحنة</th><th>التاريخ</th><th class="num">المبلغ</th><th>الحالة</th></tr></thead><tbody>' +
          list.map(function (p, i) {
            return '<tr><td>' + esc(p.awb ? p.awb : ('#' + (i + 1))) + '</td><td>' + esc(fmtDateDMY(parcelDay(p))) + '</td><td class="num">' + fmtInt(totalOf(p)) + '</td><td>' + esc(reportStatusText(p, events)) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="muted">مفيش شحنات للعميل ده في الفترة دي.</p>') +
        '</div></div>';
      out.innerHTML = html;
    });
  }

  /* ---------- تقرير (تاب جديد): يوم واحد أو من فترة لـ فترة + تنزيل ---------- */
  var report2Mode = 'day';
  var lastReport2Text = '';
  var lastReport2Html = '';
  var lastReport2Rows = [];
  var lastReport2Label = '';
  var lastReport2Title = '';
  // عنوان التقرير باسم المندوب + كوده لو متسجّل (جولة 7 — بند 57):
  // "تقرير (إسلام)" أو "تقرير (إسلام — كود: E1)"
  function courierTitle(u) {
    if (!u) return 'تقرير';
    var t = u.display_name || u.username || '';
    if (u.code) t += ' — كود: ' + u.code;
    return 'تقرير (' + t + ')';
  }
  /* ---------- جولة 14 — بند 82: نطاق التقرير (مين اللي التقرير يطلع له) ----------
     الافتراضي "أنا بس" — الأدمن يختار أسامي بعينها (checkbox) أو "الكل"؛
     المندوب العادي اللي مفيش حد تحته تقريره لوحده من غير اختيار.
     النطاق بيأثر على الأرقام، وقسم "لكل مندوب"، وتقرير المرفوضات (78)
     وتقرير المؤجلات (80)، وعنوان الـ PDF والصورة. الرئيسية و"حسابي"
     مش متأثرين — بيفضلوا شغلي + شغل اللي تحتي زي قواعد الشجرة.
     شحنة تدخل في النطاق لو أي طرف فيها (اللي عملها / اللي اتسلّمها /
     اللي اتوزعت عليه) من المختارين — و"الكل" معناها كل الظاهرين
     الحقيقيين، فشحنات "مستخدم محذوف" بتدخل مع "الكل" برضه. */
  var report2ScopeIds = null; // null = الافتراضي: أنا بس
  function scopeReportTitle(users, scopeIds, allIds) {
    if (!scopeIds || !scopeIds.length) scopeIds = [currentUser.id];
    if (scopeIds.length === 1) {
      var u = null; users.forEach(function (x) { if (x.id === scopeIds[0]) u = x; });
      return courierTitle(u || currentUser);
    }
    if (scopeIds.length >= allIds.length) return 'تقرير الفريق';
    var names = scopeIds.map(function (id) {
      var uu = null; users.forEach(function (x) { if (x.id === id) uu = x; });
      return uu ? (uu.display_name || uu.username || '') : '';
    }).filter(Boolean);
    if (names.length > 3) names = names.slice(0, 3).concat(['و' + (scopeIds.length - 3) + ' تانيين']);
    return 'تقرير (' + names.join(' + ') + ')';
  }
  function renderReport2Scope() {
    var wrap = $('#report2-scope-wrap');
    if (!wrap || !currentUser) return;
    dbGetAll('users').then(function (users) {
      var ids = visibleUserIds(currentUser, users);
      // مندوب لوحده (مفيش حد ظاهر له غيره) — مفيش اختيار أصلًا
      if (ids.length <= 1) { wrap.hidden = true; report2ScopeIds = [currentUser.id]; return; }
      wrap.hidden = false;
      if (!report2ScopeIds || !report2ScopeIds.length) report2ScopeIds = [currentUser.id];
      // نضّف أي اختيار قديم لحد اتمسح
      report2ScopeIds = report2ScopeIds.filter(function (id) { return ids.indexOf(id) !== -1; });
      if (!report2ScopeIds.length) report2ScopeIds = [currentUser.id];
      var allBtn = $('#report2-scope-all');
      if (allBtn) { var allOn = report2ScopeIds.length === ids.length; allBtn.setAttribute('aria-pressed', String(allOn)); allBtn.textContent = allOn ? '✅ الكل' : 'الكل'; }
      var meBtn = $('#report2-scope-me');
      if (meBtn) meBtn.setAttribute('aria-pressed', String(report2ScopeIds.length === 1 && report2ScopeIds[0] === currentUser.id));
      var listEl = $('#report2-scope-list');
      if (listEl) {
        listEl.innerHTML = ids.map(function (id) {
          var u = null; users.forEach(function (x) { if (x.id === id) u = x; });
          if (!u) return '';
          var on = report2ScopeIds.indexOf(id) !== -1;
          return '<label class="scope-item"><input type="checkbox" data-scope-user="' + u.id + '"' + (on ? ' checked' : '') + '> ' + esc(u.display_name || u.username || '') + (u.id === currentUser.id ? ' (أنا)' : '') + (u.username ? ' (@' + esc(u.username) + ')' : '') + '</label>';
        }).join('');
        $$('#report2-scope-list [data-scope-user]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            var id = cb.dataset.scopeUser;
            if (cb.checked) { if (report2ScopeIds.indexOf(id) === -1) report2ScopeIds.push(id); }
            else report2ScopeIds = report2ScopeIds.filter(function (x) { return x !== id; });
            if (!report2ScopeIds.length) report2ScopeIds = [currentUser.id];
            renderReport2Scope();
            runReportTab();
          });
        });
      }
    });
  }
  /* جدول التقرير المطبوع: رقم الشحنة | اسم العميل | رقم التليفون | المبلغ | الحالة (+ السبب) */
  function reportTableHtml(rows) {
    if (!rows.length) return '<p class="muted">مفيش شحنات في الفترة دي.</p>';
    return '<div style="overflow-x:auto"><table class="report report-table"><thead><tr><th>رقم الشحنة</th><th>اسم العميل</th><th>رقم التليفون</th><th class="num">المبلغ</th><th>الحالة</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.awb ? r.awb : ('#' + r.n)) + '</td><td>' + esc(r.name) + '</td><td dir="ltr">' + esc(r.phone || '—') + '</td><td class="num">' + fmtInt(r.amount) + '</td><td>' + esc(r.status) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  /* جولة 10 — بند 70 (د): حالة الشحنة في نهاية يوم معيّن — من سجل
     الأحداث (آخر حدث في اليوم ده أو قبله)، ولو مفيش أحداث لحد اليوم
     ده تبقى معلقة. عشان تقرير يوم 29/11 يجيب المؤجلة في المؤجلة
     حتى لو اتسلمت بعد كده في 1/12 — كل يوم بيحكي اللي حصل فيه. */
  function parcelStatusOnDay(p, events, dayISO) {
    var best = null, bestDate = '';
    (events || []).forEach(function (e) {
      if (e.parcel_id !== p.id) return;
      var d = (e.event_at || '').slice(0, 10);
      if (d && d <= dayISO && d >= bestDate) { best = e.status; bestDate = d; }
    });
    return best || 'pending';
  }
  /* رحلة الشحنة في نص الحالة (بند 70 د) — انظر parcelStatusOnDay فوق. */
  function reportStatusText(p, events) {
    var reschedFrom = p.rescheduled_from || '';
    if (!reschedFrom && events) {
      events.forEach(function (e) { if (e.parcel_id === p.id && e.status === 'rescheduled') reschedFrom = (e.event_at || '').slice(0, 10); });
    }
    if (p.status === 'delivered') {
      if (reschedFrom) {
        var dDate = parcelDay(p);
        if (events) { events.forEach(function (e) { if (e.parcel_id === p.id && e.status === 'delivered') dDate = (e.event_at || '').slice(0, 10); }); }
        return 'اتأجلت ' + fmtDateDMY(reschedFrom) + ' واتسلمت ' + fmtDateDMY(dDate);
      }
      return 'تم التسليم';
    }
    if (isRejectedParcel(p)) {
      var rejBase;
      if (reschedFrom) {
        var rDate = parcelDay(p);
        if (events) { events.forEach(function (e) { if (e.parcel_id === p.id && (e.status === 'rejected' || e.status === 'failed')) rDate = (e.event_at || '').slice(0, 10); }); }
        rejBase = 'اتأجلت ' + fmtDateDMY(reschedFrom) + ' واترفضت ' + fmtDateDMY(rDate) + ' — ' + rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom);
      } else {
        rejBase = 'تم الرفض — ' + rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom);
      }
      // جولة 13: حالة القضية بتتكتب جنب الرفض (مقفولة مرتجع للشركة / غير ذلك).
      var oc = rejectionOutcomeOf(p);
      if (oc === 'returned') rejBase += ' — مرتجع للشركة';
      else if (oc === 'other') rejBase += ' — غير ذلك' + (p.rejection_outcome_note ? ': ' + p.rejection_outcome_note : '');
      return rejBase;
    }
    if (p.status === 'rescheduled') return 'مؤجلة لـ ' + fmtDateDMY(parcelDay(p)) + (reschedFrom ? ' (اتأجلت من ' + fmtDateDMY(reschedFrom) + ')' : '');
    if (reschedFrom) return 'اتأجلت ' + fmtDateDMY(reschedFrom) + ' — لسه معلقة';
    return 'لسه معلقة';
  }
  /* ---------- جولة 13 — بند 78: تقرير المرفوضات مجمّع لكل عميل ----------
     التجميع بالتليفون المطبّع (ولو مفيش تليفون، بالاسم المطبّع) —
     كل عميل بيظهر مرة واحدة بعدد شحناته المرفوضة، وتحته صف لكل
     شحنة: رقمها + السبب + التاريخ + حالة القضية + المبلغ. */
  function groupRejectedByClient(rejected) {
    var groups = {};
    (rejected || []).forEach(function (p) {
      var ph = normalizePhone(p.recipient_phone || '');
      var key = ph || ('name:' + normalizeUsername(p.recipient_name || ''));
      if (!groups[key]) groups[key] = { name: p.recipient_name || '—', phone: p.recipient_phone || '—', list: [] };
      groups[key].list.push(p);
    });
    var arr = Object.keys(groups).map(function (k) { return groups[k]; });
    arr.sort(function (a, b) { return b.list.length - a.list.length || String(a.name).localeCompare(String(b.name), 'ar'); });
    return arr;
  }
  function rejectedClientTableHtml(rejected, sumFn) {
    var groups = groupRejectedByClient(rejected);
    if (!groups.length) return '<p class="muted">مفيش مرفوضات في الفترة دي. 🎉</p>';
    return groups.map(function (g) {
      return '<div class="card" style="margin-bottom:10px"><div class="title">👤 ' + esc(g.name) + ' • 📞 ' + esc(g.phone) + '</div>' +
        '<div class="kv"><span>عدد الشحنات المرفوضة</span><b>' + fmtInt(g.list.length) + ' ' + pluralShipments(g.list.length) + '</b></div>' +
        '<div class="kv"><span>إجمالي المبلغ</span><b>' + fmt(sumFn(g.list)) + ' جنيه</b></div>' +
        '<div style="overflow-x:auto"><table class="report report-table"><thead><tr><th>رقم الشحنة</th><th>السبب</th><th>التاريخ</th><th>حالة القضية</th><th class="num">المبلغ</th></tr></thead><tbody>' +
        g.list.map(function (p) {
          return '<tr><td>' + esc(p.awb || '—') + '</td><td>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + '</td><td>' + esc(fmtDateDMY(parcelDay(p))) + '</td><td>' + esc(rejectionOutcomeLabel(p)) + '</td><td class="num">' + fmtInt(totalOf(p)) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }).join('');
  }
  function rejectedClientText(rejected) {
    var groups = groupRejectedByClient(rejected);
    if (!groups.length) return 'مفيش مرفوضات.';
    return groups.map(function (g) {
      return g.name + ' (' + g.phone + ') — ' + g.list.length + ' ' + pluralShipments(g.list.length) + ': ' + g.list.map(function (p) {
        return (p.awb || '—') + ' — ' + rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom) + ' — ' + rejectionOutcomeLabel(p);
      }).join('؛ ');
    }).join('\n');
  }
  function runReportTab() {
    if (!currentUser) return;
    var fromISO, toISO;
    if (report2Mode === 'range') {
      fromISO = $('#report2-from').value || todayISO();
      toISO = $('#report2-to').value || fromISO;
      if (fromISO > toISO) { var t = fromISO; fromISO = toISO; toISO = t; }
    } else {
      fromISO = toISO = $('#report2-date').value || todayISO();
    }
    var out = $('#report2-output');
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2];
      // جولة 13 — بند 69: مندوب اتمسح يظهر في التقارير "مستخدم محذوف"
      users = withDeletedCouriers(users, parcels, events);
      var mine = visibleParcels(currentUser, users, parcels);
      // جولة 14 — بند 82: طبّق النطاق المختار على كل حاجة في التقرير
      // (الأرقام، المرفوضات، المؤجلات، المتحصّل، و"لكل مندوب" تحت).
      var realUsers = users.filter(function (u) { return u.display_name !== 'مستخدم محذوف'; });
      var realVisIds = visibleUserIds(currentUser, realUsers);
      var scopeIds = (report2ScopeIds && report2ScopeIds.length) ? report2ScopeIds.slice() : [currentUser.id];
      scopeIds = scopeIds.filter(function (id) { return realVisIds.indexOf(id) !== -1; });
      if (!scopeIds.length) scopeIds = [currentUser.id];
      var scopeIsAll = scopeIds.length >= realVisIds.length;
      if (!scopeIsAll) {
        mine = mine.filter(function (p) {
          return scopeIds.indexOf(p.assigned_to) !== -1 || scopeIds.indexOf(p.created_by) !== -1 || scopeIds.indexOf(p.handed_to) !== -1;
        });
      }
      var scopeTitle = scopeReportTitle(users, scopeIds, realVisIds);
      // جولة 10 — بند 70 (د): الشحنة تدخل مرة واحدة بس — بتاريخ
      // تسليمها أو بيوم تأجيلها (لو اتأجلت في الفترة دي — حتى لو
      // اتسلمت بعد كده، حدث التأجيل نفسه في الفترة).
      var list = mine.filter(function (p) { var d = parcelDay(p); return (d >= fromISO && d <= toISO) || (p.status === 'rescheduled' && p.rescheduled_from && p.rescheduled_from >= fromISO && p.rescheduled_from <= toISO) || events.some(function (e) { return e.parcel_id === p.id && e.status === 'rescheduled' && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO; }); });
      function sum(arr) { var t = 0; arr.forEach(function (p) { t += totalOf(p); }); return t; }
      function names(arr) { return arr.map(function (p) { return p.recipient_name; }); }
      // خانة اليوم الواحد بتحكي اللي حصل في اليوم ده (من الأحداث)،
      // والفترة بتحكي الحالة في آخر يوم فيها.
      // جولة 13: حدث 'returned' قديم بيتعامل كمرفوض (المصير بقى
      // حقل تابع للمرفوضة مش حالة لوحده).
      var dayStatus = function (p) {
        var s = fromISO === toISO ? parcelStatusOnDay(p, events, toISO) : parcelDisplayStatus(p, toISO);
        return s === 'returned' ? 'rejected' : s;
      };
      var delivered = list.filter(function (p) { return dayStatus(p) === 'delivered'; });
      var rejected = list.filter(function (p) { return dayStatus(p) === 'rejected' || dayStatus(p) === 'failed'; });
      var rescheduled = list.filter(function (p) { return dayStatus(p) === 'rescheduled'; });
      var pending = list.filter(function (p) { return dayStatus(p) === 'pending' || p.status === 'assigned'; });
      // عدد فرعي (مش خانة لوحده): المرفوضات اللي رجعت للشركة.
      var returnedBack = list.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
      var closedOther = list.filter(function (p) { return rejectionOutcomeOf(p) === 'other'; });
      var collected = 0;
      events.forEach(function (e) {
        if (e.status === 'delivered' && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO &&
            mine.some(function (p) { return p.id === e.parcel_id; })) collected += num(e.cod_collected);
      });
      var byReason = {};
      rejected.forEach(function (p) { var k = p.rejection_reason || p.failure_reason || 'other'; byReason[k] = (byReason[k] || 0) + 1; });
      var label = fromISO === toISO ? 'يوم ' + fmtDateDMY(fromISO) : 'من ' + fmtDateDMY(fromISO) + ' إلى ' + fmtDateDMY(toISO);
      var teamIds = visibleUserIds(currentUser, users);
      // جولة 14 — بند 82: قسم "لكل مندوب" يظهر المختارين بس
      if (!scopeIsAll) teamIds = teamIds.filter(function (id) { return scopeIds.indexOf(id) !== -1; });
      var perCourier = teamIds.map(function (uid) {
        var u = null; users.forEach(function (x) { if (x.id === uid) u = x; });
        if (!u) return null;
        var up = list.filter(function (p) { return p.assigned_to === uid || p.created_by === uid || p.handed_to === uid; });
        var uDel = up.filter(function (p) { return dayStatus(p) === 'delivered'; });
        var uRej = up.filter(function (p) { return dayStatus(p) === 'rejected' || dayStatus(p) === 'failed'; });
        var uRet = up.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
        return { user: u, received: up.length, delivered: uDel.length, rejected: uRej.length, returned: uRet.length, amount: sum(up), deliveredAmount: sum(uDel) };
      }).filter(Boolean);
      var tableRows = list.map(function (p, i) {
        return { n: i + 1, awb: p.awb || '', name: p.recipient_name || '', phone: p.recipient_phone || '', amount: totalOf(p), status: reportStatusText(p, events) };
      });
      lastReport2Rows = tableRows;
      lastReport2Label = label;
      lastReport2Title = scopeTitle;
      // جولة 13 — بند 80: تقرير المؤجلات — قايمة حية، مش تقرير فترة:
      // أي شحنة حالتها المخزنة مؤجلة ولسه متحسمتش، مرتبة بتاريخ
      // التأجيل (الأقرب الأول) — منتقي الفترة مبيطبّقش عليها.
      // أول ما تتسلم أو تترفض بتختفي من هنا لوحدها (مبقتش مؤجلة).
      var postponed = mine.filter(function (p) { return p.status === 'rescheduled'; });
      postponed.sort(function (a, b) {
        var d = String(a.delivery_date || '').localeCompare(String(b.delivery_date || ''));
        return d || String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });
      var postponedHtml = '<div class="report-section" id="postponed-report"><h3>🕐 تقرير المؤجلات (' + postponed.length + ')</h3>' +
        (postponed.length
          ? '<p class="muted">الشحنات اللي لسه متأجلة ومستنية — دوس على الشحنة تفتح تفاصيلها وتسلّمها أو ترفضها أو تأجلها تاني.</p><ul class="list">' +
            postponed.map(function (p) {
              return '<li class="parcel-row" data-postponed-open="' + p.id + '" role="button" tabindex="0">' +
                '<div class="pr-line1"><span class="pr-name">' + esc(p.recipient_name) + '</span><span class="pr-phone">📞 ' + esc(p.recipient_phone || '—') + '</span><span class="pr-amt">' + fmtInt(totalOf(p)) + ' جنيه</span></div>' +
                '<div class="pr-line2">' + (p.awb ? 'رقم الشحنة: <b>#' + esc(p.awb) + '</b> • ' : '') + 'استلمناها يوم ' + fmtDateDMY(p.received_date || (p.created_at || '').slice(0, 10)) + ' • متأجلة ليوم <b>' + fmtDateDMY(p.delivery_date) + '</b>' + (p.rescheduled_from ? ' • مؤجلة من يوم ' + fmtDateDMY(p.rescheduled_from) : '') + '</div></li>';
            }).join('') + '</ul>'
          : '<p class="muted">مفيش شحنات متأجلة مستنية. 🎉</p>') + '</div>';
      function nameList(arr) {
        if (!arr.length) return '—';
        var ns = names(arr);
        return esc(ns.join('، '));
      }
      var html = '<div class="card"><h3>📊 ' + esc(scopeTitle) + ' — ' + esc(label) + '</h3>' +
        '<div class="stat-grid">' +
        '<div class="stat"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">شحنة مستلمة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(sum(list)) + '</div><div class="lbl">جنيه إجمالي المبالغ</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">اتسلمت ✓</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(sum(delivered)) + '</div><div class="lbl">جنيه اتسلم</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">اترفضت ✗</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">اتأجلت</div></div>' +
        '<div class="stat amber"><div class="num">' + fmtInt(pending.length) + '</div><div class="lbl">معلقة ⏳</div></div>' +
        '</div>' +
        '<div class="report-section"><h3>📋 جدول الشحنات (' + list.length + ')</h3>' + reportTableHtml(tableRows) + '</div>' +
        '<div class="kv"><span>إجمالي المبلغ المستلم</span><b>' + fmt(sum(delivered)) + ' جنيه</b></div>' +
        (collected !== sum(delivered) ? '<div class="kv"><span>المسجّل كمتحصّل فعلًا</span><b>' + fmt(collected) + ' جنيه</b></div>' : '') +
        '<div class="report-section"><h3>✅ اللي اتسلموا (' + delivered.length + ')</h3><p>' + nameList(delivered) + '</p></div>' +
        '<div class="report-section"><h3>❌ اللي اترفضوا (' + rejected.length + ')</h3><p>' + nameList(rejected) + '</p>' +
        (Object.keys(byReason).length ? Object.keys(byReason).map(function (k) { return '<div class="kv"><span>' + esc(rejectionLabel(k, '')) + '</span><b>' + byReason[k] + ' شحنة</b></div>'; }).join('') : '') +
        '<div class="kv"><span>مرتجع للشركة</span><b>' + fmtInt(returnedBack.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>غير ذلك</span><b>' + fmtInt(closedOther.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>مفتوحة</span><b>' + fmtInt(rejected.length - returnedBack.length - closedOther.length) + ' شحنة</b></div></div>' +
        '<div class="report-section"><h3>❌ تقرير المرفوضات — مجمّع لكل عميل (' + rejected.length + ')</h3>' + rejectedClientTableHtml(rejected, sum) + '</div>' +
        '<div class="report-section"><h3>🕐 اللي اتأجلوا (' + rescheduled.length + ')</h3><p>' + nameList(rescheduled) + '</p></div>' +
        '<div class="report-section"><h3>⏳ اللي لسه معلقين (' + pending.length + ')</h3><p>' + nameList(pending) + '</p></div>' +
        '<div class="report-section"><h3>👥 لكل مندوب</h3>' +
        (perCourier.map(function (r) {
          return '<div class="kv"><span>👤 ' + esc(r.user.display_name) + (r.user.username ? ' (@' + esc(r.user.username) + ')' : '') + (r.user.code ? ' (كود: ' + esc(r.user.code) + ')' : '') + ' — استلم ' + r.received + ' • سلّم ' + r.delivered + ' (' + fmt(r.deliveredAmount) + ' جنيه) • اترفض ' + r.rejected + ' • مرتجع للشركة ' + r.returned + '</span><b>' + fmt(r.amount) + ' جنيه</b></div>';
        }).join('') || '<p class="muted">مفيش بيانات.</p>') + '</div>' + postponedHtml + '</div>';
      out.innerHTML = html;
      // جولة 13 — بند 80: الدوس على صف مؤجل يفتح تفاصيل الشحنة
      $$('#report2-output [data-postponed-open]').forEach(function (el) {
        el.addEventListener('click', function () { currentParcelId = el.dataset.postponedOpen; showScreen('parcel-detail'); });
      });
      lastReport2Html = html;
      lastReport2Text = scopeTitle + ' — ' + label + '\n' +
        'شحنة مستلمة: ' + list.length + ' بإجمالي ' + fmt(sum(list)) + ' جنيه\n' +
        'اتسلم: ' + delivered.length + ' (' + fmt(sum(delivered)) + ' جنيه) — ' + names(delivered).join('، ') + '\n' +
        'اترفض: ' + rejected.length + ' — ' + names(rejected).join('، ') + '\n' +
        'مرتجع للشركة: ' + returnedBack.length + ' — ' + names(returnedBack).join('، ') + '\n' +
        'تقرير المرفوضات (مجمّع لكل عميل):\n' + rejectedClientText(rejected) + '\n' +
        'اتأجل: ' + rescheduled.length + ' — ' + names(rescheduled).join('، ') + '\n' +
        'معلق: ' + pending.length + ' — ' + names(pending).join('، ') + '\n' +
        'إجمالي المبلغ المستلم: ' + fmt(sum(delivered)) + ' جنيه';
      var dl = $('#report2-download'); if (dl) dl.hidden = false;
    });
  }
  function renderReportTab() {
    var d = $('#report2-date'); if (d && !d.value) d.value = todayISO();
    var f = $('#report2-from'); if (f && !f.value) f.value = todayISO();
    var t = $('#report2-to'); if (t && !t.value) t.value = todayISO();
    renderReport2Scope(); // جولة 14 — بند 82: اختيار النطاق قبل عرض التقرير
    runReportTab();
  }

  /* ---------- تنزيل التقرير: PDF (طباعة) أو صورة — أوفلاين، من غير مكتبات ---------- */
  function downloadReportPDF() {
    var msg = $('#report2-dl-msg');
    if (!lastReport2Rows || !lastReport2Rows.length) { if (msg) { msg.textContent = 'اعرض التقرير الأول.'; msg.className = 'form-msg err'; } return; }
    var total = 0, delAmt = 0;
    lastReport2Rows.forEach(function (r) { total += r.amount; if (r.status.indexOf('تم التسليم') === 0 || r.status.indexOf('واتسلمت') !== -1) delAmt += r.amount; });
    var html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير مندوب</title>' +
      '<style>body{font-family:Tahoma,Arial,sans-serif;padding:24px;color:#111}h1{font-size:22px}h3{font-size:17px;margin:14px 0 4px}p{line-height:1.9;font-size:15px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border:1px solid #999;padding:6px 8px;text-align:right}th{background:#eee}.num{text-align:left;direction:ltr}.kv{display:flex;justify-content:space-between;border-bottom:1px dashed #999;padding:4px 0}</style></head><body>' +
      '<h1>📊 ' + esc(lastReport2Title || 'تقرير مندوب') + ' — ' + esc(lastReport2Label) + '</h1>' +
      '<p>عدد الشحنات: ' + lastReport2Rows.length + ' • إجمالي المبالغ: ' + fmt(total) + ' جنيه • اللي اتسلم: ' + fmt(delAmt) + ' جنيه</p>' +
      '<table><thead><tr><th>رقم الشحنة</th><th>اسم العميل</th><th>رقم التليفون</th><th class="num">المبلغ</th><th>الحالة</th></tr></thead><tbody>' +
      lastReport2Rows.map(function (r) {
        return '<tr><td>' + esc(r.awb ? r.awb : ('#' + r.n)) + '</td><td>' + esc(r.name) + '</td><td dir="ltr">' + esc(r.phone || '—') + '</td><td class="num">' + fmtInt(r.amount) + '</td><td>' + esc(r.status) + '</td></tr>';
      }).join('') + '</tbody></table></body></html>';
    var w = null;
    try { w = window.open('', '_blank'); } catch (e) { w = null; }
    if (w && w.document) {
      w.document.write(html); w.document.close();
      if (w.focus) w.focus();
      setTimeout(function () { try { w.print(); } catch (e) {} }, 300);
      if (msg) { msg.textContent = '✅ اتفتحت نافذة الطباعة — اختار "حفظ كـ PDF" وابعتها على واتساب.'; msg.className = 'form-msg ok'; }
    } else {
      if (msg) { msg.textContent = 'المتصفح منع فتح نافذة الطباعة — فعّل النوافذ المنبثقة وحاول تاني.'; msg.className = 'form-msg err'; }
    }
  }
  // صورة التقرير متقسّمة صفحات (جولة 9، بند 65): كل صورة ~30 شحنة
  // عشان الكلام يفضل مقروء لما تتبعت على واتساب، وكل صفحة فيها
  // عنوان التقرير والفترة ورقم الصفحة. التقرير الصغير (صفحة واحدة)
  // بينزل صورة واحدة زي زمان بالظبط.
  var REPORT_IMAGE_PAGE_ROWS = 30;
  function drawReportImagePage(pageRows, pageNum, totalPages, totals) {
    var canvas = document.createElement('canvas');
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) return null;
    var W = 1080, pad = 40, rowH = 48, titleH = 110, headH = 54;
    // الأعمدة من اليمين (RTL): رقم الشحنة | اسم العميل | التليفون | المبلغ | الحالة
    var cols = [
      { right: W - pad, w: 100, align: 'right' },
      { right: W - pad - 100, w: 270, align: 'right' },
      { right: W - pad - 370, w: 190, align: 'right' },
      { right: W - pad - 560, w: 120, align: 'left' },
      { right: W - pad - 680, w: 320, align: 'right' }
    ];
    function fitText(t, maxW) {
      t = String(t == null ? '' : t);
      if (ctx.measureText(t).width <= maxW) return t;
      while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
      return t + '…';
    }
    canvas.width = W; canvas.height = titleH + headH + pageRows.length * rowH + pad;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f766e'; ctx.fillRect(0, 0, W, 10);
    ctx.fillStyle = '#111111'; ctx.direction = 'rtl';
    ctx.font = 'bold 40px Tahoma, Arial'; ctx.textAlign = 'right';
    var title = (lastReport2Title || 'تقرير مندوب') + ' — ' + lastReport2Label;
    if (totalPages > 1) title += ' — صفحة ' + pageNum + ' من ' + totalPages;
    ctx.fillText(fitText(title, W - 2 * pad), W - pad, 64);
    ctx.font = '26px Tahoma, Arial';
    ctx.fillText('عدد الشحنات: ' + totals.totalRows + ' • إجمالي المبالغ: ' + fmt(totals.total) + ' جنيه • اللي اتسلم: ' + fmt(totals.delAmt) + ' جنيه', W - pad, 100);
    var hy = titleH;
    ctx.fillStyle = '#0f766e'; ctx.fillRect(pad, hy, W - 2 * pad, headH);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 26px Tahoma, Arial';
    var heads = ['رقم الشحنة', 'اسم العميل', 'رقم التليفون', 'المبلغ', 'الحالة'];
    cols.forEach(function (c, i) {
      ctx.textAlign = c.align;
      ctx.fillText(heads[i], c.align === 'left' ? c.right - c.w + 8 : c.right - 8, hy + 36);
    });
    ctx.font = '24px Tahoma, Arial';
    pageRows.forEach(function (r, i) {
      var y = titleH + headH + i * rowH;
      ctx.fillStyle = (i % 2 === 0) ? '#ffffff' : '#f2f7f7';
      ctx.fillRect(pad, y, W - 2 * pad, rowH);
      ctx.fillStyle = '#111111';
      var cells = [r.awb ? r.awb : ('#' + r.n), r.name, r.phone || '—', fmtInt(r.amount), r.status];
      cols.forEach(function (c, j) {
        var txt = fitText(cells[j], c.w - 16);
        ctx.textAlign = c.align;
        ctx.fillText(txt, c.align === 'left' ? c.right - c.w + 8 : c.right - 8, y + 32);
      });
      ctx.strokeStyle = '#d5dde3'; ctx.beginPath(); ctx.moveTo(pad, y + rowH); ctx.lineTo(W - pad, y + rowH); ctx.stroke();
    });
    return canvas;
  }
  function downloadReportImage() {
    var msg = $('#report2-dl-msg');
    if (!lastReport2Rows || !lastReport2Rows.length) { if (msg) { msg.textContent = 'اعرض التقرير الأول.'; msg.className = 'form-msg err'; } return; }
    var rows = lastReport2Rows;
    var total = 0, delAmt = 0;
    rows.forEach(function (r) { total += r.amount; if (r.status.indexOf('تم التسليم') === 0 || r.status.indexOf('واتسلمت') !== -1) delAmt += r.amount; });
    var totals = { totalRows: rows.length, total: total, delAmt: delAmt };
    var totalPages = Math.max(1, Math.ceil(rows.length / REPORT_IMAGE_PAGE_ROWS));
    var ok = 0;
    for (var i = 0; i < totalPages; i++) {
      var pageRows = rows.slice(i * REPORT_IMAGE_PAGE_ROWS, (i + 1) * REPORT_IMAGE_PAGE_ROWS);
      var canvas = drawReportImagePage(pageRows, i + 1, totalPages, totals);
      if (!canvas) {
        if (i === 0) { if (msg) { msg.textContent = 'تصدير الصورة مش مدعوم في المتصفح ده — جرّب من الموبايل.'; msg.className = 'form-msg err'; } }
        continue;
      }
      var url = '';
      try { url = canvas.toDataURL('image/png'); } catch (e) { url = ''; }
      if (!url) continue;
      var a = document.createElement('a');
      a.href = url;
      a.download = totalPages === 1 ? ('تقرير-مندوب-' + todayISO() + '.png') : ('تقرير-مندوب-' + todayISO() + '-صفحة-' + (i + 1) + '.png');
      document.body.appendChild(a); a.click(); a.remove();
      ok++;
    }
    if (!ok) { if (msg) { msg.textContent = 'مقدرتش أعمل الصورة — جرّب من الموبايل.'; msg.className = 'form-msg err'; } return; }
    if (msg) {
      msg.textContent = totalPages === 1 ? '✅ الصورة اتنزّلت — ابعتها على واتساب.' : '✅ نزلت ' + totalPages + ' صور (كل صورة ' + REPORT_IMAGE_PAGE_ROWS + ' شحنة) — ابعتهم على واتساب.';
      msg.className = 'form-msg ok';
    }
  }

  /* ---------- تنبيه آخر اليوم + نسخة احتياطية (الرئيسية) ---------- */
  function getReminderOn() {
    return dbGet('settings', 'reminder_on').then(function (rec) { return !!(rec && rec.value === '1'); });
  }
  function setReminderOn(on) {
    return dbPut('settings', { id: 'reminder_on', key: 'reminder_on', value: on ? '1' : '0', updated_at: new Date().toISOString() });
  }
  function todaysPendingCount() {
    if (!currentUser) return Promise.resolve(0);
    return Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var mine = visibleParcels(currentUser, all[0], all[1]);
      var today = todayISO();
      return mine.filter(function (p) { return (parcelDisplayStatus(p, today) === 'pending' || p.status === 'assigned') && parcelDay(p) === today; }).length;
    });
  }
  /* ---------- جولة 14 — بند 84: الجرس بقى عدّاد إشعارات غير مقروءة ----------
     قبل كده كان بيعدّ الشحنات المعلقة بس؛ دلوقتي بيعدّ كل الإشعارات
     اللي لسه متقرتش (حسابات مستنية، محاولات دخول، معلّق، مزامنة).
     عدد المعلّق نفسه لسه باين في الرئيسية (خانة "معلقة ⏳" والسطر الأحمر). */
  function updateReminderBell() {
    if (!currentUser) return Promise.resolve();
    return unreadNotifCount().then(function (n) {
      var bell = $('#reminder-bell'), c = $('#reminder-count');
      if (bell) bell.setAttribute('aria-label', n ? ('الإشعارات — عندك ' + n + ' إشعار غير مقروء') : 'الإشعارات');
      if (c) { c.textContent = fmtInt(n); c.hidden = !n; }
    });
  }
  function checkEndOfDayReminder() {
    if (!currentUser) return;
    if (typeof Notification === 'undefined') return;
    getReminderOn().then(function (on) {
      if (!on || Notification.permission !== 'granted') return;
      var now = new Date();
      if (now.getHours() < 18) return;
      var today = todayISO();
      dbGet('settings', 'reminder_last').then(function (rec) {
        if (rec && rec.value === today) return;
        todaysPendingCount().then(function (n) {
          if (!n) return;
          try { new Notification('مندوب — لسه عندك شحنات معلقة', { body: 'لسه معلّق ' + n + ' شحنة النهاردة — خلّصهم قبل ما اليوم يخلص.', tag: 'mandoub-eod' }); } catch (e) {}
          dbPut('settings', { id: 'reminder_last', key: 'reminder_last', value: today, updated_at: new Date().toISOString() });
        });
      });
    });
  }
  /* ---------- جولة 14 — بند 84: الإشعارات ----------
     مش رسايل خارجية — بتتولد من داتا التطبيق نفسه:
     حسابات جديدة مستنية تفعيل + محاولات دخول (سجل متزامن) +
     شحنات معلقة النهاردة + حالة المزامنة.
     الرؤية حسب الشجرة: الأدمن يشوف اللي تحته، والمندوب يشوف حاجته بس.
     المقروء بيتسجل محليًا بس (settings id = 'notif_read_<userId>') — مش بيتزامن. */
  function fmtTimeHM(iso) {
    var s = String(iso || '');
    return s.length >= 16 ? s.slice(11, 16) : '';
  }
  function notifTimeLabel(iso) {
    var s = String(iso || '');
    if (!s) return '';
    var d = s.slice(0, 10);
    var t = fmtTimeHM(s);
    return d === todayISO() ? ('النهاردة ' + t) : (fmtDateDMY(d) + (t ? ' ' + t : ''));
  }
  function buildNotifications() {
    if (!currentUser) return Promise.resolve([]);
    var me = currentUser;
    return Promise.all([dbGetAll('users'), dbGetAll('login_events'), dbGetAll('outbox')]).then(function (all) {
      var users = all[0], events = all[1], outbox = all[2];
      var ids = visibleUserIds(me, users);
      var list = [];
      var isAdm = isAdmin(me);
      // حسابات جديدة مستنية التفعيل — للأدمن بس
      if (isAdm) {
        users.forEach(function (u) {
          if (u.active === false) {
            list.push({ key: 'pu:' + u.id, icon: '👤', title: 'حساب جديد مستني التفعيل', body: (u.display_name || u.username || '') + ' (@' + (u.username || '') + ') عمل حساب — دوس عشان تفعّله.', time: u.created_at || '', target: 'users', sort: u.created_at || '' });
          }
        });
      }
      // محاولات الدخول — أحدث 20 من اللي ظاهرين لي (من غير دخولي الناجح أنا)
      var mine = events.filter(function (e) {
        if (e.user_id && ids.indexOf(e.user_id) === -1) return false;
        if (!e.user_id && !isAdm) return false;
        if (e.success && e.user_id === me.id) return false;
        return true;
      });
      mine.sort(function (a, b) { return String(b.attempted_at || '').localeCompare(String(a.attempted_at || '')); });
      mine.slice(0, 20).forEach(function (e) {
        var who = e.username || '؟';
        var u = null; users.forEach(function (x) { if (x.id === e.user_id) u = x; });
        var name = u ? (u.display_name || u.username || who) : who;
        list.push({
          key: 'le:' + e.id,
          icon: e.success ? '✅' : '⚠️',
          title: e.success ? 'دخول ناجح' : 'محاولة دخول فاشلة',
          body: name + (e.success ? ' دخل من حسابه.' : ' — ' + (LOGIN_EVENT_REASONS[e.reason] || 'فشلت') + '.'),
          time: e.attempted_at || '', target: isAdm ? 'users' : '', sort: e.attempted_at || ''
        });
      });
      // شحنات معلقة النهاردة — من نفس عدّاد "شحناتي" (ظاهرة لي بس)
      return todaysPendingCount().then(function (n) {
        if (n) list.push({ key: 'pend:' + todayISO(), icon: '⏳', title: 'شحنات معلقة النهاردة', body: 'لسه معلّق ' + n + ' شحنة — خلّصهم قبل ما اليوم يخلص.', time: new Date().toISOString(), target: 'my-parcels', sort: new Date().toISOString() });
        // المزامنة: سجلات مستنية + آخر خطأ — بس لو السحابة متوصلة أصلًا
        // (في الوضع المحلي من غير Supabase الـ outbox بيستنى على طول،
        // فالإشعار هنا كان هيزنّ على الفاضي).
        var realPendingSync = realOutboxCount(outbox);
        if (supabaseConfigured() && realPendingSync) list.push({ key: 'sync:pending', icon: '☁️', title: 'سجلات بانتظار المزامنة', body: realPendingSync + ' سجل لسه متزامنش — هيترفع لوحده لما النت يشتغل.', time: new Date().toISOString(), target: 'settings', sort: new Date().toISOString() });
        if (lastSyncError) list.push({ key: 'sync:error', icon: '⚠️', title: 'المزامنة فشلت', body: String(lastSyncError).slice(0, 120), time: new Date().toISOString(), target: 'settings', sort: new Date().toISOString() });
        list.sort(function (a, b) { return String(b.sort || '').localeCompare(String(a.sort || '')); });
        return list;
      });
    });
  }
  // المقروء بيتسجل محليًا بس (settings id = 'notif_read_<userId>') —
  // مش بيتزامن، ولكل مستخدم سجله هو (عشان الأدمن لما يقرا إشعار
  // على موبايل مشترك، ميتعلّمش مقروء عند المندوب).
  function notifReadId() { return 'notif_read_' + (currentUser ? currentUser.id : 'anon'); }
  function getNotifRead() {
    return dbGet('settings', notifReadId()).then(function (rec) {
      try { var v = rec && rec.value ? JSON.parse(rec.value) : []; return Array.isArray(v) ? v : []; } catch (e) { return []; }
    });
  }
  function markNotifsRead(keys) {
    if (!keys || !keys.length) return Promise.resolve();
    return getNotifRead().then(function (read) {
      var set = {};
      read.forEach(function (k) { set[k] = true; });
      keys.forEach(function (k) { set[k] = true; });
      // dbPut مباشرة — مش saveRecord — عشان ميدخلش الـ outbox
      // (مقروء/مش مقروء حالة محلية على موبايلي بس).
      var rid = notifReadId();
      return dbPut('settings', { id: rid, key: rid, value: JSON.stringify(Object.keys(set)), updated_at: new Date().toISOString() });
    });
  }
  function unreadNotifCount() {
    if (!currentUser) return Promise.resolve(0);
    return Promise.all([buildNotifications(), getNotifRead()]).then(function (all) {
      var read = {};
      all[1].forEach(function (k) { read[k] = true; });
      return all[0].filter(function (n) { return !read[n.key]; }).length;
    });
  }
  function renderNotifications() {
    if (!currentUser) return;
    var ul = $('#notifications-list');
    var empty = $('#notifications-empty');
    buildNotifications().then(function (list) {
      if (ul) {
        ul.innerHTML = list.map(function (n) {
          return '<li class="notif-row" data-notif-target="' + (n.target || '') + '" data-notif-key="' + esc(n.key) + '" style="cursor:pointer">' +
            '<div class="title">' + n.icon + ' ' + esc(n.title) + '</div>' +
            '<div class="meta">' + esc(n.body) + '</div>' +
            (n.time ? '<div class="meta">' + esc(notifTimeLabel(n.time)) + '</div>' : '') + '</li>';
        }).join('');
      }
      if (empty) empty.style.display = list.length ? 'none' : '';
      // فتح الشاشة يعلّم كل المعروض مقروء — والجرس يتصفّر
      var keys = list.map(function (n) { return n.key; });
      markNotifsRead(keys).then(function () { updateReminderBell(); });
      $$('#notifications-list [data-notif-key]').forEach(function (li) {
        li.addEventListener('click', function () {
          var t = li.dataset.notifTarget;
          if (t) showScreen(t);
        });
      });
    });
  }
  function buildBackupData() {
    return Promise.all(STORES.map(function (s) { return dbGetAll(s); })).then(function (all) {
      var out = { app: 'مندوب', version: 1, exported_at: new Date().toISOString(), stores: {} };
      STORES.forEach(function (s, i) { out.stores[s] = all[i]; });
      return out;
    });
  }
  function downloadBackup() {
    return buildBackupData().then(function (data) {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = null;
      try { url = (window.URL && URL.createObjectURL) ? URL.createObjectURL(blob) : null; } catch (e) { url = null; }
      if (!url) { alert('التنزيل مش مدعوم في المتصفح ده — جرّب من الموبايل.'); return false; }
      var a = document.createElement('a');
      a.href = url; a.download = 'mandoub-backup-' + todayISO() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
      return true;
    });
  }

  /* التحقق من الحقول الإجباري (اللي عليها نجمة): الفورم ميتسجّلش
     إلا لما كلها تتملى — واللي ناقص بيتعلّم بالأحمر وبيتقال اسمه. */
  function fieldLabelText(input) {
    var lb = input.id ? document.querySelector('label[for="' + input.id + '"]') : null;
    if (lb) return lb.textContent.replace(/\*/g, '').trim();
    return input.name || input.id || 'خانة';
  }
  function validateRequiredFields(form, msgEl) {
    var missing = [];
    form.querySelectorAll('[required]').forEach(function (el) {
      var v = (el.value || '').trim();
      var bad = !v;
      if (!bad && el.type === 'number') bad = isNaN(parseFloat(v));
      el.classList.toggle('field-err', bad);
      if (bad) missing.push({ el: el, label: fieldLabelText(el) });
    });
    if (missing.length) {
      if (msgEl) { msgEl.textContent = 'املا الحاجات دي الأول: ' + missing.map(function (m) { return m.label; }).join('، '); msgEl.className = 'form-msg err'; }
      var first = missing[0].el;
      if (first.scrollIntoView) { try { first.scrollIntoView({ block: 'center' }); } catch (e) {} }
      if (first.focus) first.focus();
      return false;
    }
    if (msgEl) { msgEl.textContent = ''; msgEl.className = 'form-msg'; }
    return true;
  }

  /* نجمة حمرا جنب الحقول الإجباري — بتتضاف تلقائي لأي label مربوط بحقل required */
  function markRequiredStars() {
    $$('label[for]').forEach(function (lb) {
      var el = document.getElementById(lb.getAttribute('for'));
      if (el && el.required && !lb.querySelector('.req-star')) {
        var sp = document.createElement('span');
        sp.className = 'req-star'; sp.textContent = ' *';
        lb.appendChild(sp);
      }
    });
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
    // جولة 15 — بند 1: الرجوع لشاشة التسجيل من برّه بيرجّع الفورم —
    // شاشة التأكيد بتظهر بس بعد تسجيل ناجح في نفس الزيارة.
    if (name === 'register' && currentScreen !== 'register') resetRegisterView();
    // الأدمن مشرف بس: شاشات التوصيل والمركبة والتكاليف مش بتاعته.
    // بس "تسجيل طرد جديد" مسموحة له — هو اللي بيستلم الشحنات من الشركة
    // ويسجّلها بنفسه وبعدين يوزّعها على المناديب (دي شغلته مش توصيل).
    if (currentUser && isAdmin(currentUser) &&
        ['costs', 'trip', 'fuel', 'expenses', 'vehicle', 'scan'].indexOf(name) !== -1) {
      name = 'home';
    }
    // من غير دخول: الصفحة الرئيسية والتسجيل وإنشاء الحساب بس
    if (!currentUser && ['home', 'shipments', 'pending', 'costs', 'edit-ui', 'parcels', 'parcel-add', 'parcel-detail', 'scan', 'assign', 'users', 'user-add', 'trip', 'fuel', 'expenses', 'vehicle', 'reports', 'settings', 'my-parcels', 'account', 'admin', 'trip-order', 'report', 'customers', 'customer-report', 'customer-edit', 'rejected', 'notifications'].indexOf(name) !== -1) {
      name = 'landing';
    }
    currentScreen = name;
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.dataset.screen === name); });
    $$('.bottom-nav button').forEach(function (b) { b.classList.toggle('active', b.dataset.goto === name); });
    var nav = $('.bottom-nav');
    if (nav) nav.style.display = (currentUser && ['landing', 'login', 'register'].indexOf(name) === -1) ? '' : 'none';
    var navAdmin = $('#nav-admin');
    if (navAdmin) navAdmin.hidden = !(currentUser && isAdmin(currentUser));
    var gearBtnTop = $('#gear-btn'); if (gearBtnTop) gearBtnTop.hidden = !currentUser;
    var gearMenuTop = $('#gear-menu'); if (gearMenuTop) gearMenuTop.hidden = true;
    // تاب admin للأدمن بس — غيره بيرجع للرئيسية
    if (name === 'admin' && !(currentUser && isAdmin(currentUser))) name = 'home';
    window.scrollTo(0, 0);
    stopScan();
    if (name === 'home') renderDashboard();
    if (name === 'notifications') renderNotifications();
    if (name === 'my-parcels') renderMyParcels();
    if (name === 'trip-order') { initTripBox(); renderManualTrip(); }
    if (name === 'report') renderReportTab();
    if (name === 'customers') renderCustomers();
    if (name === 'rejected') renderRejected();
    if (name === 'customer-report') showCustomerReport();
    if (name === 'customer-edit') renderCustomerEdit();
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
    markRequiredStars();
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
    users: ['id', 'username', 'display_name', 'password_hash', 'role', 'parent_id', 'phone', 'vehicle_type', 'active', 'suspended', 'created_at', 'code'],
    parcels: ['id', 'awb', 'recipient_name', 'recipient_phone', 'address', 'landmark', 'district', 'governorate', 'village', 'village_custom', 'lat', 'lng', 'parcel_value', 'cod_amount', 'total_amount', 'fee', 'status', 'failure_reason', 'rejection_reason', 'rejection_custom', 'rejection_outcome', 'rejection_outcome_note', 'delivery_date', 'received_date', 'rescheduled_from', 'assigned_to', 'handed_to', 'created_by', 'created_at', 'updated_at'],
    assignments: ['id', 'parcel_id', 'from_user_id', 'to_user_id', 'assigned_at'],
    events: ['id', 'parcel_id', 'user_id', 'status', 'failure_reason', 'rejection_reason', 'rejection_custom', 'cod_collected', 'note', 'photo_data', 'lat', 'lng', 'event_at', 'synced_at'],
    expenses: ['id', 'user_id', 'category', 'amount', 'note', 'receipt_photo', 'expense_date', 'created_at'],
    fuel: ['id', 'user_id', 'litres', 'amount', 'price_per_litre', 'odometer_km', 'fuel_type', 'logged_at'],
    trips: ['id', 'user_id', 'vehicle_type', 'started_at', 'ended_at', 'distance_km', 'distance_source', 'odometer_start', 'odometer_end', 'created_at'],
    vehicle_settings: ['user_id', 'vehicle_type', 'fuel_type', 'fuel_price_per_litre', 'km_per_litre', 'purchase_price', 'resale_value', 'lifetime_km', 'monthly_depreciation', 'fee_per_parcel', 'updated_at'],
    customers: ['id', 'name', 'phone', 'address', 'addresses', 'district', 'village', 'village_custom', 'governorate', 'created_by', 'created_at', 'updated_at'],
    app_settings: ['key', 'value', 'updated_at'],
    // جولة 14 — بند 84: سجل محاولات الدخول (من غير كلمات سر أبدًا) —
    // username اللي اتحاول بيه، وuser_id لو الحساب موجود، وناجحة ولا فاشلة وليه.
    login_events: ['id', 'username', 'user_id', 'success', 'reason', 'attempted_at', 'created_at', 'updated_at']
  };
  // أسماء الجداول في السحابة لما تختلف عن اسم المخزن المحلي:
  // events → delivery_events ، fuel → fuel_logs
  var SUPA_TABLE = { events: 'delivery_events', fuel: 'fuel_logs' };
  function supaTableName(table) { return SUPA_TABLE[table] || table; }
  // delivery_events هو اسم الجدول في السحابة، و events هو اسم المخزن المحلي
  /* جولة 13 — بند 81: أعمدة التاريخ/الوقت في كل الجداول — أي قيمة
     "" فيها لازم تتبعت null (Postgres بيرفض "" في عمود date —
     خطأ 22007 وبيوقّف المزامنة). التنظيف هنا وقت الإرسال، فالسجلات
     الواقفة أصلًا في الـ outbox بتتصلح من غير ما تتمسح. */
  var SYNC_DATE_COLS = ['delivery_date', 'received_date', 'rescheduled_from', 'expense_date', 'created_at', 'updated_at', 'assigned_at', 'event_at', 'synced_at', 'logged_at', 'started_at', 'ended_at', 'attempted_at'];
  function sanitizeForSync(table, record) {
    if (table === 'app_settings') {
      return { key: record.key || 'ui_text', value: record.value || '', updated_at: record.updated_at };
    }
    var supaTable = supaTableName(table);
    var cols = SYNC_COLUMNS[supaTable] || SYNC_COLUMNS[table];
    if (!cols) return null;
    var out = {};
    cols.forEach(function (c) { if (record[c] !== undefined) out[c] = (SYNC_DATE_COLS.indexOf(c) !== -1 && record[c] === '') ? null : record[c]; });
    // vehicle_settings مفتاحها user_id مش id المحلي
    if (table === 'vehicle_settings' && !out.user_id && record.user_id) out.user_id = record.user_id;
    return out;
  }
  /* جولة 13 — بند 81: شفاء محلي لقيم "" قديمة في حقول التاريخ —
     سجلات اتخزنت قبل الإصلاح (مثلاً rescheduled_from: "" من تراجع
     مؤجلة) تتنضف لـ null عند الفتح، عشان متتبعتش فاضية تاني.
     (الـ outbox نفسه بيفضّل يعيد المحاولة — syncOutbox مبيحذفش
     اللي فشل، فبعد الإصلاح السجلات الواقفة بتتبعت لوحدها.) */
  var EMPTY_DATE_STORES = { parcels: ['delivery_date', 'received_date', 'rescheduled_from'], expenses: ['expense_date'] };
  function normalizeEmptyDates() {
    Object.keys(EMPTY_DATE_STORES).forEach(function (store) {
      dbGetAll(store).then(function (rows) {
        rows.forEach(function (r) {
          var dirty = false;
          EMPTY_DATE_STORES[store].forEach(function (f) { if (r[f] === '') { r[f] = null; dirty = true; } });
          if (dirty) { r.updated_at = new Date().toISOString(); saveRecord(store, r); }
        });
      });
    });
  }
  /* الشارة (جولة 15 — بند 4): offline لو مش متوصل على السحابة
     أو النت فاصل — غير كده حالة مش رقم خام: "🟢 كله متزامن" أو
     "🟡 N حاجات مستنية نت"، والعدد بيعدّ بيانات المستخدم الحقيقية
     بس (realOutboxCount — من غير سجلات نظام/بذرة/أدمن تلقائي). */
  function updateSyncBadge() {
    var badge = $('#sync-status');
    if (!badge) return Promise.resolve();
    return dbGetAll('outbox').then(function (items) {
      var pending = realOutboxCount(items);
      var configured = supabaseConfigured();
      if (!configured || !navigator.onLine) {
        badge.textContent = 'offline';
        badge.dataset.state = 'offline';
      } else {
        badge.textContent = pending ? ('🟡 ' + fmtInt(pending) + ' حاجات مستنية نت') : '🟢 كله متزامن';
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
  // بند 73: آخر خطأ مزامنة — بيتعرض في التنبيه وفي بطاقة الإعدادات
  // عشان فشل الرفع ميبقاش "0 من 7" من غير سبب يتقال.
  var lastSyncError = '';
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
        if (!items.length) { if (!silent) alert('مفيش حاجة بانتظار المزامنة — كل حاجة متزامنة.'); return true; }
        var chain = Promise.resolve(0);
        var firstErr = '';
        items.forEach(function (item) {
          chain = chain.then(function (done) {
            // حوّل السجل المحلي لأعمدة Supabase بس: الحقول المحلية
            // الزيادة (مثل _route_order و updated_at) ملهاش أعمدة
            // في السحابة ولو اتبعتت الـ upsert هيفشل.
            var rec = sanitizeForSync(item.table, item.record);
            if (!rec && item.op !== 'delete') return done; // سجل محلي بس — متزامنش
            var supaTable = supaTableName(item.table);
            var p;
            if (item.op === 'delete') {
              // أمر مسح: امسح الصف من السحابة بالـ id
              p = supabaseClient.from(supaTable).delete().eq('id', item.record.id);
            } else {
              p = supabaseClient.from(supaTable).upsert(rec);
            }
            return p.then(function (res) {
              if (!res.error) return dbDelete('outbox', item.id).then(function () { return done + 1; });
              // بند 73: احتفظ بأول خطأ — الرسالة الفنية (مثلاً
              // duplicate key أو foreign key) هي اللي بتقول ليه
              // الرفع فشل، فبتتقال للمستخدم بدل "0 من 7" ساكتة.
              if (!firstErr) firstErr = (res.error && (res.error.code ? res.error.code + ': ' : '') + (res.error.message || 'خطأ من السحابة')) || 'خطأ من السحابة';
              return done;
            }).catch(function (e) {
              if (!firstErr) firstErr = (e && e.message) || 'تعذّر الاتصال بالسحابة';
              return done;
            });
          });
        });
        return chain.then(function (done) {
          updateSyncBadge();
          if (done === items.length) lastSyncError = '';
          else if (firstErr) lastSyncError = firstErr;
          if (!silent) alert('اتزامن ' + done + ' من ' + items.length + ' سجل.' + (done < items.length ? (firstErr ? ' خطأ: ' + firstErr + '.' : '') + ' اللي فشل هيفضل في قائمة الانتظار وتتحاول تاني.' : ''));
          return done === items.length;
        });
      });
    });
  }
  /* ---------- السحب من السحابة (pull sync — جولة 9، بند 63) ----------
     التطبيق كان بيرفع بس (outbox)؛ موبايل جديد بنفس الحساب مكنش
     بيلاقي حاجة. السحب بينزّل السجلات الظاهرة للمستخدم (نفس قواعد
     الشجرة: شغله وشغل اللي تحته، والأدمن الكل) ويدمجها محليًا:
     - آخر تعديل يكسب حسب تاريخ السجل (updated_at أو ما يقابله).
     - المسح من جهاز تاني بيوصل: اللي مش موجود على السيرفر بيتمسح
       محليًا — بس لو السحب نجح ورجّع رد سليم؛ لو فشل أو رجّع فاضي
       ومحليًا فيه بيانات، المقارنة بتتخطى خالص. واللي ليه أمر معلّق
       في الـ outbox مبيتمسحش أبدًا.
     - الحقول المحلية بس (is_demo و _route_order) بتفضل زي ما هي
       لما نسخة السيرفر الأحدث تغطّي السجل المحلي.
     - الترتيب: الرفع الأول وبعدين السحب — عشان تعديلاتك ومسحك
       المحلي يوصل السيرفر الأول، والسحب ميجيش يرجّع حاجة اتمسحت.
     - السحب التلقائي مرة واحدة بس في الجلسة (دخول / فتح / رجوع
       النت)؛ والزرار اليدوي في الإعدادات يسحب في أي وقت. */
  var pullDoneThisSession = false;
  var pullInFlight = false;
  var PULL_PAGE = 1000;
  function ensureSupabaseClient() {
    return loadSupabaseLib().then(function (lib) {
      if (!lib) return null;
      if (!supabaseClient) supabaseClient = lib.createClient(window.DELIVERY_CONFIG.supabaseUrl, window.DELIVERY_CONFIG.supabaseAnonKey);
      return supabaseClient;
    });
  }
  function rowTs(row) {
    if (!row) return '';
    return String(row.updated_at || row.created_at || row.event_at || row.assigned_at || row.logged_at || row.started_at || '');
  }
  function fetchSupaAll(client, supaTable, orderCol) {
    var all = [];
    function page(from) {
      return client.from(supaTable).select('*').order(orderCol, { ascending: true }).range(from, from + PULL_PAGE - 1).then(function (res) {
        if (res.error || !Array.isArray(res.data)) return { ok: false, rows: [] };
        all = all.concat(res.data);
        if (res.data.length < PULL_PAGE) return { ok: true, rows: all };
        return page(from + PULL_PAGE);
      }).catch(function () { return { ok: false, rows: [] }; });
    }
    return page(0);
  }
  // تعريف كل مخزن بيتسحب: المخزن المحلي، جدول السحابة، عمود
  // الترتيب للصفحات. مخزن settings فيه نوعين: vehicle_* و ui_text.
  var PULL_DEFS = [
    { store: 'users', supa: 'users', order: 'id' },
    { store: 'parcels', supa: 'parcels', order: 'id' },
    { store: 'assignments', supa: 'assignments', order: 'id' },
    { store: 'events', supa: 'delivery_events', order: 'id' },
    { store: 'expenses', supa: 'expenses', order: 'id' },
    { store: 'fuel', supa: 'fuel_logs', order: 'id' },
    { store: 'trips', supa: 'trips', order: 'id' },
    { store: 'customers', supa: 'customers', order: 'id' },
    { store: 'login_events', supa: 'login_events', order: 'attempted_at' }, // جولة 14 — بند 84: محاولات الدخول
    { store: 'settings', supa: 'vehicle_settings', order: 'user_id', kind: 'vehicle' },
    { store: 'settings', supa: 'app_settings', order: 'key', kind: 'app' }
  ];
  function pullLocalId(def, row) {
    if (def.kind === 'vehicle') return 'vehicle_' + row.user_id;
    if (def.kind === 'app') return row.key;
    return row.id;
  }
  function pullToLocal(def, row) {
    if (def.kind === 'vehicle') { var v = Object.assign({}, row); v.id = 'vehicle_' + row.user_id; return v; }
    if (def.kind === 'app') return { id: row.key, key: row.key, value: row.value, updated_at: row.updated_at };
    return Object.assign({}, row);
  }
  function pullOutboxTable(def) {
    if (def.kind === 'vehicle') return 'vehicle_settings';
    if (def.kind === 'app') return 'app_settings';
    return def.store;
  }
  function pullOutboxKey(def, record) {
    if (def.kind === 'vehicle') return 'vehicle_' + record.user_id;
    if (def.kind === 'app') return record.key;
    return record.id;
  }
  // في مخزن settings فيه سجلات محلية بس (reminder_on و areas_*)
  // ملهاش سحابة — المقارنة متمسحش غير النوع المتزامن بس.
  function pullIsSyncedKind(def, localRow) {
    if (def.store !== 'settings') return true;
    if (def.kind === 'vehicle') return String(localRow.id || '').indexOf('vehicle_') === 0;
    if (def.kind === 'app') return localRow.id === 'ui_text';
    return false;
  }
  function pullFilterRows(def, rows, ctx) {
    if (def.store === 'users') return rows; // الشجرة محتاجة كل المستخدمين؛ العرض بيتفلتر وقت الرسم
    if (def.store === 'parcels') return visibleParcels(ctx.me, ctx.users, rows);
    if (def.store === 'assignments') return rows.filter(function (r) { return ctx.visIds.indexOf(r.from_user_id) !== -1 || ctx.visIds.indexOf(r.to_user_id) !== -1; });
    if (def.store === 'customers') return rows.filter(function (r) { return ctx.visIds.indexOf(r.created_by) !== -1; });
    // جولة 14 — بند 84: محاولات الدخول — كل واحد يشوف محاولاته ومحاولات
    // اللي تحته؛ ومحاولة باسم مش موجود (user_id فاضي) يشوفها الأدمن بس.
    if (def.store === 'login_events') return rows.filter(function (r) { if (!r.user_id) return isAdmin(ctx.me); return ctx.visIds.indexOf(r.user_id) !== -1; });
    if (def.kind === 'vehicle') return rows.filter(function (r) { return ctx.visIds.indexOf(r.user_id) !== -1; });
    if (def.kind === 'app') return rows;
    return rows.filter(function (r) { return ctx.visIds.indexOf(r.user_id) !== -1; }); // events, expenses, fuel, trips
  }
  function pullOneStore(client, def, ctx) {
    return fetchSupaAll(client, def.supa, def.order).then(function (res) {
      if (!res.ok) return { ok: false, added: 0, updated: 0, removed: 0 };
      var visible = pullFilterRows(def, res.rows, ctx);
      var remoteKeys = {};
      visible.forEach(function (r) { remoteKeys[String(pullLocalId(def, r))] = true; });
      var chain = Promise.resolve({ added: 0, updated: 0 });
      visible.forEach(function (r) {
        chain = chain.then(function (acc) {
          var lid = pullLocalId(def, r);
          return dbGet(def.store, lid).then(function (local) {
            // جولة 13 — بند 76: شحنة قديمة جاية من السحابة وحالتها
            // 'returned' بتتطبيع محليًا لمرفوضة مقفولة (من غير ما
            // ترجع تظهر كحالة مستقلة).
            var incoming = def.store === 'parcels' ? normalizeParcelRecord(pullToLocal(def, r)) : pullToLocal(def, r);
            if (!local) return dbPut(def.store, incoming).then(function () { acc.added++; return acc; });
            if (rowTs(r) > rowTs(local)) {
              var merged = incoming;
              if (local.is_demo) merged.is_demo = true; // علامة محلية بس — بتفضل
              if (local._route_order !== undefined) merged._route_order = local._route_order;
              return dbPut(def.store, merged).then(function () { acc.updated++; return acc; });
            }
            return acc;
          });
        });
      });
      return chain.then(function (acc) {
        // المقارنة (مسح اللي مش موجود على السيرفر): بس لو السحب نجح.
        // ولو السيرفر رجّع صفر ومحليًا فيه بيانات — حالة مشبوهة
        // (مشروع غلط / رد فاضي) فبنخطّي المقارنة خالص ونخلّي كل حاجة.
        return dbGetAll(def.store).then(function (locals) {
          var syncedKind = locals.filter(function (l) { return pullIsSyncedKind(def, l); });
          if (!visible.length && syncedKind.length) return { ok: true, added: acc.added, updated: acc.updated, removed: 0 };
          return dbGetAll('outbox').then(function (items) {
            var pending = {};
            items.forEach(function (it) {
              if (it.table === pullOutboxTable(def)) pending[String(pullOutboxKey(def, it.record))] = true;
            });
            var delChain = Promise.resolve(0);
            syncedKind.forEach(function (l) {
              if (!remoteKeys[String(l.id)] && !pending[String(l.id)]) {
                delChain = delChain.then(function (n) { return dbDelete(def.store, l.id).then(function () { return n + 1; }); });
              }
            });
            return delChain.then(function (removed) { return { ok: true, added: acc.added, updated: acc.updated, removed: removed }; });
          });
        });
      });
    });
  }
  /* ---------- بند 73: تبنّي id المستخدم البعيد عند تعارض الاسم ----------
     المشكلة: لو بيانات الموبايل اتمسحت (أو اتثبّت من جديد) بيتعمل
     حساب أدمن ESLAM جديد بـ id مختلف، والـ upsert بتاعه بيفشل على
     السحابة (username مكرر — unique)، وكل الـ upserts اللي بتشاور
     على الـ id الجديد بتفشل (foreign key) — فالمزامنة كلها بتقف
     "0 من N" من غير سبب ظاهر. الحل: في السحب، بعد ما ينزّل جدول
     المستخدمين، لو فيه مستخدم محلي بنفس اسم مستخدم بعيد بس id
     مختلف، ولسه متزامنش (ليه upsert معلّق في الـ outbox)، اعتمد
     الـ id البعيد وحوّل كل الإشارات المحلية ليه (شحنات، أحداث،
     عملاء، تعيينات، مصاريف، بنزين، رحلات، إعدادات مركبة، والـ
     outbox نفسه)، وامسح السجل المحلي المكرر. ده بيصلّح الفشل
     الكامل من جذره — الرفع اللي بعده بينجح. */
  var USER_REF_FIELDS = {
    parcels: ['created_by', 'assigned_to', 'handed_to'],
    events: ['user_id'],
    assignments: ['from_user_id', 'to_user_id'],
    customers: ['created_by'],
    expenses: ['user_id'],
    fuel: ['user_id'],
    trips: ['user_id'],
    login_events: ['user_id'] // جولة 14 — بند 84: محاولات الدخول بتتبع صاحبها لو اتبنى id جديد
  };
  function adoptOneUserId(oldId, newId) {
    oldId = String(oldId); newId = String(newId);
    function rewriteRec(rec, fields) {
      var changed = false;
      fields.forEach(function (f) { if (rec[f] != null && String(rec[f]) === oldId) { rec[f] = newId; changed = true; } });
      return changed;
    }
    var chain = Promise.resolve();
    Object.keys(USER_REF_FIELDS).forEach(function (store) {
      chain = chain.then(function () {
        return dbGetAll(store).then(function (rows) {
          var w = Promise.resolve();
          rows.forEach(function (r) { if (rewriteRec(r, USER_REF_FIELDS[store])) w = w.then(function () { return dbPut(store, r); }); });
          return w;
        });
      });
    });
    // إعدادات المركبة والمناطق: مفاتيحها فيها الـ id (vehicle_<id> / areas_<id>)
    chain = chain.then(function () {
      return dbGetAll('settings').then(function (rows) {
        var w = Promise.resolve();
        rows.forEach(function (r) {
          var sid = String(r.id || '');
          if (sid === 'vehicle_' + oldId || sid === 'areas_' + oldId) {
            var nr = Object.assign({}, r, { id: (sid.indexOf('vehicle_') === 0 ? 'vehicle_' : 'areas_') + newId });
            if (nr.user_id != null && String(nr.user_id) === oldId) nr.user_id = newId;
            w = w.then(function () { return dbDelete('settings', r.id).then(function () { return dbPut('settings', nr); }); });
          } else if (r.user_id != null && String(r.user_id) === oldId) {
            r.user_id = newId;
            w = w.then(function () { return dbPut('settings', r); });
          }
        });
        return w;
      });
    });
    // الـ outbox: أعد كتابة الإشارات في الـ upserts المعلّقة،
    // وامسح الـ upsert بتاع المستخدم المكرر نفسه.
    chain = chain.then(function () {
      return dbGetAll('outbox').then(function (items) {
        var w = Promise.resolve();
        items.forEach(function (it) {
          if (it.op !== 'upsert' || !it.record) return;
          if (it.table === 'users' && String(it.record.id) === oldId) {
            w = w.then(function () { return dbDelete('outbox', it.id); });
            return;
          }
          var changed = false;
          if (USER_REF_FIELDS[it.table]) changed = rewriteRec(it.record, USER_REF_FIELDS[it.table]) || changed;
          if (it.table === 'vehicle_settings') {
            if (it.record.user_id != null && String(it.record.user_id) === oldId) { it.record.user_id = newId; changed = true; }
            if (String(it.record.id || '') === 'vehicle_' + oldId) { it.record.id = 'vehicle_' + newId; changed = true; }
          }
          if (changed) w = w.then(function () { return dbPut('outbox', it); });
        });
        return w;
      });
    });
    // امسح المستخدم المحلي المكرر، ولو هو الحالي حدّث الجلسة
    chain = chain.then(function () { return dbDelete('users', oldId); });
    chain = chain.then(function () {
      if (currentUser && String(currentUser.id) === oldId) {
        return dbGet('users', newId).then(function (u) {
          if (u) { currentUser = u; setSessionId(newId); }
        });
      }
    });
    return chain;
  }
  function adoptRemoteUserIds(client) {
    return fetchSupaAll(client, 'users', 'id').then(function (res) {
      if (!res.ok) return 0;
      return dbGetAll('users').then(function (locals) {
        var byName = {};
        res.rows.forEach(function (r) { byName[normalizeUsername(r.username || '')] = r; });
        var pairs = [];
        locals.forEach(function (l) {
          var remote = byName[normalizeUsername(l.username || '')];
          if (remote && String(remote.id) !== String(l.id)) pairs.push({ local: l, remote: remote });
        });
        if (!pairs.length) return 0;
        return dbGetAll('outbox').then(function (items) {
          var pendingUsers = {};
          items.forEach(function (it) { if (it.table === 'users' && it.op === 'upsert' && it.record) pendingUsers[String(it.record.id)] = true; });
          // اعتمد البعيد بس للمحلي اللي لسه متزامنش — اللي اتزامن
          // قبل كده هو الأصل، ومتلمسوش.
          var todo = pairs.filter(function (pr) { return pendingUsers[String(pr.local.id)]; });
          if (!todo.length) return 0;
          var chain = Promise.resolve(0);
          todo.forEach(function (pr) {
            chain = chain.then(function (n) { return adoptOneUserId(pr.local.id, pr.remote.id).then(function () { return n + 1; }); });
          });
          return chain;
        });
      });
    }).catch(function () { return 0; });
  }
  function pullAllStores(client) {
    var totals = { ok: true, added: 0, updated: 0, removed: 0 };
    // المستخدمين الأول — الشجرة محتاجاهم عشان نحسب الظاهر للباقي
    return pullOneStore(client, PULL_DEFS[0], { me: currentUser, users: [], visIds: [] }).then(function (r0) {
      totals.added += r0.added; totals.updated += r0.updated; totals.removed += r0.removed;
      if (!r0.ok) { totals.ok = false; return totals; }
      // بند 73: تبنّي id البعيد قبل سحب باقي الجداول — عشان الشجرة
      // والفلاتر تتحسب على الـ id الصح، والرفع اللي بعده ينجح.
      return adoptRemoteUserIds(client).then(function () {
        return dbGetAll('users').then(function (users) {
        var ctx = { me: currentUser, users: users, visIds: visibleUserIds(currentUser, users) };
        var chain = Promise.resolve();
        PULL_DEFS.slice(1).forEach(function (def) {
          chain = chain.then(function () {
            return pullOneStore(client, def, ctx).then(function (r) {
              if (!r.ok) totals.ok = false;
              totals.added += r.added; totals.updated += r.updated; totals.removed += r.removed;
            });
          });
        });
        return chain.then(function () { return totals; });
        });
      });
    });
  }
  function refreshCurrentScreen() {
    if (['home', 'my-parcels', 'account', 'customers', 'report', 'admin', 'users', 'pending', 'shipments', 'parcels', 'rejected', 'notifications'].indexOf(currentScreen) !== -1) showScreen(currentScreen);
  }
  function pullFromSupabase(opts) {
    opts = opts || {};
    if (!currentUser) return Promise.resolve(false);
    if (!supabaseConfigured() || !navigator.onLine) return Promise.resolve(false);
    if (pullInFlight) return Promise.resolve(false);
    if (!opts.manual && pullDoneThisSession) return Promise.resolve(false);
    pullInFlight = true;
    return ensureSupabaseClient().then(function (client) {
      if (!client) { pullInFlight = false; return false; }
      return pullAllStores(client).then(function (totals) {
        pullInFlight = false;
        if (totals.ok) { pullDoneThisSession = true; updateSyncBadge(); refreshCurrentScreen(); cleanupDemoDataOnce(); /* جولة 10 — بند 71: لو السحب رجّع وهمي قديم، امسحه */ unifyMainAdmin(); /* جولة 13 — بند 79: لو السحب رجّع أدمن رئيسي عربي شارد، وحّده */ }
        return totals;
      });
    }).catch(function () { pullInFlight = false; return false; });
  }
  /* ---------- جولة 15 — بند 2: الأدمن يشوف التسجيل الجديد بسرعة ----------
     شاشة المستخدمين/الأدمن بتسحب من السيرفر لما تتفتح (بحد أقصى مرة
     كل 30 ثانية — عشان السحب نفسه بيعيد الرسم وميدخلش في حلقة). */
  var lastUsersPullAt = 0;
  function maybePullOnUsersScreen() {
    var now = Date.now();
    if (now - lastUsersPullAt < 30000) return;
    lastUsersPullAt = now;
    pullFromSupabase({ manual: true });
  }
  // الرفع الأول وبعدين السحب — عشان تعديلاتك ومسحك المحلي يوصل
  // السيرفر الأول، والسحب ميجيش يرجّع حاجة اتمسحت.
  function syncPushThenPull(opts) {
    return syncOutbox({ silent: true }).then(function () { return pullFromSupabase(opts || {}); }).catch(function () { return false; });
  }
  // موبايل جديد: المستخدم مش موجود محليًا أصلًا — نزّل جدول
  // المستخدمين من السحابة الأول وبعدين حاول الدخول تاني.
  function fetchRemoteUsers() {
    if (!supabaseConfigured() || !navigator.onLine) return Promise.resolve(null);
    return ensureSupabaseClient().then(function (client) {
      if (!client) return null;
      return fetchSupaAll(client, 'users', 'id').then(function (res) {
        if (!res.ok) return null;
        var chain = Promise.resolve();
        res.rows.forEach(function (r) { chain = chain.then(function () { return dbPut('users', Object.assign({}, r)); }); });
        return chain.then(function () { return res.rows; });
      });
    }).catch(function () { return null; });
  }
  window.addEventListener('online', function () {
    updateSyncBadge();
    if (supabaseConfigured()) syncPushThenPull({}); // النت رجع — ارفع وبعدين نزّل لوحدك
  });
  window.addEventListener('offline', updateSyncBadge);
  // محاولة تلقائية كل دقيقة لما النت شغال — عشان التعديلات توصل
  // للمشرف والمناديب من غير ما حد يضغط زرار.
  setInterval(function () {
    if (navigator.onLine && supabaseConfigured()) syncOutbox({ silent: true });
  }, 60000);
  // تنبيه آخر اليوم: فحص كل نص ساعة
  setInterval(checkEndOfDayReminder, 30 * 60 * 1000);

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

  /* ---------- تثبيت PWA: بانر "تنزيل تطبيق" فوق (جولة 7 — بند 58) ----------
     أي حد يفتح اللينك يشوف البانر فوق: لو المتصفح بيدعم التثبيت
     (beforeinstallprompt) الدوسة بتفتح نافذة التثبيت على طول؛ لو لأ
     (مثلًا سفاري آيفون) الدوسة بتورّي خطوات يدوية قصيرة. البانر
     مبيظهرش خالص لو التطبيق متثبّت أصلًا، ولو اتقفل بـ ✕ مبيظهرش
     تاني على نفس الموبايل. */
  var deferredPrompt = null;
  var INSTALL_DISMISS_KEY = 'mandoub_install_dismissed';
  function isAppInstalled() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    if (window.navigator && window.navigator.standalone) return true;
    return false;
  }
  function showInstallBanner() {
    // جولة 15 — بند 8: مفيش بانر تنزيل — زرار تثبيت واحد صغير في الهيدر
    // (#install-btn) بيظهر بس لما المتصفح يعرض نافذة التثبيت، وبيختفي بعد ما يتثبت.
    if (isAppInstalled()) return;
    var b = $('#install-btn'); if (b && deferredPrompt) b.hidden = false;
  }
  function hideInstallBanner(dismissed) {
    var b = $('#install-banner'); if (b) b.hidden = true;
    if (dismissed) { try { localStorage.setItem(INSTALL_DISMISS_KEY, '1'); } catch (e) {} }
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferredPrompt = e;
    var b = $('#install-btn'); if (b) b.hidden = false;
    showInstallBanner();
  });
  window.addEventListener('appinstalled', function () { deferredPrompt = null; var ib = $('#install-btn'); if (ib) ib.hidden = true; hideInstallBanner(true); });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'install-btn' && deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () { deferredPrompt = null; $('#install-btn').hidden = true; hideInstallBanner(true); });
    }
    if (e.target && e.target.id === 'install-banner-btn') {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function (choice) { deferredPrompt = null; if (choice && choice.outcome === 'accepted') hideInstallBanner(true); });
      } else {
        // مفيش نافذة تثبيت (سفاري آيفون مثلًا) — ورّي الخطوات اليدوية
        var steps = $('#install-manual-steps'); if (steps) steps.hidden = !steps.hidden;
      }
    }
    if (e.target && e.target.id === 'install-banner-close') hideInstallBanner(true);
  });
  // جولة 15 — بند 8: مفيش بانر تلقائي بعد ثانية ونص — زرار التثبيت
  // الصغير في الهيدر بس، وبيظهر لما beforeinstallprompt ييجي.
  // (تسجيل الـ Service Worker وفحص التحديثات فوق في بلوك المزامنة)

  /* ============================================================
     المصادقة: إعداد أول مرة + دخول
     ============================================================ */
  function loadCurrentUser() {
    var sid = getSessionId();
    if (!sid) return Promise.resolve(null);
    return dbGet('users', sid).then(function (u) {
      // جولة 13 — بند 69: لو الحساب اتوقف وهو مسجّل دخول، اخرجه للصفحة الرئيسية
      if (u && u.suspended === true) { setSessionId(null); currentUser = null; return null; }
      currentUser = u; return u;
    });
  }

  /* ---------- حساب الأدمن الوحيد — من السيرفر بس (جولة 15 — بند 3) ----------
     مفيش إنشاء تلقائي لأدمن محلي على متصفح جديد — الأدمن (ESLAM)
     بيتعمل مرة واحدة من السيرفر، والدخول من متصفح جديد بينزّله
     من هناك (fetchRemoteUsers في doLogin). اللي هنا بس: ترحيل
     أدمن قديم (islam/islam) لـ ESLAM، وتوحيد المكررين.
     الأدمن مشرف بس: ما بيلفش بموتوسيكل ولا عربية ولا بيوصّل. */
  function ensureMainAdmin() {
    return dbGetAll('users').then(function (users) {
      // جولة 15 — بند 3: متعملش أدمن محلي تلقائي على متصفح جديد —
      // الأدمن بيتعمل مرة واحدة من السيرفر بس. متصفح جديد فاضي بيفضل
      // فاضي، والدخول باسم الأدمن بينزّله من السيرفر. الأدمن المحلي
      // القديم اللي موجود فعلاً (على موبايل إسلام) بيفضل زي ما هو —
      // الترحيل والتوحيد تحت بيحافظوا عليه، ومبيتحطش في طابور الرفع.
      if (!users.length) return users;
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

  /* ---------- جولة 13 — بند 79: توحيد الأدمن الرئيسي ----------
     الدليل (سكرين شوت 13:04، نسخة 1.20): شاشة "الناس المسجلة" بتجيب
     سجلين main_admin جنب بعض — "إسلام" بالعربي • الأدمن الرئيسي،
     و"ESLAM" بالإنجليزي • الأدمن الرئيسي (وهو "(انت)" — الجلسة
     الحالية) — وتحت في "تحليل كل مندوب" إسلام ليه إحصائيات شحنات
     لوحده. يعني العربي سجل شارد مالك شحنات، مش مجرد اسم.
     اللي لقيناه: ترحيل ensureMainAdmin بيحوّل الأدمن القديم لـ ESLAM
     بس لو اسمه المطبّع 'islam' (إنجليزي) — سجل أدمن رئيسي باسمه
     عربي (اسلام/إسلام) مبيطابقش الشرط ده فبيعيش للأبد. المصدر
     المرجّح: سجل قديم (من نسخة أولى) أو صف رجع من السحابة — من
     الكود الحالي مفيش طريق يعمل أدمن رئيسي عربي جديد (التسجيل
     وإضافة مستخدم بيعملوا courier بس، والترقية بتعمل admin مش
     main_admin). الترحيل نفسه متوسّعش عمدًا: لو طابق 'eslam'
     كان هيصفّر كلمة سر ESLAM الحقيقي لـ 2287 — التوحيد هنا هو
     اللي بيسدّ الثغرة، وبيشتغل عند كل فتح.
     الحل عند كل فتح (وبعد كل سحب ناجح): أي سجل بدور main_admin
     واسمه المطبّع من عيلة اسلام/eslam/islam (نفس الهوية بالعربي
     وبالإنجليزي — اسلام/eslam/islam) يتوحّد في سجل ESLAM واحد —
     الكانوني هو اللي داخل بيه دلوقتي (الجلسة الحالية)، ولو مفيش
     جلسة يبقى الإنجليزي، ولو مفيش إنجليزي أصلًا العربي نفسه
     بيتسمّى ESLAM؛ المراجع بتتوحّد (نفس adoptOneUserId بتاع بند
     73 — شحنات وأحداث وتعيينات وعملاء ومصاريف وبنزين ورحلات
     وإعدادات وoutbox)، والمكرر بيتمسح محليًا ومن السحابة (أمر
     delete في الـ outbox) — وشحناته بتتنقل لـ ESLAM، مبتتمسحش.
     قاعدة الأدمن (توضيح المستخدم): الأدمن يبقى بس اللي هو يختاره
     من اليوزرز — الطريق الوحيد للأدمن هو الترقية الصريحة من قايمة
     المستخدمين ("خليه أدمن"). الدمج ده مبيعملش أدمن ومبيرقّيش حد:
     المكرر بيختفي تمامًا (مش بيتحوّل أدمن مشارك)، وبعد الدمج يفضل
     أدمن رئيسي واحد ESLAM + الأدمن المشاركين اللي هو رقّاهم بنفسه
     بس. مستخدم عادي اسمه اسلام (دور courier) مبيتمسش أبدًا —
     الشرط دور main_admin بس. */
  var ISLAM_FAMILY = ['اسلام', 'eslam', 'islam'];
  function unifyMainAdmin() {
    return dbGetAll('users').then(function (users) {
      var mains = users.filter(function (u) {
        return u.role === 'main_admin' && ISLAM_FAMILY.indexOf(normalizeUsername(u.username || '')) !== -1;
      });
      if (!mains.length) return 0;
      var sessionId = getSessionId();
      var canon = null;
      // الكانوني: اللي داخل بيه دلوقتي (من السكرين شوت: ESLAM هو "(انت)")،
      // ولو مفيش جلسة يبقى الإنجليزي، ولو مفيش إنجليزي أصلًا يبقى أول واحد.
      mains.forEach(function (u) { if (!canon && sessionId && String(u.id) === String(sessionId)) canon = u; });
      if (!canon) mains.forEach(function (u) { if (!canon && normalizeUsername(u.username || '') === 'eslam') canon = u; });
      if (!canon) canon = mains[0];
      var chain = Promise.resolve();
      // (ج) الاسم الظاهر للأدمن الرئيسي يتفرض ESLAM بالإنجليزي عند كل فتح
      // (من غير ما نلمس كلمة السر — هو بيغيّرها بنفسه من الإعدادات).
      if (canon.username !== 'ESLAM' || canon.display_name !== 'ESLAM' || canon.active !== true) {
        chain = chain.then(function () {
          canon.username = 'ESLAM'; canon.display_name = 'ESLAM'; canon.active = true;
          canon.updated_at = new Date().toISOString();
          return saveRecord('users', canon);
        });
      }
      mains.forEach(function (d) {
        if (d.id === canon.id) return;
        chain = chain.then(function () {
          return adoptOneUserId(d.id, canon.id).then(function () {
            // المكرر ممكن يكون موجود على السحابة أصلًا — امسحه من هناك كمان
            return enqueueOutbox('users', { id: d.id }, 'delete');
          });
        });
      });
      return chain.then(function () {
        // لو الجلسة كانت على السجل المكرر، حوّلها للكانوني
        if (sessionId && mains.some(function (d) { return String(d.id) === String(sessionId) && String(d.id) !== String(canon.id); })) {
          setSessionId(canon.id);
          if (currentUser && String(currentUser.id) === String(sessionId)) currentUser = canon;
        }
        return mains.length - 1;
      });
    }).catch(function () { return 0; });
  }

  function boot() {
    var lv = $('#landing-version'); if (lv) lv.textContent = 'الإصدار ' + APP_VERSION;
    return loadUiText().then(function () {
      return ensureMainAdmin().then(function (users) {
        cleanupDemoDataOnce(); // جولة 10 — بند 71: تنظيف الوهمي القديم عند الترقية (من غير ما يوقّف الفتح)
        migrateLegacyReturned(); // جولة 13 — بند 76: شحنة قديمة 'returned' → مرفوضة مقفولة مرتجع للشركة
        normalizeEmptyDates(); // جولة 13 — بند 81: أي "" قديمة في حقول التاريخ → null
        return unifyMainAdmin().then(function () { // جولة 13 — بند 79: وحّد الأدمن الرئيسي في ESLAM واحد
          return loadCurrentUser().then(function (me) {
            if (me) { return flipRescheduledDue().then(function () { showScreen('home'); updateSyncBadge(); checkEndOfDayReminder(); syncPushThenPull({}); }); }
            // مش مسجّل دخول: الصفحة الرئيسية (الاسم + رسمة + زرارين بس)
            showScreen('landing'); updateSyncBadge();
            syncOutbox({ silent: true }); // جولة 15 — بند 2: ارفع أي تسجيل معلّق حتى من غير دخول
          });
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

  /* ---------- جولة 14 — بند 84: تسجيل محاولات الدخول ----------
     كل محاولة دخول (ناجحة أو فاشلة) بتتسجل في مخزن login_events
     وبتتزامن للسحابة — من غير كلمة السر أبدًا، بس: اسم المستخدم
     اللي اتحاول بيه، وصاحب الحساب لو موجود، وناجحة ولا فاشلة وليه.
     التسجيل fire-and-forget — لو فشل مبيوقّفش الدخول. */
  var LOGIN_EVENT_REASONS = { ok: 'دخول ناجح', wrong_password: 'كلمة السر غلط', not_found: 'اسم المستخدم مش موجود', inactive: 'الحساب لسه متفعلش', suspended: 'الحساب موقوف', no_password: 'مشكلة في كلمة السر' };
  function recordLoginEvent(username, userId, success, reason) {
    try {
      var name = String(username == null ? '' : username).trim();
      if (!name) return Promise.resolve();
      var now = new Date().toISOString();
      return saveRecord('login_events', {
        id: uid(), username: name, user_id: userId || null,
        success: !!success, reason: reason || (success ? 'ok' : 'failed'),
        attempted_at: now, created_at: now, updated_at: now
      }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }
  function doLogin(username, password, msgEl) {
    function findUser(users) {
      var u = null, want = normalizeUsername(username);
      users.forEach(function (x) { if (normalizeUsername(x.username) === want) u = x; });
      return u;
    }
    function checkPass(u) {
      return hashPassword(password).then(function (h) {
        if (h !== u.password_hash) { msgEl.textContent = 'كلمة السر غلط.'; msgEl.className = 'form-msg err'; recordLoginEvent(username, u.id, false, 'wrong_password'); return false; }
        // الدخول الناجح يتسجل الأول — عشان حدث الدخول يبقى في الـ outbox
        // قبل ما الرفع اللي بعد الدخول يقراها (وإلا كان هيستنى دورة المزامنة الجاية).
        return recordLoginEvent(username, u.id, true, 'ok').then(function () {
          setSessionId(u.id); currentUser = u;
          var lp = $('#login-password'); if (lp) lp.value = ''; // جولة 15 — بند 12: امسح كلمة السر من الصفحة بعد الدخول الناجح
          msgEl.textContent = ''; showScreen('home');
          syncPushThenPull({}); // دخول — ارفع اللي معلّق وبعدين نزّل شغلك من السيرفر
          return true;
        });
      });
    }
    function attempt(users) {
      var u = findUser(users);
      if (!u) return 'notfound';
      if (u.active === false) { msgEl.textContent = 'حسابك لسه متفعلش — الأدمن (إسلام) هيفعّله ويحطك تحت حد، وبعدها ادخل تاني.'; msgEl.className = 'form-msg err'; recordLoginEvent(username, u.id, false, 'inactive'); return false; }
      // جولة 13 — بند 69: الموقوف ميدخلش خالص
      if (u.suspended === true) { msgEl.textContent = 'حسابك موقوف مؤقتًا — كلّم الأدمن الرئيسي.'; msgEl.className = 'form-msg err'; recordLoginEvent(username, u.id, false, 'suspended'); return false; }
      if (!u.password_hash) return 'nohash';
      return checkPass(u);
    }
    return dbGetAll('users').then(function (users) {
      var r = attempt(users);
      if (r !== 'notfound' && r !== 'nohash') return r;
      // مش موجود محليًا (موبايل جديد) أو من غير هاش — جرّب السحابة مرة واحدة
      return fetchRemoteUsers().then(function (rows) {
        if (!rows) {
          if (r === 'notfound') { msgEl.textContent = 'اسم المستخدم مش موجود.'; msgEl.className = 'form-msg err'; recordLoginEvent(username, null, false, 'not_found'); }
          else { msgEl.textContent = 'مقدرتش أوصل للسيرفر — اتأكد من النت وحاول تاني.'; msgEl.className = 'form-msg err'; }
          return false;
        }
        return dbGetAll('users').then(function (users2) {
          var r2 = attempt(users2);
          if (r2 === 'notfound') { msgEl.textContent = 'اسم المستخدم مش موجود.'; msgEl.className = 'form-msg err'; recordLoginEvent(username, null, false, 'not_found'); return false; }
          if (r2 === 'nohash') { msgEl.textContent = 'كلمة السر غلط.'; msgEl.className = 'form-msg err'; var u2 = findUser(users2); recordLoginEvent(username, u2 ? u2.id : null, false, 'no_password'); return false; }
          return r2;
        });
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
        suspended: (data.suspended === true), // جولة 13 — بند 69: إيقاف مؤقت من الأدمن الرئيسي
        code: (data.code ? String(data.code).trim().slice(0, 10) : ''),
        is_demo: !!data.is_demo,
        created_at: new Date().toISOString()
      };
      return saveRecord('users', rec).then(function () { return rec; });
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
    if (line) line.textContent = '📅 اليوم: ' + fmtDateDMY(dashDate) + ' — ' + niceDate(dashDate);
    var uline = $('#dash-user-line');
    if (uline) uline.textContent = '👤 ' + (currentUser.display_name || currentUser.username || '');
    flipRescheduledDue().then(function () {
      return Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]);
    }).then(function (all) {
      if (token !== dashRenderToken) return; // رسم أحدث بدأ — متكتبش فوقه
      var users = all[0], parcels = all[1], events = all[2];
      var mine = visibleParcels(currentUser, users, parcels);
      var list = mine.filter(function (p) { return parcelDayMatches(p, dashDate); });
      // جولة 15 — بند 5 + 13: كل الأرقام من حالة العرض في اليوم ده،
      // والمفروض تستلم = المسلّم فقط (dayParcelMoney — دالة واحدة مشتركة).
      var dm = dayParcelMoney(list, dashDate);
      var delivered = list.filter(function (p) { return parcelDisplayStatus(p, dashDate) === 'delivered'; });
      var rejected = list.filter(function (p) { return parcelDisplayStatus(p, dashDate) === 'rejected'; });
      var rescheduled = list.filter(function (p) { return parcelDisplayStatus(p, dashDate) === 'rescheduled'; });
      var pending = list.filter(function (p) { return parcelDisplayStatus(p, dashDate) === 'pending' || p.status === 'assigned'; });
      var returnedBack = rejected.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
      var toCollect = dm.delivered;
      // اتحصّل فعلًا: من أحداث التسليم في اليوم ده
      var collected = 0;
      events.forEach(function (e) {
        if (e.status === 'delivered' && (e.event_at || '').slice(0, 10) === dashDate &&
            mine.some(function (p) { return p.id === e.parcel_id; })) collected += num(e.cod_collected);
      });
      // جولة 15 — بند 13: عداد اليوم بالتاريخ فوق الكروت — العدد الكلي
      // مينزلش مع التسليم/الرفض (كل اللي محجوز على اليوم ده).
      var counter = $('#dash-day-counter');
      if (counter) {
        var cparts = [fmtInt(dm.deliveredCount) + ' اتسلموا', fmtInt(dm.rejectedCount) + ' اترفض', fmtInt(dm.rescheduledCount) + ' اتأجل'];
        if (dm.pendingCount) cparts.push(fmtInt(dm.pendingCount) + ' معلق');
        var cdate = new Date(dashDate + 'T00:00:00');
        var cdateStr = isNaN(cdate.getTime()) ? dashDate : cdate.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
        counter.innerHTML = '<div class="day-counter"><b>النهاردة ' + esc(cdateStr) + ': ' + fmtInt(list.length) + ' ' + pluralShipments(list.length) + '</b><div class="muted">' + cparts.join(' · ') + '</div></div>';
      }
      var stats = $('#dash-stats');
      if (stats) stats.innerHTML =
        '<div class="stat green"><div class="num">' + fmtInt(dm.deliveredCount) + '</div><div class="lbl">اتسلم ✓</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(dm.rejectedCount) + '</div><div class="lbl">مرفوض ✗</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(dm.rescheduledCount) + '</div><div class="lbl">مؤجل</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(toCollect) + '</div><div class="lbl">جنيه — الفلوس اللي معاك</div></div>';
      var money = $('#dash-money');
      if (money) money.innerHTML =
        '<div class="kv"><span>المفروض تستلم النهاردة (المسلّم فقط)</span><b>' + fmt(toCollect) + ' جنيه</b></div>' +
        '<div class="kv"><span>مرفوض (مش داخل في الفلوس اللي معاك)</span><b>' + fmt(dm.rejected) + ' جنيه</b></div>' +
        '<div class="kv"><span>مؤجل (مش داخل في الفلوس اللي معاك)</span><b>' + fmt(dm.rescheduled) + ' جنيه</b></div>' +
        '<div class="kv"><span>اتحصّل فعلًا من العملاء</span><b>' + fmt(collected) + ' جنيه</b></div>' +
        '<div class="kv"><span>مرفوضة</span><b>' + fmtInt(rejected.length) + ' ' + pluralShipments(rejected.length) + ' (مرتجع للشركة: ' + fmtInt(returnedBack.length) + ')</b></div>' +
        (pending.length
          ? '<p class="note">لسه معلّق <b>' + pending.length + ' شحنة</b> — افتح «شحناتي» وعلّم عليها.</p>'
          : (list.length ? '<p class="note ok">✅ كل شحنات اليوم ده مخلصة.</p>' : '<p class="muted">مفيش شحنات في التاريخ ده.</p>'));
      updateReminderBell();
      getReminderOn().then(function (on) { var t = $('#reminder-toggle-btn'); if (t) t.textContent = on ? '🔔 التنبيه شغال — دوس عشان توقفه' : '🔔 فكّرني آخر اليوم'; });
    });
    // زرار البيانات الوهمية (جولة 7 — بند 60): للأدمن الرئيسي بس
  }

  /* ---------- التعرف على البيانات الوهمية القديمة (جولة 10 — بند 71) ----------
     ميزة البيانات الوهمية اتشالت نهائي (مفيش زرار تجريبي ولا seedDemo).
     الوهمي بيتعرف بـ: (أ) is_demo: true، (ب) بصمة AWB: شحنات
     AWB1000–AWB1019 (التجريبي القديم) وAWB2000–AWB2019 (تجريبي
     جولة 7 — كان بيتعمل بالبصمة دي بس DEMO_AWB_RE القديم مكنش
     بيغطيها، فاللي رجع من السحابة من غير العلامة مكنش بيتمسك)،
     (ج) أحداث مكتوب عليها "تجريبي". مندوب اسمه عمر/محمد بيتمسح
     بس لو كل شحناته وهمية ولو ليه شحنة واحدة حقيقية مبيتمسش.
     الشغل الحقيقي مبيتمسش أبدًا. */
  var DEMO_AWB_RE = /^AWB(10|20)[01][0-9]$/; // AWB1000–AWB1019 وAWB2000–AWB2019
  function findDemoData() {
    return Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events'), dbGetAll('assignments'), dbGetAll('customers')]).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2], assignments = all[3], customers = all[4];
      var demoParcels = parcels.filter(function (p) { return p.is_demo === true || DEMO_AWB_RE.test(p.awb || ''); });
      var demoParcelIds = {};
      demoParcels.forEach(function (p) { demoParcelIds[p.id] = true; });
      var demoEvents = events.filter(function (e) { return e.is_demo === true || e.note === 'تجريبي' || !!demoParcelIds[e.parcel_id]; });
      var demoAssignments = assignments.filter(function (a) { return a.is_demo === true || !!demoParcelIds[a.parcel_id]; });
      var demoUsers = users.filter(function (u) {
        if (currentUser && u.id === currentUser.id) return false;
        if (u.role === 'main_admin' || u.role === 'admin') return false;
        // مندوب وهمي مينفعش يكون فوقه حد حقيقي
        if (users.some(function (x) { return x.parent_id === u.id; })) return false;
        if (u.is_demo === true) return true;
        if (u.username === 'omar_demo' || u.username === 'mohamed_demo') return true;
        if (u.username === 'omar' || u.username === 'mohamed') {
          // التجريبي القديم بس: لازم يكون ليه شحنات، وكلها وهمية
          var assigned = parcels.filter(function (p) { return p.assigned_to === u.id; });
          if (!assigned.length) return false;
          return assigned.every(function (p) { return !!demoParcelIds[p.id]; });
        }
        return false;
      });
      // عملاء وهميين: تليفونهم مبيظهرش غير في شحنات وهمية
      var demoPhones = {};
      demoParcels.forEach(function (p) { var ph = normalizePhone(p.recipient_phone || ''); if (ph) demoPhones[ph] = true; });
      var demoCustomers = customers.filter(function (c) {
        var ph = normalizePhone(c.phone || '');
        if (!ph || !demoPhones[ph]) return false;
        return !parcels.some(function (p) { return !demoParcelIds[p.id] && normalizePhone(p.recipient_phone || '') === ph; });
      });
      return {
        parcels: demoParcels, events: demoEvents, assignments: demoAssignments,
        users: demoUsers, customers: demoCustomers,
        realParcels: parcels.length - demoParcels.length
      };
    });
  }
  /* ---------- تنظيف البيانات الوهمية لمرة واحدة (جولة 10 — بند 71) ----------
     ميزة البيانات الوهمية اتشالت نهائي، واللي فاضل: أي سجلات وهمية
     قديمة (محليًا أو على Supabase) لازم تتمسح مرة واحدة عند الترقية —
     وإلا الـ pull هيرجّعها. المسح بيعدّي على deleteRecord (أمر delete
     في الـ outbox) عشان يوصل للسحابة فعلاً، وقبلها بيمسح أي أمر upsert
     معلّق لنفس السجل عشان الرفع ميرجّعوش تاني. بيشتغل من غير تأكيد
     ومن غير رسايل (تنظيف ترقية)، وبيتنفّذ عند الفتح وبعد كل سحب ناجح —
     عشان لو الـ pull رجّع نسخ من غير علامة تجريبي، البصمة تمسكها.
     الشغل الحقيقي مبيتمسش أبدًا (نفس شروط findDemoData). */
  var demoCleanupRunning = false;
  function cleanupDemoDataOnce() {
    if (demoCleanupRunning) return Promise.resolve(false);
    demoCleanupRunning = true;
    return findDemoData().then(function (d) {
      var total = d.parcels.length + d.events.length + d.assignments.length + d.users.length + d.customers.length;
      if (!total) { demoCleanupRunning = false; return false; }
      var ids = {};
      [d.parcels, d.events, d.assignments, d.users, d.customers].forEach(function (arr) {
        arr.forEach(function (rec) { ids[String(rec.id)] = true; });
      });
      // امسح أي upsert معلّق للسجلات دي الأول — عشان الرفع ميرجّعهاش
      return dbGetAll('outbox').then(function (items) {
        var chain = Promise.resolve();
        items.forEach(function (it) {
          if (it.op === 'upsert' && it.record && ids[String(it.record.id || it.record.key || it.record.user_id)]) {
            chain = chain.then(function () { return dbDelete('outbox', it.id); });
          }
        });
        return chain.then(function () {
          var chain2 = Promise.resolve();
          [['parcels', d.parcels], ['events', d.events], ['assignments', d.assignments], ['users', d.users], ['customers', d.customers]].forEach(function (pair) {
            pair[1].forEach(function (rec) {
              chain2 = chain2.then(function () { return deleteRecord(pair[0], rec.id); });
            });
          });
          return chain2.then(function () { demoCleanupRunning = false; return true; });
        });
      });
    }).catch(function () { demoCleanupRunning = false; return false; });
  }

  /* ---------- شحنات اليوم: اختار التاريخ ودخّل الشحنات ---------- */
  var shipmentsDate = todayISO();
  function renderShipments() {
    if (!currentUser) return;
    var d = $('#ship-date');
    if (d) { if (!d.value) d.value = shipmentsDate; shipmentsDate = d.value; }
    Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]), events = all[2];
      // جولة 10 — بند 70: شحنات اليوم كانت بتستخدم parcelDay بس،
      // فالمؤجلة كانت بتختفي من يوم تأجيلها (الإجمالي 4 بقى 3) وملهاش
      // خانة مؤجلة أصلاً — دلوقتي بنفس قاعدة شحناتي (parcelDayMatches)
      // وبحالة العرض (المؤجلة اللي يومها جه تبقى معلقة).
      var list = parcels.filter(function (p) { return parcelDayMatches(p, shipmentsDate); });
      list.sort(function (a, b) {
        var ra = (a._route_order == null ? 9999 : a._route_order);
        var rb = (b._route_order == null ? 9999 : b._route_order);
        if (ra !== rb) return ra - rb;
        var dd = String(a.district || '').localeCompare(String(b.district || ''), 'ar');
        return dd !== 0 ? dd : String(a.created_at).localeCompare(String(b.created_at));
      });
      var delivered = list.filter(function (p) { return parcelDisplayStatus(p, shipmentsDate) === 'delivered'; }).length;
      var rejected = list.filter(function (p) { return parcelDisplayStatus(p, shipmentsDate) === 'rejected'; }).length;
      var rescheduled = list.filter(function (p) { return parcelDisplayStatus(p, shipmentsDate) === 'rescheduled'; }).length;
      var remaining = list.filter(function (p) { return parcelDisplayStatus(p, shipmentsDate) === 'pending' || p.status === 'assigned'; }).length;
      var codToCollect = dayParcelMoney(list, shipmentsDate).delivered; // جولة 15 — بند 5: المسلّم فقط
      $('#ship-summary').innerHTML =
        '<div class="stat"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">شحنة في اليوم ده</div></div>' +
        '<div class="stat green"><div class="num">' + fmtInt(delivered) + '</div><div class="lbl">اتسلم ✓</div></div>' +
        '<div class="stat red"><div class="num">' + fmtInt(rejected) + '</div><div class="lbl">مرفوضة ✗</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(rescheduled) + '</div><div class="lbl">مؤجلة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(remaining) + '</div><div class="lbl">باقي</div></div>';
      var ul = $('#ship-list');
      ul.innerHTML = list.map(function (p) { return parcelCard(p, users, shipmentsDate, events); }).join('');
      $('#ship-empty').style.display = list.length ? 'none' : '';
      $$('#ship-list li').forEach(function (li) {
        li.addEventListener('click', function () { currentParcelId = li.dataset.parcelId; showScreen('parcel-detail'); });
      });
    });
  }

  /* ---------- الحاجات المعلّقة: كل طرد لسه مخلصش ----------
     - اللي لا اتسلم ولا اترفض (ناقص): اختيارات على كل طرد — اتسلم /
       مرفوضة (سبب إجباري من الـ 5 أسباب + غير ذلك) / تأجيل لبكرة.
     - المرفوضة اللي لسه قضيتها مفتوحة: بتتقفل من تاب «مرفوضات»
       (مرتجع للشركة أو غير ذلك) — مش من هنا. المقفولة مبتظهرش
       هنا أصلًا (خلصت). */
  var pendingReject = {}; // parcelId -> { reason, custom }
  var pendingPostpone = {}; // parcelId -> { open, choice, date }
  /* صندوق التأجيل (في المعلّق): بكرة ولا تاريخ تاني؟ */
  function postponeBoxHtml(p, st) {
    var choice = st.choice || 'tomorrow';
    var tomorrow = addDaysISO(parcelDay(p), 1);
    return '<div data-postpone-box="' + p.id + '"' + (st.open ? '' : ' hidden') + ' style="margin-top:10px">' +
      '<p class="muted">هتطلع بكرة ولا بتاريخ تاني؟</p>' +
      '<div class="chip-row" role="group" aria-label="ميعاد التأجيل">' +
      '<button type="button" class="chip" data-postpone-choice="' + p.id + ':tomorrow" aria-pressed="' + String(choice === 'tomorrow') + '">بكرة (' + fmtDateDMY(tomorrow) + ')</button>' +
      '<button type="button" class="chip" data-postpone-choice="' + p.id + ':date" aria-pressed="' + String(choice === 'date') + '">تاريخ تاني</button></div>' +
      '<div' + (choice === 'date' ? '' : ' hidden') + '><label>اختار التاريخ</label>' +
      '<input type="date" data-postpone-date="' + p.id + '" value="' + (st.date || tomorrow) + '" lang="ar"></div>' +
      '<p class="form-msg" data-postpone-msg="' + p.id + '" role="status" aria-live="polite"></p>' +
      '<button type="button" class="btn btn-orange btn-block" data-confirm-postpone="' + p.id + '">🕐 تأكيد التأجيل</button></div>';
  }
  var pendingRenderToken = 0; // آخر رسم للمعلّق بس هو اللي يكتب (عشان رسم قديم متأخر ما يكتبش فوق رسم أحدث)
  function renderPending() {
    if (!currentUser) return;
    var token = ++pendingRenderToken;
    flipRescheduledDue().then(function () {
      return Promise.all([dbGetAll('users'), dbGetAll('parcels')]);
    }).then(function (all) {
      if (token !== pendingRenderToken) return; // رسم أحدث بدأ — متكتبش فوقه
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]);
      // الناقص الأول (مستلم/متوزع ولسه مخلصش)، وبعدين المرفوضة
      // اللي لسه قضيتها مفتوحة — المقفولة خلصت ومبتظهرش هنا.
      var list = parcels.filter(function (p) { return p.status === 'pending' || p.status === 'assigned' || (isRejectedParcel(p) && !isRejectionClosed(p)); });
      list.sort(function (a, b) {
        var ra = isRejectedParcel(a) ? 1 : 0, rb = isRejectedParcel(b) ? 1 : 0;
        if (ra !== rb) return ra - rb;
        if (ra) return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
        return String(a.delivery_date || '').localeCompare(String(b.delivery_date || '')) ||
          String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });
      var ul = $('#pending-list');
      ul.innerHTML = list.map(function (p) {
        var reason = rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom);
        var isRejected = isRejectedParcel(p);
        var head = '<li><div class="title">' + esc(p.recipient_name) + ' ' + parcelStatusBadge(p) + '</div>' +
          '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + ' — ' + esc(p.address) + '</div>' +
          '<div>إجمالي المبلغ: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه</div>';
        if (isRejected) {
          return head +
            '<div>سبب الرفض: <b>' + esc(reason || '—') + '</b></div>' +
            '<div>حالة القضية: <b>مفتوحة — اقفلها من تاب «مرفوضات»</b></div>' +
            '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-green" data-goto="rejected">❌ اقفلها من مرفوضات</button>' +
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
          '<button type="button" class="btn btn-orange" data-quick-reschedule="' + p.id + '">🕐 تأجيل</button>' +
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
          '</div>' + postponeBoxHtml(p, pendingPostpone[p.id] || {}) + '</li>';
      }).join('');
      $('#pending-empty').style.display = list.length ? 'none' : '';
      $$('#pending-list [data-open-parcel]').forEach(function (btn) {
        btn.addEventListener('click', function () { currentParcelId = btn.dataset.openParcel; showScreen('parcel-detail'); });
      });
      $$('#pending-list [data-quick-delivered]').forEach(function (btn) {
        btn.addEventListener('click', function () { quickMark(btn.dataset.quickDelivered, 'delivered'); });
      });
      $$('#pending-list [data-quick-reschedule]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.dataset.quickReschedule;
          pendingPostpone[id] = pendingPostpone[id] || {};
          pendingPostpone[id].open = !pendingPostpone[id].open;
          renderPending();
        });
      });
      $$('#pending-list [data-postpone-choice]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.dataset.postponeChoice.split(':');
          var id = parts[0];
          pendingPostpone[id] = pendingPostpone[id] || { open: true };
          pendingPostpone[id].choice = parts[1];
          renderPending();
        });
      });
      $$('#pending-list [data-postpone-date]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var id = inp.dataset.postponeDate;
          pendingPostpone[id] = pendingPostpone[id] || {};
          pendingPostpone[id].date = inp.value;
        });
      });
      $$('#pending-list [data-confirm-postpone]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.dataset.confirmPostpone;
          var st = pendingPostpone[id] || {};
          var msg = $('[data-postpone-msg="' + id + '"]');
          var dt;
          if ((st.choice || 'tomorrow') === 'tomorrow') {
            dt = null; // quickPostponeTo بيحسب بكرة لوحده
          } else {
            var inp = $('[data-postpone-date="' + id + '"]');
            dt = (inp && inp.value) || st.date;
            if (!dt) { if (msg) { msg.textContent = 'اختار التاريخ.'; msg.className = 'form-msg err'; } return; }
          }
          delete pendingPostpone[id];
          if (dt) quickPostponeTo(id, dt);
          else dbGet('parcels', id).then(function (p) { if (p) quickPostponeTo(id, addDaysISO(parcelDay(p), 1)); });
        });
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
  // تعليم سريع من شاشة المعلّق: اتسلم / تأجيل لبكرة — من غير صور ولا ملاحظات
  function quickMark(parcelId, status) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: status,
        failure_reason: '', rejection_reason: '', rejection_custom: '',
        cod_collected: status === 'delivered' ? totalOf(p) : 0,
        note: '', photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.status = status;
      if (status === 'rescheduled') { p.rescheduled_from = parcelDay(p); p.delivery_date = addDaysISO(parcelDay(p), 1); }
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { if (status === 'delivered') armDeliveredUndo(parcelId); renderPending(); renderDashboard(); renderMyParcels(); });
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
  /* ---------- جولة 13 — بند 77: قفل قضية المرفوضة ----------
     "مرتجع" مبقتش حالة للشحنة — المرفوضة بتتقفل من تاب «مرفوضات»:
     (1) مرتجع للشركة، أو (2) غير ذلك + نص حر (مثلاً: إعدام).
     القفل بيتسجّل كحدث (status 'rejected' + ملاحظة "قفل القضية: …")
     وبيتزامن عادي. تغيير النتيجة = استدعاء تاني بنتيجة تانية،
     وفتح القضية تاني بيمسح النتيجة (reopenRejection). */
  function closeRejection(parcelId, outcome, note) {
    return dbGet('parcels', parcelId).then(function (p) {
      if (!p || !isRejectedParcel(p)) return false;
      var label = outcome === 'returned' ? 'مرتجع للشركة' : 'غير ذلك' + (note ? ': ' + note : '');
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'rejected',
        failure_reason: p.rejection_reason || p.failure_reason || '', rejection_reason: p.rejection_reason || p.failure_reason || '', rejection_custom: p.rejection_custom || '',
        cod_collected: 0, note: 'قفل القضية: ' + label, photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.rejection_outcome = outcome;
      p.rejection_outcome_note = outcome === 'other' ? (note || '') : '';
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); }).then(function () { return true; });
    }).then(function (ok) { if (ok) { renderRejected(); renderPending(); renderDashboard(); renderMyParcels(); } return ok; });
  }
  function reopenRejection(parcelId) {
    return dbGet('parcels', parcelId).then(function (p) {
      if (!p || !isRejectedParcel(p)) return false;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'rejected',
        failure_reason: p.rejection_reason || p.failure_reason || '', rejection_reason: p.rejection_reason || p.failure_reason || '', rejection_custom: p.rejection_custom || '',
        cod_collected: 0, note: 'فتح القضية تاني — رجعت مفتوحة', photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.rejection_outcome = null;
      p.rejection_outcome_note = '';
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); }).then(function () { return true; });
    }).then(function (ok) { if (ok) { renderRejected(); renderPending(); renderDashboard(); renderMyParcels(); } return ok; });
  }
  /* تعليق: لسه ما يعرفش دنيتها — ترجع معلقة (وتتنقل ليوم النهاردة) */
  function quickHold(parcelId) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'pending',
        failure_reason: '', rejection_reason: '', rejection_custom: '',
        cod_collected: 0, note: 'رجعت معلقة', photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.status = 'pending';
      p.failure_reason = ''; p.rejection_reason = ''; p.rejection_custom = '';
      p.rejection_outcome = null; p.rejection_outcome_note = '';
      p.delivery_date = todayISO();
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { renderPending(); renderDashboard(); renderMyParcels(); });
  }

  /* تراجع عن حالة اتعملت بالغلط (مثلاً "تم التسليم" بالغلط):
     الشحنة بترجع معلقة زي ما كانت، والعدادات والفلوس بترجع معاها. */
  function revertParcelStatus(parcelId) {
    if (lastDeliveredUndo.id === parcelId) lastDeliveredUndo = { id: null, until: 0 };
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      var ev = {
        id: uid(), parcel_id: p.id, user_id: currentUser.id, status: 'pending',
        failure_reason: '', rejection_reason: '', rejection_custom: '',
        cod_collected: 0, note: 'تراجع عن الحالة — رجعت معلقة', photo_data: '', lat: null, lng: null,
        event_at: new Date().toISOString(), synced_at: null
      };
      p.status = 'pending';
      p.failure_reason = ''; p.rejection_reason = ''; p.rejection_custom = '';
      p.rejection_outcome = null; p.rejection_outcome_note = '';
      p.return_reason = ''; p.return_custom = ''; p.rescheduled_from = null; // جولة 13 — بند 81: الفاضي null مش "" ("" بيرفضها Postgres في عمود date — 22007)
      p.delivery_date = todayISO();
      p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { renderPending(); renderDashboard(); renderMyParcels(); renderParcelDetail(); });
  }

  /* ============================================================
     الطرود: قايمة + إضافة + تفاصيل وتعليم
     ============================================================ */
  function parcelStatusBadge(p) {
    // جولة 13: شحنة قديمة 'returned' شارتها "مرفوضة" (قضيتها مقفولة).
    var st = p.status === 'returned' ? 'rejected' : p.status;
    return '<span class="badge ' + st + '">' + (STATUS_LABEL[st] || st) + '</span>';
  }
  function parcelCard(p, users, viewedDate, events) {
    var assignee = '';
    if (p.assigned_to) {
      var u = null; users.forEach(function (x) { if (x.id === p.assigned_to) u = x; });
      if (u) assignee = ' • مع: ' + esc(u.display_name);
    }
    var badge = viewedDate ? myParcelStatusBadge(p, viewedDate) : parcelStatusBadge(p);
    // جولة 12 — بند 74: المؤجلة يبان عليها يوم التأجيل الأصلي
    // (مؤجل من …) لما يومها ييجي، و"اتأجلت لـ …" قبل يومها.
    // جولة 15 — بند 13: سطر التأجيل من rescheduled_from مش من الحالة
    // المخزنة بس — عشان يفضل باين بعد ما تتقلب لمعلقة لما يومها ييجي.
    var reschedLine = '';
    var rf0 = rescheduledFromOf(p, events);
    if (viewedDate && rf0) {
      if (parcelDisplayStatus(p, viewedDate) === 'pending') reschedLine = '<div class="meta">(مؤجل من <b>' + fmtDateDMY(rf0) + '</b>)</div>';
      else if (parcelDisplayStatus(p, viewedDate) === 'rescheduled') reschedLine = '<div class="meta">اتأجلت لـ <b>' + fmtDateDMY(parcelDay(p)) + '</b></div>';
    }
    return '<li data-parcel-id="' + p.id + '" style="cursor:pointer">' +
      '<div class="title">' + esc(p.recipient_name) + ' ' + badge + '</div>' +
      '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + ' — ' + esc(p.address) + '</div>' +
      '<div class="meta">📞 ' + esc(p.recipient_phone || '—') + (p.awb ? ' • #' + esc(p.awb) : '') + assignee + '</div>' +
      reschedLine +
      '<div>إجمالي المبلغ: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه</div>' +
      '</li>';
  }

  function renderParcels() {
    if (!currentUser) return;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]);
      var list = parcels.slice();
      if (parcelsFilter === 'today') list = list.filter(function (p) { return parcelDay(p) === todayISO(); });
      else if (parcelsFilter === 'rejected') list = list.filter(function (p) { return isRejectedParcel(p); });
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
        '<div class="kv"><span>المركز</span><span>' + esc(p.district || '—') + '</span></div>' +
        '<div class="kv"><span>القرية</span><span>' + esc(villageLabel(p) || '—') + '</span></div>' +
        '<div class="kv"><span>تاريخ الاستلام من الشركة</span><span>' + niceDate(p.received_date || parcelDay(p)) + '</span></div>' +
        '<div class="kv"><span>تاريخ التسليم للعميل</span><span>' + niceDate(parcelDay(p)) + '</span></div>' +
        '<div class="kv"><span>مع مين دلوقتي</span><span>' + assignee + '</span></div>' +
        '<div class="kv"><span>محاولات فاشلة</span><b>' + attempts + ' من 3</b></div>' +
        '<div style="margin-top:10px">إجمالي مبلغ الشحنة: <span class="big">' + fmtInt(totalOf(p)) + '</span> جنيه</div>' +
        (isRejectedParcel(p) ? '<div>سبب الرفض: <b>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + '</b></div><div>حالة القضية: <b>' + esc(rejectionOutcomeLabel(p)) + '</b></div>' : '') +
        (p.status === 'rescheduled' ? '<div>اتأجلت لـ <b>' + fmtDateDMY(parcelDay(p)) + '</b></div>' : '') +
        '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">' +
        (p.recipient_phone ? '<a class="btn btn-green" href="' + telLink(p.recipient_phone) + '">📞 اتصل بالعميل</a>' : '') +
        (p.recipient_phone ? '<a class="btn btn-secondary" href="' + waLink(p.recipient_phone) + '" target="_blank" rel="noopener">💬 واتساب</a>' : '') +
        '<a class="btn btn-secondary" href="' + mapsQuery(p) + '" target="_blank" rel="noopener">🗺️ جوجل مابس</a>' +
        '</div>' +
        '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">' +
        '<button type="button" class="btn btn-secondary" id="pd-edit-btn">✏️ تعديل بيانات الشحنة</button>' +
        ((p.status === 'delivered' || p.status === 'rejected' || p.status === 'rescheduled') ? '<button type="button" class="btn btn-secondary" id="pd-revert-btn">↩️ تراجع عن الحالة دي</button>' : '') +
        '</div></div>';
      $('#parcel-detail').innerHTML = html;
      var edBtn = $('#pd-edit-btn'); if (edBtn) edBtn.addEventListener('click', function () { openParcelEdit(currentParcelId); });
      var rvBtn = $('#pd-revert-btn'); if (rvBtn) rvBtn.addEventListener('click', function () { revertParcelStatus(currentParcelId); });
      $('#pd-cod').value = p.cod_amount || '';
      // تاريخ التأجيل: بيتملا من الطرد نفسه
      var rd2 = $('#pd-reschedule-date'); if (rd2) rd2.value = addDaysISO(parcelDay(p), 1);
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
          note: ($('#pd-note').value || ''), photo_data: photo || '', lat: null, lng: null,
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
        var reschedDate = '';
        if (status === 'rescheduled') {
          // هتطلع بكرة ولا بتاريخ تاني؟ — التاريخ من الخانة (بكرة افتراضي)
          reschedDate = ($('#pd-reschedule-date') || {}).value || addDaysISO(parcelDay(p), 1);
          p.rescheduled_from = parcelDay(p);
          p.delivery_date = reschedDate;
        }
        p.updated_at = new Date().toISOString();
        return saveRecord('parcels', p).then(function () {
          if (status === 'delivered') armDeliveredUndo(currentParcelId); // جولة 15 — بند 6: تراجع 10 ثواني من شحناتي
          var label = status === 'rejected' ? 'مرفوضة' : (STATUS_LABEL[status] || status);
          msg.textContent = '✅ اتسجل: ' + label + (status === 'rejected' ? ' — هتلاقيها في «الحاجات المعلّقة»' : status === 'rescheduled' ? ' — اتنقلت لـ ' + fmtDateDMY(reschedDate) : '');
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
    maybePullOnUsersScreen();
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

  /* ---------- جولة 13 — بند 69: إيقاف مؤقت / مسح مستخدم ----------
     للأدمن الرئيسي بس. ممنوع: يوقّف أو يمسح نفسه، يوقّف أو يمسح
     الأدمن الرئيسي. الأدمن المشارك (co-admin) يتوقّف ويتمسح عادي.
     المسح بيمسح سجل المستخدم بس — شحناته وأحداثه بتفضل في التقارير
     (دي سجلات وفلوس الأدمن)، والمندوب اللي سجله مش موجود بيظهر
     في التقارير باسم "مستخدم محذوف" (withDeletedCouriers)؛
     واللي تحته بيطلعوا لفوق لأبوه اللي كان فوقه (أو للأدمن الرئيسي
     لو مفيش). ملحوظة مستقبلية (مش تنفيذ دلوقتي): حالة دفع/اشتراك
     لكل مستخدم (دفع ولا مدفعش). */
  function suspendUser(userId, suspend) {
    if (!isMainAdmin(currentUser)) { alert('الإيقاف للأدمن الرئيسي بس.'); return; }
    if (String(userId) === String(currentUser.id)) { alert('⛔ مينفعش توقّف نفسك.'); return; }
    dbGet('users', userId).then(function (u) {
      if (!u) return;
      if (u.role === 'main_admin') { alert('⛔ مستحيل توقّف الأدمن الرئيسي (ESLAM).'); return; }
      u.suspended = !!suspend; u.updated_at = new Date().toISOString();
      return saveRecord('users', u).then(function () { return u; });
    }).then(function (u) {
      if (!u) return;
      alert(suspend ? ('✅ ' + u.display_name + ' اتوقف مؤقتًا — مش هيقدر يدخل لحد ما تشغّله تاني.') : ('✅ ' + u.display_name + ' رجع يشتغل تاني — يقدر يدخل عادي.'));
      renderUsers(); renderAdmin();
    });
  }
  function deleteUserByAdmin(userId) {
    if (!isMainAdmin(currentUser)) { alert('المسح للأدمن الرئيسي بس.'); return; }
    if (String(userId) === String(currentUser.id)) { alert('⛔ مينفعش تمسح نفسك.'); return; }
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], parcels = all[1];
      var u = null; users.forEach(function (x) { if (x.id === userId) u = x; });
      if (!u) return;
      if (u.role === 'main_admin') { alert('⛔ مستحيل تمسح الأدمن الرئيسي (ESLAM).'); return; }
      var shipCount = parcels.filter(function (p) { return p.created_by === userId || p.assigned_to === userId || p.handed_to === userId; }).length;
      var subs = users.filter(function (x) { return x.parent_id === userId; });
      var mainAdmin = null; users.forEach(function (x) { if (x.role === 'main_admin') mainAdmin = x; });
      var newParent = u.parent_id || (mainAdmin ? mainAdmin.id : currentUser.id);
      var ok = confirm('⚠️ هتمسح ' + u.display_name + ' (' + (u.username || '') + ') من البرنامج خالص؟\n' +
        '• شحناته: ' + shipCount + ' شحنة — هتفضل في التقارير (سجلات وفلوس).\n' +
        '• اللي تحته: ' + subs.length + ' مستخدم — هيطلعوا لفوق لـ ' + (u.parent_id ? 'اللي كان فوقه' : 'الأدمن الرئيسي') + '.\n' +
        'القرار ده نهائي — المستخدم نفسه مش هيرجع.');
      if (!ok) return;
      var chain = Promise.resolve();
      subs.forEach(function (s) {
        chain = chain.then(function () {
          s.parent_id = newParent; s.updated_at = new Date().toISOString();
          return saveRecord('users', s);
        });
      });
      return chain.then(function () { return deleteRecord('users', userId); }).then(function () {
        alert('✅ ' + u.display_name + ' اتمسح من البرنامج — شحناته لسه في التقارير باسم "مستخدم محذوف".');
        renderUsers(); renderAdmin();
      });
    });
  }
  /* سجلات مناديب اتمسحت: أي id بيتشاور عليه في الشحنات/الأحداث
     وملوش سجل مستخدم يظهر في التقارير باسم "مستخدم محذوف" —
     عشان الفلوس والشغل ميتوهوش من التقرير لما الأدمن يمسح حد. */
  function withDeletedCouriers(users, parcels, events) {
    var known = {};
    users.forEach(function (u) { known[String(u.id)] = true; });
    var orphans = {};
    function note(id) { if (id != null && String(id) !== '' && !known[String(id)]) orphans[String(id)] = true; }
    (parcels || []).forEach(function (p) { note(p.created_by); note(p.assigned_to); note(p.handed_to); });
    (events || []).forEach(function (e) { note(e.user_id); });
    var out = users.slice();
    Object.keys(orphans).forEach(function (id) {
      out.push({ id: id, username: '', display_name: 'مستخدم محذوف', role: 'courier', parent_id: null, active: true, suspended: false, code: '' });
    });
    return out;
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
  /* تعديل شحنة موجودة: زرار "تعديل" بيفتح فورم الإضافة مملي
     ببيانات الشحنة، والحفظ بيحدّثها بدل ما يعمل شحنة جديدة. */
  var editingParcelId = null;
  var editingParcel = null;
  /* جولة 12 — بند 75: اختيار الحالة جوه فورم التعديل —
     عشان الدوسة الغلط تتصلّح من التعديل نفسه (من تم التسليم
     لتم الرفض، أو تأجيل بتاريخ جديد، أو رجوعها معلقة).
     الحالة بتتطبق مع الحفظ، وبتتسجّل كحدث زي باقي المسارات. */
  var editStatusChoice = null; // {status, reason, custom, returnReason, returnCustom, postponeChoice, postponeDate}
  function openParcelEdit(parcelId) {
    dbGet('parcels', parcelId).then(function (p) {
      if (!p) return;
      editingParcelId = p.id; editingParcel = p;
      showScreen('parcel-add');
    });
  }
  function fillParcelFormFromParcel(p) {
    var f = $('#parcel-form'); if (!f) return;
    var nm = $('#p-name'); if (nm) nm.value = p.recipient_name || '';
    var ph = $('#p-phone'); if (ph) ph.value = p.recipient_phone || '';
    var ad = $('#p-address'); if (ad) ad.value = p.address || '';
    var aw = $('#p-awb'); if (aw) aw.value = p.awb || '';
    var cs = $('#p-center');
    if (cs) { cs.value = p.district || ''; cs.dispatchEvent(new Event('change')); }
    var vs = $('#p-village');
    if (vs) {
      if (p.village === 'other') {
        vs.value = 'other';
        var w = $('#p-village-custom-wrap'); if (w) w.hidden = false;
        var vc = $('#p-village-custom'); if (vc) vc.value = p.village_custom || '';
      } else if (p.village) {
        fillVillageOptions(vs, p.district, '');
        vs.value = p.village;
      }
    }
    var rd = $('#p-received-date'); if (rd) rd.value = p.received_date || parcelDay(p);
    var dd = $('#p-delivery-date'); if (dd) dd.value = parcelDay(p);
    var pt = $('#p-total'); if (pt) pt.value = totalOf(p);
    var sub = $('#parcel-form button[type="submit"]'); if (sub) sub.textContent = '💾 احفظ التعديل';
    var tools = $('#parcel-edit-tools'); if (tools) tools.hidden = false;
    var st = $('#parcel-edit-status'); if (st) st.textContent = 'الحالة دلوقتي: ' + (STATUS_LABEL[p.status] || p.status);
    // جولة 12 — بند 75: اختيار الحالة يبدأ من الحالة الحالية
    editStatusChoice = {
      status: p.status, reason: p.rejection_reason || p.failure_reason || '', custom: p.rejection_custom || '',
      postponeChoice: 'tomorrow', postponeDate: addDaysISO(parcelDay(p), 1)
    };
    renderEditStatusBox();
    var rv = $('#parcel-edit-revert');
    if (rv) rv.hidden = !(p.status === 'delivered' || p.status === 'rejected' || p.status === 'rescheduled');
    var msg = $('#parcel-msg');
    if (msg) { msg.textContent = 'بتعدّل شحنة ' + (p.recipient_name || '') + ' — غيّر اللي عايزه واحفظ.'; msg.className = 'form-msg'; }
  }
  /* جولة 12 — بند 75: رسم صندوق تغيير الحالة في فورم التعديل —
     الشيبس + صندوق السبب (رفض) أو صندوق التاريخ (تأجيل)
     على حسب الحالة المختارة. */
  function renderEditStatusBox() {
    var ch = editStatusChoice; if (!ch) return;
    var p = editingParcel;
    $$('#parcel-edit-status-box [data-edit-status]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.editStatus === ch.status)); });
    var st = $('#parcel-edit-status');
    if (st && p) {
      st.textContent = ch.status === p.status
        ? 'الحالة دلوقتي: ' + (STATUS_LABEL[p.status] || p.status)
        : 'الحالة دلوقتي: ' + (STATUS_LABEL[p.status] || p.status) + ' — هتتغير لـ: ' + (STATUS_LABEL[ch.status] || ch.status);
    }
    var rj = $('#parcel-edit-reject-box');
    if (rj) {
      rj.hidden = ch.status !== 'rejected';
      if (ch.status === 'rejected') {
        rj.innerHTML = '<p class="muted">سبب الرفض — اختار واحد (إجباري):</p>' +
          '<div class="reason-grid">' + (uiText.rejection_reasons || []).map(function (r) {
            return '<button type="button" class="reason-btn" data-edit-reason="' + esc(r.key) + '" aria-pressed="' + String(ch.reason === r.key) + '"><span class="ico">' + esc(r.icon || '❌') + '</span>' + esc(r.label) + '</button>';
          }).join('') +
          '<button type="button" class="reason-btn other" data-edit-reason="other" aria-pressed="' + String(ch.reason === 'other') + '"><span class="ico">✏️</span>' + esc(uiText.rejection_other_label || 'غير ذلك') + '</button></div>' +
          '<div' + (ch.reason === 'other' ? '' : ' hidden') + '><label>اكتب السبب بنفسك</label>' +
          '<input type="text" id="parcel-edit-reject-custom" value="' + esc(ch.custom || '') + '"></div>';
      }
    }
    var rs = $('#parcel-edit-reschedule-box');
    if (rs) {
      rs.hidden = ch.status !== 'rescheduled';
      if (ch.status === 'rescheduled') {
        $$('#parcel-edit-reschedule-box [data-edit-postpone-choice]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.editPostponeChoice === (ch.postponeChoice || 'tomorrow'))); });
        var w = $('#parcel-edit-postpone-date-wrap'); if (w) w.hidden = (ch.postponeChoice || 'tomorrow') !== 'date';
        var inp = $('#parcel-edit-postpone-date'); if (inp && !inp.value) inp.value = ch.postponeDate || '';
      }
    }
    var m = $('#parcel-edit-status-msg'); if (m) { m.textContent = ''; m.className = 'form-msg'; }
  }
  /* تطبيق تغيير الحالة من فورم التعديل على الشحنة + تسجيله كحدث
     (نفس قواعد المسارات السريعة: رفض بسبب، تأجيل بتاريخ، معلقة
     بتصفير الأسباب، مسلّمة بتحصيل إجمالي المبلغ).
     بترجّع الحدث (أو null لو مفيش تغيير) — والحفظ نفسه بيكمله
     الـ submit اللي بيناديها. */
  function buildEditStatusEvent(parcel, ch, oldStatus) {
    var target = parcel.delivery_date;
    if (ch.status === 'rescheduled') {
      target = (ch.postponeChoice || 'tomorrow') === 'date' ? (ch.postponeDate || '') : addDaysISO(parcelDay(parcel), 1);
    }
    // مفيش تغيير في الحالة (ولا في تاريخ التأجيل) — متحققش من
    // حاجة ومتسجّلش حدث (عشان تعديل حقل عادي في شحنة مرفوضة
    // قديمة من غير سبب ميتعطّلش).
    if (ch.status === oldStatus && !(ch.status === 'rescheduled' && target !== parcel.delivery_date)) return null;
    if (ch.status === 'rescheduled' && !target) return { error: 'اختار تاريخ التأجيل.' };
    if (ch.status === 'rejected' && !ch.reason) return { error: 'اختار سبب الرفض الأول — إجباري.' };
    if (ch.status === 'rejected' && ch.reason === 'other' && !(ch.custom || '').trim()) return { error: 'اكتب سبب الرفض بنفسك.' };
    var ev = {
      id: uid(), parcel_id: parcel.id, user_id: currentUser.id, status: ch.status,
      failure_reason: '', rejection_reason: '', rejection_custom: '',
      cod_collected: 0, note: 'تعديل الحالة من فورم التعديل', photo_data: '', lat: null, lng: null,
      event_at: new Date().toISOString(), synced_at: null
    };
    if (ch.status === 'delivered') {
      ev.cod_collected = totalOf(parcel);
      parcel.failure_reason = ''; parcel.rejection_reason = ''; parcel.rejection_custom = '';
      parcel.rejection_outcome = null; parcel.rejection_outcome_note = '';
      parcel.return_reason = ''; parcel.return_custom = '';
    } else if (ch.status === 'rejected') {
      ev.failure_reason = ch.reason; ev.rejection_reason = ch.reason; ev.rejection_custom = ch.custom || '';
      parcel.failure_reason = ch.reason; parcel.rejection_reason = ch.reason; parcel.rejection_custom = ch.custom || '';
      parcel.rejection_outcome = null; parcel.rejection_outcome_note = '';
      parcel.return_reason = ''; parcel.return_custom = '';
    } else if (ch.status === 'rescheduled') {
      ev.note = 'اتأجلت لـ ' + target;
      parcel.rescheduled_from = parcelDay(parcel);
      parcel.delivery_date = target;
      parcel.failure_reason = ''; parcel.rejection_reason = ''; parcel.rejection_custom = '';
      parcel.rejection_outcome = null; parcel.rejection_outcome_note = '';
      parcel.return_reason = ''; parcel.return_custom = '';
    } else { // pending — تراجع عن الحالة (زي زرار التراجع)
      ev.note = 'رجعت معلقة';
      parcel.failure_reason = ''; parcel.rejection_reason = ''; parcel.rejection_custom = '';
      parcel.rejection_outcome = null; parcel.rejection_outcome_note = '';
      parcel.return_reason = ''; parcel.return_custom = ''; parcel.rescheduled_from = null; // جولة 13 — بند 81: الفاضي null مش "" (22007)
      parcel.delivery_date = todayISO();
    }
    parcel.status = ch.status;
    parcel.updated_at = new Date().toISOString();
    return { event: ev };
  }
  function resetParcelFormMode() {
    editingParcelId = null; editingParcel = null;
    editStatusChoice = null;
    var sub = $('#parcel-form button[type="submit"]'); if (sub) sub.textContent = '💾 احفظ الشحنة';
    var tools = $('#parcel-edit-tools'); if (tools) tools.hidden = true;
    var pick = $('#p-address-pick'); if (pick) pick.hidden = true;
  }
  function initParcelForm() {
    if (!currentUser) return;
    var gov = $('#p-governorate'); if (gov) gov.value = 'المنوفية';
    var centerSel = $('#p-center'), villageSel = $('#p-village');
    fillSelect(centerSel, MONUFIA_CENTERS, 'اختار المركز');
    // جاي من "تعديل"؟ املى الفورم من الشحنة — بعد ما الخيارات اتملت عشان المركز والقرية يظهروا
    if (editingParcel) { fillParcelFormFromParcel(editingParcel); } else { resetParcelFormMode(); }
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
    // بند 73: شحنة جديدة بتتضاف "النهاردة" — تاريخ الاستلام والتسليم
    // الافتراضي لازم يبقى النهاردة، مش shipmentsDate (تاريخ شاشة
    // "شحنات اليوم"/الرئيسية اللي المستخدم ممكن يكون بيتصفّحه).
    // القاعدة القديمة كانت بتورّث تاريخ مستقبلي متصفَّح (مثلاً 2/12)
    // لشحنة اتضافت 29/11، فكانت بتختفي من شحناتي يوم 29/11 خالص.
    var rd = $('#p-received-date'); if (rd && !rd.value) rd.value = todayISO();
    var dd = $('#p-delivery-date'); if (dd && !dd.value) dd.value = todayISO();
    // عميل محفوظ؟ اكتب التليفون يظهر لك على طول وتختاره
    var ph = $('#p-phone');
    if (ph && !ph.dataset.bound) {
      ph.dataset.bound = '1';
      ph.addEventListener('input', function () {
        var sug = $('#p-customer-suggest');
        if (!sug) return;
        var v = ph.value.trim();
        if (v.replace(/\D/g, '').length < 6) { sug.innerHTML = ''; return; }
        findCustomersByPhone(v).then(function (matches) {
          if (!matches.length) { sug.innerHTML = ''; return; }
          sug.innerHTML = matches.slice(0, 3).map(function (c) {
            return '<div style="margin-top:6px">👤 العميل ده متسجل: <b>' + esc(c.name) + '</b> — ' + esc(c.address || '') +
              ' <button type="button" class="btn btn-secondary" data-pick-customer="' + c.id + '" style="min-height:40px;padding:4px 10px">اختاره</button></div>';
          }).join('');
          $$('#p-customer-suggest [data-pick-customer]').forEach(function (b) {
            b.addEventListener('click', function () {
              var c = null; matches.forEach(function (x) { if (x.id === b.dataset.pickCustomer) c = x; });
              if (c) { fillParcelFormFromCustomer(c); sug.innerHTML = '<span class="form-msg ok">✅ اتملى من العميل المحفوظ.</span>'; }
            });
          });
        });
      });
    }
    // جاي من تاب "عملاء"؟ املى الفورم من العميل
    if (prefillCustomer) {
      var pc = prefillCustomer; prefillCustomer = null;
      if (ph) ph.value = pc.phone || '';
      fillParcelFormFromCustomer(pc);
    }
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
      p.status = 'rescheduled'; p.rescheduled_from = parcelDay(p); p.delivery_date = dateISO; p.updated_at = new Date().toISOString();
      return saveRecord('parcels', p).then(function () { return saveRecord('events', ev); });
    }).then(function () { renderMyParcels(); renderDashboard(); });
  }

  /* ---------- شحناتي: قايمة كل شحناتي — رقم + اسم + تليفون + الحالة ----------
     الرقم ترتيب التسجيل (1، 2، 3...). دوس على الحالة تختار: تم التسليم /
     مؤجل (بتاريخ) / مرفوض (بسبب). اللي اتسلم بيتحسب في فلوس اليوم. */
  /* في "شحناتي" الحالة اللي لسه ما اتحددتش بتتقال "معلقة" — مش "مستلم"
     (الاسم القديم بتاع pending كان معناه "استلمها من الشركة"). */
  function myParcelStatusBadge(p, viewedDate) {
    if (parcelDisplayStatus(p, viewedDate) === 'pending' || p.status === 'assigned') return '<span class="badge st-pending">معلقة ⏳</span>';
    return parcelStatusBadge(p);
  }
  var myParcelsAction = {}; // parcelId -> { mode, reason, custom, postponeChoice, postponeDate }
  var myParcelsFilter = 'all';
  var myParcelsSearch = '';
  var myParcelsDate = todayISO(); // التاريخ المختار في شحناتي (افتراضي النهاردة)
  var myParcelsDateTouched = false; // المستخدم اختار تاريخ بنفسه في شحناتي؟
  function myParcelsMatches(p, q) {
    if (!q) return true;
    var hay = [p.recipient_name, p.recipient_phone, p.address, villageLabel(p), p.district, p.awb].filter(Boolean).join(' ');
    return normalizeUsername(hay).indexOf(normalizeUsername(q)) !== -1;
  }
  /* الفلترة في شحناتي: الدوس على رقم في الملخص أو على الشيب يفلتر القايمة */
  function setMyParcelsFilter(f) {
    myParcelsFilter = f;
    $$('#my-parcels-filter .chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.filter === f)); });
    renderMyParcels();
  }
  /* ---------- مسح شحنة واحدة يدويًا (جولة 7 — بند 61، عدّله بند 64) ----------
     شغله اللي دخّله بإيده بيمسحه هو بنفسه بس، واحدة واحدة — من جوه فورم
     التعديل بس (مش من صف شحناتي): تأكيد باسم الشحنة، والمسح يشيل الشحنة
     دي بس + أحداثها وتعييناتها (وبيتزامن المسح للسحابة بأمر delete) —
     وميمسش أي شحنة تانية. العميل نفسه مبيتمسحش (ممكن يكون ليه شحنات تانية). */
  function deleteOneParcel(parcelId) {
    return dbGet('parcels', parcelId).then(function (p) {
      if (!p) return false;
      if (!confirm('هتمسح الشحنة دي نهائيًا؟\n' + (p.recipient_name || '') + (p.awb ? ' — #' + p.awb : '') + ' — ' + fmtInt(totalOf(p)) + ' جنيه\n(هيتمسح معاها أحداثها وتعييناتها، وبس — باقي الشحنات زي ما هي.)')) return false;
      return Promise.all([dbGetAll('events'), dbGetAll('assignments')]).then(function (all) {
        var chain = Promise.resolve();
        all[0].filter(function (e) { return e.parcel_id === parcelId; }).forEach(function (e) {
          chain = chain.then(function () { return deleteRecord('events', e.id); });
        });
        all[1].filter(function (a) { return a.parcel_id === parcelId; }).forEach(function (a) {
          chain = chain.then(function () { return deleteRecord('assignments', a.id); });
        });
        return chain.then(function () { return deleteRecord('parcels', parcelId); });
      }).then(function () {
        if (myParcelsAction[parcelId]) delete myParcelsAction[parcelId];
        renderMyParcels();
        return true;
      });
    });
  }

  function renderMyParcels() {
    if (!currentUser) return;
    // لو المستخدم لسه مختارش تاريخ في شحناتي، ابدأ بتاريخ الرئيسية
    // (هو ده اللي اختاره هناك — لو مغيرش حاجة يبقى النهاردة).
    if (!myParcelsDateTouched) myParcelsDate = dashDate;
    var dd = $('#my-parcels-date');
    if (dd) { if (!dd.value || dd.value !== myParcelsDate) dd.value = myParcelsDate; }
    var dline = $('#my-parcels-date-line');
    if (dline) dline.textContent = '📅 اليوم: ' + fmtDateDMY(myParcelsDate) + ' — ' + niceDate(myParcelsDate);
    flipRescheduledDue().then(function () {
      return Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]);
    }).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]), events = all[2];
      var dayList = parcels.filter(function (p) { return parcelDayMatches(p, myParcelsDate); });
      function sum(arr) { var t = 0; arr.forEach(function (p) { t += totalOf(p); }); return t; }
      var delivered = dayList.filter(function (p) { return parcelDisplayStatus(p, myParcelsDate) === 'delivered'; });
      var pending = dayList.filter(function (p) { return parcelDisplayStatus(p, myParcelsDate) === 'pending' || p.status === 'assigned'; });
      var rejected = dayList.filter(function (p) { return parcelDisplayStatus(p, myParcelsDate) === 'rejected'; });
      var rescheduled = dayList.filter(function (p) { return parcelDisplayStatus(p, myParcelsDate) === 'rescheduled'; });
      var returnedBack = rejected.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
      var totalLbl = myParcelsDate === todayISO() ? 'إجمالي شحنات اليوم' : 'إجمالي شحنات ' + fmtDateDMY(myParcelsDate);
      var sumEl = $('#my-parcels-summary');
      if (sumEl) sumEl.innerHTML =
        '<button type="button" class="stat stat-btn" data-my-summary-filter="all"><div class="num">' + fmtInt(dayList.length) + '</div><div class="lbl">' + esc(totalLbl) + '</div></button>' +
        '<button type="button" class="stat stat-btn green" data-my-summary-filter="delivered"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">تم التسليم ✓</div></button>' +
        '<button type="button" class="stat stat-btn amber" data-my-summary-filter="pending"><div class="num">' + fmtInt(pending.length) + '</div><div class="lbl">معلقة ⏳</div></button>' +
        '<button type="button" class="stat stat-btn red" data-my-summary-filter="rejected"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">مرفوضة ✗</div><div class="sub">مرتجع للشركة: ' + fmtInt(returnedBack.length) + '</div></button>' +
        '<button type="button" class="stat stat-btn" data-my-summary-filter="rescheduled"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">مؤجلة</div></button>';
      $$('#my-parcels-summary [data-my-summary-filter]').forEach(function (b) { b.addEventListener('click', function () { setMyParcelsFilter(b.dataset.mySummaryFilter); }); });
      parcels.sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); });
      // القايمة شحنات اليوم المختار بس (تاريخ التسليم أو يوم التأجيل) —
      // المسلّمة من يوم تاني متظهرش هنا (تتشاف من التقرير أو بتاريخ يومها).
      var list = parcels.filter(function (p) { return parcelDayMatches(p, myParcelsDate); }).filter(function (p) {
        if (myParcelsFilter === 'delivered') return parcelDisplayStatus(p, myParcelsDate) === 'delivered';
        if (myParcelsFilter === 'pending') return parcelDisplayStatus(p, myParcelsDate) === 'pending' || p.status === 'assigned';
        if (myParcelsFilter === 'rejected') return parcelDisplayStatus(p, myParcelsDate) === 'rejected';
        if (myParcelsFilter === 'rescheduled') return parcelDisplayStatus(p, myParcelsDate) === 'rescheduled';
        return true;
      }).filter(function (p) { return myParcelsMatches(p, myParcelsSearch); });
      var countEl = $('#my-parcels-count');
      if (countEl) countEl.textContent = 'عندك ' + fmtInt(dayList.length) + ' شحنة في ' + (myParcelsDate === todayISO() ? 'النهاردة' : fmtDateDMY(myParcelsDate)) + ' — دوس على الشحنة وعلّم عليها (تسليم / رفض / تأجيل / تعليق).';
      var emptyEl = $('#my-parcels-empty');
      if (emptyEl) emptyEl.textContent = dayList.length ? '' : (myParcelsDate === todayISO() ? 'لسه مفيش شحنات — ضيف شحنة من تاب «إضافة شحنة».' : 'مفيش شحنات في التاريخ ده.');
      var ul = $('#my-parcels-list');
      ul.innerHTML = list.map(function (p, i) {
        var n = i + 1;
        var dispStatus = parcelDisplayStatus(p, myParcelsDate);
        // جولة 12 — بند 75: الصف بيتقفل على حسب الحالة *المعروضة* في
        // اليوم المعروض (مش المخزنة): مسلّمة/مرفوضة/مؤجلة →
        // سطر واحد (الاسم + التليفون + الحالة) من غير اختيارات،
        // و"تعديل" بس هي اللي بتفضل. المعلقة بس هي اللي اختياراتها
        // ظاهرة. المؤجلة بتبان مقفولة في يوم تأجيلها، ومفتوحة
        // بالاختيارات في يومها الجديد (وهي معلقة هناك).
        var isCollapsed = dispStatus === 'delivered' || dispStatus === 'rejected' || dispStatus === 'rescheduled';
        var st = myParcelsAction[p.id] || {};
        var reschedFrom = rescheduledFromOf(p, events);
        if (isCollapsed) {
          var doneHead = '<li class="parcel-row parcel-row-done" data-parcel-id="' + p.id + '">' +
            '<div class="pr-line1"><span class="pr-num">#' + n + '</span><span class="pr-name">' + esc(p.recipient_name) + '</span><span class="pr-phone">📞 ' + esc(p.recipient_phone || '—') + '</span>' + myParcelStatusBadge(p, myParcelsDate) +
            '<button type="button" class="btn btn-secondary btn-sm" data-my-edit="' + p.id + '">✏️ تعديل</button></div>' +
            // جولة 15 — بند 6: الكارت المقفول يرجّع المبلغ والعنوان ورقم الشحنة بخط صغير
            '<div class="pr-line2">💰 ' + fmtInt(totalOf(p)) + ' جنيه • 📍 ' + esc(p.address || '') + (p.awb ? ' • #' + esc(p.awb) : '') + '</div>';
          if (dispStatus === 'delivered' && undoVisibleFor(p.id)) {
            doneHead += '<div style="margin-top:8px"><button type="button" class="btn btn-secondary" data-my-revert="' + p.id + '">↩️ تراجع عن التسليم</button></div>';
          }
          if (isRejectedParcel(p)) {
            doneHead += '<div class="pr-line3">سبب الرفض: <b>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + '</b>' + (isRejectionClosed(p) ? ' • حالة القضية: <b>' + esc(rejectionOutcomeLabel(p)) + '</b>' : '') + '</div>';
          }
          if (dispStatus === 'rescheduled') {
            doneHead += '<div class="pr-line3">اتأجلت لـ <b>' + fmtDateDMY(parcelDay(p)) + '</b>' + (reschedFrom ? ' (مؤجل من <b>' + fmtDateDMY(reschedFrom) + '</b>)' : '') + '</div>';
          }
          return doneHead + '</li>';
        }
        var head = '<li class="parcel-row" data-parcel-id="' + p.id + '">' +
          '<div class="pr-line1"><span class="pr-num">#' + n + '</span><span class="pr-name">' + esc(p.recipient_name) + '</span>' + myParcelStatusBadge(p, myParcelsDate) + '<span class="pr-amt">' + fmtInt(totalOf(p)) + ' جنيه</span></div>' +
          '<div class="pr-line2">📞 ' + esc(p.recipient_phone || '—') + (p.awb ? ' • #' + esc(p.awb) : '') + ' • ' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + '</div>';
        // جولة 12 — بند 74 + جولة 15 — بند 13: المؤجلة اللي يومها جه
        // بتبان معلقة، ومكتوب عليها بين قوسين (مؤجل من يوم التأجيل) —
        // من rescheduled_from مش من الحالة المخزنة (بتتقلب معلقة عند يومها).
        if (reschedFrom && dispStatus === 'pending') {
          head += '<div class="pr-line3">(مؤجل من <b>' + fmtDateDMY(reschedFrom) + '</b>)</div>';
        }
        var box = '';
        if (st.mode === 'postpone') {
          var choice = st.postponeChoice || 'tomorrow';
          var tomorrow = addDaysISO(parcelDay(p), 1);
          box = '<div style="margin-top:10px"><p class="muted">هتطلع بكرة ولا بتاريخ تاني؟</p>' +
            '<div class="chip-row" role="group" aria-label="ميعاد التأجيل">' +
            '<button type="button" class="chip" data-my-postpone-choice="' + p.id + ':tomorrow" aria-pressed="' + String(choice === 'tomorrow') + '">بكرة (' + fmtDateDMY(tomorrow) + ')</button>' +
            '<button type="button" class="chip" data-my-postpone-choice="' + p.id + ':date" aria-pressed="' + String(choice === 'date') + '">تاريخ تاني</button></div>' +
            '<div' + (choice === 'date' ? '' : ' hidden') + '><label>اختار التاريخ</label>' +
            '<input type="date" data-my-postpone-date="' + p.id + '" value="' + (st.postponeDate || tomorrow) + '" lang="ar"></div>' +
            '<p class="form-msg" data-my-postpone-msg="' + p.id + '" role="status" aria-live="polite"></p>' +
            '<button type="button" class="btn btn-orange btn-block" data-confirm-my-postpone="' + p.id + '">🕐 تأكيد التأجيل</button></div>';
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
          '<div class="my-row-actions">' +
          '<button type="button" class="btn btn-green btn-sm" data-my-delivered="' + p.id + '">✅ تم التسليم</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-my-reject="' + p.id + '">❌ مرفوض</button>' +
          '<button type="button" class="btn btn-orange btn-sm" data-my-postpone="' + p.id + '">🕐 تأجيل</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-my-hold="' + p.id + '">⏳ تعليق</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-my-edit="' + p.id + '">✏️ تعديل</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-my-open="' + p.id + '">فتح الشحنة</button>' +
          '</div>' + box + '</li>';
      }).join('');
      $('#my-parcels-empty').style.display = list.length ? 'none' : '';
      $$('#my-parcels-list [data-my-edit]').forEach(function (b) { b.addEventListener('click', function () { openParcelEdit(b.dataset.myEdit); }); });
      $$('#my-parcels-list [data-my-revert]').forEach(function (b) { b.addEventListener('click', function () { revertParcelStatus(b.dataset.myRevert); }); });
      $$('#my-parcels-list [data-my-delivered]').forEach(function (b) { b.addEventListener('click', function () { quickMark(b.dataset.myDelivered, 'delivered'); }); });
      $$('#my-parcels-list [data-my-open]').forEach(function (b) { b.addEventListener('click', function () { currentParcelId = b.dataset.myOpen; showScreen('parcel-detail'); }); });
      $$('#my-parcels-list [data-my-hold]').forEach(function (b) { b.addEventListener('click', function () { quickHold(b.dataset.myHold); }); });
      $$('#my-parcels-list [data-my-postpone]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.myPostpone; myParcelsAction[id] = { mode: (myParcelsAction[id] && myParcelsAction[id].mode === 'postpone') ? '' : 'postpone' }; renderMyParcels(); }); });
      $$('#my-parcels-list [data-my-reject]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.myReject; myParcelsAction[id] = { mode: (myParcelsAction[id] && myParcelsAction[id].mode === 'reject') ? '' : 'reject' }; renderMyParcels(); }); });
      $$('#my-parcels-list [data-my-postpone-choice]').forEach(function (b) { b.addEventListener('click', function () { var parts = b.dataset.myPostponeChoice.split(':'); var id = parts[0]; myParcelsAction[id] = myParcelsAction[id] || { mode: 'postpone' }; myParcelsAction[id].postponeChoice = parts[1]; renderMyParcels(); }); });
      $$('#my-parcels-list [data-my-postpone-date]').forEach(function (inp) { inp.addEventListener('change', function () { var id = inp.dataset.myPostponeDate; myParcelsAction[id] = myParcelsAction[id] || {}; myParcelsAction[id].postponeDate = inp.value; }); });
      $$('#my-parcels-list [data-confirm-my-postpone]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.confirmMyPostpone; var st = myParcelsAction[id] || {}; var msg = $('[data-my-postpone-msg="' + id + '"]'); var dt; if ((st.postponeChoice || 'tomorrow') === 'tomorrow') { dt = null; } else { var inp = $('[data-my-postpone-date="' + id + '"]'); dt = (inp && inp.value) || st.postponeDate; if (!dt) { if (msg) { msg.textContent = 'اختار التاريخ.'; msg.className = 'form-msg err'; } return; } } delete myParcelsAction[id]; if (dt) quickPostponeTo(id, dt); else dbGet('parcels', id).then(function (p) { if (p) quickPostponeTo(id, addDaysISO(parcelDay(p), 1)); }); }); });
      $$('#my-parcels-list [data-confirm-postpone]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.confirmPostpone; var inp = $('[data-postpone-date="' + id + '"]'); var dt = inp && inp.value; if (!dt) return; delete myParcelsAction[id]; quickPostponeTo(id, dt); }); });
      $$('#my-parcels-list [data-my-reason]').forEach(function (b) { b.addEventListener('click', function () { var parts = b.dataset.myReason.split(':'); var id = parts[0]; myParcelsAction[id] = myParcelsAction[id] || { mode: 'reject' }; myParcelsAction[id].reason = parts[1]; if (parts[1] !== 'other') myParcelsAction[id].custom = ''; renderMyParcels(); }); });
      $$('#my-parcels-list [data-my-custom]').forEach(function (inp) { inp.addEventListener('input', function () { var id = inp.dataset.myCustom; myParcelsAction[id] = myParcelsAction[id] || {}; myParcelsAction[id].custom = inp.value; }); });
      $$('#my-parcels-list [data-confirm-my-reject]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.confirmMyReject; var st = myParcelsAction[id] || {}; var msg = $('[data-my-reject-msg="' + id + '"]'); if (!st.reason) { if (msg) { msg.textContent = 'اختار سبب الرفض الأول — إجباري.'; msg.className = 'form-msg err'; } return; } if (st.reason === 'other' && !(st.custom || '').trim()) { if (msg) { msg.textContent = 'اكتب سبب الرفض بنفسك.'; msg.className = 'form-msg err'; } return; } delete myParcelsAction[id]; quickReject(id, st.reason, (st.custom || '').trim()); }); });
    });
  }

  /* ---------- جولة 13 — بند 77: تاب «مرفوضات» ----------
     كل الشحنات اللي اترفضت من كل الفترات (من غير تقييد بتاريخ)،
     بنفس قواعد الرؤية بتاعة شحناتي، الأحدث الأول. الدوس على شحنة
     بيفتح قفل القضية: (1) مرتجع للشركة، أو (2) غير ذلك + نص حر
     (مثلاً: إعدام). المقفولة بيبان عليها نتيجتها، و"تعديل النتيجة"
     بيغيّرها لو اتداست غلط، و"افتح القضية تاني" بترجّعها مفتوحة. */
  var rejectedFilter = 'all'; // all | open | closed
  var rejectedClose = {}; // parcelId -> { open, outcome, note }
  function renderRejected() {
    if (!currentUser) return;
    Promise.all([dbGetAll('users'), dbGetAll('parcels')]).then(function (all) {
      var users = all[0], parcels = visibleParcels(currentUser, users, all[1]);
      var list = parcels.filter(function (p) { return isRejectedParcel(p); });
      list.sort(function (a, b) { return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')); });
      // التحليلات فوق في نفس التاب
      var closedReturned = list.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
      var closedOther = list.filter(function (p) { return rejectionOutcomeOf(p) === 'other'; });
      var openList = list.filter(function (p) { return !isRejectionClosed(p); });
      var broken = list.filter(function (p) { return (p.rejection_reason || p.failure_reason) === 'damaged'; });
      var byReason = {};
      list.forEach(function (p) { var k = p.rejection_reason || p.failure_reason || 'other'; byReason[k] = (byReason[k] || 0) + 1; });
      var analytics = $('#rejected-analytics');
      if (analytics) analytics.innerHTML =
        '<div class="stat-grid">' +
        '<div class="stat red"><div class="num">' + fmtInt(list.length) + '</div><div class="lbl">مرفوضة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(closedReturned.length) + '</div><div class="lbl">مرتجع للشركة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(openList.length) + '</div><div class="lbl">مفتوحة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(broken.length) + '</div><div class="lbl">اتكسرت 📦</div></div>' +
        '</div>' +
        '<h3>حسب سبب الرفض</h3>' +
        (Object.keys(byReason).length ? Object.keys(byReason).map(function (k) {
          return '<div class="kv"><span>' + esc(rejectionLabel(k, '')) + '</span><b>' + byReason[k] + ' ' + pluralShipments(byReason[k]) + '</b></div>';
        }).join('') : '<p class="muted">مفيش مرفوضات.</p>') +
        '<h3>حسب نتيجة القفل</h3>' +
        '<div class="kv"><span>مرتجع للشركة</span><b>' + fmtInt(closedReturned.length) + ' ' + pluralShipments(closedReturned.length) + '</b></div>' +
        '<div class="kv"><span>غير ذلك</span><b>' + fmtInt(closedOther.length) + ' ' + pluralShipments(closedOther.length) + '</b></div>' +
        '<div class="kv"><span>مفتوحة</span><b>' + fmtInt(openList.length) + ' ' + pluralShipments(openList.length) + '</b></div>';
      // الفلاتر: الكل / مفتوحة / مقفولة
      $$('#rejected-filter [data-rejected-filter]').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.rejectedFilter === rejectedFilter)); });
      var shown = list.filter(function (p) {
        if (rejectedFilter === 'open') return !isRejectionClosed(p);
        if (rejectedFilter === 'closed') return isRejectionClosed(p);
        return true;
      });
      var countEl = $('#rejected-count');
      if (countEl) {
        // جولة 15 — بند 7: لما مفيش قضية مفتوحة الرسالة القديمة مبتفضلش —
        // بتتغير لـ "كل القضايا مقفولة ✅"، والجمع بيتصلّح (شحنة/شحنتين/شحنات).
        if (!openList.length) countEl.textContent = 'كل القضايا مقفولة ✅' + (list.length ? ' — ' + fmtInt(list.length) + ' ' + pluralShipments(list.length) + ' مرفوضة مقفولة.' : '');
        else countEl.textContent = 'عندك ' + fmtInt(openList.length) + ' ' + pluralShipments(openList.length) + ' مرفوضة مفتوحة — دوس على الشحنة واقفل قضيتها.';
      }
      var ul = $('#rejected-list');
      ul.innerHTML = shown.map(function (p) {
        var st = rejectedClose[p.id] || {};
        var closed = isRejectionClosed(p);
        var head = '<li class="parcel-row" data-parcel-id="' + p.id + '">' +
          '<div class="pr-line1"><span class="pr-name">' + esc(p.recipient_name) + '</span><span class="pr-phone">📞 ' + esc(p.recipient_phone || '—') + '</span><span class="pr-amt">' + fmtInt(totalOf(p)) + ' جنيه</span></div>' +
          '<div class="pr-line2">سبب الرفض: <b>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + '</b> • ' + fmtDateDMY(parcelDay(p)) + (p.awb ? ' • #' + esc(p.awb) : '') + '</div>' +
          '<div class="pr-line3">حالة القضية: <b>' + esc(rejectionOutcomeLabel(p)) + '</b></div>';
        var box = '';
        if (st.open) {
          var oc = st.outcome || (closed ? rejectionOutcomeOf(p) : 'returned');
          box = '<div style="margin-top:10px">' +
            '<p class="muted">اقفل القضية — اختار واحد:</p>' +
            '<div class="chip-row" role="group" aria-label="قفل القضية">' +
            '<button type="button" class="chip" data-rej-outcome="' + p.id + ':returned" aria-pressed="' + String(oc === 'returned') + '">↩️ مرتجع للشركة</button>' +
            '<button type="button" class="chip" data-rej-outcome="' + p.id + ':other" aria-pressed="' + String(oc === 'other') + '">✏️ غير ذلك</button></div>' +
            '<div' + (oc === 'other' ? '' : ' hidden') + '><label>اكتب إيه اللي حصل (مثلاً: إعدام)</label>' +
            '<input type="text" data-rej-note="' + p.id + '" value="' + esc(st.note != null ? st.note : (p.rejection_outcome_note || '')) + '"></div>' +
            '<p class="form-msg" data-rej-msg="' + p.id + '" role="status" aria-live="polite"></p>' +
            '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-green btn-block" data-confirm-rej-close="' + p.id + '">💾 حفظ القفل</button>' +
            (closed ? '<button type="button" class="btn btn-secondary" data-rej-reopen="' + p.id + '">↩️ افتح القضية تاني</button>' : '') +
            '</div></div>';
        }
        return head +
          '<div class="my-row-actions">' +
          (closed
            ? '<button type="button" class="btn btn-secondary btn-sm" data-rej-toggle="' + p.id + '">✏️ تعديل النتيجة</button>'
            : '<button type="button" class="btn btn-green btn-sm" data-rej-toggle="' + p.id + '">📋 قفل القضية</button>') +
          '<button type="button" class="btn btn-secondary btn-sm" data-rej-edit="' + p.id + '">✏️ تعديل</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-rej-open="' + p.id + '">فتح الشحنة</button>' +
          '</div>' + box + '</li>';
      }).join('');
      $('#rejected-empty').style.display = shown.length ? 'none' : '';
      $$('#rejected-list [data-rej-toggle]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.rejToggle; var cur = rejectedClose[id] || {}; rejectedClose[id] = { open: !cur.open, outcome: cur.outcome, note: cur.note }; renderRejected(); }); });
      $$('#rejected-list [data-rej-edit]').forEach(function (b) { b.addEventListener('click', function () { openParcelEdit(b.dataset.rejEdit); }); });
      $$('#rejected-list [data-rej-open]').forEach(function (b) { b.addEventListener('click', function () { currentParcelId = b.dataset.rejOpen; showScreen('parcel-detail'); }); });
      $$('#rejected-list [data-rej-outcome]').forEach(function (b) { b.addEventListener('click', function () { var parts = b.dataset.rejOutcome.split(':'); var id = parts[0]; rejectedClose[id] = rejectedClose[id] || { open: true }; rejectedClose[id].outcome = parts[1]; renderRejected(); }); });
      $$('#rejected-list [data-rej-note]').forEach(function (inp) { inp.addEventListener('input', function () { var id = inp.dataset.rejNote; rejectedClose[id] = rejectedClose[id] || { open: true }; rejectedClose[id].note = inp.value; }); });
      $$('#rejected-list [data-confirm-rej-close]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.confirmRejClose; var st2 = rejectedClose[id] || {}; var oc2 = st2.outcome || 'returned'; var note2 = (st2.note || '').trim(); var msg = $('[data-rej-msg="' + id + '"]'); if (oc2 === 'other' && !note2) { if (msg) { msg.textContent = 'اكتب إيه اللي حصل — إجباري مع "غير ذلك".'; msg.className = 'form-msg err'; } return; } delete rejectedClose[id]; closeRejection(id, oc2, note2); }); });
      $$('#rejected-list [data-rej-reopen]').forEach(function (b) { b.addEventListener('click', function () { var id = b.dataset.rejReopen; delete rejectedClose[id]; reopenRejection(id); }); });
    });
  }
  function setRejectedFilter(f) {
    rejectedFilter = f;
    renderRejected();
  }

  /* ---------- حسابي: تحليل المبالغ المستلمة لليوم ----------
     كان المفروض تسلّم كام شحنة بكام، وسلّمت كام بكام، واتأجل كام بكام،
     واترفض كام بكام وأسباب الرفض — كلها من إجمالي مبلغ الشحنة. */
  var accountDate = todayISO();
  function renderAccount() {
    if (!currentUser) return;
    var d = $('#account-date');
    if (d) { if (!d.value) d.value = accountDate; accountDate = d.value; }
    var big = $('#account-date-big');
    if (big) big.textContent = fmtDateDMY(accountDate);
    var long = $('#account-date-long');
    if (long) long.textContent = niceDate(accountDate);
    var out = $('#account-output');
    flipRescheduledDue().then(function () {
      return Promise.all([dbGetAll('users'), dbGetAll('parcels'), dbGetAll('events')]);
    }).then(function (all) {
      var users = all[0], parcels = all[1], events = all[2];
      var mine = visibleParcels(currentUser, users, parcels);
      var list = mine.filter(function (p) { return parcelDayMatches(p, accountDate); });
      function sum(arr) { var s = 0; arr.forEach(function (p) { s += totalOf(p); }); return s; }
      var delivered = list.filter(function (p) { return parcelDisplayStatus(p, accountDate) === 'delivered'; });
      var rescheduled = list.filter(function (p) { return parcelDisplayStatus(p, accountDate) === 'rescheduled'; });
      var rejected = list.filter(function (p) { return parcelDisplayStatus(p, accountDate) === 'rejected'; });
      var pending = list.filter(function (p) { return parcelDisplayStatus(p, accountDate) === 'pending' || p.status === 'assigned'; });
      var returnedBack = rejected.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; });
      var collected = 0;
      events.forEach(function (e) {
        if (e.status === 'delivered' && (e.event_at || '').slice(0, 10) === accountDate &&
            mine.some(function (p) { return p.id === e.parcel_id; })) collected += num(e.cod_collected);
      });
      var byReason = {};
      rejected.forEach(function (p) { var k = p.rejection_reason || p.failure_reason || 'other'; byReason[k] = (byReason[k] || 0) + 1; });
      var receivedTotal = sum(delivered);
      out.innerHTML =
        '<div class="report-section"><h3>📦 إجمالي اليوم</h3>' +
        '<div class="kv"><span>عدد الشحنات</span><b>' + fmtInt(list.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>إجمالي المبالغ — قيمة كل الشحنات (مش فلوس معاك)</span><b>' + fmt(sum(list)) + ' جنيه</b></div></div>' +
        '<div class="report-section"><h3>✅ تم التسليم</h3>' +
        '<div class="kv"><span>عدد الشحنات</span><b>' + fmtInt(delivered.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>المبلغ</span><b>' + fmt(receivedTotal) + ' جنيه</b></div></div>' +
        '<div class="report-section"><h3>⏳ شحنات معلقة</h3>' +
        '<div class="kv"><span>عدد الشحنات</span><b>' + fmtInt(pending.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>المبلغ</span><b>' + fmt(sum(pending)) + ' جنيه</b></div></div>' +
        '<div class="report-section"><h3>🕐 شحنات مؤجلة</h3>' +
        '<div class="kv"><span>عدد الشحنات</span><b>' + fmtInt(rescheduled.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>المبلغ</span><b>' + fmt(sum(rescheduled)) + ' جنيه</b></div></div>' +
        '<div class="report-section"><h3>❌ شحنات مرفوضة</h3>' +
        '<div class="kv"><span>عدد الشحنات</span><b>' + fmtInt(rejected.length) + ' شحنة</b></div>' +
        '<div class="kv"><span>المبلغ</span><b>' + fmt(sum(rejected)) + ' جنيه</b></div>' +
        '<div class="kv"><span>مرتجع للشركة (من المرفوضات)</span><b>' + fmtInt(returnedBack.length) + ' شحنة</b></div></div>' +
        '<div class="card" style="text-align:center"><div class="muted">إجمالي المبلغ المستلم في اليوم ده</div>' +
        '<div class="money">' + fmtInt(receivedTotal) + ' <small>جنيه</small></div>' +
        '<p class="muted">ده اللي المفروض يكون معاك من اللي اتسلم — عدّ الفلوس اللي معاك وقارن.</p>' +
        (collected !== receivedTotal ? '<p class="note">المسجّل كمتحصّل فعلًا: ' + fmt(collected) + ' جنيه.</p>' : '') + '</div>' +
        '<div class="report-section"><h3>أسباب الرفض</h3>' +
        (Object.keys(byReason).length
          ? Object.keys(byReason).map(function (k) { return '<div class="kv"><span>' + esc(rejectionLabel(k, '')) + '</span><b>' + byReason[k] + ' شحنة</b></div>'; }).join('')
          : '<p class="muted">مفيش مرفوضات في اليوم ده.</p>') + '</div>';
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
        // جولة 13 — بند 69: شارة "موقوف" للموقوف مؤقتًا
        if (u.suspended === true) badge += ' • ⏸️ موقوف';
        var adminBtns = '';
        if (isMainAdmin(currentUser) && u.id !== currentUser.id) {
          if (u.role === 'courier') adminBtns = ' <button type="button" class="btn btn-secondary" data-promote-user="' + u.id + '" style="min-height:40px;padding:4px 10px">⭐ خليه أدمن</button>';
          else if (u.role === 'admin') adminBtns = ' <button type="button" class="btn btn-secondary" data-demote-user="' + u.id + '" style="min-height:40px;padding:4px 10px">⬇️ شيل الأدمن</button>';
          // جولة 13 — بند 69: إيقاف مؤقت / مسح — للأدمن الرئيسي بس،
          // مش لنفسه ومش للأدمن الرئيسي (الصف ده مش أدمن رئيسي أصلًا
          // لو الزرار ظاهر — الأدمن الرئيسي التاني الوحيد هو هو نفسه).
          if (u.role !== 'main_admin') {
            adminBtns += u.suspended === true
              ? ' <button type="button" class="btn btn-secondary" data-unsuspend-user="' + u.id + '" style="min-height:40px;padding:4px 10px">▶️ شغّله تاني</button>'
              : ' <button type="button" class="btn btn-secondary" data-suspend-user="' + u.id + '" style="min-height:40px;padding:4px 10px">⏸️ إيقاف مؤقت</button>';
            adminBtns += ' <button type="button" class="btn btn-danger" data-delete-user="' + u.id + '" style="min-height:40px;padding:4px 10px">🗑️ مسح من البرنامج</button>';
          }
        }
        // كود المندوب (جولة 7 — بند 57): للأدمن الرئيسي بس — بيظهر
        // جنب اسمه في التقرير. اختياري، وحقل فاضي يعني مفيش كود.
        var codeRow = '';
        if (isMainAdmin(currentUser)) {
          codeRow = '<div style="margin:4px 0 8px"><label style="font-size:14px">الكود: </label>' +
            '<input type="text" data-user-code="' + u.id + '" value="' + esc(u.code || '') + '" maxlength="10" style="width:100px;display:inline-block;padding:6px">' +
            ' <button type="button" class="btn btn-secondary" data-save-code="' + u.id + '" style="min-height:40px;padding:4px 10px">💾 حفظ الكود</button>' +
            (u.code ? ' <small>(الكود الحالي: ' + esc(u.code) + ')</small>' : '') + '</div>';
        }
        return '<li><div class="title">' + esc(u.display_name) + (u.username ? ' (@' + esc(u.username) + ')' : '') + me + badge + '</div>' +
          (adminBtns ? '<div style="margin:4px 0 8px">' + adminBtns + '</div>' : '') +
          codeRow +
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
      var sc = e.target.closest('[data-save-code]');
      var su = e.target.closest('[data-suspend-user]');
      var us = e.target.closest('[data-unsuspend-user]');
      var du = e.target.closest('[data-delete-user]');
      if (pr) promoteToAdmin(pr.dataset.promoteUser);
      else if (dm) demoteAdmin(dm.dataset.demoteUser);
      else if (su) suspendUser(su.dataset.suspendUser, true);
      else if (us) suspendUser(us.dataset.unsuspendUser, false);
      else if (du) deleteUserByAdmin(du.dataset.deleteUser);
      else if (sc) {
        // حفظ كود المندوب — للأدمن الرئيسي بس (الزرار مش ظاهر لغيره أصلًا)
        if (!isMainAdmin(currentUser)) { alert('الكود للأدمن الرئيسي بس.'); return; }
        var inp = container.querySelector('[data-user-code="' + sc.dataset.saveCode + '"]');
        var val = inp ? inp.value.trim().slice(0, 10) : '';
        dbGet('users', sc.dataset.saveCode).then(function (u) {
          if (!u) return;
          u.code = val; u.updated_at = new Date().toISOString();
          // لو الكود بتاعه هو نفسه، حدّث النسخة اللي في الذاكرة عشان
          // التقرير يطلع بالكود الجديد من غير ما يعيد الدخول
          if (currentUser && currentUser.id === u.id) currentUser.code = val;
          return saveRecord('users', u);
        }).then(function () {
          alert(val ? '✅ الكود اتحفظ: ' + val + ' — هيظهر جنب اسمه في التقرير.' : '✅ الكود اتشال — التقرير هيطلع بالاسم بس.');
          renderUsers();
        });
      }
    });
  }

  /* ---------- تحليل كل مندوب (اليوم) ---------- */
  function perUserStats(userId, parcels, dateISO) {
    var mine = parcels.filter(function (p) { return p.assigned_to === userId || p.created_by === userId || p.handed_to === userId; });
    var day = mine.filter(function (p) { return !dateISO || parcelDayMatches(p, dateISO); });
    function sum(arr) { var s = 0; arr.forEach(function (p) { s += totalOf(p); }); return s; }
    function f(st) { return day.filter(function (p) { return st === 'rejected' ? isRejectedParcel(p) : p.status === st; }); }
    var pend = day.filter(function (p) { return parcelDisplayStatus(p, dateISO) === 'pending' || p.status === 'assigned'; });
    return {
      total: mine.length,
      delivered: f('delivered').length, deliveredAmt: sum(f('delivered')),
      pending: pend.length, pendingAmt: sum(pend),
      rejected: f('rejected').length, rejectedAmt: sum(f('rejected')),
      rescheduled: day.filter(function (p) { return parcelDisplayStatus(p, dateISO) === 'rescheduled'; }).length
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
    maybePullOnUsersScreen();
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
          return '<div class="kv"><span>👤 ' + esc(u.display_name) + '<br><small>إجمالي شحناته: ' + fmtInt(s.total) + ' • مسلّم: ' + fmtInt(s.delivered) + ' • معلّق: ' + fmtInt(s.pending) + ' • مرفوض: ' + fmtInt(s.rejected) + ' • مؤجل: ' + fmtInt(s.rescheduled) + ' • مرتجع للشركة: ' + fmtInt(parcels.filter(function (p) { return (p.assigned_to === u.id || p.created_by === u.id || p.handed_to === u.id) && isRejectedParcel(p) && rejectionOutcomeOf(p) === 'returned' && parcelDay(p) === today; }).length) + '</small></span><b>' + fmt(s.deliveredAmt) + ' جنيه اتسلّم</b></div>';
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
      // جولة 13 — بند 69: مندوب اتمسح يظهر في التقارير "مستخدم محذوف"
      users = withDeletedCouriers(users, parcels, events);
      var targetIds;
      if (scope === 'me') targetIds = [currentUser.id];
      else if (scope === 'team') targetIds = visibleUserIds(currentUser, users);
      else targetIds = [scope];
      var inRange = function (iso) { return iso && iso.slice(0, 10) >= fromISO && iso.slice(0, 10) <= dateISO; };
      var evs = events.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && inRange(e.event_at); });
      var delivered = evs.filter(function (e) { return e.status === 'delivered'; });
      var failed = evs.filter(function (e) { return e.status === 'failed' || e.status === 'rejected'; });
      var rescheduled = evs.filter(function (e) { return e.status === 'rescheduled'; });
      // جولة 13: المرتجع للشركة بقى قفل قضية مش حدث 'returned' —
      // بيتعدّ من أحداث القفل ("قفل القضية: مرتجع…") أو من حدث
      // 'returned' قديم — شحنة واحدة تتعدّ مرة واحدة بس.
      var returnedIds = {};
      evs.forEach(function (e) {
        if (e.status === 'returned' || (e.note || '').indexOf('قفل القضية: مرتجع') === 0) returnedIds[e.parcel_id] = true;
      });
      var returned = Object.keys(returnedIds).length;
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
        var costsTotal = fuel + maint + depr + other;
        var codToRemit = codCollected - handovers;
        var visible = visibleParcels(currentUser, users, parcels);
        var missing = visible.filter(function (p) { return (parcelDisplayStatus(p, dateISO) === 'pending' || p.status === 'assigned') && parcelDay(p) <= dateISO; });
        var received = visible.filter(function (p) { return parcelDay(p) === dateISO; });
        // جولة 15 — بند 5: المفروض تستلم = المسلّم فقط (دالة واحدة مشتركة)
        var toCollectDay = dayParcelMoney(received, dateISO).delivered;
        var label = niceDate(dateISO);
        var html = '<div class="card"><h3>تقرير يومي — ' + label + '</h3>' +
          '<div class="stat-grid">' +
          '<div class="stat"><div class="num">' + fmtInt(received.length) + '</div><div class="lbl">استلمت شحنة</div></div>' +
          '<div class="stat green"><div class="num">' + fmtInt(delivered.length) + '</div><div class="lbl">اتسلم ✓</div></div>' +
          '<div class="stat red"><div class="num">' + fmtInt(failed.length) + '</div><div class="lbl">مرفوضة ✗</div></div>' +
          '<div class="stat amber"><div class="num">' + fmtInt(rescheduled.length) + '</div><div class="lbl">اتأجل لبكرة</div></div>' +
          '</div>' +
          '<div class="kv"><span>مرتجع للشركة</span><b>' + fmtInt(returned) + ' طرد</b></div>' +
          '<div class="kv"><span>لسه مخلصش (باقي)</span><b>' + fmtInt(missing.length) + ' طرد</b></div>' +
          '<table class="report">' +
          '<tr><td>بنزين (' + fmt(km) + ' كم' + (kmInfo.label ? ' — ' + kmInfo.label : '') + ')</td><td class="num">' + (km === 0 ? '—' : '− ' + fmt(fuel)) + '</td></tr>' +
          '<tr><td>صيانة (لكل كم — طريقة الفترة)</td><td class="num">− ' + fmt(maint) + '</td></tr>' +
          '<tr><td>إهلاك (الاهلاك) — سطر لوحده</td><td class="num">− ' + fmt(depr) + '</td></tr>' +
          '<tr><td>مصاريف مشوار (كارتة / ركنة / تليفون / غيره)</td><td class="num">− ' + fmt(other) + '</td></tr>' +
          '<tr class="total"><td>إجمالي التكاليف</td><td class="num">' + fmt(costsTotal) + '</td></tr>' +
          '</table>' +
          (km === 0 ? '<p class="note">مفيش بيانات بنزين/مسافة اليوم — سجّل مشوار من «مشوار جديد» (GPS أو يدوي أو بالمناطق)، أو سجّل تعبئة من «بنزين»، والتقرير هيحسب البنزين لوحده. باقي التقرير شغال عادي.</p>' :
            '<p class="muted">طريقة حساب البنزين: ' + (fuelMethod === 'actual' ? 'من تعبئاتك الفعلية — ' + esc(fuelNote) + '، وبتتقسم على الأيام لحد التعبئة الجاية.' : 'تقديري من سعر اللتر والاستهلاك — سجّل تعبئة تانية عشان نحسبها من فلوسك الفعلية.') + '</p>') +
          '<h3>التحصيل (COD)</h3>' +
          '<div class="kv"><span>المفروض تستلم اليوم (المسلّم فقط)</span><b>' + fmt(toCollectDay) + ' جنيه</b></div>' +
          '<div class="kv"><span>اتحصّل من العملاء</span><b>' + fmt(codCollected) + ' جنيه</b></div>' +
          '<div class="kv"><span>اتسلّم للي فوقك (تسليم فلوس)</span><b>' + fmt(handovers) + ' جنيه</b></div>' +
          '<div class="kv"><span><b>المفروض يورّد (لسه معاك)</b></span><b>' + fmt(codToRemit) + ' جنيه</b></div>' +
          '<h3>الناقص</h3>' +
          '<p>لسه متسلمش: <b>' + missing.length + ' طرد</b> (مستلم أو متوزع ولسه مخلصش). ' + (missing.length ? 'راجع قايمة «شحنات اليوم».' : 'مفيش ناقص — كل الطرود مخلصة. 🎉') + '</p>' +
          '</div>';
        lastReportText = 'تقرير يومي ' + label + '\nاستلمت: ' + received.length + ' شحنة\nاتسلم: ' + delivered.length + '\nمرفوضة: ' + failed.length + '\nاتأجل لبكرة: ' + rescheduled.length + '\nمرتجع للشركة: ' + returned + '\nباقي: ' + missing.length + '\nالمفروض تستلم: ' + fmt(toCollectDay) + ' جنيه\nإجمالي التكاليف: ' + fmt(costsTotal) + ' جنيه\nاتحصّل: ' + fmt(codCollected) + ' جنيه — المفروض يورّد: ' + fmt(codToRemit) + ' جنيه';
        lastReportRows = [['تقرير يومي', label, 'استلمت', received.length], ['تقرير يومي', label, 'اتسلم', delivered.length], ['تقرير يومي', label, 'مرفوضة', failed.length], ['تقرير يومي', label, 'اتأجل', rescheduled.length], ['تقرير يومي', label, 'مرتجع للشركة', returned], ['تقرير يومي', label, 'المفروض تستلم (جنيه)', Math.round(toCollectDay)], ['تقرير يومي', label, 'إجمالي التكاليف (جنيه)', Math.round(costsTotal)], ['تقرير يومي', label, 'اتحصّل (جنيه)', Math.round(codCollected)], ['تقرير يومي', label, 'المفروض يورّد (جنيه)', Math.round(codToRemit)]];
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
          return '<div class="kv"><span>👤 ' + esc(u.display_name) + (u.username ? ' (@' + esc(u.username) + ')' : '') + ' — سلّم ' + uDel.length + ' طرد</span><b>يجيب لك: ' + fmt(uCod - uHand) + ' جنيه</b></div>';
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
      return { user: u, delivered: uDel.length, cod: uCod, handed: uHand, toRemit: uCod - uHand };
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
      // جولة 13 — بند 69: مندوب اتمسح يظهر في التقارير "مستخدم محذوف"
      users = withDeletedCouriers(users, parcels, events);
      var targetIds = scope === 'me' ? [currentUser.id] : scope === 'team' ? visibleUserIds(currentUser, users) : [scope];
      var inRange = function (iso) { return iso && iso.slice(0, 10) >= fromISO && iso.slice(0, 10) <= toISO; };
      var evs = events.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && inRange(e.event_at); });
      var delivered = evs.filter(function (e) { return e.status === 'delivered'; });
      var rejected = evs.filter(function (e) { return e.status === 'rejected' || e.status === 'failed'; });
      var rescheduled = evs.filter(function (e) { return e.status === 'rescheduled'; });
      // جولة 13: زي التقرير اليومي — قفل القضية أو حدث 'returned' قديم، مرة واحدة للشحنة.
      var returnedIds = {};
      evs.forEach(function (e) {
        if (e.status === 'returned' || (e.note || '').indexOf('قفل القضية: مرتجع') === 0) returnedIds[e.parcel_id] = true;
      });
      var returned = Object.keys(returnedIds).length;
      var visible = visibleParcels(currentUser, users, parcels);
      var received = visible.filter(function (p) { return parcelDay(p) >= fromISO && parcelDay(p) <= toISO; });
      var codCollected = 0; delivered.forEach(function (e) { codCollected += num(e.cod_collected); });
      var myTrips = trips.filter(function (t) { return targetIds.indexOf(t.user_id) !== -1 && inRange(t.started_at); });
      var myExpenses = expenses.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && e.expense_date >= fromISO && e.expense_date <= toISO; });
      computeCostsFor(targetIds, myTrips, myExpenses, fuelLogs, 30, trips).then(function (costs) {
        var costsTotal = costs.fuel + costs.maint + costs.depr + costs.other;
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
          '<table class="report">' +
          '<tr><td>بنزين (' + fmt(costs.km) + ' كم)</td><td class="num">' + (costs.km === 0 ? '—' : '− ' + fmt(costs.fuel)) + '</td></tr>' +
          '<tr><td>صيانة</td><td class="num">− ' + fmt(costs.maint) + '</td></tr>' +
          '<tr><td>إهلاك</td><td class="num">− ' + fmt(costs.depr) + '</td></tr>' +
          '<tr><td>مصاريف مشوار</td><td class="num">− ' + fmt(costs.other) + '</td></tr>' +
          '<tr class="total"><td>إجمالي التكاليف</td><td class="num">' + fmt(costsTotal) + '</td></tr>' +
          '</table>' +
          (costs.km === 0 ? '<p class="note">مفيش بيانات بنزين/مسافة في الشهر ده — سجّل مشاويرك (GPS أو يدوي أو بالمناطق) والتقرير هيحسب البنزين لوحده.</p>' :
            '<p class="muted">طريقة حساب البنزين: ' + (costs.fuelMethod === 'actual' ? 'من تعبئاتك الفعلية — ' + esc(costs.fuelNote) + '.' : 'تقديري من سعر اللتر والاستهلاك.') + '</p>') +
          '<div class="kv"><span>اتحصّل من العملاء</span><b>' + fmt(codCollected) + ' جنيه</b></div>' +
          '<div class="kv"><span>اتسلّم للي فوقك</span><b>' + fmt(handovers) + ' جنيه</b></div>' +
          '<div class="kv"><span><b>المفروض يورّد</b></span><b>' + fmt(codCollected - handovers) + ' جنيه</b></div>' +
          '<h3>لكل مندوب في الشهر</h3>' +
          (perCourier.map(function (r) {
            return '<div class="kv"><span>👤 ' + esc(r.user.display_name) + (r.user.username ? ' (@' + esc(r.user.username) + ')' : '') + ' — سلّم ' + r.delivered + ' طرد</span><b>يجيب: ' + fmt(r.toRemit) + ' جنيه</b></div>';
          }).join('') || '<p class="muted">مفيش بيانات.</p>') +
          '</div>';
        lastReportText = 'تقرير شهري ' + monthName + '\nاستلمت: ' + received.length + '\nاتسلم: ' + delivered.length + '\nمرفوضة: ' + rejected.length + '\nاتأجل: ' + rescheduled.length + '\nمرتجع للشركة: ' + returned + '\nإجمالي التكاليف: ' + fmt(costsTotal) + ' جنيه\nاتحصّل: ' + fmt(codCollected) + ' جنيه';
        lastReportRows = [['تقرير شهري', monthName, 'استلمت', received.length], ['تقرير شهري', monthName, 'اتسلم', delivered.length], ['تقرير شهري', monthName, 'مرفوضة', rejected.length], ['تقرير شهري', monthName, 'إجمالي التكاليف (جنيه)', Math.round(costsTotal)], ['تقرير شهري', monthName, 'اتحصّل (جنيه)', Math.round(codCollected)]];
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
      // المرفوضة في الشهر: حالتها مرفوضة، أو اترفضت في الشهر ده وبعدين اتقفلت قضيتها
      // (عشان مصيرها يظهر: مفتوحة ولا مرتجع للشركة ولا غير ذلك)
      var rejectedEventIds = {};
      events.forEach(function (e) {
        if ((e.status === 'rejected' || e.status === 'failed') && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO) {
          rejectedEventIds[e.parcel_id] = e;
        }
      });
      var rejected = visible.filter(function (p) {
        return rejectedEventIds[p.id] ||
          ((p.status === 'rejected' || p.status === 'failed' || p.status === 'returned') && parcelDay(p) >= fromISO && parcelDay(p) <= toISO);
      });
      var stillPending = rejected.filter(function (p) { return !isRejectionClosed(p); }).length;
      var returnedBack = rejected.filter(function (p) { return rejectionOutcomeOf(p) === 'returned'; }).length;
      var closedOther = rejected.filter(function (p) { return rejectionOutcomeOf(p) === 'other'; }).length;
      var byReason = {};
      rejected.forEach(function (p) {
        var k = p.rejection_reason || p.failure_reason || 'other';
        byReason[k] = (byReason[k] || 0) + 1;
      });
      var monthName = new Date(month + '-01T00:00:00').toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
      var html = '<div class="card"><h3>❌ تقرير المرفوضات — ' + monthName + '</h3>' +
        '<div class="stat-grid"><div class="stat red"><div class="num">' + fmtInt(rejected.length) + '</div><div class="lbl">طرد مرفوض</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(stillPending) + '</div><div class="lbl">مفتوحة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(returnedBack) + '</div><div class="lbl">مرتجع للشركة</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(closedOther) + '</div><div class="lbl">غير ذلك</div></div>' +
        '<div class="stat"><div class="num">' + fmtInt(visible.filter(function (p) { return parcelDay(p) >= fromISO && parcelDay(p) <= toISO; }).length) + '</div><div class="lbl">إجمالي شحنات الشهر</div></div></div>' +
        '<h3>الأسباب</h3>' +
        (Object.keys(byReason).map(function (k) {
          return '<div class="kv"><span>' + esc(rejectionLabel(k, '')) + '</span><b>' + byReason[k] + ' طرد</b></div>';
        }).join('') || '<p class="muted">مفيش مرفوضات في الشهر ده. 🎉</p>') +
        '<h3>الطرود المرفوضة وسبب كل واحدة ومصيرها</h3>' +
        (rejected.map(function (p) {
          var who = '';
          if (p.assigned_to) { var u = null; users.forEach(function (x) { if (x.id === p.assigned_to) u = x; }); if (u) who = ' • مع: ' + esc(u.display_name); }
          var fate = isRejectionClosed(p) ? '✅ ' + rejectionOutcomeLabel(p) : '⏳ مفتوحة';
          return '<div class="kv"><span>📦 ' + esc(p.recipient_name) + ' — ' + esc(p.district || '') + who + '<br><small>' + esc(rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom)) + ' • ' + niceDate(parcelDay(p)) + '<br>المصير: ' + fate + '</small></span><b>' + fmtInt(totalOf(p)) + ' جنيه</b></div>';
        }).join('') || '<p class="muted">مفيش مرفوضات.</p>') +
        '</div>';
      lastReportText = 'تقرير المرفوضات ' + monthName + ' — ' + rejected.length + ' طرد (مفتوحة: ' + stillPending + '، مرتجع للشركة: ' + returnedBack + '، غير ذلك: ' + closedOther + ')\n' + rejected.map(function (p) { return p.recipient_name + ' — ' + rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom) + ' — ' + rejectionOutcomeLabel(p); }).join('\n');
      lastReportRows = rejected.map(function (p) { return ['تقرير المرفوضات', monthName, p.recipient_name, rejectionLabel(p.rejection_reason || p.failure_reason, p.rejection_custom), rejectionOutcomeLabel(p), totalOf(p)]; });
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
      // جولة 13 — بند 69: مندوب اتمسح يظهر في التقارير "مستخدم محذوف"
      users = withDeletedCouriers(users, parcels, events);
      var targetIds = scope === 'me' ? [currentUser.id] : scope === 'team' ? visibleUserIds(currentUser, users) : [scope];
      var visible = visibleParcels(currentUser, users, parcels);
      function moneyFor(fromISO, toISO, label) {
        var evs = events.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && (e.event_at || '').slice(0, 10) >= fromISO && (e.event_at || '').slice(0, 10) <= toISO; });
        var delivered = evs.filter(function (e) { return e.status === 'delivered'; });
        var received = visible.filter(function (p) { return parcelDay(p) >= fromISO && parcelDay(p) <= toISO; });
        var toCollect = 0; received.forEach(function (p) { toCollect += totalOf(p); });
        var collected = 0; delivered.forEach(function (e) { collected += num(e.cod_collected); });
        var myTrips = trips.filter(function (t) { return targetIds.indexOf(t.user_id) !== -1 && (t.started_at || '').slice(0, 10) >= fromISO && (t.started_at || '').slice(0, 10) <= toISO; });
        var myExpenses = expenses.filter(function (e) { return targetIds.indexOf(e.user_id) !== -1 && e.expense_date >= fromISO && e.expense_date <= toISO; });
        var handovers = 0; myExpenses.forEach(function (e) { if (e.category === 'handover') handovers += num(e.amount); });
        var days = Math.max(1, Math.round((new Date(toISO) - new Date(fromISO)) / 86400000) + 1);
        return computeCostsFor(targetIds, myTrips, myExpenses, fuelLogs, days, trips).then(function (costs) {
          var costsTotal = costs.fuel + costs.maint + costs.depr + costs.other;
          return { label: label, received: received.length, toCollect: toCollect, collected: collected, toRemit: collected - handovers, delivered: delivered.length, costs: costs, costsTotal: costsTotal };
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
            '<div class="kv"><span>بنزين (' + fmt(m.costs.km) + ' كم)</span><b>' + (m.costs.km === 0 ? 'مفيش بيانات' : '− ' + fmt(m.costs.fuel) + ' جنيه') + '</b></div>' +
            (m.costs.km === 0 ? '<p class="note">مفيش بيانات بنزين/مسافة في الفترة دي.</p>' :
              '<p class="muted">البنزين: ' + (m.costs.fuelMethod === 'actual' ? 'من تعبئاتك الفعلية — ' + esc(m.costs.fuelNote) + '.' : 'تقديري من سعر اللتر والاستهلاك.') + '</p>') +
            '<div class="kv"><span>صيانة</span><b>− ' + fmt(m.costs.maint) + ' جنيه</b></div>' +
            '<div class="kv"><span>إهلاك</span><b>− ' + fmt(m.costs.depr) + ' جنيه</b></div>' +
            '<div class="kv"><span>مصاريف مشوار</span><b>− ' + fmt(m.costs.other) + ' جنيه</b></div>' +
            '<div class="kv"><span><b>إجمالي التكاليف</b></span><b>' + fmt(m.costsTotal) + ' جنيه</b></div>' +
            '<div class="kv"><span>لسه معاك تورّد</span><b>' + fmt(m.toRemit) + ' جنيه</b></div></div>';
        }
        var html = moneyCard(parts[0]) + moneyCard(parts[1]);
        lastReportText = parts.map(function (m) { return m.label + ': استلم ' + m.received + ' أوردر بإجمالي ' + fmt(m.toCollect) + ' جنيه — اتحصّل ' + fmt(m.collected) + ' جنيه — إجمالي التكاليف ' + fmt(m.costsTotal) + ' جنيه — لسه معاك تورّد ' + fmt(m.toRemit) + ' جنيه'; }).join('\n');
        lastReportRows = parts.map(function (m) { return ['تقرير الفلوس', m.label, m.received, m.delivered, Math.round(m.toCollect), Math.round(m.collected), Math.round(m.costsTotal), Math.round(m.toRemit)]; });
        if (token !== reportRunToken) return;
        $('#report-output').innerHTML = html;
        renderPerCourierBlock(users, events, parcels, expenses, dateISO, dateISO);
      });
    });
  }

  /* بلوك "اللي المفروض يجيبوا لك فلوس" — مشترك بين التقارير */
  function renderPerCourierBlock(users, events, parcels, expenses, fromISO, toISO) {
    // جولة 13 — بند 69: مندوب اتمسح يظهر "مستخدم محذوف"
    users = withDeletedCouriers(users, parcels, events);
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
      return '<div class="kv"><span>👤 ' + esc(u.display_name) + (u.username ? ' (@' + esc(u.username) + ')' : '') + ' — سلّم ' + uDel.length + ' طرد</span><b>يجيب لك: ' + fmt(uCod - uHand) + ' جنيه</b></div>';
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
        '<div class="kv"><span>انت مين هنا</span><span>' + (isMainAdmin(currentUser) ? 'الأدمن الرئيسي — ' + esc(currentUser.username || '') + ' — بتتابع الكل' : (currentUser.role === 'admin' ? 'أدمن — ' + esc(currentUser.username || '') + ' — بتتابع الكل' : 'مستخدم — ' + esc(currentUser.username || '') + ' — بتشوف شغلك وشغل اللي تحتك')) + '</span></div>' +
        (isAdmin(currentUser) ? '' : '<div class="kv"><span>المركبة</span><span>' + (currentUser.vehicle_type === 'car' ? '🚗 عربية' : '🏍️ موتوسيكل') + '</span></div>') +
        countLine;
    });
    dbGetAll('outbox').then(function (items) {
      $('#sync-card').innerHTML =
        '<h3>المزامنة السحابية (Supabase)</h3>' +
        (supabaseConfigured()
          ? '<p class="note ok">✅ Supabase متوصّل — المزامنة شغالة لما النت يرجع.</p>'
          : '<p class="note">⚠️ <b>وضع محلي فقط:</b> Supabase مش متوصّل لسه — البيانات على موبايلك بس، ونفس الحساب على موبايل تاني مش هيشوف نفس البيانات لحد ما توصّله. الطريقة في README (مشروع مجاني + schema.sql + حط الـ URL والـ key في config.js).</p>') +
        (supabaseConfigured()
          ? '<p>بانتظار المزامنة: <b>' + realOutboxCount(items) + ' سجل</b> • الحالة: ' + (navigator.onLine ? 'متصل بالنت' : 'أوفلاين') + '</p>'
          : '<p>سجلات محفوظة على موبايلك: <b>' + realOutboxCount(items) + '</b> — هتتزامن لوحدها أول ما توصّل Supabase. الحالة: ' + (navigator.onLine ? 'متصل بالنت' : 'أوفلاين') + '</p>') +
        '<button type="button" class="btn btn-block" id="sync-now-btn">🔄 زامن دلوقتي</button>' +
        '<button type="button" class="btn btn-block" id="pull-now-btn">⬇️ حدّث من السيرفر</button>' +
        (lastSyncError ? '<p class="note err">⚠️ آخر خطأ في المزامنة: ' + esc(String(lastSyncError).slice(0, 160)) + '</p>' : '') +
        '<p class="muted">إصدار التطبيق: <b>' + APP_VERSION + '</b> — لو الإصدار عندك أقدم، امسح كاش الموقع وافتح اللينك تاني.</p>';
      var b = $('#sync-now-btn');
      if (b) b.addEventListener('click', function () { syncOutbox().then(function () { renderSettings(); }); });
      var pb = $('#pull-now-btn');
      if (pb) pb.addEventListener('click', function () {
        pullFromSupabase({ manual: true }).then(function (res) {
          if (res && res.ok) alert('✅ اتحدث من السيرفر — نزل ' + (res.added + res.updated) + ' سجل، واتمسح ' + res.removed + ' سجل مش موجود على السيرفر.');
          else alert('مقدرتش أحدث من السيرفر — اتأكد من النت وحاول تاني.');
          renderSettings();
        });
      });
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
      var list = mine.filter(function (p) { return (parcelDisplayStatus(p, today) === 'pending' || p.status === 'assigned') && parcelDay(p) === today; });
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
      var list = mine.filter(function (p) { return (parcelDisplayStatus(p, today) === 'pending' || p.status === 'assigned') && parcelDay(p) === today; });
      manualOrder = manualOrder.filter(function (id) { return list.some(function (p) { return p.id === id; }); });
      var empty = $('#manual-trip-empty');
      if (empty) empty.style.display = list.length ? 'none' : '';
      ul.innerHTML = list.map(function (p) {
        var idx = manualOrder.indexOf(p.id);
        var num = idx === -1 ? '' : '<span class="badge st-delivered">' + (idx + 1) + '</span> ';
        return '<li data-manual-parcel="' + p.id + '" style="cursor:pointer">' +
          '<div class="manual-row"><input type="checkbox" class="trip-check" data-manual-check="' + p.id + '"' + (idx === -1 ? '' : ' checked') + ' aria-label="رتّب الشحنة دي">' +
          '<div class="row-body"><div class="title">' + num + esc(p.recipient_name) + '</div>' +
          '<div class="meta">' + esc(villageLabel(p)) + ' — ' + esc(p.district || '') + '</div>' +
          '<div class="meta">' + esc(p.address) + '</div></div></div></li>';
      }).join('');
      function toggleManual(id) {
        var i = manualOrder.indexOf(id);
        if (i === -1) manualOrder.push(id); else manualOrder.splice(i, 1);
        renderManualTrip();
      }
      $$('#manual-trip-list [data-manual-parcel]').forEach(function (li) {
        li.addEventListener('click', function () { toggleManual(li.dataset.manualParcel); });
      });
      $$('#manual-trip-list [data-manual-check]').forEach(function (cb) {
        cb.addEventListener('click', function (e) { e.stopPropagation(); toggleManual(cb.dataset.manualCheck); });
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

  /* ---------- جولة 15 — بند 1+2: شاشة تأكيد التسجيل + رفعه فوراً ----------
     بعد "اعمل الحساب": شاشة تأكيد كبيرة بدل الرجوع للرئيسية من غير
     رسالة، وزرار "رجوع لتسجيل الدخول". والتسجيل بيترفع للسيرفر فوراً
     من غير ما المستخدم يسجل دخول — ولو مفيش نت، رسالة واضحة ومحاولة
     تلقائية كل 20 ثانية (لحد 10 مرات) لحد ما يوصل. */
  function resetRegisterView() {
    var form = $('#register-form'); if (form) form.hidden = false;
    var done = $('#register-done'); if (done) done.hidden = true;
    var msg = $('#register-msg'); if (msg) { msg.textContent = ''; msg.className = 'form-msg'; }
    var sug = $('#register-suggest'); if (sug) sug.textContent = '';
  }
  function showRegisterDone(name) {
    var form = $('#register-form'); if (form) form.hidden = true;
    var done = $('#register-done'); if (done) done.hidden = false;
    setRegisterSyncStatus(null);
  }
  function setRegisterSyncStatus(ok) {
    var el = $('#register-sync-status'); if (!el) return;
    if (ok === null) { el.textContent = '⏳ بنرفع طلبك للسيرفر…'; el.className = 'form-msg'; }
    else if (ok) { el.textContent = '✅ الطلب وصل للسيرفر — إسلام هيشوفه ويفعّله.'; el.className = 'form-msg ok'; }
    else { el.textContent = 'الطلب اتحفظ على موبايلك ولسه موصلش، هيتبعت أول ما النت يرجع.'; el.className = 'form-msg'; }
  }
  function registrationUploaded(username) {
    return dbGetAll('outbox').then(function (items) {
      return !items.some(function (it) { return it.table === 'users' && it.record && normalizeUsername(it.record.username || '') === normalizeUsername(username); });
    });
  }
  var regRetryCount = 0;
  function retryRegistrationSync(username) {
    if (regRetryCount >= 10) return;
    regRetryCount++;
    setTimeout(function () {
      syncOutbox({ silent: true }).then(function () { return registrationUploaded(username); }).then(function (ok) {
        var done = $('#register-done');
        if (ok) { regRetryCount = 0; if (done && !done.hidden) setRegisterSyncStatus(true); }
        else { if (done && !done.hidden) setRegisterSyncStatus(false); retryRegistrationSync(username); }
      });
    }, 20000);
  }

  /* ============================================================
     ربط النماذج والأزرار
     ============================================================ */
  function bindForms() {
    // حساب الأدمن بيتعمل لوحده أول مرة (شوف ensureMainAdmin) —
    // مفيش شاشة إعداد أول مرة، واللي واقف عليه بس إنه يغيّر كلمة السر.

    // جولة 15 — بند 4: زرار مزامنة يدوي في الرئيسية (والشارة نفسها
    // في الهيدر بتعمل كده من زمان — شوف آخر bindForms).
    var hsb = $('#home-sync-btn');
    if (hsb) hsb.addEventListener('click', function () { syncOutbox().then(function () { renderDashboard(); }); });

    // دخول
    $('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validateRequiredFields(e.target, $('#login-msg'))) return;
      doLogin($('#login-username').value, $('#login-password').value, $('#login-msg'));
    });

    // إنشاء حساب جديد: الاسم + اسم المستخدم + كلمة السر بس — من غير إيميل
    $('#register-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#register-msg'), sug = $('#register-suggest');
      if (!validateRequiredFields(e.target, msg)) return;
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
          e.target.reset();
          showRegisterDone(name);
          // جولة 15 — بند 2: ارفع التسجيل للسيرفر فوراً من غير دخول.
          // السبب الجذري: قبل كده مفيش أي مزامنة كانت بتحصل قبل الدخول
          // (الدخول نفسه هو اللي كان بيرفع)، والحساب غير المفعّل
          // مبيقدرش يدخل أصلاً — فالتسجيل كان بيفضل محلي لحد ما ييجي
          // دوره في المزامنة الدورية (دقيقة) أو يتقفل المتصفح قبلها.
          syncOutbox({ silent: true }).then(function () { return registrationUploaded(username); }).then(function (ok) {
            setRegisterSyncStatus(ok);
            if (!ok) retryRegistrationSync(username);
          });
        });
      });
    });

    // إضافة شحنة: محافظة ← مركز ← قرية ← عنوان ← مستلم ← مبلغ
    $('#parcel-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#parcel-msg');
      // 52) الحقول اللي عليها نجمة لازم تتملى — مفيش تسجيل من غيرها
      if (!validateRequiredFields(e.target, msg)) return;
      var name = $('#p-name').value.trim(), address = $('#p-address').value.trim();
      // جولة 15 — بند 9: التليفون أرقام بس، 11 رقم بيبدأ بـ 01
      var phoneRaw = ($('#p-phone').value || '').trim();
      if (phoneRaw && !isValidEgyptPhone(phoneRaw)) { var pp = $('#p-phone'); if (pp) pp.classList.add('field-err'); msg.textContent = 'رقم التليفون لازم ١١ رقم'; msg.className = 'form-msg err'; return; }
      var pp2 = $('#p-phone'); if (pp2) pp2.classList.remove('field-err');
      var total = num($('#p-total').value, null);
      if (total == null || total <= 0) { var pt = $('#p-total'); if (pt) pt.classList.add('field-err'); msg.textContent = 'اكتب إجمالي مبلغ الشحنة (أكبر من صفر).'; msg.className = 'form-msg err'; return; }
      var center = $('#p-center').value, village = $('#p-village').value;
      var villageCustom = '';
      if (village === 'other') {
        villageCustom = $('#p-village-custom').value.trim();
        if (!villageCustom) { msg.textContent = 'اكتب اسم القرية بنفسك.'; msg.className = 'form-msg err'; return; }
      }
      var receivedDate = $('#p-received-date').value;
      var deliveryDate = $('#p-delivery-date').value;
      var parcel;
      if (editingParcel) {
        // 43) تعديل شحنة موجودة — الحالة وتاريخ الإنشاء واللي عملها زي ما هم
        parcel = editingParcel;
        parcel.awb = $('#p-awb').value.trim();
        parcel.recipient_name = name;
        parcel.recipient_phone = normalizePhone($('#p-phone').value);
        parcel.address = address;
        parcel.landmark = '';
        parcel.district = center;
        parcel.governorate = 'المنوفية';
        parcel.village = village; parcel.village_custom = villageCustom;
        parcel.parcel_value = total; parcel.cod_amount = total; parcel.total_amount = total;
        parcel.received_date = receivedDate;
        parcel.delivery_date = deliveryDate;
        parcel.updated_at = new Date().toISOString();
      } else {
      parcel = {
        id: uid(),
        awb: $('#p-awb').value.trim(),
        recipient_name: name,
        recipient_phone: normalizePhone($('#p-phone').value),
        address: address,
        landmark: '',
        district: center,
        governorate: 'المنوفية',
        village: village, village_custom: villageCustom,
        lat: null,
        lng: null,
        parcel_value: total, cod_amount: total, total_amount: total,
        fee: 0,
        status: 'pending', failure_reason: '', rejection_reason: '', rejection_custom: '',
        return_reason: '', return_custom: '',
        received_date: receivedDate,
        delivery_date: deliveryDate,
        assigned_to: null, handed_to: null,
        created_by: currentUser.id,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString()
      };
      }
      var wasEditing = !!editingParcel;
      // جولة 12 — بند 75: تغيير الحالة من فورم التعديل (لو اتغيرت)
      // — بيتطبق على الشحنة هنا، والحدث بيتسجّل مع الحفظ تحت.
      var statusChange = null;
      if (editingParcel && editStatusChoice) {
        statusChange = buildEditStatusEvent(parcel, editStatusChoice, parcel.status);
        if (statusChange && statusChange.error) {
          var em = $('#parcel-edit-status-msg');
          if (em) { em.textContent = statusChange.error; em.className = 'form-msg err'; }
          return;
        }
      }
      var saveP = saveRecord('parcels', parcel);
      if (statusChange && statusChange.event) saveP = saveP.then(function () { return saveRecord('events', statusChange.event); });
      saveP.then(function () {
        msg.textContent = wasEditing ? '✅ التعديل اتحفظ.' : '✅ الشحنة اتسجلت.'; msg.className = 'form-msg ok';
        // العميل بيتحفظ لوحده عشان المرة الجاية يتملا تلقائي
        upsertCustomer({ name: name, phone: parcel.recipient_phone, address: address, district: center, village: village, village_custom: villageCustom });
        resetParcelFormMode();
        e.target.reset();
        setTimeout(function () { showScreen('my-parcels'); }, 600);
      });
    });

    // أدوات التعديل في فورم الشحنة (بتظهر في وضع التعديل بس)
    var per = $('#parcel-edit-revert');
    if (per) per.addEventListener('click', function () { var id = editingParcelId; if (!id) return; resetParcelFormMode(); revertParcelStatus(id); setTimeout(function () { showScreen('my-parcels'); }, 100); });
    // جولة 12 — بند 75: اختيار الحالة جوه فورم التعديل (delegation
    // عشان صناديق السبب بتترسم ديناميكي من renderEditStatusBox)
    var esb = $('#parcel-edit-status-box');
    if (esb) {
      esb.addEventListener('click', function (e) {
        if (!editStatusChoice) return;
        var t = (e.target && e.target.closest) ? e.target.closest('[data-edit-status],[data-edit-postpone-choice],[data-edit-reason]') : null;
        if (!t) return;
        if (t.dataset.editStatus) {
          editStatusChoice.status = t.dataset.editStatus;
        } else if (t.dataset.editPostponeChoice) {
          editStatusChoice.postponeChoice = t.dataset.editPostponeChoice;
        } else if (t.dataset.editReason) {
          editStatusChoice.reason = t.dataset.editReason;
          if (t.dataset.editReason !== 'other') editStatusChoice.custom = '';
        }
        renderEditStatusBox();
      });
      esb.addEventListener('change', function (e) {
        if (!editStatusChoice) return;
        if (e.target.id === 'parcel-edit-postpone-date') editStatusChoice.postponeDate = e.target.value;
      });
      esb.addEventListener('input', function (e) {
        if (!editStatusChoice) return;
        if (e.target.id === 'parcel-edit-reject-custom') editStatusChoice.custom = e.target.value;
      });
    }
    // بند 64: المسح جوه فورم التعديل بس (مش في صف شحناتي) — نفس تأكيد
    // المسح باسم الشحنة ومبلغها، وبيشيل الشحنة دي بس + أحداثها وتعييناتها
    var ped = $('#parcel-edit-delete');
    if (ped) ped.addEventListener('click', function () {
      var id = editingParcelId; if (!id) return;
      deleteOneParcel(id).then(function (ok) {
        if (!ok) return;
        resetParcelFormMode();
        var f = $('#parcel-form'); if (f) f.reset();
        showScreen('my-parcels');
      });
    });
    var pec = $('#parcel-edit-cancel');
    if (pec) pec.addEventListener('click', function () { resetParcelFormMode(); var f = $('#parcel-form'); if (f) f.reset(); showScreen('my-parcels'); });

    // تعليم الطرد
    $('#pd-delivered').addEventListener('click', function () { markParcel('delivered'); });
    $('#pd-rejected').addEventListener('click', function () { markParcel('rejected'); });
    $('#pd-rescheduled').addEventListener('click', function () { markParcel('rescheduled'); });

    // تحليلات اليوم: تغيير التاريخ (وبيتزامن مع تاريخ شحنات اليوم)
    $('#dash-date').addEventListener('change', function () {
      dashDate = $('#dash-date').value || todayISO();
      shipmentsDate = dashDate;
      renderDashboard();
    });

    // شحناتي: تغيير التاريخ — العدادات والقايمة يمشوا على اليوم المختار
    var mpd = $('#my-parcels-date');
    if (mpd) mpd.addEventListener('change', function () {
      myParcelsDate = mpd.value || todayISO();
      myParcelsDateTouched = true;
      renderMyParcels();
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
      if (!validateRequiredFields(e.target, msg)) return;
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
      if (!validateRequiredFields(e.target, msg)) return;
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
      if (!validateRequiredFields(e.target, msg)) return;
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
      if (!validateRequiredFields(e.target, msg)) return;
      getVehicleSettings(currentUser.id).then(function (v) {
        v.vehicle_type = $('#v-type').value;
        v.fuel_type = $('#v-fuel-type').value;
        v.fuel_price_per_litre = num($('#v-price').value, FUEL_PRICES[$('#v-fuel-type').value]);
        v.km_per_litre = $('#v-kml').value ? num($('#v-kml').value) : (DEFAULT_KML[v.vehicle_type] || 30);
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

    // الجرس (جولة 14 — بند 84): الدوس عليه يفتح شاشة الإشعارات
    var bell = $('#reminder-bell');
    if (bell) bell.addEventListener('click', function () {
      showScreen('notifications');
    });
    var remT = $('#reminder-toggle-btn');
    if (remT) remT.addEventListener('click', function () {
      getReminderOn().then(function (on) {
        var next = !on;
        if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
          try { Notification.requestPermission().catch(function () {}); } catch (e) {}
        }
        return setReminderOn(next).then(function () {
          remT.textContent = next ? '🔔 التنبيه شغال — دوس عشان توقفه' : '🔔 فكّرني آخر اليوم';
        });
      });
    });
    var bk = $('#backup-btn');
    if (bk) bk.addEventListener('click', function () { downloadBackup(); });
    // تقرير (تاب جديد): يوم / فترة + تنزيل
    $$('#report2-mode .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $$('#report2-mode .chip').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
        chip.setAttribute('aria-pressed', 'true');
        report2Mode = chip.dataset.mode;
        var dw = $('#report2-day-wrap'), rw = $('#report2-range-wrap');
        if (dw) dw.hidden = report2Mode !== 'day';
        if (rw) rw.hidden = report2Mode !== 'range';
      });
    });
    var r2run = $('#report2-run-btn'); if (r2run) r2run.addEventListener('click', runReportTab);
    // جولة 14 — بند 82: زرارين سريعين للنطاق — "الكل" و"أنا بس"
    var r2all = $('#report2-scope-all'); if (r2all) r2all.addEventListener('click', function () {
      dbGetAll('users').then(function (users) {
        report2ScopeIds = visibleUserIds(currentUser, users);
        renderReport2Scope(); runReportTab();
      });
    });
    var r2me = $('#report2-scope-me'); if (r2me) r2me.addEventListener('click', function () {
      report2ScopeIds = [currentUser.id];
      renderReport2Scope(); runReportTab();
    });
    var crRun = $('#customer-report-run-btn'); if (crRun) crRun.addEventListener('click', runCustomerReport);
    var r2pdf = $('#report2-pdf-btn'); if (r2pdf) r2pdf.addEventListener('click', downloadReportPDF);
    var r2img = $('#report2-img-btn'); if (r2img) r2img.addEventListener('click', downloadReportImage);
    // شحناتي: بحث + فلترة
    var mps = $('#my-parcels-search');
    if (mps) mps.addEventListener('input', function () { myParcelsSearch = mps.value.trim(); renderMyParcels(); });
    $$('#my-parcels-filter .chip').forEach(function (chip) {
      chip.addEventListener('click', function () { setMyParcelsFilter(chip.dataset.filter); });
    });
    // مرفوضات: فلترة الكل / مفتوحة / مقفولة
    $$('#rejected-filter .chip').forEach(function (chip) {
      chip.addEventListener('click', function () { setRejectedFilter(chip.dataset.rejectedFilter); });
    });
    // عملاء: بحث
    var cs = $('#customers-search');
    if (cs) cs.addEventListener('input', function () { customersSearch = cs.value.trim(); renderCustomers(); });

    // ترس الإعدادات فوق (الهيدر): إعدادات / تعديل الواجهة / اللغة / خروج
    var gearBtn = $('#gear-btn'), gearMenu = $('#gear-menu');
    function closeGearMenu() { if (gearMenu) gearMenu.hidden = true; }
    if (gearBtn && gearMenu) {
      gearBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var show = gearMenu.hidden;
        gearMenu.hidden = !show;
        if (show) { var eu = $('#gear-edit-ui'); if (eu) eu.hidden = !(currentUser && isMainAdmin(currentUser)); }
      });
      gearMenu.addEventListener('click', function (e) {
        if (e.target.closest('[data-goto]')) closeGearMenu();
      });
      document.addEventListener('click', function (e) {
        if (gearMenu && !gearMenu.hidden && !e.target.closest('#gear-menu') && !e.target.closest('#gear-btn')) closeGearMenu();
      });
      // زرار ✕ جوه القايمة نفسها + زرار Escape — يقفلوها على طول
      var gearClose = $('#gear-close');
      if (gearClose) gearClose.addEventListener('click', function (e) { e.stopPropagation(); closeGearMenu(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeGearMenu(); });
    }
    var gearLogout = $('#gear-logout');
    if (gearLogout) gearLogout.addEventListener('click', function () { closeGearMenu(); setSessionId(''); currentUser = null; stopScan(); showScreen('landing'); });
    var gearLang = $('#gear-lang');
    if (gearLang) gearLang.addEventListener('click', function () { closeGearMenu(); alert('التطبيق بالعربي بس حالياً — الإنجليزي لسه مجاش.'); });
    // لو حقل كان متعلّم بالأحمر واتملى، شيل العلامة
    document.addEventListener('input', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('field-err')) e.target.classList.remove('field-err');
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
        // جولة 15 — بند 3: بعد المسح مبيتعملش أدمن محلي — الأدمن
        // بيرجع من السيرفر لو النت شغال، أو من الدخول بعد كده.
        fetchRemoteUsers().then(function () { showScreen('landing'); });
      });
    });
  }

  /* ---------- تشغيل التطبيق ---------- */
  bindForms();
  boot();
})();
