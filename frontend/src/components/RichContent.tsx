import React, { memo } from 'react';

interface RichContentProps {
  text: string;
  className?: string;
}

/**
 * Renders structured science answers: paragraphs, bullet lists, numbered lists,
 * and Markdown tables while preserving equations and terminology.
 */
export const RichContent = memo(function RichContent({ text, className = '' }: RichContentProps) {
  if (!text || !text.trim()) {
    return <p className="text-sm italic text-[#AC9F92]">No content available.</p>;
  }

  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Markdown table block
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const rows = tableLines
        .filter((tl) => !/^\|[\s:-]+\|$/.test(tl.replace(/\|/g, '|').replace(/[^|\s:-]/g, 'x')) && !/^[\s|:-]+$/.test(tl))
        .map((tl) =>
          tl
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim()),
        );

      if (rows.length > 0) {
        const [header, ...body] = rows;
        blocks.push(
          <div key={`tbl-${i}`} className="my-3 overflow-x-auto rounded-lg border border-[#E7DCCB]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#E7DCCB]/70 text-[#302424]">
                <tr>
                  {header.map((cell, ci) => (
                    <th key={ci} className="border-b border-[#E7DCCB] px-3 py-2 font-semibold">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-[#FFFAF5]">
                {body.map((row, ri) => (
                  <tr key={ri} className="border-b border-[#E7DCCB]/60 last:border-b-0">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 align-top text-[#302424]">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }
    }

    // Bullet list block
    if (/^([•\-\*])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^([•\-\*])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([•\-\*])\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-[#302424]">
          {items.map((it, idx) => (
            <li key={idx}>{it}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list block
    if (/^\d+[\)\.]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[\)\.]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[\)\.]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed text-[#302424]">
          {items.map((it, idx) => (
            <li key={idx}>{it}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph / equation line
    blocks.push(
      <p key={`p-${i}`} className="my-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-[#302424]">
        {trimmed}
      </p>,
    );
    i++;
  }

  return <div className={className}>{blocks}</div>;
});
