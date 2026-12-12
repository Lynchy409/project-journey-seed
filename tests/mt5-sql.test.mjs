import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('MT5 imports are owner-isolated, atomic, duplicate-safe and revocable', async () => {
 const db=new PGlite();
 try {
 await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
 CREATE TABLE trades(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,date date,traded_on date,time_of_trade time,exit_time time,pair text,direction text,strategy text,source text,entry numeric,stop numeric,target numeric,rr numeric,outcome text,result_r numeric,further_levels jsonb,notes text);
 GRANT ALL ON trades TO authenticated,service_role;
 ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
 CREATE POLICY owner ON trades FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());`);
 await db.exec(await readFile(new URL('../drizzle/migrations/0010_mt5_trade_sync.sql',import.meta.url),'utf8'));
 const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
 // These are dummy fingerprints, not credentials.
 const hash='a'.repeat(64);
 await db.exec(`SET ROLE authenticated; SET test.uid='${alice}';`);
 const connection=(await db.query(`INSERT INTO mt5_connections(user_id,label,account_login,broker_server,token_hash) VALUES(auth.uid(),'Test MT5','123','Broker',$1) RETURNING id`,[hash])).rows[0].id;
 await db.exec(`SET test.uid='${bob}';`);
 assert.equal((await db.query('SELECT * FROM mt5_connections')).rows.length,0);
 await assert.rejects(db.query(`INSERT INTO mt5_connections(user_id,label,account_login,broker_server,token_hash) VALUES($1,'Other','999','Broker',$2)`,[alice,'b'.repeat(64)]),/row-level security/);
 assert.equal((await db.query(`UPDATE mt5_connections SET active=false WHERE id=$1 RETURNING id`,[connection])).rows.length,0);
 const trade={date:'2026-12-12',time_of_trade:'08:00:00',exit_time:'09:00:00',pair:'EURUSD',direction:'long',entry:1.1,stop:1.09,target:1.12,rr:2,result_r:2,outcome:'win',further_levels:{cash:198,sheet:{lot:'1',exit:'1.12'},mt5:{positionId:'456',currency:'USD'}}};
 const call=(token=hash,login='123',server='Broker',key='123:Broker:456',payload=trade)=>db.query(`SELECT import_mt5_trade($1,$2,$3,$4,$5::jsonb) AS status`,[token,login,server,key,JSON.stringify(payload)]);
 await assert.rejects(call(),/permission denied for function/);
 await db.exec('RESET ROLE; SET ROLE service_role;');
 await assert.rejects(call('0'.repeat(64)),/Invalid connection/);
 await assert.rejects(call(hash,'999'),/Invalid connection/);
 await assert.rejects(call(hash,'123','Other'),/Invalid connection/);
 assert.equal((await call()).rows[0].status,'imported');
 assert.equal((await call()).rows[0].status,'duplicate');
 await db.exec('RESET ROLE;');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM trades')).rows[0].n,1);
 await db.query(`UPDATE trades SET strategy='htf_draw',notes='Keep my notes' WHERE external_trade_key='123:Broker:456'`);
 await db.exec('SET ROLE service_role;');await call();await db.exec('RESET ROLE;');
 assert.equal((await db.query('SELECT strategy,notes FROM trades')).rows[0].notes,'Keep my notes');
 assert.equal((await db.query('SELECT strategy FROM trades')).rows[0].strategy,'htf_draw');
 await db.exec(`SET ROLE authenticated; SET test.uid='${bob}';`);
 assert.equal((await db.query('SELECT * FROM trades')).rows.length,0);
 await db.exec(`SET test.uid='${alice}';`);
 assert.equal((await db.query('SELECT * FROM trades')).rows.length,1);
 await db.exec('RESET ROLE;');
 await db.query('UPDATE mt5_connections SET active=false WHERE id=$1',[connection]);
 await db.exec('SET ROLE service_role;');await assert.rejects(call(),/Invalid connection/);await db.exec('RESET ROLE;');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM trades')).rows[0].n,1);
 } finally {await db.close();}
});
