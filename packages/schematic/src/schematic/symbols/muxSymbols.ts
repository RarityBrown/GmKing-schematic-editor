import type { ComponentClock } from "../clockModel";
import { layoutSymbolContent, symbolLine, symbolTextRun, type SymbolContentLayout } from "../symbolContentModel";
import type { ComponentDef } from "../types";
import { clockInputBubbleSymbol, clockInputLeadSymbol } from "./clockSymbols";
import { line, path } from "./symbolPrimitives";

const BODY_HALF_WIDTH = 24;
const BODY_VERTICAL_INSET = 24;
const BODY_SLOPE_HEIGHT = 30;

function muxBody(width: number, height: number) {
  const left = width / 2 - BODY_HALF_WIDTH;
  const right = width / 2 + BODY_HALF_WIDTH;
  return {
    left, right,
    top: BODY_VERTICAL_INSET,
    bottom: height - BODY_VERTICAL_INSET,
    slopeHeight: BODY_SLOPE_HEIGHT
  };
}

export function muxOutlineSymbol(width: number, height: number) {
  const { left, right, top, bottom, slopeHeight } = muxBody(width, height);
  return `M ${left} ${top} L ${right} ${top + slopeHeight} L ${right} ${bottom - slopeHeight} L ${left} ${bottom} Z`;
}

export function muxTerminalSymbols(def: ComponentDef, clock: ComponentClock) {
  const { width, height } = def.size;
  const { left, right, top, bottom, slopeHeight } = muxBody(width, height);
  const cx = width / 2;
  const cy = height / 2;
  const bodyY = (x: number, edgeY: number, slope: number) =>
    edgeY + (x - left) / (right - left) * slope;
  const clockPin = def.pins.find((pin) => pin.role === "clk");
  const clockX = cx + (clockPin?.x ?? 0);
  const clockBodyY = bodyY(clockX, bottom, -slopeHeight);
  const clockPinY = cy + (clockPin?.y ?? 0);
  return {
    leads: path(def.pins.map((pin) => {
      const x = cx + pin.x;
      const y = cy + pin.y;
      if (pin.role === "clk") return clockInputLeadSymbol(x, clockBodyY, x, y, clock);
      if (pin.role === "out") return line(right, y, x, y);
      if (pin.id.startsWith("sel")) {
        // Outer selection leads remain vertical, even past the body edge.
        const endY = x >= left && x <= right ? bodyY(x, top, slopeHeight) : top;
        return line(x, y, x, endY);
      }
      return line(x, y, left, y);
    })),
    clockBubble: clockPin ? clockInputBubbleSymbol(clockX, clockBodyY, clockX, clockPinY, clock) : ""
  };
}

export function muxLabelLayout(width: number, height: number, scale = 1): SymbolContentLayout {
  const fontSize = 20 * Math.min(1, scale);
  const cx = width / 2;
  const cy = height / 2;
  const { bounds, runs } = layoutSymbolContent(
    symbolLine([symbolTextRun("MUX", fontSize, { fontWeight: 700 })]),
    { x: cx, y: cy }
  );
  return {
    bounds: {
      x: cx - bounds.height / 2, y: cy - bounds.width / 2,
      width: bounds.height, height: bounds.width
    },
    runs: runs.map(run => ({
      ...run,
      x: cx + (run.y - cy),
      y: cy,
      counterRotation: 90
    })),
    paths: []
  };
}
