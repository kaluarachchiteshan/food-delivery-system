import Icon from './Icon';

export default function DrawerHeader({ title, onClose, closeLabel }) {
  return (
    <div className="drawer-header">
      <h2>{title}</h2>
      <button type="button" className="round-button" onClick={onClose} aria-label={closeLabel}><Icon name="close" size={19} /></button>
    </div>
  );
}
