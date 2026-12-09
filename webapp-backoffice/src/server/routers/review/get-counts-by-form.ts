import type { Context } from '@/src/server/trpc';
import { z } from 'zod';
import { checkRightToProceed } from '../product';

export const getCountsByFormInputSchema = z.object({
	product_id: z.number()
});

export const getCountsByFormOutputSchema = z.object({
	countsByForm: z.record(z.string(), z.number()),
	newCountsByForm: z.record(z.string(), z.number()),
	totalCount: z.number(),
	newCount: z.number()
});

export const getCountsByFormQuery = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof getCountsByFormInputSchema>;
}) => {
	const { product_id } = input;
	const userId = parseInt(ctx.session!.user.id);

	await checkRightToProceed({
		prisma: ctx.prisma,
		session: ctx.session!,
		product_id,
		authorizeCarrierUser: true
	});

	const [countsByFormRaw, lastSeenReview] = await Promise.all([
		ctx.prisma.review.groupBy({
			by: ['form_id'],
			where: { product_id },
			_count: { id: true }
		}),
		ctx.prisma.userEvent.findMany({
			where: {
				user_id: userId,
				action: 'service_reviews_view',
				product_id: product_id
			},
			orderBy: { created_at: 'desc' },
			take: 1,
			select: { created_at: true }
		})
	]);

	let totalCount = 0;
	const countsByForm = countsByFormRaw.reduce(
		(acc, curr) => {
			acc[curr.form_id.toString()] = curr._count.id;
			totalCount += curr._count.id;
			return acc;
		},
		{} as Record<string, number>
	);

	const serviceLastSeenDate = lastSeenReview[0]?.created_at ?? null;

	const [newCount, perFormNewCounts] = await Promise.all([
		serviceLastSeenDate
			? ctx.prisma.review.count({
					where: {
						product_id: product_id,
						created_at: { gte: serviceLastSeenDate }
					}
				})
			: Promise.resolve(0),
		Promise.all(
			countsByFormRaw.map(async formData => {
				const formId = formData.form_id;

				const lastSeenFormReview = await ctx.prisma.userEvent.findMany({
					where: {
						user_id: userId,
						action: 'form_reviews_view',
						product_id: product_id,
						metadata: {
							path: ['form_id'],
							equals: formId
						}
					},
					orderBy: { created_at: 'desc' },
					take: 1,
					select: { created_at: true }
				});

				const lastSeenDate =
					lastSeenFormReview[0]?.created_at ?? serviceLastSeenDate;

				const count = lastSeenDate
					? await ctx.prisma.review.count({
							where: {
								form_id: formId,
								created_at: { gte: lastSeenDate }
							}
						})
					: formData._count.id;

				return [formId.toString(), count] as const;
			})
		)
	]);

	const newCountsByForm = Object.fromEntries(perFormNewCounts);

	return {
		countsByForm,
		newCountsByForm,
		totalCount,
		newCount
	};
};
