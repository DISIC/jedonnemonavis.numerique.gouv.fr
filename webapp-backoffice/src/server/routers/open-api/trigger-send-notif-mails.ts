import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { notifMailsJobId, notifMailsQueue } from '@/src/lib/queue';
import { computeNotifScopes } from '@/src/server/services/notifs/send-notif-mails';
import type { Context } from '@/src/server/trpc';

export const triggerSendNotifMailsMutation = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: { date: Date };
}) => {
	const { date } = input;

	if (!ctx.api_key?.scope.includes('admin')) {
		throw new TRPCError({
			code: 'UNAUTHORIZED',
			message: 'You need to be admin to perform this action'
		});
	}

	const scopes = computeNotifScopes(date);
	const dateIso = date.toISOString();

	await notifMailsQueue.add(
		'send-notif-mails',
		{ date: dateIso },
		{ jobId: notifMailsJobId(dateIso) }
	);

	return {
		result: {
			results: scopes.map(s => ({
				...s,
				forms: []
			})),
			message: 'Notification mails job enqueued'
		}
	};
};

export const triggerSendNotifMailsInputSchema = z.object({
	date: z.date()
});

export const triggerSendNotifMailsOutputSchema = z.object({
	result: z.object({
		results: z.array(
			z.object({
				scope: z.enum(['daily', 'weekly', 'monthly']),
				startDate: z.date(),
				endDate: z.date(),
				forms: z.array(
					z.object({
						formId: z.number(),
						formTitle: z.string(),
						reviewCount: z.number(),
						productId: z.number(),
						productTitle: z.string()
					})
				),
				users: z
					.array(
						z.object({
							userEmail: z.string(),
							userId: z.number(),
							accessibleProducts: z.array(
								z.object({
									productId: z.number(),
									productTitle: z.string(),
									forms: z.array(
										z.object({
											formId: z.number(),
											formTitle: z.string(),
											reviewCount: z.number()
										})
									)
								})
							)
						})
					)
					.optional()
			})
		),
		message: z.string()
	})
});
