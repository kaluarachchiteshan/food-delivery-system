import { useEffect, useState } from 'react';
import { api } from '../api';
import { MAX_QUANTITY } from '../lib/cart';
import { money, plural, shortDate } from '../lib/format';
import Dialog from './Dialog';
import FoodImage from './FoodImage';
import Icon from './Icon';
import Quantity from './Quantity';
import { Rating, StarRow } from './Stars';

function Reviews({ dish }) {
  const [reviews, setReviews] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    api(`/api/dishes/${encodeURIComponent(dish.id)}/reviews`)
      .then((data) => { if (current) setReviews(data.reviews); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [dish.id]);

  if (failed) return <p className="muted">The reviews could not be loaded.</p>;
  if (!reviews) return <p className="muted">Loading reviews...</p>;
  if (!reviews.length) return <p className="muted">No reviews yet. Order it and be the first to rate it.</p>;
  return (
    <ul className="review-list">
      {reviews.map((review) => (
        <li key={review.id}>
          <div><strong>{review.author}</strong><StarRow value={review.rating} /><small>{shortDate(review.createdAt)}</small></div>
          {review.comment && <p>{review.comment}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function DishDialog({ dish, inCart, isFavorite, onClose, onAdd, onFavorite }) {
  const [quantity, setQuantity] = useState(1);
  const room = MAX_QUANTITY - inCart;
  const change = (id, amount) => setQuantity((current) => Math.min(Math.max(current + amount, 1), Math.max(room, 1)));

  return (
    <Dialog centered label={dish.name} className="dish-dialog" onClose={onClose}>
      <div className="dish-dialog-photo"><FoodImage id={dish.image} width={900} alt={dish.name} /></div>
      <button type="button" className="round-button dialog-close" onClick={onClose} aria-label="Close"><Icon name="close" size={19} /></button>
      <div className="dish-dialog-body">
        <p className="muted">{dish.restaurant}</p>
        <h2>{dish.name}</h2>
        <div className="dish-facts">
          <Rating value={dish.rating} count={dish.reviewCount} />
          <span><Icon name="clock" size={16} />{dish.time}</span>
          <button type="button" className="link-button" aria-pressed={isFavorite} onClick={() => onFavorite(dish)}>
            <Icon name="heart" size={17} filled={isFavorite} />{isFavorite ? 'Saved' : 'Save'}
          </button>
        </div>
        <p>{dish.description}</p>
        <h3>Reviews</h3>
        <Reviews key={dish.id} dish={dish} />
      </div>
      <div className="dish-dialog-buy">
        <Quantity item={{ ...dish, quantity }} onChange={change} />
        <button type="button" className="primary-button" disabled={room < 1} onClick={() => onAdd(dish, quantity)}>
          {room < 1 ? `You have the most we allow (${MAX_QUANTITY})` : `Add ${quantity} · ${money(dish.price * quantity)}`}
        </button>
      </div>
      {inCart > 0 && <p className="dish-in-cart">{plural(inCart, 'portion')} already in your cart</p>}
    </Dialog>
  );
}
