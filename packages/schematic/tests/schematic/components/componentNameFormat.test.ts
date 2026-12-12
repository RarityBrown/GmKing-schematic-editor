import { describe, expect, it } from "vitest";
import { formatComponentReference, splitComponentName, symbolicValueRuns } from "../../../src/schematic/componentNameFormat";
import { setComponentLabelVisibility } from "../../../src/schematic/componentPropertyModel";
import { componentExportBounds } from "../../../src/schematic/componentExportBounds";
import { measureSymbolText } from "../../../src/schematic/symbolContentModel";
import { resolveComponentVisualModel, splitIndexedComponentName } from "../../../src/schematic/componentVisualModel";
import { makeComponentCell } from "../../../src/schematic/componentRenderer";
import { renderComponentSvg } from "../../../src/schematic/componentSvgRenderer";
import { fixtureComponent } from "../support/fixtures";

describe("component name arguments", () => {
  it.each([
    ["Av(s)", "", "A", "v", "(s)", ["s"]],
    ["A2(jω)", "", "A", "2", "(jω)", ["jω"]],
    ["-2Av(j2πf)", "−2", "A", "v", "(j2πf)", ["j", "πf"]],
    ["Gm(s+1)", "", "G", "m", "(s+1)", ["s"]],
    ["H(z)", "", "H", "", "(z)", ["z"]],
    ["Vout(t)", "", "V", "out", "(t)", ["t"]],
    ["Av(s/(1+s))", "", "A", "v", "(s/(1+s))", ["s", "s"]],
    ["Av(s", "", "A", "v", "(s", []],
    ["Av(s)+1", "", "A", "v", "(s)+1", []]
  ] as const)("formats %s without losing punctuation or the subscript", (ref, prefix, head, tail, text, italic) => {
    const name = formatComponentReference(ref);
    expect(name).toMatchObject({ prefix, head, tail, argument: { text } });
    expect(name.argument?.italics.map(({ start, end }) => text.slice(start, end))).toEqual(italic);
  });

  it.each(["amp", "resistor"] as const)("places the argument after the subscript on the main baseline for %s", type => {
    const component = fixtureComponent(type, "Av(j2πf)", 100, 100);
    const cell = makeComponentCell(component);
    const label = type === "amp" ? "centeredRefLabel" : "refLabel";
    expect(cell.attr(`${label}Head/text`)).toBe("A");
    expect(cell.attr(`${label}Tail/text`)).toBe("v");
    expect(cell.attr(`${label}Argument/text`)).toBe("(j2πf)");
    expect(cell.attr(`${label}Argument/x`)).toBeGreaterThan(cell.attr(`${label}Tail/x`));
    expect(cell.attr(`${label}Argument/y`)).toBe(cell.attr(`${label}Head/y`));
    expect(cell.attr(`${label}Argument/fontSize`)).toBe(cell.attr(`${label}Head/fontSize`));
    expect(cell.attr(`${label}Argument/annotations`)).toEqual([
      { start: 1, end: 2, attrs: { "font-style": "italic" } },
      { start: 3, end: 5, attrs: { "font-style": "italic" } }
    ]);
    expect(renderComponentSvg(component)).toContain('>(<tspan font-style="italic">j</tspan>2<tspan font-style="italic">πf</tspan>)</text>');
    expect(component.ref).toBe("Av(j2πf)");
    setComponentLabelVisibility(component, false);
    expect(makeComponentCell(component).attr(`${label}Argument/text`)).toBe("");
    expect(renderComponentSvg(component)).not.toContain("refLabelArgument");
  });

  it.each([0.5, 1, 2] as const)("fits the complete name inside rotated and mirrored amp bodies at %sx", scale => {
    for (const rotation of [0, 90, 180, 270]) {
      for (const mirrored of [false, true]) {
        const component = { ...fixtureComponent("amp", "A2(jω)", 100, 100, rotation), scale, mirrored };
        const model = resolveComponentVisualModel(component);
        const { refLabelHead, refLabelTail, refLabelArgument, refLabel } = model.refLabelAttrs;
        const font = model.refLabelHeadFontSize;
        expect(font).toBeGreaterThan(0);
        expect(refLabelTail.y).toBeGreaterThan(refLabelHead.y);
        expect(refLabelArgument?.y).toBe(refLabelHead.y);
        const halfWidth = refLabel.x - (refLabelHead.x - measureSymbolText(refLabelHead.text, font) / 2);
        expect(halfWidth).toBeLessThan(20 * scale);
        expect(renderComponentSvg(component)).toContain('font-style="italic">jω</tspan>');
      }
    }
  });

  it("includes the argument in export bounds and keeps the subscript clear of the body", () => {
    const short = fixtureComponent("resistor", "Rout", 0, 0);
    const long = { ...short, ref: "Rout(j2πf/(1+s+2s))" };
    expect(componentExportBounds(long).width).toBeGreaterThan(componentExportBounds(short).width);
    expect(resolveComponentVisualModel(long).refLabelAttrs.refLabelTail.y)
      .toBeLessThanOrEqual(resolveComponentVisualModel(short).refLabelAttrs.refLabelHead.y);
  });

  it("preserves literal shape labels and escapes argument text on export", () => {
    expect(formatComponentReference("Av(s)", "literal")).toMatchObject({ prefix: "Av(s)", argument: undefined });
    expect(renderComponentSvg(fixtureComponent("amp", "Av(s<2&z)", 0, 0))).toContain("&lt;2&amp;");
  });

  it.each(["adc", "dac"] as const)("keeps %s together and subscripts only the index when shown", type => {
    const head = type.toUpperCase();
    const component = fixtureComponent(type, head + "12", 100, 100);
    const hidden = makeComponentCell(component);
    expect(hidden.attr("refLabelHead/text")).toBe("");
    setComponentLabelVisibility(component, true);
    const shown = makeComponentCell(component);
    expect(shown.attr("label/text")).toBe(hidden.attr("label/text"));
    expect(shown.attr("refLabelHead/text")).toBe(head);
    expect(shown.attr("refLabelTail/text")).toBe("12");
    expect(renderComponentSvg(component)).toContain(`>${head}</text><text data-selector="refLabelTail"`);
    component.ref += "(t)";
    expect(makeComponentCell(component).attr("refLabelArgument/text")).toBe("(t)");
  });
});

