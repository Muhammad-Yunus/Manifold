import React, { useMemo, useRef } from 'react';

interface SqlCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
  rows?: number;
}

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'GROUP',
  'BY',
  'ORDER',
  'HAVING',
  'AS',
  'ON',
  'CONFLICT',
  'DO',
  'UPDATE',
  'SET',
  'INSERT',
  'INTO',
  'VALUES',
  'UNION',
  'ALL',
  'JOIN',
  'LEFT',
  'RIGHT',
  'INNER',
  'SUBSCRIBE',
  'TOPIC',
  'WITH',
  'CONSUME',
  'QUEUE',
  'EXCHANGE',
  'ROUTING_KEY',
  'VALIDATE',
  'RECORD',
  'AGAINST',
  'SCHEMA',
  'VIOLATION',
  'ROUTE',
  'TO',
  'POST',
  'CONNECT',
  'AND',
  'OR',
  'NOT',
  'NULL',
  'EXCLUDED',
]);

const SQL_FUNCTIONS = new Set([
  'SUM',
  'COUNT',
  'AVG',
  'MIN',
  'MAX',
  'WINDOW',
  'COALESCE',
  'CAST',
  'NOW',
]);

interface Token {
  text: string;
  kind: 'comment' | 'string' | 'keyword' | 'fn' | 'number' | 'operator' | 'plain';
}

function tokenizeLine(line: string): Token[] {
  const commentIdx = line.indexOf('--');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens: Token[] = [];
  const regex = /('[^']*'|"[^"]*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),.=*+\-/;]+|\s+)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(codePart)) !== null) {
    const part = match[0];
    if (/^\s+$/.test(part)) {
      tokens.push({ text: part, kind: 'plain' });
    } else if (part.startsWith("'") || part.startsWith('"')) {
      tokens.push({ text: part, kind: 'string' });
    } else if (/^\d/.test(part)) {
      tokens.push({ text: part, kind: 'number' });
    } else if (SQL_KEYWORDS.has(part.toUpperCase())) {
      tokens.push({ text: part, kind: 'keyword' });
    } else if (SQL_FUNCTIONS.has(part.toUpperCase())) {
      tokens.push({ text: part, kind: 'fn' });
    } else if (/^[(),.=*+\-/;]+$/.test(part)) {
      tokens.push({ text: part, kind: 'operator' });
    } else {
      tokens.push({ text: part, kind: 'plain' });
    }
  }

  if (commentPart) {
    tokens.push({ text: commentPart, kind: 'comment' });
  }
  return tokens;
}

const TOKEN_CLASSES: Record<Token['kind'], string> = {
  keyword: 'font-semibold text-[#6B4CE6]',
  fn: 'font-medium text-[#0D9488]',
  string: 'text-[#B45309]',
  number: 'text-[#2563EB]',
  comment: 'italic text-[#8A8894]',
  operator: 'text-[#66617B]',
  plain: 'text-[#1F1F1F]',
};

export const SqlCodeEditor: React.FC<SqlCodeEditorProps> = ({
  value,
  onChange,
  readOnly = false,
  rows = 6,
}) => {
  const preRef = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = useMemo(() => value.split('\n'), [value]);
  const tokenizedLines = useMemo(() => lines.map(tokenizeLine), [lines]);

  const syncScroll = () => {
    if (preRef.current && textareaRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  return (
    <div className="relative flex overflow-hidden rounded-[4px] border border-[#D4D0E0] bg-[#FCFBFE] focus-within:border-[#6B4CE6] focus-within:bg-white">
      {/* Line Numbers Gutter */}
      <div
        aria-hidden="true"
        className="select-none border-r border-[#EAE6F3] bg-[#F5F3FA] px-2 py-2 text-right font-mono text-[11px] leading-[1.55] text-[#8B859E]"
      >
        {lines.map((_, idx) => (
          <div key={idx}>{idx + 1}</div>
        ))}
      </div>

      {/* Synchronized Highlight Layer + Editable Textarea */}
      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none m-0 overflow-hidden whitespace-pre-wrap break-words p-2 font-mono text-[11.5px] leading-[1.55]"
        >
          {tokenizedLines.map((lineTokens, lineIdx) => (
            <div key={lineIdx} className="min-h-[17.8px]">
              {lineTokens.length === 0 ? (
                <span> </span>
              ) : (
                lineTokens.map((tok, tokIdx) => (
                  <span key={tokIdx} className={TOKEN_CLASSES[tok.kind]}>
                    {tok.text}
                  </span>
                ))
              )}
            </div>
          ))}
        </pre>

        <textarea
          ref={textareaRef}
          rows={rows}
          value={value}
          readOnly={readOnly}
          onScroll={syncScroll}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label="SQL or expression editor"
          className="absolute inset-0 h-full w-full resize-none bg-transparent p-2 font-mono text-[11.5px] leading-[1.55] text-transparent caret-[#1F1F1F] selection:bg-[#6B4CE6]/20 focus:outline-none"
        />
      </div>
    </div>
  );
};
