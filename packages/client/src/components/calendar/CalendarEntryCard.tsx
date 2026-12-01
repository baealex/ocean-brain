import { Link } from '@tanstack/react-router';
import classNames from 'classnames';

import { Text } from '~/components/ui';
import { NOTE_ROUTE } from '~/modules/url';

interface CalendarEntryCardProps {
    params: { id: string };
    toneClassName?: string;
    header?: React.ReactNode;
    title: React.ReactNode;
    time?: string;
    meta?: React.ReactNode;
    titleClassName?: string;
    isCompleted?: boolean;
}

export const CalendarEntryCard = ({
    params,
    toneClassName = '',
    header,
    title,
    time,
    meta,
    titleClassName = '',
    isCompleted = false,
}: CalendarEntryCardProps) => {
    return (
        <Link to={NOTE_ROUTE} params={params} className="focus-ring-soft group block rounded-md outline-none">
            <div
                className={classNames(
                    'grid min-h-12 items-start gap-x-3 rounded-md px-1 py-3 transition-colors group-hover:bg-hover-subtle',
                    time ? 'grid-cols-[3rem_minmax(0,1fr)]' : 'grid-cols-1',
                    toneClassName,
                )}
            >
                {time ? <span className="text-[13px] leading-5 text-fg-tertiary tabular-nums">{time}</span> : null}
                <div className="min-w-0">
                    <div className="flex min-w-0 items-start gap-2">
                        <span className="flex h-5 shrink-0 items-center">
                            {header ?? <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-primary" />}
                        </span>
                        <Text
                            as="div"
                            variant="meta"
                            tone={isCompleted ? 'tertiary' : 'default'}
                            className={classNames('line-clamp-2 min-w-0', titleClassName)}
                        >
                            {title}
                        </Text>
                    </div>
                    {meta ? (
                        <Text as="div" variant="label" tone="tertiary" className="mt-1 pl-3.5">
                            {meta}
                        </Text>
                    ) : null}
                </div>
            </div>
        </Link>
    );
};
