import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy, Play } from 'lucide-react';

function extractPlainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractPlainText(props?.children);
  }
  return '';
}

function CodeBlock({
  className,
  children,
  onRunPython,
}: {
  className?: string;
  children?: ReactNode;
  onRunPython?: (code: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const langMatch = /language-([\w-]+)/.exec(className || '');
  const language = (langMatch ? langMatch[1] : 'code').toLowerCase();
  const isPython = language === 'python' || language === 'py';

  const handleCopy = async () => {
    const code = extractPlainText(children).replace(/\n$/, '');
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRun = () => {
    if (!onRunPython) return;
    const code = extractPlainText(children).replace(/\n$/, '');
    onRunPython(code);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--code-bg)] text-[var(--code-text)]">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2 text-xs text-neutral-400">
        <span className="font-mono">{language}</span>
        <div className="flex items-center gap-1">
          {isPython && onRunPython && (
            <button
              type="button"
              onClick={handleRun}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--accent-gold)] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <Play className="h-3 w-3 fill-current" />
              Run in Lab
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-[var(--accent-gold)] whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy code'}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[0.84rem] leading-relaxed">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
}

interface MarkdownRendererProps {
  content: string;
  onRunPython?: (code: string) => void;
}

export function MarkdownRenderer({ content, onRunPython }: MarkdownRendererProps) {
  return (
    <div className="sv-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre({ children }) {
            const firstChild = Array.isArray(children) ? children[0] : children;
            if (firstChild && typeof firstChild === 'object' && 'props' in firstChild) {
              const codeProps = (firstChild as { props?: { className?: string; children?: ReactNode } }).props;
              return (
                <CodeBlock className={codeProps?.className} onRunPython={onRunPython}>
                  {codeProps?.children}
                </CodeBlock>
              );
            }
            return <CodeBlock onRunPython={onRunPython}>{children}</CodeBlock>;
          },
          table({ children }) {
            return (
              <div className="my-3 w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="my-0 min-w-full">{children}</table>
              </div>
            );
          },
          a({ href, children }) {
            const safeHref =
              href && (href.startsWith('http://') || href.startsWith('https://')) ? href : undefined;
            if (!safeHref) return <span>{children}</span>;
            return (
              <a href={safeHref} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
