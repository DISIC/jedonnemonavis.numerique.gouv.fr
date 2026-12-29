import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '@/src/lib/redis';
import type { NotifMailsJobData } from '@/src/lib/queue';
import { processNotifMails } from '@/src/server/services/notifs/send-notif-mails';
import prisma from '@/src/utils/db';

async function processNotifMailsJob(
	job: Job<NotifMailsJobData>
): Promise<void> {
	const date = new Date(job.data.date);
	const { sentCount, scopesCount } = await processNotifMails(prisma, date);
	console.log(
		`[notif-mails-worker] Job ${job.id}: ${scopesCount} scope(s), ${sentCount} mail(s)`
	);
}

declare const globalThis: {
	_notifMailsWorker?: Worker<NotifMailsJobData>;
} & typeof global;

export function startNotifMailsWorker(): void {
	if (globalThis._notifMailsWorker) return;

	const worker = new Worker<NotifMailsJobData>(
		'notif-mails',
		processNotifMailsJob,
		{
			connection: createRedisConnection(),
			concurrency: 1,
			lockDuration: 300_000,
			stalledInterval: 60_000
		}
	);

	worker.on('completed', job => {
		console.log(
			`[notif-mails-worker] Job ${job.id} completed (date ${job.data.date})`
		);
	});

	worker.on('failed', (job, err) => {
		console.error(
			`[notif-mails-worker] Job ${job?.id} failed (date ${job?.data.date}):`,
			err.message
		);
	});

	worker.on('error', err => {
		console.error('[notif-mails-worker] Worker error:', err);
	});

	globalThis._notifMailsWorker = worker;
	console.log('[notif-mails-worker] Started (concurrency=1)');
}
