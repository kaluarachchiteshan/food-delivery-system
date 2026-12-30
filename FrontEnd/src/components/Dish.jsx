import { MAX_QUANTITY } from '../lib/cart';
import { money } from '../lib/format';
import FoodImage from './FoodImage';
import Icon from './Icon';
import { Rating } from './Stars';

// The round button on a dish photo: a plus, or how many are in the cart.
function QuickAdd({ dish, quantity = 0, onAdd }) {
  return (
    <button
      type="button"
      className={`quick-add ${quantity ? 'has-count' : ''}`}
      disabled={quantity >= MAX_QUANTITY}
      onClick={() => onAdd(dish)}
      aria-label={quantity ? `Add another ${dish.name}, ${quantity} in your cart` : `Add ${dish.name} to cart`}
    >{quantity ? <b key={quantity}>{quantity}</b> : <Icon name="plus" size={21} />}</button>
  );
}

// `actions` is { quantities, favorites, onOpen, onAdd, onFavorite } from App.
// The name's button covers the whole card, so a click anywhere opens the dish.
export function DishTile({ dish, actions }) {
  const isFavorite = actions.favorites.includes(dish.id);
  return (
    <article className="tile">
      <div className="tile-photo">
        <FoodImage id={dish.image} width={480} alt="" loading="lazy" />
        {dish.tag && <span className="tag">{dish.tag}</span>}
        <button
          type="button"
          className="heart"
          aria-label={isFavorite ? `Remove ${dish.name} from saved dishes` : `Save ${dish.name}`}
          aria-pressed={isFavorite}
          onClick={() => actions.onFavorite(dish)}
        ><Icon name="heart" size={19} filled={isFavorite} /></button>
        <QuickAdd dish={dish} quantity={actions.quantities.get(dish.id)} onAdd={actions.onAdd} />
      </div>
      <h3><button type="button" className="cover-link" onClick={() => actions.onOpen(dish)}>{dish.name}</button></h3>
      <p className="tile-where">{dish.restaurant}</p>
      <p className="tile-price"><strong>{money(dish.price)}</strong><Rating value={dish.rating} count={dish.reviewCount} /></p>
    </article>
  );
}

export function DishRow({ dish, actions }) {
  return (
    <article className="dish-row">
      <div>
        <h3><button type="button" className="cover-link" onClick={() => actions.onOpen(dish)}>{dish.name}</button></h3>
        <p className="tile-price"><strong>{money(dish.price)}</strong><Rating value={dish.rating} count={dish.reviewCount} /></p>
        <p className="dish-text">{dish.description}</p>
      </div>
      <div className="row-photo">
        <FoodImage id={dish.image} width={320} alt="" loading="lazy" />
        <QuickAdd dish={dish} quantity={actions.quantities.get(dish.id)} onAdd={actions.onAdd} />
      </div>
    </article>
  );
}
