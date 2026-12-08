import { ReviewWithButtonAndProduct } from '@/prisma/augmented';
import { Answer, PrismaClient, Review } from '@prisma/client';
import { Client } from '@elastic/elasticsearch';
import { ElkAnswer } from '@/src/utils/types';
import { TRPCError } from '@trpc/server';
import { isBlankTextAnswer, isValidButtonId } from '@/src/utils/tools';
import {
	hasPersonalData,
	UNMASKED_FIELD_CODES
} from '@/src/utils/personal-data';
import { FormStepNames } from '@/src/pages/[id]';
import { onReviewCreated } from '@/src/server/services/alerts/on-review-created';
import type {
	DynamicAnswerInput,
	DynamicReviewInput,
	ReviewAnswerInput,
	ReviewChildAnswerInput,
	ReviewInput
} from './schemas';

export async function formatDynamicAnswer(
	prisma: PrismaClient,
	answer: DynamicAnswerInput,
	expectedFormTemplateId?: number
): Promise<ReviewAnswerInput> {
	const block = await prisma.formTemplateBlock.findUnique({
		where: { id: answer.block_id },
		include: {
			options: true,
			form_template_step: { select: { form_template_id: true } }
		}
	});

	if (!block) {
		throw new TRPCError({
			code: 'NOT_FOUND',
			message: `Block ${answer.block_id} not found`
		});
	}

	if (
		expectedFormTemplateId !== undefined &&
		block.form_template_step.form_template_id !== expectedFormTemplateId
	) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: `Block ${answer.block_id} does not belong to this form`
		});
	}

	let answerText = answer.answer_text || '';
	const intention = 'neutral' as const;
	let answerItemId = 0;

	if (answer.answer_item_id) {
		const option = block.options.find(opt => opt.id === answer.answer_item_id);
		if (option) {
			answerText = option.value || '';
			answerItemId = option.id;
		}
	}

	const kind: ReviewAnswerInput['kind'] =
		block.type_bloc === 'input_text' ||
		block.type_bloc === 'input_text_area' ||
		block.type_bloc === 'input_email'
			? 'text'
			: block.type_bloc === 'checkbox'
				? 'checkbox'
				: 'radio';

	return {
		field_code: (block as any).field_code || `block_${block.id}`,
		field_label: block.label || '',
		kind,
		answer_text: answerText,
		intention,
		answer_item_id: answerItemId
	};
}

function pickAnswerScalars(answer: ReviewChildAnswerInput) {
	return {
		field_code: answer.field_code,
		field_label: answer.field_label,
		answer_item_id: answer.answer_item_id,
		answer_text: answer.answer_text,
		intention: answer.intention,
		kind: answer.kind
	};
}

function hasForbiddenPersonalData(answer: ReviewChildAnswerInput): boolean {
	if (answer.kind !== 'text') return false;
	if (UNMASKED_FIELD_CODES.has(answer.field_code)) return false;
	return hasPersonalData(answer.answer_text);
}

export function assertNoPersonalDataInAnswers(answers: ReviewAnswerInput[]) {
	const hasForbidden = answers.some(answer => {
		if (hasForbiddenPersonalData(answer)) return true;
		const children = answer.child_answers?.createMany.data;
		return children ? children.some(hasForbiddenPersonalData) : false;
	});

	if (hasForbidden) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Personal data is not allowed in answers'
		});
	}
}

