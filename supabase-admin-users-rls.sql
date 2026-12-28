-- رفيق البكالوريا: صلاحيات الأدمن على جداول المستخدمين
-- المشكلة: الطلاب بيظهروا في الليدر بورد (public_profiles مفتوح للمسجلين)
-- بس مش بيظهروا في لوحة التحكم، لأن جدول users بـ RLS بيخلي كل طالب
-- يشوف صفه هو بس، والأدمن ملوش سياسة قراءة على صفوف باقي الطلاب.
-- الحل: سياسات قراءة/تعديل/حذف للأدمن (الموجود في جدول admins) على
-- users و public_profiles و emails. آمن للتشغيل أكتر من مرة.

alter table public.users enable row level security;
alter table public.public_profiles enable row level security;
alter table public.emails enable row level security;

drop policy if exists "users_select_admin" on public.users;
create policy "users_select_admin" on public.users
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

drop policy if exists "users_update_admin" on public.users;
create policy "users_update_admin" on public.users
  for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text))
  with check (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

drop policy if exists "users_delete_admin" on public.users;
create policy "users_delete_admin" on public.users
  for delete to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

drop policy if exists "public_profiles_select_admin" on public.public_profiles;
create policy "public_profiles_select_admin" on public.public_profiles
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

drop policy if exists "public_profiles_delete_admin" on public.public_profiles;
create policy "public_profiles_delete_admin" on public.public_profiles
  for delete to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

drop policy if exists "emails_select_admin" on public.emails;
create policy "emails_select_admin" on public.emails
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

drop policy if exists "emails_delete_admin" on public.emails;
create policy "emails_delete_admin" on public.emails
  for delete to authenticated
  using (exists (select 1 from public.admins a where a.user_id::text = auth.uid()::text));

grant select, update, delete on public.users to authenticated;
grant select, delete on public.public_profiles to authenticated;
grant select, delete on public.emails to authenticated;
