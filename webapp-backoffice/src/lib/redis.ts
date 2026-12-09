import IORedis from 'ioredis';

export const createRedisConnection = () => {
	const url = process.env.REDIS_URL || 'redis://localhost:6379';
	return new IORedis(url, {
		maxRetriesPerRequest: null // required by BullMQ
	});
};

declare const globalThis: {
	redisGlobal: ReturnType<typeof createRedisConnection>;
} & typeof global;

const redis = globalThis.redisGlobal ?? createRedisConnection();

export default redis;

if (process.env.NODE_ENV !== 'production') globalThis.redisGlobal = redis;
