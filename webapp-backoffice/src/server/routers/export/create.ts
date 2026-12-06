import { TypeExportSchema } from '@/prisma/generated/zod';
import { exportQueue } from '@/src/lib/queue';
import type { Context } from '@/src/server/trpc';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { checkRightToProceed } from '../product';

export const createExportInputSchema = z.object({
	params: z.string(),
	product_id: z.number(),
	form_id: z.number(),
	type: TypeExportSchema,
	only_deleted_reviews: z.boolean().default(false)
});

export const createExportMutation = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof createExportInputSchema>;
}) => {
	await checkRightToProceed({
		prisma: ctx.prisma,
		session: ctx.session!,
		product_id: input.product_id,
		form_id: input.form_id,
		authorizeCarrierUser: true
	});

	if (input.only_deleted_reviews && !ctx.session!.user.role.includes('admin')) {
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Only global admins can export deleted reviews'
		});
	}

	const exportCsv = await ctx.prisma.export.create({
		data: {
			...input,
			user_id: parseInt(ctx.session!.user.id),
			status: 'idle'
		}
	});

	await exportQueue.add(
		'process',
		{ exportId: exportCsv.id },
		{ jobId: `export-${exportCsv.id}` }
	);

	return { data: exportCsv };
};
