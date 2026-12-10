import { JdmaLinkIssueEmailProps } from '@/emails/interface';
import { ReviewPartialWithRelations } from '@/prisma/generated/zod';
import { AnswerIntention, Prisma, TypeAction } from '@prisma/client';
import { JsonValue } from '@prisma/client/runtime/library';
import { addDays } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import { matchSorter } from 'match-sorter';
import React, { ReactNode } from 'react';
import { z } from 'zod';
import { ButtonCopyInstructionsPanelProps } from '../components/dashboard/ProductButton/CopyInstructionPanel/interface';
import { TabsSlug } from '../pages/administration/dashboard/product/[id]/forms/[form_id]';
import { FormConfigHelper } from '../pages/administration/dashboard/product/[id]/forms/[form_id]/edit';
import {
	ArchivedAnswerSnapshot,
	ButtonWithElements,
	FormConfigWithChildren,
	FormWithElements
} from '../types/prismaTypesExtended';

export function isValidDate(dateString: string) {
	var regex = /^\d{4}-\d{2}-\d{2}$/;
	if (dateString.match(regex) === null) {
		return false;
	}
	var parts = dateString.split('-');
	var year = parseInt(parts[0], 10);
	var month = parseInt(parts[1], 10);
	var day = parseInt(parts[2], 10);
	if (year < 1000 || year > 3000 || month == 0 || month > 12) {
		return false;
	}
	var monthLength = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

	if (year % 400 == 0 || (year % 100 != 0 && year % 4 == 0)) {
		monthLength[1] = 29;
	}
	return day > 0 && day <= monthLength[month - 1];
}

export function isValidEmail(email: string): boolean {
	return z.string().email().safeParse(email).success;
}

export function generateRandomString(length: number = 8): string {
	const characters =
		'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	// Les valeurs à partir de ce seuil sont rejetées : sans cela, les premiers
	// caractères de l'alphabet seraient légèrement plus probables (biais modulo).
	const unbiasedLimit = 256 - (256 % characters.length);
	const buffer = new Uint8Array(length);
	let otp = '';

	while (otp.length < length) {
		globalThis.crypto.getRandomValues(buffer);
		for (let i = 0; i < buffer.length && otp.length < length; i++) {
			if (buffer[i] >= unbiasedLimit) continue;
			otp += characters.charAt(buffer[i] % characters.length);
		}
	}

	return otp;
}

type HourFormat = 'long' | 'short';

type FormatDateOptions = {
	withHour?: boolean;
	hourOnly?: boolean;
	hourFormat?: HourFormat;
	monthFormat?: 'default' | 'literal' | 'short';
};

function formatHourPart(date: Date, format: HourFormat): string {
	if (format === 'short') {
		const parts = new Intl.DateTimeFormat('fr-FR', {
			hour: '2-digit',
			minute: '2-digit'
		}).formatToParts(date);
		const hour = parts.find(p => p.type === 'hour')?.value ?? '00';
		const minute = parts.find(p => p.type === 'minute')?.value ?? '00';
		return `${hour}h${minute}`;
	}
	return new Intl.DateTimeFormat('fr-FR', {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	}).format(date);
}

export function formatDateToFrenchString(
	tmpDate: string,
	{
		withHour = false,
		hourOnly = false,
		hourFormat = 'long',
		monthFormat = 'default'
	}: FormatDateOptions = {}
) {
	const date = new Date(tmpDate);

	if (isNaN(date.getTime())) {
		throw new Error('Input is not a valid Date object');
	}

	if (hourOnly) {
		return formatHourPart(date, hourFormat);
	}

	const datePart = new Intl.DateTimeFormat('fr-FR', {
		year: 'numeric',
		month: ({ default: 'numeric', literal: 'long', short: 'short' } as const)[
			monthFormat
		],
		day: 'numeric'
	}).format(date);

	if (withHour) {
		return `${datePart} ${formatHourPart(date, hourFormat)}`;
	}

	return datePart;
}

