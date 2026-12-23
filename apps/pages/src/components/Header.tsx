import { useGovernor } from "../layouts/GovernorLayout";
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { Icon } from "./Icon";

export function Header({
  group,
  title,
  companion,
}: {
  group: string;
  title: string;
  companion: React.ReactNode;
}) {
  const { role } = useGovernor();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  return (
    <header className="header portal-header">
      <div className="breadcrumb">
        <Icon name="globe" size={16} />
        <span>{title === "BE-MAX" ? "Workspace" : group}</span>
        <span aria-hidden="true">/</span>
        <strong>{title === "BE-MAX" ? "Command center" : title}</strong>
      </div>
      <div className="header-actions">
        <form
          className="global-search"
          onSubmit={(event) => {
            event.preventDefault();
            navigate(`/portfolio?q=${encodeURIComponent(search)}`);
          }}
        >
          <Icon name="search" size={16} />
          <input
            aria-label="Search portfolio"
            placeholder="Search portfolio…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </form>
        <Link
          className="notification-link"
          to="/approvals"
          aria-label="Open approvals"
        >
          <Icon name="bell" />
        </Link>
        {companion}
        <Link
          to="/settings"
          className="os-user"
          aria-label="Identity and access settings"
        >
          <span>{role[0]}</span>
          {role}
          <Icon name="down" size={14} />
        </Link>
      </div>
    </header>
  );
}
