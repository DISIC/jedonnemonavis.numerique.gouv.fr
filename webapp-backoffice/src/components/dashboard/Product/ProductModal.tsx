import { CustomModalProps } from '@/src/types/custom';
import { trpc } from '@/src/utils/trpc';
import { fr } from '@codegouvfr/react-dsfr';
import { Input } from '@codegouvfr/react-dsfr/Input';
import { useIsModalOpen } from '@codegouvfr/react-dsfr/Modal/useIsModalOpen';
import EntityAutocomplete from '@/src/components/dashboard/Entity/EntityAutocomplete';
import { Entity, Product } from '@prisma/client';
import { useRouter } from 'next/router';
import React, { useEffect, useRef } from 'react';
import {
	Controller,
	SubmitErrorHandler,
	SubmitHandler,
	useForm
} from 'react-hook-form';
import { tss } from 'tss-react/dsfr';
import { useDebounceValue } from 'usehooks-ts';

interface Props {
	modal: CustomModalProps;
	product?: Product;
	savedTitle?: string;
	onSubmit: () => void;
	onTitleChange?: (title: string) => void;
	allowCreateEntity: boolean;
	onNewEntity: (name: string) => void;
	newCreatedEntity?: Entity;
}

type FormValues = Omit<Product, 'id' | 'created_at' | 'updated_at'>;

const ENTITY_INPUT_ID = 'entity-select-autocomplete';

const FIELDS_FOCUS_ORDER: { name: keyof FormValues; selector: string }[] = [
	{ name: 'title', selector: '#product-form input[name="title"]' },
	{ name: 'entity_id', selector: `#${ENTITY_INPUT_ID}` }
];

const ProductModal = (props: Props) => {
	const {
		modal,
		product,
		savedTitle,
		onTitleChange,
		onSubmit,
		onNewEntity,
		allowCreateEntity,
		newCreatedEntity
	} = props;
	const { cx, classes } = useStyles();
	const [search, _] = React.useState<string>('');
	const [debouncedSearch] = useDebounceValue(search, 500);
	const router = useRouter();
	const modalOpen = useIsModalOpen(modal);
	const [selectedEntityValue, setSelectedEntityValue] = React.useState<
		number | undefined
	>(product ? product.entity_id : newCreatedEntity?.id);
	const [selectedTitle, setSelectedTitle] = React.useState<string | undefined>(
		''
	);

	const {
		control,
		handleSubmit,
		reset,
		formState: { errors }
	} = useForm<FormValues>({
		defaultValues: product ? product : savedTitle ? { title: savedTitle } : {}
	});

	const { data: entitiesResult, isLoading: isLoadingEntities } =
		trpc.entity.getList.useQuery(
			{
				numberPerPage: 1000,
				search: debouncedSearch
			},
			{
				enabled: modalOpen,
				initialData: { data: [], metadata: { count: 0, myEntities: [] } }
			}
		);

	const { data: entities } = entitiesResult;

	const entityOptions = entities.map(entity => ({
		label: `${entity.name} (${entity.acronym})`,
		value: entity.id
	}));

	const utils = trpc.useUtils();

	const saveProductTmp = trpc.product.create.useMutation({
		onSuccess: () => {
			utils.adminEntityRight.getUserList.invalidate();
		}
	});
	const updateProduct = trpc.product.update.useMutation({
		onSuccess: () => {
			utils.adminEntityRight.getUserList.invalidate();
		}
	});

	const onLocalSubmit: SubmitHandler<FormValues> = async data => {
		let productId;

		if (product && product.id) {
			await updateProduct.mutateAsync({
				id: product.id,
				product: {
					title: data.title,
					entity_id: data.entity_id
				}
			});
		} else {
			const savedProductResponse = await saveProductTmp.mutateAsync({
				title: data.title,
				entity_id: data.entity_id
			});
			productId = savedProductResponse.data.id;
		}

		if (productId) {
			router
				.push(`/administration/dashboard/product/${productId}/forms`)
				.then(() => {
					window.location.reload();
				});
		}

		onSubmit();
		modal.close();
	};

	const onLocalInvalid: SubmitErrorHandler<FormValues> = formErrors => {
		const firstFieldInError = FIELDS_FOCUS_ORDER.find(
			field => formErrors[field.name]
		);
		if (!firstFieldInError) return;

		setTimeout(() => {
			document.querySelector<HTMLElement>(firstFieldInError.selector)?.focus();
		}, 0);
	};

	useIsModalOpen(modal, {
		onConceal: () => {
			reset();
		}
	});

	useEffect(() => {
		if (product) {
			reset(product);
		} else {
			reset({ title: '', entity_id: undefined });
		}
	}, [product]);

	useEffect(() => {
		if (newCreatedEntity?.id) {
			setSelectedEntityValue(newCreatedEntity.id);
		}
	}, [newCreatedEntity]);

	useEffect(() => {
		setSelectedTitle(savedTitle);
	}, [modalOpen]);

	return (
		<modal.Component
			className={fr.cx(
				'fr-grid-row',
				'fr-grid-row--center',
				'fr-grid-row--gutters',
				'fr-my-0'
			)}
			concealingBackdrop={false}
			title={
				product && product.id
					? 'Modifier les informations du service numérique'
					: 'Ajouter un nouveau service numérique'
			}
			size="large"
			buttons={[
				{
					children: 'Annuler'
				},
				{
					doClosesModal: false,
					onClick: handleSubmit(onLocalSubmit, onLocalInvalid),
					children:
						product && product.id
							? 'Sauvegarder'
							: 'Ajouter ce service numérique'
				}
			]}
		>
			<p className={fr.cx('fr-hint-text')}>
				Les champs marqués d&apos;un{' '}
				<span className={cx(classes.asterisk)}>*</span> sont obligatoires
			</p>
			<form id="product-form">
				<div className={fr.cx('fr-input-group')}>
					<Controller
						control={control}
						name="title"
						rules={{ required: 'Ce champ est obligatoire' }}
						render={({ field: { onChange, value, name } }) => {
							useEffect(() => {
								if (selectedTitle) {
									onChange(selectedTitle);
								}
							}, [selectedTitle]);
							return (
								<Input
									label={
										<p className={fr.cx('fr-mb-0')}>
											Nom du service numérique{' '}
											<span className={cx(classes.asterisk)}>*</span>
										</p>
									}
									nativeInputProps={{
										onChange: e => {
											onChange(e);
											if (onTitleChange) onTitleChange(e.target.value);
										},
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
				{!isLoadingEntities && entityOptions.length > 0 && (
					<Controller
						name="entity_id"
						control={control}
						rules={{ required: 'Ce champ est obligatoire' }}
						render={({ field: { onChange, name } }) => {
							useEffect(() => {
								onChange(selectedEntityValue);
							}, [selectedEntityValue]);
							return (
								<EntityAutocomplete
									id={ENTITY_INPUT_ID}
									options={entityOptions}
									value={selectedEntityValue}
									onChange={setSelectedEntityValue}
									onCreate={allowCreateEntity ? onNewEntity : undefined}
									errorMessage={errors[name]?.message}
								/>
							);
						}}
					/>
				)}
			</form>
		</modal.Component>
	);
};

const useStyles = tss.withName({ ProductModal }).create(() => ({
	asterisk: {
		color: fr.colors.decisions.text.default.error.default
	}
}));
export default ProductModal;
