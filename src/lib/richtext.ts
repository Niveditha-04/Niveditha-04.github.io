import { withBase } from "./url";

// Lets copy in the JSON data files mark a word or phrase **bold** without
// writing HTML, so which words are highlighted can change without touching
// any .astro file. Escapes the rest of the string first, so the JSON content
// can never inject markup of its own.
function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function bold(text: string): string {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

// For plain-text contexts that can't render HTML, such as a <meta
// description>: drops the ** and __ markers instead of turning them into tags.
export function stripMarkup(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
}

// Lets copy in the JSON data files mark a dataset's name as a link to its
// real source, or to a file on this site, with [name](url), rendered with the same small arrow glyph
// Nav and Footer use (Arrow.astro), which can't be used directly on a string.
// Another page of this site opens in the same tab. With no such markup, returns the text unchanged (escaped).
export function withSourceLink(text: string): string {
  return escapeHtml(text).replace(
    /\[(.+?)\]\((https:\/\/[^\s)]+|\/[^\s)]+)\)/g,
    // Long links can wrap, and the arrow stays with the last word.
    (_, words, url) => `<a class="external-link" href="${url.startsWith("/") ? withBase(url) : url}"${/^\/[^.]*$/.test(url) ? "" : ' target="_blank" rel="noopener noreferrer"'}>${words.replace(/\S+$/, "")}<span class="external-link-nowrap">${words.match(/\S+$/)}<svg class="arrow-icon" viewBox="0 0 10 10" aria-hidden="true"><path d="M.6 .6H9.4V9.4M.6 9.4L9.4 .6"/></svg></span></a>`
  );
}

// Fills {placeholders} in a template string from the JSON data files with
// values computed at build time, e.g. fillTemplate("All {n} papers", { n: 12 }).
export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

// For a single word or phrase inside an otherwise grey sentence: **phrase**
// turns the ink black, same weight as the rest, a quiet flag for the eye
// rather than a loud bold word.
export function ink(text: string): string {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<span class="ink-text">$1</span>');
}

// For the one-sentence paper lines (home and /papers): **topic** renders bold
// and dark, the topic of the sentence; __result__ renders bold but stays the
// surrounding grey, a key number or outcome. Everything else is plain grey text.
export function paperLine(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<span class="line-topic">$1</span>')
    .replace(/__(.+?)__/g, '<b class="line-result">$1</b>');
}

// paperLine, with [words](/path) linking to another page of the site.
export function careerText(text: string): string {
  return paperLine(text).replace(/\[(.+?)\]\((\/[^\s)]*)\)/g, (_, words, path) => `<a href="${withBase(path)}">${words}</a>`);
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

// Spells out small counts as words ("Eleven publications"), matching the
// reference site's heading style. Falls back to digits past ninety-nine,
// where a word form would be more confusing than the number itself.
export function numberToWords(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) {
    const tens = TENS[Math.floor(n / 10)];
    const ones = n % 10;
    return ones === 0 ? tens : `${tens}-${ONES[ones]}`;
  }
  return String(n);
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
