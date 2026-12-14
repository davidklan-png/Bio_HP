import { DurableObject } from 'cloudflare:workers';
import { takeQuota } from './worker.js';

export { default } from './worker.js';

// A separate object for each IP and one for the shared daily request budget.
// Only a window number and a count are stored. No conversation data.
export class ChatQuota extends DurableObject {
  take(limit, periodMs) {
    return takeQuota(this.ctx.storage.kv, limit, periodMs, Date.now());
  }
}
