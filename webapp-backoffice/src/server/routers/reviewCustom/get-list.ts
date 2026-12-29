import type { Context } from '@/src/server/trpc';
import { z } from 'zod';
import { checkRightToProceed } from '../product';

export const getReviewCustomListInputSchema = z.object({
	form_id: z.number(),
	numberPerPage: z.number().int().min(0).max(100),
	page: z.number().default(1)
});

export const getReviewCustomListQuery = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof getReviewCustomListInputSchema>;
}) => {
	const { form_id } = input;

	await checkRightToProceed({
		prisma: ctx.prisma,
		session: ctx.session!,
		form_id,
		authorizeCarrierUser: true
	});

	const reviews = await ctx.prisma.reviewCustom.findMany({
		where: { form_id },
		include: { answers: true }
	});

	const countReviews = await ctx.prisma.reviewCustom.count({
		where: { form_id }
	});

	return { data: reviews, metadata: { reviewsCount: countReviews } };
};
