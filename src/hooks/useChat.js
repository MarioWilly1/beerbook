import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "../services/supabase";

export const useChat = (conversationId) => {
  const [messages, setMessages]         = useState([]);
  const [otherUser, setOtherUser]       = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [loading, setLoading]           = useState(true);
  const profilesRef                     = useRef({});

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setCurrentUserId(session?.user?.id ?? null);
    });
  }, []);

  const load = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);

    const { data: { session } } = await supabase.auth.getSession();
    const me = session?.user?.id;

    // Load messages and participants in parallel
    const [{ data: msgs }, { data: parts }] = await Promise.all([
      supabase
        .from("messages")
        .select("id, conversation_id, sender_id, type, content, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(100),
      supabase
        .from("conversation_participants")
        .select("user_id")
        .eq("conversation_id", conversationId),
    ]);

    const participantIds = (parts || []).map((p) => p.user_id);

    // Batch-fetch profiles (avoids PostgREST join cache issues)
    if (participantIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", participantIds);
      (profiles || []).forEach((p) => { profilesRef.current[p.id] = p; });
      const other = (profiles || []).find((p) => p.id !== me);
      setOtherUser(other || null);
    }

    setMessages((msgs || []).map((m) => ({ ...m, sender: profilesRef.current[m.sender_id] || null })));
    setLoading(false);

    // Mark as read on open
    await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    load();

    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${conversationId}`,
      }, async (payload) => {
        const msg = payload.new;
        let sender = profilesRef.current[msg.sender_id];
        if (!sender) {
          const { data } = await supabase
            .from("profiles")
            .select("id, username, avatar_url")
            .eq("id", msg.sender_id)
            .single();
          if (data) { profilesRef.current[data.id] = data; sender = data; }
        }
        const enriched = { ...msg, sender };
        setMessages((prev) => {
          if (prev.some((m) => m.id === enriched.id)) return prev;
          return [...prev, enriched];
        });
        // Mark as read while the chat is open — las consultas de supabase-js
        // son perezosas: sin .then() esto nunca se enviaba (mismo bug que en
        // Onboarding.jsx), así que el contador de no leídos nunca bajaba.
        supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId })
          .then(({ error }) => {
            if (error) console.error("No se pudo marcar la conversación como leída:", error.message);
          });
      })
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [conversationId, load]);

  const sendMessage = useCallback(async (content, type = "text") => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { ok: false };
    const toStore = type === "text" ? content.trim() : content;
    if (!toStore) return { ok: false };

    const { data: inserted, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: session.user.id,
        type,
        content: toStore,
      })
      .select("id, created_at")
      .single();

    // M1 — el trigger de BD rompe el envío entre bloqueados (P0001
    // "user_blocked"); se propaga tal cual (error.blocked) para que
    // ChatPage.js muestre el mensaje amable sin revelar nada.
    if (error || !inserted) return { ok: false, blocked: error?.code === "P0001" };

    const local = {
      id: inserted.id,
      conversation_id: conversationId,
      sender_id: session.user.id,
      type,
      content: toStore,
      created_at: inserted.created_at,
      sender: profilesRef.current[session.user.id] || null,
    };
    setMessages((prev) => {
      if (prev.some((m) => m.id === local.id)) return prev;
      return [...prev, local];
    });

    return { ok: true };
  }, [conversationId]);

  return { messages, otherUser, currentUserId, loading, sendMessage };
};
