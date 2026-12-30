import { money } from '../lib/format';
import { Link } from '../lib/router';
import { DishRow } from './Dish';
import FoodImage from './FoodImage';
import Icon from './Icon';
import MenuState from './MenuState';
import { Rating } from './Stars';

const sectionId = (name) => `section-${name.toLowerCase().replaceAll(' ', '-')}`;

export default function KitchenPage({ kitchen, menu, onRetry, actions }) {
  if (menu.status !== 'ready') return <MenuState menu={menu} onRetry={onRetry} />;
  if (!kitchen) {
    return (
      <div className="empty">
        <h3>We don’t know this kitchen</h3>
        <p>It may have moved, or everything on its menu is sold out.</p>
        <Link className="primary-button" to="/">See all kitchens</Link>
      </div>
    );
  }
  const { pricing } = menu;
  return (
    <>
      <Link className="link-button" to="/"><Icon name="back" size={17} />All kitchens</Link>
      <div className="kitchen-cover" aria-hidden="true">
        {kitchen.dishes.slice(0, 3).map((dish) => <FoodImage key={dish.id} id={dish.image} width={800} alt="" />)}
      </div>
      <div className="kitchen-title">
        <h1>{kitchen.name}</h1>
        <p>
          <Rating value={kitchen.rating} count={kitchen.reviewCount} />
          <span><Icon name="clock" size={17} />{kitchen.time}</span>
          <span><Icon name="scooter" size={19} />{money(pricing.deliveryFee)}, free from {money(pricing.freeDeliveryAt)}</span>
        </p>
      </div>
      {kitchen.categories.length > 1 && (
        <nav className="kitchen-tabs" aria-label={`Menu of ${kitchen.name}`}>
          {kitchen.categories.map(({ name }) => <a key={name} href={`#${sectionId(name)}`}>{name}</a>)}
        </nav>
      )}
      {kitchen.categories.map(({ name, dishes }) => (
        <section key={name} className="menu-section" id={sectionId(name)}>
          <h2>{name}</h2>
          <div>{dishes.map((dish) => <DishRow key={dish.id} dish={dish} actions={actions} />)}</div>
        </section>
      ))}
    </>
  );
}
