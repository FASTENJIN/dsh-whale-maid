import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { beijingDay, dayOffset, daySummary, observeBalance, sumMoney } from './vendor/accounting.mjs';
const finite = n => typeof n === 'number' && Number.isFinite(n);
const hash = s => createHash('sha256').update(String(s)).digest('hex').slice(0, 24);
const validBalance = n => n !== null && n !== '' && n !== undefined && Number.isFinite(Number(n));
// CNY / million tokens; official pricing verified 2026-10-26.
export function estimate(model, usage, at, config = {}) {
  const n = key => Number.isSafeInteger(usage[key]) && usage[key] >= 0 ? usage[key] : 0;
  const input = n('inputTokens') + n('cacheWriteTokens'), cache = n('cacheReadTokens'), output = n('outputTokens');
  const tokens = input + cache + output; // reasoningTokens are included in outputTokens.
  const custom = config.prices?.[model];
  const flash = /^deepseek-(?:flash|v4-flash(?:-vision-exp)?|v4\.1-flash(?:-\d+)?)$/.test(model);
  const pro = /^deepseek-(?:v4-pro(?:-\d+)?|v4\.1-pro)$/.test(model);
  if (!custom && !flash && !pro) return { cost: null, tokens, pricing: 'unknown' };
  const bj = new Date(at + 8 * 3600000), hour = bj.getUTCHours() + bj.getUTCMinutes() / 60;
  const weekday = bj.getUTCDay() >= 1 && bj.getUTCDay() <= 5, day = beijingDay(at);
  const working = config.peakDates?.includes(day) || (weekday && !config.holidayDates?.includes(day));
  const peak = working && ((hour >= 9 && hour < 12) || (hour >= 14 && hour < 18));
  const rates = custom || (flash ? { input: 1, cache: .02, output: 4 } : { input: 4.5, cache: .15, output: 13.5 });
  if (!['input', 'cache', 'output'].every(k => finite(rates[k]) && rates[k] >= 0)) return { cost: null, tokens, pricing: 'unknown' };
  return { cost: Math.round((input * rates.input + cache * rates.cache + output * rates.output) * (!custom && peak ? 2 : 1) * 100) / 1e8, tokens, pricing: custom ? 'custom' : '2026-10-26' };
}
export function createLedgerService({ home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), config = {}, now = Date.now, fetcher = globalThis.fetch } = {}) {
  const file = path.join(home, 'whale-maid', 'ledger.json');
  let ledger = { version: 1, events: [], lastTurn: null, seq: 0 }, error = '', balance = null, balanceAt = 0, pendingBalance;
  if (fs.existsSync(file)) {
    ledger = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(ledger.events) || ledger.version !== 1) throw new Error('Unsupported ledger');
  } else {
    const old = path.join(home, '.dshw-usage.json');
    if (fs.existsSync(old)) {
      const legacy = JSON.parse(fs.readFileSync(old, 'utf8'));
      ledger.events = (Array.isArray(legacy.events) ? legacy.events : []).filter(e => finite(e.ts) && finite(e.cost)).map(e => ({ ts: e.ts, day: beijingDay(e.ts), model: String(e.model || '旧模型').slice(0, 160), cost: e.cost, tokens: Number(e.tokens) || 0, currency: 'CNY', pricing: 'legacy' }));
      if (legacy.accounting) ledger.accounting = legacy.accounting;
      if (legacy.history) ledger.history = legacy.history;
      ledger.migratedLegacy = true;
    }
  }
  const seen = new Set(ledger.events.map(e => e.id).filter(Boolean)), seenObjects = new WeakSet(), turns = new Map();
  function persist() {
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(ledger), { mode: 0o600 }); fs.renameSync(file + '.tmp', file); error = ''; }
    catch { error = '账本写入失败，当前费用尚未保存到磁盘'; }
  }
  if (!fs.existsSync(file)) persist();
  function finalize(sid) {
    const turn = turns.get(sid); if (!turn) return;
    ledger.seq = (Number(ledger.seq) || 0) + 1;
    ledger.lastTurn = { turn: turn.turn, amount: turn.unknown ? null : sumMoney(turn.costs), tokens: turn.tokens, ts: now(), seq: ledger.seq };
    turns.delete(sid); persist();
  }
  function record(session, event) {
    if (!event || typeof event !== 'object' || seenObjects.has(event)) return;
    seenObjects.add(event);
    const sid = hash(session?.id || 'default'), data = event.data;
    if (event.type === 'turn/end') { finalize(sid); return; }
    if (event.type !== 'assistant/message' || !data?.usage || !Number.isFinite(Number(data.turn))) return;
    if (!['inputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens'].some(k => finite(data.usage[k]) && data.usage[k] >= 0)) return;
    const identity = event.seq ?? event.id ?? data.message?.id;
    const id = identity === undefined ? null : hash(sid + ':' + data.turn + ':' + identity);
    if (id && seen.has(id)) return;
    if (id) seen.add(id);
    const at = now(), model = String(data.message?.source?.model || data.model || '未知模型').slice(0, 160), fee = estimate(model, data.usage, at, config);
    let turn = turns.get(sid);
    if (turn && turn.turn !== data.turn) { finalize(sid); turn = null; }
    if (!turn) { turn = { turn: data.turn, costs: [], tokens: 0, unknown: false }; turns.set(sid, turn); }
    if (fee.cost === null) turn.unknown = true; else turn.costs.push(fee.cost);
    turn.tokens += fee.tokens;
    ledger.events.push({ id, ts: at, day: beijingDay(at), model, ...fee, currency: 'CNY' }); persist();
  }
  function usage() {
    const today = beijingDay(now());
    const forDay = date => {
      const rows = ledger.events.filter(e => e.day === date), known = rows.filter(e => finite(e.cost));
      const modelTotal = sumMoney(known.map(e => e.cost)), summary = daySummary({ ...ledger, events: known }, date);
      const unknownCount = rows.length - known.length, unknownOnly = unknownCount > 0 && !known.length && summary.source === 'events';
      return { ...summary, date, total: unknownOnly ? null : summary.amount, modelTotal: unknownOnly ? null : modelTotal, unknownCount, label: unknownCount && summary.source === 'events' ? '部分模型估算 · 有未定价调用' : summary.label, currency: summary.currency || 'CNY' };
    };
    const days7 = Array.from({ length: 7 }, (_, i) => forDay(dayOffset(today, -i))), currencies = [...new Set(days7.filter(d => finite(d.total)).map(d => d.currency))];
    return { ok: true, version: '0.6.1', today: forDay(today), days7, total7: currencies.length <= 1 && days7.every(d => finite(d.total)) ? sumMoney(days7.map(d => d.total)) : null, total7Currency: currencies[0] || 'CNY', all: { events: ledger.events.slice(-500).reverse() }, ledgerError: error, pricingChecked: '2026-10-26' };
  }
  async function readBalance(ctx) {
    let account; try { account = ctx.get?.('deepseekAccount') || ctx.deepseekAccount; } catch {}
    try {
      if (account?.getBalance) {
        let timer;
        const result = await Promise.race([account.getBalance({ version: process.env.DSH_CLIENT_VERSION || 'unknown', locale: 'zh_CN', timezoneOffsetSeconds: 28800 }), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 7000); timer.unref?.(); })]).finally(() => clearTimeout(timer));
        if (result?.status === 'ready') {
          const wallets = [...(result.value || []), ...(result.bonusWallets || [])].filter(w => validBalance(w.balance));
          if (wallets.length) {
            const currency = wallets.find(w => w.currency === 'CNY')?.currency || wallets[0].currency || 'CNY', user = account.getState?.();
            return { totalBalance: sumMoney(wallets.filter(w => (w.currency || 'CNY') === currency).map(w => Number(w.balance))), currency, scope: hash('account:' + (user?.userId || user?.profile?.userId || 'default')) };
          }
        }
      }
    } catch { /* Credentials stay on the host. */ }
    let credentials; try { credentials = ctx.get?.('credentials') || ctx.credentials; } catch {}
    const cred = await credentials?.resolve?.('DEEPSEEK_API_KEY');
    if (!cred?.value) throw new Error('没有可用的登录态或 API 凭据');
    const response = await fetcher('https://api.deepseek.com/user/balance', { headers: { Authorization: 'Bearer ' + cred.value }, signal: AbortSignal.timeout(7000), redirect: 'error' });
    if (!response.ok) throw new Error('余额接口暂不可用');
    const json = await response.json(), items = json.balance_infos?.filter(w => validBalance(w.total_balance));
    const wallet = items?.find(w => w.currency === 'CNY') || items?.[0];
    if (!wallet) throw new Error('余额数据缺失');
    return { totalBalance: Number(wallet.total_balance), currency: wallet.currency || 'CNY', scope: hash(cred.value) };
  }
  async function getBalance(ctx, force = false) {
    if (!force && balance && now() - balanceAt < 60000) return { ...balance, ledgerError: error };
    if (pendingBalance) return pendingBalance;
    pendingBalance = (async () => {
      try {
        const value = await readBalance(ctx);
        observeBalance(ledger, { balance: value.totalBalance, currency: value.currency, scope: value.scope, at: now() }); persist();
        balance = { ok: true, totalBalance: value.totalBalance, currency: value.currency, updatedAt: new Date(now()).toISOString(), ledgerError: error }; balanceAt = now(); return balance;
      } catch { return balance ? { ...balance, stale: true, error: '余额刷新失败，显示上次结果', ledgerError: error } : { ok: false, error: '余额不可用，请检查 DeepSeek 登录或 API 凭据；本机记账仍可工作', ledgerError: error }; }
      finally { pendingBalance = null; }
    })();
    return pendingBalance;
  }
  return { record, usage, getBalance, lastTurn: () => ({ ok: true, seq: Number(ledger.seq) || 0, amount: null, ...ledger.lastTurn }), file };
}
export function serveLedger(ctx, ledger) {
  for (const [route, fn] of [['balance.json', req => ledger.getBalance(ctx, new URL(req.url, 'http://localhost').searchParams.get('refresh') === '1')], ['usage-records.json', () => ledger.usage()], ['last-turn.json', () => ledger.lastTurn()]]) {
    const dispose = ctx.webServer.register({ kind: 'exact', path: '/whale-maid/' + route, auth: 'required', handler: async (req, res, peer) => {
      let rejection = 403;
      try {
        // DSH 0.3 authenticates routes before dispatch and passes the admitted
        // Peer. Older hosts expose requestRejection instead. Never infer owner
        // access from loopback, headers, or the absence of the legacy method.
        if (typeof ctx.connection.requestRejection === 'function') rejection = ctx.connection.requestRejection(req);
        else if (peer?.principal?.kind === 'owner') rejection = null;
      } catch {}
      if (rejection || req.method !== 'GET') { res.writeHead(Number.isInteger(rejection) ? rejection : 405); res.end(); return; }
      try { const payload = await fn(req); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(payload)); }
      catch { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"ok":false,"error":"账本暂不可用"}'); }
    } });
    if (typeof dispose === 'function') ctx.effect(() => dispose);
  }
}
