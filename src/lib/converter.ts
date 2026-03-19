import * as cheerio from "cheerio";
import type { AnyNode, Text, Element } from "domhandler";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface ConversionResult {
  /** The generated JSX string for the page component */
  jsx: string;
  /** Extracted inline + block styles as a CSS string */
  css: string;
  /** List of image URLs found in the page */
  imageUrls: string[];
  /** The page <title> if found */
  title: string;
}

export interface ImageMapping {
  /** Original remote URL */
  originalUrl: string;
  /** Local path after download (relative to /public) */
  localPath: string;
}

/* ------------------------------------------------------------------ */
/*  HTML attribute → JSX attribute mapping                             */
/* ------------------------------------------------------------------ */

const ATTR_MAP: Record<string, string> = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  readonly: "readOnly",
  maxlength: "maxLength",
  cellpadding: "cellPadding",
  cellspacing: "cellSpacing",
  colspan: "colSpan",
  rowspan: "rowSpan",
  accesskey: "accessKey",
  charset: "charSet",
  frameborder: "frameBorder",
  enctype: "encType",
  crossorigin: "crossOrigin",
  autocomplete: "autoComplete",
  autofocus: "autoFocus",
  autoplay: "autoPlay",
  formaction: "formAction",
  novalidate: "noValidate",
  srcset: "srcSet",
};

/** CSS property names that are unitless in React inline styles */
const UNITLESS_CSS = new Set([
  "animationIterationCount",
  "boxFlex",
  "boxFlexGroup",
  "boxOrdinalGroup",
  "columnCount",
  "fillOpacity",
  "flex",
  "flexGrow",
  "flexPositive",
  "flexShrink",
  "flexNegative",
  "flexOrder",
  "fontWeight",
  "lineClamp",
  "lineHeight",
  "opacity",
  "order",
  "orphans",
  "tabSize",
  "widows",
  "zIndex",
  "zoom",
]);

/* ------------------------------------------------------------------ */
/*  Self-closing HTML tags                                             */
/* ------------------------------------------------------------------ */

const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/* ------------------------------------------------------------------ */
/*  Tags to skip entirely during conversion                            */
/* ------------------------------------------------------------------ */

const SKIP_TAGS = new Set(["script", "noscript", "iframe", "svg", "style"]);

/* ------------------------------------------------------------------ */
/*  CSS style string → React inline style object string                */
/* ------------------------------------------------------------------ */

function cssPropertyToJsx(prop: string): string {
  return prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function parseInlineStyle(styleStr: string): string {
  const pairs = styleStr
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  const entries = pairs
    .map((pair) => {
      const colonIdx = pair.indexOf(":");
      if (colonIdx === -1) return null;
      const prop = cssPropertyToJsx(pair.slice(0, colonIdx).trim());
      let value = pair.slice(colonIdx + 1).trim();

      // Convert pure numeric pixel values to numbers
      if (/^\d+px$/.test(value) && !UNITLESS_CSS.has(prop)) {
        value = value.replace("px", "");
        return `${prop}: ${value}`;
      }
      return `${prop}: "${value}"`;
    })
    .filter(Boolean);

  return `{{ ${entries.join(", ")} }}`;
}

/* ------------------------------------------------------------------ */
/*  Resolve relative URLs against a base URL                           */
/* ------------------------------------------------------------------ */

export function resolveUrl(href: string, baseUrl: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).href;
  } catch {
    return href;
  }
}

/* ------------------------------------------------------------------ */
/*  Extract all image URLs from HTML                                   */
/* ------------------------------------------------------------------ */

