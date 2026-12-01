begin;

-- The browser demo creates no Supabase account. Explicitly constrain the anon
-- role even on projects with broad default grants on public tables and RPCs.
revoke insert, update, delete, truncate, references, trigger on
  public.floors, public.zones, public.cameras, public.app_settings, public.camera_reports
  from anon, public;
revoke all on public.operators, public.camera_sources, public.training_metadata,
  public.history, public.camera_leases from anon, public;
revoke all on sequence public.floors_id_seq, public.zones_id_seq,
  public.cameras_id_seq, public.history_id_seq from anon, public;
revoke execute on function public.prune_history(), public.record_detection(text,text,jsonb,double precision,jsonb),
  public.claim_camera(bigint,uuid), public.publish_camera(bigint,uuid,jsonb,double precision),
  public.release_camera(bigint,uuid), public.get_analytics(date,date), public.save_camera(jsonb,bigint),
  public.invalidate_camera(), public.invalidate_floor() from anon, public;

-- These table privileges bypass row-level policies and are unnecessary for
-- authenticated application users, including verified operators.
revoke truncate, references, trigger on
  public.floors, public.zones, public.cameras, public.app_settings, public.camera_reports,
  public.operators, public.camera_sources, public.training_metadata, public.history, public.camera_leases
  from authenticated, public;

commit;
