begin;

insert into public.tpl_participants (id, public_id, access_token_sha256)
values ('91000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002', repeat('1', 64));
insert into public.tpl_consent_versions (
  id, version_label, privacy_notice_sha256, contribution_terms_sha256,
  explicit_consent_sha256, approved_for_live
) values (
  '91000000-0000-4000-8000-000000000003', 'synthetic-rpc-rollback-test',
  repeat('2', 64), repeat('3', 64), repeat('4', 64), false
);
insert into public.tpl_invitations (id, code_sha256, label, max_uses, uses_count, expires_at)
values (
  '91000000-0000-4000-8000-000000000004', repeat('5', 64),
  'synthetic-rpc-rollback-test', 1, 1, clock_timestamp() + interval '1 hour'
);
insert into public.tpl_contributions (
  id, participant_id, invitation_id, consent_version_id, storage_bucket,
  storage_object_key, file_sha256, file_size_bytes, reported_mime_type,
  deletion_token_sha256, app_version, engine_version, status, uploaded_at,
  raw_delete_after, derived_delete_after
) values (
  '91000000-0000-4000-8000-000000000005',
  '91000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000004',
  '91000000-0000-4000-8000-000000000003',
  'tpl-fit-raw', 'synthetic-rpc-rollback/test.fit', repeat('6', 64), 1000,
  'application/octet-stream', repeat('7', 64),
  'v0.3.5-synthetic-rollback', 'v5.1+tpl-node-shared-v0.3.1',
  'uploaded', clock_timestamp(), clock_timestamp() + interval '30 days',
  clock_timestamp() + interval '3 years'
);
insert into public.tpl_processing_runs (id, contribution_id, pipeline_version, status)
values (
  '91000000-0000-4000-8000-000000000006',
  '91000000-0000-4000-8000-000000000005',
  'tpl_node_shared_v0.3.1', 'queued'
);

create temporary table tpl_rpc_assertions (
  claim_count integer,
  active boolean,
  finalised boolean,
  failed_marked boolean
);
grant select, insert, update on table tpl_rpc_assertions to service_role;
set local role service_role;
insert into tpl_rpc_assertions (claim_count)
select count(*) from public.tpl_claim_processing_job('91000000-0000-4000-8000-000000000007');
update tpl_rpc_assertions set active = public.tpl_processing_job_is_active(
  '91000000-0000-4000-8000-000000000006',
  '91000000-0000-4000-8000-000000000005',
  '91000000-0000-4000-8000-000000000007'
);
update tpl_rpc_assertions set finalised = public.tpl_finalise_processing_job(
  '91000000-0000-4000-8000-000000000006',
  '91000000-0000-4000-8000-000000000005',
  '91000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000007',
  'tpl-derived-private',
  'contributions/synthetic-rpc-rollback/chunk_table.json.gz',
  repeat('8', 64), 'tpl_chunk_table_v1', 20, 'chunk_table'
);
reset role;

do $$
declare
  v_assert record;
  v_contribution_status text;
  v_run_status text;
  v_artifact_kind text;
  v_artifact_count integer;
begin
  select * into v_assert from tpl_rpc_assertions;
  select status into v_contribution_status
  from public.tpl_contributions where id = '91000000-0000-4000-8000-000000000005';
  select status into v_run_status
  from public.tpl_processing_runs where id = '91000000-0000-4000-8000-000000000006';
  select count(*), min(artifact_kind) into v_artifact_count, v_artifact_kind
  from public.tpl_derived_artifacts
  where contribution_id = '91000000-0000-4000-8000-000000000005';
  if v_assert.claim_count <> 1 or v_assert.active is not true or v_assert.finalised is not true
     or v_contribution_status <> 'accepted' or v_run_status <> 'succeeded'
     or v_artifact_count <> 1 or v_artifact_kind <> 'chunk_table' then
    raise exception 'rpc_lifecycle_assertion_failed';
  end if;
end;
$$;

insert into public.tpl_contributions (
  id, participant_id, invitation_id, consent_version_id, storage_bucket,
  storage_object_key, file_sha256, file_size_bytes, reported_mime_type,
  deletion_token_sha256, app_version, engine_version, status, uploaded_at,
  raw_delete_after, derived_delete_after
) values (
  '91000000-0000-4000-8000-000000000009',
  '91000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000004',
  '91000000-0000-4000-8000-000000000003',
  'tpl-fit-raw', 'synthetic-rpc-rollback/failure.fit', repeat('a', 64), 1000,
  'application/octet-stream', repeat('b', 64),
  'v0.3.5-synthetic-rollback', 'v5.1+tpl-node-shared-v0.3.1',
  'uploaded', clock_timestamp(), clock_timestamp() + interval '30 days',
  clock_timestamp() + interval '3 years'
);
insert into public.tpl_processing_runs (id, contribution_id, pipeline_version, status)
values (
  '91000000-0000-4000-8000-000000000008',
  '91000000-0000-4000-8000-000000000009',
  'tpl_node_shared_v0.3.1', 'queued'
);

set local role service_role;
select count(*) from public.tpl_claim_processing_job('91000000-0000-4000-8000-000000000010');
update tpl_rpc_assertions set failed_marked = public.tpl_mark_processing_job_failed(
  '91000000-0000-4000-8000-000000000008',
  '91000000-0000-4000-8000-000000000009',
  '91000000-0000-4000-8000-000000000010',
  'invalid_fit',
  'The uploaded activity could not be parsed as a supported FIT file.'
);
reset role;

do $$
declare
  v_assert record;
  v_contribution_status text;
  v_run_status text;
  v_failure_code text;
begin
  select * into v_assert from tpl_rpc_assertions;
  select status into v_contribution_status
  from public.tpl_contributions where id = '91000000-0000-4000-8000-000000000009';
  select status, failure_code into v_run_status, v_failure_code
  from public.tpl_processing_runs where id = '91000000-0000-4000-8000-000000000008';
  if v_assert.failed_marked is not true
     or v_contribution_status <> 'rejected'
     or v_run_status <> 'failed'
     or v_failure_code <> 'invalid_fit' then
    raise exception 'rpc_failure_assertion_failed';
  end if;
end;
$$;

rollback;

select
  (select count(*) from public.tpl_contributions where id = '91000000-0000-4000-8000-000000000005') as residual_contributions,
  (select count(*) from public.tpl_derived_artifacts where contribution_id = '91000000-0000-4000-8000-000000000005') as residual_artifacts;
