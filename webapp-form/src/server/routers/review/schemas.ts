import {
	AnswerIntentionSchema,
	AnswerKindSchema
} from '@/prisma/generated/zod';
import { z } from 'zod';

export const MAX_ANSWER_TEXT_LENGTH = 15000;
export const MAX_ANSWERS = 200;

const boundedArray = <T extends z.ZodTypeAny>(item: T, max: number) =>
	z
		.custom<z.input<T>[]>(
			value => Array.isArray(value) && value.length <= max,
			{ message: `Array must contain at most ${max} element(s)` }
		)
		.pipe(z.array(item));

export const reviewInputSchema = z.object({
	product_id: z.number().int(),
	button_id: z.number().int(),
	requested_button_id: z.undefined(),
	form_id: z.number().int(),
	user_id: z.string().uuid()
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const dynamicReviewInputSchema = reviewInputSchema.extend({
	button_id: z.number().int().nullable()
});

export type DynamicReviewInput = z.infer<typeof dynamicReviewInputSchema>;

const answerScalarsSchema = z.object({
	field_code: z.string().max(255),
	field_label: z.string().max(2000),
	answer_item_id: z.number().int(),
	answer_text: z.string().max(MAX_ANSWER_TEXT_LENGTH),
	intention: AnswerIntentionSchema.nullable().optional(),
	kind: AnswerKindSchema
});

export type ReviewChildAnswerInput = z.infer<typeof answerScalarsSchema>;

export const reviewAnswerInputSchema = answerScalarsSchema.extend({
	child_answers: z
		.object({
			createMany: z.object({
				data: boundedArray(answerScalarsSchema, MAX_ANSWERS)
			})
		})
		.optional()
});

export type ReviewAnswerInput = z.infer<typeof reviewAnswerInputSchema>;

// Borne le nombre total de lignes écrites, réponses enfants comprises
export const reviewAnswersInputSchema = boundedArray(
	reviewAnswerInputSchema,
	MAX_ANSWERS
).refine(
	answers =>
		answers.reduce(
			(total, answer) =>
				total + 1 + (answer.child_answers?.createMany.data.length ?? 0),
			0
		) <= MAX_ANSWERS,
	{ message: `Answers must contain at most ${MAX_ANSWERS} rows` }
);

export const dynamicAnswerInputSchema = z.object({
	block_id: z.number().int(),
	answer_item_id: z.number().int().optional(),
	answer_text: z.string().max(MAX_ANSWER_TEXT_LENGTH).optional()
});

export type DynamicAnswerInput = z.infer<typeof dynamicAnswerInputSchema>;

export const dynamicAnswersInputSchema = boundedArray(
	dynamicAnswerInputSchema,
	MAX_ANSWERS
);
