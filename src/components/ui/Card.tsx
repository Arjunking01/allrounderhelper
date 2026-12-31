import { forwardRef, type HTMLAttributes } from 'react';
import { clsx } from '@/lib/utils/clsx';

export const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function Card({ className, ...props }, ref) {
  return (
    <div
      ref={ref}
      className={clsx(
        'glass-card-premium min-w-0 rounded-[20px] p-4 sm:p-6',
        className
      )}
      {...props}
    />
  );
});

export function SoftCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        'min-w-0 rounded-2xl border border-navy-200/60 dark:border-white/10 bg-white/55 dark:bg-white/[0.03] p-4 sm:p-5 backdrop-blur-md',
        className
      )}
      {...props}
    />
  );
}
