CREATE TABLE public.mt5_connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
 label text NOT NULL, account_login text NOT NULL, broker_server text NOT NULL,
 token_hash text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true,
 last_sync_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (length(label) BETWEEN 1 AND 80), CHECK (account_login ~ '^[0-9]{1,20}$'), CHECK (length(broker_server) BETWEEN 1 AND 120), CHECK (token_hash ~ '^[a-f0-9]{64}$')
);
GRANT SELECT,INSERT,UPDATE ON public.mt5_connections TO authenticated;
GRANT ALL ON public.mt5_connections TO service_role;
ALTER TABLE public.mt5_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY mt5_owner_select ON public.mt5_connections FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE POLICY mt5_owner_insert ON public.mt5_connections FOR INSERT TO authenticated WITH CHECK (user_id=(select auth.uid()));
CREATE POLICY mt5_owner_update ON public.mt5_connections FOR UPDATE TO authenticated USING (user_id=(select auth.uid())) WITH CHECK (user_id=(select auth.uid()));
CREATE INDEX mt5_connections_owner_idx ON public.mt5_connections(user_id,created_at DESC);
ALTER TABLE public.trades ADD COLUMN external_trade_key text;
CREATE UNIQUE INDEX trades_external_key_idx ON public.trades(user_id,external_trade_key) WHERE external_trade_key IS NOT NULL;
CREATE FUNCTION public.import_mt5_trade(p_token_hash text,p_account_login text,p_broker_server text,p_key text,p_trade jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.mt5_connections; inserted_id uuid;
BEGIN
 SELECT * INTO c FROM public.mt5_connections WHERE token_hash=p_token_hash AND active AND account_login=p_account_login AND broker_server=p_broker_server FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid connection' USING ERRCODE='28000'; END IF;
 IF p_key<>p_account_login||':'||p_broker_server||':'||(p_trade->'further_levels'->'mt5'->>'positionId') THEN RAISE EXCEPTION 'Invalid trade key'; END IF;
 INSERT INTO public.trades(user_id,external_trade_key,date,traded_on,time_of_trade,exit_time,pair,direction,strategy,source,entry,stop,target,rr,outcome,result_r,further_levels)
 VALUES(c.user_id,p_key,(p_trade->>'date')::date,(p_trade->>'date')::date,(p_trade->>'time_of_trade')::time,(p_trade->>'exit_time')::time,p_trade->>'pair',p_trade->>'direction','', 'mt5:'||c.id::text,(p_trade->>'entry')::numeric,(p_trade->>'stop')::numeric,(p_trade->>'target')::numeric,(p_trade->>'rr')::numeric,p_trade->>'outcome',(p_trade->>'result_r')::numeric,p_trade->'further_levels')
 ON CONFLICT (user_id,external_trade_key) WHERE external_trade_key IS NOT NULL DO NOTHING RETURNING id INTO inserted_id;
 UPDATE public.mt5_connections SET last_sync_at=now() WHERE id=c.id;
 RETURN CASE WHEN inserted_id IS NULL THEN 'duplicate' ELSE 'imported' END;
END; $$;
REVOKE ALL ON FUNCTION public.import_mt5_trade(text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.import_mt5_trade(text,text,text,text,jsonb) TO service_role;