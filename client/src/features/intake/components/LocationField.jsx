/**
 * Optional location input for the report form.
 *
 * Uses Member 2's <LocationPicker> (features/locations/components/LocationPicker.jsx) when it
 * exists, otherwise a plain text input (dependency D3 in docs/WORK_BREAKDOWN.md). The glob means
 * this file compiles whether or not Member 2's component has been merged yet.
 *
 * LocationPicker contract (docs/CONTRACTS.md):
 *   <LocationPicker value={string} onChange={(sel: { locationId: number|null, name: string }) => void}
 *                   areaId={number|null} placeholder={string} id={string} />
 * Only the text is sent to the server; resolution always happens server-side.
 */
const pickers = import.meta.glob('../../locations/components/LocationPicker.jsx', { eager: true });
const LocationPicker = Object.values(pickers)[0]?.default || null;

export default function LocationField({ id, value, onChange, areaId = null, placeholder, picker = LocationPicker }) {
  if (picker) {
    const Picker = picker;
    return <Picker id={id} value={value} areaId={areaId} placeholder={placeholder} onChange={(sel) => onChange(typeof sel === 'string' ? sel : sel?.name || '')} />;
  }
  return (
    <input
      id={id}
      type="text"
      value={value}
      placeholder={placeholder}
      maxLength={200}
      autoComplete="off"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
