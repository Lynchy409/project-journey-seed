import { createFileRoute } from "@tanstack/react-router";
import { mt5Payload, mapMt5Trade } from "@/lib/mt5-sync";

export const Route = createFileRoute("/api/public/mt5")({
  server: { handlers: {
    POST: async ({ request }) => {
      const token = request.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if(!token) return Response.json({ error:"Unauthorized" },{ status:401 });
      // Bound body memory independently of Content-Length (which callers can omit).
      const reader = request.body?.getReader();
      if(!reader) return Response.json({ error:"Missing body" },{ status:400 });
      const chunks:Uint8Array[]=[]; let size=0;
      while(true) { const {done,value}=await reader.read(); if(done) break; size+=value.byteLength;
        if(size>200_000) { await reader.cancel(); return Response.json({ error:"Payload too large" },{ status:413 }); } chunks.push(value); }
      const bytes=new Uint8Array(size); let offset=0; for(const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.length; }
      let input;
      try { input=mt5Payload.parse(JSON.parse(new TextDecoder().decode(bytes))); }
      catch { return Response.json({ error:"Invalid trade payload" },{ status:400 }); }
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))), b=>b.toString(16).padStart(2,"0")).join("");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      // This narrow lookup verifies the caller; it never returns connection details.
      const { data:connection,error:authError }=await supabaseAdmin.from("mt5_connections").select("id").eq("token_hash",hash).eq("active",true).eq("account_login",input.accountLogin).eq("broker_server",input.brokerServer).maybeSingle();
      if(authError) return Response.json({ error:"Sync unavailable" },{ status:503 });
      if(!connection) return Response.json({ error:"Unauthorized" },{ status:401 });
      let mapped;
      try { mapped=mapMt5Trade(input); } catch(e) { return Response.json({ error:e instanceof Error?e.message:"Invalid position" },{ status:422 }); }
      const { data,error }=await supabaseAdmin.rpc("import_mt5_trade",{ p_token_hash:hash,p_account_login:input.accountLogin,p_broker_server:input.brokerServer,p_key:mapped.key,p_trade:mapped.trade });
      if(error) return Response.json({ error:"Trade not saved; retry later" },{ status:error.code==="28000"?401:503 });
      return Response.json({ status:data },{ headers:{ "Cache-Control":"no-store" } });
    },
  } },
});
