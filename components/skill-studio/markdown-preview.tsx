import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

const components: Components = {
  h1: ({ children }) => <h1 className="mt-0 mb-4 text-2xl font-semibold tracking-tight text-balance">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-10 mb-3 text-xl font-semibold tracking-tight text-balance">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-7 mb-2 text-base font-semibold">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-6 mb-2 text-sm font-semibold">{children}</h4>,
  p: ({ children }) => <p className="my-4 leading-relaxed text-pretty">{children}</p>,
  ul: ({ children }) => <ul className="my-4 list-disc space-y-1.5 pl-6 marker:text-muted-foreground">{children}</ul>,
  ol: ({ children }) => <ol className="my-4 list-decimal space-y-1.5 pl-6 marker:text-muted-foreground">{children}</ol>,
  li: ({ children }) => <li className="pl-1 leading-relaxed">{children}</li>,
  a: ({ href, children }) => {
    const isExternal = href?.startsWith('http');
    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        className="font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
      >
        {children}
      </a>
    );
  },
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="my-5 border-l-2 border-border pl-4 text-muted-foreground [&>p]:my-2">{children}</blockquote>
  ),
  hr: () => <hr className="my-8 border-border" />,
  pre: ({ children }) => (
    <pre className="my-5 overflow-x-auto rounded-md bg-muted p-4 font-mono text-sm leading-relaxed">{children}</pre>
  ),
  code: ({ className, children }) => (
    <code className={cn('font-mono text-[0.85em]', !className && 'rounded bg-muted px-1.5 py-0.5')}>{children}</code>
  ),
  table: ({ children }) => (
    <div className="my-5 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="border-b border-border">{children}</thead>,
  th: ({ children }) => <th scope="col" className="px-3 py-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-border/60 px-3 py-2 align-top">{children}</td>,
};

interface SkillMetadata {
  name: string | null;
  description: string | null;
  body: string;
}

function splitFrontmatter(content: string): SkillMetadata {
  const block = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(content);
  if (!block) return { name: null, description: null, body: content };

  const readField = (field: string) => new RegExp(`^${field}:\\s*(.+)$`, 'm').exec(block[1])?.[1].trim() ?? null;
  return {
    name: readField('name'),
    description: readField('description'),
    body: content.slice(block[0].length),
  };
}

export function MarkdownPreview({ content }: { content: string }) {
  const { name, description, body } = splitFrontmatter(content);

  return (
    <article aria-label="Rendered preview" className="mx-auto w-full max-w-[68ch] px-4 py-6 text-[0.9375rem] md:px-8 md:py-10">
      {(name || description) && (
        <dl className="mb-8 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-b border-border pb-6 text-sm">
          {name && (
            <>
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-mono break-words">{name}</dd>
            </>
          )}
          {description && (
            <>
              <dt className="text-muted-foreground">Description</dt>
              <dd className="leading-relaxed text-pretty">{description}</dd>
            </>
          )}
        </dl>
      )}
      {body.trim() ? (
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {body}
        </ReactMarkdown>
      ) : (
        <p className="text-muted-foreground">Nothing to preview yet. Switch to Edit to start writing.</p>
      )}
    </article>
  );
}
