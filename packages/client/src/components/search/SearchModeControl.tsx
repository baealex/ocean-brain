import classNames from 'classnames';
import { useId } from 'react';

import type { SearchMode } from '~/apis/search.api';

const SEARCH_MODE_OPTIONS: Array<{ value: SearchMode; label: string }> = [
    { value: 'hybrid', label: 'All' },
    { value: 'lexical', label: 'Keyword' },
    { value: 'semantic', label: 'Meaning' },
];

interface SearchModeControlProps {
    value: SearchMode;
    onChange: (mode: SearchMode) => void;
    className?: string;
}

const SearchModeControl = ({ value, onChange, className }: SearchModeControlProps) => {
    const name = useId();

    return (
        <div
            role="radiogroup"
            aria-label="Search mode"
            className={classNames('inline-flex h-11 shrink-0 rounded-md bg-muted', className)}
        >
            {SEARCH_MODE_OPTIONS.map((option) => (
                <label key={option.value} className="min-w-10 cursor-pointer max-[540px]:flex-1">
                    <input
                        type="radio"
                        name={name}
                        value={option.value}
                        checked={value === option.value}
                        onChange={() => onChange(option.value)}
                        className="peer sr-only"
                    />
                    <span className="flex h-11 items-center justify-center whitespace-nowrap rounded-md px-4 text-meta text-fg-secondary transition-colors hover:text-fg-default peer-checked:bg-accent-soft-primary peer-checked:font-bold peer-checked:text-accent-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-border-focus">
                        {option.label}
                    </span>
                </label>
            ))}
        </div>
    );
};

export default SearchModeControl;
