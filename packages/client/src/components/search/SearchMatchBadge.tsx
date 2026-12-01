import type { SearchNoteMatch } from '~/apis/search.api';
import { Text } from '~/components/ui';

interface SearchMatchBadgeProps {
    match?: SearchNoteMatch;
    className?: string;
}

const getLabel = (match?: SearchNoteMatch) => {
    if (match?.lexical && match.semantic) return 'Keyword + Meaning';
    if (match?.semantic) return 'Meaning match';
    if (match?.lexical) return 'Keyword match';
    return null;
};

const SearchMatchBadge = ({ match, className }: SearchMatchBadgeProps) => {
    const label = getLabel(match);
    if (!label) return null;

    return (
        <Text as="span" variant="label" tone="tertiary" className={className}>
            {label}
        </Text>
    );
};

export default SearchMatchBadge;
