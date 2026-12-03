import type { Context } from '@/src/server/trpc';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

export const getFavoriteByUserInputSchema = z.object({
	user_id: z.number()
});

export const getFavoriteByUserQuery = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof getFavoriteByUserInputSchema>;
}) => {
	// Un utilisateur ne lit que ses propres favoris
	if (input.user_id !== parseInt(ctx.session!.user.id)) {
		throw new TRPCError({ code: 'FORBIDDEN' });
	}
	const userFavorites = await ctx.prisma.favorite.findMany({
		where: { user_id: input.user_id }
	});
	return { data: userFavorites };
};
