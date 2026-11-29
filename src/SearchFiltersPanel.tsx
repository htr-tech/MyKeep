import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Calendar, Tag, X } from "lucide-react";
import { useI18n } from "./i18n";
import { EMPTY_DATES, validDateRange } from "./listFilters";
import type { DateRange } from "./listFilters";

export function ListFilters({ dates: appliedDates, onDates, selectedLabel, onClearLabel, sortControl }: {
  dates: DateRange; onDates: (range: DateRange) => void; selectedLabel?: string; onClearLabel?: () => void; sortControl?: ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [dates, setDates] = useState(appliedDates);
  useEffect(() => { setDates(appliedDates); }, [appliedDates]);
  const hasActiveDates = Boolean(appliedDates.from || appliedDates.to);
  return <div className="list-filters">
    <div className="filter-bar">
      <div className="filter-toggles">
        <button
          type="button"
          className={`filter-toggle${open || hasActiveDates ? " active" : ""}`}
          aria-expanded={open}
          onClick={() => setOpen((cur) => !cur)}
        >
          <Calendar size={14} strokeWidth={2} />
          {t("Date filters")}
        </button>
        {hasActiveDates && <div className="filter-active" role="status">
          <span>{t(appliedDates.field === "created" ? "Created" : "Updated")}: {appliedDates.from || "…"} – {appliedDates.to || "…"}</span>
          <button type="button" aria-label={t("Clear dates")} title={t("Clear dates")} onClick={() => { setDates(EMPTY_DATES); onDates(EMPTY_DATES); }}><X size={12} strokeWidth={2.4} /></button>
        </div>}
        {selectedLabel && <div className="filter-active" role="status">
          <Tag size={12} strokeWidth={2.2} aria-hidden="true" />
          <span>{selectedLabel}</span>
          <button type="button" aria-label={t("Clear label")} title={t("Clear label")} onClick={onClearLabel}><X size={12} strokeWidth={2.4} /></button>
        </div>}
      </div>
      {sortControl}
    </div>
    {open && <div className="filter-panel">
      <form className="date-filter" onSubmit={(event) => { event.preventDefault(); if (validDateRange(dates)) { onDates({ ...dates }); setOpen(false); } }}>
        <label>{t("Date field")}<select aria-label={t("Date field")} value={dates.field} onChange={(event) => setDates({ ...dates, field: event.target.value as DateRange["field"] })}>
          <option value="created">{t("Created")}</option><option value="updated">{t("Updated")}</option>
        </select></label>
        <label>{t("From date")}<input type="date" min="0001-01-01" max="9998-12-31" value={dates.from} onChange={(event) => setDates({ ...dates, from: event.target.value })} /></label>
        <label>{t("Through date")}<input type="date" min="0001-01-01" max="9998-12-31" value={dates.to} onChange={(event) => setDates({ ...dates, to: event.target.value })} /></label>
        <button type="submit" className="primary" disabled={!validDateRange(dates)}>{t("Apply")}</button>
        <button type="button" onClick={() => { setDates(EMPTY_DATES); onDates(EMPTY_DATES); setOpen(false); }}>{t("Clear dates")}</button>
        {!validDateRange(dates) && <p role="alert">{t("The start date must be on or before the end date.")}</p>}
      </form>
      <small>{t("Uses this device's time zone, including the entire end date.")}</small>
    </div>}
  </div>;
}
