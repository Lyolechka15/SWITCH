import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

if (!process.argv[2]) throw new Error('Specify an absolute package.json path with embedded-postgres installed.');
const requireTestDriver = createRequire(process.argv[2]);
const { default: EmbeddedPostgres } = await import(pathToFileURL(requireTestDriver.resolve('embedded-postgres')).href);
const scratch = await mkdtemp(join(tmpdir(), 'switch-wallet-race-'));
const projectFile = path => new URL('../../' + path, import.meta.url);
const seeker=createServer();
await new Promise(resolve=>seeker.listen(0,'127.0.0.1',resolve));
const port=seeker.address().port;
await new Promise(resolve=>seeker.close(resolve));
const cluster=new EmbeddedPostgres({databaseDir:join(scratch,'cluster'),user:'postgres',password:randomUUID(),port,
  persistent:false,autoRehydrateSymlinks:true,onLog(){},onError(error){console.error(error);}});
const clients=[];
let started=false;
const A='98000000-0000-4000-8000-000000000001',B='98000000-0000-4000-8000-000000000002';
const skill='98000000-0000-4000-8000-000000000003',old='98000000-0000-4000-8000-000000000004';
async function connect(){
 const conn=cluster.getPgClient();await conn.connect();clients.push(conn);return conn;
}
try{
 await cluster.initialise();await cluster.start();started=true;
 const admin=await connect(), one=await connect(), two=await connect();
 await admin.query(`
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
   'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
  grant usage on schema auth to anon,authenticated;
  create schema realtime;
  create table realtime.messages(payload jsonb,event text,topic text,private boolean,extension text);
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql as 'select current_setting(''realtime.topic'',true)';
  create function realtime.send(jsonb,text,text,boolean) returns void language sql as 'select';
  create schema cron;
  create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
 `);
 async function migration(file){
  const sql=await readFile(projectFile('supabase/migrations/'+file),'utf8');
  await admin.query(sql.replace('create extension if not exists pg_cron;',''));
 }
 for(const file of ['20261124120000_create_profiles.sql','20261124131000_user_skills.sql',
 '20261125120000_public_teaching_catalog.sql','20261125140000_online_messenger.sql',
 '20261125150000_notification_center.sql','20261125160000_online_booking.sql'])await migration(file);
 await admin.query(`
  insert into auth.users(id) values ('${A}'),('${B}');
  update public.profiles set is_listed=true;
  insert into public.user_skills(id,user_id,kind,title,category_code,level) values ('${skill}','${B}','teach','Алгебра','study','advanced');
  select set_config('request.jwt.claim.sub','${B}',false);
  select public.save_teacher_schedule('UTC',0,
   (select jsonb_agg(jsonb_build_object('weekday',n,'intervals','[{"start":540,"end":900}]'::jsonb)) from generate_series(1,7) n),'[]');
  select set_config('request.jwt.claim.sub','${A}',false);
 `);
 const chat=(await admin.query('select public.open_direct_conversation($1) as id',[B])).rows[0].id;
 await admin.query(`
  insert into public.bookings(id,conversation_id,student_id,teacher_id,skill_id,original_skill_id,skill_title,request_id,status,starts_at,ends_at)
  values ('${old}','${chat}','${A}','${B}','${skill}','${skill}','Старая запись',gen_random_uuid(),'confirmed',
     now()-interval '2 hours',now()-interval '1 hour');
 `);
 await migration('20261125170000_switch_hours_wallet.sql');
 assert.equal((await admin.query('select count(*)::int n from public.wallets where available_minutes=180')).rows[0].n,2);
 assert.equal((await admin.query('select cost_minutes from public.bookings where id=$1',[old])).rows[0].cost_minutes,null);
 await admin.query('select public.confirm_booking_delivery($1)',[old]);
 await admin.query("select set_config('request.jwt.claim.sub',$1,false)",[B]);
 await admin.query('select public.confirm_booking_delivery($1)',[old]);
 assert.equal((await admin.query('select count(*)::int n from public.hour_transactions where booking_id is not null')).rows[0].n,0);
 assert.equal((await admin.query('select status from public.bookings where id=$1',[old])).rows[0].status,'completed');
 await admin.query(await readFile(projectFile('supabase/tests/switch_hours_wallet.sql'),'utf8'));
 for(const conn of [one,two]){
    await conn.query('set role authenticated');
    await conn.query("select set_config('request.jwt.claim.sub',$1,false)",[A]);
 }
 function book(conn,hour){
   return conn.query(`select public.request_booking($1,$2,((current_date+2)+make_time($3,0,0)) at time zone 'UTC',$4)`,[chat,skill,hour,randomUUID()]);
 }
 await book(one,9);await book(one,10);
 await one.query('begin');
 await book(one,11);
 const secondPid=(await two.query('select pg_backend_pid() pid')).rows[0].pid;
 const competing=book(two,12).then(()=>null,error=>error);
 let waited=false;
 for(let i=0;i<50;i++){
   const wait=(await admin.query('select wait_event_type from pg_stat_activity where pid=$1',[secondPid])).rows[0].wait_event_type;
   if(wait==='Lock'){waited=true;break;}
   await new Promise(resolve=>setTimeout(resolve,25));
 }
 assert.ok(waited,'Second PostgreSQL backend did not wait on the held row');
 await one.query('commit');
 assert.equal((await competing)?.message,'INSUFFICIENT_HOURS');
 const wallet=(await admin.query('select available_minutes,reserved_minutes from public.wallets where user_id=$1',[A])).rows[0];
 assert.deepEqual(wallet,{available_minutes:'0',reserved_minutes:'180'});
 const count=(await admin.query("select count(*)::int n from public.hour_transactions where user_id=$1 and kind='reserve'",[A])).rows[0].n;
 assert.equal(count,3);
 console.log('Native PostgreSQL passed: SQL wallet suite, existing account backfill, legacy free completion, two independent backends competing for last hour.');
}catch(error){console.error(error);process.exitCode=1;}
finally{
 for(const conn of clients)await conn.end().catch(()=>{});
 if (!started) await rm(scratch,{recursive:true,force:true});
 else {
  await cluster.stop();
  await rm(scratch,{recursive:true,force:true});
 }
}
