// Development preview only. This file is never loaded by the installed client.
if (new URLSearchParams(location.search).get('demo') === '1') {
  document.body.classList.add('preview-data');
  const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
  const demo = window.__widgetDemo = {
    mode:new URLSearchParams(location.search).get('offline') === '1' ? 'offline' : 'ok', seq:1, amount:.0312,
    requests:0, events:[
      {day:date,ts:Date.now(),model:'deepseek-v4.1-flash',cost:.0312},
      {day:date,ts:Date.now()-120000,model:'deepseek-v4.1-pro',cost:.1486},
      {day:date,ts:Date.now()-900000,model:'deepseek-v4.1-flash',cost:.0824}
    ]
  };
  const transport = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const path = new URL(String(input), location.href).pathname.replace(/^\/[A-Za-z]:/, '');
    if (!path.startsWith('/whale-maid/')) return transport(input, init);
    demo.requests++;
    let data;
    if (demo.mode === 'offline' || (demo.mode === 'balance-error' && path.endsWith('balance.json'))) return new Response('{}', {status:503});
    if (path.endsWith('balance.json')) data={ok:true,totalBalance:48.69,currency:'CNY',todayUsage:.318,usageLabel:'余额观测',updatedAt:new Date().toISOString(),stale:demo.mode==='stale'};
    if (path.endsWith('last-turn.json')) data={ok:true,seq:demo.seq,amount:demo.amount,ts:Date.now(),tokens:1840};
    if (path.endsWith('usage-records.json')) {
      const today={date,total:.318,currency:'CNY',label:'余额观测',source:'balance-observed',partialDay:true,modelTotal:.2622,modelCurrency:'CNY'};
      const days7=Array.from({length:7},(_,i)=>({...today,date:new Date(Date.parse(date+'T00:00:00+08:00')-i*86400000+8*3600000).toISOString().slice(0,10),total:[.318,.24,.51,.12,.45,.28,.19][i]}));
      data={ok:true,today,days7,total7:2.108,total7Currency:'CNY',all:{events:demo.events,days:days7},settings:{}};
    }
    return new Response(JSON.stringify(data || {ok:false}), {status:200,headers:{'Content-Type':'application/json'}});
  };
  const badge = document.createElement('style'); badge.textContent='.preview-data .wm-account-head b::after{content:"演示数据";font-size:8px;color:#b6a7c9;background:#3d3449;padding:2px 5px;border-radius:5px;margin-left:6px}'; document.head.append(badge);
}
