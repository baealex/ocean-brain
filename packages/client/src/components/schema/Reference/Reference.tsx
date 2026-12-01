import type { CustomInlineContentConfig, StyleSchema } from '@blocknote/core';
import { createReactInlineContentSpec, type ReactCustomInlineContentRenderProps } from '@blocknote/react';
import { useNavigate } from '@tanstack/react-router';
import type { KeyboardEvent, MouseEvent } from 'react';

import * as Icon from '~/components/icon';
import { NOTE_ROUTE } from '~/modules/url';

const referenceClassName =
    'focus-ring-soft inline-flex cursor-pointer items-baseline gap-1 rounded-[6px] px-0.5 font-medium text-accent-primary underline decoration-accent-primary/30 decoration-1 underline-offset-[3px] transition-colors hover:bg-accent-soft-primary hover:decoration-accent-primary';

const referenceConfig = {
    type: 'reference',
    propSchema: {
        id: { default: '' },
        title: { default: 'Unknown' },
    },
    content: 'none',
} satisfies CustomInlineContentConfig;

type ReferenceRenderProps = ReactCustomInlineContentRenderProps<typeof referenceConfig, StyleSchema>;

function ReferenceContent(props: ReferenceRenderProps) {
    const navigate = useNavigate();

    const navigateToReference = () => {
        props.editor.blur();
        void navigate({
            to: NOTE_ROUTE,
            params: { id: props.inlineContent.props.id },
        });
    };

    const stopEditorInteraction = (event: MouseEvent | KeyboardEvent) => {
        event.preventDefault();
        event.stopPropagation();
    };

    return (
        <span
            role="link"
            tabIndex={0}
            contentEditable={false}
            className={referenceClassName}
            onMouseDown={stopEditorInteraction}
            onClick={(event) => {
                stopEditorInteraction(event);
                navigateToReference();
            }}
            onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') {
                    return;
                }

                stopEditorInteraction(event);
                navigateToReference();
            }}
        >
            <Icon.FileNote aria-hidden="true" className="size-3.5 shrink-0 self-center" />
            <span>{props.inlineContent.props.title}</span>
        </span>
    );
}

const Reference = createReactInlineContentSpec(referenceConfig, { render: (props) => <ReferenceContent {...props} /> });

export default Reference;
