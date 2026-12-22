import React from "react";
import { daysSince, formatIsoDate } from "../dates";

type ReferenceDateProps = { date?: string | null; maxAgeDays?: number };

/** Data de referencia do preco, com destaque quando passa do atraso tolerado. */
export default function ReferenceDate({ date, maxAgeDays = 5 }: ReferenceDateProps) {
  const age = daysSince(date);
  const stale = age !== null && age > maxAgeDays;
  return (
    <span className={`text-[11px] tabular-nums whitespace-nowrap ${stale ? "text-[#e9c349] font-bold" : "text-[#9ea39d]"}`}>
      Ref. {formatIsoDate(date)}
      {stale ? ` · atrasado ${age} dias` : ""}
    </span>
  );
}
