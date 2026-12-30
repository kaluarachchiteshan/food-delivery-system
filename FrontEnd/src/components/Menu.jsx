import { useMemo, useState } from 'react';
import { plural } from '../lib/format';
import { ALL, SAVED, SORTS, filterDishes, listCategories } from '../lib/menu';
import DishCard from './DishCard';
import FoodImage from './FoodImage';
import Icon from './Icon';

function CategoryButton({ name, isActive, onClick, children }) {
  return (
    <button type="button" className="category" aria-pressed={isActive} onClick={onClick}>
      <span className="category-plate">{children}</span>{name}
    </button>
  );
}

export default function Menu({ menu, filters, onFilters, searchRef, favorites, quantities, onRetry, onOpen, onAdd, onChange, onFavorite }) {
  const [sort, setSort] = useState('recommended');
  const { status, dishes, error } = menu;
  const { category, kitchen, search } = filters;
  const categories = useMemo(() => listCategories(dishes), [dishes]);
  const found = useMemo(() => filterDishes(dishes, { ...filters, sort, favorites }), [dishes, filters, sort, favorites]);
  const nothingSaved = category === SAVED && !dishes.some((dish) => favorites.includes(dish.id));
  const choose = (name) => onFilters({ category: name, kitchen: '' });

  return (
    <section className="menu page" id="menu" aria-labelledby="menu-title">
      <div className="menu-head">
        <h2 id="menu-title">What are you craving?</h2>
        <div className="search">
          <Icon name="search" />
          <input
            ref={searchRef}
            type="search"
            aria-label="Search dishes and kitchens"
            placeholder="Search dishes or kitchens"
            maxLength={60}
            value={search}
            onChange={(event) => onFilters({ search: event.target.value })}
          />
          {search
            ? <button type="button" onClick={() => onFilters({ search: '' })} aria-label="Clear search"><Icon name="close" size={16} /></button>
            : <kbd>Ctrl K</kbd>}
        </div>
      </div>

      <div className="categories" role="group" aria-label="Filter by category">
        <CategoryButton name="All" isActive={category === ALL} onClick={() => choose(ALL)}><Icon name="grid" size={26} /></CategoryButton>
        {categories.map(({ name, image }) => (
          <CategoryButton key={name} name={name} isActive={category === name} onClick={() => choose(name)}><FoodImage id={image} width={160} alt="" /></CategoryButton>
        ))}
        <CategoryButton name={SAVED} isActive={category === SAVED} onClick={() => choose(SAVED)}><Icon name="heart" size={26} filled={category === SAVED} /></CategoryButton>
      </div>

      {status === 'loading' && (
        <div className="dish-grid" aria-busy="true" aria-label="Loading the menu">
          {Array.from({ length: 8 }, (_, index) => <div className="dish-skeleton" key={index}><i /><b /><b /></div>)}
        </div>
      )}

      {status === 'error' && (
        <div className="empty" role="alert">
          <h3>The menu didn’t load</h3>
          <p>{error}</p>
          <button type="button" className="primary-button" onClick={onRetry}>Try again</button>
        </div>
      )}

      {status === 'ready' && (
        <>
          <div className="results-bar">
            <p aria-live="polite">
              {plural(found.length, 'dish', 'dishes')}{search.trim() && ` for “${search.trim()}”`}
              {kitchen && <button type="button" className="filter-chip" onClick={() => onFilters({ kitchen: '' })} aria-label={`Show all kitchens, not only ${kitchen}`}>{kitchen}<Icon name="close" size={14} /></button>}
            </p>
            <label>Sort by
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          {found.length ? (
            <div className="dish-grid">
              {found.map((dish) => (
                <DishCard
                  key={dish.id}
                  dish={dish}
                  quantity={quantities.get(dish.id)}
                  isFavorite={favorites.includes(dish.id)}
                  onOpen={onOpen}
                  onAdd={onAdd}
                  onChange={onChange}
                  onFavorite={onFavorite}
                />
              ))}
            </div>
          ) : (
            <div className="empty">
              <h3>{nothingSaved ? 'Nothing saved yet' : 'No dish matches that'}</h3>
              <p>{nothingSaved ? 'Tap the heart on a dish to keep it here.' : 'Try another word, or look through the whole menu.'}</p>
              <button type="button" className="primary-button" onClick={() => onFilters({ category: ALL, kitchen: '', search: '' })}>Show all dishes</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
