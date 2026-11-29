-- ============================================================
-- مندوب — مخطط قاعدة بيانات Supabase (PostgreSQL)
-- ============================================================
-- إزاي تستخدم الملف ده:
--   1) اعمل مشروع مجاني على https://supabase.com
--   2) افتح SQL Editor في لوحة تحكم المشروع والصق الملف ده ونفّذه
--   3) انسخ Project URL و anon key من Project Settings ← API
--      وحطهم في config.js أو في config.local.js
--
-- ملاحظات مهمة:
--   - الأعمدة هنا مطابقة للي بيستخدمه app.js في دالة syncOutbox()
--     — متضيفش أعمدة من عندك من غير ما تعدّل الكود.
--   - المعرّفات (id وكل أعمدة الربط) من نوع text مش uuid، لأن
--     التطبيق بيولّد المعرّفات بنفسه محليًا بصيغة 'id-...' —
--     لو كانت uuid كان الـ upsert هيفشل (400) على كل سجل.
--   - ⚠️ لو نفّذت نسخة قديمة من الملف ده (بأعمدة uuid) في
--     مشروع موجود: امسح الجداول الـ 11 الأول
--     (drop table ... cascade) وبعدين نفّذ الملف ده كامل من
--     جديد — الجداول فاضية في المشروع الجديد فمفيش بيانات هتضيع.
--     مع البلوك ده بيتنفذ GRANT للـ REST API (من غيره المزامنة
--     بتاخد 401 permission denied على كل الجداول).
--   - ⚠️ المصادقة الحقيقية لازم تتنقل لـ Supabase Auth.
--     عمود password_hash هنا مؤقت للنسخة التجريبية المحلية
--     (هاش SHA-256 بسيط) ومش أمان إنتاجي — لما تفعّل Supabase
--     Auth، احذف العمود ده واعتمد على auth.users.
--   - سياسات RLS اللي تحت بسيطة ومفتوحة للتجربة — TODO: شدّدها
--     قبل أي استخدام حقيقي، وطبّق شجرة الأدمن (parent_id):
--     الأدمن الرئيسي يشوف الكل، الأدمن الفرعي يشوف اللي تحته بس،
--     والمندوب العادي يشوف طروده بس.
--   - القاعدة معمولة تستوعب لحد 500 مستخدم وأكتر — الفهارس تحت
--     على parent_id و assigned_to و status عشان القوائم تفضل سريعة.
-- ============================================================

-- ---------- المستخدمون (أدمن واحد + مستخدمين) ----------
-- النموذج النهائي (28 نوفمبر 2026): إسلام (ESLAM) هو الأدمن
-- الرئيسي الوحيد (role = 'main_admin')، والباقي كلهم مستخدمين
-- عاديين (role = 'courier') — مفيش "أدمن فرعي" ولا اختيار دور
-- عند التسجيل. الأدمن الرئيسي يقدر يرقّي أي مستخدم لأدمن مشارك
-- (role = 'admin') من شاشة المستخدمين — الأدمن المشارك بيشوف كل
-- حاجة زي الأدمن الرئيسي بس مشرف بس (مفيش توصيل)، والترقية/
-- التنزيل للأدمن الرئيسي بس، ومستحيل تنزيل الأدمن الرئيسي.
-- كل مستخدم يقدر يضيف مستخدم تحته (parent_id = اللي ضافه)،
-- وبيشوف شغله وشغل اللي تحته بس. الأدمن (الرئيسي والمشارك)
-- بيشوف الكل.
-- role = 'sub_admin' موجود في القيد بس للتوافق مع بيانات قديمة،
-- ومفيش كود جديد بينشئه.
-- parent_id: مين اللي ضافه / اللي فوقه في الشجرة.
--   الأدمن parent_id = NULL، والمستخدم اللي عمل حساب بنفسه من
--   برّه parent_id = NULL لحد ما الأدمن يفعّله ويحطه تحت حد.
-- active: الحساب مفعّل ولا لسه مستني التفعيل — اللي بيعمل حساب
--   بنفسه من برّه بيتعمل active = false لحد ما الأدمن يفعّله.
--   اللي بيتضاف من جوه التطبيق بيتعمل مفعّل على طول.
-- اللي بيظهر جوه التطبيق هو display_name بس (الاسم) — مش
-- username. وusername لازم يبقى مميز (لو متاخد، جرّب رقم جنبه
-- زي islam2 أو islam10) — والتميّز بيتقاس على الشكل المطبّع
-- في app.js (دالة normalizeUsername): كابيتال/سمول واحد،
-- وأشكال الألف والتاء المربوطة والألف المقصورة والتشكيل
-- متطبيعة، فـ "إسلام" و"اسلام" و"ISLAM" مينفعوش يبقوا 3
-- حسابات مختلفة.
create table if not exists users (
  id text primary key,
  username text unique not null,
  display_name text not null,
  password_hash text,                 -- مؤقت (تجريبي) — يُحذف مع Supabase Auth
  role text not null default 'courier'
    check (role in ('main_admin', 'admin', 'sub_admin', 'courier')),
  parent_id text references users(id) on delete set null,
  phone text,
  vehicle_type text default 'motorcycle' check (vehicle_type in ('motorcycle', 'car')),
  active boolean not null default true,
  suspended boolean not null default false, -- موقوف مؤقتًا من الأدمن الرئيسي (جولة 13 — بند 69)
  code text,                             -- كود المندوب (اختياري — بيظهر جنب اسمه في التقرير)
  created_at timestamptz not null default now()
);

