import { Fragment, type ReactNode } from "react";

// Renders a news story typed in the dashboard. Simple writing rules:
//   blank line        new paragraph
//   ## Heading        heading (### for a smaller one)
//   - item            bullet list
//   **bold**          bold text
//   *italic*          italic text
//   __underline__     underlined text
//   https://…         becomes a link

const INLINE = /(https?:\/\/[^\s)]+|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\s][^*\n]*\*)/g;

function inline(text: string): ReactNode[] {
  // split() with one capture group puts the matches at odd positions.
  return text.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return <strong key={i}>{inline(part.slice(2, -2))}</strong>;
    if (part.startsWith("__") && part.endsWith("__") && part.length > 4)
      return (
        <u key={i} className="underline-offset-4">
          {inline(part.slice(2, -2))}
        </u>
      );
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return <em key={i}>{inline(part.slice(1, -1))}</em>;
    if (/^https?:\/\//.test(part))
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-primary underline underline-offset-4 break-words"
        >
          {part.replace(/^https?:\/\/(www\.)?/, "")}
        </a>
      );
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** One short text (like a subtitle): formatting and line breaks, no blocks. */
export function InlineText({ text }: { text: string }) {
  return (
    <>
      {text
        .replace(/\r\n/g, "\n")
        .trim()
        .split("\n")
        .map((line, i) => (
          <Fragment key={i}>
            {i > 0 && <br />}
            {inline(line)}
          </Fragment>
        ))}
    </>
  );
}

/** Text without the formatting marks, for previews and page descriptions. */
export function plainText(text: string) {
  return text
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/\*([^*\s][^*\n]*)\*/g, "$1")
    .replace(/^#{2,3}\s+/gm, "")
    .replace(/\s*\n\s*/g, " ")
    .trim();
}

type Block =
  | { kind: "h2"; text: string }
  | { kind: "h3"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "p"; lines: string[] };

const BULLET = /^\s*[-•]\s+|^\s*\*\s+/;

/** Paragraphs split on blank lines; headings and lists also start on any line. */
function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/)) {
    let current: Block | null = null;
    for (const line of chunk.split("\n")) {
      if (line.startsWith("### ") || line.startsWith("## ")) {
        blocks.push(
          line.startsWith("### ")
            ? { kind: "h3", text: line.slice(4) }
            : { kind: "h2", text: line.slice(3) },
        );
        current = null;
      } else if (BULLET.test(line)) {
        if (current?.kind !== "ul") blocks.push((current = { kind: "ul", items: [] }));
        current.items.push(line.replace(BULLET, ""));
      } else if (line.trim()) {
        if (current?.kind !== "p") blocks.push((current = { kind: "p", lines: [] }));
        current.lines.push(line);
      }
    }
  }
  return blocks;
}

export function StoryText({ text }: { text: string }) {
  return (
    <div className="space-y-5 text-lg leading-relaxed text-foreground/85">
      {toBlocks(text).map((block, i) => {
        if (block.kind === "h3")
          return (
            <h3 key={i} className="pt-2 text-2xl text-navy">
              {inline(block.text)}
            </h3>
          );
        if (block.kind === "h2")
          return (
            <h2 key={i} className="pt-4 text-3xl text-navy">
              {inline(block.text)}
            </h2>
          );
        if (block.kind === "ul")
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-6 marker:text-gold">
              {block.items.map((item, j) => (
                <li key={j}>{inline(item)}</li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            {block.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
