import { type DetectionConfig, type DetectionResult } from "../shared/types";

export function detectKeyword(config: DetectionConfig): DetectionResult {
  const keyword = config.keyword.trim();
  const source = config.source;
  const caseSensitive = config.caseSensitive;
  const mode = config.mode;

  const haystack =
    source === "visibleText"
      ? document.body?.innerText ?? ""
      : document.documentElement?.outerHTML ?? "";

  const needle = caseSensitive ? keyword : keyword.toLowerCase();
  const text = caseSensitive ? haystack : haystack.toLowerCase();

  const has = text.includes(needle);
  const matched = mode === "present" ? has : !has;

  return { matched, keyword, mode, source, caseSensitive };
}

