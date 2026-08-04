begin;

insert into public.tpl_participants (id, public_id, access_token_sha256)
values ('92000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', repeat('9', 64));
insert into public.tpl_consent_versions (
  id, version_label, privacy_notice_sha256, contribution_terms_sha256,
  explicit_consent_sha256, approved_for_live
) values (
  '92000000-0000-4000-8000-000000000003', 'synthetic-race-rollback-test',
  repeat('a', 64), repeat('b', 64), repeat('c', 64), false
);
insert into public.tpl_invitations (id, code_sha256, label, max_uses, uses_count, expires_at)
values (
  '92000000-0000-4000-8000-000000000004', repeat('d', 64),
  'synthetic-race-rollback-test', 1, 1, clock_timestamp() + interval '1 hour'
);
insert into public.tpl_contributions (
  id, participant_id, invitation_id, consent_version_id, storage_bucket,
  storage_object_key, file_sha256, file_size_bytes, reported_mime_type,
  deletion_token_sha256, app_version, engine_version, status, uploaded_at,
  raw_delete_after, derived_delete_after
) values (
  '92000000-0000-4000-8000-000000000005',
  '92000000-0000-4000-8000-000000000001',
  '92000000-0000-4000-8000-000000000004',
  '92000000-0000-4000-8000-000000000003',
  'tpl-fit-raw', 'synthetic-race-rollback/test.fit', repeat('e', 64), 1000,
  'application/octet-stream', repeat('f', 64),
  'v0.3.5-synthetic-race', 'v5.1+tpl-node-shared-v0.3.1',
  'uploaded', clock_timestamp(), clock_timestamp() + interval '30 days',
  clock_timestamp() + interval '3 years'
);
insert into public.tpl_processing_runs (id, contribution_id, pipeline_version, status)
values (
  '92000000-0000-4000-8000-000000000006',
  '92000000-0000-4000-8000-000000000005',
  'tpl_node_shared_v0.3.1', 'queued'
);

create temporary table tpl_race_assertions (active_after_withdrawal boolean, finalised_after_withdrawal boolean);
grant select, insert, update on table tpl_race_assertions to service_role;
set local role service_role;
select count(*) from public.tpl_claim_processing_job('92000000-0000-4000-8000-000000000007');
update public.tpl_contributions
set status = 'withdrawal_pending', withdrawn_at = clock_timestamp()
where id = '92000000-0000-4000-8000-000000000005';
insert into tpl_race_assertions values (
  public.tpl_processing_job_is_active(
    '92000000-0000-4000-8000-000000000006',
    '92000000-0000-4000-8000-000000000005',
    '92000000-0000-4000-8000-000000000007'
  ),
  public.tpl_finalise_processing_job(
    '92000000-0000-4000-8000-000000000006',
    '92000000-0000-4000-8000-000000000005',
    '92000000-0000-4000-8000-000000000001',
    '92000000-0000-4000-8000-000000000007',
    'tpl-derived-private',
    'contributions/synthetic-race-rollback/chunk_table.json.gz',
    repeat('0', 64), 'tpl_chunk_table_v1', 20, 'chunk_table'
  )
);
reset role;

do $$
declare
  v_assert record;
  v_artifact_count integer;
begin
  select * into v_assert from tpl_race_assertions;
  select count(*) into v_artifact_count
  from public.tpl_derived_artifacts
  where contribution_id = '92000000-0000-4000-8000-000000000005';
  if v_assert.active_after_withdrawal is not false
     or v_assert.finalised_after_withdrawal is not false
     or v_artifact_count <> 0 then
    raise exception 'withdrawal_race_assertion_failed';
  end if;
end;
$$;

rollback;

select
  (select count(*) from public.tpl_contributions where id = '92000000-0000-4000-8000-000000000005') as residual_contributions,
  (select count(*) from public.tpl_derived_artifacts where contribution_id = '92000000-0000-4000-8000-000000000005') as residual_artifacts;
