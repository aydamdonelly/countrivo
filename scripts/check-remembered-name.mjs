import assert from 'node:assert/strict';
import Module,{createRequire} from 'node:module';
let checks=0;
function check(ok,label){assert(ok,label);checks++;}

// Which name a finished daily carries by itself. No server, no database, no browser.
// The name a guest result is published under by itself comes from the device's last named DAILY result only.
// Practice results had a name field until 21 December 2026; a name typed there must never reach a public board.
// The real module runs against an in-memory table: no database, no network.
{
 const require=createRequire(import.meta.url),load=Module._load;
 Module._load=function(name,parent,main){return name==='server-only'?{}:load.call(this,name,parent,main);};
 const stub=(path,exports)=>{const id=require.resolve(path);require.cache[id]={id,filename:id,loaded:true,exports};};
 let table=[];const published=[];
 const select=()=>{
  let rows=[...table],limit=Infinity;
  const query={
   eq(column,value){rows=rows.filter(row=>row[column]===value);return query;},
   neq(column,value){rows=rows.filter(row=>row[column]!==value);return query;},
   not(column,operator,value){assert(operator==='is'&&value===null,'The fixture table knows "not is null" only');rows=rows.filter(row=>row[column]!==null&&row[column]!==undefined);return query;},
   order(column,{ascending}){rows.sort((a,b)=>(a[column]<b[column]?-1:a[column]>b[column]?1:0)*(ascending?1:-1));return query;},
   limit(count){limit=count;return query;},
   abortSignal(){return query;},
   async maybeSingle(){return {data:rows.slice(0,limit)[0]??null,error:null};},
  };
  return query;
 };
 const database={from(name){assert.equal(name,'countrivo_runs');return {select};},
  rpc(name,args){published.push({name,...args});const call={abortSignal:()=>call,returns:async()=>({data:[{id:args.p_run_id,device_id:args.p_device,mode:'daily',status:'complete',display_name:args.p_name,place_country_code:args.p_place}],error:null})};return call;}};
 stub('../src/server/anonymous-identity.ts',{gameDatabase:()=>database});
 stub('../src/server/abuse-identity.ts',{dailyNetworkHash:async()=>'fixture-network'});
 const {publishRememberedName}=require('../src/server/remembered-name.ts');
 Module._load=load;
 const fresh=id=>({id,device_id:'device-a',mode:'daily',status:'complete',archived:false,display_name:'guest-a12bc345',date_key:'2026-12-21',edition:'fixture',place_country_code:null});
 const earlier=(id,mode,name,at,extra={})=>({id,device_id:'device-a',mode,status:'complete',display_name:name,place_country_code:'de',moderation_hidden:false,published_at:at,...extra});
 table=[earlier(1,'practice','Practice Only','2026-12-01T10:00:00Z')];
 check((await publishRememberedName(fresh(9))).display_name==='guest-a12bc345'&&published.length===0,'A name that was only ever typed on a practice result is not published on the next daily');
 table=[earlier(1,'daily','Daily Ada','2026-12-01T10:00:00Z'),earlier(2,'practice','Practice Zed','2026-12-10T10:00:00Z')];
 check((await publishRememberedName(fresh(9))).display_name==='Daily Ada'&&published.length===1&&published[0].name==='countrivo_publish_name'&&published[0].p_name==='Daily Ada'&&published[0].p_place==='de',`A later practice name does not replace the remembered daily name (${JSON.stringify(published)})`);
 table=[earlier(1,'daily','Daily Ada','2026-12-01T10:00:00Z'),earlier(2,'daily','Daily Bea','2026-12-05T10:00:00Z'),{...earlier(3,'daily','Other Device','2026-12-09T10:00:00Z'),device_id:'device-b'}];
 published.length=0;
 check((await publishRememberedName(fresh(9))).display_name==='Daily Bea'&&published.length===1,'The latest named daily result of the same device is the one remembered');
 table=[earlier(1,'daily','Daily Ada','2026-12-01T10:00:00Z')];published.length=0;
 check((await publishRememberedName({...fresh(9),mode:'practice'})).display_name==='guest-a12bc345'&&published.length===0,'A practice result is never published by itself');
}

console.log(`check-remembered-name: ${checks} checks passed on an in-memory table; nothing written.`);
