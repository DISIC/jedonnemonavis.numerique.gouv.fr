import { defineTRPCLimiter } from '@trpc-limiter/core';

type HitInfo = {
	totalHits: number;
	resetTime: Date;
};

const WINDOW_MS = 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const MAX_STORE_ENTRIES = 50_000;

class MemoryStore {
	private hits: Map<string, HitInfo>;
	private lastSweepAt: number;

	constructor() {
		this.hits = new Map();
		this.lastSweepAt = Date.now();
	}

	private prune(now: number): void {
		if (
			now - this.lastSweepAt >= SWEEP_INTERVAL_MS ||
			this.hits.size >= MAX_STORE_ENTRIES
		) {
			this.lastSweepAt = now;
			this.hits.forEach((entry, key) => {
				if (now > entry.resetTime.getTime()) {
					this.hits.delete(key);
				}
			});
		}

		// Si le plafond reste atteint après purge des expirés, évince les entrées les plus anciennes
		while (this.hits.size >= MAX_STORE_ENTRIES) {
			const oldestKey = this.hits.keys().next().value;
			if (oldestKey === undefined) break;
			this.hits.delete(oldestKey);
		}
	}

	async increment(fingerPrint: string): Promise<HitInfo> {
		const now = Date.now();
		this.prune(now);

		const resetTime = new Date(now + WINDOW_MS);
		const existing = this.hits.get(fingerPrint);

		let hitInfo: HitInfo;
		if (!existing || now > existing.resetTime.getTime()) {
			hitInfo = { totalHits: 1, resetTime };
		} else {
			hitInfo = {
				totalHits: existing.totalHits + 1,
				resetTime: existing.resetTime
			};
		}

		// Réinsère la clé en fin de Map pour maintenir l'ordre d'activité
		this.hits.delete(fingerPrint);
		this.hits.set(fingerPrint, hitInfo);
		return hitInfo;
	}
}

export const createTRPCStoreLimiter = defineTRPCLimiter({
	store: () => new MemoryStore(),
	isBlocked: async (store, fingerPrint, opts) => {
		const { totalHits, resetTime } = await store.increment(fingerPrint);
		if (totalHits > opts.max) {
			return Math.ceil((resetTime.getTime() - Date.now()) / 1000);
		}
		return null; // if request should not be blocked, return null
	}
});
