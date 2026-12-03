import { hasAnyFilterChanged, useFilters } from '@/src/contexts/FiltersContext';
import { ReviewFiltersType } from '@/src/types/custom';
import { trpc } from '@/src/utils/trpc';
import { FormWithElements } from '@/src/types/prismaTypesExtended';
import {
	getFilterableBlocks,
	renderFilterFieldLabel
} from '@/src/utils/export';
import Tag from '@codegouvfr/react-dsfr/Tag';
import { Button } from '@prisma/client';
import { tss } from 'tss-react/dsfr';

interface Props {
	buttons: Button[];
	form: FormWithElements;
	isGlobalAdmin?: boolean;
}

const ReviewFilterTags = (props: Props) => {
	const { buttons, form, isGlobalAdmin } = props;
	const { filters, updateFilters } = useFilters();
	const { cx, classes } = useStyles();

	const { data: catalogueData } = trpc.classification.getCatalogue.useQuery();
	const classLabelByCode = new Map(
		(catalogueData?.data ?? []).map(c => [c.code, c.label] as const)
	);

	const filterableBlocks = getFilterableBlocks(form);

	const renderTags = () => {
		const tags: JSX.Element[] = [];

		const booleanKeys: (keyof ReviewFiltersType)[] = [
			'needOtherDifficulties',
			'needOtherHelp'
		];

		booleanKeys.forEach((key, index) => {
			const filterValue = filters.productReviews.filters[key];
			if (filterValue === true) {
				const label =
					key === 'needVerbatim'
						? 'Réponses avec commentaire uniquement'
						: key === 'needOtherDifficulties'
							? 'Autres difficultés'
							: 'Autre aide';

				tags.push(
					<Tag
						key={`bool-${index}`}
						title={`Retirer le filtre : ${label}`}
						dismissible
						small
						className={cx(classes.tagFilter)}
						nativeButtonProps={{
							onClick: () => {
								const nextFilters: typeof filters = {
									...filters,
									productReviews: {
										...filters.productReviews,
										filters: {
											...filters.productReviews.filters,
											[key]: false
										}
									}
								};
								updateFilters({
									...nextFilters,
									sharedFilters: {
										...nextFilters.sharedFilters,
										hasChanged: hasAnyFilterChanged(nextFilters)
									}
								});
							}
						}}
					>
						{label}
					</Tag>
				);
			}
		});

		if (isGlobalAdmin && filters.productReviews.filters.onlyDeleted) {
			tags.push(
				<Tag
					key="onlyDeleted"
					title="Retirer le filtre : Réponses supprimées"
					dismissible
					small
					className={cx(classes.tagFilter)}
					nativeButtonProps={{
						onClick: () => {
							const nextFilters: typeof filters = {
								...filters,
								productReviews: {
									...filters.productReviews,
									filters: {
										...filters.productReviews.filters,
										onlyDeleted: false
									}
								}
							};
							updateFilters({
								...nextFilters,
								sharedFilters: {
									...nextFilters.sharedFilters,
									hasChanged: hasAnyFilterChanged(nextFilters)
								}
							});
						}
					}}
				>
					Réponses supprimées
				</Tag>
			);
		}

		if (
			filters.productReviews.filters.fields &&
			filters.productReviews.filters.fields.length > 0
		) {
			filters.productReviews.filters.fields.forEach((field, fieldIndex) => {
				field.values.forEach((value, valueIndex) => {
					const labelRendered = renderFilterFieldLabel(
						field.field_code,
						value,
						filterableBlocks,
						buttons
					);

					tags.push(
						<Tag
							key={`field-${fieldIndex}-${valueIndex}`}
							title={`Retirer le filtre ${labelRendered}`}
							dismissible
							small
							className={cx(classes.tagFilter)}
							nativeButtonProps={{
								onClick: () => {
									const updatedFields =
										filters.productReviews.filters.fields?.map((f, idx) => {
											if (idx === fieldIndex) {
												return {
													...f,
													values: f.values.filter(v => v !== value)
												};
											}
											return f;
										});

									const filteredFields =
										updatedFields?.filter(f => f.values.length > 0) ?? [];

									const nextFilters: typeof filters = {
										...filters,
										productReviews: {
											...filters.productReviews,
											filters: {
												...filters.productReviews.filters,
												fields: filteredFields
											}
										}
									};
									updateFilters({
										...nextFilters,
										sharedFilters: {
											...nextFilters.sharedFilters,
											hasChanged: hasAnyFilterChanged(nextFilters)
										}
									});
								}
							}}
						>
							{labelRendered}
						</Tag>
					);
				});
			});
		}

		const selectedClasses = filters.productReviews.filters.classes ?? [];
		selectedClasses.forEach((code, idx) => {
			const label = classLabelByCode.get(code) ?? code;
			tags.push(
				<Tag
					key={`classe-${idx}`}
					title={`Retirer le filtre catégorie : ${label}`}
					dismissible
					small
					className={cx(classes.tagFilter)}
					nativeButtonProps={{
						onClick: () => {
							const nextFilters: typeof filters = {
								...filters,
								productReviews: {
									...filters.productReviews,
									filters: {
										...filters.productReviews.filters,
										classes: selectedClasses.filter(c => c !== code)
									}
								}
							};
							updateFilters({
								...nextFilters,
								sharedFilters: {
									...nextFilters.sharedFilters,
									hasChanged: hasAnyFilterChanged(nextFilters)
								}
							});
						}
					}}
				>
					Catégorie : {label}
				</Tag>
			);
		});

		return tags.length > 0 ? tags : null;
	};

	return <>{renderTags()}</>;
};

export default ReviewFilterTags;

const useStyles = tss.withName({ ReviewFilterTags }).create({
	container: {
		display: 'flex',
		flexWrap: 'wrap',
		gap: '1rem'
	},
	tagFilter: {}
});
