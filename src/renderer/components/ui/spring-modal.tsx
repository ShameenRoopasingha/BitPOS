import React from "react";
import { AnimatePresence, motion, useMotionValue, useMotionTemplate } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { cn } from "@/renderer/lib/utils";

interface SpringModalProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

export const SpringModal = ({ isOpen, setIsOpen, children, className }: SpringModalProps) => {
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const background = useMotionTemplate`radial-gradient(400px circle at ${mouseX}px ${mouseY}px, rgba(168,85,247,0.8), transparent 40%)`;

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const { left, top } = containerRef.current.getBoundingClientRect();
    mouseX.set(e.clientX - left);
    mouseY.set(e.clientY - top);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsOpen(false)}
          className="bg-background/20 backdrop-blur-md p-4 md:p-8 fixed inset-0 z-[100] grid place-items-center overflow-y-auto"
        >
          <motion.div
            ref={containerRef}
            onMouseMove={handleMouseMove}
            initial={{ scale: 0.8, opacity: 0, y: 50 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0, y: 50 }}
            transition={{ type: "spring", bounce: 0.3, duration: 0.5 }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "relative bg-background/40 dark:bg-background/30 backdrop-blur-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.3)] text-card-foreground w-full max-w-lg rounded-2xl overflow-hidden group",
              className
            )}
          >
            {/* Interactive Mouse Glow Border */}
            <div className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden p-[1.5px] mask-border z-50">
                <motion.div 
                    className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500" 
                    style={{ background }}
                />
                {/* Subtle slow fallback glow when mouse is not hovering */}
                <div className="absolute inset-[-100%] animate-[spin_8s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,transparent_0%,rgba(168,85,247,0.2)_50%,transparent_100%)] group-hover:opacity-0 transition-opacity duration-500" />
            </div>

            <div className="relative w-full h-full">
              {/* Close Button */}
              <button
                onClick={() => setIsOpen(false)}
                className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors z-10 bg-background/50 p-1 rounded-full backdrop-blur-sm border border-border/50"
              >
                <X size={20} />
              </button>
              
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
