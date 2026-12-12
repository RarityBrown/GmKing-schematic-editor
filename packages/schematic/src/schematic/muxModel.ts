import { SYMBOL_GRID_SIZE, type ComponentDef, type ComponentInstance, type PinDef } from "./types";

export const DEFAULT_MUX_INPUTS = 2;
export const MAX_MUX_INPUTS = 1024;
export const MUX_INPUT_COUNT_KEY = "muxInputCount";
export const MUX_SELECT_MODE_KEY = "muxSelectMode";
const MUX_WIDTH = 4 * SYMBOL_GRID_SIZE;
const MUX_INPUT_SPACING = 2 * SYMBOL_GRID_SIZE;

export const MUX_SELECT_OPTIONS = [
  { id: "off", label: "Off" },
  { id: "bus", label: "One pin" },
  { id: "separate", label: "Separate" }
] as const;
export type MuxSelectMode = (typeof MUX_SELECT_OPTIONS)[number]["id"];

export function isMuxSelectMode(value: unknown): value is MuxSelectMode {
  return MUX_SELECT_OPTIONS.some((option) => option.id === value);
}

export function muxSelectMode(instance: Pick<ComponentInstance, "values">): MuxSelectMode {
  const mode = instance.values[MUX_SELECT_MODE_KEY];
  return isMuxSelectMode(mode) ? mode : "off";
}

export function setMuxSelectMode(instance: ComponentInstance, mode: MuxSelectMode) {
  if (muxSelectMode(instance) === mode) return { kind: "noop", reason: "unchanged" } as const;
  if (mode === "off") delete instance.values[MUX_SELECT_MODE_KEY];
  else instance.values[MUX_SELECT_MODE_KEY] = mode;
  return { kind: "changed" } as const;
}

export function parseMuxInputCount(value: string | number | undefined) {
  const count = Number(value);
  return Number.isInteger(count) && count >= DEFAULT_MUX_INPUTS && count <= MAX_MUX_INPUTS ? count : null;
}

export function muxInputCount(instance: Pick<ComponentInstance, "values">) {
  return parseMuxInputCount(instance.values[MUX_INPUT_COUNT_KEY]) ?? DEFAULT_MUX_INPUTS;
}

export function setMuxInputCount(instance: ComponentInstance, value: string | number) {
  const count = parseMuxInputCount(value);
  if (count === null) return { kind: "noop", reason: "invalid" } as const;
  if (count === muxInputCount(instance)) return { kind: "noop", reason: "unchanged" } as const;
  if (count === DEFAULT_MUX_INPUTS) delete instance.values[MUX_INPUT_COUNT_KEY];
  else instance.values[MUX_INPUT_COUNT_KEY] = String(count);
  return { kind: "changed" } as const;
}

export function muxGeometry(count: number, mode: MuxSelectMode, clock: boolean): Pick<ComponentDef, "size" | "pins"> {
  const inputSpan = (count - 1) * MUX_INPUT_SPACING;
  const size = {
    width: MUX_WIDTH,
    height: Math.max((count + 5) * SYMBOL_GRID_SIZE, inputSpan + 3 * SYMBOL_GRID_SIZE)
  };
  // Full-size endpoints use design-grid multiples so 0.5× endpoints still snap.
  const terminalY = Math.floor(size.height / (2 * SYMBOL_GRID_SIZE) - 0.5) * SYMBOL_GRID_SIZE;
  const pins: PinDef[] = Array.from({ length: count }, (_, index): PinDef => ({
    id: `in${index}`, label: `D${index}`, role: "in",
    x: -size.width / 2, y: index * MUX_INPUT_SPACING - inputSpan / 2
  }));
  pins.push({ id: "out", label: "Y", role: "out", x: size.width / 2, y: 0 });
  if (mode === "bus") {
    pins.push({ id: "selBus", label: "", role: "in", x: 0, y: -terminalY });
  } else if (mode === "separate") {
    const selectBits = Math.ceil(Math.log2(count));
    const selectSpacing = (selectBits % 2 === 0 ? 2 : 1) * SYMBOL_GRID_SIZE;
    for (let index = 0; index < selectBits; index++) {
      pins.push({
        id: `sel${index}`, label: "", role: "in",
        x: (index - (selectBits - 1) / 2) * selectSpacing, y: -terminalY
      });
    }
  }
  if (clock) pins.push({ id: "clk", label: "CLK", role: "clk", x: 0, y: terminalY });
  return { size, pins };
}
