import type { FormEvent } from 'react';

import type { SearchMode } from '~/apis/search.api';
import * as Icon from '~/components/icon';
import { Button, Input } from '~/components/ui';

import SearchModeControl from './SearchModeControl';

interface SearchInputProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    onClear?: () => void;
    onCompositionChange?: (isComposing: boolean) => void;
    mode?: SearchMode;
    onModeChange?: (mode: SearchMode) => void;
    autoFocus?: boolean;
    placeholder?: string;
}

const SearchInput = ({
    value,
    onChange,
    onSubmit,
    onClear,
    onCompositionChange,
    mode,
    onModeChange,
    autoFocus = false,
    placeholder = 'Describe what you remember',
}: SearchInputProps) => {
    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit();
    };

    return (
        <form role="search" className="flex w-full flex-col gap-2 sm:flex-row" onSubmit={handleSubmit}>
            <div className="filter-toolbar flex-1">
                <div className="relative min-w-0 flex-1 max-[540px]:col-span-2">
                    <Icon.Search
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary"
                        aria-hidden="true"
                    />
                    <Input
                        type="text"
                        role="searchbox"
                        variant="raised"
                        size="md"
                        aria-label="Search notes"
                        autoFocus={autoFocus}
                        autoComplete="off"
                        placeholder={placeholder}
                        value={value}
                        onChange={(event) => onChange(event.target.value)}
                        onCompositionStart={() => onCompositionChange?.(true)}
                        onCompositionEnd={(event) => {
                            onChange(event.currentTarget.value);
                            onCompositionChange?.(false);
                        }}
                        className="min-h-11 min-w-0 pl-10 pr-11 max-[540px]:text-base"
                    />
                    {value && (
                        <button
                            type="button"
                            aria-label="Clear search"
                            className="focus-ring-soft absolute right-0 top-0 flex size-11 items-center justify-center rounded-md text-fg-tertiary outline-none hover:text-fg-default"
                            onClick={() => {
                                onChange('');
                                onClear?.();
                            }}
                        >
                            <Icon.Close className="size-4" aria-hidden="true" />
                        </button>
                    )}
                </div>
                <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!value.trim()}
                    className="min-h-11 shrink-0"
                >
                    Search
                </Button>
            </div>
            {mode && onModeChange && <SearchModeControl value={mode} onChange={onModeChange} />}
        </form>
    );
};

export default SearchInput;
