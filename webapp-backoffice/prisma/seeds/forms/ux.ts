import { Prisma } from '@prisma/client';

const uxItems = {
	besoins: 'Ce site répond à mes besoins',
	facilite: 'Ce site est facile à utiliser',
	organisation: 'Les informations sur ce site sont bien organisées',
	rapidite: "Je fais rapidement ce que j'ai à faire avec ce site",
	infos_utiles: 'Ce site demande seulement les informations utiles',
	prise_en_main: 'Je comprends rapidement comment utiliser ce site',
	essentiel: 'Ce site va à l’essentiel',
	guidage: "Ce site me guide dans ce que j'ai à faire",
	aide: "Il est facile de trouver de l'aide sur ce site",
	erreurs: 'Ce site me permet de corriger facilement mes erreurs',
	prochaines_etapes:
		"Ce site m'informe clairement des prochaines étapes de ma démarche",
	justification: 'Je comprends pourquoi chaque information est demandée',
	donnees: 'Je comprends comment mes données seront utilisées',
	fonctionnement: 'Ce site fonctionne correctement',
	comprehension: "Je comprends facilement ce qu'on me demande sur ce site",
	lisibilite: 'Les textes de ce site sont agréables à lire',
	mots_simples: 'Ce site utilise des mots simples',
	esthetique: 'Ce site est esthétique',
	agrement: 'Ce site est agréable',
	confiance_site: "J'ai confiance en ce site",
	confiance_infos: "J'ai confiance dans les informations fournies par ce site"
} as const;

type UxItem = keyof typeof uxItems;

type UxVariant = {
	slug: string;
	title: string;
	description: string;
	steps: { title: string; items: UxItem[] }[];
};

const shortSteps: UxItem[][] = [
	['besoins', 'facilite', 'infos_utiles'],
	['guidage', 'aide', 'erreurs'],
	[
		'fonctionnement',
		'comprehension',
		'mots_simples',
		'esthetique',
		'agrement',
		'confiance_site',
		'confiance_infos'
	]
];

const longSteps: UxItem[][] = [
	[
		'besoins',
		'facilite',
		'organisation',
		'rapidite',
		'infos_utiles',
		'prise_en_main',
		'essentiel'
	],
	[
		'guidage',
		'aide',
		'erreurs',
		'prochaines_etapes',
		'justification',
		'donnees'
	],
	[
		'fonctionnement',
		'comprehension',
		'lisibilite',
		'mots_simples',
		'esthetique',
		'agrement',
		'confiance_site',
		'confiance_infos'
	]
];

const shuffledLongSteps: UxItem[][] = [
	[
		'prise_en_main',
		'facilite',
		'essentiel',
		'besoins',
		'organisation',
		'rapidite',
		'infos_utiles'
	],
	[
		'justification',
		'erreurs',
		'prochaines_etapes',
		'aide',
		'donnees',
		'guidage'
	],
	[
		'agrement',
		'lisibilite',
		'confiance_infos',
		'mots_simples',
		'comprehension',
		'esthetique',
		'confiance_site',
		'fonctionnement'
	]
];

const singleScreen = (items: UxItem[][]) => [
	{ title: 'Votre avis', items: items.flat() }
];

const threeScreens = (items: UxItem[][]) =>
	items.map((stepItems, index) => ({
		title: `Votre avis étape ${index + 1}/${items.length}`,
		items: stepItems
	}));

const uxVariants: UxVariant[] = [
	{
		slug: 'ux-1',
		title: 'Test UX – Formulaire 1',
		description: '13 questions sur 1 écran.',
		steps: singleScreen(shortSteps)
	},
	{
		slug: 'ux-2',
		title: 'Test UX – Formulaire 2',
		description: '13 questions sur 3 écrans.',
		steps: threeScreens(shortSteps)
	},
	{
		slug: 'ux-3',
		title: 'Test UX – Formulaire 3',
		description: '21 questions sur 1 écran.',
		steps: singleScreen(longSteps)
	},
	{
		slug: 'ux-4',
		title: 'Test UX – Formulaire 4',
		description: '21 questions sur 3 écrans.',
		steps: threeScreens(longSteps)
	},
	{
		slug: 'ux-5',
		title: 'Test UX – Formulaire 5',
		description: '21 questions sur 3 écrans, dans un ordre mélangé.',
		steps: threeScreens(shuffledLongSteps)
	}
];

const createUxBlock = (
	item: UxItem,
	position: number
): Prisma.FormTemplateBlockCreateWithoutForm_template_stepInput => ({
	label: uxItems[item],
	type_bloc: 'mark_input',
	field_code: `ux_${item}`,
	downLabel: 'Pas du tout d’accord',
	upLabel: 'Tout à fait d’accord',
	content:
		'Sur une échelle de 1 à 5, 1 n’est pas du tout d’accord et 5 est tout à fait d’accord.',
	position,
	options: {
		create: ['1', '2', '3', '4', '5'].map((value, index) => ({
			label: value,
			value,
			position: index
		}))
	}
});

const toFormTemplate = (
	variant: UxVariant
): Prisma.FormTemplateCreateInput => ({
	title: variant.title,
	slug: variant.slug,
	description: variant.description,
	active: true,
	hasStepper: true,
	hasStats: false,
	isSuperAdminOnly: true,
	review_save_mode: 'each_step',
	integration_types: ['button', 'link'],
	default_integration_type: 'button',
	form_template_steps: {
		create: variant.steps.map((step, stepIndex) => ({
			title: step.title,
			position: stepIndex,
			form_template_blocks: {
				create: step.items.map(createUxBlock)
			}
		}))
	}
});

export const uxFormTemplates = uxVariants.map(toFormTemplate);
