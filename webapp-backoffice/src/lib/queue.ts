import { Queue } from 'bullmq';
import redis from './redis';

export type ExportJobData = {
	exportId: number;
};

export type FormAlertJobData = {
	formId: number;
};

export type NotifMailsJobData = {
	date: string;
};

export const exportQueue = new Queue<ExportJobData>('exports', {
	connection: redis,
	defaultJobOptions: {
		attempts: 3,
		backoff: {
			type: 'exponential',
			delay: 5000
		},
		removeOnComplete: { count: 100 },
		removeOnFail: { count: 100 }
	}
});

export const formAlertQueue = new Queue<FormAlertJobData>('form-alerts', {
	connection: redis,
	defaultJobOptions: {
		attempts: 3,
		backoff: {
			type: 'exponential',
			delay: 5000
		},
		removeOnComplete: { count: 100 },
		removeOnFail: { count: 100 }
	}
});

export const notifMailsQueue = new Queue<NotifMailsJobData>('notif-mails', {
	connection: redis,
	defaultJobOptions: {
		attempts: 3,
		backoff: {
			type: 'exponential',
			delay: 5000
		},
		removeOnComplete: { count: 100 },
		removeOnFail: { count: 100 }
	}
});

export const exportJobId = (exportId: number) => `export-${exportId}`;
export const formAlertJobId = (formId: number) => `formAlert-${formId}`;
export const notifMailsJobId = (dateIso: string) =>
	`notifMails-${dateIso.slice(0, 10)}`;
