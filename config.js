/* ============================================================
   تطبيق الدليفري (مندوب شحن) — إعدادات الاتصال السحابي
   ============================================================
   // إزاي تملأ الإعدادات دي (بالعربي):
   // 1) اعمل مشروع مجاني على Supabase من https://supabase.com
   // 2) نفّذ ملف supabase/schema.sql في محرر SQL بتاع المشروع
   // 3) من صفحة Project Settings ← API انسخ:
   //    - Project URL وحطها في supabaseUrl
   //    - anon public key وحطها في supabaseAnonKey
   // 4) عندك طريقتين للملء:
   //    (أ) عدّل القيمتين دول مباشرة في الملف ده، أو
   //    (ب) اعمل ملف اسمه config.local.js جنب الملف ده وحط فيه:
   //        window.DELIVERY_INJECTED_CONFIG = {
   //          supabaseUrl: "https://xxxx.supabase.co",
   //          supabaseAnonKey: "eyJhbGciOi..."
   //        };
   //        وملف config.local.js ده متجاهَل في .gitignore عشان
   //        المفاتيح متطلعش على GitHub أبدًا.
   // 5) لو القيمتين فاضيين، التطبيق بيشتغل محليًا بالكامل
   //    (وضع محلي فقط) وبيحفظ البيانات على الموبايل، وبيزامنها
   //    لما تتوصل الإعدادات والنت يرجع.
   //
   // ⚠️ مهم جدًا: من غير Supabase متوصّل، نفس الحساب على موبايل
   // تاني مش هيشوف نفس البيانات — كل موبايل ليه نسخة محلية
   // مستقلة. المزامنة بين الأجهزة بتحصل بس بعد توصيل Supabase.
   // ⚠️ المفتاح اللي تحت ده هو الـ anon public key — مفتاح عام
   // بالتصميم (أي حد يقدر يشوفه من كود التطبيق) وحماية البيانات
   // بتيجي من سياسات RLS في قاعدة البيانات، مش من إخفاء المفتاح.
   // لكن متكتبش هنا أبدًا كلمة سر قاعدة البيانات ولا الـ service_role
   // key — دول أسرار ومكانهم في لوحة Supabase بس.
   // المشروع المتوصّل: mandoub (Frankfurt) — شوف README.
   ============================================================ */

(function () {
  'use strict';

  // لو فيه إعدادات محقونة من برّه (مثلاً من config.local.js)
  // استخدمها، غير كده خلّي القيم فاضية.
  var injected = (typeof window !== 'undefined' && window.DELIVERY_INJECTED_CONFIG) || {};

  window.DELIVERY_CONFIG = {
    supabaseUrl: injected.supabaseUrl || 'https://xvjvpzavajflzeacvxob.supabase.co',
    supabaseAnonKey: injected.supabaseAnonKey || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh2anZwemF2YWpmbHplYWN2eG9iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5MDc3NTUsImV4cCI6MjExMTQ4Mzc1NX0.DTSp4fJS3eVCduG8zY35CHfYrU_dJMmyu34RveSn4dM'
  };

  // التطبيق يعتبر نفسه "متصل سحابيًا" بس لو القيمتين موجودين.
  window.DELIVERY_CONFIGURED =
    Boolean(window.DELIVERY_CONFIG.supabaseUrl) &&
    Boolean(window.DELIVERY_CONFIG.supabaseAnonKey);
})();
