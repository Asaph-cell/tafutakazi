-- Job alerts used a raw middle dot that some email apps showed as garbled characters, and blank fields left an
-- empty separator. Now the dot is an HTML entity and blank fields are skipped.

create or replace function public.send_job_alert(p_task uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  poster_email text;
  label text;
  how text;
  html text;
  batch jsonb := '[]'::jsonb;
  sent int := 0;
  g record;
begin
  select tk.*, c.name as company_name into t
  from public.tasks tk join public.companies c on c.id = tk.company_id
  where tk.id = p_task and tk.status = 'live' and tk.job_alert_sent_at is null;
  if t.id is null then
    return 0;
  end if;
  select email into poster_email from auth.users where id = t.created_by;

  label := case t.kind::text when 'internship' then 'internship' when 'graduate_trainee' then 'graduate trainee role'
                when 'volunteer' then 'volunteer role' else 'job' end;
  how := case when t.apply_method = 'direct'
    then 'They take applications directly. Open the job to see how to apply, and send your Tafutakazi profile with your CV so they can see your proven work.'
    else 'Do a short task from the job to show what you can do. The company sees your work and invites the people it wants to interview.' end;

  for g in
    select u.email, p.full_name
    from public.grads gr
    join public.profiles p on p.id = gr.id and p.role = 'grad'
    join auth.users u on u.id = gr.id
    where gr.digest_enabled and u.email_confirmed_at is not null
      and gr.id is distinct from t.created_by
      and lower(u.email) is distinct from lower(poster_email)
  loop
    html := public.email_wrap(
      '<p style="margin:0 0 16px">Hi ' || public.html_escape(split_part(g.full_name, ' ', 1)) || ',</p>'
      || '<p style="margin:0 0 16px">A new ' || label || ' was just posted on Tafutakazi:</p>'
      || '<p style="margin:0 0 4px;font-size:20px;font-weight:bold">' || public.html_escape(t.title) || '</p>'
      || '<p style="margin:0 0 16px;color:#5C5C57">' || public.html_escape(t.company_name) || ' &middot; ' || public.html_escape(t.role)
      || coalesce(' &middot; ' || public.html_escape(nullif(btrim(t.location), '')), '') || coalesce(' &middot; ' || public.html_escape(nullif(btrim(t.stipend), '')), '')
      || coalesce(' &middot; ' || public.html_escape(nullif(btrim(t.salary_range), '')), '') || '</p>'
      || '<p style="margin:0 0 24px">' || how || '</p>'
      || '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr><td style="background:#0A6B4D;border-radius:8px">'
      || '<a href="https://tafutakazi.co.ke/tasks/' || t.id || '" style="display:inline-block;padding:13px 24px;color:#FFFFFF;font-weight:bold;text-decoration:none">See the ' || label || '</a>'
      || '</td></tr></table>'
      || '<p style="margin:0;color:#5C5C57;font-size:14px">Tafutakazi never charges graduates. If anyone asks you for money for a job, report it.</p>',
      'You are getting this because email updates are on in your Tafutakazi profile. <a href="https://tafutakazi.co.ke/me/profile" style="color:#5C5C57">Turn them off</a>');
    batch := batch || jsonb_build_array(jsonb_build_object(
      'from', 'Tafutakazi <hello@tafutakazi.co.ke>', 'to', jsonb_build_array(g.email),
      'subject', 'New ' || label || ': ' || t.title || ' at ' || t.company_name, 'html', html));
    sent := sent + 1;
    if jsonb_array_length(batch) = 100 then
      perform public.send_email_batch(batch);
      batch := '[]'::jsonb;
    end if;
  end loop;
  perform public.send_email_batch(batch);

  update public.tasks set job_alert_sent_at = now() where id = t.id;
  return sent;
end;
$$;
revoke execute on function public.send_job_alert(uuid) from public, anon, authenticated;
