import { forwardRef } from 'react';
import * as Icon from '~/components/icon';

export interface PaginationProps extends Omit<React.HTMLAttributes<HTMLElement>, 'onChange'> {
    variant?: 'default' | 'raised';
    page: number;
    last: number;
    onChange: (page: number) => void;
}

const Pagination = forwardRef<HTMLElement, PaginationProps>(
    ({ page: pageProp, last: lastProp, onChange, variant = 'default', className = '', ...props }, ref) => {
        const page = Number(pageProp);
        const last = Number(lastProp);

        const pageRange: number[] = [];
        for (let num = 1; num < last + 1; num++) {
            if (page === num) {
                pageRange.push(num);
            } else if (page === 1 && num < page + 5) {
                pageRange.push(num);
            } else if (page === 2 && num < page + 4) {
                pageRange.push(num);
            } else if (num > page - 3 && num < page + 3) {
                pageRange.push(num);
            } else if (page === last - 1 && num > page - 4) {
                pageRange.push(num);
            } else if (page === last && num > page - 5) {
                pageRange.push(num);
            }
        }

        const isFirstPage = page === 1;
        const isLastPage = page === last;

        return (
            <nav
                ref={ref}
                className={`${variant === 'default' ? 'mt-8 ' : 'flex-wrap '}flex justify-center items-center gap-1 ${className}`}
                {...props}
            >
                <PaginationItem
                    variant={variant}
                    disabled={isFirstPage}
                    onClick={() => !isFirstPage && onChange(1)}
                    aria-label="First page"
                    isSkip
                >
                    <Icon.ChevronLeft width={16} />
                    <Icon.ChevronLeft width={16} />
                </PaginationItem>

                <PaginationItem
                    variant={variant}
                    disabled={isFirstPage}
                    onClick={() => !isFirstPage && onChange(page - 1)}
                    aria-label="Previous page"
                >
                    <Icon.ChevronLeft width={20} />
                </PaginationItem>

                {pageRange.map((item) => (
                    <PaginationItem
                        variant={variant}
                        key={item}
                        active={page === item}
                        onClick={() => onChange(item)}
                        aria-label={`Page ${item}`}
                        aria-current={page === item ? 'page' : undefined}
                    >
                        {item}
                    </PaginationItem>
                ))}

                <PaginationItem
                    variant={variant}
                    disabled={isLastPage}
                    onClick={() => !isLastPage && onChange(page + 1)}
                    aria-label="Next page"
                >
                    <Icon.ChevronRight width={20} />
                </PaginationItem>

                <PaginationItem
                    variant={variant}
                    disabled={isLastPage}
                    onClick={() => !isLastPage && onChange(last)}
                    aria-label="Last page"
                    isSkip
                >
                    <Icon.ChevronRight width={16} />
                    <Icon.ChevronRight width={16} />
                </PaginationItem>
            </nav>
        );
    },
);

Pagination.displayName = 'Pagination';

interface PaginationItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'default' | 'raised';
    active?: boolean;
    isSkip?: boolean;
}

const PaginationItem = forwardRef<HTMLButtonElement, PaginationItemProps>(
    ({ active, disabled, isSkip, children, variant = 'default', className = '', ...props }, ref) => {
        const baseStyles = `
            flex justify-center items-center
            leading-normal text-base font-medium
            w-9 h-9 md:w-10 md:h-10
            border border-transparent
            rounded-[10px]
            transition-all duration-200
        `;

        const raisedStyles = active
            ? 'cursor-default bg-accent-soft-primary border-transparent text-accent-primary'
            : 'bg-elevated border-border-subtle text-fg-tertiary hover:border-border-secondary disabled:opacity-50';
        const stateStyles = active
            ? 'cursor-default bg-cta border-cta text-fg-on-filled'
            : disabled
              ? 'cursor-default text-fg-disabled border-transparent'
              : 'cursor-pointer text-fg-default hover:bg-hover hover:border-border-subtle';

        const skipStyles = isSkip
            ? 'relative [&>svg]:absolute [&>svg:first-child]:-translate-x-[3px] [&>svg:last-child]:translate-x-[3px]'
            : '';

        return (
            <button
                ref={ref}
                type="button"
                disabled={disabled}
                className={`${
                    variant === 'raised'
                        ? `focus-ring-soft inline-flex size-8 max-[999px]:size-10 items-center justify-center rounded-md border text-meta transition-colors ${raisedStyles}`
                        : `${baseStyles} ${stateStyles}`
                } ${skipStyles} ${className}`}
                {...props}
            >
                {children}
            </button>
        );
    },
);

PaginationItem.displayName = 'PaginationItem';

export default Pagination;
