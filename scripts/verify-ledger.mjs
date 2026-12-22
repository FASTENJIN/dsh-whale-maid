import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLedgerService, estimate, serveLedger } from '../lib/ledger.js';
const offpeak = Date.parse('2026-10-25T10:00:00+08:00'), peak = Date.parse('2026-10-26T10:00:00+08:00');
const temporary = () => fs.mkdtempSync(path.join(os.tmpdir(), 'whale-ledger-test-'));
const msg = (seq, model = 'deepseek-flash') => ({ type:'assistant/message', seq, data:{turn:1, message:{source:{model}, text:'PRIVATE TEXT MUST NOT BE SAVED'}, usage:{inputTokens:1000,cacheReadTokens:100,outputTokens:200,reasoningTokens:100}} });
test('pricing splits cache/input, includes reasoning once, handles peak and unknown models', () => {
  assert.equal(estimate('deepseek-flash', msg(1).data.usage, offpeak).cost, .001802);
  assert.equal(estimate('deepseek-flash', msg(1).data.usage, peak).cost, .003604);
  assert.equal(estimate('deepseek-flash', msg(1).data.usage, peak, {holidayDates:['2026-10-26']}).cost, .001802);
  assert.equal(estimate('other-model', msg(1).data.usage, peak).cost, null);
});
test('standalone ledger records, deduplicates, finalizes and survives reload without message content', () => {
  const home=temporary(); try {
    const service=createLedgerService({home,now:()=>offpeak});
    const event=msg(1); service.record({id:'a'},event);service.record({id:'a'},event);service.record({id:'a'},msg(1));
    service.record({id:'a'},{type:'turn/end',data:{}});
    assert.equal(service.usage().all.events.length,1);assert.equal(service.lastTurn().amount,.001802);
    const loaded=createLedgerService({home,now:()=>offpeak});loaded.record({id:'a'},msg(1));
    assert.equal(loaded.usage().all.events.length,1);assert.equal(loaded.lastTurn().seq,1);
    loaded.record({id:'b'},msg(1,'unknown'));loaded.record({id:'b'},{type:'turn/end'});
    assert.equal(loaded.lastTurn().amount,null);assert.equal(loaded.usage().today.unknownCount,1);
    assert(!fs.readFileSync(loaded.file,'utf8').includes('PRIVATE TEXT'));
  } finally {fs.rmSync(home,{recursive:true,force:true});}
});
test('account bonus wallets, observation versus estimates, credits, cache and stale balance', async () => {
  const home=temporary();try {
    let amount=20, calls=0, fail=false, clock=offpeak;
    const ctx={deepseekAccount:{getState:()=>({userId:'test'}),getBalance:async()=>{calls++;if(fail)throw Error('private token');return {status:'ready',value:[],bonusWallets:[{balance:String(amount),currency:'CNY'}]};}}};
    const service=createLedgerService({home,now:()=>clock});
    const a=await Promise.all([service.getBalance(ctx),service.getBalance(ctx)]);assert.equal(calls,1);assert.equal(a[0].totalBalance,20);
    await service.getBalance(ctx);assert.equal(calls,1);
    amount=18;clock+=1000;await service.getBalance(ctx,true);assert.equal(service.usage().today.total,2);
    amount=28;clock+=1000;await service.getBalance(ctx,true);assert.equal(service.usage().today.total,2);
    fail=true;const stale=await service.getBalance(ctx,true);assert.equal(stale.stale,true);assert.equal(stale.totalBalance,28);assert(!JSON.stringify(stale).includes('private token'));
  }finally{fs.rmSync(home,{recursive:true,force:true});}
});
test('API-only balance uses credentials server-side and fixed provider URL', async () => {
  const home=temporary();try {
    const service=createLedgerService({home,now:()=>offpeak,fetcher:async(url,opts)=>{assert.equal(url,'https://api.deepseek.com/user/balance');assert.equal(opts.headers.Authorization,'Bearer SECRET');return {ok:true,json:async()=>({balance_infos:[{currency:'CNY',total_balance:'5'}]})};}});
    const result=await service.getBalance({credentials:{resolve:async()=>({value:'SECRET'})}});assert.equal(result.totalBalance,5);assert(!fs.readFileSync(service.file,'utf8').includes('SECRET'));
  }finally{fs.rmSync(home,{recursive:true,force:true});}
});
test('legacy ledger imports once without modifying original; corrupt new ledger is preserved',()=>{
  const home=temporary();try{
    const file=path.join(home,'.dshw-usage.json');const original=JSON.stringify({events:[{ts:offpeak,cost:3,model:'legacy'}]});fs.writeFileSync(file,original);
    const a=createLedgerService({home,now:()=>offpeak});assert.equal(a.usage().today.modelTotal,3);assert.equal(fs.readFileSync(file,'utf8'),original);
    const b=createLedgerService({home,now:()=>offpeak});assert.equal(b.usage().all.events.length,1);
    fs.writeFileSync(b.file,'broken');assert.throws(()=>createLedgerService({home}));assert.equal(fs.readFileSync(b.file,'utf8'),'broken');
  }finally{fs.rmSync(home,{recursive:true,force:true});}
});
test('private routes require host auth fence; handlers and registrations dispose',async()=>{
  const routes=[],disposers=[];let denied=403,cleaned=0;
  serveLedger({connection:{requestRejection:()=>denied},webServer:{register:route=>{routes.push(route);return()=>cleaned++;}},effect:fn=>disposers.push(fn())},{usage:()=>({ok:true}),lastTurn:()=>({ok:true})});
  assert.deepEqual(routes.map(r=>r.path),['/whale-maid/balance.json','/whale-maid/usage-records.json','/whale-maid/last-turn.json']);
  const invoke=async(method='GET')=>{let status,body;await routes[1].handler({url:routes[1].path,method},{writeHead:s=>status=s,end:b=>body=b});return{status,body};};
  assert.equal((await invoke()).status,403);denied=null;assert.equal((await invoke()).status,200);assert.equal((await invoke('POST')).status,405);
  disposers.forEach(fn=>fn());assert.equal(cleaned,3);
});