-- ترحيل لقاعدة قديمة (نفّذه مرة واحدة لو الجدول موجود أصلًا):
-- السماح بدور 'admin' (أدمن مشارك) في قيد الـ role.
-- + عمود code (كود المندوب) لو مش موجود.
alter table users add column if not exists code text;
alter table users add column if not exists suspended boolean not null default false;
do $$ begin
  alter table users drop constraint users_role_check;
exception when undefined_object then null; end $$;
alter table users add constraint users_role_check
  check (role in ('main_admin', 'admin', 'sub_admin', 'courier'));

-- ---------- الطرود ----------
-- status: 'pending' (مستلم من الشركة ولسه متوزعش) /
--         'assigned' (اتسلم لمندوب) /
--         'delivered' / 'rejected' (مرفوضة — بتفضل معلّقة لحد ما ترجع الشركة) /
--         'failed' (قديم — للتوافق مع أحداث سابقة) /
--         'rescheduled' (اتأجل لليوم التالي — delivery_date بيتنقل لبكرة) /
--         'returned' (رجع للشركة) / 'handed' (اتسلم لمندوب فرعي)
-- delivery_date: تاريخ الشحنة (شحنات اليوم) — غير created_at اللي هو وقت التسجيل
-- rejection_reason: مفتاح واحد من أسباب الرفض الخمسة ('refused_customer' /
--   'damaged' / 'not_available' / 'late' / 'wrong_address' / 'other')
-- rejection_custom: السبب المكتوب يدويًا لما يختار "غير ذلك"
-- assigned_to: المندوب الحالي المسؤول عن الطرد (NULL = عند الأدمن الرئيسي)
-- handed_to: لو الأدمن سلّم الطرد لمندوب فرعي، مين هو (للمراجعة)
-- cod_amount: المبلغ المفروض تحصيله من العميل (جنيه)
-- parcel_value: قيمة المنتج نفسه (جنيه)
-- fee: أجر المندوب عن الطرد ده (جنيه) — بيتحدد من المشغّل، مفيش سعر مخترع
-- district: المنطقة / الحي (للترتيب بالدور) — الكود البريدي مش مطلوب أبدًا
-- landmark: علامة مميزة للعنوان (أساسي في مصر)
create table if not exists parcels (
  id text primary key,
  awb text,                            -- رقم الشحنة / الباركود (لو موجود)
  recipient_name text not null,
  recipient_phone text,
  address text not null,
  landmark text,
  district text,                         -- المركز (المنوفية)
  governorate text,
  village text,                          -- القرية (أو 'other' لو كتبها يدوي)
  village_custom text,                   -- اسم القرية المكتوب يدوي مع "غير ذلك"
  lat numeric,
  lng numeric,
  parcel_value numeric not null default 0,
  cod_amount numeric not null default 0,
  total_amount numeric not null default 0, -- إجمالي مبلغ الشحنة (اللي المفروض يستلمه من العميل)
  fee numeric not null default 0,
  status text not null default 'pending'
    check (status in ('pending','assigned','delivered','failed','rejected','rescheduled','returned','handed')),
  failure_reason text,
  rejection_reason text,               -- مفتاح سبب الرفض (من الخمسة أو 'other')
  rejection_custom text,                -- السبب اليدوي مع "غير ذلك"
  rejection_outcome text,               -- قفل قضية المرفوضة: 'returned' (مرتجع للشركة) أو 'other' (غير ذلك) أو null (مفتوحة) — جولة 13
  rejection_outcome_note text,          -- النص الحر مع "غير ذلك" (مثلاً: إعدام) — جولة 13
  delivery_date date,                   -- تاريخ التسليم للعميل
  rescheduled_from date,                -- يوم التأجيل الأصلي (لو اتأجلت) — جولة 8
  received_date date,                   -- تاريخ الاستلام من الشركة
  assigned_to text references users(id) on delete set null,
  handed_to text references users(id) on delete set null,
  created_by text references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- تسليم الطرود بين المستخدمين ----------
-- كل مرة أدمن يسلّم طرود لمندوب (أو لمندوب فرعي) بتتسجل هنا،
-- عشان آخر اليوم يتحسب "كل واحد المفروض يجيب كام".
create table if not exists assignments (
  id text primary key,
  parcel_id text not null references parcels(id) on delete cascade,
  from_user_id text references users(id) on delete set null,
  to_user_id text not null references users(id) on delete cascade,
  assigned_at timestamptz not null default now()
);

-- ---------- أحداث التسليم (سجل كل طرد) ----------
-- كل تعليم (اتسلم / فشل / اتأجل / رجع) بيتسجل كحدث منفصل،
-- مع الوقت والـ GPS لحظة الفعل (مش لحظة المزامنة) وصورة إثبات لو فيه.
-- attempts: رقم المحاولة (1، 2، 3...) — بعد 2-3 محاولات فاشلة الطرد بيرجع
create table if not exists delivery_events (
  id text primary key,
  parcel_id text not null references parcels(id) on delete cascade,
  user_id text references users(id) on delete set null,
  status text not null,                 -- 'delivered' / 'rejected' / 'failed' / 'rescheduled' / 'returned'
  failure_reason text,
  rejection_reason text,
  rejection_custom text,
  cod_collected numeric default 0,      -- اللي اتحصّل فعلًا (ممكن يختلف عن المتوقع)
  note text,
  photo_data text,                      -- صورة إثبات التسليم (base64 مضغوطة) — اختياري
  lat numeric,
  lng numeric,
  event_at timestamptz not null default now(),  -- وقت الفعل نفسه
  synced_at timestamptz
);

-- ---------- المصاريف ----------
-- category: 'oil' / 'tyre' / 'repair' / 'service' (دول صيانة) /
--           'toll' / 'parking' / 'phone' / 'other' (مصاريف مشوار) /
--           'handover' (تسليم فلوس تحصيل للي فوقه — بيقلل "المفروض يورّده")
-- ملحوظة: البنزين مش مصروف عادي هنا — بيتسجل في fuel_logs وبيتحسب
-- من الكيلومترات (fuel_logs)، عشان ميتخصمش مرتين.
create table if not exists expenses (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  category text not null,
  amount numeric not null,
  note text,
  receipt_photo text,
  expense_date date not null default CURRENT_DATE,
  created_at timestamptz not null default now()
);

-- ---------- سجلات البنزين (لتعليم كم/لتر الحقيقي) ----------
-- كل تعبئة: لترات + مبلغ + قراءة العداد. التطبيق بيحسب
-- كم/لتر الحقيقي = الكيلومترات بين تعبئتين ÷ اللترات.
create table if not exists fuel_logs (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  litres numeric,
  amount numeric,
  price_per_litre numeric,
  odometer_km numeric,
  fuel_type text default '92',
  logged_at timestamptz not null default now()
);

-- ---------- المشاوير (الرحلات) ----------
-- distance_source: 'gps' (تتبع GPS والموبايل مفتوح) /
--   'odometer' (فرق العداد) / 'manual' (يدوي) / 'planned' /
--   'areas' (تقدير بالمناطق — بيتسجل كمشوار بمجموع تقديرات المناطق).
--   تقديرات المناطق نفسها (اسم المنطقة ← كم) محلية على موبايل كل
--   مندوب بس لحد دلوقتي (settings id = 'areas_' + user_id) — مفيش
--   جدول ليها في Supabase لسه، ولو اتعمل يبقى جدول area_estimates.
--                  'odometer' (فرق قراءة العداد) /
--                  'manual' (إدخال يدوي) / 'planned' (مسافة مخططة)
-- ملحوظة: الـ PWA مبيقدرش يتتبع GPS في الخلفية بشكل موثوق لما
-- المتصفح يتقفل أو الموبايل ينام — التتبع شغال والمشوار مفتوح بس.
create table if not exists trips (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  vehicle_type text not null default 'motorcycle',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  distance_km numeric default 0,
  distance_source text default 'gps',
  odometer_start numeric,
  odometer_end numeric,
  created_at timestamptz not null default now()
);

-- ---------- إعدادات المركبة والتكاليف (سجل واحد لكل مستخدم) ----------
-- fuel_price_per_litre: سعر اللتر (قابل للتعديل — أسعار نوفمبر 2026:
--   بنزين 92: 22.25، 95: 24.00، 80: 20.75، ديزل: 20.50 جنيه/لتر —
--   دي لقطة تاريخية مش سعر ثابت، لازم تتعدل لما الأسعار تتغير)
-- km_per_litre: كم/لتر (قابل للتعديل، والتطبيق بيتعلمه من fuel_logs)
-- purchase_price / resale_value / lifetime_km: لحساب الإهلاك لكل كم
-- monthly_depreciation: بديل شهري لو الأرقام دي مش معروفة
-- fee_per_parcel: أجر الطرد (بيحدده المشغّل — مفيش سعر مخترع)
create table if not exists vehicle_settings (
  user_id text primary key references users(id) on delete cascade,
  vehicle_type text not null default 'motorcycle',
  fuel_type text not null default '92',
  fuel_price_per_litre numeric not null default 22.25,
  km_per_litre numeric,
  purchase_price numeric,
  resale_value numeric,
  lifetime_km numeric,
  monthly_depreciation numeric,
  fee_per_parcel numeric not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- نصوص الواجهة (app_settings) ----------
-- نصوص الواجهة القابلة للتعديل من الأدمن الرئيسي بس (اسم التطبيق،
-- عناوين الشاشات، أزرار الواجهة، أسباب الرفض الخمسة). سجل واحد
-- بمفتاح 'ui_text' وقيمته JSON فيه كل النصوص. التطبيق بيقرا
-- الكتابات من هنا (بعد المزامنة) أو من نسخته المحلية.
create table if not exists app_settings (
  key text primary key,
  value text not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------- العملاء المحفوظين ----------
create table if not exists customers (
  id text primary key,
  name text not null,
  phone text not null,
  address text,
  addresses jsonb not null default '[]',
  district text,
  village text,
  village_custom text,
  governorate text default 'المنوفية',
  created_by text references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- محاولات تسجيل الدخول (جولة 14 — بند 84) ----------
-- كل محاولة دخول (ناجحة أو فاشلة) بتتسجل هنا عشان الأدمن يشوفها
-- من موبايله — من غير كلمة السر أبدًا: بس اسم المستخدم اللي اتحاول
-- بيه، وصاحب الحساب لو موجود (user_id)، وناجحة ولا فاشلة وليه
-- (reason: ok / wrong_password / not_found / inactive / suspended /
-- no_password). السجل للقراءة والمتابعة بس — مفيش مسح من التطبيق.
create table if not exists login_events (
  id text primary key,
  username text,
  user_id text references users(id) on delete set null,
  success boolean not null default false,
  reason text,
  attempted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Row Level Security ----------
alter table users enable row level security;
alter table parcels enable row level security;
alter table assignments enable row level security;
alter table delivery_events enable row level security;
alter table expenses enable row level security;
alter table fuel_logs enable row level security;
alter table trips enable row level security;
alter table vehicle_settings enable row level security;
alter table app_settings enable row level security;
alter table customers enable row level security;
alter table login_events enable row level security;

-- TODO: شدّد السياسات دي قبل الاستخدام الحقيقي!
-- السياسات اللي تحت مفتوحة للتجربة والتطوير بس (أي عميل يقدر
-- يقرأ ويكتب) — لازم تتغير لـ: كل مستخدم يشوف سجلاته بس،
-- والأدمن الفرعي يشوف اللي تحته، والأدمن الرئيسي يشوف الكل،
-- وده بعد تفعيل Supabase Auth وربط auth.uid() بجدول users.
create policy "dev: allow all on users"            on users            for all using (true) with check (true);
create policy "dev: allow all on parcels"          on parcels          for all using (true) with check (true);
create policy "dev: allow all on assignments"      on assignments      for all using (true) with check (true);
create policy "dev: allow all on delivery_events"  on delivery_events  for all using (true) with check (true);
create policy "dev: allow all on expenses"         on expenses         for all using (true) with check (true);
create policy "dev: allow all on fuel_logs"        on fuel_logs        for all using (true) with check (true);
create policy "dev: allow all on trips"            on trips            for all using (true) with check (true);
create policy "dev: allow all on vehicle_settings" on vehicle_settings for all using (true) with check (true);
create policy "dev: allow all on app_settings" on app_settings for all using (true) with check (true);
create policy "dev: allow all on customers" on customers for all using (true) with check (true);
create policy "dev: allow all on login_events" on login_events for all using (true) with check (true);

-- ترحيل لقاعدة موجودة أصلًا (نفّذ البلوك ده بس لو نفّذت نسخة قديمة من الملف):
-- alter table parcels drop constraint if exists parcels_status_check;
-- alter table parcels add constraint parcels_status_check check (status in ('pending','assigned','delivered','failed','rejected','rescheduled','returned','handed'));
-- alter table parcels add column if not exists rejection_reason text;
-- alter table parcels add column if not exists rejection_custom text;
-- alter table parcels add column if not exists delivery_date date;
-- alter table parcels add column if not exists rejection_outcome text;
-- alter table parcels add column if not exists rejection_outcome_note text;
-- alter table delivery_events add column if not exists rejection_reason text;
-- alter table delivery_events add column if not exists rejection_custom text;
-- alter table users add column if not exists active boolean not null default true;

-- فهارس للأداء (مهمة مع 500 مستخدم)
create index if not exists idx_users_parent_id    on users(parent_id);
create index if not exists idx_users_role         on users(role);
create index if not exists idx_parcels_assigned_to on parcels(assigned_to);
create index if not exists idx_parcels_status     on parcels(status);
create index if not exists idx_parcels_created_by on parcels(created_by);
create index if not exists idx_parcels_awb        on parcels(awb);
create index if not exists idx_parcels_delivery_date on parcels(delivery_date);
create index if not exists idx_assignments_to     on assignments(to_user_id);
create index if not exists idx_assignments_parcel on assignments(parcel_id);
create index if not exists idx_events_parcel      on delivery_events(parcel_id);
create index if not exists idx_events_user        on delivery_events(user_id);
create index if not exists idx_login_user        on login_events(user_id);
create index if not exists idx_login_attempted   on login_events(attempted_at);
create index if not exists idx_expenses_user      on expenses(user_id);
create index if not exists idx_fuel_user          on fuel_logs(user_id);
create index if not exists idx_trips_user         on trips(user_id);

--- ---------- ترحيل جولة التعديلات 2 (المنوفية + إجمالي المبلغ) ----------
--- للي عنده قاعدة بيانات جاهزة من قبل: الأعمدة الجديدة بتتضاف من غير ما تمسح حاجة.
alter table parcels add column if not exists village text;
alter table parcels add column if not exists village_custom text;
alter table parcels add column if not exists total_amount numeric not null default 0;
alter table parcels add column if not exists received_date date;
alter table parcels add column if not exists rescheduled_from date; -- جولة 8: يوم التأجيل الأصلي
alter table customers add column if not exists addresses jsonb not null default '[]'; -- جولة 10: عناوين إضافية للعميل
alter table login_events add column if not exists attempted_at timestamptz; -- جولة 14 — بند 84: وقت محاولة الدخول

-- ---------- صلاحيات الـ REST API ----------
-- لازم: سياسات RLS لوحدها مش كفاية — PostgREST بيرفض أي جدول
-- من غير GRANT صريح لدور anon. من غير البلوك ده التطبيق بياخد
-- 401 permission denied على كل الجداول والمزامنة مبتشتغلش.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
