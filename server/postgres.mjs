import {AsyncLocalStorage} from 'node:async_hooks';
import {createHash} from 'node:crypto';
import {Pool, types} from 'pg';

const scope=new AsyncLocalStorage();
export function parameters(sql){
 let i=0;
 // Application SQL has no comments or dollar strings. Never substitute inside literals.
 return sql.replace(/'(?:''|[^'])*'|\?|\s+COLLATE NOCASE\b/g,m=>m==='?'?'$'+(++i):m.startsWith(' COLLATE')?'':m)
  .replace(/\bLIKE\b/g,'ILIKE').replace(/\b(clients|leads|erp_events|payments)\b/g,'growza_private.$1');
}
export function openPostgres({connectionString,pool:provided,ca}={}){
 const localTypes={getTypeParser(oid,format){return oid===20 ? value=>{const n=Number(value);if(!Number.isSafeInteger(n))throw Error('Unsafe count');return n;} : types.getTypeParser(oid,format);}};
 let ssl;
 if(!provided){
  const url=new URL(connectionString);
  if(!['postgres:','postgresql:'].includes(url.protocol))throw Error('Invalid database URL');
  if(url.searchParams.get('sslmode')!=='verify-full')throw Error('Use sslmode=verify-full for the hosted database.');
  for(const key of ['sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(key);
  connectionString=url.href;
  ssl={rejectUnauthorized:true,...(ca?{ca:ca.replaceAll('\\n','\n')}:{})};
 }
 const pool=provided||new Pool({connectionString,ssl,max:3,connectionTimeoutMillis:7000,query_timeout:8000,idleTimeoutMillis:10000,allowExitOnIdle:true,application_name:'growza',types:localTypes});
 if(!provided)pool.on('error',()=>console.error('GROWZA database connection interrupted.'));
 const db={
  dialect:'postgres',
  async query(sql,values=[]){const client=scope.getStore()?.db===db?scope.getStore().client:pool;return client.query({text:parameters(sql),values,types:localTypes});},
  prepare(sql){return {async get(...v){return (await db.query(sql,v)).rows[0];},async all(...v){return (await db.query(sql,v)).rows;},async run(...v){return {changes:(await db.query(sql,v)).rowCount};}};},
  async transaction(fn){
   if(scope.getStore()?.db===db)return fn();
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    // One agency's short writes are serialized across instances, including idempotent submissions.
    await client.query('SELECT pg_advisory_xact_lock(74290613)');
    const result=await scope.run({db,client},fn);await client.query('COMMIT');return result;
   }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  },
  async rateCheck(key,maximum,increment,windowMs){
   // No raw IPs are persisted; the shared database enforces limits across instances.
   const digest=createHash('sha256').update(key).digest('hex');
   const bucket=Math.floor(Date.now()/windowMs);
   const sql=increment ? `INSERT INTO growza_private.rate_limits(key,bucket,count) VALUES($1,$2,1)
     ON CONFLICT(key) DO UPDATE SET bucket=EXCLUDED.bucket,count=CASE WHEN rate_limits.bucket=EXCLUDED.bucket THEN rate_limits.count+1 ELSE 1 END RETURNING count`
    : 'SELECT count FROM growza_private.rate_limits WHERE key=$1 AND bucket=$2';
   const n=Number((await pool.query(sql,[digest,bucket])).rows[0]?.count||0);
   if(increment&&n===1)await pool.query('DELETE FROM growza_private.rate_limits WHERE bucket<$1',[bucket-1]);
   if(increment?n>maximum:n>=maximum){const e=Error('Rate limited');e.status=429;throw e;}
  },
  async close(){if(!provided)await pool.end();}
 };
 return db;
}
