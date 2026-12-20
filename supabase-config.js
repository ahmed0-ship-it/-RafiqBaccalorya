/* إعدادات Supabase — المفتاح ده publishable (آمن في المتصفح مع RLS).
   الـ secret key ممنوع يتحط هنا. */
window.RAFIQ_SUPABASE_CONFIG = {
  url: "https://ypjibycpnsskbmgdjfka.supabase.co",
  anonKey: "sb_publishable_7fc-XMRnPzjmUo7_hOfN8A_gxhqpZQ5",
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
