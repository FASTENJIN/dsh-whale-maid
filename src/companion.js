function mountCompanion({ root, state, save, setSay, showCallout, clampAnchor, positionPanelSide, setPanel }) {
  const panel = root.querySelector('.wm-panel');
  const anchor = root.querySelector('.wm-anchor');
  const avatar = root.querySelector('.wm-avatar');
  const timers = new Set(), controllers = new Set(), downloads = new Set(), listeners = [];
  let stopped = false, animationTimer, requestBusy = false, turnBusy = false;
  let balance = null, usage = null, latestTurn = null, balanceProblem = '', usageProblem = '';
  let lastSeq = null, budgetNotice = '', moodClicks = 0, activityQueued = false, tapTimer, holdTimer, holdStart, ignoreTapUntil = 0;
  let focusEnd = Number.isFinite(state.focusEnd) ? state.focusEnd : 0;
  let focusLeft = Number.isFinite(state.focusLeft) ? Math.max(1, state.focusLeft) : 1500;
  const originalClass = document.documentElement.classList.contains('whale-companion-active');
  const q = selector => root.querySelector(selector);
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const money = (value, currency = 'CNY') => finite(value) ? (currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : currency + ' ') + value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 8 }) : '—';
  const on = (target, event, callback, options) => { target.addEventListener(event, callback, options); listeners.push(() => target.removeEventListener(event, callback, options)); };
  const interval = (fn, delay) => { const id = window.setInterval(fn, delay); timers.add(id); return id; };
  const timeout = (fn, delay) => { const id = window.setTimeout(() => { timers.delete(id); if (!stopped) fn(); }, delay); timers.add(id); return id; };

  // Settings are a separate dialog; no character card or permanent speech area.
  const appearance = document.createElement('div'); appearance.className = 'wm-settings-content';
  for (const el of [...panel.querySelectorAll('.wm-section,.wm-ambience-label,.wm-rows,.wm-avatar-settings')]) appearance.append(el);
  panel.querySelector('.wm-scene')?.remove(); panel.querySelector('.wm-say')?.remove(); panel.querySelector('.wm-actions')?.remove();
  panel.querySelector('.wm-portrait')?.remove(); panel.querySelector('.wm-status')?.remove();
  panel.querySelector('.wm-name').textContent = '模型费用账本'; panel.setAttribute('aria-label', '模型费用账本');
  const settings = document.createElement('div'); settings.className = 'wm-settings-overlay'; settings.hidden = true;
  settings.innerHTML = '<section class="wm-settings-window" role="dialog" aria-modal="true" aria-labelledby="wm-settings-title" tabindex="-1"><header><h2 id="wm-settings-title">外观设置</h2><button class="wm-settings-close" type="button" aria-label="关闭外观设置">×</button></header></section>';
  settings.querySelector('section').append(appearance); root.append(settings);
  const controls = document.createElement('div'); controls.className = 'wm-size-controls';
  controls.innerHTML = '<label>鲸鱼娘大小 <output class="wm-size-value"></output></label><input class="wm-size" type="range" min="100" max="300" step="2" aria-label="挂件大小"><label>账本宽度 <output class="wm-panel-width-value"></output></label><input class="wm-panel-width" type="range" min="380" max="560" step="2" aria-label="面板宽度">';
  appearance.prepend(controls);
  const chatDisplay = document.createElement('div'); chatDisplay.className = 'wm-chat-display-settings';
  chatDisplay.innerHTML = '<h3>聊天显示</h3><div class="wm-row"><div class="wm-row-copy"><b>对话头像</b><small>显示鲸鱼娘和你的小头像</small></div><button class="wm-switch" type="button" role="switch" data-chat-display="chatFaces" aria-label="对话头像"><span></span></button></div><div class="wm-row"><div class="wm-row-copy"><b>碎碎念思考框</b><small>折叠入口也显示紫色标记，点击展开实际过程</small></div><button class="wm-switch" type="button" role="switch" data-chat-display="showThoughts" aria-label="碎碎念思考框"><span></span></button></div>';
  appearance.append(chatDisplay);
  function syncChatDisplay() {
    document.documentElement.classList.toggle('whale-chat-active', state.chatFaces !== false);
    document.documentElement.classList.toggle('whale-thoughts-active', state.showThoughts !== false);
    for (const button of chatDisplay.querySelectorAll('[data-chat-display]')) button.setAttribute('aria-checked', String(state[button.dataset.chatDisplay] !== false));
  }
  on(chatDisplay,'click',event=>{const button=event.target.closest('[data-chat-display]');if(!button)return;const key=button.dataset.chatDisplay;state[key]=state[key]===false;save();syncChatDisplay();});
  syncChatDisplay();
  const help = document.createElement('div'); help.className = 'wm-gesture-guide';
  help.innerHTML = '<h3>直接和她互动</h3><p>点头部：摸摸头 · 点身体：戳一戳<br>双击：喂鱼干 · 按住不动：打盹 / 叫醒<br>拖动：搬家 · 右键或点账本图标：查看费用</p><p>Alt + Shift + F 开始 / 暂停专注，结束时只用气泡提醒。</p>';
  appearance.append(help);
  const idleSettings = document.createElement('div'); idleSettings.className = 'wm-row';
  idleSettings.innerHTML = '<div class="wm-row-copy"><b>自己玩一会儿</b><small>闲下来会趴着、托腮、伸懒腰、抱小鲸鱼；遵循系统减少动态设置</small></div><button class="wm-switch wm-idle-toggle" type="button" role="switch" aria-label="自动待机动作"><span></span></button>';
  appearance.append(idleSettings);
  const ledger = document.createElement('div'); ledger.className = 'wm-ledger-content';
  ledger.innerHTML = `<div class="wm-account-head"><b>消费概览</b><button class="wm-ledger-refresh" aria-label="刷新模型费用">↻ 刷新</button></div>
    <p class="wm-account-status" role="status">正在打开鲸鱼娘的独立账本…</p>
    <div class="wm-money-grid"><div><small>DeepSeek 余额</small><strong class="wm-balance">—</strong><em class="wm-balance-note">等待余额</em></div><div><small>今日已用</small><strong class="wm-today">—</strong><em class="wm-today-note">等待账本</em></div></div>
    <div class="wm-last-turn"><span>最近一轮 · 本机估算</span><b class="wm-turn-cost">—</b></div>
    <div class="wm-budget"><label>本机今日估算预算 <span>¥ <input class="wm-budget-value" aria-label="本机今日估算预算（人民币）" inputmode="decimal" type="number" min="0" max="100000" step="0.01"></span></label><div class="wm-budget-track"><i></i></div><small class="wm-budget-caption">仅用于提醒，不限制模型调用</small></div>
    <div class="wm-mini-title">近 7 天 <span class="wm-week-total">—</span></div><div class="wm-week-chart" aria-label="近七天模型费用"></div>
    <div class="wm-record-toolbar"><label class="wm-search-label">筛选明细 <input class="wm-record-search" type="search" placeholder="搜索模型名称" aria-label="搜索模型费用明细"></label><button class="wm-ledger-export">导出 CSV</button></div><div class="wm-records"></div>
    <p class="wm-help">余额观测与本机 token 估算分别显示；充值不抵扣消费。明细最多显示服务返回的最近 500 条。</p>`;
  panel.insertBefore(ledger, panel.querySelector('.wm-foot'));
  const footer = panel.querySelector('.wm-foot'); footer.replaceChildren();
  const settingsButton = document.createElement('button'); settingsButton.className = 'wm-settings-open'; settingsButton.type = 'button'; settingsButton.textContent = '⚙ 外观设置';
  const version = document.createElement('span'); version.textContent = 'v0.6.0'; footer.append(settingsButton, version);
  const ledgerTrigger = document.createElement('button'); ledgerTrigger.type = 'button'; ledgerTrigger.className = 'wm-ledger-trigger'; ledgerTrigger.setAttribute('aria-label','查看模型费用账本'); ledgerTrigger.setAttribute('aria-expanded','false'); ledgerTrigger.setAttribute('aria-controls','wm-panel');
  ledgerTrigger.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="15" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9 3v18M12 8h5m-5 4h5m-5 4h3M3 7h3M3 12h3M3 17h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  anchor.append(ledgerTrigger);
  avatar.setAttribute('aria-label','鲸鱼娘：点头部摸摸，双击喂鱼干，右键查看账本');
  avatar.title = '摸头 / 戳一戳 · 双击喂鱼干 · 长按打盹 · 右键记账';
  function closeSettings(focus = true) { settings.hidden = true; if (focus) avatar.focus({preventScroll:true}); }
  on(settingsButton, 'click', () => { setPanel(false); settings.hidden = false; timeout(() => settings.querySelector('.wm-settings-close').focus(),0); });
  on(q('.wm-settings-close'),'click',()=>closeSettings());
  on(settings,'pointerdown',event=>{if(event.target===settings)closeSettings();});
  on(root,'wm-ledger-open',()=>closeSettings(false));
  on(ledgerTrigger,'click',()=>setPanel(!root.classList.contains('wm-open')));
  on(avatar,'contextmenu',event=>{event.preventDefault();clearTimeout(tapTimer);clearTimeout(holdTimer);setPanel(!root.classList.contains('wm-open'));});
  on(document,'keydown',event=>{
    if (!settings.hidden) {
      if (event.key==='Escape') { event.preventDefault();event.stopImmediatePropagation();closeSettings(); }
      if (event.key==='Tab') {
        const elements=[...settings.querySelectorAll('button,input:not([hidden]),select,[tabindex="0"]')].filter(el=>!el.disabled&&el.getClientRects().length);
        if (event.shiftKey&&document.activeElement===elements[0]) {event.preventDefault();elements.at(-1)?.focus();}
        else if (!event.shiftKey&&document.activeElement===elements.at(-1)) {event.preventDefault();elements[0]?.focus();}
      }
    }
    if (event.altKey&&event.shiftKey&&event.code==='KeyF') {
      event.preventDefault();
      if (focusEnd) {focusLeft=Math.max(1,Math.ceil((focusEnd-Date.now())/1000));focusEnd=0;showCallout('先歇一下，专注计时暂停啦。',4200);}
      else {focusEnd=Date.now()+focusLeft*1000;showCallout('好，陪你认真一会儿。小鱼干等会儿再吃。',4200);}
      state.focusEnd=focusEnd;state.focusLeft=focusLeft;save();updateClock();
    }
  });
  function applySize() {
    const max=Math.min(300,window.innerWidth-24,window.innerHeight-24);
    const size=Math.max(80,Math.min(max,finite(state.widgetSize)?state.widgetSize:160));
    root.style.setProperty('--wm-widget-size',size+'px');q('.wm-size').value=String(Math.round(size));q('.wm-size-value').value=Math.round(size)+' px';
    const width=Math.max(380,Math.min(560,finite(state.panelWidth)?state.panelWidth:420));
    root.style.setProperty('--wm-panel-width',width+'px');q('.wm-panel-width').value=String(width);q('.wm-panel-width-value').value=width+' px';clampAnchor();
  }
  on(q('.wm-size'),'input',event=>{state.widgetSize=Number(event.target.value);save();applySize();});
  on(q('.wm-panel-width'),'input',event=>{state.panelWidth=Number(event.target.value);save();applySize();});
  document.documentElement.classList.add('whale-companion-active'); applySize();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sprite = document.createElement('span'); sprite.className = 'wm-pose-sprite'; sprite.setAttribute('aria-hidden', 'true');
  sprite.style.backgroundImage = `url("${POSE_ATLAS}")`; avatar.append(sprite);
  let lastTouch = Date.now(), nextIdle = Date.now() + 12000, poseUntil = 0, lastPose = '', hovering = false;
  const poseNames = { prone:'趴着看你', sleep:'趴着打盹', gaze:'托腮看你', stretch:'伸懒腰', cuddle:'抱小鲸鱼', wave:'歪头招手' };
  function clearPose() { delete root.dataset.idlePose; poseUntil = 0; avatar.title = '摸头 / 戳一戳 · 双击喂鱼干 · 长按打盹 · 右键记账'; }
  function setPose(pose, duration) { root.dataset.idlePose = pose; lastPose = pose; poseUntil = Date.now() + duration; avatar.title = poseNames[pose] + ' · 点我就陪你玩'; }
  function wakeIdle() { lastTouch = Date.now(); nextIdle = lastTouch + 12000 + Math.random() * 14000; clearPose(); }
  const idleButton = q('.wm-idle-toggle');
  idleButton.setAttribute('aria-checked', String(state.idleMoves !== false));
  on(idleButton, 'click', () => { state.idleMoves = state.idleMoves === false; save(); idleButton.setAttribute('aria-checked', String(state.idleMoves)); wakeIdle(); });
  on(avatar, 'pointerenter', () => { hovering = true; if (!root.classList.contains('wm-napping')) wakeIdle(); });
  on(avatar, 'pointerleave', () => { hovering = false; });
  on(avatar, 'pointerdown', wakeIdle, true);
  on(document, 'pointermove', event => {
    if (!root.dataset.idlePose || reducedMotion.matches) return;
    const rect = avatar.getBoundingClientRect();
    sprite.style.setProperty('--wm-look-x', Math.max(-2, Math.min(2, (event.clientX - rect.x - rect.width / 2) / 180)) + 'px');
  }, { passive:true });
  function idleTick() {
    const blocked = document.hidden || root.classList.contains('wm-working') || root.classList.contains('wm-dragging') || root.classList.contains('wm-open') || !settings.hidden;
    if (blocked) { clearPose(); nextIdle = Date.now() + 12000; return; }
    if (root.classList.contains('wm-napping')) { if (root.dataset.idlePose !== 'sleep') setPose('sleep', 86400000); return; }
    if (state.idleMoves === false || reducedMotion.matches || hovering || root.dataset.reaction) { clearPose(); return; }
    if (root.dataset.idlePose && Date.now() >= poseUntil) { clearPose(); nextIdle = Date.now() + 10000 + Math.random() * 14000; return; }
    if (!root.dataset.idlePose && Date.now() >= nextIdle) {
      const poses = ['prone', 'gaze', 'stretch', 'cuddle', 'wave'];
      if (Date.now() - lastTouch > 90000) poses.push('sleep');
      const candidates = poses.filter(p => p !== lastPose), pose = candidates[Math.floor(Math.random() * candidates.length)];
      setPose(pose, pose === 'sleep' ? 20000 : 7000 + Math.random() * 6000);
    }
  }
  on(reducedMotion, 'change', wakeIdle); on(document, 'visibilitychange', () => { if (document.hidden) clearPose(); else wakeIdle(); });
  interval(idleTick, 500);
  function react(action,text,symbol='♡') {
    clearTimeout(animationTimer);root.dataset.reaction=action;setSay(text);showCallout(text,4800);
    for (const el of root.querySelectorAll('.wm-particle'))el.remove();
    for (let i=0;i<5;i++) {const particle=document.createElement('span');particle.className='wm-particle';particle.textContent=symbol;particle.style.setProperty('--particle-x',(i-2)*25+'px');particle.style.animationDelay=i*65+'ms';anchor.append(particle);timeout(()=>particle.remove(),1800);}
    animationTimer=timeout(()=>root.removeAttribute('data-reaction'),1800);
  }
  function interact(action) {
    wakeIdle();
    setPanel(false);closeSettings(false);if(action!=='nap')root.classList.remove('wm-napping');
    if(action==='pet')react('pet','嘿嘿，再摸一下……就一下 ♡');
    if(action==='feed'){state.fishCount=(Number(state.fishCount)||0)+1;save();react('feed','收到第 '+state.fishCount+' 份小鱼干，干活动力 +1！','𓆝');}
    if(action==='tickle'){moodClicks++;react(moodClicks%3===0?'grumpy':'tickle',moodClicks%3===0?'哼！再戳就把难题丢回给你……骗你的。':'呀！不要戳这里，尾巴会打结的！',moodClicks%3===0?'╬':'✧');}
    if(action==='nap'){const nap=root.classList.toggle('wm-napping');if(nap)setPose('sleep',86400000);react(nap?'nap':'pet',nap?'趴一会儿。有新任务记得叫我，zzz…':'我醒啦！这次真的没有偷偷摸鱼。',nap?'z':'♡');}
  }
  on(root,'wm-avatar-tap',event=>{if(Date.now()<ignoreTapUntil)return;clearTimeout(tapTimer);tapTimer=timeout(()=>interact(event.detail?.y<.46?'pet':'tickle'),260);});
  on(avatar,'dblclick',()=>{clearTimeout(tapTimer);clearTimeout(holdTimer);interact('feed');});
  on(avatar,'pointerdown',event=>{
    if(event.button!==0)return;holdStart={x:event.clientX,y:event.clientY};
    holdTimer=timeout(()=>{if(holdStart){ignoreTapUntil=Date.now()+700;interact('nap');}},700);
  },true);
  on(avatar,'pointermove',event=>{if(holdStart&&Math.hypot(event.clientX-holdStart.x,event.clientY-holdStart.y)>6){clearTimeout(holdTimer);holdStart=null;}},true);
  on(avatar,'pointerup',()=>{clearTimeout(holdTimer);holdStart=null;if(root.classList.contains('wm-dragging'))react('bounce','搬好小凳子，继续陪你。','✧');},true);
  on(avatar,'pointercancel',()=>{clearTimeout(holdTimer);holdStart=null;},true);
  function updateClock() {
    if(focusEnd&&focusEnd<=Date.now()){focusEnd=0;focusLeft=1500;state.focusEnd=0;state.focusLeft=1500;save();react('celebrate','这一段专注完成啦！伸个懒腰，奖励自己一口水。','✧');}
    root.classList.toggle('wm-focusing',!!focusEnd);
  }
  updateClock();interval(updateClock,1000);
  function activity() {
    activityQueued=false;if(stopped)return;const busy=!!document.querySelector('[data-variant="think"][data-state="running"]');if(busy){root.classList.remove('wm-napping');clearPose();nextIdle=Date.now()+12000;}root.classList.toggle('wm-working',busy);
  }
  const observer=new MutationObserver(records=>{if(activityQueued||records.every(record=>root.contains(record.target)))return;activityQueued=true;timeout(activity,200);});
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-state']});activity();interval(activity,1500);
  const resize=()=>applySize();on(window,'resize',resize);

  const invalid = (value, fallback) => typeof value === 'string' && value.trim() ? value.slice(0, 140) : fallback;
  async function json(path) {
    const controller = new AbortController(); controllers.add(controller);
    const timeoutId = timeout(() => controller.abort(), 12000);
    try { const response = await fetch('/whale-maid/' + path, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal }); if (!response.ok) throw new Error('HTTP ' + response.status); const data = await response.json(); if (!data || typeof data !== 'object') throw new Error('无效的数据'); return data; }
    finally { clearTimeout(timeoutId); timers.delete(timeoutId); controllers.delete(controller); }
  }
  function renderRecords() {
    const list = q('.wm-records'); list.replaceChildren();
    const search = q('.wm-record-search').value.trim().toLocaleLowerCase();
    const records = Array.isArray(usage?.all?.events) ? usage.all.events : [];
    const filtered = records.slice(0, 500).filter(item => String(item.model || '').toLocaleLowerCase().includes(search));
    for (const item of filtered.slice(0, 60)) {
      const row = document.createElement('div'); row.className = 'wm-record';
      const name = document.createElement('span'); name.textContent = String(item.model || '未知模型');
      const when = document.createElement('small'); when.textContent = finite(item.ts) ? new Date(item.ts).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : String(item.day || '');
      const cost = document.createElement('b'); cost.textContent = money(item.cost, item.currency || 'CNY'); row.append(name, when, cost); list.append(row);
    }
    if (!filtered.length) { const empty = document.createElement('p'); empty.className = 'wm-empty'; empty.textContent = usage ? search ? '没有匹配的模型记录' : '还没有模型调用记录' : '账本未连接，暂不显示金额'; list.append(empty); }
    else if (filtered.length > 60) { const info = document.createElement('p'); info.className = 'wm-help'; info.textContent = '当前显示 60 / ' + filtered.length + ' 条，导出包含全部匹配记录。'; list.append(info); }
  }
  function renderData() {
    q('.wm-balance').textContent = balance?.ok ? money(balance.totalBalance, balance.currency) : '—';
    q('.wm-balance-note').textContent = balance?.stale ? '旧余额 · 待刷新' : balance?.ok ? 'DeepSeek 账户余额' : '暂时无法获取余额';
    const today = usage?.today;
    q('.wm-today').textContent = money(today?.total, today?.currency || 'CNY');
    q('.wm-today-note').textContent = today ? String(today.label || today.source || '账本数据') + (today.partialDay ? ' · 部分时段' : '') : '账本未连接';
    q('.wm-turn-cost').textContent = money(latestTurn?.amount, 'CNY');
    const warnings = [balanceProblem, usageProblem, usage?.ledgerError || balance?.ledgerError ? '账本写入失败，费用暂未保存' : '', today?.unknownCount ? '有 ' + today.unknownCount + ' 次调用未定价，费用未计入估算' : '', balance?.stale ? '余额为上次成功结果' : ''].filter(Boolean);
    q('.wm-account-status').textContent = warnings.length ? warnings.join('；') : '鲸鱼娘独立记账 · 每分钟自动刷新';
    q('.wm-account-status').classList.toggle('wm-account-warning', warnings.length > 0);
    const budget = finite(state.dailyBudget) ? state.dailyBudget : 5;
    const estimate = today?.modelTotal;
    const percent = finite(estimate) && budget > 0 ? Math.min(100, Math.max(0, estimate / budget * 100)) : 0;
    q('.wm-budget-track i').style.width = percent + '%';
    q('.wm-budget').classList.toggle('wm-over-budget', budget > 0 && finite(estimate) && estimate >= budget);
    q('.wm-budget-caption').textContent = finite(estimate) ? '本机估算 ' + money(estimate) + (budget ? ' / ' + money(budget) : ' · 预算提醒已关闭') : '等待本机估算数据，不把缺失金额当作 0';
    const budgetKey = String(today?.date) + ':' + budget;
    if (budget > 0 && finite(estimate) && estimate >= budget && budgetNotice !== budgetKey) { budgetNotice = budgetKey; showCallout('小账本提醒：今天的本机估算已到预算，' + money(estimate) + '。', 6000); }
    const chart = q('.wm-week-chart'); chart.replaceChildren();
    const days = Array.isArray(usage?.days7) ? [...usage.days7].reverse() : [];
    const currency = usage?.total7Currency || today?.currency || 'CNY';
    q('.wm-week-total').textContent = money(usage?.total7, currency);
    const ceiling = Math.max(.001, ...days.filter(day => day.currency === currency && finite(day.total)).map(day => day.total));
    for (const day of days) {
      const item = document.createElement('div'); const bar = document.createElement('i'); const label = document.createElement('small');
      const valid = day.currency === currency && finite(day.total); bar.style.height = (valid ? Math.max(2, Math.min(48, day.total / ceiling * 48)) : 2) + 'px';
      item.title = String(day.date) + ' · ' + (valid ? money(day.total, currency) : '不同币种 / 数据缺失') + (day.partialDay ? ' · 部分时段' : '');
      label.textContent = String(day.date || '').slice(5); item.append(bar, label); chart.append(item);
    }
    renderRecords(); positionPanelSide();
  }
  q('.wm-budget-value').value = String(finite(state.dailyBudget) ? state.dailyBudget : 5);
  q('.wm-budget-value').addEventListener('change', event => { const value = Number(event.target.value); state.dailyBudget = Number.isFinite(value) ? Math.max(0, Math.min(100000, Math.round(value * 100) / 100)) : 5; event.target.value = String(state.dailyBudget); save(); renderData(); });
  q('.wm-record-search').addEventListener('input', renderRecords);
  q('.wm-ledger-export').addEventListener('click', () => {
    if (!usage) { setSay('账本还没有连接，先刷新一下吧。'); return; }
    const search = q('.wm-record-search').value.trim().toLocaleLowerCase();
    const cell = value => '"' + String(value ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""') + '"';
    const rows = [['日期（北京时间）','模型','本机估算费用','币种','来源']];
    for (const item of (Array.isArray(usage.all?.events) ? usage.all.events : []).slice(0,500).filter(item => String(item.model || '').toLocaleLowerCase().includes(search))) rows.push([item.day, item.model, finite(item.cost) ? item.cost : '', item.currency || 'CNY', '本机 token 费用估算']);
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    downloads.add(url);
    const link = document.createElement('a'); link.href = url; link.download = '小鲸鱼模型费用-' + String(usage.today?.date || '记录') + '.csv'; link.click(); timeout(() => { URL.revokeObjectURL(url); downloads.delete(url); }, 1000);
  });
  async function refresh(force = false) {
    if (stopped || requestBusy || document.hidden) return;
    requestBusy = true; q('.wm-ledger-refresh').disabled = true;
    const results = await Promise.allSettled([json('balance.json' + (force ? '?refresh=1' : '')), json('usage-records.json')]);
    if (stopped) return;
    if (results[0].status === 'fulfilled') { balance = results[0].value; balanceProblem = balance.ok ? '' : invalid(balance.error, '余额不可用'); }
    else balanceProblem = balance ? '余额刷新失败，保留上次结果' : '余额服务尚未就绪，请重启 DSH 后重试';
    if (results[1].status === 'fulfilled' && results[1].value.ok === true) { usage = results[1].value; usageProblem = ''; }
    else usageProblem = usage ? '账本刷新失败，保留上次明细' : '独立账本尚未就绪，请检查鲸鱼娘插件是否已启用';
    requestBusy = false; q('.wm-ledger-refresh').disabled = false; renderData();
  }
  async function pollTurn() {
    if (stopped || turnBusy || document.hidden) return;
    turnBusy = true;
    try {
      const data = await json('last-turn.json'); if (stopped || !data.ok || !finite(data.seq)) return;
      latestTurn = data;
      if (lastSeq !== null && data.seq > lastSeq && finite(data.amount)) {
        root.classList.remove('wm-napping'); react('celebrate', '这轮完成啦，估算用了 ' + money(data.amount) + '。账我记好啦！', '✧'); refresh();
      }
      lastSeq = data.seq; q('.wm-turn-cost').textContent = money(latestTurn?.amount, 'CNY');
    } catch { /* No synthetic fees when the service is unavailable. */ }
    finally { turnBusy = false; }
  }
  q('.wm-ledger-refresh').addEventListener('click', () => { refresh(true); pollTurn(); });
  const visible = () => { if (!document.hidden) { refresh(); pollTurn(); updateClock(); } };
  document.addEventListener('visibilitychange', visible);
  refresh(); pollTurn(); interval(refresh, 60000); interval(pollTurn, 4000);
  return () => {
    stopped=true;observer.disconnect();for(const id of timers){clearTimeout(id);clearInterval(id);}for(const controller of controllers)controller.abort();for(const url of downloads)URL.revokeObjectURL(url);for(const off of listeners)off();document.removeEventListener('visibilitychange',visible);document.documentElement.classList.toggle('whale-companion-active',originalClass);
  };
}
