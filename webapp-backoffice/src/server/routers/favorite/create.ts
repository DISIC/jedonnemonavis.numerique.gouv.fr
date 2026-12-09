import type { Context } from '@/src/server/trpc';
import { z } from 'zod';

export const createFavoriteInputSchema = z.object({
	product_id: z.number().int()
});

export const createFavoriteMutation = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof createFavoriteInputSchema>;
}) => {
	const favorite = await ctx.prisma.favorite.create({
		data: {
			product_id: input.product_id,
			user_id: parseInt(ctx.session!.user.id)
		}
	});
	return { data: favorite };
};
