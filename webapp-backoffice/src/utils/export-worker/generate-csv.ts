import { stringify } from 'csv-stringify';
import { once } from 'events';
import type { Writable } from 'stream';

export type ReviewRow = {
	review_id: string;
	review_created_at: Date;
	form_name: string;
	button_name: string;
	answers: Record<string, string>;
};

export type TemplateColumn = {
	code: string;
	label: string;
};

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function sanitizeSpreadsheetCell(value: string): string {
	return FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

function buildHeader(columns: TemplateColumn[]): string[] {
	return [
		"Date de l'avis",
		'Nom du formulaire',
		"Lien d'intégration",
		'Identifiant Avis',
		...columns.map(c => sanitizeSpreadsheetCell(c.label))
	];
}

function buildCsvRow(review: ReviewRow, columns: TemplateColumn[]): string[] {
	return [
		review.review_created_at.toISOString().replace('T', ' ').substring(0, 19),
		sanitizeSpreadsheetCell(review.form_name),
		sanitizeSpreadsheetCell(review.button_name),
		review.review_id,
		...columns.map(c => sanitizeSpreadsheetCell(review.answers[c.code] ?? ''))
	];
}

/**
 * Streams CSV rows to the writable stream as they arrive from the async iterable.
 * Memory stays bounded — only one row is in flight at a time.
 */
export async function generateCsvStream(
	reviews: AsyncIterable<ReviewRow>,
	columns: TemplateColumn[],
	out: Writable
): Promise<void> {
	const stringifier = stringify({ bom: false, escape_formulas: true });
	stringifier.pipe(out, { end: false });

	if (!stringifier.write(buildHeader(columns))) {
		await once(stringifier, 'drain');
	}
	for await (const review of reviews) {
		if (!stringifier.write(buildCsvRow(review, columns))) {
			await once(stringifier, 'drain');
		}
	}

	await new Promise<void>((resolve, reject) => {
		stringifier.on('end', () => resolve());
		stringifier.on('error', reject);
		stringifier.end();
	});

	out.end();
}
