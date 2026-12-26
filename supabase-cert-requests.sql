-- ============================================================
-- رفيق البكالوريا — جدول طلبات الشهادات
-- شغّل الملف ده مرة واحدة في Supabase: SQL Editor → New query → Run
-- آمن للتشغيل أكتر من مرة: مش هيمسح أي طلبات موجودة.
-- ============================================================

-- جدول الطلبات: الطالب يبعت طلب، والأدمن يقبل أو يرفض من لوحة التحكم
create table if not exists public.cert_requests (
  id            text primary key,
  uid           uuid not null references auth.users (id) on delete cascade,
  name          text not null,
  email         text,
  subject       text not null,
  note          text,
  status        text not null default 'pending'
                check (status in ('pending', 'approved', 'rejected')),
  created_at    bigint not null,
  decided_at    bigint,
  decision_note text
);

-- منع تكرار طلب قيد المراجعة لنفس الطالب ونفس المادة
create unique index if not exists cert_requests_one_pending_per_subject
  on public.cert_requests (uid, subject)
  where status = 'pending';

-- تسريع عرض طلبات الطالب وطلبات الأدمن
create index if not exists cert_requests_uid_idx
  on public.cert_requests (uid, created_at desc);
create index if not exists cert_requests_status_idx
  on public.cert_requests (status, created_at desc);

-- تفعيل حماية الصفوف: كل طالب يشوف طلباته بس، والأدمن يشوف الكل
alter table public.cert_requests enable row level security;

-- الطالب يبعت طلب لنفسه بس، ولازم يبدأ بحالة قيد المراجعة
drop policy if exists "cert_requests_insert_own" on public.cert_requests;
create policy "cert_requests_insert_own"
  on public.cert_requests
  for insert
  to authenticated
  with check (uid = auth.uid() and status = 'pending');

-- الطالب يشوف طلباته، والأدمن (موجود في جدول admins) يشوف كل الطلبات
drop policy if exists "cert_requests_select_own_or_admin" on public.cert_requests;
create policy "cert_requests_select_own_or_admin"
  on public.cert_requests
  for select
  to authenticated
  using (
    uid = auth.uid()
    or exists (select 1 from public.admins a where a.user_id = auth.uid()::text)
  );

-- الأدمن بس هو اللي يغيّر الحالة (قبول / رفض)
drop policy if exists "cert_requests_update_admin" on public.cert_requests;
create policy "cert_requests_update_admin"
  on public.cert_requests
  for update
  to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()::text))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()::text));

-- الطالب يقدر يمسح طلبه وهو لسه قيد المراجعة، والأدمن يقدر يمسح أي طلب
drop policy if exists "cert_requests_delete_own_pending_or_admin" on public.cert_requests;
create policy "cert_requests_delete_own_pending_or_admin"
  on public.cert_requests
  for delete
  to authenticated
  using (
    (uid = auth.uid() and status = 'pending')
    or exists (select 1 from public.admins a where a.user_id = auth.uid()::text)
  );

-- صلاحيات الجدول للمستخدمين المسجلين (الحماية الفعلية من الـ policies اللي فوق)
grant select, insert, update, delete on public.cert_requests to authenticated;
