import type { Context } from '@/src/server/trpc';
import { z } from 'zod';

export const deleteFavoriteInputSchema = z.object({
	product_id: z.number().int()
});

export const deleteFavoriteMutation = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof deleteFavoriteInputSchema>;
}) => {
	const deletedFavorites = await ctx.prisma.favorite.deleteMany({
		where: {
			user_id: parseInt(ctx.session!.user.id),
			product_id: input.product_id
		}
	});
	return { data: deletedFavorites };
};