export function extractImageUrls(
  html: string,
  baseUrl: string
): string[] {
  const $ = cheerio.load(html);
  const urls = new Set<string>();

  $("img").each((_, el) => {
    const src = $(el).attr("src");
    if (src) urls.add(resolveUrl(src, baseUrl));

    const srcset = $(el).attr("srcset");
    if (srcset) {
      srcset.split(",").forEach((entry) => {
        const url = entry.trim().split(/\s+/)[0];
        if (url) urls.add(resolveUrl(url, baseUrl));
      });
    }
  });

  // Background images in inline styles
  $("[style]").each((_, el) => {
    const style = $(el).attr("style") || "";
    const bgMatch = style.match(/url\(["']?([^"')]+)["']?\)/g);
    if (bgMatch) {
      bgMatch.forEach((match) => {
        const url = match.replace(/url\(["']?/, "").replace(/["']?\)/, "");
        urls.add(resolveUrl(url, baseUrl));
      });
    }
  });

  return Array.from(urls).filter(
    (u) => u.startsWith("http://") || u.startsWith("https://")
  );
}

/* ------------------------------------------------------------------ */
/*  Extract <style> blocks as raw CSS                                  */
/* ------------------------------------------------------------------ */

export function extractStyles(html: string): string {
  const $ = cheerio.load(html);
  const blocks: string[] = [];

  $("style").each((_, el) => {
    const content = $(el).html();
    if (content) blocks.push(content.trim());
  });

  return blocks.join("\n\n");
}

/* ------------------------------------------------------------------ */
/*  Core: convert a Cheerio element to JSX string                      */
/* ------------------------------------------------------------------ */

function escapeJsxText(text: string): string {
  return text.replace(/[{}]/g, (c) => (c === "{" ? "&#123;" : "&#125;"));
}

function convertNode(
  node: AnyNode,
  $: cheerio.CheerioAPI,
  baseUrl: string,
  imageMappings: Map<string, string>,
  depth: number
): string {
  const indent = "  ".repeat(depth);

  // Text node
  if (node.type === "text") {
    const text = (node as Text).data;
    const trimmed = text.replace(/\s+/g, " ");
    if (!trimmed.trim()) return "";
    return escapeJsxText(trimmed);
  }

  // Element node
  if (node.type !== "tag") return "";

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  // Skip unwanted tags
  if (SKIP_TAGS.has(tag)) return "";

  // Build attributes
  const attrs: string[] = [];
  const elAttribs = el.attribs || {};

  for (const [key, value] of Object.entries(elAttribs)) {
    // Skip event handlers and data attributes for clean output
    if (key.startsWith("on")) continue;

    if (key === "style") {
      attrs.push(`style=${parseInlineStyle(value)}`);
      continue;
    }

    const jsxAttr = ATTR_MAP[key] || key;

    // Handle image src with local mapping
    if (key === "src" && tag === "img") {
      const resolved = resolveUrl(value, baseUrl);
      const localPath = imageMappings.get(resolved);
      attrs.push(`src="${localPath || resolved}"`);
      attrs.push('alt=""');
      continue;
    }

    if (key === "alt") {
      attrs.push(`alt="${value}"`);
      continue;
    }

    // Resolve href for links
    if (key === "href") {
      attrs.push(`href="${resolveUrl(value, baseUrl)}"`);
      continue;
    }

    if (value === "" || value === key) {
      // Boolean attribute
      attrs.push(jsxAttr);
    } else {
      attrs.push(`${jsxAttr}="${value}"`);
    }
  }

  const attrStr = attrs.length > 0 ? " " + attrs.join(" ") : "";

  // Self-closing tags
  if (VOID_ELEMENTS.has(tag)) {
    return `${indent}<${tag}${attrStr} />`;
  }

  // Recursively convert children
  const children = $(el)
    .contents()
    .toArray()
    .map((child) => convertNode(child, $, baseUrl, imageMappings, depth + 1))
    .filter(Boolean);

  if (children.length === 0) {
    return `${indent}<${tag}${attrStr} />`;
  }

  // Single text child — keep inline
  if (
    children.length === 1 &&
    el.children.length === 1 &&
    el.children[0].type === "text"
  ) {
    return `${indent}<${tag}${attrStr}>${children[0].trim()}</${tag}>`;
  }

  const childrenStr = children.join("\n");
  return `${indent}<${tag}${attrStr}>\n${childrenStr}\n${indent}</${tag}>`;
}

/* ------------------------------------------------------------------ */
/*  Main conversion function                                           */
/* ------------------------------------------------------------------ */

export function convertHtmlToJsx(
  html: string,
  baseUrl: string,
  imageMappings: Map<string, string> = new Map()
): ConversionResult {
  const $ = cheerio.load(html);
  const title = $("title").text() || "Converted Page";
  const css = extractStyles(html);
  const imageUrls = extractImageUrls(html, baseUrl);

  // Find the <body> or fall back to the root
  const body = $("body");

  const jsxChildren = (body.length > 0 ? body.contents().toArray() : $.root().contents().toArray())
    .map((node) => convertNode(node, $, baseUrl, imageMappings, 2))
    .filter(Boolean)
    .join("\n");

  const jsx = `export default function ConvertedPage() {
  return (
    <div className="converted-page">
${jsxChildren}
    </div>
  );
}`;

  return { jsx, css, imageUrls, title };
}
