'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/** A small rise as a block comes into view. The block is never hidden, so nothing is blank before it moves. */
export default function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const still = useReducedMotion();
  return (
    <motion.div className={className} initial={false} whileInView={still ? undefined : { y: [18, 0] }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}
