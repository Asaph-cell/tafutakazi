-- Job alerts: when a company's job goes live, every signed-up graduate with email updates on hears about it
-- straight away, once per job. Never sent to the person who posted it. Sent through Resend's batch endpoint,
-- up to 100 emails in one request, so a burst of graduates doesn't hit the per-second limit.

alter table public.tasks add column job_alert_sent_at timestamptz;

create function public.send_email_batch(emails jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  key text;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if key is null or jsonb_array_length(emails) = 0 then
    return;
  end if;
  perform net.http_post(
    url := 'https://api.resend.com/emails/batch',
    headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
    body := emails
  );
exception when others then
  raise warning 'batch email not sent: %', sqlerrm;
end;
$$;
revoke execute on function public.send_email_batch(jsonb) from public, anon, authenticated;

create function public.send_job_alert(p_task uuid) returns int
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
      || '<p style="margin:0 0 16px;color:#5C5C57">' || public.html_escape(t.company_name) || ' · ' || public.html_escape(t.role)
      || coalesce(' · ' || public.html_escape(t.location), '') || coalesce(' · ' || public.html_escape(t.stipend), '')
      || coalesce(' · ' || public.html_escape(t.salary_range), '') || '</p>'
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

-- Fires when a company's job goes live for the first time, whether the automatic check or an admin approves it.
create function public.job_alert_on_live() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'live' and new.company_id is not null and new.job_alert_sent_at is null
     and (tg_op = 'INSERT' or old.status is distinct from 'live') then
    perform public.send_job_alert(new.id);
  end if;
  return new;
end;
$$;
revoke execute on function public.job_alert_on_live() from public, anon, authenticated;

create trigger job_alert_on_live
  after insert or update of status on public.tasks
  for each row execute function public.job_alert_on_live();