export async function createOrUpdateAnswers(
	ctx: { prisma: PrismaClient; elkClient: Client },
	input: {
		answers: ReviewAnswerInput[];
		review: ReviewWithButtonAndProduct;
		step_name?: FormStepNames;
	}
) {
	const { prisma, elkClient } = ctx;
	const { review, step_name } = input;

	const answers = input.answers.filter(answer => !isBlankTextAnswer(answer));
	assertNoPersonalDataInAnswers(answers);
	const blankFieldCodes = input.answers
		.filter(isBlankTextAnswer)
		.map(answer => answer.field_code);

	if (blankFieldCodes.length > 0) {
		await prisma.answer.deleteMany({
			where: {
				review_id: review.id,
				review_created_at: review.created_at,
				field_code: { in: blankFieldCodes }
			}
		});

		await elkClient.deleteByQuery({
			index: 'jdma-answers',
			body: {
				query: {
					bool: {
						filter: [
							{ term: { review_id: review.id } },
							{ terms: { field_code: blankFieldCodes } }
						]
					}
				}
			}
		});

		if (blankFieldCodes.includes('verbatim')) {
			await prisma.review.update({
				where: {
					id_created_at: { id: review.id, created_at: review.created_at }
				},
				data: { has_verbatim: false }
			});
		}
	}

	if (step_name && step_name === 'contact') {
		await prisma.answer.deleteMany({
			where: {
				review_id: review.id,
				field_code: {
					startsWith: 'contact_'
				}
			}
		});

		await elkClient.deleteByQuery({
			index: 'jdma-answers',
			body: {
				query: {
					bool: {
						filter: [
							{ term: { review_id: review.id } },
							{ prefix: { field_code: 'contact_' } }
						]
					}
				}
			}
		});
	}

	const promises = Promise.all(
		answers.map(async answer => {
			const existingAnswer = await prisma.answer.findFirst({
				where: {
					review_id: review.id,
					field_code: answer.field_code,
					answer_item_id:
						step_name && step_name === 'contact'
							? answer.answer_item_id
							: undefined
				}
			});

			if (answer.field_code === 'verbatim') {
				await prisma.review.update({
					where: {
						id_created_at: { id: review.id, created_at: review.created_at }
					},
					data: {
						has_verbatim: true
					}
				});
			}

			const formatAnswer = {
				data: {
					...pickAnswerScalars(answer),
					child_answers: answer.child_answers
						? {
								createMany: {
									data: answer.child_answers.createMany.data.map(item => ({
										...pickAnswerScalars(item),
										review_id: review.id,
										review_created_at: review.created_at
									}))
								}
							}
						: undefined,
					review: {
						connect: {
							id_created_at: {
								id: review.id,
								created_at: review.created_at
							}
						}
					}
				},
				include: {
					child_answers: true
				}
			};

			return (
				existingAnswer
					? prisma.answer.update({
							where: {
								id_created_at: {
									id: existingAnswer.id,
									created_at: existingAnswer.created_at
								}
							},
							...formatAnswer
						})
					: prisma.answer.create(formatAnswer)
			).then(newAnswer => {
				const {
					id: newAnswerId,
					parent_answer_id: newAnswerParentAnswerId,
					child_answers: newAnswerChildAnswers,
					...answerForElk
				} = newAnswer;

				if (!review.user_id) {
					throw new TRPCError({
						code: 'INTERNAL_SERVER_ERROR',
						message: 'Review user_id is missing'
					});
				}

				const answerElkBody = {
					...answerForElk,
					review_id: review.id,
					review_user_id: review.user_id,
					button_id: review.button_id,
					button_name: review.button?.title ?? null,
					product_id: review.product_id,
					product_name: review.product.title,
					form_id: review.form_id,
					created_at: review.created_at
				};

				const answerElk = {
					index: 'jdma-answers',
					id: newAnswerId.toString(),
					body: existingAnswer ? { doc: answerElkBody } : answerElkBody
				};

				return (
					existingAnswer
						? elkClient.update<ElkAnswer>(answerElk)
						: elkClient.index<ElkAnswer>(answerElk)
				).then(() => {
					return newAnswer;
				});
			});
		})
	);

	await promises.then(responses => {
		return Promise.all(
			responses
				.map(newAnswer => {
					const { child_answers: newAnswerChildAnswers } = newAnswer;
					if (newAnswerChildAnswers) {
						return newAnswerChildAnswers.map((item: Answer) => {
							const { id: childAnswerId, ...childAnswerForElk } = item;
							return elkClient.index<ElkAnswer>({
								index: 'jdma-answers',
								id: childAnswerId.toString(),
								body: {
									...childAnswerForElk,
									parent_field_code: newAnswer.field_code,
									parent_answer_item_id: newAnswer.answer_item_id,
									review_id: review.id,
									button_id: review.button_id,
									button_name: review.button?.title ?? null,
									product_id: review.product_id,
									form_id: review.form_id,
									product_name: review.product.title,
									created_at: review.created_at
								}
							});
						});
					}
				})
				.flat()
		);
	});
}

export async function resolveReviewButton(
	prisma: PrismaClient,
	formId: number,
	requestedButtonId?: number | null
): Promise<Pick<Review, 'button_id' | 'requested_button_id'>> {
	if (!isValidButtonId(requestedButtonId))
		return { button_id: null, requested_button_id: null };

	const button = await prisma.button.findFirst({
		where: { id: requestedButtonId, form_id: formId },
		select: { id: true }
	});

	return button
		? { button_id: button.id, requested_button_id: null }
		: { button_id: null, requested_button_id: requestedButtonId };
}

export async function assertReviewTargetsMatch(
	prisma: PrismaClient,
	review: ReviewInput
) {
	const button = await prisma.button.findUnique({
		where: { id: review.button_id },
		select: {
			form_id: true,
			form: {
				select: {
					product_id: true,
					isDeleted: true,
					product: { select: { status: true } }
				}
			}
		}
	});

	if (
		!button ||
		button.form_id !== review.form_id ||
		button.form.product_id !== review.product_id ||
		button.form.isDeleted ||
		button.form.product.status === 'archived'
	)
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Form does not accept reviews for this product'
		});
}

export async function assertFormAcceptsReviews(
	prisma: PrismaClient,
	review: DynamicReviewInput
): Promise<{ form_template_id: number }> {
	const form = await prisma.form.findUnique({
		where: { id: review.form_id },
		select: {
			product_id: true,
			form_template_id: true,
			isDeleted: true,
			product: { select: { status: true } },
			form_template: { select: { slug: true } }
		}
	});

	if (
		!form ||
		form.product_id !== review.product_id ||
		form.isDeleted ||
		form.product.status === 'archived' ||
		form.form_template.slug === 'root'
	)
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Form does not accept reviews for this product'
		});

	return { form_template_id: form.form_template_id };
}

export async function createReview(
	ctx: { prisma: PrismaClient; elkClient: Client },
	input: {
		review: ReviewInput;
		answers: ReviewAnswerInput[];
	}
) {
	const { prisma } = ctx;
	const { review, answers } = input;

	await assertReviewTargetsMatch(prisma, review);
	assertNoPersonalDataInAnswers(answers);

	const newReview = await prisma.review.create({
		data: {
			product_id: review.product_id,
			button_id: review.button_id,
			form_id: review.form_id,
			user_id: review.user_id
		},
		include: {
			product: true,
			button: true
		}
	});

	// Update last_review_at on the form
	await prisma.form.update({
		where: { id: review.form_id },
		data: { last_review_at: newReview.created_at }
	});

	try {
		await createOrUpdateAnswers(ctx, { answers, review: newReview });
	} catch (e) {
		console.error(
			'[review] answers not saved:',
			e instanceof Error ? e.name : 'unknown error',
			(e as { code?: string })?.code ?? ''
		);
	}

	void onReviewCreated(prisma, newReview.form_id);

	return newReview;
}
