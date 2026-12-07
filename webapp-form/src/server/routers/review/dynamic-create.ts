import type { Context } from '@/src/server/trpc';
import { z } from 'zod';
import { dynamicAnswersInputSchema, dynamicReviewInputSchema } from './schemas';
import {
	assertFormAcceptsReviews,
	assertNoPersonalDataInAnswers,
	createOrUpdateAnswers,
	formatDynamicAnswer,
	resolveReviewButton
} from './utils';
import { onReviewCreated } from '@/src/server/services/alerts/on-review-created';

export const dynamicCreateReviewInputSchema = z.object({
	review: dynamicReviewInputSchema,
	answers: dynamicAnswersInputSchema
});

export const dynamicCreateReviewMutation = async ({
	ctx,
	input
}: {
	ctx: Context;
	input: z.infer<typeof dynamicCreateReviewInputSchema>;
}) => {
	const { prisma } = ctx;
	const { review, answers } = input;

	const { form_template_id } = await assertFormAcceptsReviews(prisma, review);

	const formattedAnswers = await Promise.all(
		answers.map(answer =>
			formatDynamicAnswer(prisma, answer, form_template_id)
		)
	);

	assertNoPersonalDataInAnswers(formattedAnswers);

	const newReview = await prisma.review.create({
		data: {
			...review,
			...(await resolveReviewButton(prisma, review.form_id, review.button_id))
		},
		include: {
			product: true,
			button: true
		}
	});

	await prisma.form.update({
		where: { id: review.form_id },
		data: { last_review_at: newReview.created_at }
	});

	if (newReview.button?.isDeleted)
		await prisma.closedButtonLog.upsert({
			where: { button_id: newReview.button.id },
			update: { count: { increment: 1 } },
			create: { button_id: newReview.button.id }
		});

	try {
		await createOrUpdateAnswers(ctx, {
			answers: formattedAnswers,
			review: newReview
		});
	} catch (e) {
		console.error(
			'[review] answers not saved:',
			e instanceof Error ? e.name : 'unknown error',
			(e as { code?: string })?.code ?? ''
		);
	}

	void onReviewCreated(prisma, newReview.form_id);

	return { data: newReview };
};
