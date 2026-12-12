// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { resolveComponentDef } from "../../../src/schematic/catalog";
import { makeComponentCell } from "../../../src/schematic/componentRenderer";
import { resolveComponentVisualModel } from "../../../src/schematic/componentVisualModel";
import { renderComponentSvg } from "../../../src/schematic/componentSvgRenderer";
import { pinTouchesConnectedWire } from "../../../src/schematic/connectionGraph";
import { contentFromDocument } from "../../../src/schematic/document/documentModel";
import { createSchematicContentHistoryAdapter } from "../../../src/schematic/document/contentHistoryAdapter";
import { paletteSymbolPreview } from "../../../src/schematic/instanceSelector";
import { componentPinPoint } from "../../../src/schematic/netlist";
import { executeSchematicPropertyBatchCommand, type SchematicPropertyBatchCommand } from "../../../src/schematic/propertyBatchCommands";
import { SchematicPropertyPanelController } from "../../../src/schematic/propertyPanelController";
import { buildSchematicPropertyPanelInput } from "../../../src/schematic/propertyPanelProjection";
import { parseSchematicContent, serializeSchematicContent } from "../../../src/schematic/schematicDocumentCodec";
import { buildSchematicEditorSidebar } from "../../../src/schematic/schematicEditorUiProjection";
import { domUi } from "../../../src/schematic/schematicUiElements";
import { GRID_SIZE } from "../../../src/schematic/types";
import { svgPathBounds } from "../../../src/schematic/view-geometry";
import { fixtureDocument } from "../support/fixtureDocument";
import { fixtureComponent, fixtureWire } from "../support/fixtures";

