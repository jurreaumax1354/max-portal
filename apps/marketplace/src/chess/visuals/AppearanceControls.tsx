import { boardFinishes, collections, environments, type BoardAppearance } from "./presets";

export default function AppearanceControls({ value, change }: { value: BoardAppearance; change: (next: BoardAppearance) => void }) {
  return <fieldset className="chess-looks">
    <legend>Board appearance</legend>
    <div className="chess-looks-options">
      <label>Piece collection
        <select value={value.collection} onChange={event => {
          const next = event.currentTarget.value;
          if (Object.hasOwn(collections, next)) change({ ...value, collection: next as BoardAppearance["collection"] });
        }}>
          {Object.entries(collections).map(([id, collection]) => <option key={id} value={id}>{collection.label}</option>)}
        </select>
      </label>
      <label>Environment
        <select value={value.environment} onChange={event => {
          const next = event.currentTarget.value;
          if (Object.hasOwn(environments, next)) change({ ...value, environment: next as BoardAppearance["environment"] });
        }}>
          {Object.entries(environments).map(([id, environment]) => <option key={id} value={id}>{environment.label}</option>)}
        </select>
      </label>
      <label>Board finish
        <select value={value.finish} onChange={event => {
          const next = event.currentTarget.value;
          if (next === "environment" || Object.hasOwn(boardFinishes, next)) change({ ...value, finish: next as BoardAppearance["finish"] });
        }}>
          <option value="environment">Environment default</option>
          {Object.entries(boardFinishes).map(([id, finish]) => <option key={id} value={id}>{finish.label}</option>)}
        </select>
      </label>
    </div>
    <p>{environments[value.environment].description} The board finish also applies to 2D. Piece collections are 3D only.</p>
  </fieldset>;
}
