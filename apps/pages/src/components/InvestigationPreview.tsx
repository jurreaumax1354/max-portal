import { capabilityTargets, investigationPlan, miiPlan } from "../../../../icvs/project-plan";

export function InvestigationPreview({ name, module, mii = false }: { name: string; module: string; mii?: boolean }) {
  const plan = mii ? miiPlan(name, module) : investigationPlan(name, module);
  return <section aria-label={mii ? "MII plan" : "Investigation plan"}>
    {mii ? <p>{module} · Starting sends the objective to the research service. Use public information only. Both plans require approval before the readiness assessment.</p>
      : <p>Queue research and analysis only. Start separately in Mission Control.</p>}
    <ol>{plan.steps.map(step => <li key={step.key}>
      {step.name} · {capabilityTargets[step.capability]}
      {step.dependsOn.length > 0 && ` · requires approved ${step.dependsOn.join(", ")}`}
    </li>)}</ol>
    {mii ? <p>Queue now and start separately. Completion records a decision, without activating services.</p>
      : <p>Review both results before deciding whether to accept the investigation.</p>}
  </section>;
}
