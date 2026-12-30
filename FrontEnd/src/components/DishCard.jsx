import { money } from '../lib/format';
import FoodImage from './FoodImage';
import Icon from './Icon';
import Quantity from './Quantity';
import { Rating } from './Stars';

export default function DishCard({ dish, quantity, isFavorite, onOpen, onAdd, onChange, onFavorite }) {
  return (
    <article className="dish">
      <div className="dish-photo">
        <FoodImage id={dish.image} alt="" loading="lazy" />
        {dish.tag && <span className="dish-tag">{dish.tag}</span>}
        <button
          type="button"
          className="round-button dish-heart"
          aria-label={isFavorite ? `Remove ${dish.name} from saved dishes` : `Save ${dish.name}`}
          aria-pressed={isFavorite}
          onClick={() => onFavorite(dish)}
        ><Icon name="heart" size={19} filled={isFavorite} /></button>
      </div>
      <div className="dish-body">
        <div className="dish-title">
          {/* The button's area covers the card, so the whole card opens the dish. */}
          <h3><button type="button" className="dish-open" onClick={() => onOpen(dish)}>{dish.name}</button></h3>
          <Rating value={dish.rating} count={dish.reviewCount} />
        </div>
        <p className="dish-where">{dish.restaurant} · {dish.time}</p>
        <p className="dish-text">{dish.description}</p>
        <div className="dish-buy">
          <strong>{money(dish.price)}</strong>
          {quantity
            ? <Quantity item={{ ...dish, quantity }} onChange={onChange} />
            : <button type="button" className="add-button" onClick={() => onAdd(dish)} aria-label={`Add ${dish.name} to cart`}><Icon name="plus" size={17} />Add</button>}
        </div>
      </div>
    </article>
  );
}
