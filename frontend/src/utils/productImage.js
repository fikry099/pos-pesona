import { API_ORIGIN } from '../api/client';

const imageByName = (name = '') => {
  const lowerName = name.toLowerCase();
  if (lowerName.includes('campur')) return '/paket-campur.png';
  if (lowerName.includes('paket') || (lowerName.includes('nasi') && lowerName.includes('ayam'))) {
    return '/paket-lengkap.png';
  }
  if (lowerName.includes('es teh') || lowerName.includes('teh')) return '/es-teh.png';
  if (lowerName.includes('nasi')) return '/nasi.png';
  if (lowerName.includes('ayam') || lowerName.includes('geprek')) return '/ayam-saja.png';
  return '/paket-lengkap.png';
};

export const getProductImageUrl = (product) => {
  const imageUrl = product?.imageUrl || imageByName(product?.name);
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  if (imageUrl.startsWith('/uploads/')) return `${API_ORIGIN}${imageUrl}`;
  return imageUrl;
};

export const isChickenProduct = (name = '') => {
  const lowerName = name.toLowerCase();
  return lowerName.includes('ayam') || lowerName.includes('campur') || lowerName.includes('geprek');
};

export const getProductDescription = (product) => {
  if (product.description) return product.description;
  if (product.category === 'Minuman') return 'Es teh manis segar pelepas dahaga.';
  if (product.category === 'Pendamping') return 'Nasi putih pulen hangat porsi pas.';
  return 'Ayam geprek crispy dengan bumbu pilihan dan rasa pedas yang mantap.';
};
