-- ============================================================
-- رفيق البكالوريا — جدول طلبات الدعم
-- شغّل الملف ده مرة واحدة في Supabase: SQL Editor → New query → Run
-- آمن للتشغيل أكتر من مرة: مش هيمسح أي طلبات موجودة.
-- مساعد الدعم في المنصة بيرد على الطالب الأول، ولو المشكلة ما اتحلتش
-- بيبعتها هنا، وبتظهر للإدارة في لوحة التحكم قسم «طلبات الدعم».
-- ============================================================

-- جدول الطلبات: الطالب (مسجل أو زائر) يبعت المشكلة، والأدمن يعلّمها اتحلت أو يحذفها
create table if not exists public.support_requests (
  id          text primary key,
  uid         uuid references auth.users (id) on delete set null,
  name        text not null,
  email       text,
  contact     text,
  message     text not null,
  page        text,
  status      text not null default 'pending'
              check (status in ('pending', 'resolved')),
  created_at  bigint not null,
  resolved_at bigint
);

-- تسريع عرض طلبات الطالب وطلبات الأدمن
create index if not exists support_requests_uid_idx
  on public.support_requests (uid, created_at desc);
create index if not exists support_requests_status_idx
  on public.support_requests (status, created_at desc);

-- تفعيل حماية الصفوف: كل طالب يشوف طلباته بس، والأدمن يشوف الكل
alter table public.support_requests enable row level security;

-- الزائر (مش مسجل دخول) يقدر يبعت طلب بس، ولازم يبدأ بحالة قيد المتابعة ومن غير uid
drop policy if exists "support_requests_insert_guest" on public.support_requests;
create policy "support_requests_insert_guest"
  on public.support_requests
  for insert
  to anon
  with check (uid is null and status = 'pending');

-- الطالب المسجل يبعت طلب لنفسه بس، ولازم يبدأ بحالة قيد المتابعة
drop policy if exists "support_requests_insert_own" on public.support_requests;
create policy "support_requests_insert_own"
  on public.support_requests
  for insert
  to authenticated
  with check (uid = auth.uid() and status = 'pending');

-- الطالب يشوف طلباته، والأدمن (موجود في جدول admins) يشوف كل الطلبات
drop policy if exists "support_requests_select_own_or_admin" on public.support_requests;
create policy "support_requests_select_own_or_admin"
  on public.support_requests
  for select
  to authenticated
  using (
    uid = auth.uid()
    or exists (select 1 from public.admins a where a.user_id = auth.uid()::text)
  );

-- الأدمن بس هو اللي يغيّر الحالة (اتحلت / رجوع لقيد المتابعة)
drop policy if exists "support_requests_update_admin" on public.support_requests;
create policy "support_requests_update_admin"
  on public.support_requests
  for update
  to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()::text))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()::text));

-- الطالب يقدر يمسح طلبه وهو لسه قيد المتابعة، والأدمن يقدر يمسح أي طلب
drop policy if exists "support_requests_delete_own_pending_or_admin" on public.support_requests;
create policy "support_requests_delete_own_pending_or_admin"
  on public.support_requests
  for delete
  to authenticated
  using (
    (uid = auth.uid() and status = 'pending')
    or exists (select 1 from public.admins a where a.user_id = auth.uid()::text)
  );

-- صلاحيات الجدول (الحماية الفعلية من الـ policies اللي فوق)
grant insert on public.support_requests to anon;
grant select, insert, update, delete on public.support_requests to authenticated;

-- ============================================================
-- محادثات الدعم: كل رسالة طالب/دعم بتتحفظ، والأدمن يشوف المحادثات
-- كلها في لوحة التحكم قسم «محادثات الدعم».
-- ============================================================
create table if not exists public.support_chats (
  id          text primary key,
  chat_id     text not null,
  uid         uuid references auth.users (id) on delete set null,
  name        text,
  email       text,
  role        text not null check (role in ('user', 'assistant')),
  message     text not null,
  page        text,
  created_at  bigint not null
);
create index if not exists support_chats_chat_idx
  on public.support_chats (chat_id, created_at);
create index if not exists support_chats_created_idx
  on public.support_chats (created_at desc);
alter table public.support_chats enable row level security;
drop policy if exists "support_chats_insert_guest" on public.support_chats;
create policy "support_chats_insert_guest"
  on public.support_chats for insert to anon
  with check (uid is null);
drop policy if exists "support_chats_insert_own" on public.support_chats;
create policy "support_chats_insert_own"
  on public.support_chats for insert to authenticated
  with check (uid = auth.uid());
drop policy if exists "support_chats_select_admin" on public.support_chats;
create policy "support_chats_select_admin"
  on public.support_chats for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()::text));
drop policy if exists "support_chats_delete_admin" on public.support_chats;
create policy "support_chats_delete_admin"
  on public.support_chats for delete to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()::text));
grant insert on public.support_chats to anon;
grant select, insert, delete on public.support_chats to authenticated;
