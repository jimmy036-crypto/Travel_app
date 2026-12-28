import { Icon } from '../../components/ui/Icon.jsx';

const categoryIcons = {
  food: 'food',
  transport: 'car',
  stay: 'building',
  ticket: 'ticket',
  shop: 'bag',
  entertainment: 'heart',
  other: 'receipt',
};

export function ExpenseCategoryIcon({ category, size = 20 }) {
  return <Icon name={categoryIcons[category] || 'receipt'} size={size} />;
}
