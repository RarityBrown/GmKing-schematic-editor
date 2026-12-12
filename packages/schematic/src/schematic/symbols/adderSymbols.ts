import { DATAPATH_ADDER_SYMBOL } from "../adderModel";
import { boxedComponentBodyBounds } from "../boxedComponentModel";
import { layoutSymbolContent, measureSymbolText, symbolLine, symbolTextRun, type SymbolContentLayout } from "../symbolContentModel";
import type { ComponentDef } from "../types";
import { line, path } from "./symbolPrimitives";

const DATAPATH_INSET_X = 12;
const DATAPATH_NOTCH = 14;
const DATAPATH_NOTCH_HALF_HEIGHT = 16;
const DATAPATH_TAPER = 14;

function adderBodyBounds(width: number, height: number, datapath: boolean) {
  const body = boxedComponentBodyBounds(width, height);
  if (!datapath) return body;
  return {
    ...body,
    left: DATAPATH_INSET_X,
    right: width - DATAPATH_INSET_X,
    width: width - 2 * DATAPATH_INSET_X
  };
}

export function adderLeadSymbol(def: ComponentDef) {
  const { width, height } = def.size;
  const datapath = def.symbol === DATAPATH_ADDER_SYMBOL;
  const body = adderBodyBounds(width, height, datapath);
  return path(def.pins.map(pin => {
    const x = width / 2 + pin.x;
    const y = height / 2 + pin.y;
    if (datapath && (y === 0 || y === height)) {
      const taper = (x - body.left) / body.width * DATAPATH_TAPER;
      return line(x, y, x, y === 0 ? body.top + taper : body.bottom - taper);
    }
    const notch = datapath ? DATAPATH_NOTCH * Math.max(0, 1 - Math.abs(pin.y) / DATAPATH_NOTCH_HALF_HEIGHT) : 0;
    const bodyX = pin.role === "in" ? body.left + notch : body.right;
    return line(x, y, bodyX, y);
  }));
}

export function datapathAdderOutline(width: number, height: number) {
  const { left, right, top, bottom } = adderBodyBounds(width, height, true);
  const cy = height / 2;
  return `M ${left} ${top} L ${right} ${top + DATAPATH_TAPER} L ${right} ${bottom - DATAPATH_TAPER} `
    + `L ${left} ${bottom} L ${left} ${cy + DATAPATH_NOTCH_HALF_HEIGHT} L ${left + DATAPATH_NOTCH} ${cy} `
    + `L ${left} ${cy - DATAPATH_NOTCH_HALF_HEIGHT} Z`;
}

export function adderContentLayout(def: ComponentDef, mirrored: boolean): SymbolContentLayout {
  const { width, height } = def.size;
  const datapath = def.symbol === DATAPATH_ADDER_SYMBOL;
  const body = adderBodyBounds(width, height, datapath);
  const cx = width / 2;
  const cy = height / 2;
  const pinFontSize = 11;
  const inset = 5;
  const pinLabels = datapath ? [] : def.pins.flatMap(pin => {
    const halfWidth = measureSymbolText(pin.label, pinFontSize) / 2;
    const x = pin.role === "in" ? body.left + inset + halfWidth : body.right - inset - halfWidth;
    return layoutSymbolContent(symbolLine([symbolTextRun(pin.label, pinFontSize)]), {
      x: mirrored ? width - x : x,
      y: cy + pin.y
    }).runs;
  });
  const titleOffset = datapath ? DATAPATH_NOTCH / 2 : 0;
  const text = datapath ? "+" : def.pins.some(pin => pin.id === "cin") ? "FA" : "HA";
  const title = layoutSymbolContent(symbolLine([symbolTextRun(text, datapath ? 20 : 16, { fontWeight: 700 })]), {
    x: cx + (mirrored ? -titleOffset : titleOffset), y: cy
  });
  return {
    bounds: { x: body.left, y: body.top, width: body.width, height: body.height },
    runs: [...title.runs, ...pinLabels],
    paths: []
  };
}
