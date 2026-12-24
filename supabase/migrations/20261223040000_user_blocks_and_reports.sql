-- Bloqueo de usuarios + denuncias de perfiles/mensajes (requisito de Google Play para contenido de usuarios).

-- 1) Bloqueos ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

-- Cada usuario ve y gestiona solo SUS bloqueos (el bloqueado no sabe que lo han bloqueado).
CREATE POLICY user_blocks_select_own ON public.user_blocks FOR SELECT TO authenticated USING (blocker_id = auth.uid());
CREATE POLICY user_blocks_insert_own ON public.user_blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = auth.uid());
CREATE POLICY user_blocks_delete_own ON public.user_blocks FOR DELETE TO authenticated USING (blocker_id = auth.uid());

CREATE OR REPLACE FUNCTION public.is_blocked_between(a uuid, b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = a AND blocked_id = b) OR (blocker_id = b AND blocked_id = a)
  );
$$;
REVOKE ALL ON FUNCTION public.is_blocked_between(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid) TO authenticated;

-- Bloquear = guardar el bloqueo + romper amistad y solicitudes pendientes entre ambos.
CREATE OR REPLACE FUNCTION public.block_user(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'No autenticado' USING ERRCODE = '28000'; END IF;
  IF p_user_id IS NULL OR p_user_id = me THEN RAISE EXCEPTION 'Usuario no valido'; END IF;
  INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES (me, p_user_id) ON CONFLICT DO NOTHING;
  DELETE FROM public.friendships WHERE (user_id = me AND friend_id = p_user_id) OR (user_id = p_user_id AND friend_id = me);
  DELETE FROM public.friendship_requests WHERE (sender_id = me AND receiver_id = p_user_id) OR (sender_id = p_user_id AND receiver_id = me);
END;
$$;
REVOKE ALL ON FUNCTION public.block_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.block_user(uuid) TO authenticated;

-- No se pueden enviar solicitudes de amistad entre usuarios bloqueados.
CREATE OR REPLACE FUNCTION public.trg_block_friend_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF public.is_blocked_between(NEW.sender_id, NEW.receiver_id) THEN
    RAISE EXCEPTION 'user_blocked' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS block_friend_request ON public.friendship_requests;
CREATE TRIGGER block_friend_request BEFORE INSERT ON public.friendship_requests
  FOR EACH ROW EXECUTE FUNCTION public.trg_block_friend_request();

-- No se pueden enviar mensajes a una conversacion donde haya alguien bloqueado (en cualquier sentido).
CREATE OR REPLACE FUNCTION public.trg_block_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.conversation_participants cp
    WHERE cp.conversation_id = NEW.conversation_id
      AND cp.user_id <> NEW.sender_id
      AND public.is_blocked_between(NEW.sender_id, cp.user_id)
  ) THEN
    RAISE EXCEPTION 'user_blocked' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS block_message ON public.messages;
CREATE TRIGGER block_message BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.trg_block_message();

-- 2) Denuncias de usuarios / mensajes ----------------------------------------
CREATE TABLE IF NOT EXISTS public.user_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reported_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  context text NOT NULL CHECK (context IN ('perfil','mensaje','avatar','bio','nombre')),
  message_id uuid,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 300),
  status text NOT NULL DEFAULT 'pendiente',
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CHECK (reporter_id IS NULL OR reporter_id <> reported_id)
);
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_reports_insert_own ON public.user_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());
CREATE POLICY user_reports_admin_select ON public.user_reports FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY user_reports_admin_update ON public.user_reports FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE INDEX IF NOT EXISTS user_reports_status_idx ON public.user_reports (status, created_at DESC);
