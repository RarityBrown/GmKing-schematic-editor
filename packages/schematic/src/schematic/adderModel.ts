import { boxedComponentPinPoint, boxedComponentSize } from "./boxedComponentModel";
import { SYMBOL_GRID_SIZE, type PinDef } from "./types";

export const ADDER_SIZE = boxedComponentSize(4, 4);
export const DATAPATH_ADDER_SIZE = boxedComponentSize(2, 4);
export const DEFAULT_ADDER_VIEW = "full";
export const DATAPATH_ADDER_VIEW = "datapath-block";
export const DATAPATH_ADDER_SYMBOL = "adder-datapath";

function adderPins(datapath: boolean): PinDef[] {
  const size = datapath ? DATAPATH_ADDER_SIZE : ADDER_SIZE;
  const cin = datapath ? boxedComponentPinPoint(size, "top") : boxedComponentPinPoint(size, "left", SYMBOL_GRID_SIZE);
  const cout = datapath ? boxedComponentPinPoint(size, "bottom") : boxedComponentPinPoint(size, "right", SYMBOL_GRID_SIZE);
  return [
    { id: "a", label: "A", role: "in", ...boxedComponentPinPoint(size, "left", -SYMBOL_GRID_SIZE) },
    { id: "b", label: "B", role: "in", ...boxedComponentPinPoint(size, "left", datapath ? SYMBOL_GRID_SIZE : 0) },
    { id: "cin", label: "Cin", role: "in", ...cin },
    { id: "sum", label: "Sum", role: "out", ...boxedComponentPinPoint(size, "right", datapath ? 0 : -SYMBOL_GRID_SIZE) },
    { id: "cout", label: "Cout", role: "out", ...cout }
  ];
}

export const ADDER_PINS = adderPins(false);
export const DATAPATH_ADDER_PINS = adderPins(true);
