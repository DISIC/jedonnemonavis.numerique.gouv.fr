import { fr } from '@codegouvfr/react-dsfr';
import Paper, { PaperProps } from '@mui/material/Paper';
import React, { forwardRef, type Ref } from 'react';
import { tss } from 'tss-react/dsfr';

export type AutocompleteCreatePaperProps = PaperProps & {
	onCreate?: () => void;
	createValue?: string;
	createButtonRef?: Ref<HTMLButtonElement>;
	onCreateButtonBlur?: (e: React.FocusEvent<HTMLButtonElement>) => void;
};

const AutocompleteCreatePaper = forwardRef<
	HTMLDivElement,
	AutocompleteCreatePaperProps
>(
	(
		{
			children,
			className,
			onCreate,
			createValue,
			createButtonRef,
			onCreateButtonBlur,
			...rest
		},
		ref
	) => {
		const { classes, cx } = useStyles();

		return (
			<Paper ref={ref} className={cx(className, classes.paper)} {...rest}>
				{children}
				{onCreate && (
					<button
						ref={createButtonRef}
						type="button"
						aria-haspopup="dialog"
						className={classes.button}
						onMouseDown={e => e.preventDefault()}
						onClick={onCreate}
						onBlur={onCreateButtonBlur}
					>
						<span
							className={cx(
								classes.icon,
								fr.cx('fr-icon-add-line', 'fr-icon--sm', 'fr-mr-2v')
							)}
							aria-hidden="true"
						/>
						<span>
							<span className={classes.action}>Créer</span> “{createValue}”
						</span>
					</button>
				)}
			</Paper>
		);
	}
);

AutocompleteCreatePaper.displayName = 'AutocompleteCreatePaper';

const useStyles = tss.withName({ AutocompleteCreatePaper }).create({
	paper: {
		'&&': {
			backgroundColor: fr.colors.decisions.background.overlap.grey.default,
			backgroundImage: 'none'
		}
	},
	button: {
		width: '100%',
		display: 'flex',
		alignItems: 'center',
		padding: `${fr.spacing('2v')} ${fr.spacing('4v')}`,
		textAlign: 'left',
		overflowWrap: 'anywhere',
		color: fr.colors.decisions.text.default.grey.default,
		'&:focus-visible': {
			outline: '2px solid #0a76f6',
			outlineOffset: '-2px'
		}
	},
	icon: {
		flexShrink: 0,
		color: fr.colors.decisions.text.actionHigh.blueFrance.default
	},
	action: {
		fontWeight: 500,
		color: fr.colors.decisions.text.actionHigh.blueFrance.default
	}
});

export default AutocompleteCreatePaper;
