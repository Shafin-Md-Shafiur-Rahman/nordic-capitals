import { Fragment, type ReactNode } from "react";

// Renders a news story typed in the dashboard. Simple writing rules:
//   blank line        new paragraph
//   ## Heading        heading (### for a smaller one)
//   - item            bullet list
//   **bold**          bold text
//   https://…         becomes a link

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return <strong key={i}>{part.slice(2, -2)}</strong>;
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

export function StoryText({ text }: { text: string }) {
  const blocks = text
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/);
  return (
    <div className="space-y-5 text-lg leading-relaxed text-foreground/85">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (block.startsWith("### "))
          return (
            <h3 key={i} className="pt-2 text-2xl text-navy">
              {inline(block.slice(4))}
            </h3>
          );
        if (block.startsWith("## "))
          return (
            <h2 key={i} className="pt-4 text-3xl text-navy">
              {inline(block.slice(3))}
            </h2>
          );
        if (lines.every((l) => /^\s*[-*•]\s+/.test(l)))
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-6 marker:text-gold">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            {lines.map((l, j) => (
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
