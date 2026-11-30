import type { Transition, Variants } from 'framer-motion';

/** UI-SPEC spring. framer-motion's MotionConfig reducedMotion="user" turns it off when asked. */
export const spring: Transition = { type: 'spring', stiffness: 380, damping: 32 };
export const softSpring: Transition = { type: 'spring', stiffness: 260, damping: 30 };

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.25, 0.1, 0.25, 1] } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

export const listVariants: Variants = {
  animate: { transition: { staggerChildren: 0.03 } },
};

export const itemVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: spring },
};

export const press = { scale: 0.97 };
