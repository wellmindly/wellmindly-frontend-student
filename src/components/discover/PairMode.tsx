import { useId } from "react";
import { motion } from "framer-motion";
import { tween } from "../../lib/motion";
import { cn } from "../../lib/cn";
import type { PairOption } from "./types";

interface PairModeProps {
  pair: PairOption[];
  selected?: string;
  onPick: (v: string) => void;
}

export function PairMode({ pair, selected, onPick }: PairModeProps) {
  const groupId = useId();
  return (
    <div>
      <h2 id={groupId} className="mb-4 text-sm font-semibold text-ink-600">
        Which pulls you more?
      </h2>
      <div role="group" aria-labelledby={groupId} className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4">
        {pair.map((opt) => (
          <motion.button
            key={opt.v}
            type="button"
            onClick={() => onPick(opt.v)}
            aria-pressed={selected === opt.v}
            className={cn(
              "flex min-h-[64px] cursor-pointer items-center justify-center rounded-2xl border p-4 text-center font-display text-lg font-semibold transition-colors sm:min-h-[120px] sm:p-7",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
              selected === opt.v
                ? "border-plum-500 bg-plum-50 text-plum-700"
                : "border-line bg-card text-ink-900 hover:border-plum-400",
            )}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
            transition={tween.base}
          >
            {opt.label}
          </motion.button>
        ))}
      </div>
    </div>
  );
}
