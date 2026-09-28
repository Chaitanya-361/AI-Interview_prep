import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface FormattedChatMessageProps {
  content: string;
  role: 'user' | 'model' | 'assistant' | string;
}

interface CodeBlockProps {
  language?: string;
  value: string;
}

function CodeBlock({ language, value }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy code', err);
    }
  };

  const displayLanguage = language ? language.toUpperCase() : 'CODE';

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-gray-700/80 bg-[#12131a] text-gray-100 shadow-md">
      {/* Code Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#1b1c27] border-b border-gray-700/60 text-xs text-gray-400 select-none">
        <span className="font-mono font-semibold tracking-wider text-[11px] text-purple-400">
          {displayLanguage}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded text-gray-300 hover:text-white hover:bg-white/10 transition-colors font-medium text-[11px]"
          title="Copy snippet"
        >
          {copied ? (
            <>
              <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Code Body */}
      <pre className="p-4 overflow-x-auto text-[13px] font-mono leading-relaxed text-gray-200">
        <code>{value}</code>
      </pre>
    </div>
  );
}

export default function FormattedChatMessage({ content, role }: FormattedChatMessageProps) {
  const isUser = role === 'user';

  return (
    <div className={`text-[15px] leading-relaxed break-words ${isUser ? 'text-white' : 'text-gray-900'}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p({ children }) {
            return <p className="mb-2.5 last:mb-0">{children}</p>;
          },
          h1({ children }) {
            return <h1 className="text-lg font-bold mt-3 mb-2">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="text-base font-bold mt-2.5 mb-1.5">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="text-[15px] font-bold mt-2 mb-1">{children}</h3>;
          },
          ul({ children }) {
            return <ul className="list-disc pl-5 my-2 space-y-1">{children}</ul>;
          },
          ol({ children }) {
            return <ol className="list-decimal pl-5 my-2 space-y-1">{children}</ol>;
          },
          li({ children }) {
            return <li className="pl-0.5">{children}</li>;
          },
          blockquote({ children }) {
            return (
              <blockquote className={`border-l-4 pl-3 py-0.5 my-2.5 italic ${
                isUser ? 'border-purple-300 text-purple-100' : 'border-purple-500 text-gray-600 bg-purple-50/50 rounded-r'
              }`}>
                {children}
              </blockquote>
            );
          },
          table({ children }) {
            return (
              <div className="overflow-x-auto my-3 rounded-lg border border-gray-200 shadow-sm">
                <table className="w-full text-left border-collapse text-sm">{children}</table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-gray-100 font-semibold">{children}</thead>;
          },
          th({ children }) {
            return <th className="p-2 border-b border-gray-300">{children}</th>;
          },
          td({ children }) {
            return <td className="p-2 border-b border-gray-200">{children}</td>;
          },
          code(props: any) {
            const { className, children } = props;
            const match = /language-(\w+)/.exec(className || '');
            const rawString = String(children).replace(/\n$/, '');
            const isMultiline = rawString.includes('\n');

            // If it has a language or multiple lines, treat as a code block
            if (match || isMultiline) {
              return <CodeBlock language={match ? match[1] : undefined} value={rawString} />;
            }

            // Inline code snippet
            return (
              <code
                className={`font-mono text-[0.88em] px-1.5 py-0.5 rounded font-medium ${
                  isUser
                    ? 'bg-white/20 text-purple-200 border border-white/10'
                    : 'bg-purple-50 text-purple-700 border border-purple-200/80'
                }`}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
