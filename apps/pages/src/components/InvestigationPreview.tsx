import { capabilityTargets, investigationPlan } from "../../../../icvs/project-plan";

export function InvestigationPreview({ name, module }: { name: string; module: string }) {
  const plan = investigationPlan(name, module);
  return <section aria-label="Investigation plan">
    <p>Queue research and analysis only. Start separately in Mission Control.</p>
    <ol>{plan.steps.map(step => <li key={step.key}>
      {step.name} · {capabilityTargets[step.capability]}
      {step.dependsOn.length > 0 && ` · requires approved ${step.dependsOn.join(", ")}`}
    </li>)}</ol>
    <p>Review both results before deciding whether to accept the investigation.</p>
  </section>;
}
