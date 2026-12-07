import { createTRPCStoreLimiter } from '@/src/utils/trpcRateLimiter';
import { Client as ElkClient } from '@elastic/elasticsearch';
import { TRPCError, inferAsyncReturnType, initTRPC } from '@trpc/server';
import { CreateNextContextOptions } from '@trpc/server/adapters/next';
import fs from 'fs';
import path from 'path';
import SuperJSON from 'superjson';
import { ZodError } from 'zod';
import { getClientIp } from '../utils/clientIp';
import prisma from '../utils/db';
import { parseButtonId } from '../utils/tools';
import crypto from 'crypto';
import ipaddr from 'ipaddr.js';

// Create context with Prisma and NextAuth session
export const createContext = async (opts: CreateNextContextOptions) => {
	const caCrtPath = path.resolve(process.cwd(), './certs/ca/ca.crt');
	const tlsOptions = fs.existsSync(caCrtPath)
		? {
				ca: fs.readFileSync(caCrtPath),
				rejectUnauthorized: false
			}
		: {
				rejectUnauthorized: false
			};

	const elkClient = new ElkClient({
		node: process.env.ES_ADDON_URI as string,
		auth: {
			username: process.env.ES_ADDON_USER as string,
			password: process.env.ES_ADDON_PASSWORD as string
		},
		tls: tlsOptions
	});

	return {
		req: opts.req,
		prisma,
		elkClient
	};
};

export type Context = inferAsyncReturnType<typeof createContext>;

const t = initTRPC.context<Context>().create({
	transformer: SuperJSON,
	errorFormatter({ shape, error }) {
		return {
			...shape,
			data: {
				...shape.data,
				zodError: error.cause instanceof ZodError ? error.cause.flatten() : null
			}
		};
	}
});

export const hashIp = (ip: string) => {
	// Hash IP with date until hour, and salt
	const now = new Date();
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, '0');
	const day = String(now.getDate()).padStart(2, '0');
	const hour = String(now.getHours()).padStart(2, '0');
	const dateHour = `${year}-${month}-${day}-${hour}`;
	const ipWithDate = `${ip}-${dateHour}`;
	const hash = crypto.createHash('sha256');
	hash.update(ipWithDate + process.env.IP_HASH_SALT);
	return hash.digest('hex');
};

const transformIp = (ip: string) => {
	const parts = ip.split('.');
	parts[3] = '0';
	const transformedIp = parts.join('.');
	return transformedIp;
};

const extractIdsFromUrl = (
	url?: string
): [string | undefined, string | null] => {
	if (!url) return [undefined, null];
	try {
		const urlObj = new URL(url);
		const pathParts = urlObj.pathname.split('/');
		const product_id = pathParts[2] === 'avis' ? pathParts[3] : pathParts[2];
		const button_id = urlObj.searchParams.get('button');
		return [product_id, button_id];
	} catch {
		return [undefined, null];
	}
};

const allowedIps = (process.env.LIMITER_ALLOWED_IPS || '')
	.split(',')
	.map(entry => entry.trim())
	.filter(Boolean);

function compareIpBytes(a: number[], b: number[]): number {
	if (a.length !== b.length) return a.length - b.length;
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return a[i] - b[i];
	}
	return 0;
}

function isIpAllowed(ip: string): boolean {
	if (!ip || !ipaddr.isValid(ip)) return false;

	const parsedIp = ipaddr.process(ip);
	const ipBytes = parsedIp.toByteArray();

	return allowedIps.some(allowedIp => {
		if (allowedIp.includes('-')) {
			const [startIp, endIp] = allowedIp.split('-').map(part => part.trim());
			if (
				!startIp ||
				!endIp ||
				!ipaddr.isValid(startIp) ||
				!ipaddr.isValid(endIp)
			) {
				return false;
			}
			const parsedStart = ipaddr.process(startIp);
			const parsedEnd = ipaddr.process(endIp);
			if (
				parsedIp.kind() !== parsedStart.kind() ||
				parsedIp.kind() !== parsedEnd.kind()
			) {
				return false;
			}
			return (
				compareIpBytes(ipBytes, parsedStart.toByteArray()) >= 0 &&
				compareIpBytes(ipBytes, parsedEnd.toByteArray()) <= 0
			);
		}
		if (!ipaddr.isValid(allowedIp)) return allowedIp === ip;
		const parsedAllowed = ipaddr.process(allowedIp);
		return (
			parsedIp.kind() === parsedAllowed.kind() &&
			compareIpBytes(ipBytes, parsedAllowed.toByteArray()) === 0
		);
	});
}

