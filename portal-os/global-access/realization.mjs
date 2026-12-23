const scopes = new Map([
  ['research', {
    capability: 'research-brief',
    steps: ['Confirm audience and intended decision.', 'Review source claims and identify missing primary evidence.', 'Recommend a next step with an accountable reviewer.'],
  }],
  ['simulation', {
    capability: 'simulation-scope',
    steps: ['Define scenario inputs and decision boundary.', 'Select permitted data, a model baseline and uncertainty limits.', 'Require calibration, reproducibility and model review before execution.'],
  }],
]);
const field = (value, min, max) => typeof value === 'string' &&
  value.length <= max && value.trim().length >= min && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);

export function draftBrief(input, resources) {
  if (input?.synthetic !== true || input?.consent !== true) {
    throw new Error('Confirm that the exercise uses fictional information and approve local draft assembly.');
  }
  if (!field(input.objective, 12, 220) || !field(input.acceptance, 8, 180)) {
    throw new Error('Provide a single-line objective (12–220 characters) and an acceptance criterion (8–180 characters).');
  }
  const scope = scopes.get(input.scope);
  if (!scope) throw new Error('This requirement needs manual triage; there is no verified local drafting capability for it.');
  const resource = resources.find((item) => item.id === scope.capability && item.availability === 'local-demonstration');
  if (!resource?.references?.length) throw new Error('The capability has no verified local reference set.');
  const objective = input.objective.trim();
  const acceptance = input.acceptance.trim();
  // untrusted request text stays in a plain-text artifact
  const text = [
    'MAX — LOCAL REQUIREMENT BRIEF',
    'Synthetic rehearsal · Draft for review',
    '',
    'Objective: ' + objective,
    'Acceptance criterion: ' + acceptance,
    'Recommended capability: ' + resource.title,
    'Responsible entity: ' + resource.responsible,
    '',
    'Scope and verification plan:',
    ...scope.steps.map((step, index) => (index + 1) + '. ' + step),
    '',
    'Catalogue references:',
    ...resource.references.map((ref) => '- ' + ref.id + ' · ' + ref.title + ' (evidence: ' + ref.evidence.join(', ') + ')'),
    '',
    'Limit: ' + resource.limitations,
    'Status: Draft assembled locally. No prospect, authorization, order, payment, external execution or customer delivery was recorded.',
    '',
  ].join('\n');
  return { scope: input.scope, capability: resource.id, status: 'draft-for-review', text };
}
