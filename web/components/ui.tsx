"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

// -------- Button --------
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
};
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", className, ...props }, ref) => {
    const base =
      "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ink-900 focus:ring-offset-1 focus:ring-offset-ink-50";
    const variants = {
      primary: "bg-ink-900 text-ink-50 hover:bg-ink-800 border border-ink-900",
      secondary: "bg-white text-ink-900 hover:bg-ink-100 border border-ink-200",
      ghost: "text-ink-700 hover:bg-ink-100 border border-transparent",
      danger: "bg-accent-red text-white hover:bg-red-800 border border-accent-red",
    };
    const sizes = {
      sm: "px-3 py-1.5 text-xs",
      md: "px-4 py-2 text-sm",
      lg: "px-5 py-2.5 text-base",
    };
    return <button ref={ref} className={cn(base, variants[variant], sizes[size], className)} {...props} />;
  },
);
Button.displayName = "Button";

// -------- Card --------
export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "bg-white border border-ink-200 rounded-lg shadow-[0_1px_0_rgba(0,0,0,0.02)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
export function CardHeader({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4 border-b border-ink-200", className)} {...props}>{children}</div>;
}
export function CardBody({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...props}>{children}</div>;
}
export function CardTitle({ className, children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("font-serif text-xl text-ink-900", className)} {...props}>{children}</h3>;
}
export function CardDescription({ className, children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-ink-500 mt-1", className)} {...props}>{children}</p>;
}

// -------- Input --------
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "w-full bg-white border border-ink-200 rounded-md px-3 py-2 text-sm text-ink-900",
        "placeholder:text-ink-400 focus:outline-none focus:border-ink-600 focus:ring-1 focus:ring-ink-600",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full bg-white border border-ink-200 rounded-md px-3 py-2 text-sm text-ink-900",
        "placeholder:text-ink-400 focus:outline-none focus:border-ink-600 focus:ring-1 focus:ring-ink-600 font-sans",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

// -------- Label --------
export function Label({ className, children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn("block text-xs font-medium uppercase tracking-wider text-ink-600 mb-1.5", className)} {...props}>
      {children}
    </label>
  );
}

// -------- Select (native for simplicity) --------
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "w-full bg-white border border-ink-200 rounded-md px-3 py-2 text-sm text-ink-900",
        "focus:outline-none focus:border-ink-600 focus:ring-1 focus:ring-ink-600",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = "Select";

// -------- Badge --------
export function Badge({
  children,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  variant?: "default" | "pass" | "warn" | "fail" | "na";
  className?: string;
}) {
  const variants = {
    default: "bg-ink-100 text-ink-700 border border-ink-200",
    pass: "verdict-pass border",
    warn: "verdict-warn border",
    fail: "verdict-fail border",
    na: "verdict-na border",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium uppercase tracking-wider",
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

// -------- Table --------
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th className={cn("text-left font-medium text-xs uppercase tracking-wider text-ink-500 px-3 py-2 border-b border-ink-200", className)}>
      {children}
    </th>
  );
}
export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2.5 border-b border-ink-100 text-ink-800", className)}>{children}</td>;
}

// -------- Empty state --------
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-full bg-ink-100 mb-4 flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-dashed border-ink-400" />
      </div>
      <h3 className="font-serif text-2xl text-ink-900 mb-2">{title}</h3>
      {description && <p className="text-sm text-ink-500 max-w-sm mb-6">{description}</p>}
      {action}
    </div>
  );
}
