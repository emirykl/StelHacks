"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";

/**
 * One burst of confetti over the whole window, then gone.
 *
 * Drawn with framer-motion rather than a library, because it is one moment in
 * the product and the motion library is already here.
 */

const COLORS = ["#f2c94c", "#111111", "#3fae6a", "#e0533d", "#4f6df5", "#f28cb3"];

export function Confetti({ pieces = 120 }: { pieces?: number }) {
  const still = useReducedMotion();

  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, index) => {
        const angle = Math.random() * Math.PI - Math.PI; /* upwards half */
        const speed = 260 + Math.random() * 520;

        return {
          id: index,
          left: 30 + Math.random() * 40,
          x: Math.cos(angle) * speed,
          up: Math.sin(angle) * speed * 0.9,
          fall: 500 + Math.random() * 500,
          spin: (Math.random() - 0.5) * 1440,
          color: COLORS[index % COLORS.length],
          width: 6 + Math.random() * 6,
          round: Math.random() < 0.3,
          delay: Math.random() * 0.15,
          duration: 2.2 + Math.random() * 1.4,
        };
      }),
    [pieces],
  );

  if (still) {
    return null;
  }

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {bits.map((bit) => (
        <motion.span
          key={bit.id}
          className="absolute top-[45%] block"
          style={{
            left: `${bit.left}%`,
            width: bit.width,
            height: bit.round ? bit.width : bit.width * 0.45,
            borderRadius: bit.round ? "999px" : "2px",
            background: bit.color,
          }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{
            x: [0, bit.x, bit.x * 1.15],
            y: [0, bit.up, bit.up + bit.fall],
            rotate: bit.spin,
            opacity: [1, 1, 0],
          }}
          transition={{ duration: bit.duration, delay: bit.delay, ease: [0.15, 0.6, 0.4, 1], times: [0, 0.35, 1] }}
        />
      ))}
    </div>
  );
}