const limiter = createTRPCStoreLimiter<typeof t>({
	fingerprint: ctx => getClientIp(ctx.req),
	windowMs: 60000,
	max: 5,
	onLimit: async (retryAfter, ctx) => {
		const ip = getClientIp(ctx.req);
		const rawReferer =
			ctx.req.headers['referer'] || ctx.req.headers['referrer'];
		const referer = Array.isArray(rawReferer) ? rawReferer[0] : rawReferer;
		const hashedIp = hashIp(ip);
		const currentTime = new Date();
		let [product_id, button_id] = extractIdsFromUrl(referer);

		// Si l'URL est du type "clé", product_id est en fait le xwiki_id
		if (referer?.includes('key=')) {
			const xwikiId = parseInt(product_id ?? '0');

			const matchedProduct = await prisma.product.findFirst({
				where: {
					xwiki_id: xwikiId
				}
			});

			if (matchedProduct) {
				product_id = matchedProduct.id.toString();
			}
		}

		// check if the hashed ip is already in the database
		const ipRecord = await prisma.limiterReporting.findFirst({
			where: {
				ip_id: hashedIp
			}
		});

		// insert or update database
		if (ipRecord) {
			await prisma.limiterReporting.update({
				where: {
					id: ipRecord.id
				},
				data: {
					total_attempts: ipRecord.total_attempts + 1,
					last_attempt: currentTime
				}
			});
		} else {
			await prisma.limiterReporting.create({
				data: {
					ip_id: hashedIp,
					ip_adress: transformIp(ip),
					product_id: parseInt(product_id ?? '0') || 0,
					button_id: parseButtonId(button_id) ?? 0,
					total_attempts: 5,
					first_attempt: currentTime,
					last_attempt: currentTime,
					url: referer ?? ''
				}
			});
		}

		throw new TRPCError({
			code: 'TOO_MANY_REQUESTS',
			message: `Too many requests, please try again later. ${retryAfter}`
		});
	}
});

// Chaque étape du formulaire met à jour l'avis : plafond plus large que la création, qui reste à 5 par heure
const updateLimiter = createTRPCStoreLimiter<typeof t>({
	fingerprint: ctx => getClientIp(ctx.req),
	windowMs: 60000,
	max: 100,
	onLimit: async retryAfter => {
		throw new TRPCError({
			code: 'TOO_MANY_REQUESTS',
			message: `Too many requests, please try again later. ${retryAfter}`
		});
	}
});

const bypassLimiterForAllowedIps = t.middleware(async ({ ctx, next }) => {
	const ip = getClientIp(ctx.req);

	if (isIpAllowed(ip)) {
		return next();
	}
	return limiter({ ctx, next });
});

const bypassUpdateLimiterForAllowedIps = t.middleware(async ({ ctx, next }) => {
	const ip = getClientIp(ctx.req);

	if (isIpAllowed(ip)) {
		return next();
	}
	return updateLimiter({ ctx, next });
});

// Base router and middleware helpers
export const router = t.router;
export const middleware = t.middleware;

// Unprotected procedure
export const publicProcedure = t.procedure;

export const limitedProcedure = t.procedure.use(bypassLimiterForAllowedIps);

export const limitedUpdateProcedure = t.procedure.use(
	bypassUpdateLimiterForAllowedIps
);
