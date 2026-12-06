import type { Context } from '@/src/server/trpc';
import { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

export const getAdminEntityRightListInputSchema = z.object({
	numberPerPage: z.number(),
	page: z.number().default(1),
	entity_id: z.number()
});

export const getAdminEntityRightListQuery = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof getAdminEntityRightListInputSchema>;
}) => {
	const { numberPerPage, page, entity_id } = input;
	const session = ctx.session!;

	if (!session.user.role.includes('admin')) {
		const [adminEntityRight, productAccessRight] = await Promise.all([
			ctx.prisma.adminEntityRight.findFirst({
				where: {
					entity_id,
					user_email: session.user.email
				},
				select: { id: true }
			}),
			ctx.prisma.accessRight.findFirst({
				where: {
					user_email: session.user.email,
					status: { in: ['carrier_user', 'carrier_admin'] },
					product: { entity_id }
				},
				select: { id: true }
			})
		]);

		if (!adminEntityRight && !productAccessRight) {
			throw new TRPCError({
				code: 'FORBIDDEN',
				message: 'You do not have rights to access this entity'
			});
		}
	}

	const where: Prisma.AdminEntityRightWhereInput = { entity_id };

	const entities = await ctx.prisma.adminEntityRight.findMany({
		where,
		take: numberPerPage,
		skip: (page - 1) * numberPerPage,
		include: {
			user: { select: { firstName: true, lastName: true, email: true } }
		}
	});

	const count = await ctx.prisma.adminEntityRight.count({ where });

	return { data: entities, metadata: { count } };
};
