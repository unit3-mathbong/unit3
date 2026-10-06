import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition duration-200 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-club-green disabled:pointer-events-none disabled:opacity-50',
  { variants: { variant: { default: 'bg-club-green text-white shadow-sm', ghost: 'hover:bg-emerald-50 text-club-ink', outline: 'border border-emerald-200 bg-white text-club-ink' }, size: { default: 'h-10 px-4', icon: 'h-10 w-10' } }, defaultVariants: { variant: 'default', size: 'default' } },
);

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
});
Button.displayName = 'Button';

export { Button, buttonVariants };
