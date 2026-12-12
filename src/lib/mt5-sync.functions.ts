import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { setResponseHeader } from "@tanstack/react-start/server";

export const listMt5Connections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { data, error } = await context.supabase.from("mt5_connections")
      .select("id,label,account_login,broker_server,active,last_sync_at").eq("user_id",context.userId).order("created_at",{ ascending:false }).limit(100);
    if(error) throw new Error("Could not load MT5 connections");
    return data;
  });
export const createMt5Connection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ label:z.string().trim().min(1).max(80), accountLogin:z.string().regex(/^\d{1,20}$/), brokerServer:z.string().trim().min(1).max(120) }))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b=>b.toString(16).padStart(2,"0")).join("");
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))), b=>b.toString(16).padStart(2,"0")).join("");
    const { data: connection, error } = await context.supabase.from("mt5_connections").insert({ user_id:context.userId, label:data.label, account_login:data.accountLogin, broker_server:data.brokerServer, token_hash:hash }).select("id").single();
    if(error) throw new Error("Could not create MT5 connection");
    return { id:connection.id, token };
  });
export const revokeMt5Connection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id:z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("mt5_connections").update({ active:false }).eq("id",data.id).eq("user_id",context.userId);
    if(error) throw new Error("Could not disconnect MT5");
    return { ok:true };
  });
