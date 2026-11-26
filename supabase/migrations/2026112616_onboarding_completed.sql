-- P1 de la auditoría UX: quien se registra pasa por un onboarding de tres pasos
-- (bienvenida, nivel y fecha del examen, diagnóstico opcional). La marca vive en
-- el servidor para que otro dispositivo no lo repita. Los usuarios que ya
-- existían lo dan por hecho: ya tienen su plan y no deben verlo.
alter table public.user_settings add column if not exists onboarding_completed_at timestamptz;

update public.user_settings set onboarding_completed_at = coalesce(onboarding_completed_at, created_at);
