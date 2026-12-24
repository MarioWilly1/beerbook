import { useEffect, useState, useCallback } from "react";
import { supabase } from "../services/supabase";

export const useFriends = () => {
  const [friends, setFriends]                   = useState([]);
  const [sentRequests, setSentRequests]         = useState([]);
  const [receivedRequests, setReceivedRequests] = useState([]);
  const [loading, setLoading]                   = useState(true);
  // Conserva amigos/solicitudes previos si falla el fetch, en vez de
  // vaciarlos — distingue "sin amigos" (vacío real) de "no se pudo consultar".
  const [error, setError]                       = useState(null);

  // `silent` — usado por el pull-to-refresh nativo (ver NativePullToRefresh):
  // refresca sin pasar por el estado de loading, que reemplaza toda la
  // pantalla por el placeholder y cortaría la animación a la mitad.
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { if (!silent) setLoading(false); return; }
    const uid = session.user.id;

    const [fsRes, sentRes, rcvRes] = await Promise.all([
      supabase.from("friendships").select("friend_id").eq("user_id", uid),
      supabase.from("friendship_requests").select("receiver_id").eq("sender_id", uid),
      supabase.from("friendship_requests").select("sender_id, created_at").eq("receiver_id", uid),
    ]);

    const firstError = fsRes.error || sentRes.error || rcvRes.error;
    if (firstError) {
      setError(firstError);
      if (!silent) setLoading(false);
      return;
    }

    const friendIds   = (fsRes.data   || []).map((r) => r.friend_id);
    const receiverIds = (sentRes.data || []).map((r) => r.receiver_id);
    const senderData  = rcvRes.data   || [];
    const senderIds   = senderData.map((r) => r.sender_id);

    const allIds = [...new Set([...friendIds, ...receiverIds, ...senderIds])];
    let profileMap = {};
    if (allIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles").select("id, username, avatar_url").in("id", allIds);
      (profiles || []).forEach((p) => { profileMap[p.id] = p; });
    }

    const resolve = (id) => ({
      id,
      username:   profileMap[id]?.username   || "usuario",
      avatar_url: profileMap[id]?.avatar_url || null,
    });

    setError(null);
    setFriends(friendIds.map(resolve));
    setSentRequests(receiverIds.map(resolve));
    setReceivedRequests(
      senderData.map((r) => ({ ...resolve(r.sender_id), created_at: r.created_at }))
    );
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const sendRequest = async (toUserId) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { error: null };
    // M1 — el trigger de BD rompe esto entre bloqueados (P0001
    // "user_blocked"); se devuelve el error tal cual, sin interpretarlo
    // acá, para que la pantalla decida el mensaje amable sin revelar nada.
    const { error } = await supabase.from("friendship_requests").insert({
      sender_id: session.user.id,
      receiver_id: toUserId,
    });
    if (!error) await load();
    return { error };
  };

  const acceptRequest = async (fromUserId) => {
    await supabase.rpc("accept_friend_request", { p_sender_id: fromUserId });
    await load();
    return fromUserId;
  };

  const rejectRequest = async (fromUserId) => {
    await supabase.rpc("reject_friend_request", { p_sender_id: fromUserId });
    await load();
  };

  const removeFriend = async (friendId) => {
    await supabase.rpc("remove_friend", { p_friend_id: friendId });
    await load();
  };

  return {
    friends, sentRequests, receivedRequests, loading, error,
    refetch: load, sendRequest, acceptRequest, rejectRequest, removeFriend,
  };
};
