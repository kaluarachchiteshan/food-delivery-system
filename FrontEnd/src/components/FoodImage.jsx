import { useState } from 'react';
import { API_BASE_URL } from '../api';
import Icon from './Icon';

// The first dish of every kitchen, the banners and the sign-in photo are part
// of the site. "upload/<id>" is a photo from a shop, kept by our own API. Other
// image ids are loaded from Unsplash.
const LOCAL_IMAGES = {
  'photo-1574071318508-1cdbab80d002': 'hero-pizza.webp',
  'crave-evening-table': 'evening-pizza-table.webp',
  'photo-1568901346375-23c9450c58cd': 'double-smash.webp',
  'photo-1579751626657-72bc17010498': 'wood-fired-classic.webp',
  'photo-1512621776951-a57141f2eefd': 'rainbow-chickpea-bowl.webp',
  'photo-1621996346565-e3dbc646d9a9': 'slow-cooked-beef-penne.webp',
  'photo-1606755962773-d324e0a13086': 'loaded-chicken-brioche.webp',
  'photo-1513104890138-7c749659a591': 'rosemary-four-cheese.webp',
  'photo-1562967914-608f82629710': 'golden-chicken-tenders.webp',
  'photo-1528207776546-365bb710ee93': 'blueberry-banana-pancakes.webp',
  'photo-1565299624946-b28f40a0ae38': 'restaurant-table.webp',
};

const imageUrl = (id, width = 700) => {
  if (LOCAL_IMAGES[id]) return `${import.meta.env.BASE_URL}images/${LOCAL_IMAGES[id]}`;
  if (id.startsWith('upload/')) return `${API_BASE_URL}/api/photos/${id.slice('upload/'.length)}`;
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
};

// Keeps the layout intact when the image CDN is unreachable (offline demos, locked-down networks).
export default function FoodImage({ id, width, alt, ...props }) {
  const [status, setStatus] = useState('loading');
  if (!id || status === 'failed') return <div className="image-fallback" role="img" aria-label={alt}><Icon name="pot" size={34} /></div>;
  return (
    <img
      src={imageUrl(id, width)}
      alt={alt}
      className={`fade-img ${status === 'loaded' ? 'is-loaded' : ''}`}
      onLoad={() => setStatus('loaded')}
      onError={() => setStatus('failed')}
      {...props}
    />
  );
}
