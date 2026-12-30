import { useState } from 'react';
import { money, plural } from '../lib/format';
import { SAVED, SORTS, findDishes, findKitchens, groupByCategory } from '../lib/menu';
import { Link } from '../lib/router';
import { DishTile } from './Dish';
import FoodImage from './FoodImage';
import Icon from './Icon';
import MenuState from './MenuState';
import Shelf from './Shelf';
import { Rating } from './Stars';

function KitchenCard({ kitchen, pricing }) {
  return (
    <article className="kitchen-card">
      <div className="kitchen-photo"><FoodImage id={kitchen.image} width={720} alt="" loading="lazy" /></div>
      <div className="kitchen-line">
        <h3><Link className="cover-link" to={kitchen.path}>{kitchen.name}</Link></h3>
        <Rating value={kitchen.rating} count={kitchen.reviewCount} />
      </div>
      <p>{kitchen.time} · {money(pricing.deliveryFee)} delivery</p>
      <p>{kitchen.categories.map(({ name }) => name).join(', ')}</p>
    </article>
  );
}

function Banners({ pricing, isOfferApplied, onOffer, onSurprise }) {
  return (
    <section className="banners" aria-label="Offers">
      <div className="banner is-leaf">
        <div><h2>10% off your order</h2><p>With code CRAVE10</p><button type="button" className="primary-button is-small" onClick={onOffer} disabled={isOfferApplied}>{isOfferApplied ? 'Applied to your cart' : 'Use the code'}</button></div>
        <FoodImage id="photo-1574071318508-1cdbab80d002" width={900} alt="" fetchPriority="high" />
      </div>
      <div className="banner is-turmeric">
        <div><h2>Can’t decide?</h2><p>Let us pick a dish for you</p><button type="button" className="primary-button is-small is-dark" onClick={onSurprise}><Icon name="dice" size={18} />Surprise me</button></div>
        <FoodImage id="photo-1512621776951-a57141f2eefd" width={500} alt="" />
      </div>
      <div className="banner is-mint">
        <div><h2>Free delivery</h2><p>On orders from {money(pricing.freeDeliveryAt)}, from as many kitchens as you like</p></div>
        <Icon name="scooter" size={92} />
      </div>
    </section>
  );
}

function Results({ dishes, kitchens, pricing, filters, onFilters, actions }) {
  const [sort, setSort] = useState('recommended');
  const { category, search } = filters;
  const foundKitchens = category ? [] : findKitchens(kitchens, search);
  const found = findDishes(dishes, { ...filters, sort, favorites: actions.favorites });
  const nothingSaved = category === SAVED && !dishes.some((dish) => actions.favorites.includes(dish.id));
  const title = search.trim() ? `Results for “${search.trim()}”` : category === SAVED ? 'Saved dishes' : category;

  if (!found.length && !foundKitchens.length) {
    return (
      <div className="empty">
        <h3>{nothingSaved ? 'Nothing saved yet' : `No match${search.trim() && ` for “${search.trim()}”`}`}</h3>
        <p>{nothingSaved ? 'Tap the heart on a dish to keep it here.' : 'Check the spelling, or try something broader like “pizza”.'}</p>
        <button type="button" className="primary-button" onClick={() => onFilters({ category: '', search: '' })}>Show everything</button>
      </div>
    );
  }
  return (
    <>
      <div className="section-head">
        <h2>{title}</h2>
        <label className="sort">Sort by
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {foundKitchens.length > 0 && <div className="kitchen-grid is-results">{foundKitchens.map((kitchen) => <KitchenCard key={kitchen.name} kitchen={kitchen} pricing={pricing} />)}</div>}
      <p className="muted results-count" aria-live="polite">{plural(found.length, 'dish', 'dishes')}</p>
      <div className="tile-grid">{found.map((dish) => <DishTile key={dish.id} dish={dish} actions={actions} />)}</div>
    </>
  );
}

export default function HomePage({ menu, kitchens, filters, onFilters, recentDishes, isOfferApplied, onOffer, onSurprise, onRetry, actions }) {
  const { dishes, pricing } = menu;
  const { category, search } = filters;
  if (menu.status !== 'ready') return <MenuState menu={menu} onRetry={onRetry} />;

  const topRated = dishes.filter((dish) => dish.rating !== null).sort(SORTS.rating.compare).slice(0, 10);
  const choose = (name) => onFilters({ category: category === name ? '' : name, search: '' });

  return (
    <>
      <div className="categories" role="group" aria-label="Categories">
        {groupByCategory(dishes).map(({ name, image }) => (
          <button key={name} type="button" className="category" aria-pressed={category === name} onClick={() => choose(name)}>
            <span><FoodImage id={image} width={160} alt="" /></span>{name}
          </button>
        ))}
        <button type="button" className="category" aria-pressed={category === SAVED} onClick={() => choose(SAVED)}>
          <span><Icon name="heart" size={25} filled={category === SAVED} /></span>{SAVED}
        </button>
      </div>

      {category || search.trim() ? (
        <Results dishes={dishes} kitchens={kitchens} pricing={pricing} filters={filters} onFilters={onFilters} actions={actions} />
      ) : (
        <>
          <Banners pricing={pricing} isOfferApplied={isOfferApplied} onOffer={onOffer} onSurprise={onSurprise} />
          {recentDishes.length > 0 && <Shelf title="Order again">{recentDishes.map((dish) => <DishTile key={dish.id} dish={dish} actions={actions} />)}</Shelf>}
          <section>
            <div className="section-head"><h2>All kitchens</h2></div>
            <div className="kitchen-grid">{kitchens.map((kitchen) => <KitchenCard key={kitchen.name} kitchen={kitchen} pricing={pricing} />)}</div>
          </section>
          <Shelf title="Top rated dishes">{topRated.map((dish) => <DishTile key={dish.id} dish={dish} actions={actions} />)}</Shelf>
        </>
      )}
    </>
  );
}
