import { symbolTextRun, type SymbolTextRun } from "./symbolContentModel";
import type { ComponentNameFormat } from "./types";

function splitIdentifier(ref: string, indexed: boolean) {
  const pattern = indexed
    ? /^([+\-−]?(?:\p{Nd}+(?:\.\p{Nd}*)?|\.\p{Nd}+)?)(\p{L}+)(\p{Nd}*)$/u
    : /^([+\-−]?(?:\p{Nd}+(?:\.\p{Nd}*)?|\.\p{Nd}+)?)(\p{L})([\p{L}\p{Nd}]*)$/u;
  const match = pattern.exec(ref);
  if (!match) return { prefix: ref, head: "", tail: "", literal: true };
  return {
    prefix: (match[1] ?? "").replace(/^-/, "−"),
    head: match[2] ?? "",
    tail: match[3] ?? "",
    literal: false
  };
}

export function splitComponentName(ref: string) {
  return splitIdentifier(ref, false);
}

export function splitIndexedComponentName(ref: string) {
  return splitIdentifier(ref, true);
}

/** Only a complete parenthesized suffix gets math italics. Keep unfinished edits verbatim. */
function isCompleteArgument(text: string) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    if (text[i] === ")") {
      depth--;
      if (depth === 0) return i === text.length - 1;
    }
  }
  return false;
}

export function formatComponentReference(ref: string, format: ComponentNameFormat = "schematic") {
  const open = format === "literal" ? -1 : ref.indexOf("(");
  const base = open > 0 ? ref.slice(0, open) : ref;
  const name = format === "literal"
    ? { prefix: ref, head: "", tail: "", literal: true }
    : format === "indexed" ? splitIndexedComponentName(base) : splitComponentName(base);
  const text = open > 0 ? ref.slice(open) : "";
  const argument = text ? {
    text,
    italics: isCompleteArgument(text)
      ? Array.from(text.matchAll(/\p{L}+/gu), match => ({ start: match.index, end: match.index + match[0].length }))
      : []
  } : undefined;
  return { ...name, argument };
}

/** Numeric values stay literal; symbolic values use the same subscripts as component names. */
export function symbolicValueRuns(value: string, fontSize: number, scriptFontSize: number): SymbolTextRun[] {
  if (Number.isFinite(Number(value))) {
    return [symbolTextRun(value, fontSize, { fontStyle: "normal", fontWeight: 700 })];
  }
  const { prefix, head, tail } = splitComponentName(value);
  return [
    symbolTextRun(prefix, fontSize, { fontStyle: "normal", fontWeight: 700 }),
    symbolTextRun(head, fontSize, { fontStyle: "italic", fontWeight: 700 }),
    symbolTextRun(tail, scriptFontSize, { fontStyle: "normal", fontWeight: 700, script: "subscript" })
  ].filter(run => run.text);
}
