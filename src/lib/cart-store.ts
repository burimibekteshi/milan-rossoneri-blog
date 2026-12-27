import type { CurrencyCode, OrderRecord, ProductType } from '../types/content';

export interface CartItem {
  key: string;
  productSlug: string;
  name: string;
  sku: string;
  productType: ProductType;
  variantLabel: string;
  unitPrice: number;
  currency: CurrencyCode;
  quantity: number;
  image: string;
  externalProductId?: string;
  supplierUrl?: string;
}

const STORAGE_KEY = 'mrb_shopping_bag_v1';
const CART_EVENT = 'mrb:cart-updated';
const OPEN_EVENT = 'mrb:open-cart';

export function getCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart(items: CartItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore private browsing storage errors
  }
  window.dispatchEvent(new CustomEvent(CART_EVENT, { detail: items }));
}

export function addToCart(item: Omit<CartItem, 'key'>): CartItem[] {
  const cart = getCart();
  const key = `${item.productSlug}::${item.variantLabel}`;
  const existing = cart.find((c) => c.key === key);
  if (existing) {
    existing.quantity += item.quantity;
  } else {
    cart.push({ ...item, key });
  }
  saveCart(cart);
  return cart;
}

export function updateCartQuantity(key: string, delta: number): CartItem[] {
  const cart = getCart()
    .map((item) =>
      item.key === key ? { ...item, quantity: item.quantity + delta } : item
    )
    .filter((item) => item.quantity > 0);
  saveCart(cart);
  return cart;
}

export function clearCart(): void {
  saveCart([]);
}

export function openCartDrawer(): void {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

export function onCartUpdated(cb: (items: CartItem[]) => void): () => void {
  const handler = () => cb(getCart());
  window.addEventListener(CART_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CART_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function onOpenCart(cb: () => void): () => void {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}

let paypalSdkPromise: Promise<unknown> | null = null;
let loadedPayPalKey = '';

export function loadPayPalSdk(
  clientId: string,
  currency: CurrencyCode
): Promise<any> {
  const key = `${clientId}:${currency}`;
  if (paypalSdkPromise && loadedPayPalKey === key) {
    return paypalSdkPromise;
  }

  loadedPayPalKey = key;
  paypalSdkPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('mrb-paypal-sdk');
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.id = 'mrb-paypal-sdk';
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture`;
    script.async = true;
    script.onload = () => {
      if ((window as any).paypal) {
        resolve((window as any).paypal);
      } else {
        reject(new Error('PayPal SDK loaded without window.paypal'));
      }
    };
    script.onerror = () => reject(new Error('Failed to load PayPal JS SDK'));
    document.head.appendChild(script);
  });

  return paypalSdkPromise;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `MRB-${y}-${rand}`;
}

export async function recordOrderInFirestore(
  order: Omit<OrderRecord, 'id'>
): Promise<{ savedToFirestore: boolean; docId?: string; error?: string }> {
  try {
    const [{ getFirebaseServices }, { addDoc, collection }] = await Promise.all([
      import('./firebase-client'),
      import('firebase/firestore'),
    ]);
    const services = getFirebaseServices();
    if (!services) {
      return { savedToFirestore: false, error: 'Firebase client env vars not configured' };
    }
    const ref = await addDoc(collection(services.db, 'orders'), order);
    return { savedToFirestore: true, docId: ref.id };
  } catch (err: any) {
    console.warn('[orders] Could not persist order to Firestore:', err);
    return { savedToFirestore: false, error: err?.message || 'Firestore write failed' };
  }
}
