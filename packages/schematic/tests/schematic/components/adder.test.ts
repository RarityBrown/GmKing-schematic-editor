import { describe, expect, it } from "vitest";
import { DATAPATH_ADDER_VIEW } from "../../../src/schematic/adderModel";
import { getComponentDef, getComponentVariants, resolveComponentDef } from "../../../src/schematic/catalog";
import { makeComponentCell } from "../../../src/schematic/componentRenderer";
import { renderComponentSvg } from "../../../src/schematic/componentSvgRenderer";
import { paletteSymbolPreview } from "../../../src/schematic/instanceSelector";
import { componentPinPoint, extractNetlist } from "../../../src/schematic/netlist";
import { executeSchematicPropertyBatchCommand } from "../../../src/schematic/propertyBatchCommands";
import { parseSchematicDocumentFile, serializeSchematicDocumentFile } from "../../../src/schematic/schematicDocumentFile";
import { GRID_SIZE } from "../../../src/schematic/types";
import { fixtureDocument } from "../support/fixtureDocument";
import { fixtureComponent, fixtureWire } from "../support/fixtures";

describe("digital full adder", () => {
  it("renders a distinct symbol with five named terminals at both sizes", () => {
    const def = getComponentDef("adder");
    expect(def.pins.map(({ id, role }) => [id, role])).toEqual([
      ["a", "in"], ["b", "in"], ["cin", "in"], ["sum", "out"], ["cout", "out"]
    ]);
    const adder = fixtureComponent("adder", "ADD1", 200, 200);
    const cell = makeComponentCell(adder);
    expect(cell.attr("symbolAccent/d")).toBe("M 20 20 L 100 20 L 100 100 L 20 100 Z");
    const labels = ["FA", "A", "B", "Cin", "Sum", "Cout"];
    for (const [index, label] of labels.entries()) {
      expect(cell.attr(`symbolContentRun${index}/text`)).toBe(label);
      expect(paletteSymbolPreview("adder")).toContain(`>${label}</text>`);
      expect(renderComponentSvg(adder)).toContain(`>${label}</text>`);
    }
    adder.scale = 0.5;
    for (const pin of resolveComponentDef(adder).pins) {
      expect(Math.abs(pin.x % GRID_SIZE)).toBe(0);
      expect(Math.abs(pin.y % GRID_SIZE)).toBe(0);
    }
  });

  it("switches the carry pins independently and labels the box from Cin", () => {
    const adder = fixtureComponent("adder", "ADD1", 200, 200);
    const doc = fixtureDocument({ components: [adder] });
    const selection = { selectedIds: [adder.id], selectedNoteIds: [] };
    const toggle = (pinId: string, visible: boolean) => executeSchematicPropertyBatchCommand(doc, selection, {
      kind: "component-pin-visibility", pinId, visible
    });
    expect(toggle("cin", false)).toMatchObject({ changed: true, historyIntent: "push" });
    expect(resolveComponentDef(adder).pins.map(pin => pin.id)).toEqual(["a", "b", "sum", "cout"]);
    expect(renderComponentSvg(adder)).toContain(">HA</text>");
    expect(renderComponentSvg(adder)).toContain(">Cout</text>");
    expect(renderComponentSvg(adder)).not.toContain(">Cin</text>");
    expect(makeComponentCell(adder).attr("symbolBody/d")).not.toContain("M 0 80 L 20 80");
    expect(toggle("cout", false).changed).toBe(true);
    expect(toggle("cin", true).changed).toBe(true);
    expect(renderComponentSvg(adder)).toContain(">FA</text>");
    expect(renderComponentSvg(adder)).not.toContain(">Cout</text>");
    const restored = parseSchematicDocumentFile(serializeSchematicDocumentFile(doc)).components[0];
    expect(resolveComponentDef(restored).pins.map(pin => pin.id)).toEqual(["a", "b", "cin", "sum"]);
  });

  it("repositions the datapath pins, keeping the existing carry connection", () => {
    expect(getComponentVariants("adder").map(({ id, label }) => [id, label])).toEqual([
      ["full", "Box"], [DATAPATH_ADDER_VIEW, "Datapath"]
    ]);
    const first = fixtureComponent("adder", "ADD1", 200, 200);
    const second = fixtureComponent("adder", "ADD2", 400, 200);
    const wire = fixtureWire("carry", [componentPinPoint(first, "cout"), componentPinPoint(second, "cin")]);
    const doc = fixtureDocument({ components: [first, second], wires: [wire] });
    expect(executeSchematicPropertyBatchCommand(
      doc,
      { selectedIds: [first.id], selectedNoteIds: [] },
      { kind: "component-variant", variantId: DATAPATH_ADDER_VIEW, moveBehavior: "moveOnly" }
    )).toMatchObject({ changed: true, historyIntent: "push" });
    expect(resolveComponentDef(first).pins.map(({ id, x, y }) => [id, x, y])).toEqual([
      ["a", -40, -20], ["b", -40, 20], ["cin", 0, -60], ["sum", 40, 0], ["cout", 0, 60]
    ]);
    expect(doc.wires.some(({ points }) => points.some(point => point.x === 200 && point.y === 260))).toBe(true);
    const cell = makeComponentCell(first);
    expect(cell.attr("symbolAccent/d")).toBe("M 12 20 L 68 34 L 68 86 L 12 100 L 12 76 L 26 60 L 12 44 Z");
    expect(cell.attr("symbolBody/d")).toContain("M 40 0 L 40 27");
    expect(cell.attr("symbolBody/d")).toContain("M 40 120 L 40 93");
    expect(cell.attr("symbolContentRun0/text")).toBe("+");
    expect(renderComponentSvg(first)).toContain(">+</text>");
    expect(renderComponentSvg(first)).not.toContain(">Cin</text>");
    const restored = parseSchematicDocumentFile(serializeSchematicDocumentFile(doc));
    expect(restored.components.map(({ type, ref }) => [type, ref])).toEqual([["adder", "ADD1"], ["adder", "ADD2"]]);
    expect(restored.components[0].variantId).toBe(DATAPATH_ADDER_VIEW);
    const [firstNetlist, secondNetlist] = extractNetlist(restored).components;
    expect(firstNetlist.pins.cout).toBeTruthy();
    expect(firstNetlist.pins.cout).toBe(secondNetlist.pins.cin);
    expect(firstNetlist.pins.sum).not.toBe(secondNetlist.pins.cin);
  });
});
