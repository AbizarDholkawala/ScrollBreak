import React, { useEffect, useRef, useState } from 'react';

interface AnimatedCounterProps {
  value: number;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  className = '',
}) => {
  const [displayValue, setDisplayValue] = useState(value);
  const [animating, setAnimating] = useState(false);
  const prevRef = useRef(value);

  useEffect(() => {
    if (prevRef.current === value) return;
    prevRef.current = value;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayValue(value);
      return;
    }

    setAnimating(true);
    const timeout = window.setTimeout(() => {
      setDisplayValue(value);
      setAnimating(false);
    }, 110);

    return () => window.clearTimeout(timeout);
  }, [value]);

  return (
    <span
      className={`inline-block tabular-nums transition-all duration-150 ${
        animating ? '-translate-y-0.5 opacity-40' : 'translate-y-0 opacity-100'
      } ${className}`}
    >
      {displayValue}
    </span>
  );
};
