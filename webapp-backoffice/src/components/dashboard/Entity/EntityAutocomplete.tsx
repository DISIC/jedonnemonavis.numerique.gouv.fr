import AutocompleteCreatePaper, {
	AutocompleteCreatePaperProps
} from '@/src/components/ui/AutocompleteCreatePaper';
import { Loader } from '@/src/components/ui/Loader';
import { autocompleteFilterOptions, mergeRefs } from '@/src/utils/tools';
import { fr } from '@codegouvfr/react-dsfr';
import Autocomplete from '@mui/material/Autocomplete';
import { PaperProps } from '@mui/material/Paper';
import React, { useRef, useState } from 'react';
import { tss } from 'tss-react/dsfr';

type EntityOption = { label: string; value: number };

interface Props {
	id: string;
	options: EntityOption[];
	value?: number | null;
	onChange: (entityId?: number) => void;
	onCreate?: (name: string) => void;
	inputRef?: React.Ref<HTMLInputElement>;
	errorMessage?: string;
	isLoading?: boolean;
}

const EntityAutocomplete = ({
	id,
	options,
	value,
	onChange,
	onCreate,
	inputRef,
	errorMessage,
	isLoading
}: Props) => {
	const { cx, classes } = useStyles();
	const [isOpen, setIsOpen] = useState(false);
	const [inputValue, setInputValue] = useState('');
	const createButtonRef = useRef<HTMLButtonElement>(null);
	const isCreateButtonActiveRef = useRef(false);

	const hintId = `${id}-hint`;
	const errorId = `${id}-error`;

	const selectedOption = options.find(option => option.value === value) ?? null;
	const selectedLabel = selectedOption?.label ?? '';
	const search = inputValue.trim();
	const canCreate = !!onCreate && !!search && inputValue !== selectedLabel;

	const isMovingToCreateButton = (event: React.SyntheticEvent | null) => {
		if (event) {
			const nextFocused = (event as React.FocusEvent).relatedTarget;
			isCreateButtonActiveRef.current =
				!!nextFocused && nextFocused === createButtonRef.current;
		}
		return isCreateButtonActiveRef.current;
	};

	const paperProps: AutocompleteCreatePaperProps = {
		createValue: search,
		createButtonRef,
		onCreate: canCreate
			? () => {
					setIsOpen(false);
					document.getElementById(id)?.focus();
					onCreate(search);
				}
			: undefined,
		onCreateButtonBlur: event => {
			isCreateButtonActiveRef.current = false;
			if (event.relatedTarget?.id === id) return;
			setIsOpen(false);
			setInputValue(selectedLabel);
		}
	};

	return (
		<Autocomplete
			disablePortal
			id={id}
			options={options}
			value={selectedOption}
			inputValue={inputValue}
			open={isOpen}
			loading={isLoading}
			loadingText={
				<span className={classes.loading}>
					<Loader size="sm" />
					Chargement des organisations…
				</span>
			}
			noOptionsText="Aucune organisation trouvée"
			classes={{
				listbox: classes.listbox,
				noOptions: canCreate ? fr.cx('fr-sr-only') : undefined
			}}
			filterOptions={autocompleteFilterOptions}
			isOptionEqualToValue={(option, other) => option?.value === other?.value}
			onChange={(_, option) => onChange(option?.value)}
			onInputChange={(event, newValue, reason) => {
				if (reason === 'reset' && isMovingToCreateButton(event)) return;
				setInputValue(newValue);
			}}
			onOpen={() => setIsOpen(true)}
			onClose={(event, reason) => {
				if (reason === 'blur' && isMovingToCreateButton(event)) return;
				setIsOpen(false);
			}}
			PaperComponent={AutocompleteCreatePaper}
			slotProps={{ paper: paperProps as PaperProps }}
			renderInput={params => (
				<div
					className={fr.cx(
						'fr-input-group',
						errorMessage ? 'fr-input-group--error' : undefined
					)}
				>
					<label className={fr.cx('fr-label')} htmlFor={id}>
						<span>
							Organisation <span className={classes.asterisk}>*</span>
						</span>
					</label>
					<p id={hintId} className={fr.cx('fr-hint-text', 'fr-mb-2v')}>
						Exemples : Direction Générale des Finances (DGFIP), Académie de
						Dijon. Vous pouvez rechercher avec une partie du nom seulement
					</p>
					<div
						ref={params.InputProps.ref}
						className={cx(
							classes.inputWrap,
							fr.cx('fr-input-wrap', 'fr-icon-arrow-down-s-line')
						)}
					>
						<input
							{...params.inputProps}
							ref={mergeRefs(
								(params.inputProps as { ref?: React.Ref<HTMLInputElement> })
									.ref,
								inputRef
							)}
							className={cx(
								params.inputProps.className,
								fr.cx('fr-input', errorMessage ? 'fr-input--error' : undefined)
							)}
							type="text"
							placeholder={
								onCreate
									? 'Sélectionner ou créer une organisation'
									: 'Sélectionner une organisation'
							}
							required
							aria-invalid={errorMessage ? true : undefined}
							aria-describedby={errorMessage ? `${hintId} ${errorId}` : hintId}
						/>
						<span
							className={cx(
								classes.searchIcon,
								fr.cx('fr-icon-search-line', 'fr-icon--sm')
							)}
							aria-hidden="true"
						/>
					</div>
					{errorMessage && (
						<p id={errorId} className={fr.cx('fr-error-text')}>
							{errorMessage}
						</p>
					)}
				</div>
			)}
			renderOption={({ className, ...props }, option) => (
				<li
					{...props}
					key={option.value}
					className={cx(className, classes.option)}
				>
					{option.label}
				</li>
			)}
		/>
	);
};

const useStyles = tss.withName({ EntityAutocomplete }).create({
	asterisk: {
		color: fr.colors.decisions.text.default.error.default
	},
	loading: {
		display: 'flex',
		alignItems: 'center',
		gap: fr.spacing('2v')
	},
	inputWrap: {
		'&& input': {
			paddingRight: fr.spacing('18v')
		}
	},
	searchIcon: {
		position: 'absolute',
		top: '50%',
		right: fr.spacing('10v'),
		transform: 'translateY(-50%)',
		display: 'flex',
		paddingRight: fr.spacing('2v'),
		borderRight: `1px solid ${fr.colors.decisions.border.plain.grey.default}`,
		pointerEvents: 'none'
	},
	listbox: {
		'&&&': {
			backgroundColor: 'transparent'
		}
	},
	option: {
		'&&&': {
			padding: `${fr.spacing('2v')} ${fr.spacing('4v')} !important`
		}
	}
});

export default EntityAutocomplete;
