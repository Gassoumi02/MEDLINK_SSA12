import { useEffect, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { pageVariants } from './motion';

/** Page wrapper: sets document.title and plays the fade + 8 px rise transition. */
export function Page({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  useEffect(() => {
    document.title = `${title} · MediLink`;
  }, [title]);
  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className={className}>
      {children}
    </motion.div>
  );
}
