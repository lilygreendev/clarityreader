CREATE OR REPLACE FUNCTION public.remove_deleted_reading_backup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN DELETE FROM public.reading_sessions_backup WHERE id = OLD.id; RETURN OLD; END $$;
REVOKE ALL ON FUNCTION public.remove_deleted_reading_backup() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER remove_deleted_reading_backup AFTER DELETE ON public.reading_sessions FOR EACH ROW EXECUTE FUNCTION public.remove_deleted_reading_backup();
CREATE INDEX IF NOT EXISTS reading_sessions_backup_user_id_idx ON public.reading_sessions_backup(user_id);