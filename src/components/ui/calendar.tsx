"use client";

import * as React from "react";
import { DayPicker, getDefaultClassNames } from "react-day-picker";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  const d = getDefaultClassNames();
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        root: cn(d.root, "w-fit"),
        months: "relative flex flex-col gap-4 sm:flex-row",
        month: "flex w-full flex-col gap-4",
        // The arrow bar sits over the caption; let clicks through to the month/year dropdowns.
        nav: "pointer-events-none absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between",
        button_previous: cn(buttonVariants({ variant: "ghost" }), "pointer-events-auto h-8 w-8 p-0 opacity-70 hover:opacity-100"),
        button_next: cn(buttonVariants({ variant: "ghost" }), "pointer-events-auto h-8 w-8 p-0 opacity-70 hover:opacity-100"),
        month_caption: "flex h-8 items-center justify-center px-8",
        caption_label:
          props.captionLayout?.startsWith("dropdown")
            ? "flex h-8 items-center gap-1 rounded-md pl-2.5 pr-1.5 text-sm font-medium [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:opacity-60"
            : "text-sm font-medium",
        dropdowns: "flex h-8 items-center justify-center gap-1.5",
        dropdown_root:
          "relative rounded-md border border-white/10 bg-white/[0.03] transition hover:bg-white/[0.08] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40",
        dropdown: "absolute inset-0 cursor-pointer bg-popover text-popover-foreground opacity-0 [color-scheme:dark]",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 text-[0.8rem] font-normal text-muted-foreground",
        week: "mt-1 flex w-full",
        day: "relative h-9 w-9 p-0 text-center text-sm",
        day_button: cn(
          buttonVariants({ variant: "ghost" }),
          "h-9 w-9 p-0 font-normal aria-selected:opacity-100",
        ),
        selected:
          "rounded-md [&>button]:bg-primary [&>button]:text-primary-foreground [&>button:hover]:bg-primary [&>button:hover]:text-primary-foreground",
        today: "rounded-md [&>button]:ring-1 [&>button]:ring-primary/50",
        outside: "text-muted-foreground opacity-50",
        disabled: "text-muted-foreground opacity-40",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: c, ...rest }) =>
          orientation === "left" ? (
            <ChevronLeft className={cn("h-4 w-4", c)} {...rest} />
          ) : orientation === "down" ? (
            <ChevronDown className={cn("h-4 w-4", c)} {...rest} />
          ) : (
            <ChevronRight className={cn("h-4 w-4", c)} {...rest} />
          ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
