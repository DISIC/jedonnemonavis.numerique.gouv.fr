import EntityAutocomplete from '@/src/components/dashboard/Entity/EntityAutocomplete';
import EntityModal from '@/src/components/dashboard/Entity/EntityModal';
import { useOnboarding } from '@/src/contexts/OnboardingContext';
import OnboardingLayout from '@/src/layouts/Onboarding/OnboardingLayout';
import { getOnboardingHeadTitle } from '@/src/utils/tools';
import { trpc } from '@/src/utils/trpc';
import { fr } from '@codegouvfr/react-dsfr';
import Input from '@codegouvfr/react-dsfr/Input';
import { createModal } from '@codegouvfr/react-dsfr/Modal';
import { Entity, Product } from '@prisma/client';
import { useMemo, useState } from 'react';
import { Controller, SubmitHandler, useForm } from 'react-hook-form';
import { tss } from 'tss-react/dsfr';
import { useDebounceValue } from 'usehooks-ts';

type FormValues = Omit<Product, 'id' | 'created_at' | 'updated_at'>;

const entity_modal = createModal({
	id: 'entity-modal',
	isOpenedByDefault: false
});

const NewProduct = () => {
	const { cx, classes } = useStyles();
	const {
		createdProduct,
		updateCreatedProduct,
		hasCreatedProduct,
		steps,
		updateSteps
	} = useOnboarding();

	const [search, _] = useState<string>('');
	const [debouncedSearch] = useDebounceValue(search, 500);
	const [newEntityName, setNewEntityName] = useState<string>();

	const isEditingStep = useMemo(
		() => steps.find(step => step.slug === 'product')?.isEditing,
		[steps]
	);

	const shouldShowStepper = hasCreatedProduct && !isEditingStep;

	const {
		control,
		handleSubmit,
		setValue,
		formState: { errors }
	} = useForm<FormValues>({
		defaultValues: createdProduct ? { ...createdProduct } : {}
	});

	const {
		data: entitiesResult,
		isFetching: isLoadingEntities,
		refetch: refetchEntities
	} = trpc.entity.getList.useQuery(
		{
			numberPerPage: 1000,
			search: debouncedSearch
		},
		{
			initialData: { data: [], metadata: { count: 0, myEntities: [] } }
		}
	);

	const { data: entities } = entitiesResult;

	const entityOptions = entities.map(entity => ({
		label: `${entity.name} (${entity.acronym})`,
		value: entity.id
	}));

	const utils = trpc.useUtils();

	const createProduct = trpc.product.create.useMutation({
		onSuccess: () => {
			utils.adminEntityRight.getUserList.invalidate();
			window._mtm?.push({
				event: 'matomo_event',
				container_type: 'backoffice',
				service_id: createdProduct?.id || 0,
				form_id: 0,
				template_slug: '',
				category: 'service',
				action: 'new_service_create'
			});
		}
	});

	const updateProduct = trpc.product.update.useMutation({
		onSuccess: () => {
			utils.adminEntityRight.getUserList.invalidate();
			window._mtm?.push({
				event: 'matomo_event',
				container_type: 'backoffice',
				service_id: createdProduct?.id || 0,
				form_id: 0,
				template_slug: '',
				category: 'service',
				action: 'service_modify'
			});
		}
	});

	const onNewEntitySubmit = async (newEntity?: Entity) => {
		if (!newEntity) return;
		await refetchEntities();
		setValue('entity_id', newEntity.id, { shouldValidate: true });
		setNewEntityName(undefined);
		entity_modal.close();
	};

	const onLocalSubmit: SubmitHandler<FormValues> = async data => {
		const tmpProductFormData = {
			title: data.title,
			entity_id: data.entity_id
		};
		let tmpProduct: Product;

		if (isEditingStep && createdProduct) {
			tmpProduct = await updateProduct
				.mutateAsync({
					id: createdProduct.id,
					product: tmpProductFormData
				})
				.then(res => res.data);
		} else {
			tmpProduct = await createProduct
				.mutateAsync({
					...tmpProductFormData
				})
				.then(res => res.data);
		}

		updateSteps(
			steps.map(step =>
				step.slug === 'product' ? { ...step, isEditing: false } : step
			)
		);

		updateCreatedProduct(tmpProduct);
	};

	const pageTitle = isEditingStep
		? 'Modifier un service numérique'
		: shouldShowStepper
			? 'Étapier parcours de création'
			: 'Ajouter un service numérique';

	return (
		<OnboardingLayout
			title={pageTitle}
			headTitle={
				shouldShowStepper
					? undefined
					: getOnboardingHeadTitle(pageTitle, steps, 'product')
			}
			onConfirm={handleSubmit(onLocalSubmit)}
			isStepperLayout={shouldShowStepper}
			isCancelable={!shouldShowStepper}
			confirmText={isEditingStep ? 'Enregistrer et continuer' : 'Continuer'}
			onCancel={
				isEditingStep
					? () =>
							updateSteps(
								steps.map(step =>
									step.slug === 'product' ? { ...step, isEditing: false } : step
								)
							)
					: undefined
			}
		>
			<EntityModal
				modal={entity_modal}
				defaultName={newEntityName}
				onSubmit={newEntity => onNewEntitySubmit(newEntity)}
			/>
			<form id="product-form">
				<div className={fr.cx('fr-input-group')}>
					<Controller
						control={control}
						name="title"
						rules={{ required: 'Ce champ est obligatoire' }}
						render={({ field: { onChange, value, name, ref } }) => {
							return (
								<Input
									label={
										<p className={fr.cx('fr-mb-0')}>
											Nom du service numérique{' '}
											<span className={cx(classes.asterisk)}>*</span>
										</p>
									}
									hintText={
										<>
											<span className={fr.cx('fr-hint-text')}>
												Visible uniquement par vous et les autres membres de
												l’équipe. <br />
												Exemples : Demande de logement social, Service public.fr
											</span>
										</>
									}
									nativeInputProps={{
										ref,
										onChange,
										value,
										name,
										required: true
									}}
									state={errors[name] ? 'error' : 'default'}
									stateRelatedMessage={errors[name]?.message}
								/>
							);
						}}
					/>
				</div>
				<Controller
					name="entity_id"
					control={control}
					rules={{ required: 'Ce champ est obligatoire' }}
					render={({ field: { onChange, value, ref } }) => (
						<EntityAutocomplete
							id="entity-select-autocomplete"
							options={entityOptions}
							value={value}
							onChange={onChange}
							onCreate={name => {
								setNewEntityName(name);
								entity_modal.open();
							}}
							inputRef={ref}
							errorMessage={errors.entity_id?.message}
							isLoading={isLoadingEntities}
						/>
					)}
				/>
			</form>
		</OnboardingLayout>
	);
};

const useStyles = tss.withName({ NewProduct }).create(() => ({
	asterisk: {
		color: fr.colors.decisions.text.default.error.default
	}
}));

export default NewProduct;
