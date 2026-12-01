export interface EmbeddingInputFormat {
    queryTemplate: string;
    documentTemplate: string;
    inputSuffix: string;
}

export type DocumentInputFormat = Pick<EmbeddingInputFormat, 'documentTemplate' | 'inputSuffix'>;
export type QueryInputFormat = Pick<EmbeddingInputFormat, 'queryTemplate' | 'inputSuffix'>;

export const DEFAULT_EMBEDDING_INPUT_FORMAT: EmbeddingInputFormat = {
    queryTemplate: '{query}',
    documentTemplate: 'Title: {title}\nContent: {content}',
    inputSuffix: '',
};

const PLACEHOLDER_PATTERN = /\{(query|title|content)\}/g;

type PlaceholderValues = Partial<Record<'query' | 'title' | 'content', string>>;

const fillTemplate = (template: string, values: PlaceholderValues) =>
    template.replace(PLACEHOLDER_PATTERN, (placeholder, key: keyof PlaceholderValues) => values[key] ?? placeholder);

export const renderQueryInput = (format: QueryInputFormat, query: string) => {
    return `${fillTemplate(format.queryTemplate, { query })}${format.inputSuffix}`;
};

export const renderDocumentInput = (format: DocumentInputFormat, title: string, content: string) => {
    const text = title ? fillTemplate(format.documentTemplate, { title, content }).trimEnd() : content;
    return `${text}${format.inputSuffix}`;
};
