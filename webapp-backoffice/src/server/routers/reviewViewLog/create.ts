import type { Context } from '@/src/server/trpc';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { checkRightToProceed } from '../product';

export const createReviewViewLogInputSchema = z.object({
	review_id: z.number(),
	review_created_at: z.date()
});

export const createReviewViewLogMutation = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof createReviewViewLogInputSchema>;
}) => {
	const { review_id, review_created_at } = input;

	const review = await ctx.prisma.review.findUnique({
		where: {
			id_created_at: {
				id: review_id,
				created_at: review_created_at
			}
		},
		select: { product_id: true }
	});

	if (!review) {
		throw new TRPCError({
			code: 'NOT_FOUND',
			message: 'Review not found'
		});
	}

	await checkRightToProceed({
		prisma: ctx.prisma,
		session: ctx.session!,
		product_id: review.product_id,
		authorizeCarrierUser: true
	});

	const reviewViewLog = await ctx.prisma.reviewViewLog.create({
		data: {
			user_id: parseInt(ctx.session!.user.id),
			review_id,
			review_created_at
		}
	});

	return { data: reviewViewLog };
};
