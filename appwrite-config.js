/* ============================================================
   إعدادات Appwrite — الملف الوحيد اللي بيتغيّر
   ------------------------------------------------------------
   من Appwrite Console: Project settings → الـ Endpoint والـ Project ID.
   القيم الافتراضية هنا، وتقدر تحطها في الملف ده لو حبيت تفصلها عن الكود.
   الـ API key بتاع السيرفر مش بيتبعت للمتصفح — ممنوع يتحط هنا.
   ============================================================ */
window.RAFIQ_APPWRITE_CONFIG = {
  endpoint: "https://fra.cloud.appwrite.io/v1",
  projectId: "6b26e63900092135eea6",
  databaseId: "rafiq",
  tables: { users: "users", publicProfiles: "public_profiles", teams: "teams", content: "content", emails: "emails" }
};
