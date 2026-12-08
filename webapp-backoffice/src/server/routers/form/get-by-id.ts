import type { Context } from '@/src/server/trpc';
import { z } from 'zod';
import { checkRightToProceed } from '../product';

export const getFormByIdInputSchema = z.object({ id: z.number() });

export const getFormByIdQuery = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof getFormByIdInputSchema>;
}) => {
	const { id } = input;

	await checkRightToProceed({
		prisma: ctx.prisma,
		session: ctx.session!,
		form_id: id,
		authorizeCarrierUser: true
	});

	const form = await ctx.prisma.form.findUnique({
		where: { id },
		include: {
			form_configs: {
				include: {
					form_config_labels: true,
					form_config_displays: true
				}
			},
			form_template: {
				include: {
					form_template_steps: {
						include: {
							form_template_blocks: {
								include: {
									options: true
								}
							}
						}
					}
				}
			}
		}
	});

	return { data: form };
};