describe("multiplexer", () => {
  it("defaults to a narrow two-input symbol with only a vertical MUX label", () => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    expect(resolveComponentDef(mux).pins.map((pin) => pin.id)).toEqual(["in0", "in1", "out"]);
    const cell = makeComponentCell(mux);
    const body = svgPathBounds(cell.attr("symbolAccent/d") as string);
    expect(body).toMatchObject({ width: 48, height: 92 });
    expect(cell.attr("symbolAccent/strokeWidth")).toBe(4);
    expect(cell.attr("symbolBody/strokeWidth")).toBe(2);
    expect(cell.attr("symbolContentRun0/text")).toBe("MUX");
    expect(cell.attr("symbolContentRun0/transform")).toMatch(/^rotate\(-90 /);
    for (const svg of [paletteSymbolPreview("mux"), renderComponentSvg(mux)]) {
      expect(svg).toMatch(/transform="rotate\(-90 [^"]+"[^>]*>MUX<\/text>/);
    }
  });

  it.each([[3, 112], [4, 132], [8, 292], [16, 612], [1024, 40932]])("renders %i evenly spaced inputs", (count, height) => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    mux.values.muxInputCount = String(count);
    mux.values.muxSelectMode = "separate";
    const def = resolveComponentDef(mux);
    const dataPins = Array.from({ length: count }, (_, index) => `in${index}`);
    const selectPins = Array.from({ length: Math.ceil(Math.log2(count)) }, (_, index) => `sel${index}`);
    expect(def.pins.map((pin) => pin.id)).toEqual([...dataPins, "out", ...selectPins]);
    for (const pin of def.pins) {
      expect(Math.abs(pin.x % GRID_SIZE)).toBe(0);
      expect(Math.abs(pin.y % GRID_SIZE)).toBe(0);
    }
    const inputs = def.pins.slice(0, count);
    expect(inputs.slice(1).map((pin, index) => pin.y - inputs[index].y)).toEqual(Array(count - 1).fill(4 * GRID_SIZE));
    const model = resolveComponentVisualModel(mux);
    expect(svgPathBounds(model.accentPath)).toMatchObject({ width: 48, height });
    for (const pin of def.pins.filter((pin) => selectPins.includes(pin.id))) {
      const x = def.size.width / 2 + pin.x;
      const y = def.size.height / 2 + pin.y;
      expect(model.path).toContain(`M ${x} ${y} L ${x} `);
      expect(pin.label).toBe("");
      if (Math.abs(pin.x) > 24) expect(model.path).toContain(`M ${x} ${y} L ${x} 24`);
    }
    const svg = renderComponentSvg(mux);
    expect(svg).toContain(model.accentPath);
    expect(svg).toContain(model.path);
    expect(svg).toMatch(/>MUX<\/text>/);
  });

  it.each([2, 3, 4, 8, 16])("keeps all %i-input MUX terminals on-grid at half scale", (count) => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    mux.values = { muxInputCount: String(count), muxSelectMode: "separate", clock: "falling" };
    const doc = fixtureDocument({ components: [mux] });
    const selection = { selectedIds: [mux.id], selectedNoteIds: [] };
    expect(executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-scale", scale: 0.5 }))
      .toMatchObject({ changed: true, historyIntent: "push" });
    const pins = resolveComponentDef(mux).pins;
    for (const pin of pins) {
      expect(Math.abs(pin.x % GRID_SIZE)).toBe(0);
      expect(Math.abs(pin.y % GRID_SIZE)).toBe(0);
    }
    expect(pins[1].y - pins[0].y).toBe(2 * GRID_SIZE);
    expect(makeComponentCell(mux).attr("symbolContentRun0/fontSize")).toBe(10);
    const restored = parseSchematicContent(serializeSchematicContent(contentFromDocument(doc)));
    expect(restored.components[0].scale).toBe(0.5);
  });

  it("persists the input count, unlabeled single select pin and falling-edge clock", () => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    const doc = fixtureDocument({ components: [mux] });
    const selection = { selectedIds: [mux.id], selectedNoteIds: [] };
    expect(executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-mux-inputs", value: "3" }))
      .toMatchObject({ changed: true, historyIntent: "push" });
    expect(executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-mux-select", mode: "bus" }))
      .toMatchObject({ changed: true, historyIntent: "push" });
    expect(executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-clock", clock: "falling" }).changed)
      .toBe(true);
    const restored = parseSchematicContent(serializeSchematicContent(contentFromDocument(doc))).components[0];
    expect(restored).toEqual(mux);
    expect(resolveComponentDef(restored).pins.slice(-2)).toMatchObject([
      { id: "selBus", label: "", role: "in", y: -60 },
      { id: "clk", role: "clk", y: 60 }
    ]);
    const cell = makeComponentCell(restored);
    expect(cell.attr("symbolClockBubble/d")).toBeTruthy();
    expect(renderComponentSvg(restored)).not.toContain("S[");
    expect(executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-clock", clock: "none" }).changed)
      .toBe(true);
    expect(resolveComponentDef(mux).pins.some((pin) => pin.id === "clk")).toBe(false);
  });

  it("stretches retained wires by pin ID and leaves removed select wires disconnected", () => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    mux.values.muxInputCount = "3";
    mux.values.muxSelectMode = "separate";
    const dataPin = componentPinPoint(mux, "in0");
    const selectPin = componentPinPoint(mux, "sel0");
    const doc = fixtureDocument({ components: [mux], wires: [
      fixtureWire("data", [dataPin, { x: dataPin.x - 80, y: dataPin.y }]),
      fixtureWire("select", [selectPin, { x: selectPin.x, y: selectPin.y - 80 }])
    ] });
    const selection = { selectedIds: [mux.id], selectedNoteIds: [] };
    const edit = (command: SchematicPropertyBatchCommand) => executeSchematicPropertyBatchCommand(doc, selection, command);
    const before = contentFromDocument(doc);
    const history = createSchematicContentHistoryAdapter(before);
    expect(edit({ kind: "component-mux-inputs", value: "4" }).changed).toBe(true);
    expect(pinTouchesConnectedWire(doc, mux.id, "in0", "data")).toBe(true);
    expect(pinTouchesConnectedWire(doc, mux.id, "sel0", "select")).toBe(true);
    expect(edit({ kind: "component-mux-select", mode: "off" }).changed).toBe(true);
    expect(pinTouchesConnectedWire(doc, mux.id, "sel0", "select")).toBe(false);
    expect(doc.wires.some((wire) => wire.id === "select")).toBe(true);
    history.push(contentFromDocument(doc));
    expect(history.undo()).toEqual(before);
    expect(history.redo()?.components[0].values).toEqual({ muxInputCount: "4" });
  });

  it("rejects input counts outside the supported integer range", () => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    const doc = fixtureDocument({ components: [mux] });
    const selection = { selectedIds: [mux.id], selectedNoteIds: [] };
    for (const value of ["", "1", "3.5", "1025"]) {
      expect(executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-mux-inputs", value }))
        .toMatchObject({ kind: "rejected", changed: false });
    }
    expect(resolveComponentDef(mux).pins.map((pin) => pin.id)).toEqual(["in0", "in1", "out"]);
  });

  it("commits MUX input count and uses segmented select and scale controls", () => {
    const mux = fixtureComponent("mux", "MUX1", 200, 200);
    const doc = fixtureDocument({ components: [mux] });
    const sidebar = buildSchematicEditorSidebar(domUi(document).el);
    const panel = sidebar.querySelector("[data-schematic-property-editor]")!;
    const selection = { selectedIds: [mux.id], selectedNoteIds: [] };
    const controller = new SchematicPropertyPanelController(panel, {
      onMuxInputCountCommit: value => {
        executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-mux-inputs", value });
      },
      onMuxSelectModeChange: mode => {
        executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-mux-select", mode });
      },
      onComponentScaleChange: scale => {
        executeSchematicPropertyBatchCommand(doc, selection, { kind: "component-scale", scale });
      }
    });
    controller.bind();
    controller.sync(buildSchematicPropertyPanelInput({
      document: doc,
      hasSelection: true,
      targets: { components: [mux], wires: [], junctionPoints: [], netLabels: [], notes: [] }
    }));
    const inputs = panel.querySelector<HTMLInputElement>("[data-property-mux-inputs]")!;
    expect(inputs.value).toBe("2");
    inputs.value = "3";
    inputs.dispatchEvent(new Event("input", { bubbles: true }));
    expect(mux.values.muxInputCount).toBeUndefined();
    inputs.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(mux.values.muxInputCount).toBe("3");
    const modes = [...panel.querySelectorAll<HTMLButtonElement>("[data-property-mux-select-value]")];
    expect(modes.map(button => button.textContent)).toEqual(["Off", "One pin", "Separate"]);
    expect(modes[0].getAttribute("aria-pressed")).toBe("true");
    modes[1].click();
    expect(mux.values.muxSelectMode).toBe("bus");
    panel.querySelector<HTMLButtonElement>('[data-property-scale-value="0.5"]')!.click();
    expect(mux.scale).toBe(0.5);
    controller.destroy();
  });
});
