import { CommandOverview } from "../components/CommandOverview";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { BemaxOperations } from "../components/bemax/BemaxOperations";
import { BemaxCommandOperations } from "../components/bemax/BemaxCommandOperations";
import { useGovernor } from "../layouts/GovernorLayout";

export default function BemaxConsole() {
  const { role } = useGovernor();
  return (
    <section className="page-shell bemax-console">
      <BemaxOperations>
        {(health) => (
          <>
            <CommandOverview health={health} />
            <div className="page-heading">
              <div>
                <div className="eyebrow">BE-MAX · INTELLIGENCE WORKSPACE</div>
                <h2>
                  BEEMAX Console<span className="title-dot">.</span>
                </h2>
                <p>
                  Reason through the active workspace, inspect the evidence, and
                  review governed actions.
                </p>
              </div>
              <Link className="button" to="/hud">
                <Icon name="external" size={16} />
                Open Spatial HUD
              </Link>
            </div>
            <section
              className="panel bemax-work-areas"
              aria-labelledby="bemax-work-areas"
            >
              <h2 id="bemax-work-areas">Investigation &amp; decisions</h2>
              <ul>
                <li>
                  <strong>Research &amp; workflows</strong>
                  <p>
                    {role === "Governor" ? (
                      <>
                        Use{" "}
                        <Link to="/portal/mission-control">
                          Mission Control
                        </Link>{" "}
                        to inspect project research and workflow outcomes.
                      </>
                    ) : (
                      "Research workflows are managed in Mission Control by the Governor."
                    )}
                  </p>
                </li>
                <li>
                  <strong>Recommendations</strong>
                  <p>
                    Review{" "}
                    <Link to="/recommendations">Portal recommendations</Link>{" "}
                    and their recorded inputs.
                  </p>
                </li>
                <li>
                  <strong>Evaluation &amp; verification</strong>
                  <p>
                    {role === "Governor" ? (
                      <>
                        Inspect available replay and verification records in{" "}
                        <Link to="/beemax/architect">MAX-CORE Architect</Link>.
                      </>
                    ) : (
                      "Kernel verification records are scoped to the Governor."
                    )}{" "}
                    Project-wide evaluation is not connected.
                  </p>
                </li>
                <li>
                  <strong>Governor decisions</strong>
                  <p>
                    <Link to="/approvals">Open approvals</Link> to review
                    recorded decisions within your staff permissions.
                  </p>
                </li>
              </ul>
            </section>
          </>
        )}
      </BemaxOperations>
      <BemaxCommandOperations />
    </section>
  );
}
