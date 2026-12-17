import { useEffect, useState } from 'react';

/**
 * Returns a debounced copy of a fast-changing value.
 * The returned value only updates after `delay` ms without further changes.
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
