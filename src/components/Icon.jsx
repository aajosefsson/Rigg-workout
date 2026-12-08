import "../icons.css";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretLeft,
  CaretRight,
  Check,
  Copy,
  Lightning,
  Play,
  Repeat,
  Timer,
  X,
} from "@phosphor-icons/react";

// All icons go through here, so the look (library, weight, size) is decided in one place
const ICONS = {
  arrowDown: ArrowDown,
  arrowLeft: ArrowLeft,
  arrowRight: ArrowRight,
  arrowUp: ArrowUp,
  caretLeft: CaretLeft,
  caretRight: CaretRight,
  check: Check,
  copy: Copy,
  lightning: Lightning,
  play: Play,
  repeat: Repeat,
  timer: Timer,
  x: X,
};

export function Icon({ name, size = "1.1em", weight = "bold", ...rest }) {
  const Glyph = ICONS[name];
  if (!Glyph) return null;
  return <Glyph className="ic" size={size} weight={weight} aria-hidden="true" {...rest} />;
}
