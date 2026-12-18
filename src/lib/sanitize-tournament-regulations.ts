import sanitizeHtml from "sanitize-html";
import { MAX_REGULATIONS_LENGTH } from "./tournament-regulations";

export function sanitizeTournamentRegulations(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_REGULATIONS_LENGTH) return null;
  const source = value.trim();
  // Plain text is also accepted, retaining the author's line breaks.
  const html = /<\/?[a-z][^>]*>/i.test(source) ? source : source
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/\r\n?|\n/g, "<br>\n");
  const clean = sanitizeHtml(html, {
    allowedTags: [
      "h1", "h2", "h3", "h4", "h5", "h6", "p", "div", "br", "hr", "strong", "b", "em", "i", "u",
      "s", "sup", "sub", "ol", "ul", "li", "blockquote", "a",
      "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
    ],
    allowedAttributes: {
      a: ["href"],
      ol: ["start"],
      th: ["scope", "colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["https", "http", "mailto"],
    allowProtocolRelative: false,
    nonTextTags: ["script", "style", "textarea", "option", "iframe", "object", "svg", "math", "template"],
  }).trim();
  return clean.length <= MAX_REGULATIONS_LENGTH ? clean : null;
}
