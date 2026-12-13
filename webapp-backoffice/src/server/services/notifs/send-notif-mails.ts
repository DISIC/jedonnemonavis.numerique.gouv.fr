import type { PrismaClient } from '@prisma/client';
import {
	endOfDay,
	endOfMonth,
	endOfWeek,
	isMonday,
	startOfDay,
	startOfMonth,
	startOfWeek,
	subDays,
	subMonths,
	subWeeks
} from 'date-fns';
import { sendLinkIssuesDigest } from '@/src/server/services/link-issues/send-digest';
import { renderNotificationsEmail } from '@/src/utils/emails';
import { sendMail } from '@/src/utils/mailer';
import { getProductsWithReviewCountsByScope } from '@/src/utils/notifs';

export type NotifScope = {
	scope: 'daily' | 'weekly' | 'monthly';
	startDate: Date;
	endDate: Date;
};

export function computeNotifScopes(date: Date): NotifScope[] {
	const scopes: NotifScope[] = [
		{
			scope: 'daily',
			startDate: startOfDay(subDays(date, 1)),
			endDate: endOfDay(subDays(date, 1))
		}
	];

	if (isMonday(date)) {
		scopes.push({
			scope: 'weekly',
			startDate: startOfWeek(subWeeks(date, 1), { weekStartsOn: 1 }),
			endDate: endOfWeek(subWeeks(date, 1), { weekStartsOn: 1 })
		});
	}

	if (isMonday(date) && date.getDate() <= 7) {
		scopes.push({
			scope: 'monthly',
			startDate: startOfMonth(subMonths(date, 1)),
			endDate: endOfMonth(subMonths(date, 1))
		});
	}

	return scopes;
}

const MAIL_BATCH_SIZE = 10;
const MAIL_BATCH_PAUSE_MS = 5000;

export async function processNotifMails(
	prisma: PrismaClient,
	date: Date
): Promise<{ sentCount: number; scopesCount: number }> {
	const scopes = computeNotifScopes(date);
	const results = await getProductsWithReviewCountsByScope(prisma, scopes);

	let sentCount = 0;

	for (const scopeResult of results) {
		const { scope, forms, startDate, endDate } = scopeResult;

		const users = await prisma.user.findMany({
			where: {
				active: true,
				notifications: true,
				notifications_frequency: scope
			},
			select: {
				id: true,
				email: true,
				role: true,
				accessRights: {
					where: { status: { not: 'removed' } },
					select: { product_id: true }
				},
				adminEntityRights: {
					select: {
						entity: {
							select: {
								products: { select: { id: true } }
							}
						}
					}
				}
			}
		});

		for (let i = 0; i < users.length; i++) {
			const user = users[i];
			const isAdmin = user.role.includes('admin');
			const accessibleProductIds = new Set<number>([
				...user.accessRights.map(ar => ar.product_id),
				...user.adminEntityRights.flatMap(aer =>
					aer.entity.products.map(p => p.id)
				)
			]);

			const accessibleForms = isAdmin
				? forms
				: forms.filter(form => accessibleProductIds.has(form.productId));

			const productGroups = new Map<
				number,
				{
					productId: number;
					productTitle: string;
					entityName: string;
					forms: {
						formId: number;
						formTitle: string;
						reviewCount: number;
					}[];
					totalReviews: number;
				}
			>();

			accessibleForms.forEach(form => {
				const productId = form.productId;
				const existing = productGroups.get(productId);
				if (existing) {
					existing.forms.push({
						formId: form.formId,
						formTitle: form.formTitle,
						reviewCount: form.reviewCount
					});
					existing.totalReviews += form.reviewCount;
				} else {
					productGroups.set(productId, {
						productId: form.productId,
						productTitle: form.productTitle,
						entityName: form.entityName,
						forms: [
							{
								formId: form.formId,
								formTitle: form.formTitle,
								reviewCount: form.reviewCount
							}
						],
						totalReviews: form.reviewCount
					});
				}
			});

			const accessibleProducts = Array.from(productGroups.values())
				.sort((a, b) => b.totalReviews - a.totalReviews)
				.slice(0, 10);

			const totalNewReviews = accessibleProducts.reduce(
				(sum, product) => sum + product.totalReviews,
				0
			);

			if (accessibleProducts.length > 0) {
				try {
					const emailHtml = await renderNotificationsEmail({
						userId: user.id,
						frequency: scope,
						totalNbReviews: totalNewReviews,
						startDate,
						endDate,
						products: accessibleProducts.map(product => ({
							title: product.productTitle,
							id: product.productId,
							nbReviews: product.totalReviews,
							entityName: product.entityName,
							forms: product.forms
						})),
						baseUrl: process.env.NODEMAILER_BASEURL
					});

					const displayPlural = totalNewReviews > 1 ? 's' : '';
					const text =
						`Vous avez ${totalNewReviews} nouvelle${displayPlural} ` +
						`réponse${displayPlural} sur vos différents services. ` +
						'Rendez vous sur votre tableau de bord JDMA pour plus de détails.';

					await sendMail(
						'Nouvelles réponses JDMA',
						user.email,
						emailHtml,
						text
					);
					sentCount++;

					if (sentCount % MAIL_BATCH_SIZE === 0) {
						await new Promise(resolve =>
							setTimeout(resolve, MAIL_BATCH_PAUSE_MS)
						);
					}
				} catch (err) {
					console.error(
						`[notif-mails] Failed to send digest to user ${user.id}:`,
						err
					);
				}
			}
		}
	}

	const weeklyScope = scopes.find(({ scope }) => scope === 'weekly');
	if (weeklyScope) {
		try {
			await sendLinkIssuesDigest(
				prisma,
				weeklyScope.startDate,
				weeklyScope.endDate
			);
		} catch (err) {
			console.error('[link-issues] Failed to send weekly digest:', err);
		}
	}

	return { sentCount, scopesCount: scopes.length };
}
