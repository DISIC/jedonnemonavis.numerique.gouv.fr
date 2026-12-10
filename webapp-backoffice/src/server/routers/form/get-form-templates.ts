import type { Context } from '@/src/server/trpc';

export const getFormTemplatesQuery = async ({ ctx }: { ctx: Context }) => {
	const isSuperAdmin = !!ctx.session?.user?.role.includes('admin');

	const formTemplates = await ctx.prisma.formTemplate.findMany({
		where: isSuperAdmin ? undefined : { isSuperAdminOnly: false },
		include: {
			form_template_steps: {
				include: {
					form_template_blocks: {
						include: {
							options: true
						},
						orderBy: {
							position: 'asc'
						}
					}
				},
				orderBy: {
					position: 'asc'
				}
			},
			form_template_buttons: { include: { variants: true } }
		}
	});

	return { data: formTemplates };
};
