import Icon from './Icon';

// "4.8 (12)": the rating, and how many customers have reviewed it. Nobody yet: "New".
export function Rating({ value, count = 0 }) {
  if (value === null) return <span className="rating is-new">New</span>;
  return (
    <span className="rating">
      <Icon name="star" size={15} filled />
      <span className="sr-only">Rated </span>{value.toFixed(1)}
      {count > 0 && <small>({count}<span className="sr-only"> {count === 1 ? 'review' : 'reviews'}</span>)</small>}
    </span>
  );
}

export function StarRow({ value }) {
  return (
    <span className="star-row" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => <span key={star} className={star <= value ? 'is-on' : ''}><Icon name="star" size={15} filled /></span>)}
    </span>
  );
}

// Five radio buttons that look like stars, so keyboards and screen readers can use them.
export function StarInput({ name, legend, value, onChange }) {
  return (
    <fieldset className="star-input">
      <legend>{legend}</legend>
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className={star <= value ? 'is-on' : ''}>
          <input type="radio" name={name} value={star} checked={star === value} onChange={() => onChange(star)} />
          <Icon name="star" size={28} filled />
          <span className="sr-only">{star} {star === 1 ? 'star' : 'stars'}</span>
        </label>
      ))}
    </fieldset>
  );
}
