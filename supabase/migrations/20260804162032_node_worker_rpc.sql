-- Transactional, service-role-only lifecycle operations for the private Node worker.
-- Functions remain SECURITY INVOKER and are not executable by public, anon or authenticated.

create or replace function public.tpl_claim_processing_job(p_runner_job_id text)
returns table (
  processing_run_id uuid,
  contribution_id uuid,
  pipeline_version text,
  participant_id uuid,
  athlete_id uuid,
  storage_bucket text,
  storage_object_key text,
  source_checksum text,
  consent_version text,
  shoe_type text
)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_job record;
begin
  select
    r.id as processing_run_id,
    r.contribution_id,
    r.pipeline_version,
    c.participant_id,
    p.public_id as athlete_id,
    c.storage_bucket,
    c.storage_object_key,
    c.file_sha256 as source_checksum,
    cv.version_label as consent_version
  into v_job
  from public.tpl_processing_runs r
  join public.tpl_contributions c on c.id = r.contribution_id
  join public.tpl_participants p on p.id = c.participant_id
  join public.tpl_consent_versions cv on cv.id = c.consent_version_id
  where r.status = 'queued'
    and c.status = 'uploaded'
    and c.withdrawn_at is null
    and c.storage_object_key is not null
    and c.file_sha256 is not null
  order by r.created_at, r.id
  for update of r, c skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.tpl_contributions
  set status = 'processing', updated_at = clock_timestamp()
  where id = v_job.contribution_id
    and status = 'uploaded'
    and withdrawn_at is null;
  if not found then
    raise exception using errcode = '40001', message = 'processing_state_conflict';
  end if;

  update public.tpl_processing_runs
  set status = 'running',
      runner_job_id = p_runner_job_id,
      started_at = clock_timestamp(),
      updated_at = clock_timestamp()
  where id = v_job.processing_run_id and status = 'queued';
  if not found then
    raise exception using errcode = '40001', message = 'processing_state_conflict';
  end if;

  insert into public.tpl_audit_events
    (contribution_id, event_code, actor_kind, result, detail_code)
  values
    (v_job.contribution_id, 'processing_claimed', 'processor', 'started', 'private_worker_node');

  return query select
    v_job.processing_run_id,
    v_job.contribution_id,
    v_job.pipeline_version,
    v_job.participant_id,
    v_job.athlete_id,
    v_job.storage_bucket,
    v_job.storage_object_key,
    v_job.source_checksum,
    v_job.consent_version,
    'unknown'::text;
end;
$$;

create or replace function public.tpl_processing_job_is_active(
  p_processing_run_id uuid,
  p_contribution_id uuid,
  p_runner_job_id text
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.tpl_processing_runs r
    join public.tpl_contributions c on c.id = r.contribution_id
    where r.id = p_processing_run_id
      and r.contribution_id = p_contribution_id
      and r.runner_job_id = p_runner_job_id
      and r.status = 'running'
      and c.status = 'processing'
      and c.withdrawn_at is null
  );
$$;

create or replace function public.tpl_mark_processing_job_failed(
  p_processing_run_id uuid,
  p_contribution_id uuid,
  p_runner_job_id text,
  p_failure_code text,
  p_failure_detail text
)
returns boolean
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if p_failure_code !~ '^[a-z0-9_]{1,80}$' or length(p_failure_detail) > 500 then
    return false;
  end if;

  update public.tpl_processing_runs
  set status = 'failed',
      failure_code = p_failure_code,
      failure_detail_sanitised = p_failure_detail,
      completed_at = clock_timestamp(),
      updated_at = clock_timestamp()
  where id = p_processing_run_id
    and contribution_id = p_contribution_id
    and runner_job_id = p_runner_job_id
    and status = 'running';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    return false;
  end if;

  update public.tpl_contributions
  set status = 'rejected',
      rejection_code = p_failure_code,
      updated_at = clock_timestamp()
  where id = p_contribution_id
    and status = 'processing'
    and withdrawn_at is null;

  insert into public.tpl_audit_events
    (contribution_id, event_code, actor_kind, result, detail_code)
  values
    (p_contribution_id, 'processing_completed', 'processor', 'failed', p_failure_code);
  return true;
