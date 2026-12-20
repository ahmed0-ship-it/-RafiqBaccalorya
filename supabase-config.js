/* إعدادات Supabase — المفتاح ده publishable (آمن في المتصفح مع RLS).
 الـ secret key ممنوع يتحط هنا. */
window.RAFIQ_SUPABASE_CONFIG = {
 url: "https://skhnhdlhmhfhsctgmsgg.supabase.co",
 anonKey: "sb_publishable_vG2DHyY4fNnia4s-8pnLQw_8BI-KGlL",
 tables: {
 users: "users",
 publicProfiles: "public_profiles",
 teams: "teams",
 teamMembers: "team_members",
 content: "content",
 emails: "emails",
 reminders: "reminders"
 }
};
