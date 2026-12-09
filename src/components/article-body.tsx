"use client";

import { useState } from "react";

const PREVIEW_CHARS = 280;

// A rough plain-text cut of the HTML, just to measure length and build a snippet.
// The full article still renders as real HTML once expanded.
function plainTextLength(html: string): number {
  if (typeof document === "undefined") return html.replace(/<[^>]+>/g, "").length;
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || "").trim().length;
}

export default function ArticleBody({ html }: { html: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = plainTextLength(html) > PREVIEW_CHARS;

  return (
    <div>
      <div
        className="rich font-copy mt-4 text-sm text-white/80"
        style={
          !expanded && long
            ? { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }
            : undefined
        }
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {long && (
        <button
          onClick={() => setExpanded((e) => !e)}
          className="mt-2 text-xs font-medium text-gold hover:underline"
        >
          {expanded ? "Show less" : "See more"}
        </button>
      )}
    </div>
  );
}