end;
$$;

create or replace function public.tpl_finalise_processing_job(
  p_processing_run_id uuid,
  p_contribution_id uuid,
  p_participant_id uuid,
  p_runner_job_id text,
  p_storage_bucket text,
  p_storage_object_key text,
  p_artifact_sha256 text,
  p_schema_version text,
  p_record_count integer,
  p_artifact_kind text
)
returns boolean
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_state record;
begin
  if p_artifact_kind <> 'chunk_table'
     or p_storage_bucket <> 'tpl-derived-private'
     or p_artifact_sha256 !~ '^[0-9a-f]{64}$'
     or p_record_count < 0 then
    return false;
  end if;

  select r.status as run_status, c.status as contribution_status, c.withdrawn_at,
         c.participant_id, c.derived_delete_after
  into v_state
  from public.tpl_processing_runs r
  join public.tpl_contributions c on c.id = r.contribution_id
  where r.id = p_processing_run_id
    and r.contribution_id = p_contribution_id
    and r.runner_job_id = p_runner_job_id
  for update of r, c;

  if not found
     or v_state.run_status <> 'running'
     or v_state.contribution_status <> 'processing'
     or v_state.withdrawn_at is not null
     or v_state.participant_id <> p_participant_id then
    return false;
  end if;

  insert into public.tpl_derived_artifacts
    (contribution_id, participant_id, processing_run_id, artifact_kind,
     storage_bucket, storage_object_key, artifact_sha256, schema_version,
     record_count, exact_gps_removed, source_timestamps_removed, delete_after)
  values
    (p_contribution_id, p_participant_id, p_processing_run_id, 'chunk_table',
     p_storage_bucket, p_storage_object_key, p_artifact_sha256, p_schema_version,
     p_record_count, true, true, v_state.derived_delete_after);

  update public.tpl_processing_runs
  set status = 'succeeded',
      chunk_count = p_record_count,
      output_sha256 = p_artifact_sha256,
      failure_code = null,
      failure_detail_sanitised = null,
      completed_at = clock_timestamp(),
      updated_at = clock_timestamp()
  where id = p_processing_run_id
    and status = 'running'
    and runner_job_id = p_runner_job_id;

  update public.tpl_contributions
  set status = 'accepted', updated_at = clock_timestamp()
  where id = p_contribution_id
    and status = 'processing'
    and withdrawn_at is null;

  insert into public.tpl_audit_events
    (contribution_id, event_code, actor_kind, result, detail_code)
  values
    (p_contribution_id, 'processing_completed', 'processor', 'succeeded', 'private_worker_node');
  return true;
end;
$$;

revoke execute on function public.tpl_claim_processing_job(text) from public, anon, authenticated;
revoke execute on function public.tpl_processing_job_is_active(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.tpl_mark_processing_job_failed(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.tpl_finalise_processing_job(uuid, uuid, uuid, text, text, text, text, text, integer, text) from public, anon, authenticated;

grant execute on function public.tpl_claim_processing_job(text) to service_role;
grant execute on function public.tpl_processing_job_is_active(uuid, uuid, text) to service_role;
grant execute on function public.tpl_mark_processing_job_failed(uuid, uuid, text, text, text) to service_role;
grant execute on function public.tpl_finalise_processing_job(uuid, uuid, uuid, text, text, text, text, text, integer, text) to service_role;

comment on function public.tpl_claim_processing_job(text) is
  'Service-role-only atomic claim for the Terrain Pace Lab private Node processor.';
comment on function public.tpl_processing_job_is_active(uuid, uuid, text) is
  'Service-role-only withdrawal/state check for an active Terrain Pace Lab processing job.';
comment on function public.tpl_mark_processing_job_failed(uuid, uuid, text, text, text) is
  'Service-role-only atomic safe failure transition for the Terrain Pace Lab processor.';
comment on function public.tpl_finalise_processing_job(uuid, uuid, uuid, text, text, text, text, text, integer, text) is
  'Service-role-only atomic derived-artifact finalisation for the Terrain Pace Lab processor.';
