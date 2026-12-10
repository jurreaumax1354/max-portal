import { useId } from "react";
import "./sports-portal.css";

export type LeagueFilterValue = "ALL" | "NFL" | "NBA";

export interface LeagueFilterBarProps {
  selectedLeague: LeagueFilterValue;
  onSelectLeague: (league: LeagueFilterValue) => void;
  counts?: Partial<Record<LeagueFilterValue, number>>;
}

const LEAGUES: LeagueFilterValue[] = ["ALL", "NFL", "NBA"];

export default function LeagueFilterBar({ selectedLeague, onSelectLeague, counts }: LeagueFilterBarProps) {
  const id = useId();
  return <div className="sports-portal__league-filter" role="group" aria-label="Filter games by league">
    {LEAGUES.map((league) => {
      const active = selectedLeague === league;
      const label = league === "ALL" ? "All Leagues" : league;
      return <button key={`${id}-${league}`} type="button" aria-pressed={active}
        className={`sports-portal__league-tab${active ? " sports-portal__league-tab--active" : ""}`}
        onClick={() => onSelectLeague(league)}>
        <span>{label}</span>{typeof counts?.[league] === "number" && <span className="sports-portal__league-count">{counts[league]}</span>}
      </button>;
    })}
  </div>;
}
