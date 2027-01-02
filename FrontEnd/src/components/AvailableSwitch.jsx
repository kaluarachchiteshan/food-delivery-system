export default function AvailableSwitch({ dish, disabled, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dish.available}
      aria-label={`${dish.name} available`}
      className="switch"
      disabled={disabled}
      onClick={() => onToggle(dish)}
    ><i />{dish.available ? 'Available' : 'Sold out'}</button>
  );
}