describe("component name numeric prefixes", () => {
  it.each([
    ["C", "", "C", ""], ["1C", "1", "C", ""], ["1.5C", "1.5", "C", ""],
    ["+1C", "+1", "C", ""], ["-1C", "−1", "C", ""],
    ["1.5C2", "1.5", "C", "2"], ["+1.5R12", "+1.5", "R", "12"],
    ["-1.5Lout", "−1.5", "L", "out"], ["−1.5C2", "−1.5", "C", "2"],
    [".5C2", ".5", "C", "2"], ["-.5C2", "−.5", "C", "2"],
    ["+C2", "+", "C", "2"], ["-R2", "−", "R", "2"],
    ["01.50C2", "01.50", "C", "2"], ["-1.5Ω3", "−1.5", "Ω", "3"]
  ])("formats %s without changing its coefficient or suffix", (ref, prefix, head, tail) => {
    expect(splitComponentName(ref)).toEqual({ prefix, head, tail, literal: false });
  });

  it.each(["1..5C2", ".C2", "a*C2", "R+C", "C-1", "-1.5", "123"])("keeps %s literal", ref => {
    expect(splitComponentName(ref)).toEqual({ prefix: ref, head: "", tail: "", literal: true });
  });

  it.each(["1.5", "+1", "-1.5", "−.5"])("also accepts %s on indexed names", prefix => {
    expect(splitIndexedComponentName(`${prefix}ADC12`)).toEqual({
      prefix: prefix.replace(/^-/, "−"), head: "ADC", tail: "12", literal: false
    });
  });

  it.each([
    ["capacitor", "1.5C2", "1.5", "C", "2"],
    ["resistor", "+1R12", "+1", "R", "12"],
    ["inductor", "-1.5Lout", "−1.5", "L", "out"],
    ["opAmp", "-1A2", "−1", "A", "2"]
  ] as const)("renders %s coefficients upright and letters italic in the editor and SVG", (type, ref, prefix, head, tail) => {
    const component = fixtureComponent(type, ref, 100, 100);
    const cell = makeComponentCell(component);
    const selector = type === "opAmp" ? "centeredRefLabel" : "refLabel";
    expect(cell.attr(`${selector}Prefix/text`)).toBe(prefix);
    expect(cell.attr(`${selector}Prefix/fontStyle`)).toBe("normal");
    expect(cell.attr(`${selector}Head/text`)).toBe(head);
    expect(cell.attr(`${selector}Head/fontStyle`)).toBe("italic");
    expect(cell.attr(`${selector}Tail/text`)).toBe(tail);
    expect(cell.attr(`${selector}Tail/y`)).toBeGreaterThan(cell.attr(`${selector}Head/y`) as number);
    expect(cell.attr(`${selector}Tail/fontSize`)).toBeLessThan(cell.attr(`${selector}Head/fontSize`) as number);
    const svg = renderComponentSvg(component);
    expect(svg).toContain(`>${prefix}</text>`);
    expect(svg).toMatch(new RegExp(`data-selector="refLabelHead"[^>]*font-style="italic"[^>]*>${head}</text>`));
    expect(svg).toContain(`>${tail}</text>`);
    expect(component.ref).toBe(ref);
  });

  it("keeps symbolic values consistent with the name formatter", () => {
    expect(symbolicValueRuns("-1.5k2", 12, 8)).toMatchObject([
      { text: "−1.5", fontStyle: "normal" },
      { text: "k", fontStyle: "italic" },
      { text: "2", script: "subscript" }
    ]);
    expect(symbolicValueRuns("-1.5", 12, 8)).toMatchObject([{ text: "-1.5", fontStyle: "normal" }]);
  });
});
