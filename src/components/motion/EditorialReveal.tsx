"use client";

import { type ReactNode } from "react";
import { motion } from "framer-motion";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";

/**
 * EditorialReveal — animejs.com / awwwards.com precision entrance
 * Compositor-only (opacity + transform), fires once, honors reduced motion.
 */
export function EditorialReveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const { settings } = useReaderSettings();

  if (settings.reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{
        duration: 0.52,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
