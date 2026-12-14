import React, { useMemo, useRef } from 'react';

interface SqlCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
  rows?: number;
  fillContainer?: boolean;
  fontSize?: 'sm' | 'md';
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
  'OUTER',
  'CREATE',
  'TABLE',
  'PARTITION',
  'WATERMARK',
  'INTERVAL',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'DISTINCT',
  'OVER',
  'QUALIFY',
  'DESC',
  'ASC',
  'LIMIT',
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
  'GET',
  'PUT',
  'CONNECT',
  'BROADCAST',
  'CONFIG',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'LIKE',
  'BETWEEN',
  'EXISTS',
  'NULL',
  'TRUE',
  'FALSE',
  'EXCLUDED',
  'DEF',
  'RETURN',
  'IMPORT',
  'FOR',
  'IF',
  'ELIF',
  'LAMBDA',
  'FUNCTION',
  'CONST',
  'LET',
  'VAR',
  'ASYNC',
  'AWAIT',
  'TRY',
  'CATCH',
  'THROW',
  'NEW',
  'EXPORT',
  'DEFAULT',
  'SWITCH',
  'BREAK',
  'CONTINUE',
  'CONFIGURE',
  'BUFFER',
  'THROTTLE',
  'STREAM',
  'COALESCE',
  'BATCH',
  'CIRCUIT',
  'BREAKER',
  'DEDUPLICATE',
  'LATERAL',
  'VIEW',
]);

const SQL_FUNCTIONS = new Set([
  'SUM',
  'COUNT',
  'AVG',
  'MIN',
  'MAX',
  'WINDOW',
  'TUMBLE',
  'SLIDE',
  'DATE_TRUNC',
  'COALESCE',
  'CAST',
  'NOW',
  'FILTER',
  'ROW_NUMBER',
  'RANK',
  'DENSE_RANK',
  'SHA2',
  'COL',
  'LIT',
  'EXPR',
  'EXPLODE',
  'FROM_JSON',
  'TO_JSON',
  'READSTREAM',
  'WRITESTREAM',
  'WITHWATERMARK',
]);

interface Token {
  text: string;
  kind: 'comment' | 'string' | 'keyword' | 'fn' | 'number' | 'operator' | 'plain';
}

function findLineCommentIndex(line: string): number {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '-' && line[i + 1] === '-') return i;
      if (ch === '/' && line[i + 1] === '/') return i;
      if (ch === '#') return i;
    }
  }
  return -1;
}

function tokenizeLine(line: string): Token[] {
  const commentIdx = findLineCommentIndex(line);
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens: Token[] = [];
  const regex =
    /('[^']*'|"[^"]*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),.=*+\-/;<>{}[\]:]+|\s+)/g;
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
    } else if (/^[(),.=*+\-/;<>{}[\]:]+$/.test(part)) {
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
  fillContainer = false,
  fontSize = 'sm',
}) => {
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = useMemo(() => value.split('\n'), [value]);
  const tokenizedLines = useMemo(() => lines.map(tokenizeLine), [lines]);

  const syncScroll = () => {
    if (!textareaRef.current) return;
    if (preRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly || e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const nextValue = `${value.slice(0, start)}  ${value.slice(end)}`;
    onChange(nextValue);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = start + 2;
        textareaRef.current.selectionEnd = start + 2;
      }
    });
  };

  const lineHeightPx = fontSize === 'md' ? 21 : 18;
  const textSizeClass = fontSize === 'md' ? 'text-[13px]' : 'text-[11.5px]';
  const gutterSizeClass = fontSize === 'md' ? 'text-[12px] px-3' : 'text-[11px] px-2';
  const editorHeightPx = Math.max(rows, 5) * lineHeightPx + 16;

  return (
    <div
      style={fillContainer ? undefined : { height: `${editorHeightPx}px` }}
      className={`relative flex overflow-hidden rounded-[4px] border border-[#D4D0E0] bg-[#FCFBFE] focus-within:border-[#6B4CE6] focus-within:bg-white ${
        fillContainer ? 'h-full min-h-[320px] flex-1' : ''
      }`}
    >
      {/* Line Numbers Gutter */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        style={{ lineHeight: `${lineHeightPx}px` }}
        className={`select-none overflow-hidden border-r border-[#EAE6F3] bg-[#F5F3FA] py-2 text-right font-mono text-[#8B859E] ${gutterSizeClass}`}
      >
        {lines.map((_, idx) => (
          <div key={idx} style={{ height: `${lineHeightPx}px` }}>
            {idx + 1}
          </div>
        ))}
      </div>

      {/* Synchronized Highlight Layer + Editable Textarea */}
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden="true"
          style={{ lineHeight: `${lineHeightPx}px` }}
          className={`pointer-events-none m-0 h-full w-full overflow-hidden whitespace-pre p-2 font-mono ${textSizeClass}`}
        >
          {tokenizedLines.map((lineTokens, lineIdx) => (
            <div key={lineIdx} style={{ height: `${lineHeightPx}px` }}>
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
          wrap="off"
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label="SQL or expression editor"
          style={{ lineHeight: `${lineHeightPx}px` }}
          className={`absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-2 font-mono text-transparent caret-[#1F1F1F] selection:bg-[#6B4CE6]/20 focus:outline-none ${textSizeClass}`}
        />
      </div>
    </div>
  );
};
