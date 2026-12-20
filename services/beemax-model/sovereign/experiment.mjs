// WP002 research candidate. No service bindings, persistence or ICV dispatch.
import { Kernel, SimulationEngine } from "max-core";

function validate(event, world) {
  const withdrawal = Object.hasOwn(event, "withdraw");
  const fields = withdrawal
    ? "id,kind,withdraw,world"
    : "context,id,kind,value,world";
  const validId = (id) =>
    typeof id === "string" && /^[a-z][a-z0-9-]{0,30}$/.test(id);
  if (
    Object.keys(event).sort().join(",") !== fields ||
    event.kind !== "synthetic" ||
    event.world !== world ||
    !validId(event.id) ||
    (withdrawal
      ? !validId(event.withdraw)
      : !["open", "closed"].includes(event.context) ||
        ![0, 1].includes(event.value))
  )
    throw Error("Invalid or out-of-scope synthetic event");
}

// Class B: independent conditional counts retain opposing evidence, never vote it away.
function chart(events, context) {
  const observations = events.filter((e) => e.context === context);
  const support = observations.filter((e) => e.value === 1).length;
  const counter = observations.length - support;
  return {
    support,
    counter,
    mass: (support + 1) / (observations.length + 2),
    stance: !observations.length
      ? "unknown"
      : support && counter
        ? "abstain"
        : support
          ? "support"
          : "counter",
  };
}

function step(state, { inputs: event, tick }) {
  const world = state.identity.id;
  validate(event, world);
  const active = state.active.slice();
  if (event.withdraw) {
    const index = active.findIndex((e) => e.id === event.withdraw);
    if (index < 0) throw Error("No active source to withdraw");
    active.splice(index, 1);
  } else active.push(event);
  const open = chart(active, "open"),
    closed = chart(active, "closed");
  // Class C probe: two local coordinates, asymmetric conditioning and mixing.
  // The counterfactual order comparison never changes the B evidence.
  const p = open.mass,
    q = closed.mass;
  const tilt = (x) => (2 * x) / (1 + x);
  const mix = (x) => (x + q) / 2;
  const exchange = [open, closed].some((c) =>
    ["unknown", "abstain"].includes(c.stance),
  )
    ? null
    : { tiltThenMix: mix(tilt(p)), mixThenTilt: tilt(mix(p)) };
  return {
    identity: state.identity,
    revision: tick + 1,
    active,
    open,
    closed,
    exchange,
  };
}

export async function experiment({ world, events }) {
  if (
    !["north", "south"].includes(world) ||
    !Array.isArray(events) ||
    !events.length ||
    events.length > 32
  )
    throw Error("Unknown world or event budget exceeded");
  const kernel = new Kernel();
  const identity = kernel.identities.create({
    id: world,
    type: "synthetic-world",
    version: "wp002.1",
    lineage: ["fixture-v1"],
    status: "experimental",
    createdAt: 0,
    updatedAt: 0,
  });
  const engine = new SimulationEngine({
    id: "beemax-lab:" + world,
    version: identity.version,
    dependencies: identity.lineage,
    confidence: 0,
    initial: { identity, revision: 0, active: [] },
    step,
  });
  await kernel.boot();
  try {
    for (const [expectedTick, inputs] of events.entries()) {
      validate(inputs, world);
      const transition = { id: inputs.id, expectedTick, inputs };
      kernel.scheduler.schedule(() => engine.advanceOnce(transition), 1000);
      kernel.scheduler.advance(1000);
      if (!engine.advanceOnce(transition).replayed)
        throw Error("Retry was not idempotent");
    }
    return {
      kind: "simulation",
      replay: engine.verifyReplay(),
      trace: engine.exportProvenance(),
    };
  } finally {
    await kernel.shutdown();
  }
}
