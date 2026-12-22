import { createLedgerService, serveLedger } from './ledger.js';
export const name = 'dsh-whale-maid';
export function apply(root, config = {}) {
  let ledger;
  try { ledger = createLedgerService({ config }); }
  catch { root.logger?.warn?.('鲸鱼娘账本无法读取，已停止记账以保留原数据。'); return; }
  root.on('session/event', (session, event) => ledger.record(session, event));
  root.inject(['webServer', 'connection'], ctx => serveLedger(ctx, ledger));
}
export default { name, apply };
