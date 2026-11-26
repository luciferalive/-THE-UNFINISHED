-- Storage buckets, size limits, MIME allow-lists and path-based policies.
-- Path convention: project-files/<project_id>/<file>, project-media/<project_id>/<file>, avatars/<user_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',       'avatars',       true,  2097152,  array['image/png','image/jpeg','image/webp']),
  ('project-media', 'project-media', true,  5242880,  array['image/png','image/jpeg','image/webp','image/gif']),
  ('project-files', 'project-files', false, 26214400, array['application/pdf','application/zip','text/plain','text/markdown','image/png','image/jpeg','image/webp','application/json'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = excluded.public;

create policy avatars_read on storage.objects for select using (bucket_id = 'avatars');
create policy avatars_write on storage.objects for insert with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy media_read on storage.objects for select using (bucket_id = 'project-media');
create policy media_write on storage.objects for insert with check (bucket_id = 'project-media' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy media_delete on storage.objects for delete using (bucket_id = 'project-media' and public.is_owner(((storage.foldername(name))[1])::uuid));

-- Team files: only members may read or write. Public files should go to project-media.
create policy pfiles_read on storage.objects for select using (bucket_id = 'project-files' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy pfiles_write on storage.objects for insert with check (bucket_id = 'project-files' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy pfiles_delete on storage.objects for delete using (bucket_id = 'project-files' and public.is_member(((storage.foldername(name))[1])::uuid));