test('DSH 0.3 authenticated owner can load balance without the removed requestRejection API', async () => {
  const routes=[];let calls=0;
  const ctx={connection:{},webServer:{register:route=>{routes.push(route);}},effect:fn=>fn()};
  serveLedger(ctx,{getBalance:async(received,force)=>{assert.equal(received,ctx);assert.equal(force,true);calls++;return{ok:true,totalBalance:12.34,currency:'CNY'};},usage:()=>({ok:true}),lastTurn:()=>({ok:true})});
  const route=routes[0];assert.equal(route.auth,'required');
  let status,body;
  await route.handler({url:route.path+'?refresh=1',method:'GET'},{writeHead:s=>status=s,end:b=>body=b},{principal:{kind:'owner'}});
  assert.equal(status,200);assert.equal(JSON.parse(body).totalBalance,12.34);assert.equal(calls,1);
});

test('DSH 0.3 routes reject missing or non-owner peers and disallowed methods before reading the ledger', async () => {
  const routes=[];let calls=0;
  serveLedger({connection:{},webServer:{register:route=>routes.push(route)},effect:fn=>fn()},{usage:()=>{calls++;return{ok:true};}});
  const route=routes[1];
  const invoke=async(peer,method='GET')=>{let status;await route.handler({url:route.path,method},{writeHead:s=>status=s,end:()=>{}},peer);return status;};
  assert.equal(await invoke(undefined),403);
  assert.equal(await invoke({principal:{kind:'guest'}}),403);
  assert.equal(await invoke({principal:{kind:'owner'}},'POST'),405);
  assert.equal(calls,0);
  assert.equal(await invoke({principal:{kind:'owner'}}),200);assert.equal(calls,1);
});

test('legacy rejection and authorization exceptions remain closed even when a peer is present', async () => {
  const routes=[];let calls=0;
  const ctx={connection:{requestRejection:()=>401},webServer:{register:route=>routes.push(route)},effect:fn=>fn()};
  serveLedger(ctx,{usage:()=>{calls++;return{ok:true};}});
  const invoke=async()=>{let status;await routes[1].handler({url:routes[1].path,method:'GET'},{writeHead:s=>status=s,end:()=>{}},{principal:{kind:'owner'}});return status;};
  assert.equal(await invoke(),401);
  ctx.connection.requestRejection=()=>{throw Error('private auth failure');};assert.equal(await invoke(),403);
  assert.equal(calls,0);
});
