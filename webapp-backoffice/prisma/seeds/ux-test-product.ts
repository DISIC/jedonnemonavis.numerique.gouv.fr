import { PrismaClient } from '@prisma/client';
import { normalizeString } from '../../src/utils/tools';
import { uxFormTemplates } from './forms/ux';

const UX_TEST_PRODUCT_TITLE = 'Service de test UX';

export async function seed_ux_test_product(prisma: PrismaClient) {
	const existingProduct = await prisma.product.findFirst({
		where: { title: UX_TEST_PRODUCT_TITLE }
	});

	if (existingProduct) {
		console.log(
			`${UX_TEST_PRODUCT_TITLE} already exists (id ${existingProduct.id})`
		);
		return;
	}

	const entity = await prisma.entity.findFirstOrThrow({
		orderBy: { id: 'asc' }
	});

	const product = await prisma.product.create({
		data: {
			title: UX_TEST_PRODUCT_TITLE,
			title_formatted: normalizeString(UX_TEST_PRODUCT_TITLE),
			entity_id: entity.id,
			forms: {
				create: uxFormTemplates.map(template => ({
					title: template.title,
					form_template: { connect: { slug: template.slug } },
					buttons: {
						create: { title: 'Lien de test', integration_type: 'link' }
					}
				}))
			}
		},
		include: { forms: { include: { buttons: true, form_template: true } } }
	});

	const formAppUrl =
		process.env.NEXT_PUBLIC_FORM_APP_URL ?? 'http://localhost:3001';

	console.log(`${UX_TEST_PRODUCT_TITLE} created (id ${product.id})`);
	for (const form of product.forms.sort((a, b) =>
		a.form_template.slug.localeCompare(b.form_template.slug)
	)) {
		console.log(
			`${form.form_template.title}: ${formAppUrl}/Demarches/avis/${form.id}?button=${form.buttons[0].id}`
		);
	}
}