export function dateToLocalISO(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function parseLocalDate(isoStr: string): Date | null {
	if (!isValidDate(isoStr)) return null;
	const [y, mo, d] = isoStr.split('-').map(Number);
	return new Date(y, mo - 1, d);
}

export function startOfLocalDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export type DateRangeErrors = { startDate?: string; endDate?: string };

export const INVALID_DATE_ERROR = 'Date invalide';

export function getDateRangeErrors(
	start: Date | null,
	end: Date | null,
	today: Date
): DateRangeErrors {
	const errors: DateRangeErrors = {};

	if (start && !isValidDate(dateToLocalISO(start))) {
		errors.startDate = INVALID_DATE_ERROR;
	}
	if (end && !isValidDate(dateToLocalISO(end))) {
		errors.endDate = INVALID_DATE_ERROR;
	}
	if (!errors.startDate && start && start > today) {
		errors.startDate = 'Date postérieure à aujourd’hui';
	}
	if (!errors.endDate && end && end > today) {
		errors.endDate = 'Date postérieure à aujourd’hui';
	}
	if (!errors.startDate && !errors.endDate && start && end && start > end) {
		errors.startDate = 'La date de début doit précéder la date de fin';
	}
	if (!errors.startDate && !start && end) {
		errors.startDate = 'Date de début requise';
	}

	return errors;
}

export function formatFullFrenchDateTime(date: string | Date): string {
	const dateStr = typeof date === 'string' ? date : date.toISOString();
	const datePart = formatDateToFrenchString(dateStr, {
		monthFormat: 'literal'
	});
	const timePart = formatDateToFrenchString(dateStr, {
		hourOnly: true,
		hourFormat: 'short'
	});
	return `${datePart} à ${timePart}`;
}

export function getNbPages(count: number, numberPerPage: number) {
	return count % numberPerPage === 0
		? count / numberPerPage
		: Math.trunc(count / numberPerPage) + 1;
}

export function getLastPage(count: number, numberPerPage: number): number {
	return Math.ceil(count / numberPerPage);
}

export function getRandomObjectFromArray<T>(array: T[]): T | undefined {
	if (array.length === 0) {
		return undefined; // Return undefined for an empty array
	}

	const randomIndex = Math.floor(Math.random() * array.length);
	return array[randomIndex];
}

export function extractDomainFromEmail(email: string): string | null {
	const regex = /@([A-Za-z0-9.-]+)$/;

	const match = email.match(regex);

	if (match && match.length > 1) {
		return match[1];
	} else {
		return null;
	}
}

export const getSeverity = (intention: string) => {
	switch (intention) {
		case 'bad':
			return 'error';
		case 'medium':
			return 'new';
		case 'good':
			return 'success';
		case 'neutral':
			return 'info';
		default:
			return 'info';
	}
};

export const getInvalidButtonLabel = (requestedButtonId?: number | null) =>
	requestedButtonId
		? `Lien invalide (identifiant ${requestedButtonId})`
		: "Aucun lien d'intégration";

export const getClosedButtonLogWording = (form: {
	isDeleted: boolean | null;
	form_template: { slug: string };
}) =>
	form.isDeleted || form.form_template.slug === 'root'
		? {
				title: "Tentative de dépôt d'avis",
				description:
					"Une tentative de dépôt d'avis a été effectuée depuis ce lien fermé. Nous vous invitons à supprimer le code HTML correspondant de la page concernée.",
				lastLabel: 'Dernière tentative',
				countLabel: 'Nombre total de tentatives'
			}
		: {
				title: 'Avis déposés sur un lien fermé',
				description:
					'Des avis ont été déposés depuis ce lien fermé. Ils sont bien enregistrés, mais nous vous invitons à supprimer le code HTML correspondant de la page concernée.',
				lastLabel: 'Dernier avis déposé',
				countLabel: "Nombre total d'avis déposés"
			};

export const MIN_VERBATIM_REVIEWS_FOR_INVALID_LINK_ALERT = 3;
export const MAX_INVALID_LINK_ALERTS_PER_PRODUCT = 3;

type LinkIssueForm = {
	id: number;
	title: string | null;
	form_template: { title: string };
	product: { id: number; title: string };
};

export const buildLinkIssues = (
	invalidLinkCounts: {
		form_id: number;
		requested_button_id: number | null;
		_count: { _all: number };
	}[],
	invalidLinkForms: LinkIssueForm[],
	closedLinks: { title: string; form: LinkIssueForm }[]
): Omit<JdmaLinkIssueEmailProps, 'baseUrl'>[] => {
	const invalidLinkFormsById = new Map(invalidLinkForms.map(f => [f.id, f]));
	const alertCountByProductId = new Map<number, number>();

	const invalidLinkIssues = invalidLinkCounts
		.filter(
			ilc => ilc._count._all >= MIN_VERBATIM_REVIEWS_FOR_INVALID_LINK_ALERT
		)
		.sort((a, b) => b._count._all - a._count._all)
		.flatMap(ilc => {
			const form = invalidLinkFormsById.get(ilc.form_id);
			if (!form) return [];

			const alertCount = alertCountByProductId.get(form.product.id) ?? 0;
			if (alertCount >= MAX_INVALID_LINK_ALERTS_PER_PRODUCT) return [];
			alertCountByProductId.set(form.product.id, alertCount + 1);

			return [
				{ form, linkLabel: getInvalidButtonLabel(ilc.requested_button_id) }
			];
		});

	const closedLinkIssues = closedLinks.map(closedLink => ({
		form: closedLink.form,
		linkLabel: closedLink.title
	}));

	const linkIssuesByProductId = new Map<
		number,
		Omit<JdmaLinkIssueEmailProps, 'baseUrl'>
	>();

	for (const { form, linkLabel } of [
		...closedLinkIssues,
		...invalidLinkIssues
	]) {
		const productLinkIssues = linkIssuesByProductId.get(form.product.id) ?? {
			product: { id: form.product.id, title: form.product.title },
			issues: []
		};
		productLinkIssues.issues.push({
			form: { id: form.id, title: form.title || form.form_template.title },
			linkLabel
		});
		linkIssuesByProductId.set(form.product.id, productLinkIssues);
	}

	return [...linkIssuesByProductId.values()];
};

export const getLinkIssuesMailText = ({
	product,
	issues
}: Omit<JdmaLinkIssueEmailProps, 'baseUrl'>) => {
	const hasSeveralIssues = issues.length > 1;
	const issuesText = issues
		.map(({ form, linkLabel }) => `«${linkLabel}» (formulaire «${form.title}»)`)
		.join(', ');

	return hasSeveralIssues
		? `Des utilisateurs ont déposé, ou tenté de déposer, des avis sur des liens d'intégration fermés ou invalides du service numérique «${product.title}» : ${issuesText}. Supprimez ou modifiez le code de ces liens sur votre site.`
		: `Des utilisateurs ont déposé, ou tenté de déposer, des avis sur un lien d'intégration fermé ou invalide du service numérique «${product.title}» : ${issuesText}. Supprimez ou modifiez le code de ce lien sur votre site.`;
};

export const transformDateToFrenchReadable = (dateString: string): string => {
	const monthsInFrench = [
		'janvier',
		'février',
		'mars',
		'avril',
		'mai',
		'juin',
		'juillet',
		'août',
		'septembre',
		'octobre',
		'novembre',
		'décembre'
	];

	const [year, month, day] = dateString.split('-').map(Number);

	const monthInFrench = monthsInFrench[month - 1];

	return `${day === 1 ? '1er' : day} ${monthInFrench} ${year}`;
};

export const buildSearchQuery = (str: string) => {
	return str
		.split(' ')
		.filter(w => w.trim().length > 0)
		.map(word => `${word}:*`)
		.join('&');
};

export const normalizeString = (str: string): string => {
	return str
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '') // strip accents
		.replace(/[^\w\sÀ-ÿ\u0152\u0153'"]/gi, '') // allow œ/Œ; remove other special characters except letters, numbers, spaces, apostrophes, and quotes
		.trim();
};

export const toHtmlIdSlug = (str: string): string => {
	return str
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
};

export const RIGHT_OPTIONS_BUTTON_ID_PREFIX = 'button-options-access-right-';

export const getRightOptionsIds = (right: {
	id: number;
	user: { firstName: string | null; lastName: string | null } | null;
	user_email: string | null;
	user_email_invite: string | null;
}) => {
	const userFullName = right.user
		? `${right.user.firstName} ${right.user.lastName}`
		: (right.user_email ?? right.user_email_invite ?? '');
	const idSuffix = `${toHtmlIdSlug(userFullName)}-${right.id}`;

	return {
		userFullName,
		idSuffix,
		optionsButtonId: `${RIGHT_OPTIONS_BUTTON_ID_PREFIX}${idSuffix}`,
		optionsMenuId: `option-menu-access-right-${idSuffix}`
	};
};

export const alternativeString = (str: string): string => {
	return str.replace(/œ/g, 'oe').replace(/Œ/g, 'Oe');
};

export const capitalizeFirstLetter = (str: string): string => {
	if (!str) return str;
	return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

export const createFilterOptionsWithArgument =
	(includeCreateOption: boolean) =>
	(
		options: { label: string; value?: number }[],
		state: { inputValue: string }
	) =>
		autocompleteFilterOptions(options, state, includeCreateOption);

export const autocompleteFilterOptions = (
	options: { label: string; value?: number }[],
	{ inputValue }: { inputValue: string },
	includeCreateOption: boolean = false
) => {
	const filteredOptions = matchSorter(options, inputValue.trim(), {
		keys: [item => item.label],
		threshold: matchSorter.rankings.CONTAINS
	}).slice(0, 4);

	if (includeCreateOption) {
		return [
			...filteredOptions,
			{ label: 'Créer une nouvelle organisation', value: -1 }
		];
	}

	return filteredOptions;
};

export const getDatesByShortCut = (shortcutDateSelected: string) => {
	const now = new Date();
	let newStartDate: Date;
	let newEndDate: Date = new Date();

	switch (shortcutDateSelected) {
		case 'one-year':
			newStartDate = new Date(
				now.getFullYear() - 1,
				now.getMonth(),
				now.getDate() + 2
			);
			break;
		case 'one-month':
			newStartDate = new Date(
				now.getFullYear(),
				now.getMonth() - 1,
				now.getDate() + 2
			);
			break;
		case 'one-week':
			newStartDate = new Date(
				now.getFullYear(),
				now.getMonth(),
				now.getDate() - 5
			);
			break;
		default:
			newStartDate = new Date();
	}

	return {
		startDate: newStartDate.toISOString().split('T')[0],
		endDate: newEndDate.toISOString().split('T')[0]
	};
};

export const calculateBucketsAverage = (
	buckets: any[],
	marks: Record<string, number>
) => {
	const count = buckets.reduce((sum, sb) => sum + sb.doc_count, 0);
	const average =
		buckets.reduce((sum, sb) => {
			const [, , intention] = sb.key.split('#');
			return sum + (marks[intention] || 0) * sb.doc_count;
		}, 0) / count;
	return { count, average: isNaN(average) ? 0 : average };
};

export const getReadableValue = (value: number) => {
	const readableValue = (Math.round(value * 10) / 10)
		.toString()
		.replace('.', ',');
	return readableValue.includes(',') ? readableValue : `${readableValue},0`;
};

export const getPercentageFromValue = (value: number) => {
	return getReadableValue(value * 10);
};

export const getDiffDaysBetweenTwoDates = (
	startDate: string,
	endDate: string
) => {
	var date1 = new Date(startDate);
	var date2 = new Date(endDate);
	var diff = Math.abs(date1.getTime() - date2.getTime());
	return Math.ceil(diff / (1000 * 3600 * 24));
};

export const getCalendarInterval = (nbDays: number) => {
	if (nbDays <= 31) return 'day';
	if (nbDays <= 62) return 'week';

	return 'month';
};

export const getCalendarFormat = (nbDays: number) => {
	if (nbDays <= 62) return 'd MMM y';

	return 'MMM y';
};

export const translateMonthToFrench = (dateStr: string) => {
	const monthLookup = {
		Jan: 'Jan',
		Feb: 'Fév',
		Mar: 'Mar',
		Apr: 'Avr',
		May: 'Mai',
		Jun: 'Juin',
		Jul: 'Juil',
		Aug: 'Août',
		Sep: 'Sep',
		Oct: 'Oct',
		Nov: 'Nov',
		Dec: 'Déc'
	};

	let day = '';
	let monthAbbreviation = '';
	let year = '';

	const parts = dateStr.split(' ');
	if (parts.length === 3) {
		day = parts[0] + ' ';
		monthAbbreviation = parts[1];
		year = parts[2];
	} else if (parts.length === 2) {
		monthAbbreviation = parts[0];
		year = parts[1];
	} else {
		return dateStr;
	}

	const translatedMonth =
		monthLookup[monthAbbreviation as keyof typeof monthLookup];

	if (!translatedMonth) return dateStr;

	return `${day}${translatedMonth} ${year}`;
};

export const getColorFromIntention = (intention: AnswerIntention) => {
	switch (intention) {
		case 'bad':
			return 'error';
		case 'medium':
			return 'new';
		case 'good':
			return 'success';
	}

	return 'info';
};

export const getHexaColorFromIntentionText = (intention: string) => {
	switch (intention) {
		case 'Pas bien':
		case 'Non':
			return '#ce0500';
		case 'Moyen':
			return '#716043';
		case 'Pas de réponse':
			return '#929292';
		case 'Très bien':
		case 'Oui':
			return '#18753c';
	}

	return '#0063cb';
};

export const formatNumberWithSpaces = (number: number): string => {
	let numStr = number.toString();

	return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

export const betaTestXwikiIds: number[] = [
	2404, 786, 812, 2542, 2672, 2674, 2675, 2737, 2802, 2904, 2939, 2980, 2982,
	2983, 2984, 2985, 2986, 3002, 3004, 3005, 3035, 3038, 3074, 3075, 3076, 3077,
	3078, 3079, 3080, 3081, 3082, 3083, 3084, 3085, 3086, 3087, 3088, 3089, 3090,
	3091, 3092, 3093, 3094, 3095, 3096, 3097, 3098, 3099, 3100, 3412, 3442, 3535,
	3671, 3733, 3865, 3426, 3427, 3428, 3429, 860, 863, 864, 867, 3378, 3720
];

export const oldFormFieldCodes = ['difficulties', 'easy'];

export const newFormFieldCodes = [
	'contact_tried',
	'contact_reached',
	'contact_satisfaction'
];

export const getKeysFromArrayOfObjects = (arrayOfObjects: any[]): string[] => {
	return arrayOfObjects.reduce((acc, obj) => {
		Object.keys(obj).forEach(key => {
			if (!acc.includes(key)) {
				acc.push(key);
			}
		});
		return acc;
	}, []);
};

export const actionMapping: Record<string, TypeAction> = {
	'product.getList': TypeAction.services_list_view,
	'product.create': TypeAction.service_create,
	'product.update': TypeAction.service_update,
	'accessRight.create': TypeAction.service_invite,
	'accessRight.update': TypeAction.service_uninvite,
	'product.archive': TypeAction.service_archive,
	'product.restore': TypeAction.service_restore,
	'review.getList': TypeAction.service_reviews_view,
	'button.getList': TypeAction.service_buttons_list_view,
	'entity.getList': TypeAction.organisations_list_view,
	'entity.create': TypeAction.organisation_create,
	'entity.update': TypeAction.organisation_update,
	'adminEntityRight.create': TypeAction.organisation_invite,
	'adminEntityRight.delete': TypeAction.organisation_uninvite,
	'button.create': TypeAction.service_button_create,
	'button.update': TypeAction.service_button_update,
	'button.delete': TypeAction.service_button_delete,
	'apiKey.create': TypeAction.service_apikeys_create,
	'apiKey.delete': TypeAction.service_apikeys_delete,
	'userEvent.getList': TypeAction.service_logs_view,
	'formConfig.create': TypeAction.form_config_create,
	'form.create': TypeAction.service_form_create,
	'form.update': TypeAction.service_form_edit,
	'form.delete': TypeAction.service_form_delete,
	'form.setVisibility': TypeAction.service_form_stats_visibility_update
};

const escapeHtmlValue = (value: unknown): string => {
	if (value === null || value === undefined) return '';
	return String(value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
};

export const handleActionTypeDisplay = (
	action: TypeAction,
	metadata: JsonValue,
	productTitle: string
) => {
	if (!metadata) return '';

	// Défensif : certains events (ex. anciens events DN) peuvent avoir un metadata
	// « à plat » sans clé `json`. On évite alors que l'accès `metadata.json.x` ne fasse
	// planter tout l'historique — on retombe sur un objet vide.
	const rawMetadata = metadata as { json?: { [key: string]: any } };
	const metadataTyped = { json: rawMetadata.json ?? {} };
	const e = escapeHtmlValue;
	const userEmail = () =>
		e(
			metadataTyped.json.user_email !== null
				? metadataTyped.json.user_email
				: metadataTyped.json.user_email_invite
		);

	switch (action) {
		case TypeAction.service_create:
			return `Création du service numérique <strong>${e(
				productTitle
			)}</strong>`;
		case TypeAction.service_update:
			return `Modification sur le service numérique`;
		case TypeAction.service_archive:
			return `Archivage du service numérique`;
		case TypeAction.service_restore:
			return `Restauration du service numérique`;
		case TypeAction.service_invite:
			return `Invitation de l'utilisateur <strong>${userEmail()}</strong> au service numérique en tant <strong>${
				metadataTyped.json.status === 'carrier_admin'
					? "qu'utilisateur"
					: "qu'administrateur"
			}</strong>`;
		case TypeAction.service_uninvite:
			return `Suppression des droits <strong>${
				metadataTyped.json.status === 'carrier_admin'
					? "d'utilisateur"
					: "d'administrateur"
			}</strong> pour <strong>${userEmail()}</strong> sur le service numérique`;
		case TypeAction.organisation_create:
			return `Création de l'organisation <strong>${e(
				metadataTyped.json.entity_name
			)}</strong>`;
		case TypeAction.organisation_update:
			return `Modification sur l'organisation du service`;
		case TypeAction.organisation_invite:
			return `Invitation de l'utilisateur <strong>${userEmail()}</strong> à l'organisation`;
		case TypeAction.organisation_uninvite:
			return `Retrait de l'utilisateur <strong>${userEmail()}</strong> de l'organisation <strong>${e(
				metadataTyped.json.entity_name
			)}</strong>`;
		case TypeAction.service_button_create:
			return `Création du lien d'intégration <strong>${e(
				metadataTyped.json.title
			)}</strong>`;
		case TypeAction.service_button_update:
			return `Modification du lien d'intégration <strong>${e(
				metadataTyped.json.title
			)}</strong>`;
		case TypeAction.service_button_delete:
			return `Fermeture du lien d'intégration <strong>${e(
				metadataTyped.json.title
			)}</strong>`;
		case TypeAction.service_apikeys_create:
			return `Création d'une clé API`;
		case TypeAction.service_apikeys_delete:
			return `Suppression d'une clé API`;
		case TypeAction.form_config_create:
			return `Mise en place du formulaire version ${e(
				metadataTyped.json.version
			)}`;
		case TypeAction.service_form_create:
			return `Création du formulaire <strong>${e(
				metadataTyped.json.title
			)}</strong>`;
		case TypeAction.service_form_edit:
			return `Modification du formulaire <strong>${e(
				metadataTyped.json.form?.title
			)}</strong>`;
		case TypeAction.service_form_delete:
			return `Fermeture du formulaire <strong>${e(
				metadataTyped.json.form?.title
			)}</strong>`;
		case TypeAction.service_form_stats_visibility_update:
			return metadataTyped.json.isPublic
				? `Publication des statistiques du formulaire <strong>#${e(
						metadataTyped.json.form_id
					)}</strong>`
				: `Passage en privé des statistiques du formulaire <strong>#${e(
						metadataTyped.json.form_id
					)}</strong>`;
	}
};

export const filtersLabel = [
	{ value: 'service_update', label: 'Modification du service' },
	{ value: 'service_archive', label: 'Archivage du service' },
	{ value: 'service_restore', label: 'Restauration du service' },
	{ value: 'service_invite', label: "Invitation d'utilisateur au service" },
	{ value: 'service_uninvite', label: "Retrait d'utilisateur du service" },
	{ value: 'organisation_update', label: "Modification sur l'organisation" },
	{
		value: 'organisation_invite',
		label: "Invitation d'utilisateur dans une organisation"
	},
	{
		value: 'organisation_uninvite',
		label: "Retrait d'utilisateur d'une organisation"
	},
	{ value: 'service_button_create', label: "Création d'un lien d'intégration" },
	{
		value: 'service_button_update',
		label: "Modification d'un lien d'intégration"
	},
	{
		value: 'service_button_delete',
		label: "Suppression d'un lien d'intégration"
	},
	{ value: 'service_apikeys_create', label: "Création d'une clé API" },
	{ value: 'service_apikeys_delete', label: "Suppression d'une clé API" },
	{ value: 'form_config_create', label: 'Modification du formulaire' },
	{ value: 'service_form_create', label: 'Création d’un formulaire' },
	{ value: 'service_form_edit', label: 'Modification d’un formulaire' },
	{ value: 'service_form_delete', label: 'Suppression d’un formulaire' },
	{
		value: 'service_form_stats_visibility_update',
		label: 'Modification de la visibilité des statistiques'
	}
];

export const getHelperFromFormConfig = (
	formConfig?: FormConfigWithChildren
): FormConfigHelper => {
	return {
		displays:
			formConfig?.form_config_displays.map(fcd => ({
				hidden: fcd.hidden,
				parent_id: fcd.parent_id,
				kind: fcd.kind
			})) || [],
		labels:
			formConfig?.form_config_labels.map(fcl => ({
				label: fcl.label,
				parent_id: fcl.parent_id,
				kind: fcl.kind
			})) || []
	};
};

type FormStep =
	FormWithElements['form_template']['form_template_steps'][number];

export const getContactStepState = (
	step: FormStep,
	steps: FormStep[],
	configHelper: FormConfigHelper
): 'hidden' | 'conditional' | null => {
	const consentBlock = steps
		.flatMap(s => s.form_template_blocks)
		.find(block => block.type_bloc === 'consent');
	const isContactStep = step.form_template_blocks.some(
		block => block.field_code === 'contact_email'
	);
	if (!consentBlock || !isContactStep) return null;

	const display = configHelper.displays.find(
		d => d.kind === 'block' && d.parent_id === consentBlock.id
	);
	const isConsentHidden = display
		? display.hidden
		: consentBlock.isHiddenByDefault;
	return isConsentHidden ? 'hidden' : 'conditional';
};

export const getFormConfigurationTitle = (
	formTitle: string,
	stepTitle?: string
) =>
	[
		`Configuration du formulaire ${formTitle}`,
		stepTitle && `étape ${stepTitle}`
	]
		.filter(Boolean)
		.join(' | ');

export const getOnboardingHeadTitle = (
	title: string,
	steps: { slug: string }[],
	stepSlug: string
) => {
	const stepIndex = steps.findIndex(step => step.slug === stepSlug);
	return stepIndex === -1
		? title
		: `${title} | Étape ${stepIndex + 1} sur ${steps.length}`;
};

export const getHasConfigChanged = (
	firstConfig: FormConfigHelper,
	secondConfig: FormConfigHelper
) => {
	return (
		JSON.stringify({
			displays: firstConfig.displays.sort((a, b) => a.parent_id - b.parent_id),
			labels: firstConfig.labels.sort((a, b) => a.parent_id - b.parent_id)
		}) !==
		JSON.stringify({
			displays: secondConfig.displays.sort((a, b) => a.parent_id - b.parent_id),
			labels: secondConfig.labels.sort((a, b) => a.parent_id - b.parent_id)
		})
	);
};

const HTML_ENTITIES: Record<string, string> = {
	'&nbsp;': ' ',
	'&lt;': '<',
	'&gt;': '>',
	'&amp;': '&',
	'&quot;': '"',
	'&#39;': "'"
};

export const normalizeHtml = (html: string): string => {
	return html
		.replace(/<\/?[^>]+(>|$)/g, '')
		.replace(/\s+/g, ' ')
		.replace(
			/&nbsp;|&lt;|&gt;|&amp;|&quot;|&#39;/g,
			entity => HTML_ENTITIES[entity]
		)
		.trim();
};

export const parseBoldLabel = (text: string): ReactNode => {
	const parts = text.split(/\*([^*]+)\*/g);
	return React.createElement(
		'span',
		null,
		...parts.map((part, i) =>
			i % 2 === 1 ? React.createElement('b', { key: i }, part) : part
		)
	);
};

export const shouldSendEmailsAboutDeletion = (
	isCurrentDeleted?: boolean | null,
	isUpdatedDeleted?: boolean | null,
	isParentDeleted?: boolean | null
): boolean => {
	return !isCurrentDeleted && !!isUpdatedDeleted && !isParentDeleted;
};

export const getDateWhereFromUTCRange = (
	start_date?: string,
	end_date?: string
) => {
	const tz = 'Europe/Paris';
	const range: Prisma.DateTimeFilter = {};

	if (start_date) {
		range.gte = toZonedTime(`${start_date}T00:00:00`, tz);
	}

	if (end_date) {
		const endDateParisMidnight = addDays(new Date(`${end_date}T00:00:00`), 1);
		range.lt = endDateParisMidnight;
	}

	return range;
};

export const getValidTabSlug = (tab: string | undefined): TabsSlug => {
	if (!tab) return 'dashboard';
	switch (tab) {
		case 'dashboard':
		case 'reviews':
		case 'stats':
		case 'settings':
		case 'links':
			return tab;
		default:
			return 'dashboard';
	}
};

export function computeItemFraction(
	progress: number,
	idx: number,
	total: number
) {
	if (total <= 0) return 0;
	const start = (idx / total) * 100;
	const range = 100 / total;
	const raw = (progress - start) / range;
	return Math.max(0, Math.min(1, raw));
}

export const getSafeCallbackUrl = (rawCallback: unknown): string => {
	const defaultUrl = '/administration/dashboard/products';
	if (typeof rawCallback !== 'string') {
		return defaultUrl;
	}
	// Only allow same-origin relative paths; reject protocol-relative and absolute URLs.
	if (!rawCallback.startsWith('/')) {
		return defaultUrl;
	}
	if (rawCallback.startsWith('//')) {
		return defaultUrl;
	}
	if (/[\x00-\x1f\x7f\\]/.test(rawCallback)) {
		return defaultUrl;
	}
	const base = 'http://localhost';
	try {
		const url = new URL(rawCallback, base);
		if (url.origin !== base || url.pathname.startsWith('//')) {
			return defaultUrl;
		}
		return `${url.pathname}${url.search}${url.hash}`;
	} catch {
		return defaultUrl;
	}
};

export const getButtonCode = ({
	buttonStyle,
	button,
	formTemplateButton,
	theme
}: ButtonCopyInstructionsPanelProps & { theme: 'clair' | 'sombre' }) => {
	if (!button) return '';
	const variantImageUrl = formTemplateButton?.variants.find(
		v =>
			v.style === buttonStyle &&
			(v.theme === (theme === 'clair' ? 'light' : 'dark') || v.theme === null)
	)?.image_url;

	const buttonLabel = formTemplateButton?.label || 'Je donne mon avis';

	const isRootFormTemplate = button.form.form_template.slug === 'root';
	const reviewUrlParticle = isRootFormTemplate
		? `/${button.form.product_id}`
		: `/avis/${button.form.id}`;

	return `<a href="${process.env.NEXT_PUBLIC_FORM_APP_URL}/Demarches${reviewUrlParticle}?button=${button?.id}" target='_blank' rel="noopener noreferrer"\ntitle="Je donne mon avis - nouvelle fenêtre">\n\n<img src="${variantImageUrl}" alt="${buttonLabel}" />\n\n</a>`;
};

export const getButtonUrl = (button?: ButtonWithElements) => {
	if (!button) return '';
	const isRootFormTemplate = button.form.form_template.slug === 'root';
	const reviewUrlParticle = isRootFormTemplate
		? `/${button.form.product_id}`
		: `/avis/${button.form.id}`;

	return `${process.env.NEXT_PUBLIC_FORM_APP_URL}/Demarches${reviewUrlParticle}?button=${button?.id}`;
};

export const getFormPreviewUrl = (
	form: { id: number; product_id: number; form_template: { slug: string } },
	formConfig?: object
) => {
	const path =
		form.form_template.slug === 'root'
			? `/${form.product_id}?preview=true&form=${form.id}`
			: `/avis/${form.id}?preview=true`;
	const configParam = formConfig
		? `&formConfig=${encodeURIComponent(JSON.stringify(formConfig))}`
		: '';

	return `${process.env.NEXT_PUBLIC_FORM_APP_URL}/Demarches${path}${configParam}`;
};

export const getModalCode = ({
	buttonStyle,
	button,
	formTemplateButton,
	theme,
	position = 'bottom-right'
}: ButtonCopyInstructionsPanelProps & {
	theme: 'clair' | 'sombre';
	position?: 'bottom-right' | 'bottom-left';
}) => {
	if (!button) return '';
	const enTheme = theme === 'clair' ? 'light' : 'dark';
	const variantImageUrl = formTemplateButton?.variants.find(
		v => v.style === buttonStyle && (v.theme === enTheme || v.theme === null)
	)?.image_url;

	const buttonLabel = formTemplateButton?.label || 'Je donne mon avis';

	const isRootFormTemplate = button.form.form_template.slug === 'root';
	const reviewUrlParticle = isRootFormTemplate
		? `/${button.form.product_id}`
		: `/avis/${button.form.id}`;

	const formUrl = `${process.env.NEXT_PUBLIC_FORM_APP_URL}/Demarches${reviewUrlParticle}?button=${button?.id}`;
	const widgetScriptUrl = `https://jedonnemonavis.numerique.gouv.fr/static/jdma-modal-widget.js`;

	return `<script\n  src="${widgetScriptUrl}"\n  data-jdma-form-url="${formUrl}"\n  data-jdma-button-image="${variantImageUrl}"\n  data-jdma-button-label="${buttonLabel}"\n  data-jdma-position="${position}"\n  defer\n></script>`;
};

type ArchivedReviewSnapshot = {
	original_review_id: number;
	review_created_at: Date | string;
	product_id: number;
	form_id: number;
	button_id: number | null;
	requested_button_id: number | null;
	user_id: string | null;
	has_verbatim: boolean;
	answers: JsonValue;
};

export const mapArchivedReviewToReview = (
	archived: ArchivedReviewSnapshot
): ReviewPartialWithRelations => {
	const createdAt = new Date(archived.review_created_at);
	const answers = Array.isArray(archived.answers)
		? (archived.answers as unknown as ArchivedAnswerSnapshot[])
		: [];

	return {
		id: archived.original_review_id,
		created_at: createdAt,
		product_id: archived.product_id,
		form_id: archived.form_id,
		button_id: archived.button_id,
		requested_button_id: archived.requested_button_id,
		user_id: archived.user_id ?? undefined,
		has_verbatim: archived.has_verbatim,
		answers: answers.map(a => ({
			id: a.id,
			field_code: a.field_code,
			field_label: a.field_label,
			answer_text: a.answer_text,
			answer_item_id: a.answer_item_id,
			intention: a.intention ?? undefined,
			kind: a.kind,
			parent_answer_id: a.parent_answer_id ?? undefined,
			review_id: archived.original_review_id,
			review_created_at: createdAt,
			created_at: createdAt
		}))
	};
};

type DsfrApi = (node: HTMLElement) => { modal?: { conceal: () => void } };

export const closeHeaderMenuModal = (headerId: string) => {
	const modal = document.getElementById(`header-menu-modal-${headerId}`);
	const dsfr = (window as unknown as { dsfr?: DsfrApi }).dsfr;

	if (modal && typeof dsfr === 'function') dsfr(modal).modal?.conceal();
};

export const stripQueryAndHash = (path: string) => path.split(/[?#]/)[0];

export type FocusTargetDescriptor = {
	selector: string;
	label: string;
	index: number;
};

const FOCUS_LABEL_MAX_LENGTH = 200;

const getFocusLabel = (element: Element) =>
	(element.getAttribute('aria-label') || element.textContent || '')
		.trim()
		.slice(0, FOCUS_LABEL_MAX_LENGTH);

const getFocusSelector = (element: HTMLElement) => {
	if (element.id && !element.id.includes(':'))
		return `#${CSS.escape(element.id)}`;
	const tag = element.tagName.toLowerCase();
	const href = element.getAttribute('href');
	return href ? `${tag}[href="${CSS.escape(href)}"]` : tag;
};

const getFocusCandidates = (selector: string, label: string) =>
	Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
		candidate => getFocusLabel(candidate) === label
	);

export const describeFocusTarget = (
	element: Element | null
): FocusTargetDescriptor | null => {
	if (!(element instanceof HTMLElement) || element === document.body)
		return null;
	const selector = getFocusSelector(element);
	const label = getFocusLabel(element);
	const index = getFocusCandidates(selector, label).indexOf(element);
	return index === -1 ? null : { selector, label, index };
};

export const findFocusTarget = ({
	selector,
	label,
	index
}: FocusTargetDescriptor): HTMLElement | null =>
	getFocusCandidates(selector, label)[index] ?? null;

export const hasVerbatimBlock = (formTemplate: {
	form_template_steps: {
		form_template_blocks: { field_code: string | null }[];
	}[];
}): boolean =>
	formTemplate.form_template_steps
		.flatMap(step => step.form_template_blocks)
		.some(block => block.field_code === 'verbatim');
