import React, { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Search, Sparkles, MessageCircle, X, Calendar, Star,
  Moon, Sun, ShoppingCart, Plus, Minus, Trash2, User, LogOut, ShieldCheck,
  Eye, EyeOff, Pencil, ImagePlus, Camera, ZoomIn, ZoomOut, RotateCcw,
  ChevronLeft, ChevronRight, Maximize2, CirclePlus, CheckCircle2, AlertCircle,
  Users, ClipboardList, Send, Video, CornerDownRight, CreditCard, QrCode, Zap,
  ChevronDown, ChevronUp, BellRing, Lock, Copy, Check, Menu, Settings, LogIn,
  Archive, RotateCw, MessageSquare, Volume2, VolumeX, Bell, BellOff
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateEmail,
  signOut,
  type User as FirebaseUser
} from 'firebase/auth';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  writeBatch,
  serverTimestamp,
  orderBy,
  runTransaction
} from 'firebase/firestore';
import { auth, db } from './firebase';

interface Product {
  id: string;
  name: string;
  category: 'personalizados' | 'decoracao' | 'bolos-doces' | 'convites';
  price: number;
  oldPrice?: number;
  rating: number;
  sold: number;
  image: string;
  images: string[];
  description: string;
  options: string[];
}

interface ReviewMediaItem {
  type: 'image' | 'video';
  url: string;
}

interface ProductReview {
  id: string;
  userId: string;
  authorLabel: string;
  rating: number;
  comment: string;
  media: ReviewMediaItem[];
  adminReply?: string;
  adminReplyUpdatedAtMs?: number;
  createdAtMs: number;
  updatedAtMs?: number;
}

type OrderStatus = 'Preparando' | 'Pronto' | 'Entregue' | 'Falta informações';
type PaymentMethod = 'pix' | 'credit_card';
type PaymentStatus = 'Pago';

interface OrderItemSummary {
  productId: string;
  productName: string;
  option: string;
  eventDate: string;
  customDetails: string;
  quantity: number;
  unitPrice: number;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerUsername: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentReference?: string;
  installments?: number;
  adminNotified?: boolean;
  adminSeen?: boolean;
  finalized?: boolean;
  finalizedAtMs?: number;
  isManual?: boolean;
  items: OrderItemSummary[];
  total: number;
  status: OrderStatus;
  adminNote: string;
  createdAtMs: number;
}

interface ChatThread {
  userId: string;
  customerName: string;
  customerUsername: string;
  customerPhotoURL: string;
  lastMessageText: string;
  lastMessageAtMs: number;
  lastSenderRole: 'customer' | 'admin';
  unreadByAdmin?: boolean;
  unreadCountAdmin?: number;
  unreadCountCustomer?: number;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderRole: 'customer' | 'admin';
  senderDisplayName: string;
  text: string;
  createdAtMs: number;
}

interface MessageNotificationPopupData {
  id: string;
  threadUserId: string;
  senderName: string;
  previewText: string;
  kind?: 'chat' | 'order';
}

interface CustomerOrderSig {
  status: string;
  adminNote: string;
  paymentStatus: string;
  finalized: boolean;
  itemsSig: string;
}

interface NotificationPrefs {
  soundEnabled: boolean;
  popupsEnabled: boolean;
}

interface CartItem {
  cartId: string;
  product: Product;
  option: string;
  eventDate: string;
  customDetails: string;
  quantity: number;
}

interface UserProfile {
  username?: string;
  usernameLower?: string;
  firstName: string;
  lastName: string;
  phone: string;
  photoURL: string;
  email: string;
  theme?: 'dark' | 'light';
}

interface ManagedUserProfile extends UserProfile {
  uid: string;
  isAdminUser: boolean;
}

interface CheckoutPayload {
  items: OrderItemSummary[];
  total: number;
  clearCartOnSuccess?: boolean;
}

interface MercadoPagoPixSession {
  paymentId: string;
  status: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl?: string;
  expiresAt?: string | null;
}

interface PersistedPixCheckout {
  userId: string;
  savedAtMs: number;
  pendingCheckout: CheckoutPayload;
  mpPixSession: MercadoPagoPixSession;
}

const PIX_SESSION_STORAGE_KEY = 'sr_mp_pix_session_v1';
const PIX_SESSION_MAX_AGE_MS = 30 * 60 * 1000;
const NOTIF_PREFS_STORAGE_KEY = 'sr_chat_notif_prefs_v1';
const THEME_STORAGE_KEY = 'sr_theme_v1';

function readStoredTheme(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
  } catch {
    // Ignora falhas de armazenamento
  }
  return true;
}

const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  'Preparando',
  'Pronto',
  'Entregue',
  'Falta informações',
];

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1558301211-0d8c8ddee6ec?auto=format&fit=crop&w=600&q=80';

const LIGHT_CARD_GRADIENT_BORDER_STYLE: React.CSSProperties = {
  border: '1px solid transparent',
  backgroundImage:
    'linear-gradient(#ffffff, #ffffff), linear-gradient(135deg, rgba(168, 85, 247, 0.34), rgba(236, 72, 153, 0.34), rgba(99, 102, 241, 0.30))',
  backgroundOrigin: 'border-box',
  backgroundClip: 'padding-box, border-box',
};

const INITIAL_PRODUCTS: Omit<Product, 'id'>[] = [
  {
    name: 'Topo de Bolo Personalizado 3D Camadas + Nome Dourado',
    category: 'personalizados',
    price: 35.00,
    oldPrice: 45.00,
    rating: 5.0,
    sold: 142,
    image: 'https://images.unsplash.com/photo-1558301211-0d8c8ddee6ec?auto=format&fit=crop&w=600&q=80',
    images: ['https://images.unsplash.com/photo-1558301211-0d8c8ddee6ec?auto=format&fit=crop&w=600&q=80'],
    description: 'Topo de bolo confeccionado em papel fotográfico matte 180g e lamicote dourado com recorte eletrônico de alta precisão. Fazemos em qualquer tema.',
    options: ['Simples (Nome + Idade)', '3D Camadas Luxo', 'Com Shaker (Glitter)']
  },
  {
    name: 'Bolo Chantininho Espatulado Artesanal (Serve 20 fatias)',
    category: 'bolos-doces',
    price: 135.00,
    rating: 4.9,
    sold: 89,
    image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
    images: ['https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80'],
    description: 'Massa fofinha artesanal com duas camadas generosas de recheio cremoso e cobertura lisa em chantininho estabilizado.',
    options: ['Ninho com Morango', 'Brigadeiro Gourmet', 'Doce de Leite com Ameixa']
  },
  {
    name: 'Decoração Pegue e Monte / Mini Table Temática Completa',
    category: 'decoracao',
    price: 180.00,
    oldPrice: 220.00,
    rating: 5.0,
    sold: 64,
    image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=600&q=80',
    images: ['https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=600&q=80'],
    description: 'Painel redondo sublimado, cilindros revestidos, bandejas decorativas e arranjos florais permanentes no tema da sua festa.',
    options: ['Kit Pegue e Monte', 'Montagem no Local', 'Tema Personalizado']
  },
  {
    name: 'Convite Interativo Digital + Versão Impressa com Envelope',
    category: 'convites',
    price: 25.00,
    rating: 5.0,
    sold: 118,
    image: 'https://images.unsplash.com/photo-1607344645866-009c320b63e0?auto=format&fit=crop&w=600&q=80',
    images: ['https://images.unsplash.com/photo-1607344645866-009c320b63e0?auto=format&fit=crop&w=600&q=80'],
    description: 'Convite digital em PDF com botões clicáveis (localização e confirmação no WhatsApp) ou impresso em papel texturizado com acabamento delicado.',
    options: ['Apenas Digital Interativo', 'Kit 20 Convites Impressos', 'Digital + 20 Impressos']
  },
  {
    name: 'Kit Só Um Bolinho (Bolo 15 fatias + Topo + 15 Docinhos)',
    category: 'bolos-doces',
    price: 169.90,
    oldPrice: 195.00,
    rating: 5.0,
    sold: 210,
    image: 'https://images.unsplash.com/photo-1535141192574-5d4897c12636?auto=format&fit=crop&w=600&q=80',
    images: ['https://images.unsplash.com/photo-1535141192574-5d4897c12636?auto=format&fit=crop&w=600&q=80'],
    description: 'A solução prática e encantadora para comemorar em família. Inclui bolo decorado no tema escolhido, topo personalizado e 15 brigadeiros tradicionais.',
    options: ['Tema Infantil', 'Tema Adulto / Floral', 'Tema Minimalista']
  },
  {
    name: 'Kit Caixinhas Personalizadas Luxo (10 Unidades)',
    category: 'personalizados',
    price: 42.00,
    rating: 4.9,
    sold: 96,
    image: 'https://images.unsplash.com/photo-1513201099705-a9746e1e201f?auto=format&fit=crop&w=600&q=80',
    images: ['https://images.unsplash.com/photo-1513201099705-a9746e1e201f?auto=format&fit=crop&w=600&q=80'],
    description: 'Caixas Milk, Pirâmide e Bala com apliques 3D e laços de cetim para deixar a mesa principal impecável.',
    options: ['10 Caixas Sortidas', '20 Caixas Sortidas', '30 Caixas Sortidas']
  }
];

const WHATSAPP_NUMBER = '5583999860527';
const INSTAGRAM_URL = 'https://www.instagram.com/sr_producoeseeventos/';

function readNotifPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_STORAGE_KEY);
    if (!raw) return { soundEnabled: true, popupsEnabled: true };
    const parsed = JSON.parse(raw);
    return {
      soundEnabled: parsed?.soundEnabled !== false,
      popupsEnabled: parsed?.popupsEnabled !== false,
    };
  } catch {
    return { soundEnabled: true, popupsEnabled: true };
  }
}

function saveNotifPrefs(prefs: NotificationPrefs): void {
  try {
    localStorage.setItem(NOTIF_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignora falhas de armazenamento
  }
}

function playNotificationSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 783.99, start: 0, duration: 0.14 },
      { freq: 1046.5, start: 0.13, duration: 0.24 },
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 700);
  } catch {
    // Ignora caso o navegador bloqueie áudio sem gesto prévio
  }
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');
}

function getTodayDateKey(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}${m}${y}`;
}

async function generateSequentialOrderCode(): Promise<string> {
  const dateKey = getTodayDateKey();
  const counterRef = doc(db, 'counters', `orders_${dateKey}`);

  const nextSeq = await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists() ? Number(snap.data()?.count ?? 0) : 0;
    const next = current + 1;
    tx.set(
      counterRef,
      {
        count: next,
        dateKey,
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
    return next;
  });

  const formattedSeq = String(nextSeq).padStart(3, '0');
  return `${dateKey}-${formattedSeq}`;
}

function formatDateBR(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function savePersistedPixSession(data: PersistedPixCheckout | null): void {
  try {
    if (!data) {
      localStorage.removeItem(PIX_SESSION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(PIX_SESSION_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignora falhas de armazenamento
  }
}

function readPersistedPixSession(): PersistedPixCheckout | null {
  try {
    const raw = localStorage.getItem(PIX_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedPixCheckout;
    if (
      !parsed ||
      !parsed.userId ||
      !parsed.pendingCheckout ||
      !parsed.mpPixSession?.paymentId ||
      typeof parsed.savedAtMs !== 'number'
    ) {
      localStorage.removeItem(PIX_SESSION_STORAGE_KEY);
      return null;
    }
    if (Date.now() - parsed.savedAtMs > PIX_SESSION_MAX_AGE_MS) {
      localStorage.removeItem(PIX_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function fileToCompressedDataUrl(file: File, maxWidth = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || DEFAULT_IMAGE));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = String(reader.result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<'todos' | 'personalizados' | 'decoracao' | 'bolos-doces' | 'convites'>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProductImgIdx, setSelectedProductImgIdx] = useState(0);
  const [cardActiveImages, setCardActiveImages] = useState<Record<string, number>>({});
  const [isDark, setIsDark] = useState<boolean>(readStoredTheme);
  const [isMenuDrawerOpen, setIsMenuDrawerOpen] = useState(false);

  const [pendingCheckout, setPendingCheckout] = useState<CheckoutPayload | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [installments, setInstallments] = useState<number>(1);
  const [mpPixSession, setMpPixSession] = useState<MercadoPagoPixSession | null>(null);
  const [generatingMpPix, setGeneratingMpPix] = useState<boolean>(false);
  const [autoConfirmingOrder, setAutoConfirmingOrder] = useState<boolean>(false);
  const [isCheckoutMinimized, setIsCheckoutMinimized] = useState<boolean>(false);
  const finalizedMpPaymentIdsRef = useRef<Set<string>>(new Set());
  const [copiedPixCode, setCopiedPixCode] = useState<boolean>(false);
  const [cardHolderInput, setCardHolderInput] = useState('');
  const [cardNumberInput, setCardNumberInput] = useState('');
  const [cardExpiryInput, setCardExpiryInput] = useState('');
  const [cardCvvInput, setCardCvvInput] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);

  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMedia, setReviewMedia] = useState<ReviewMediaItem[]>([]);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);

  const reviewGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const reviewVideoInputRef = useRef<HTMLInputElement | null>(null);
  const reviewMobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [isReviewCameraOpen, setIsReviewCameraOpen] = useState(false);
  const reviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const reviewStreamRef = useRef<MediaStream | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isOrdersModalOpen, setIsOrdersModalOpen] = useState(false);
  const [adminOrdersTab, setAdminOrdersTab] = useState<'ativos' | 'finalizados'>('ativos');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [orderStatusDrafts, setOrderStatusDrafts] = useState<Record<string, OrderStatus>>({});
  const [orderNoteDrafts, setOrderNoteDrafts] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [togglingFinalizeOrderId, setTogglingFinalizeOrderId] = useState<string | null>(null);
  const seenNotifiedOrderIdsRef = useRef<Set<string>>(new Set());
  const customerOrderSigsRef = useRef<Map<string, CustomerOrderSig>>(new Map());
  const customerOrdersInitializedRef = useRef<boolean>(false);

  // Pedido Manual (Admin)
  const [showManualOrderNotice, setShowManualOrderNotice] = useState(false);
  const [isManualOrderFormOpen, setIsManualOrderFormOpen] = useState(false);
  const [manualCustomerUsers, setManualCustomerUsers] = useState<ManagedUserProfile[]>([]);
  const [manualSelectedUserId, setManualSelectedUserId] = useState('');
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualCustomerUsername, setManualCustomerUsername] = useState('');
  const [manualCustomerEmail, setManualCustomerEmail] = useState('');
  const [manualCustomerPhone, setManualCustomerPhone] = useState('');
  const [manualProductId, setManualProductId] = useState('');
  const [manualProductName, setManualProductName] = useState('');
  const [manualOption, setManualOption] = useState('Padrão');
  const [manualEventDate, setManualEventDate] = useState('');
  const [manualCustomDetails, setManualCustomDetails] = useState('');
  const [manualQuantity, setManualQuantity] = useState(1);
  const [manualTotalPrice, setManualTotalPrice] = useState('');
  const [manualPaymentMethod, setManualPaymentMethod] = useState<PaymentMethod>('pix');
  const [manualPaymentReference, setManualPaymentReference] = useState('');
  const [manualAdminNote, setManualAdminNote] = useState('');
  const [savingManualOrder, setSavingManualOrder] = useState(false);

  // Chat em tempo real + som + pop-up + configurações
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [selectedChatUserId, setSelectedChatUserId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInputText, setChatInputText] = useState('');
  const [sendingChatMessage, setSendingChatMessage] = useState(false);
  const chatMessagesEndRef = useRef<HTMLDivElement | null>(null);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => readNotifPrefs());
  const notifPrefsRef = useRef<NotificationPrefs>(notifPrefs);
  notifPrefsRef.current = notifPrefs;

  const isChatOpenRef = useRef<boolean>(false);
  isChatOpenRef.current = isChatModalOpen;

  const selectedChatUserIdRef = useRef<string | null>(null);
  selectedChatUserIdRef.current = selectedChatUserId;

  const [customerUnreadCount, setCustomerUnreadCount] = useState<number>(0);
  const [, setCustomerThreadMeta] = useState<{
    lastMessageText: string;
    lastMessageAtMs: number;
    lastSenderRole: 'customer' | 'admin';
  } | null>(null);

  const seenAdminThreadSignaturesRef = useRef<Map<string, string>>(new Map());
  const adminThreadsInitializedRef = useRef<boolean>(false);
  const lastCustomerNotifSignatureRef = useRef<string>('');
  const customerThreadInitializedRef = useRef<boolean>(false);

  const [popupData, setPopupData] = useState<MessageNotificationPopupData | null>(null);
  const [popupVisible, setPopupVisible] = useState<boolean>(false);
  const popupHideTimerRef = useRef<number | null>(null);
  const popupClearTimerRef = useRef<number | null>(null);

  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxTitle, setLightboxTitle] = useState('');
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDraggingZoom, setIsDraggingZoom] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);

  const [selectedOption, setSelectedOption] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [customDetails, setCustomDetails] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showLoginPopUp, setShowLoginPopUp] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginIdentifierInput, setLoginIdentifierInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [firstNameInput, setFirstNameInput] = useState('');
  const [lastNameInput, setLastNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const loginButtonWrapperRef = useRef<HTMLDivElement | null>(null);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileUsername, setProfileUsername] = useState('');
  const [profileFirstName, setProfileFirstName] = useState('');
  const [profileLastName, setProfileLastName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileAvatar, setProfileAvatar] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const editAvatarInputRef = useRef<HTMLInputElement | null>(null);

  const [isUsersModalOpen, setIsUsersModalOpen] = useState(false);
  const [managedUsers, setManagedUsers] = useState<ManagedUserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [editingManagedUser, setEditingManagedUser] = useState<ManagedUserProfile | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<'personalizados' | 'decoracao' | 'bolos-doces' | 'convites'>('personalizados');
  const [newPrice, setNewPrice] = useState('');
  const [newImageUrlInput, setNewImageUrlInput] = useState('');
  const [newImages, setNewImages] = useState<string[]>([]);
  const [newDescription, setNewDescription] = useState('');
  const [newOptionsText, setNewOptionsText] = useState('Padrão, Personalizado');
  const [savingProduct, setSavingProduct] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const clearPopupTimers = () => {
    if (popupHideTimerRef.current) {
      window.clearTimeout(popupHideTimerRef.current);
      popupHideTimerRef.current = null;
    }
    if (popupClearTimerRef.current) {
      window.clearTimeout(popupClearTimerRef.current);
      popupClearTimerRef.current = null;
    }
  };

  const dismissPopupImmediately = () => {
    clearPopupTimers();
    setPopupVisible(false);
    popupClearTimerRef.current = window.setTimeout(() => {
      setPopupData(null);
    }, 320);
  };

  const triggerMessagePopup = (
    data: MessageNotificationPopupData,
    options?: { ignoreChatOpen?: boolean; durationMs?: number }
  ) => {
    if (isChatOpenRef.current && !options?.ignoreChatOpen) return;
    if (!notifPrefsRef.current.popupsEnabled) return;

    clearPopupTimers();
    setPopupData(data);
    setPopupVisible(false);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setPopupVisible(true);
      });
    });

    popupHideTimerRef.current = window.setTimeout(() => {
      setPopupVisible(false);
      popupClearTimerRef.current = window.setTimeout(() => {
        setPopupData(null);
      }, 320);
    }, options?.durationMs ?? 3500);
  };

  const updateNotifPrefs = (patch: Partial<NotificationPrefs>) => {
    setNotifPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveNotifPrefs(next);
      if (!next.popupsEnabled) {
        dismissPopupImmediately();
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      clearPopupTimers();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (reviewStreamRef.current) {
        reviewStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const hasAnyOverlayOpen = Boolean(
    (pendingCheckout && !isCheckoutMinimized) ||
      isOrdersModalOpen ||
      isChatModalOpen ||
      showManualOrderNotice ||
      isManualOrderFormOpen ||
      isUsersModalOpen ||
      isProfileModalOpen ||
      isAuthModalOpen ||
      isAdminPanelOpen ||
      selectedProduct ||
      lightboxImages.length > 0 ||
      isCartOpen ||
      isMenuDrawerOpen
  );

  useEffect(() => {
    if (!hasAnyOverlayOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [hasAnyOverlayOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (isDark) {
      document.documentElement.style.backgroundColor = '#0A090E';
      document.body.style.backgroundColor = '#0A090E';
    } else {
      document.documentElement.style.backgroundColor = '#FAF7FC';
      document.body.style.backgroundColor = '#FAF7FC';
    }
  }, [isDark]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
      if (
        showLoginPopUp &&
        loginButtonWrapperRef.current &&
        !loginButtonWrapperRef.current.contains(event.target as Node)
      ) {
        setShowLoginPopUp(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showLoginPopUp]);

  const stopReviewCameraStream = () => {
    if (reviewStreamRef.current) {
      reviewStreamRef.current.getTracks().forEach((track) => track.stop());
      reviewStreamRef.current = null;
    }
    setIsReviewCameraOpen(false);
  };

  const triggerLoginConfirmationEmail = async (targetUser: FirebaseUser, nameHint?: string) => {
    if (!targetUser.email) return;
    const confirmId = `${targetUser.uid}_${Date.now()}`;
    const confirmUrl = `${window.location.origin}/?confirmLogin=${encodeURIComponent(confirmId)}`;

    try {
      await setDoc(doc(db, 'loginConfirmations', confirmId), {
        uid: targetUser.uid,
        email: targetUser.email,
        createdAt: serverTimestamp(),
        confirmed: false,
      });
    } catch {
      // Continua para disparar o e-mail mesmo se a gravação auxiliar falhar
    }

    try {
      const response = await fetch('/api/send-login-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetUser.email,
          name: nameHint || targetUser.displayName || '',
          confirmUrl,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error('Erro ao enviar e-mail de confirmação:', payload);
        setToast({
          type: 'err',
          text: `Login feito, mas o e-mail não foi enviado (${payload?.error || response.status}).`,
        });
      } else {
        setToast({
          type: 'ok',
          text: `E-mail de confirmação enviado para ${targetUser.email}.`,
        });
      }
    } catch (err) {
      console.error('Falha de rede ao enviar e-mail de confirmação:', err);
      setToast({
        type: 'err',
        text: 'Login feito, mas houve falha de conexão ao enviar o e-mail.',
      });
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const confirmId = params.get('confirmLogin');
    if (!confirmId) return;

    (async () => {
      try {
        const ref = doc(db, 'loginConfirmations', confirmId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            confirmed: true,
            confirmedAt: serverTimestamp(),
          });
          setToast({ type: 'ok', text: 'Login confirmado com sucesso!' });
        }
      } catch {
        // Ignora erro se link inválido
      } finally {
        const cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    })();
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setShowLoginPopUp(false);
        try {
          const [adminSnap, profileSnap] = await Promise.all([
            getDoc(doc(db, 'admins', currentUser.uid)),
            getDoc(doc(db, 'users', currentUser.uid)),
          ]);
          setIsAdmin(adminSnap.exists() && adminSnap.data()?.active === true);
          if (profileSnap.exists()) {
            const p = profileSnap.data();
            if (p.theme === 'dark' || p.theme === 'light') {
              setIsDark(p.theme === 'dark');
            }
            setUserProfile({
              username: p.username ?? '',
              usernameLower: p.usernameLower ?? '',
              firstName: p.firstName ?? '',
              lastName: p.lastName ?? '',
              phone: p.phone ?? '',
              photoURL: p.photoURL ?? '',
              email: p.email ?? currentUser.email ?? '',
            });
          } else {
            setUserProfile(null);
          }
        } catch {
          setIsAdmin(false);
          setUserProfile(null);
        }

        const savedPix = readPersistedPixSession();
        if (savedPix && savedPix.userId === currentUser.uid) {
          setPendingCheckout(savedPix.pendingCheckout);
          setPaymentMethod('pix');
          setMpPixSession(savedPix.mpPixSession);
          setPaymentError('');
        }
      } else {
        setIsAdmin(false);
        setUserProfile(null);
        setOrders([]);
        setChatThreads([]);
        setChatMessages([]);
        setSelectedChatUserId(null);
        setCustomerUnreadCount(0);
        setCustomerThreadMeta(null);
        adminThreadsInitializedRef.current = false;
        customerThreadInitializedRef.current = false;
        seenAdminThreadSignaturesRef.current.clear();
        lastCustomerNotifSignatureRef.current = '';
        dismissPopupImmediately();
        setPendingCheckout(null);
        setMpPixSession(null);
        setIsProfileModalOpen(false);
        setIsUsersModalOpen(false);
        setIsOrdersModalOpen(false);
        setIsChatModalOpen(false);
        setShowManualOrderNotice(false);
        setIsManualOrderFormOpen(false);
        setIsMenuDrawerOpen(false);
        setEditingManagedUser(null);
        setIsAdminPanelOpen(false);
        setEditingProductId(null);
        setShowLoginPopUp(true);
      }
      setAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!pendingCheckout) setIsCheckoutMinimized(false);
  }, [pendingCheckout]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignora falhas de armazenamento
    }
  }, [isDark]);

  const handleToggleTheme = () => {
    const nextIsDark = !isDark;
    setIsDark(nextIsDark);
    if (user && userProfile) {
      updateDoc(doc(db, 'users', user.uid), {
        theme: nextIsDark ? 'dark' : 'light',
      }).catch((err) => {
        console.error('Erro ao salvar tema no perfil:', err);
      });
    }
  };

  useEffect(() => {
    if (!user) return;
    if (pendingCheckout && paymentMethod === 'pix' && mpPixSession?.paymentId) {
      savePersistedPixSession({
        userId: user.uid,
        savedAtMs: Date.now(),
        pendingCheckout,
        mpPixSession,
      });
    }
  }, [user, pendingCheckout, paymentMethod, mpPixSession]);

  useEffect(() => {
    stopReviewCameraStream();
    if (!selectedProduct) {
      setProductReviews([]);
      setReviewRating(5);
      setReviewComment('');
      setReviewMedia([]);
      setEditingReviewId(null);
      setReplyingReviewId(null);
      return;
    }

    const reviewsRef = collection(db, 'products', selectedProduct.id, 'reviews');
    const unsubReviews = onSnapshot(reviewsRef, (snapshot) => {
      const parsed: ProductReview[] = snapshot.docs.map((d) => {
        const data = d.data();
        const createdMs =
          typeof data.createdAtMs === 'number'
            ? data.createdAtMs
            : data.createdAt?.toMillis
            ? data.createdAt.toMillis()
            : 0;
        const parsedMedia: ReviewMediaItem[] = Array.isArray(data.media)
          ? data.media.filter((m: unknown) => {
              const item = m as { type?: string; url?: string };
              return item && (item.type === 'image' || item.type === 'video') && Boolean(item.url);
            })
          : [];
        return {
          id: d.id,
          userId: data.userId ?? '',
          authorLabel: data.authorLabel ?? 'Usuário',
          rating: Math.max(1, Math.min(5, Number(data.rating ?? 5))),
          comment: data.comment ?? '',
          media: parsedMedia,
          adminReply: data.adminReply ?? '',
          adminReplyUpdatedAtMs: Number(data.adminReplyUpdatedAtMs ?? 0),
          createdAtMs: createdMs,
          updatedAtMs: Number(data.updatedAtMs ?? 0),
        };
      });
      parsed.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setProductReviews(parsed);

      setReplyDrafts((prev) => {
        const next = { ...prev };
        parsed.forEach((r) => {
          if (next[r.id] === undefined) next[r.id] = r.adminReply || '';
        });
        return next;
      });
    });

    return () => unsubReviews();
  }, [selectedProduct]);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }

    customerOrdersInitializedRef.current = false;
    customerOrderSigsRef.current.clear();

    const ordersRef = collection(db, 'orders');
    const qOrders = isAdmin
      ? query(ordersRef, orderBy('createdAtMs', 'desc'))
      : query(ordersRef, where('userId', '==', user.uid));

    const unsubOrders = onSnapshot(qOrders, (snapshot) => {
      const parsed: OrderRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const rawStatus = data.status as OrderStatus;
        const validStatus: OrderStatus = ORDER_STATUS_OPTIONS.includes(rawStatus)
          ? rawStatus
          : 'Preparando';
        return {
          id: d.id,
          orderNumber: data.orderNumber ?? d.id,
          userId: data.userId ?? '',
          customerName: data.customerName ?? '',
          customerUsername: data.customerUsername ?? '',
          customerEmail: data.customerEmail ?? '',
          customerPhone: data.customerPhone ?? '',
          paymentMethod: data.paymentMethod,
          paymentStatus: data.paymentStatus ?? 'Pago',
          paymentReference: data.paymentReference ?? '',
          installments: data.installments ? Number(data.installments) : undefined,
          adminNotified: Boolean(data.adminNotified ?? true),
          adminSeen: Boolean(data.adminSeen ?? false),
          finalized: Boolean(data.finalized ?? false),
          finalizedAtMs: Number(data.finalizedAtMs ?? 0),
          isManual: Boolean(data.isManual ?? false),
          items: Array.isArray(data.items) ? data.items : [],
          total: Number(data.total ?? 0),
          status: validStatus,
          adminNote: data.adminNote ?? '',
          createdAtMs: Number(data.createdAtMs ?? 0),
        };
      });
      parsed.sort((a, b) => b.createdAtMs - a.createdAtMs);

      if (!isAdmin) {
        // Cliente: avisa (áudio + popup) a cada atualização feita pela loja no pedido
        const sigsMap = customerOrderSigsRef.current;
        const buildSig = (o: OrderRecord): CustomerOrderSig => ({
          status: o.status,
          adminNote: o.adminNote || '',
          paymentStatus: String(o.paymentStatus || ''),
          finalized: Boolean(o.finalized),
          itemsSig: `${o.total}|${JSON.stringify(o.items)}`,
        });

        if (!customerOrdersInitializedRef.current) {
          parsed.forEach((o) => sigsMap.set(o.id, buildSig(o)));
          customerOrdersInitializedRef.current = true;
        } else {
          const updates: { title: string; text: string }[] = [];

          parsed.forEach((o) => {
            const next = buildSig(o);
            const prev = sigsMap.get(o.id);
            sigsMap.set(o.id, next);

            if (!prev) {
              // Pedido novo: só avisa se foi lançado pela loja (pedido manual)
              if (o.isManual) {
                updates.push({
                  title: `Novo pedido #${o.orderNumber}`,
                  text: 'A SR Produções e Eventos adicionou um pedido para você.',
                });
              }
              return;
            }

            const changes: string[] = [];
            if (prev.status !== next.status) {
              changes.push(`Status: ${prev.status} → ${next.status}`);
            }
            if (prev.adminNote !== next.adminNote) {
              changes.push(
                next.adminNote
                  ? `Mensagem da loja: ${next.adminNote}`
                  : 'A observação da loja foi removida'
              );
            }
            if (prev.paymentStatus !== next.paymentStatus) {
              changes.push(`Pagamento: ${next.paymentStatus}`);
            }
            if (prev.finalized !== next.finalized) {
              changes.push(next.finalized ? 'Pedido finalizado' : 'Pedido reaberto');
            }
            if (prev.itemsSig !== next.itemsSig) {
              changes.push('Itens ou valor do pedido atualizados');
            }

            if (changes.length > 0) {
              updates.push({
                title: `Pedido #${o.orderNumber} atualizado`,
                text: changes.join(' • '),
              });
            }
          });

          // Remove assinaturas de pedidos que não existem mais
          const currentIds = new Set(parsed.map((o) => o.id));
          Array.from(sigsMap.keys()).forEach((id) => {
            if (!currentIds.has(id)) sigsMap.delete(id);
          });

          if (updates.length > 0) {
            if (notifPrefsRef.current.soundEnabled) {
              playNotificationSound();
            }
            const first = updates[0];
            triggerMessagePopup(
              {
                id: `order-${Date.now()}`,
                threadUserId: '',
                senderName: updates.length === 1 ? first.title : `${updates.length} pedidos atualizados`,
                previewText: updates.length === 1 ? first.text : `${first.title}: ${first.text}`,
                kind: 'order',
              },
              { ignoreChatOpen: true }
            );
          }
        }
      }

      if (isAdmin) {
        const newlyArrived = parsed.filter(
          (o) => !o.finalized && !o.adminSeen && !seenNotifiedOrderIdsRef.current.has(o.id)
        );
        if (newlyArrived.length > 0) {
          newlyArrived.forEach((o) => seenNotifiedOrderIdsRef.current.add(o.id));
          const latest = newlyArrived[0];
          setToast({
            type: 'ok',
            text:
              newlyArrived.length === 1
                ? `Novo pedido pago #${latest.orderNumber} de ${latest.customerName}!`
                : `${newlyArrived.length} novos pedidos pagos aguardando andamento!`,
          });
        }
      }

      setOrders(parsed);

      setOrderStatusDrafts((prev) => {
        const next = { ...prev };
        parsed.forEach((o) => {
          if (!next[o.id]) next[o.id] = o.status;
        });
        return next;
      });
      setOrderNoteDrafts((prev) => {
        const next = { ...prev };
        parsed.forEach((o) => {
          if (next[o.id] === undefined) next[o.id] = o.adminNote;
        });
        return next;
      });
    });

    return () => unsubOrders();
  }, [user, isAdmin]);

  // Listener em tempo real para Admin (todas as threads) ou Cliente (própria thread)
  useEffect(() => {
    if (!user) {
      setChatThreads([]);
      setCustomerUnreadCount(0);
      setCustomerThreadMeta(null);
      return;
    }

    if (isAdmin) {
      const threadsRef = collection(db, 'chats');
      const unsubThreads = onSnapshot(
        threadsRef,
        (snapshot) => {
          const list: ChatThread[] = snapshot.docs.map((d) => {
            const data = d.data();
            const fallbackUnread = data.unreadByAdmin ? 1 : 0;
            const unreadCountAdmin =
              typeof data.unreadCountAdmin === 'number'
                ? Math.max(0, data.unreadCountAdmin)
                : fallbackUnread;

            return {
              userId: d.id,
              customerName: data.customerName ?? 'Cliente',
              customerUsername: data.customerUsername ?? '',
              customerPhotoURL: data.customerPhotoURL ?? '',
              lastMessageText: data.lastMessageText ?? '',
              lastMessageAtMs: Number(data.lastMessageAtMs ?? 0),
              lastSenderRole: data.lastSenderRole === 'admin' ? 'admin' : 'customer',
              unreadByAdmin: Boolean(data.unreadByAdmin ?? unreadCountAdmin > 0),
              unreadCountAdmin,
              unreadCountCustomer: Number(data.unreadCountCustomer ?? 0),
            };
          });
          list.sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);
          setChatThreads(list);

          if (!adminThreadsInitializedRef.current) {
            list.forEach((t) => {
              seenAdminThreadSignaturesRef.current.set(
                t.userId,
                `${t.lastMessageAtMs}:${t.lastMessageText}`
              );
            });
            adminThreadsInitializedRef.current = true;
            return;
          }

          list.forEach((t) => {
            const sig = `${t.lastMessageAtMs}:${t.lastMessageText}`;
            const prevSig = seenAdminThreadSignaturesRef.current.get(t.userId);
            seenAdminThreadSignaturesRef.current.set(t.userId, sig);

            if (
              t.lastSenderRole === 'customer' &&
              t.lastMessageAtMs > 0 &&
              prevSig &&
              prevSig !== sig
            ) {
              const isViewingThisThread =
                isChatOpenRef.current && selectedChatUserIdRef.current === t.userId;

              if (isViewingThisThread) {
                updateDoc(doc(db, 'chats', t.userId), {
                  unreadByAdmin: false,
                  unreadCountAdmin: 0,
                }).catch(() => {});
              } else {
                if (notifPrefsRef.current.soundEnabled) {
                  playNotificationSound();
                }
                triggerMessagePopup({
                  id: `${t.userId}-${t.lastMessageAtMs}`,
                  threadUserId: t.userId,
                  senderName: t.customerName || t.customerUsername || 'Cliente',
                  previewText: t.lastMessageText,
                });
              }
            }
          });
        },
        (err) => {
          console.error('Erro ao carregar conversas do chat:', err);
        }
      );
      return () => unsubThreads();
    } else {
      setSelectedChatUserId(user.uid);
      const threadRef = doc(db, 'chats', user.uid);
      const unsubCustomerThread = onSnapshot(
        threadRef,
        (snap) => {
          if (!snap.exists()) {
            setCustomerUnreadCount(0);
            setCustomerThreadMeta(null);
            customerThreadInitializedRef.current = true;
            return;
          }

          const data = snap.data();
          const lastText = String(data.lastMessageText ?? '');
          const lastAtMs = Number(data.lastMessageAtMs ?? 0);
          const lastRole: 'customer' | 'admin' =
            data.lastSenderRole === 'admin' ? 'admin' : 'customer';
          const unreadCount = Math.max(0, Number(data.unreadCountCustomer ?? 0));

          setCustomerUnreadCount(unreadCount);
          setCustomerThreadMeta({
            lastMessageText: lastText,
            lastMessageAtMs: lastAtMs,
            lastSenderRole: lastRole,
          });

          const sig = `${lastAtMs}:${lastText}`;
          if (!customerThreadInitializedRef.current) {
            lastCustomerNotifSignatureRef.current = sig;
            customerThreadInitializedRef.current = true;
            return;
          }

          if (
            lastRole === 'admin' &&
            lastAtMs > 0 &&
            lastCustomerNotifSignatureRef.current !== sig
          ) {
            lastCustomerNotifSignatureRef.current = sig;

            if (isChatOpenRef.current) {
              updateDoc(threadRef, { unreadCountCustomer: 0 }).catch(() => {});
            } else {
              if (notifPrefsRef.current.soundEnabled) {
                playNotificationSound();
              }
              triggerMessagePopup({
                id: `${user.uid}-${lastAtMs}`,
                threadUserId: user.uid,
                senderName: 'SR Produções e Eventos',
                previewText: lastText,
              });
            }
          }
        },
        (err) => {
          console.error('Erro ao monitorar conversa do cliente:', err);
        }
      );
      return () => unsubCustomerThread();
    }
  }, [user, isAdmin]);

  // Listener das mensagens da conversa ativa + limpeza de não lidas ao abrir/ver
  useEffect(() => {
    if (!user || !isChatModalOpen) {
      setChatMessages([]);
      return;
    }

    dismissPopupImmediately();

    const activeThreadId = isAdmin ? selectedChatUserId : user.uid;
    if (!activeThreadId) {
      setChatMessages([]);
      return;
    }

    if (isAdmin) {
      updateDoc(doc(db, 'chats', activeThreadId), {
        unreadByAdmin: false,
        unreadCountAdmin: 0,
      }).catch(() => {});
    } else {
      updateDoc(doc(db, 'chats', activeThreadId), {
        unreadCountCustomer: 0,
      }).catch(() => {});
    }

    const msgsRef = collection(db, 'chats', activeThreadId, 'messages');
    const qMsgs = query(msgsRef, orderBy('createdAtMs', 'asc'));

    const unsubMsgs = onSnapshot(
      qMsgs,
      (snapshot) => {
        const parsed: ChatMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: data.senderId ?? '',
            senderRole: data.senderRole === 'admin' ? 'admin' : 'customer',
            senderDisplayName:
              data.senderRole === 'admin'
                ? 'SR Produções e Eventos'
                : data.senderDisplayName ?? 'Cliente',
            text: data.text ?? '',
            createdAtMs: Number(data.createdAtMs ?? 0),
          };
        });
        setChatMessages(parsed);
      },
      (err) => {
        console.error('Erro ao carregar mensagens:', err);
      }
    );

    return () => unsubMsgs();
  }, [user, isAdmin, isChatModalOpen, selectedChatUserId]);

  useEffect(() => {
    if (!isChatModalOpen) return;
    chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatModalOpen]);

  const markOrdersAsSeenByAdmin = async () => {
    if (!isAdmin) return;
    const unseen = orders.filter((o) => !o.adminSeen && !o.finalized);
    if (unseen.length === 0) return;

    await Promise.all(
      unseen.map((o) =>
        updateDoc(doc(db, 'orders', o.id), {
          adminSeen: true,
        }).catch(() => {})
      )
    );
  };

  const handleOpenOrdersModal = () => {
    setIsMenuDrawerOpen(false);
    setAdminOrdersTab('ativos');
    setIsOrdersModalOpen(true);
    if (isAdmin) {
      markOrdersAsSeenByAdmin();
    }
  };

  const handleOpenChatModal = (targetUserId?: string) => {
    if (!user) {
      setToast({ type: 'err', text: 'Faça login para acessar o chat em tempo real.' });
      setIsAuthModalOpen(true);
      return;
    }
    setIsMenuDrawerOpen(false);
    if (isAdmin) {
      if (targetUserId) {
        setSelectedChatUserId(targetUserId);
        markChatThreadAsViewed(targetUserId);
      }
    } else {
      setSelectedChatUserId(user.uid);
      markChatThreadAsViewed(user.uid);
    }
    setIsChatModalOpen(true);
  };

  // Fonte única para "visualizar" uma conversa: limpa não lidas e fecha o popup.
  const markChatThreadAsViewed = (threadUserId: string | null | undefined) => {
    if (!user || !threadUserId) return;
    dismissPopupImmediately();
    if (isAdmin) {
      updateDoc(doc(db, 'chats', threadUserId), {
        unreadByAdmin: false,
        unreadCountAdmin: 0,
      }).catch(() => {});
    } else {
      updateDoc(doc(db, 'chats', user.uid), {
        unreadCountCustomer: 0,
      }).catch((err) => {
        console.warn('Não foi possível zerar o contador de não lidas do cliente:', err);
      });
    }
  };
  const openChatRef = useRef<(targetUserId?: string) => void>(() => {});
  openChatRef.current = handleOpenChatModal;
  const markChatViewedRef = useRef<(threadUserId: string | null | undefined) => void>(() => {});
  markChatViewedRef.current = markChatThreadAsViewed;

  // Redirecionamentos externos para o chat: link com #chat, ?chat=1 ou ?chat=<idDoCliente> (admin)
  useEffect(() => {
    if (!authReady || !user) return;

    const handleChatRedirect = () => {
      const url = new URL(window.location.href);
      const queryChat = url.searchParams.get('chat');
      const hashIsChat = url.hash === '#chat' || url.hash.startsWith('#chat=');
      if (queryChat === null && !hashIsChat) return;

      const hashTarget = url.hash.startsWith('#chat=') ? url.hash.slice(6) : '';
      const target = (queryChat && queryChat !== '1' ? queryChat : hashTarget) || undefined;

      url.searchParams.delete('chat');
      if (hashIsChat) url.hash = '';
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);

      openChatRef.current(target);
    };

    handleChatRedirect();
    window.addEventListener('hashchange', handleChatRedirect);
    return () => window.removeEventListener('hashchange', handleChatRedirect);
  }, [authReady, user]);

  // Chat aberto + aba voltou a ficar visível/focada = mensagens vistas
  useEffect(() => {
    if (!user || !isChatModalOpen) return;

    const onViewed = () => {
      if (document.visibilityState !== 'visible') return;
      markChatViewedRef.current(isAdmin ? selectedChatUserIdRef.current : user.uid);
    };

    document.addEventListener('visibilitychange', onViewed);
    window.addEventListener('focus', onViewed);
    return () => {
      document.removeEventListener('visibilitychange', onViewed);
      window.removeEventListener('focus', onViewed);
    };
  }, [user, isAdmin, isChatModalOpen]);

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanText = chatInputText.trim();
    if (!cleanText) return;

    const targetThreadUserId = isAdmin ? selectedChatUserId : user.uid;
    if (!targetThreadUserId) {
      setToast({ type: 'err', text: 'Selecione um cliente na lista para responder.' });
      return;
    }

    setSendingChatMessage(true);
    try {
      const nowMs = Date.now();
      const customerFullName = [userProfile?.firstName, userProfile?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim();
      const customerLabel =
        customerFullName || userProfile?.username || user.email || 'Cliente';

      const senderRole: 'customer' | 'admin' = isAdmin ? 'admin' : 'customer';
      const senderDisplayName = isAdmin
        ? 'SR Produções e Eventos'
        : customerLabel;

      const threadRef = doc(db, 'chats', targetThreadUserId);

      if (!isAdmin) {
        const currentThreadSnap = await getDoc(threadRef).catch(() => null);
        const currentAdminUnread = Number(currentThreadSnap?.data()?.unreadCountAdmin ?? 0);

        await setDoc(
          threadRef,
          {
            userId: user.uid,
            customerName: customerLabel,
            customerUsername: userProfile?.username || '',
            customerPhotoURL: userProfile?.photoURL || '',
            lastMessageText: cleanText,
            lastMessageAtMs: nowMs,
            lastSenderRole: 'customer',
            unreadByAdmin: true,
            unreadCountAdmin: currentAdminUnread + 1,
          },
          { merge: true }
        );
      } else {
        const currentThreadSnap = await getDoc(threadRef).catch(() => null);
        const currentCustomerUnread = Number(currentThreadSnap?.data()?.unreadCountCustomer ?? 0);

        await setDoc(
          threadRef,
          {
            userId: targetThreadUserId,
            lastMessageText: cleanText,
            lastMessageAtMs: nowMs,
            lastSenderRole: 'admin',
            unreadByAdmin: false,
            unreadCountAdmin: 0,
            unreadCountCustomer: currentCustomerUnread + 1,
          },
          { merge: true }
        );
      }

      await addDoc(collection(db, 'chats', targetThreadUserId, 'messages'), {
        senderId: user.uid,
        senderRole,
        senderDisplayName,
        text: cleanText,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });

      setChatInputText('');
    } catch (err) {
      console.error('Erro ao enviar mensagem no chat:', err);
      setToast({ type: 'err', text: 'Não foi possível enviar a mensagem. Verifique sua conexão.' });
    } finally {
      setSendingChatMessage(false);
    }
  };

  const handleOpenManualOrderFlow = async () => {
    if (!isAdmin) return;
    setShowManualOrderNotice(true);
    if (manualCustomerUsers.length === 0) {
      try {
        const usersSnap = await getDocs(collection(db, 'users'));
        const list: ManagedUserProfile[] = usersSnap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            username: data.username ?? '',
            usernameLower: data.usernameLower ?? normalizeUsername(data.username ?? ''),
            firstName: data.firstName ?? '',
            lastName: data.lastName ?? '',
            phone: data.phone ?? '',
            photoURL: data.photoURL ?? '',
            email: data.email ?? '',
            isAdminUser: false,
          };
        });
        setManualCustomerUsers(list);
      } catch {
        // Permite preenchimento manual mesmo se falhar
      }
    }
  };

  const handleConfirmManualNoticeAndOpenForm = () => {
    setShowManualOrderNotice(false);
    setManualSelectedUserId('');
    setManualCustomerName('');
    setManualCustomerUsername('');
    setManualCustomerEmail('');
    setManualCustomerPhone('');
    const firstProd = products[0];
    setManualProductId(firstProd?.id || 'manual');
    setManualProductName(firstProd?.name || '');
    setManualOption(firstProd?.options?.[0] || 'Padrão');
    setManualEventDate('');
    setManualCustomDetails('');
    setManualQuantity(1);
    setManualTotalPrice(firstProd ? firstProd.price.toFixed(2).replace('.', ',') : '');
    setManualPaymentMethod('pix');
    setManualPaymentReference('');
    setManualAdminNote('');
    setIsManualOrderFormOpen(true);
  };

  const handleSelectManualCustomer = (uid: string) => {
    setManualSelectedUserId(uid);
    if (!uid) return;
    const found = manualCustomerUsers.find((u) => u.uid === uid);
    if (!found) return;
    const fullName = [found.firstName, found.lastName].filter(Boolean).join(' ').trim();
    setManualCustomerName(fullName || found.username || found.email || 'Cliente');
    setManualCustomerUsername(found.username || '');
    setManualCustomerEmail(found.email || '');
    setManualCustomerPhone(found.phone || '');
  };

  const handleSelectManualProduct = (prodId: string) => {
    setManualProductId(prodId);
    const found = products.find((p) => p.id === prodId);
    if (!found) return;
    setManualProductName(found.name);
    setManualOption(found.options[0] || 'Padrão');
    const totalCalc = found.price * Math.max(1, manualQuantity);
    setManualTotalPrice(totalCalc.toFixed(2).replace('.', ','));
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;

    const cleanCustomerName = manualCustomerName.trim();
    const cleanProductName = manualProductName.trim();
    const parsedTotal = parseFloat(manualTotalPrice.replace(',', '.')) || 0;
    const qty = Math.max(1, Number(manualQuantity) || 1);

    if (!cleanCustomerName || !cleanProductName || parsedTotal <= 0) {
      setToast({
        type: 'err',
        text: 'Preencha o cliente, o produto/descrição e um valor válido.',
      });
      return;
    }

    setSavingManualOrder(true);
    try {
      const orderCode = await generateSequentialOrderCode();
      const createdAtMs = Date.now();
      const unitPrice = Number((parsedTotal / qty).toFixed(2));

      const itemSummary: OrderItemSummary = {
        productId: manualProductId || 'manual',
        productName: cleanProductName,
        option: manualOption.trim() || 'Padrão',
        eventDate: manualEventDate,
        customDetails: manualCustomDetails.trim(),
        quantity: qty,
        unitPrice,
      };

      await addDoc(collection(db, 'orders'), {
        orderNumber: orderCode,
        userId: manualSelectedUserId || 'manual_customer',
        customerName: cleanCustomerName,
        customerUsername: manualCustomerUsername.trim(),
        customerEmail: manualCustomerEmail.trim(),
        customerPhone: manualCustomerPhone.trim(),
        paymentMethod: manualPaymentMethod,
        paymentStatus: 'Pago',
        paymentReference: manualPaymentReference.trim() || 'MANUAL-VALIDADO',
        adminNotified: true,
        adminSeen: true,
        finalized: false,
        finalizedAtMs: 0,
        isManual: true,
        items: [itemSummary],
        total: parsedTotal,
        status: 'Preparando' as OrderStatus,
        adminNote: manualAdminNote.trim(),
        createdAtMs,
        createdAt: serverTimestamp(),
      });

      setIsManualOrderFormOpen(false);
      setToast({
        type: 'ok',
        text: `Pedido manual #${orderCode} adicionado com sucesso!`,
      });
    } catch (err) {
      console.error('Erro ao criar pedido manual:', err);
      setToast({ type: 'err', text: 'Não foi possível criar o pedido manual.' });
    } finally {
      setSavingManualOrder(false);
    }
  };

  const handleToggleFinalizeOrder = async (ord: OrderRecord) => {
    if (!isAdmin) return;
    const nextFinalized = !ord.finalized;
    setTogglingFinalizeOrderId(ord.id);
    try {
      await updateDoc(doc(db, 'orders', ord.id), {
        finalized: nextFinalized,
        finalizedAtMs: nextFinalized ? Date.now() : 0,
        updatedAtMs: Date.now(),
      });
      setToast({
        type: 'ok',
        text: nextFinalized
          ? `Pedido #${ord.orderNumber} finalizado e movido para a lista de finalizados.`
          : `Pedido #${ord.orderNumber} reaberto com sucesso!`,
      });
    } catch (err) {
      console.error('Erro ao alterar finalização do pedido:', err);
      setToast({ type: 'err', text: 'Não foi possível atualizar a situação do pedido.' });
    } finally {
      setTogglingFinalizeOrderId(null);
    }
  };

  const loadAllUsersAndAdmins = async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const [usersSnap, adminsSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'admins')),
      ]);

      const activeAdminIds = new Set<string>();
      adminsSnap.forEach((d) => {
        if (d.data()?.active === true) {
          activeAdminIds.add(d.id);
        }
      });

      const list: ManagedUserProfile[] = usersSnap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          username: data.username ?? '',
          usernameLower: data.usernameLower ?? normalizeUsername(data.username ?? ''),
          firstName: data.firstName ?? '',
          lastName: data.lastName ?? '',
          phone: data.phone ?? '',
          photoURL: data.photoURL ?? '',
          email: data.email ?? '',
          isAdminUser: activeAdminIds.has(d.id),
        };
      });

      setManagedUsers(list);
    } catch (err) {
      console.error('Erro ao carregar usuários:', err);
      setToast({ type: 'err', text: 'Não foi possível carregar os perfis de usuários.' });
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleToggleAdminRole = async (target: ManagedUserProfile) => {
    if (!isAdmin) return;
    if (target.uid === user?.uid && target.isAdminUser) {
      setToast({
        type: 'err',
        text: 'Você não pode remover o seu próprio acesso de admin por aqui.',
      });
      return;
    }

    setBusyUserId(target.uid);
    try {
      const adminRef = doc(db, 'admins', target.uid);
      if (target.isAdminUser) {
        await deleteDoc(adminRef);
      } else {
        await setDoc(adminRef, {
          active: true,
          email: target.email,
          username: target.username || '',
        });
      }

      setManagedUsers((prev) =>
        prev.map((item) =>
          item.uid === target.uid ? { ...item, isAdminUser: !target.isAdminUser } : item
        )
      );
      setToast({
        type: 'ok',
        text: !target.isAdminUser
          ? `${target.firstName || target.username || target.email} agora é administrador.`
          : `Permissão de administrador removida de ${target.firstName || target.username || target.email}.`,
      });
    } catch (err) {
      console.error('Erro ao alterar cargo de admin:', err);
      setToast({ type: 'err', text: 'Falha ao atualizar permissão de administrador.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleSaveManagedProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingManagedUser) return;

    setBusyUserId(editingManagedUser.uid);
    try {
      const cleanUsername = (editingManagedUser.username ?? '').trim();
      const cleanUsernameLower = normalizeUsername(cleanUsername);
      if (!cleanUsernameLower) {
        setToast({ type: 'err', text: 'O nome de usuário é obrigatório.' });
        setBusyUserId(null);
        return;
      }

      const previous = managedUsers.find((u) => u.uid === editingManagedUser.uid);
      const mappingSnap = await getDoc(doc(db, 'usernames', cleanUsernameLower));
      if (mappingSnap.exists() && mappingSnap.data()?.uid !== editingManagedUser.uid) {
        setToast({ type: 'err', text: 'Esse nome de usuário já está em uso.' });
        setBusyUserId(null);
        return;
      }

      if (previous?.usernameLower && previous.usernameLower !== cleanUsernameLower) {
        await deleteDoc(doc(db, 'usernames', previous.usernameLower)).catch(() => {});
      }

      await setDoc(doc(db, 'usernames', cleanUsernameLower), {
        uid: editingManagedUser.uid,
        email: editingManagedUser.email.trim(),
        username: cleanUsername,
      });

      const updatedData: UserProfile = {
        username: cleanUsername,
        usernameLower: cleanUsernameLower,
        firstName: editingManagedUser.firstName.trim(),
        lastName: editingManagedUser.lastName.trim(),
        phone: editingManagedUser.phone.trim(),
        photoURL: editingManagedUser.photoURL,
        email: editingManagedUser.email.trim(),
      };

      await setDoc(doc(db, 'users', editingManagedUser.uid), updatedData, { merge: true });

      if (editingManagedUser.uid === user?.uid) {
        setUserProfile(updatedData);
      }

      setManagedUsers((prev) =>
        prev.map((item) =>
          item.uid === editingManagedUser.uid ? { ...item, ...updatedData } : item
        )
      );
      setEditingManagedUser(null);
      setToast({ type: 'ok', text: 'Perfil atualizado com sucesso!' });
    } catch (err) {
      console.error('Erro ao salvar perfil do usuário:', err);
      setToast({ type: 'err', text: 'Não foi possível salvar as alterações do perfil.' });
    } finally {
      setBusyUserId(null);
    }
  };

  useEffect(() => {
    const colRef = collection(db, 'products');
    const unsubProducts = onSnapshot(colRef, async (snapshot) => {
      if (snapshot.empty) {
        const batch = writeBatch(db);
        INITIAL_PRODUCTS.forEach((prod) => {
          const newDocRef = doc(colRef);
          batch.set(newDocRef, prod);
        });
        await batch.commit();
        return;
      }

      const list: Product[] = snapshot.docs.map((d) => {
        const data = d.data();
        const primaryImg = data.image ?? DEFAULT_IMAGE;
        const parsedImages =
          Array.isArray(data.images) && data.images.length > 0
            ? data.images
            : [primaryImg];
        return {
          id: d.id,
          name: data.name ?? '',
          category: data.category ?? 'personalizados',
          price: Number(data.price ?? 0),
          oldPrice: data.oldPrice ? Number(data.oldPrice) : undefined,
          rating: Number(data.rating ?? 5.0),
          sold: Number(data.sold ?? 0),
          image: parsedImages[0] || primaryImg,
          images: parsedImages,
          description: data.description ?? '',
          options: Array.isArray(data.options) && data.options.length > 0 ? data.options : ['Padrão'],
        };
      });
      setProducts(list);
    });

    return () => unsubProducts();
  }, []);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
    setCameraError('');
  };

  const resetZoomState = () => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    setIsDraggingZoom(false);
  };

  const openLightbox = (images: string[], startIndex = 0, title = '') => {
    const validImages = images.length > 0 ? images : [DEFAULT_IMAGE];
    setLightboxImages(validImages);
    setLightboxIndex(Math.max(0, Math.min(startIndex, validImages.length - 1)));
    setLightboxTitle(title);
    resetZoomState();
  };

  const closeLightbox = () => {
    setLightboxImages([]);
    resetZoomState();
  };

  const handleLightboxStep = (delta: number) => {
    if (lightboxImages.length <= 1) return;
    setLightboxIndex((prev) => (prev + delta + lightboxImages.length) % lightboxImages.length);
    resetZoomState();
  };

  const adjustZoom = (delta: number) => {
    setZoomScale((prev) => {
      const next = Math.max(1, Math.min(4, Number((prev + delta).toFixed(2))));
      if (next === 1) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleToggleDoubleZoom = () => {
    if (zoomScale > 1) {
      resetZoomState();
    } else {
      setZoomScale(2.2);
    }
  };

  const handleZoomWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.35 : -0.35);
  };

  const handleZoomMouseDown = (e: React.MouseEvent) => {
    if (zoomScale <= 1) return;
    e.preventDefault();
    setIsDraggingZoom(true);
    dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
  };

  const handleZoomMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingZoom || zoomScale <= 1) return;
    setPanOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleZoomMouseUp = () => {
    setIsDraggingZoom(false);
  };

  const handleZoomTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartScaleRef.current = zoomScale;
    } else if (e.touches.length === 1 && zoomScale > 1) {
      setIsDraggingZoom(true);
      dragStartRef.current = {
        x: e.touches[0].clientX - panOffset.x,
        y: e.touches[0].clientY - panOffset.y,
      };
    }
  };

  const handleZoomTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = Math.max(1, Math.min(4, Number(((dist / pinchStartDistRef.current) * pinchStartScaleRef.current).toFixed(2))));
      setZoomScale(next);
      if (next === 1) setPanOffset({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && isDraggingZoom && zoomScale > 1) {
      setPanOffset({
        x: e.touches[0].clientX - dragStartRef.current.x,
        y: e.touches[0].clientY - dragStartRef.current.y,
      });
    }
  };

  const handleZoomTouchEnd = () => {
    pinchStartDistRef.current = null;
    setIsDraggingZoom(false);
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCamera = async () => {
    setCameraError('');
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile) {
      mobileCameraInputRef.current?.click();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mobileCameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      mobileCameraInputRef.current?.click();
    }
  };

  const handleCaptureCameraPhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const maxWidth = 720;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, width, height);
      const captured = canvas.toDataURL('image/jpeg', 0.72);
      setNewImages((prev) => [...prev, captured]);
    }
    stopCameraStream();
  };

  const handleReviewGallerySelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    try {
      const compressed = await Promise.all(files.map((f) => fileToCompressedDataUrl(f, 720, 0.72)));
      setReviewMedia((prev) => [...prev, ...compressed.map((url) => ({ type: 'image' as const, url }))]);
    } finally {
      e.target.value = '';
    }
  };

  const handleReviewVideoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setToast({ type: 'err', text: 'Escolha um vídeo de até 8 MB.' });
      e.target.value = '';
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setReviewMedia((prev) => [...prev, { type: 'video', url: dataUrl }]);
    } finally {
      e.target.value = '';
    }
  };

  const handleOpenReviewCamera = async () => {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      reviewMobileCameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      reviewStreamRef.current = stream;
      setIsReviewCameraOpen(true);
      setTimeout(() => {
        if (reviewVideoRef.current) {
          reviewVideoRef.current.srcObject = stream;
          reviewVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      reviewMobileCameraInputRef.current?.click();
    }
  };

  const handleCaptureReviewPhoto = () => {
    const video = reviewVideoRef.current;
    if (!video || video.videoWidth === 0) return;

    const maxWidth = 720;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, width, height);
      const captured = canvas.toDataURL('image/jpeg', 0.72);
      setReviewMedia((prev) => [...prev, { type: 'image', url: captured }]);
    }
    stopReviewCameraStream();
  };

  const handleRemoveReviewMedia = (idxToRemove: number) => {
    setReviewMedia((prev) => prev.filter((_, i) => i !== idxToRemove));
  };

  const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalPrice = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

  const activeOrders = orders.filter((o) => !o.finalized);
  const finalizedOrders = orders.filter((o) => Boolean(o.finalized));
  const unseenAdminOrdersCount = isAdmin ? activeOrders.filter((o) => !o.adminSeen).length : 0;

  const adminTotalUnreadChatCount = isAdmin
    ? chatThreads.reduce((acc, t) => {
        const count =
          typeof t.unreadCountAdmin === 'number'
            ? t.unreadCountAdmin
            : t.unreadByAdmin
            ? 1
            : 0;
        return acc + count;
      }, 0)
    : 0;

  const totalUnreadChatCount = isAdmin ? adminTotalUnreadChatCount : customerUnreadCount;

  const displayedOrders = isAdmin
    ? adminOrdersTab === 'ativos'
      ? activeOrders
      : finalizedOrders
    : activeOrders;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const searchSuggestions = normalizedQuery
    ? products.filter(
        (item) =>
          item.name.toLowerCase().includes(normalizedQuery) ||
          item.category.toLowerCase().includes(normalizedQuery) ||
          item.description.toLowerCase().includes(normalizedQuery)
      )
    : [];

  const showSearchDropdown = isSearchFocused && normalizedQuery.length > 0 && searchSuggestions.length > 0;

  const filteredProducts = products.filter((item) => {
    const matchesCategory = selectedCategory === 'todos' || item.category === selectedCategory;
    const matchesSearch =
      !normalizedQuery ||
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.description.toLowerCase().includes(normalizedQuery);
    return matchesCategory && matchesSearch;
  });

  const filteredManagedUsers = managedUsers.filter((u) => {
    const term = userSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      u.firstName.toLowerCase().includes(term) ||
      u.lastName.toLowerCase().includes(term) ||
      (u.username || '').toLowerCase().includes(term) ||
      u.email.toLowerCase().includes(term) ||
      (u.phone || '').toLowerCase().includes(term)
    );
  });

  const resetProductForm = () => {
    setEditingProductId(null);
    setNewName('');
    setNewCategory('personalizados');
    setNewPrice('');
    setNewImageUrlInput('');
    setNewImages([]);
    setNewDescription('');
    setNewOptionsText('Padrão, Personalizado');
  };

  const handleOpenCreateModal = () => {
    resetProductForm();
    setIsAdminPanelOpen(true);
  };

  const handleOpenEditModal = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    if (!isAdmin) return;
    setEditingProductId(product.id);
    setNewName(product.name);
    setNewCategory(product.category);
    setNewPrice(product.price.toFixed(2).replace('.', ','));
    setNewImageUrlInput('');
    setNewImages(product.images.length > 0 ? product.images : [product.image]);
    setNewDescription(product.description);
    setNewOptionsText(product.options.join(', '));
    setIsAdminPanelOpen(true);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    try {
      const compressedList = await Promise.all(
        files.map((file) => fileToCompressedDataUrl(file))
      );
      setNewImages((prev) => [...prev, ...compressedList]);
    } finally {
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrlInput.trim();
    if (!trimmed) return;
    setNewImages((prev) => [...prev, trimmed]);
    setNewImageUrlInput('');
  };

  const handleRemoveProductImage = (indexToRemove: number) => {
    setNewImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSetPrimaryProductImage = (indexToPromote: number) => {
    if (indexToPromote === 0) return;
    setNewImages((prev) => {
      const target = prev[indexToPromote];
      if (!target) return prev;
      return [target, ...prev.filter((_, idx) => idx !== indexToPromote)];
    });
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await fileToCompressedDataUrl(file, 360, 0.75);
      setAvatarInput(compressed);
    } finally {
      e.target.value = '';
    }
  };

  const handleOpenProfileModal = () => {
    if (!user) return;
    setIsMenuDrawerOpen(false);
    setProfileUsername(userProfile?.username ?? '');
    setProfileFirstName(userProfile?.firstName ?? '');
    setProfileLastName(userProfile?.lastName ?? '');
    setProfilePhone(userProfile?.phone ?? '');
    setProfileEmail(user.email ?? userProfile?.email ?? '');
    setProfileAvatar(userProfile?.photoURL ?? '');
    setProfileError('');
    setProfileSuccess('');
    setIsProfileModalOpen(true);
  };

  const handleEditAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await fileToCompressedDataUrl(file, 360, 0.75);
      setProfileAvatar(compressed);
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileError('');
    setProfileSuccess('');
    setSavingProfile(true);

    try {
      const cleanUsername = profileUsername.trim();
      const cleanUsernameLower = normalizeUsername(cleanUsername);
      const cleanFirst = profileFirstName.trim();
      const cleanLast = profileLastName.trim();
      const cleanPhone = profilePhone.trim();
      const cleanEmail = profileEmail.trim();

      if (!cleanUsernameLower || !cleanEmail) {
        setProfileError('O nome de usuário e o e-mail são obrigatórios.');
        setSavingProfile(false);
        return;
      }

      const usernameRef = doc(db, 'usernames', cleanUsernameLower);
      const usernameSnap = await getDoc(usernameRef);
      if (usernameSnap.exists() && usernameSnap.data()?.uid !== user.uid) {
        setProfileError('Esse nome de usuário já está em uso por outra conta.');
        setSavingProfile(false);
        return;
      }

      if (cleanEmail !== (user.email ?? '')) {
        await updateEmail(user, cleanEmail);
      }

      const previousUsernameLower = userProfile?.usernameLower ?? normalizeUsername(userProfile?.username ?? '');
      if (previousUsernameLower && previousUsernameLower !== cleanUsernameLower) {
        await deleteDoc(doc(db, 'usernames', previousUsernameLower)).catch(() => {});
      }

      await setDoc(usernameRef, {
        uid: user.uid,
        email: cleanEmail,
        username: cleanUsername,
      });

      const updatedProfile: UserProfile = {
        username: cleanUsername,
        usernameLower: cleanUsernameLower,
        firstName: cleanFirst,
        lastName: cleanLast,
        phone: cleanPhone,
        photoURL: profileAvatar,
        email: cleanEmail,
      };

      await setDoc(doc(db, 'users', user.uid), updatedProfile, { merge: true });

      const customerFullName = [cleanFirst, cleanLast].filter(Boolean).join(' ').trim();
      await setDoc(
        doc(db, 'chats', user.uid),
        {
          customerName: customerFullName || cleanUsername || cleanEmail,
          customerUsername: cleanUsername,
          customerPhotoURL: profileAvatar,
        },
        { merge: true }
      ).catch(() => {});

      setUserProfile(updatedProfile);
      setProfileSuccess('Perfil atualizado com sucesso!');
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string };
      if (firebaseErr?.code === 'auth/requires-recent-login') {
        setProfileError('Para alterar o e-mail, saia da conta e entre novamente antes de salvar.');
      } else {
        const code = firebaseErr?.code ? ` (${firebaseErr.code})` : '';
        setProfileError(`Não foi possível atualizar o perfil${code}.`);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleOpenProduct = (product: Product, startImgIdx = 0) => {
    setSelectedProduct(product);
    setSelectedProductImgIdx(startImgIdx);
    setSelectedOption(product.options[0] || '');
    setEventDate('');
    setCustomDetails('');
    setReviewRating(5);
    setReviewComment('');
    setReviewMedia([]);
    setEditingReviewId(null);
    setReplyingReviewId(null);
  };

  const requestMercadoPagoPix = async (payload: CheckoutPayload) => {
    setGeneratingMpPix(true);
    setMpPixSession(null);
    setPaymentError('');

    try {
      const description =
        payload.items.length === 1
          ? `${payload.items[0].quantity}x ${payload.items[0].productName}`.slice(0, 120)
          : `Pedido SR Produções (${payload.items.reduce((acc, i) => acc + i.quantity, 0)} itens)`;

      const response = await fetch('/api/mercadopago/create-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: payload.total,
          description,
          payerEmail: user?.email || userProfile?.email || 'cliente@srproducoes.com.br',
          payerFirstName: userProfile?.firstName || userProfile?.username || 'Cliente',
          payerLastName: userProfile?.lastName || 'SR',
          externalReference: `SR-${user?.uid || 'anon'}-${Date.now()}`,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data?.paymentId) {
        setPaymentError(
          data?.error || 'Não foi possível gerar o QR Code Pix no Mercado Pago.'
        );
        return;
      }

      const session: MercadoPagoPixSession = {
        paymentId: String(data.paymentId),
        status: String(data.status || 'pending'),
        qrCode: String(data.qrCode || ''),
        qrCodeBase64: String(data.qrCodeBase64 || ''),
        ticketUrl: data.ticketUrl ? String(data.ticketUrl) : undefined,
        expiresAt: data.expiresAt ?? null,
      };

      setMpPixSession(session);
      if (user) {
        savePersistedPixSession({
          userId: user.uid,
          savedAtMs: Date.now(),
          pendingCheckout: payload,
          mpPixSession: session,
        });
      }
    } catch {
      setPaymentError('Falha de conexão ao gerar Pix em tempo real.');
    } finally {
      setGeneratingMpPix(false);
    }
  };

  const openPaymentModal = (payload: CheckoutPayload) => {
    if (!user) {
      setToast({ type: 'err', text: 'Faça login para realizar o pagamento e gerar seu pedido.' });
      setIsAuthModalOpen(true);
      return;
    }
    if (pendingCheckout && mpPixSession?.paymentId && mpPixSession.status !== 'approved') {
      setIsCheckoutMinimized(false);
      setToast({
        type: 'ok',
        text: 'Você já tem um pagamento Pix em andamento. Conclua ou cancele antes de iniciar outro.',
      });
      return;
    }
    const defaultHolder = [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ').trim();

    setIsCheckoutMinimized(false);
    setPendingCheckout(payload);
    setPaymentMethod('pix');
    setInstallments(1);
    setMpPixSession(null);
    setAutoConfirmingOrder(false);
    setCopiedPixCode(false);
    setCardHolderInput(defaultHolder);
    setCardNumberInput('');
    setCardExpiryInput('');
    setCardCvvInput('');
    setPaymentError('');

    requestMercadoPagoPix(payload);
  };

  const handleCopyPixPayload = async (pixPayload: string) => {
    if (!pixPayload) return;
    try {
      await navigator.clipboard.writeText(pixPayload);
      setCopiedPixCode(true);
      setToast({ type: 'ok', text: 'Código Pix Copia e Cola copiado!' });
      setTimeout(() => setCopiedPixCode(false), 2500);
    } catch {
      setToast({ type: 'err', text: 'Não foi possível copiar automaticamente.' });
    }
  };

  const userExistingReview = user
    ? productReviews.find((r) => r.userId === user.uid) ?? null
    : null;

  const startEditingOwnReview = (rev: ProductReview) => {
    setEditingReviewId(rev.id);
    setReviewRating(rev.rating);
    setReviewComment(rev.comment);
    setReviewMedia(rev.media || []);
  };

  const cancelEditingOwnReview = () => {
    setEditingReviewId(null);
    setReviewRating(5);
    setReviewComment('');
    setReviewMedia([]);
    stopReviewCameraStream();
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!user) {
      setToast({ type: 'err', text: 'Faça login para avaliar e comentar.' });
      setIsAuthModalOpen(true);
      return;
    }

    if (!editingReviewId && userExistingReview) {
      setToast({
        type: 'err',
        text: 'Você já possui um comentário neste produto. Use Editar no seu comentário.',
      });
      return;
    }

    const trimmedComment = reviewComment.trim();
    if (!trimmedComment && reviewMedia.length === 0) {
      setToast({ type: 'err', text: 'Escreva um comentário ou anexe foto/vídeo antes de enviar.' });
      return;
    }

    setSubmittingReview(true);
    try {
      const authorLabel = userProfile?.firstName?.trim()
        ? [userProfile.firstName.trim(), userProfile.lastName?.trim()].filter(Boolean).join(' ')
        : userProfile?.username
        ? userProfile.username
        : user.email || 'Usuário';

      const nowMs = Date.now();
      let updatedList: ProductReview[] = [];

      if (editingReviewId) {
        await updateDoc(doc(db, 'products', selectedProduct.id, 'reviews', editingReviewId), {
          rating: reviewRating,
          comment: trimmedComment,
          media: reviewMedia,
          updatedAtMs: nowMs,
        });
        updatedList = productReviews.map((r) =>
          r.id === editingReviewId
            ? {
                ...r,
                rating: reviewRating,
                comment: trimmedComment,
                media: reviewMedia,
                updatedAtMs: nowMs,
              }
            : r
        );
        setToast({ type: 'ok', text: 'Seu comentário foi atualizado!' });
        setEditingReviewId(null);
      } else {
        const docRef = await addDoc(collection(db, 'products', selectedProduct.id, 'reviews'), {
          userId: user.uid,
          authorLabel,
          rating: reviewRating,
          comment: trimmedComment,
          media: reviewMedia,
          adminReply: '',
          adminReplyUpdatedAtMs: 0,
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
        updatedList = [
          {
            id: docRef.id,
            userId: user.uid,
            authorLabel,
            rating: reviewRating,
            comment: trimmedComment,
            media: reviewMedia,
            adminReply: '',
            createdAtMs: nowMs,
            updatedAtMs: nowMs,
          },
          ...productReviews,
        ];
        setToast({ type: 'ok', text: 'Comentário publicado com sucesso!' });
      }

      if (updatedList.length > 0) {
        const avgRating =
          updatedList.reduce((acc, r) => acc + r.rating, 0) / updatedList.length;
        await updateDoc(doc(db, 'products', selectedProduct.id), {
          rating: Number(avgRating.toFixed(1)),
        }).catch(() => {});
      }

      setReviewComment('');
      setReviewRating(5);
      setReviewMedia([]);
      stopReviewCameraStream();
    } catch (err) {
      console.error('Erro ao salvar avaliação:', err);
      setToast({ type: 'err', text: 'Não foi possível salvar seu comentário.' });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveAdminReply = async (reviewId: string) => {
    if (!isAdmin || !selectedProduct) return;
    const replyText = (replyDrafts[reviewId] ?? '').trim();
    setSavingReplyId(reviewId);
    try {
      await updateDoc(doc(db, 'products', selectedProduct.id, 'reviews', reviewId), {
        adminReply: replyText,
        adminReplyUpdatedAtMs: Date.now(),
      });
      setReplyingReviewId(null);
      setToast({
        type: 'ok',
        text: replyText ? 'Resposta do administrador salva!' : 'Resposta removida.',
      });
    } catch (err) {
      console.error('Erro ao responder comentário:', err);
      setToast({ type: 'err', text: 'Não foi possível salvar a resposta.' });
    } finally {
      setSavingReplyId(null);
    }
  };

  const createUniqueOrderInFirestore = async (
    items: OrderItemSummary[],
    orderTotal: number,
    paymentInfo: {
      paymentMethod: PaymentMethod;
      paymentStatus: PaymentStatus;
      paymentReference: string;
      installments?: number;
    },
    fixedDocId?: string
  ): Promise<OrderRecord> => {
    if (fixedDocId) {
      const orderRef = doc(db, 'orders', fixedDocId);
      const existingDoc = await getDoc(orderRef);
      if (existingDoc.exists()) {
        const existingData = existingDoc.data();
        return {
          id: existingDoc.id,
          orderNumber: existingData.orderNumber ?? existingDoc.id,
          userId: existingData.userId ?? user?.uid ?? 'guest',
          customerName: existingData.customerName ?? '',
          customerUsername: existingData.customerUsername ?? '',
          customerEmail: existingData.customerEmail ?? '',
          customerPhone: existingData.customerPhone ?? '',
          paymentMethod: existingData.paymentMethod ?? paymentInfo.paymentMethod,
          paymentStatus: existingData.paymentStatus ?? 'Pago',
          paymentReference: existingData.paymentReference ?? paymentInfo.paymentReference,
          installments: existingData.installments ? Number(existingData.installments) : undefined,
          adminNotified: Boolean(existingData.adminNotified ?? true),
          adminSeen: Boolean(existingData.adminSeen ?? false),
          finalized: Boolean(existingData.finalized ?? false),
          finalizedAtMs: Number(existingData.finalizedAtMs ?? 0),
          isManual: Boolean(existingData.isManual ?? false),
          items: Array.isArray(existingData.items) ? existingData.items : items,
          total: Number(existingData.total ?? orderTotal),
          status: existingData.status ?? 'Preparando',
          adminNote: existingData.adminNote ?? '',
          createdAtMs: Number(existingData.createdAtMs ?? Date.now()),
        };
      }
    }

    const orderCode = await generateSequentialOrderCode();

    const fullName = [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ').trim();
    const createdAtMs = Date.now();
    const payload = {
      orderNumber: orderCode,
      userId: user?.uid || 'guest',
      customerName: fullName || (userProfile?.username ? userProfile.username : user?.email || 'Cliente'),
      customerUsername: userProfile?.username || '',
      customerEmail: user?.email || userProfile?.email || '',
      customerPhone: userProfile?.phone || '',
      paymentMethod: paymentInfo.paymentMethod,
      paymentStatus: paymentInfo.paymentStatus,
      paymentReference: paymentInfo.paymentReference,
      ...(paymentInfo.paymentMethod === 'credit_card'
        ? { installments: paymentInfo.installments || 1 }
        : {}),
      adminNotified: true,
      adminSeen: false,
      finalized: false,
      finalizedAtMs: 0,
      isManual: false,
      items,
      total: orderTotal,
      status: 'Preparando' as OrderStatus,
      adminNote: '',
      createdAtMs,
      createdAt: serverTimestamp(),
    };

    if (fixedDocId) {
      const orderRef = doc(db, 'orders', fixedDocId);
      await setDoc(orderRef, payload, { merge: true });
      return {
        id: fixedDocId,
        ...payload,
      };
    }

    const docRef = await addDoc(collection(db, 'orders'), payload);
    return {
      id: docRef.id,
      ...payload,
    };
  };

  useEffect(() => {
    if (
      !pendingCheckout ||
      paymentMethod !== 'pix' ||
      !mpPixSession?.paymentId ||
      mpPixSession.status === 'approved'
    ) {
      return;
    }

    const currentPaymentId = mpPixSession.paymentId;
    const deterministicOrderDocId = `mp_pix_${currentPaymentId}`;
    let cancelled = false;

    const verifyPaymentStatus = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(
          `/api/mercadopago/check-payment?paymentId=${encodeURIComponent(currentPaymentId)}`
        );
        const data = await res.json();
        if (!res.ok || cancelled) return;

        if (data.status === 'approved') {
          setMpPixSession((prev) => (prev ? { ...prev, status: 'approved' } : prev));

          if (finalizedMpPaymentIdsRef.current.has(currentPaymentId)) {
            return;
          }
          finalizedMpPaymentIdsRef.current.add(currentPaymentId);
          setAutoConfirmingOrder(true);

          try {
            const createdOrder = await createUniqueOrderInFirestore(
              pendingCheckout.items,
              pendingCheckout.total,
              {
                paymentMethod: 'pix',
                paymentStatus: 'Pago',
                paymentReference: `MP-PIX-${currentPaymentId}`,
              },
              deterministicOrderDocId
            );

            savePersistedPixSession(null);

            if (pendingCheckout.clearCartOnSuccess) {
              setCart([]);
              setIsCartOpen(false);
            }
            setPendingCheckout(null);
            setMpPixSession(null);
            setToast({
              type: 'ok',
              text: `Pix aprovado! Pedido #${createdOrder.orderNumber} criado automaticamente.`,
            });
          } catch (err) {
            console.error('Erro ao registrar pedido após aprovação do Pix:', err);
            finalizedMpPaymentIdsRef.current.delete(currentPaymentId);
            setPaymentError('Pix aprovado no Mercado Pago, mas houve erro ao salvar o pedido. Tentando novamente...');
            // Volta o status para "pending" após alguns segundos para reativar a verificação
            // e tentar criar o pedido de novo automaticamente.
            window.setTimeout(() => {
              setMpPixSession((prev) =>
                prev && prev.paymentId === currentPaymentId && prev.status === 'approved'
                  ? { ...prev, status: 'pending' }
                  : prev
              );
            }, 8000);
          } finally {
            setAutoConfirmingOrder(false);
          }
        }
      } catch {
        // Continua verificando no próximo ciclo
      }
    };

    verifyPaymentStatus();
    const interval = setInterval(verifyPaymentStatus, 4000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [pendingCheckout, paymentMethod, mpPixSession?.paymentId, mpPixSession?.status]);

  const handleConfirmCardPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCheckout || processingPayment || paymentMethod !== 'credit_card') return;

    const holderClean = cardHolderInput.trim();
    const digitsOnly = cardNumberInput.replace(/\D/g, '');
    const expiryClean = cardExpiryInput.trim();
    const cvvDigits = cardCvvInput.replace(/\D/g, '');

    if (holderClean.length < 3) {
      setPaymentError('Informe o nome completo como está no cartão.');
      return;
    }
    if (digitsOnly.length < 13 || digitsOnly.length > 19) {
      setPaymentError('Número de cartão de crédito inválido.');
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$/.test(expiryClean)) {
      setPaymentError('Validade inválida. Use o formato MM/AA.');
      return;
    }
    if (cvvDigits.length < 3 || cvvDigits.length > 4) {
      setPaymentError('Código de segurança (CVV) inválido.');
      return;
    }

    setPaymentError('');
    setProcessingPayment(true);

    try {
      const last4 = digitsOnly.slice(-4);
      const createdOrder = await createUniqueOrderInFirestore(
        pendingCheckout.items,
        pendingCheckout.total,
        {
          paymentMethod: 'credit_card',
          paymentStatus: 'Pago',
          paymentReference: `CARD-••••-${last4}`,
          installments,
        }
      );

      savePersistedPixSession(null);

      if (pendingCheckout.clearCartOnSuccess) {
        setCart([]);
        setIsCartOpen(false);
      }
      setPendingCheckout(null);
      setToast({
        type: 'ok',
        text: `Pagamento confirmado! Pedido #${createdOrder.orderNumber} gerado e enviado para andamento.`,
      });
    } catch (err) {
      console.error('Erro ao gerar pedido:', err);
      setPaymentError('Não foi possível concluir o pagamento e gerar o pedido. Tente novamente.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleBuyNowFromModal = () => {
    if (!selectedProduct) return;

    const singleItem: OrderItemSummary = {
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      option: selectedOption || selectedProduct.options[0] || 'Padrão',
      eventDate,
      customDetails,
      quantity: 1,
      unitPrice: selectedProduct.price,
    };

    setSelectedProduct(null);
    openPaymentModal({
      items: [singleItem],
      total: selectedProduct.price,
    });
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;

    const newItem: CartItem = {
      cartId: `${selectedProduct.id}-${selectedOption}-${eventDate}-${customDetails}-${Date.now()}`,
      product: selectedProduct,
      option: selectedOption || selectedProduct.options[0] || 'Padrão',
      eventDate,
      customDetails,
      quantity: 1,
    };

    setCart((prev) => [...prev, newItem]);
    setSelectedProduct(null);
    setIsCartOpen(true);
  };

  const handleUpdateQty = (cartId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartId === cartId ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (cartId: string) => {
    setCart((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const handleCheckoutCartOnSite = () => {
    if (cart.length === 0) return;

    const itemsSummary: OrderItemSummary[] = cart.map((item) => ({
      productId: item.product.id,
      productName: item.product.name,
      option: item.option,
      eventDate: item.eventDate,
      customDetails: item.customDetails,
      quantity: item.quantity,
      unitPrice: item.product.price,
    }));

    openPaymentModal({
      items: itemsSummary,
      total: totalPrice,
      clearCartOnSuccess: true,
    });
  };

  const handleSaveOrderProgress = async (orderId: string) => {
    if (!isAdmin) return;
    const nextStatus = orderStatusDrafts[orderId] || 'Preparando';
    const nextNote = (orderNoteDrafts[orderId] ?? '').trim();

    setSavingOrderId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: nextStatus,
        adminNote: nextNote,
        adminSeen: true,
        updatedAtMs: Date.now(),
      });
      setToast({ type: 'ok', text: `Status atualizado para "${nextStatus}".` });
    } catch (err) {
      console.error('Erro ao atualizar andamento do pedido:', err);
      setToast({ type: 'err', text: 'Não foi possível atualizar o status do pedido.' });
    } finally {
      setSavingOrderId(null);
    }
  };

  const toggleOrderDetails = (orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const resetAuthFields = () => {
    setLoginIdentifierInput('');
    setUsernameInput('');
    setEmailInput('');
    setPasswordInput('');
    setShowPassword(false);
    setFirstNameInput('');
    setLastNameInput('');
    setPhoneInput('');
    setAvatarInput('');
    setAuthError('');
  };

  const resolveEmailFromIdentifier = async (identifier: string): Promise<string | null> => {
    const trimmed = identifier.trim();
    if (!trimmed) return null;
    if (trimmed.includes('@')) return trimmed;

    const userKey = normalizeUsername(trimmed);
    if (!userKey) return null;

    try {
      const mappingSnap = await getDoc(doc(db, 'usernames', userKey));
      if (mappingSnap.exists() && mappingSnap.data()?.email) {
        return String(mappingSnap.data()?.email);
      }
    } catch {
      // Fallback para consulta em users caso usernames ainda não esteja populado
    }

    try {
      const q = query(collection(db, 'users'), where('usernameLower', '==', userKey));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const foundEmail = snap.docs[0].data()?.email;
        if (foundEmail) return String(foundEmail);
      }
    } catch {
      // Sem permissão de leitura na coleção users
    }

    return null;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const resolvedEmail = await resolveEmailFromIdentifier(loginIdentifierInput);
        if (!resolvedEmail) {
          setAuthError('Nome de usuário ou e-mail não encontrado.');
          setAuthLoading(false);
          return;
        }
        const cred = await signInWithEmailAndPassword(auth, resolvedEmail, passwordInput);
        setIsAuthModalOpen(false);
        setShowLoginPopUp(false);
        resetAuthFields();
        await triggerLoginConfirmationEmail(cred.user);
      } else {
        const cleanUsername = usernameInput.trim();
        const cleanUsernameLower = normalizeUsername(cleanUsername);
        const cleanFirst = firstNameInput.trim();
        const cleanLast = lastNameInput.trim();
        const cleanPhone = phoneInput.trim();
        const trimmedEmail = emailInput.trim();

        if (!cleanUsernameLower) {
          setAuthError('O nome de usuário é obrigatório para criar a conta.');
          setAuthLoading(false);
          return;
        }

        const existingMapping = await getDoc(doc(db, 'usernames', cleanUsernameLower)).catch(() => null);
        if (existingMapping?.exists()) {
          setAuthError('Esse nome de usuário já está em uso. Escolha outro.');
          setAuthLoading(false);
          return;
        }

        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        const profileData: UserProfile = {
          username: cleanUsername,
          usernameLower: cleanUsernameLower,
          firstName: cleanFirst,
          lastName: cleanLast,
          phone: cleanPhone,
          photoURL: avatarInput,
          email: trimmedEmail,
        };
        await Promise.all([
          setDoc(doc(db, 'users', cred.user.uid), {
            ...profileData,
            theme: isDark ? 'dark' : 'light',
          }),
          setDoc(doc(db, 'usernames', cleanUsernameLower), {
            uid: cred.user.uid,
            email: trimmedEmail,
            username: cleanUsername,
          }),
        ]);
        setUserProfile(profileData);
        setIsAuthModalOpen(false);
        setShowLoginPopUp(false);
        resetAuthFields();
        await triggerLoginConfirmationEmail(cred.user, cleanFirst || cleanUsername);
      }
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string };
      const code = firebaseErr?.code ? ` (${firebaseErr.code})` : '';
      setAuthError(`Não foi possível autenticar${code}. Confira os dados informados.`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    savePersistedPixSession(null);
    setPendingCheckout(null);
    setMpPixSession(null);
    dismissPopupImmediately();
    setIsMenuDrawerOpen(false);
    setIsProfileModalOpen(false);
    await signOut(auth);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newName.trim()) return;
    setSavingProduct(true);
    try {
      const parsedPrice = parseFloat(newPrice.replace(',', '.')) || 0;
      const optionsArray = newOptionsText
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);

      const pendingUrl = newImageUrlInput.trim();
      const combinedImages = [
        ...newImages,
        ...(pendingUrl ? [pendingUrl] : []),
      ].filter(Boolean);
      const finalImages = combinedImages.length > 0 ? combinedImages : [DEFAULT_IMAGE];

      const payload = {
        name: newName.trim(),
        category: newCategory,
        price: parsedPrice,
        image: finalImages[0],
        images: finalImages,
        description: newDescription.trim() || 'Produto artesanal feito sob encomenda pela SR Produções e Eventos.',
        options: optionsArray.length > 0 ? optionsArray : ['Padrão'],
      };

      if (editingProductId) {
        await updateDoc(doc(db, 'products', editingProductId), payload);
      } else {
        await addDoc(collection(db, 'products'), {
          ...payload,
          rating: 5.0,
          sold: 0,
        });
      }

      resetProductForm();
      stopCameraStream();
      setIsAdminPanelOpen(false);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (e: React.MouseEvent, productId: string) => {
    e.stopPropagation();
    if (!isAdmin) return;
    await deleteDoc(doc(db, 'products', productId));
  };

  const trimmedFirstName = userProfile?.firstName?.trim() ?? '';
  const trimmedUsername = userProfile?.username?.trim() ?? '';
  const displayAccountLabel = trimmedFirstName
    ? trimmedFirstName
    : trimmedUsername
    ? trimmedUsername
    : isAdmin
    ? 'Admin'
    : 'Comprador';

  const selectedModalImages = selectedProduct
    ? selectedProduct.images.length > 0
      ? selectedProduct.images
      : [selectedProduct.image]
    : [];

  const averageReviewRating =
    productReviews.length > 0
      ? (
          productReviews.reduce((acc, r) => acc + r.rating, 0) / productReviews.length
        ).toFixed(1)
      : selectedProduct?.rating.toFixed(1) ?? '5.0';

  const getStatusBadgeStyle = (status: OrderStatus) => {
    switch (status) {
      case 'Pronto':
        return isDark
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
          : 'bg-emerald-50 text-emerald-700 border-emerald-300';
      case 'Entregue':
        return isDark
          ? 'bg-sky-500/20 text-sky-300 border-sky-500/35'
          : 'bg-sky-50 text-sky-700 border-sky-300';
      case 'Falta informações':
        return isDark
          ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
          : 'bg-amber-50 text-amber-800 border-amber-300';
      case 'Preparando':
      default:
        return isDark
          ? 'bg-purple-500/20 text-purple-200 border-purple-500/35'
          : 'bg-purple-50 text-purple-800 border-purple-300';
    }
  };

  const reviewPhotoUrls = reviewMedia.filter((m) => m.type === 'image').map((m) => m.url);
  const selectedChatThread = isAdmin
    ? chatThreads.find((t) => t.userId === selectedChatUserId) ?? null
    : null;

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-300 ${
        isDark
          ? 'dark-mode bg-[#0A090E] text-zinc-100'
          : 'bg-[#FAF7FC] text-[#2D223C]'
      }`}
    >
      <header
        className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors duration-300 ${
          isDark
            ? 'bg-[#0A090E]/85 border-white/10'
            : 'bg-white/85 border-purple-100/80 shadow-xs'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleScrollToTop}
            aria-label="Voltar ao topo"
            className="order-1 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <img
              src="/logo-sr1.png"
              alt="SR Produções e Eventos - Sonho Realizado"
              className={`h-20 md:h-28 w-auto object-contain transition-all ${
                isDark ? 'rounded-xl brightness-105 contrast-105' : 'rounded-xl'
              }`}
            />
          </button>

          <div ref={searchBoxRef} className="order-3 md:order-2 w-full md:w-80 lg:w-96 relative">
            <input
              type="text"
              placeholder="Buscar personalizados, bolos, decoração, convites..."
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchFocused(true);
              }}
              className={`w-full pl-4 pr-11 py-2.5 rounded-full border text-sm focus:outline-none focus:ring-2 transition-all ${
                isDark
                  ? 'bg-[#16141F] border-white/10 text-zinc-100 placeholder-zinc-500 focus:ring-purple-500/40 focus:bg-[#1C1926]'
                  : 'bg-purple-50/70 border-purple-100 text-gray-800 placeholder-gray-400 focus:ring-purple-300 focus:bg-white'
              }`}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchFocused(false);
                }}
                aria-label="Limpar busca"
                className="absolute right-1.5 top-1.5 w-8 h-8 rounded-full bg-sr-gradient text-white flex items-center justify-center shadow-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsSearchFocused(true)}
                aria-label="Pesquisar"
                className="absolute right-1.5 top-1.5 w-8 h-8 rounded-full bg-sr-gradient text-white flex items-center justify-center shadow-xs cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            {showSearchDropdown && (
              <div
                className={`absolute left-0 right-0 mt-2 rounded-2xl border shadow-2xl overflow-hidden z-50 max-h-80 overflow-y-auto ${
                  isDark
                    ? 'bg-[#14121B] border-white/15 text-zinc-100 shadow-black/70'
                    : 'bg-white border-purple-100 text-gray-800 shadow-purple-200/50'
                }`}
              >
                {searchSuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIsSearchFocused(false);
                      handleOpenProduct(item, 0);
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors border-b last:border-b-0 cursor-pointer ${
                      isDark
                        ? 'border-white/5 hover:bg-[#1E1B2A]'
                        : 'border-purple-50 hover:bg-purple-50/70'
                    }`}
                  >
                    <img
                      src={item.images[0] || item.image}
                      alt={item.name}
                      className="w-11 h-11 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate">{item.name}</p>
                      <span className="text-xs font-bold text-sr-gradient">
                        R$ {item.price.toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="order-2 md:order-3 flex items-center justify-end gap-3">
            {user ? (
              <button
                type="button"
                onClick={handleOpenProfileModal}
                aria-label="Abrir meu perfil"
                title={`Perfil de ${displayAccountLabel}`}
                className="flex flex-col items-center cursor-pointer group"
              >
                <span
                  className={`w-9 h-9 rounded-full overflow-hidden border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                    isDark
                      ? 'bg-[#16141F] border-purple-400/50'
                      : 'bg-purple-50 border-purple-300'
                  }`}
                >
                  {userProfile?.photoURL ? (
                    <img
                      src={userProfile.photoURL}
                      alt={displayAccountLabel}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-purple-400" />
                  )}
                </span>
                <span className="text-[10px] leading-tight font-semibold mt-0.5 max-w-[78px] truncate">
                  {displayAccountLabel}
                </span>
              </button>
            ) : (
              <div ref={loginButtonWrapperRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowLoginPopUp(false);
                    resetAuthFields();
                    setIsAuthModalOpen(true);
                  }}
                  aria-label="Fazer login"
                  title="Login"
                  className="p-1.5 bg-sr-gradient text-white rounded-xl shadow-sm hover:opacity-95 transition-opacity flex items-center justify-center cursor-pointer"
                >
                  <LogIn className="w-5 h-5" />
                </button>

                {authReady && showLoginPopUp && !isAuthModalOpen && (
                  <div
                    role="dialog"
                    aria-label="Convite de login"
                    className={`fixed left-4 right-4 mt-2 max-w-[calc(100vw-2rem)] sm:left-auto sm:right-4 sm:w-56 sm:max-w-none rounded-2xl p-3 border shadow-xl backdrop-blur-md z-50 transition-all ${
                      isDark
                        ? 'bg-[#14121B]/90 border-white/15 text-zinc-100 shadow-black/40'
                        : 'bg-white/95 border-purple-200/80 text-[#2D223C] shadow-purple-900/10'
                    }`}
                  >
                    <p className="text-xs font-semibold mb-2">
                      Gostaria de fazer login?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowLoginPopUp(false);
                          resetAuthFields();
                          setAuthMode('login');
                          setIsAuthModalOpen(true);
                        }}
                        className="flex-1 min-h-9 py-1.5 px-3 rounded-full bg-sr-gradient text-white text-xs font-semibold shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
                      >
                        Sim
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLoginPopUp(false)}
                        className={`flex-1 min-h-9 py-1.5 px-3 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                          isDark
                            ? 'border-white/15 bg-black/25 text-zinc-200 hover:bg-black/40'
                            : 'border-purple-200/80 bg-white/70 text-purple-950 hover:bg-white'
                        }`}
                      >
                        Não
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsMenuDrawerOpen(true)}
              aria-label="Abrir menu de configurações"
              title="Menu e Configurações"
              className="relative p-1.5 hover:opacity-85 transition-opacity cursor-pointer"
            >
              <Menu className="w-7 h-7 text-purple-400" />
              {user && ((isAdmin && unseenAdminOrdersCount > 0) || totalUnreadChatCount > 0) && (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0A090E] absolute top-1 right-1" />
              )}
            </button>
          </div>
        </div>
      </header>

      <div
        aria-hidden={!isMenuDrawerOpen}
        className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-300 ${
          isMenuDrawerOpen
            ? 'bg-black/70 backdrop-blur-xs opacity-100 pointer-events-auto'
            : 'bg-black/0 opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsMenuDrawerOpen(false)}
      >
        <aside
          aria-label="Barra lateral de configurações"
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-xs h-full flex flex-col justify-between p-5 border-l shadow-2xl transform transition-transform duration-300 ease-out ${
            isMenuDrawerOpen ? 'translate-x-0' : 'translate-x-full'
          } ${
            isDark
              ? 'bg-[#14121B] border-white/10 text-zinc-100'
              : 'bg-white border-purple-100 text-gray-800'
          }`}
        >
          <div className="space-y-5 overflow-y-auto pr-1">
            <div className={`flex items-center justify-between pb-3.5 border-b ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-400" />
                <h3 className="font-bold text-base">Configurações</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMenuDrawerOpen(false)}
                aria-label="Fechar menu"
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-purple-50'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {user ? (
              <button
                type="button"
                onClick={handleOpenProfileModal}
                className={`w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#1C1926] border-white/10 hover:border-purple-400/40 hover:bg-[#231F2F]'
                    : 'bg-purple-50/50 border-purple-100 hover:border-purple-300 hover:bg-purple-50'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-[#14121B] border-white/10' : 'bg-white border-purple-200'
                  }`}
                >
                  {userProfile?.photoURL ? (
                    <img
                      src={userProfile.photoURL}
                      alt={displayAccountLabel}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5 text-purple-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate">{displayAccountLabel}</p>
                  <p className="text-[11px] opacity-70 truncate">{user.email}</p>
                  {isAdmin && (
                    <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-300'}`}>
                      Administrador
                    </span>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
              </button>
            ) : (
              <div
                className={`p-3.5 rounded-2xl border space-y-2.5 text-xs ${
                  isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50/50 border-purple-100'
                }`}
              >
                <p className="opacity-80">Entre na sua conta para gerenciar perfil e pedidos.</p>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuDrawerOpen(false);
                    resetAuthFields();
                    setIsAuthModalOpen(true);
                  }}
                  className="w-full py-2.5 px-4 rounded-full bg-sr-gradient text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Entrar / Criar conta</span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-60 px-1">
                Conta e Pedidos
              </p>

              {user && (
                <>
                  <button
                    type="button"
                    onClick={handleOpenOrdersModal}
                    className={`w-full px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                      isAdmin && unseenAdminOrdersCount > 0
                        ? (isDark ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/25' : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100')
                        : isDark
                        ? 'bg-[#1C1926] text-zinc-100 border-white/10 hover:bg-[#252132]'
                        : 'bg-white text-purple-950 border-purple-100 hover:bg-purple-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {isAdmin && unseenAdminOrdersCount > 0 ? (
                        <BellRing className={`w-4 h-4 ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`} />
                      ) : (
                        <ClipboardList className="w-4 h-4 text-purple-400" />
                      )}
                      <span>
                        {isAdmin
                          ? `Pedidos (${activeOrders.length})`
                          : `Meus Pedidos (${activeOrders.length})`}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {isAdmin && unseenAdminOrdersCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-black">
                          +{unseenAdminOrdersCount} novo{unseenAdminOrdersCount > 1 ? 's' : ''}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 opacity-50" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenChatModal()}
                    className={`w-full px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                      totalUnreadChatCount > 0
                        ? (isDark ? 'bg-purple-500/20 text-purple-200 border-purple-400/45 hover:bg-purple-500/30' : 'bg-purple-100 text-purple-900 border-purple-300 hover:bg-purple-200')
                        : isDark
                        ? 'bg-[#1C1926] text-zinc-100 border-white/10 hover:bg-[#252132]'
                        : 'bg-white text-purple-950 border-purple-100 hover:bg-purple-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <MessageSquare className="w-4 h-4 text-pink-400" />
                      <span>
                        {isAdmin
                          ? `Chat Clientes (${chatThreads.length})`
                          : 'Chat em Tempo Real'}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {totalUnreadChatCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-500 text-white">
                          {totalUnreadChatCount}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 opacity-50" />
                    </span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuDrawerOpen(false);
                        setUserSearch('');
                        setEditingManagedUser(null);
                        setIsUsersModalOpen(true);
                        loadAllUsersAndAdmins();
                      }}
                      className={`w-full px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                        isDark
                          ? 'bg-purple-500/15 text-purple-200 border-purple-400/35 hover:bg-purple-500/25'
                          : 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Users className="w-4 h-4 text-purple-400" />
                        <span>Perfis / Admins</span>
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-50" />
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-60 px-1">
                Som e Notificações
              </p>

              <button
                type="button"
                onClick={() => updateNotifPrefs({ popupsEnabled: !notifPrefs.popupsEnabled })}
                className={`w-full px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#1C1926] text-zinc-100 border-white/10 hover:bg-[#252132]'
                    : 'bg-white text-purple-950 border-purple-100 hover:bg-purple-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {notifPrefs.popupsEnabled ? (
                    <Bell className="w-4 h-4 text-purple-400" />
                  ) : (
                    <BellOff className="w-4 h-4 text-zinc-400" />
                  )}
                  <span>Pop-ups de mensagem</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    notifPrefs.popupsEnabled
                      ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-300')
                      : (isDark ? 'bg-zinc-500/20 text-zinc-400 border border-white/10' : 'bg-gray-100 text-gray-600 border border-gray-300')
                  }`}
                >
                  {notifPrefs.popupsEnabled ? 'Ligado' : 'Desligado'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextSound = !notifPrefs.soundEnabled;
                  updateNotifPrefs({ soundEnabled: nextSound });
                  if (nextSound) {
                    playNotificationSound();
                  }
                }}
                className={`w-full px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#1C1926] text-zinc-100 border-white/10 hover:bg-[#252132]'
                    : 'bg-white text-purple-950 border-purple-100 hover:bg-purple-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {notifPrefs.soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-pink-400" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-zinc-400" />
                  )}
                  <span>Som das mensagens</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    notifPrefs.soundEnabled
                      ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-300')
                      : (isDark ? 'bg-zinc-500/20 text-zinc-400 border border-white/10' : 'bg-gray-100 text-gray-600 border border-gray-300')
                  }`}
                >
                  {notifPrefs.soundEnabled ? 'Ligado' : 'Desligado'}
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-60 px-1">
                Aparência
              </p>

              <button
                type="button"
                onClick={handleToggleTheme}
                className={`w-full px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#1C1926] text-purple-200 border-white/10 hover:bg-[#252132]'
                    : 'bg-white text-purple-950 border-purple-100 hover:bg-purple-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {isDark ? (
                    <>
                      <Sun className="w-4 h-4 text-amber-400" />
                      <span>Tema Claro</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4 text-purple-600" />
                      <span>Tema Escuro</span>
                    </>
                  )}
                </span>
                <span className="text-[11px] opacity-65">
                  {isDark ? 'Ativo: Escuro' : 'Ativo: Claro'}
                </span>
              </button>
            </div>
          </div>

          <div className={`pt-3.5 border-t space-y-2 ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border text-xs font-semibold transition-colors ${
                isDark
                  ? 'bg-[#1C1926] text-zinc-100 border-white/15 hover:bg-[#252132]'
                  : 'bg-white text-purple-950 border-purple-200 hover:bg-purple-50'
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 text-pink-500"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>Siga-nos</span>
            </a>

            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-sr-gradient text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Fale conosco</span>
            </a>
          </div>
        </aside>
      </div>

      <section className="max-w-6xl mx-auto w-full px-4 pt-6">
        <div
          className={`rounded-3xl bg-sr-gradient p-6 md:p-10 text-white relative overflow-hidden ${
            isDark ? 'shadow-xl shadow-purple-950/30 border border-white/10' : 'shadow-lg shadow-purple-200/60'
          }`}
        >
          <div className="relative z-10 max-w-2xl mx-auto text-center flex flex-col items-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/25 backdrop-blur-xs text-xs font-medium mb-3">
              <Sparkles className="w-3.5 h-3.5" /> SR Produções e Eventos • Feito com amor
            </span>
            <h2 className="text-2xl md:text-4xl font-bold leading-tight mb-3">
              Você sonha, nós realizamos!!!
            </h2>
            <p className="text-white/90 text-sm md:text-base leading-relaxed">
              Personalizados, Decoração, Bolos e Doces e Convites sob medida para tornar sua comemoração inesquecível.
            </p>
          </div>

          <div className="absolute -right-12 -bottom-12 w-64 h-64 rounded-full bg-white/10 blur-xl pointer-events-none" />
          <div className="absolute right-24 -top-16 w-48 h-48 rounded-full bg-pink-300/15 blur-lg pointer-events-none" />
        </div>
      </section>

      <section className="max-w-6xl mx-auto w-full px-4 pt-7 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center">
              <span className="sr-only">Filtrar categoria</span>
              <select
                aria-label="Filtrar por categoria"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as 'todos' | 'personalizados' | 'decoracao' | 'bolos-doces' | 'convites')}
                className={`appearance-none pl-4 pr-9 py-2.5 rounded-full text-sm font-semibold border transition-all cursor-pointer focus:outline-none focus:ring-2 ${
                  isDark
                    ? 'bg-[#16141F] text-zinc-100 border-white/15 hover:bg-[#1F1C2B] focus:ring-purple-500/40'
                    : 'bg-white text-purple-950 border-purple-200 hover:bg-purple-50 focus:ring-purple-300'
                }`}
              >
                <option value="todos">Filtro: Todos</option>
                <option value="personalizados">Filtro: Personalizados</option>
                <option value="decoracao">Filtro: Decoração</option>
                <option value="bolos-doces">Filtro: Bolo e Doces</option>
                <option value="convites">Filtro: Convites</option>
              </select>
              <ChevronDown className="w-4 h-4 pointer-events-none absolute right-3 text-purple-400" />
            </label>

            {selectedCategory !== 'todos' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('todos')}
                className={`px-3 py-2 rounded-full text-xs font-medium border cursor-pointer ${
                  isDark
                    ? 'bg-purple-500/15 text-purple-200 border-purple-400/30 hover:bg-purple-500/25'
                    : 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100'
                }`}
              >
                Limpar filtro
              </button>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold whitespace-nowrap bg-sr-gradient text-white transition-all cursor-pointer ${
                isDark
                  ? 'shadow-lg shadow-purple-500/35 ring-1 ring-purple-300/35 hover:brightness-110'
                  : 'shadow-lg shadow-purple-400/35 ring-1 ring-purple-300/50 hover:brightness-105'
              }`}
            >
              <CirclePlus className="w-4 h-4" />
              <span>Adicionar produto</span>
            </button>
          )}
        </div>
      </section>

      <main className="max-w-6xl mx-auto w-full px-4 py-5 flex-1">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {filteredProducts.map((product) => {
            const productImages = product.images.length > 0 ? product.images : [product.image];
            const activeIdx = Math.min(cardActiveImages[product.id] ?? 0, productImages.length - 1);
            const currentCardImg = productImages[activeIdx] || product.image;

            return (
              <div
                key={product.id}
                onClick={() => handleOpenProduct(product, activeIdx)}
                style={isDark ? undefined : LIGHT_CARD_GRADIENT_BORDER_STYLE}
                className={`group rounded-3xl overflow-hidden transition-all duration-300 cursor-pointer flex flex-col hover:-translate-y-1 ${
                  isDark
                    ? 'bg-[#14121B] border border-white/10 hover:border-purple-500/40 hover:shadow-xl hover:shadow-purple-950/40'
                    : 'bg-white shadow-xs hover:shadow-xl hover:shadow-purple-200/40'
                }`}
              >
                <div className={`aspect-square overflow-hidden relative ${isDark ? 'bg-[#1C1926]' : 'bg-purple-50'}`}>
                  <img
                    src={currentCardImg}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />

                  {product.oldPrice && (
                    <span className="absolute top-3 left-3 bg-sr-gradient text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-xs">
                      Oferta
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openLightbox(productImages, activeIdx, product.name);
                    }}
                    title="Ampliar e dar zoom na foto"
                    className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/65 text-white hover:bg-purple-600 flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>

                  {productImages.length > 1 && (
                    <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-semibold backdrop-blur-xs">
                      {activeIdx + 1}/{productImages.length} fotos
                    </span>
                  )}

                  {isAdmin && (
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => handleOpenEditModal(e, product)}
                        title="Editar produto"
                        className="w-8 h-8 rounded-full bg-black/70 text-purple-200 hover:bg-purple-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteProduct(e, product.id)}
                        title="Excluir produto"
                        className="w-8 h-8 rounded-full bg-black/70 text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {productImages.length > 1 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="px-3 pt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
                  >
                    {productImages.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCardActiveImages((prev) => ({ ...prev, [product.id]: idx }));
                        }}
                        onDoubleClick={() => openLightbox(productImages, idx, product.name)}
                        title={`Ver foto ${idx + 1}`}
                        className={`w-9 h-9 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          activeIdx === idx
                            ? 'border-purple-500 scale-105'
                            : isDark
                            ? 'border-white/10 opacity-70 hover:opacity-100'
                            : 'border-purple-100 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${product.name} - foto ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3
                      className={`text-sm font-medium line-clamp-2 mb-2 transition-colors ${
                        isDark
                          ? 'text-zinc-200 group-hover:text-purple-300'
                          : 'text-gray-800 group-hover:text-purple-700'
                      }`}
                    >
                      {product.name}
                    </h3>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className="text-lg font-bold text-sr-gradient">
                        R$ {product.price.toFixed(2).replace('.', ',')}
                      </span>
                      {product.oldPrice && (
                        <span className={`text-xs line-through ${isDark ? 'text-zinc-500' : 'text-gray-400'}`}>
                          R$ {product.oldPrice.toFixed(2).replace('.', ',')}
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex items-center justify-between text-[11px] pt-2 border-t ${
                        isDark ? 'text-zinc-400 border-white/10' : 'text-gray-500 border-purple-50'
                      }`}
                    >
                      <span className={`flex items-center gap-1 ${isDark ? 'text-amber-400' : 'text-amber-600'} font-medium`}>
                        <Star className="w-3.5 h-3.5 fill-amber-400" /> {product.rating.toFixed(1)}
                      </span>
                      <span>{product.sold} pedidos</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {pendingCheckout && isCheckoutMinimized && (
        <div className="fixed bottom-4 left-4 z-50 max-w-[calc(100vw-6rem)]">
          <div
            className={`flex items-center gap-2 pl-4 pr-2 py-2 rounded-full border shadow-xl ${
              isDark
                ? 'bg-[#14121B] border-purple-500/40 text-zinc-100'
                : 'bg-white border-purple-200 text-gray-800'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsCheckoutMinimized(false)}
              aria-label="Reabrir pagamento"
              className="flex items-center gap-2 text-left cursor-pointer min-w-0"
            >
              <span className="relative flex w-2.5 h-2.5 shrink-0">
                <span className="absolute inline-flex w-full h-full rounded-full bg-amber-400 opacity-75 animate-ping" />
                <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-amber-400" />
              </span>
              <span className="text-xs leading-tight min-w-0">
                <span className="block font-bold truncate">
                  {autoConfirmingOrder || mpPixSession?.status === 'approved'
                    ? 'Pix aprovado! Criando pedido...'
                    : 'Aguardando pagamento do Pix'}
                </span>
                <span className="block opacity-75">
                  R$ {pendingCheckout.total.toFixed(2).replace('.', ',')} • toque para reabrir
                </span>
              </span>
              <ChevronUp className="w-4 h-4 shrink-0 text-purple-400" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Cancelar este pagamento? O QR Code Pix atual deixará de ser acompanhado.')) {
                  savePersistedPixSession(null);
                  setPendingCheckout(null);
                  setMpPixSession(null);
                }
              }}
              aria-label="Cancelar pagamento"
              title="Cancelar pagamento"
              className={`w-7 h-7 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer shrink-0`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {pendingCheckout && !isCheckoutMinimized && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-purple-500/15">
              <div>
                <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-purple-400' : 'text-purple-700'} flex items-center gap-1`}>
                  <Lock className="w-3 h-3" /> Pagamento Seguro pelo Site
                </span>
                <h3 className="font-bold text-lg">Confirmar e Validar Pagamento</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (mpPixSession?.paymentId) {
                    // Pix em andamento: apenas minimiza, a verificação continua em segundo plano
                    setPaymentMethod('pix');
                    setIsCheckoutMinimized(true);
                    return;
                  }
                  savePersistedPixSession(null);
                  setPendingCheckout(null);
                  setMpPixSession(null);
                }}
                aria-label={mpPixSession?.paymentId ? 'Minimizar pagamento' : 'Fechar pagamento'}
                title={mpPixSession?.paymentId ? 'Minimizar (o Pix continua sendo verificado)' : 'Fechar'}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                {mpPixSession?.paymentId ? <ChevronDown className="w-5 h-5" /> : <X className="w-5 h-5" />}
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                  isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50/50 border-purple-100'
                }`}
              >
                <div>
                  <p className="font-semibold">
                    {pendingCheckout.items.length === 1
                      ? `${pendingCheckout.items[0].quantity}x ${pendingCheckout.items[0].productName}`
                      : `${pendingCheckout.items.reduce((acc, i) => acc + i.quantity, 0)} itens no pedido`}
                  </p>
                  <p className="text-[11px] opacity-75 mt-0.5">
                    {paymentMethod === 'pix'
                      ? 'O pedido é gerado automaticamente assim que o Pix for aprovado.'
                      : 'Valor selecionado e confirmado para gerar o número do pedido.'}
                  </p>
                </div>
                <span className="text-lg font-bold text-sr-gradient shrink-0">
                  R$ {pendingCheckout.total.toFixed(2).replace('.', ',')}
                </span>
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-sm">Forma de pagamento</label>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('pix');
                      setPaymentError('');
                      if (!mpPixSession && !generatingMpPix) {
                        requestMercadoPagoPix(pendingCheckout);
                      }
                    }}
                    className={`p-3 rounded-2xl border flex items-center justify-center gap-2 font-semibold transition-all cursor-pointer ${
                      paymentMethod === 'pix'
                        ? (isDark ? 'border-purple-500 bg-purple-500/15 text-purple-200 ring-1 ring-purple-400/40' : 'border-purple-500 bg-purple-100 text-purple-900 ring-1 ring-purple-300')
                        : isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-300 hover:border-purple-400/30'
                        : 'border-purple-100 bg-purple-50/40 text-gray-700 hover:border-purple-300'
                    }`}
                  >
                    <QrCode className="w-4 h-4 text-purple-400" />
                    <span>Pix (QR Code)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('credit_card');
                      setPaymentError('');
                    }}
                    className={`p-3 rounded-2xl border flex items-center justify-center gap-2 font-semibold transition-all cursor-pointer ${
                      paymentMethod === 'credit_card'
                        ? (isDark ? 'border-purple-500 bg-purple-500/15 text-purple-200 ring-1 ring-purple-400/40' : 'border-purple-500 bg-purple-100 text-purple-900 ring-1 ring-purple-300')
                        : isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-300 hover:border-purple-400/30'
                        : 'border-purple-100 bg-purple-50/40 text-gray-700 hover:border-purple-300'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-pink-400" />
                    <span>Cartão de crédito</span>
                  </button>
                </div>

                {paymentMethod === 'pix' ? (
                  <div
                    className={`p-4 rounded-2xl border space-y-3 text-[11px] leading-relaxed ${
                      isDark ? 'bg-[#1C1926] border-white/10 text-zinc-300' : 'bg-purple-50/50 border-purple-100 text-gray-700'
                    }`}
                  >
                    {generatingMpPix ? (
                      <p className="text-center py-6 font-medium opacity-80">
                        Gerando QR Code Pix em tempo real via Mercado Pago...
                      </p>
                    ) : mpPixSession ? (
                      <>
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          <div className="p-2.5 rounded-2xl bg-white shrink-0 shadow-xs">
                            {mpPixSession.qrCodeBase64 ? (
                              <img
                                src={`data:image/png;base64,${mpPixSession.qrCodeBase64}`}
                                alt="QR Code Pix Mercado Pago"
                                className="w-[136px] h-[136px] object-contain"
                              />
                            ) : mpPixSession.qrCode ? (
                              <QRCodeSVG value={mpPixSession.qrCode} size={136} level="M" />
                            ) : null}
                          </div>
                          <div className="flex-1 space-y-1.5 text-center sm:text-left">
                            <p className={`text-[11px] uppercase tracking-wider font-bold ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                              QR Code Pix Mercado Pago
                            </p>
                            <p className="text-xl font-bold text-sr-gradient">
                              R$ {pendingCheckout.total.toFixed(2).replace('.', ',')}
                            </p>
                            <p className="opacity-75">
                              ID Pagamento: <strong>{mpPixSession.paymentId}</strong>
                            </p>
                            <p className={`${isDark ? 'text-emerald-400' : 'text-emerald-600'} font-semibold`}>
                              {autoConfirmingOrder || mpPixSession.status === 'approved'
                                ? 'Pagamento aprovado! Gerando pedido...'
                                : 'Aguardando pagamento automático...'}
                            </p>
                          </div>
                        </div>

                        {mpPixSession.qrCode && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-semibold">Pix Copia e Cola:</span>
                              <button
                                type="button"
                                onClick={() => handleCopyPixPayload(mpPixSession.qrCode)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${isDark ? 'bg-purple-500/20 text-purple-200 hover:bg-purple-500/30' : 'bg-purple-100 text-purple-800 hover:bg-purple-200'} font-semibold cursor-pointer`}
                              >
                                {copiedPixCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                <span>{copiedPixCode ? 'Copiado' : 'Copiar código'}</span>
                              </button>
                            </div>
                            <div
                              className={`p-2 rounded-xl border font-mono text-[10px] break-all select-all ${
                                isDark ? 'bg-[#14121B] border-white/10 text-zinc-400' : 'bg-white border-purple-200 text-gray-600'
                              }`}
                            >
                              {mpPixSession.qrCode}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-2 py-2">
                        <span className="opacity-80">QR Code Pix não disponível no momento.</span>
                        <button
                          type="button"
                          onClick={() => requestMercadoPagoPix(pendingCheckout)}
                          className="px-3 py-1.5 rounded-xl bg-sr-gradient text-white font-semibold cursor-pointer"
                        >
                          Gerar novamente
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleConfirmCardPayment} className="space-y-3">
                    <div
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        isDark ? 'bg-[#1C1926] border-white/10 text-zinc-300' : 'bg-purple-50/50 border-purple-100 text-gray-700'
                      }`}
                    >
                      <div>
                        <label className="block font-semibold text-[11px] mb-1">
                          Nome impresso no cartão *
                        </label>
                        <input
                          type="text"
                          required
                          value={cardHolderInput}
                          onChange={(e) => setCardHolderInput(e.target.value)}
                          placeholder="Nome completo"
                          className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                            isDark
                              ? 'bg-[#14121B] border-white/15 text-zinc-100 placeholder-zinc-500'
                              : 'bg-white border-purple-200 text-gray-800'
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[11px] mb-1">
                          Número do cartão *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          value={cardNumberInput}
                          onChange={(e) => setCardNumberInput(e.target.value)}
                          placeholder="0000 0000 0000 0000"
                          className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                            isDark
                              ? 'bg-[#14121B] border-white/15 text-zinc-100 placeholder-zinc-500'
                              : 'bg-white border-purple-200 text-gray-800'
                          }`}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block font-semibold text-[11px] mb-1">
                            Validade *
                          </label>
                          <input
                            type="text"
                            required
                            value={cardExpiryInput}
                            onChange={(e) => setCardExpiryInput(e.target.value)}
                            placeholder="MM/AA"
                            className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                              isDark
                                ? 'bg-[#14121B] border-white/15 text-zinc-100 placeholder-zinc-500'
                                : 'bg-white border-purple-200 text-gray-800'
                            }`}
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-[11px] mb-1">
                            CVV *
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={cardCvvInput}
                            onChange={(e) => setCardCvvInput(e.target.value)}
                            placeholder="123"
                            className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                              isDark
                                ? 'bg-[#14121B] border-white/15 text-zinc-100 placeholder-zinc-500'
                                : 'bg-white border-purple-200 text-gray-800'
                            }`}
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-[11px] mb-1">
                            Parcelas
                          </label>
                          <select
                            value={installments}
                            onChange={(e) => setInstallments(Number(e.target.value))}
                            className={`w-full px-2.5 py-2 rounded-xl border text-xs focus:outline-none ${
                              isDark ? 'bg-[#14121B] border-white/15 text-zinc-100' : 'bg-white border-purple-200 text-gray-800'
                            }`}
                          >
                            {[1, 2, 3, 4, 6].map((n) => (
                              <option key={n} value={n}>
                                {n}x R$ {(pendingCheckout.total / n).toFixed(2).replace('.', ',')}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={processingPayment}
                      className="w-full py-3 px-4 rounded-full bg-sr-gradient text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {processingPayment
                          ? 'Validando valor e gerando pedido...'
                          : 'Validar pagamento e gerar pedido (Cartão de crédito)'}
                      </span>
                    </button>
                  </form>
                )}
              </div>

              {paymentError && (
                <p className={`text-xs ${isDark ? 'text-rose-400' : 'text-rose-600'} font-semibold`}>{paymentError}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {user && isOrdersModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-purple-400" />
                <span>{isAdmin ? 'Lista e Andamento de Pedidos' : 'Meus Pedidos'}</span>
              </h3>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenManualOrderFlow}
                    className="px-3.5 py-2 rounded-full bg-sr-gradient text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:opacity-95 cursor-pointer"
                  >
                    <CirclePlus className="w-3.5 h-3.5" />
                    <span>Adicionar Pedido Manual</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOrdersModalOpen(false)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => setAdminOrdersTab('ativos')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    adminOrdersTab === 'ativos'
                      ? 'bg-sr-gradient text-white border-transparent'
                      : isDark
                      ? 'bg-[#1C1926] border-white/10 text-zinc-300 hover:bg-white/10'
                      : 'bg-purple-50/60 border-purple-200 text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  Pedidos Ativos ({activeOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminOrdersTab('finalizados')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    adminOrdersTab === 'finalizados'
                      ? 'bg-sr-gradient text-white border-transparent'
                      : isDark
                      ? 'bg-[#1C1926] border-white/10 text-zinc-300 hover:bg-white/10'
                      : 'bg-purple-50/60 border-purple-200 text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Pedidos Finalizados ({finalizedOrders.length})</span>
                </button>
              </div>
            )}

            {displayedOrders.length === 0 ? (
              <p className="text-xs text-center py-8 opacity-75">
                {isAdmin
                  ? adminOrdersTab === 'ativos'
                    ? 'Nenhum pedido ativo registrado ainda.'
                    : 'Nenhum pedido finalizado ainda.'
                  : 'Você ainda não possui pedidos em andamento.'}
              </p>
            ) : (
              <div className="space-y-3">
                {displayedOrders.map((ord) => {
                  const currentStatusDraft = orderStatusDrafts[ord.id] ?? ord.status;
                  const currentNoteDraft = orderNoteDrafts[ord.id] ?? ord.adminNote;
                  const isExpanded = Boolean(expandedOrderIds[ord.id]);
                  const dateLabel = ord.createdAtMs
                    ? new Date(ord.createdAtMs).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';

                  return (
                    <div
                      key={ord.id}
                      className={`p-4 rounded-2xl border space-y-2.5 ${
                        isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50/40 border-purple-100'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-sr-gradient">
                            #{ord.orderNumber}
                          </span>
                          {ord.isManual && (
                            <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${isDark ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-amber-50 text-amber-800 border border-amber-300'}`}>
                              Manual
                            </span>
                          )}
                          {dateLabel && (
                            <span className="text-[11px] opacity-65 ml-2">{dateLabel}</span>
                          )}
                          <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-300'}`}>
                            {ord.paymentStatus || 'Pago'}
                          </span>
                          {ord.paymentMethod && (
                            <span className="text-[11px] opacity-75 ml-2">
                              •{' '}
                              {ord.paymentMethod === 'pix'
                                ? 'Pix'
                                : `Cartão de crédito (${ord.installments || 1}x)`}
                            </span>
                          )}
                          {ord.paymentReference && (
                            <span className="text-[10px] opacity-65 ml-2">
                              ({ord.paymentReference})
                            </span>
                          )}
                          <p className="text-[11px] opacity-85 mt-0.5">
                            Cliente: <strong>{ord.customerName}</strong>
                            {ord.customerPhone ? ` • ${ord.customerPhone}` : ''}
                            {isAdmin && ord.customerUsername ? ` • ${ord.customerUsername}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${getStatusBadgeStyle(
                              ord.status
                            )}`}
                          >
                            {ord.status}
                          </span>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => toggleOrderDetails(ord.id)}
                              className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                                isDark
                                  ? 'border-white/15 bg-[#14121B] text-purple-200 hover:bg-white/10'
                                  : 'border-purple-200 bg-white text-purple-900 hover:bg-purple-50'
                              }`}
                            >
                              <span>{isExpanded ? 'Ocultar detalhes' : 'Detalhes'}</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs border-t border-purple-500/10 pt-2">
                        {ord.items.map((item, idx) => (
                          <div
                            key={idx}
                            className={`p-2.5 rounded-xl border space-y-1 ${
                              isDark ? 'bg-[#14121B] border-white/10' : 'bg-white border-purple-100'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold">
                                {item.quantity}x {item.productName}
                              </span>
                              <span className="font-bold text-sr-gradient shrink-0">
                                R$ {(item.unitPrice * item.quantity).toFixed(2).replace('.', ',')}
                              </span>
                            </div>
                            <p className="text-[11px] opacity-80">
                              Opção: {item.option}
                              {item.eventDate ? ` • Data do evento: ${formatDateBR(item.eventDate)}` : ''}
                            </p>
                            {item.customDetails && (
                              <p className="text-[11px] opacity-85">
                                Tema, Nome e Idade: {item.customDetails}
                              </p>
                            )}
                            {isAdmin && isExpanded && (
                              <p className="text-[10px] opacity-65 pt-0.5">
                                ID do produto: {item.productId} • Valor unitário: R${' '}
                                {item.unitPrice.toFixed(2).replace('.', ',')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between text-xs font-bold pt-1">
                        <span>Total</span>
                        <span className="text-sm text-sr-gradient">
                          R$ {ord.total.toFixed(2).replace('.', ',')}
                        </span>
                      </div>

                      {ord.adminNote && !isAdmin && (
                        <div
                          className={`p-2.5 rounded-xl text-xs border ${
                            isDark
                              ? 'bg-[#14121B] border-white/10 text-zinc-300'
                              : 'bg-white border-purple-100 text-gray-700'
                          }`}
                        >
                          <span className="font-semibold">Andamento da loja:</span> {ord.adminNote}
                        </div>
                      )}

                      {isAdmin && (
                        <div className={`pt-2 border-t space-y-2 text-xs ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
                          {!ord.finalized && (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <select
                                value={currentStatusDraft}
                                onChange={(e) =>
                                  setOrderStatusDrafts((prev) => ({
                                    ...prev,
                                    [ord.id]: e.target.value as OrderStatus,
                                  }))
                                }
                                className={`px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none ${
                                  isDark
                                    ? 'bg-[#14121B] border-white/15 text-zinc-100'
                                    : 'bg-white border-purple-200 text-gray-800'
                                }`}
                              >
                                {ORDER_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>

                              <input
                                type="text"
                                value={currentNoteDraft}
                                onChange={(e) =>
                                  setOrderNoteDrafts((prev) => ({
                                    ...prev,
                                    [ord.id]: e.target.value,
                                  }))
                                }
                                placeholder="Observação do andamento (ex: Falta confirmar tema ou idade...)"
                                className={`flex-1 px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                                  isDark
                                    ? 'bg-[#14121B] border-white/15 text-zinc-100'
                                    : 'bg-white border-purple-200 text-gray-800'
                                }`}
                              />

                              <button
                                type="button"
                                disabled={savingOrderId === ord.id}
                                onClick={() => handleSaveOrderProgress(ord.id)}
                                className="px-4 py-2 rounded-xl bg-sr-gradient text-white font-semibold text-xs shrink-0 cursor-pointer disabled:opacity-60"
                              >
                                {savingOrderId === ord.id ? 'Salvando...' : 'Atualizar'}
                              </button>
                            </div>
                          )}

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={togglingFinalizeOrderId === ord.id}
                              onClick={() => handleToggleFinalizeOrder(ord)}
                              className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                                ord.finalized
                                  ? (isDark ? 'border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25' : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100')
                                  : (isDark ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25' : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100')
                              }`}
                            >
                              {ord.finalized ? (
                                <>
                                  <RotateCw className="w-3.5 h-3.5" />
                                  <span>
                                    {togglingFinalizeOrderId === ord.id
                                      ? 'Reabrindo...'
                                      : 'Reabrir pedido'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {togglingFinalizeOrderId === ord.id
                                      ? 'Finalizando...'
                                      : 'Pedido finalizado'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {!isAdmin && (
              <div className={`mt-5 pt-4 border-t flex flex-wrap items-center justify-center gap-3 ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border text-xs font-semibold transition-colors ${
                    isDark
                      ? 'bg-[#1C1926] text-zinc-100 border-white/15 hover:bg-[#252132]'
                      : 'bg-white text-purple-950 border-purple-200 hover:bg-purple-50'
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4 text-pink-500"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>Siga-nos</span>
                </a>

                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-sr-gradient text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Fale conosco</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {isAdmin && showManualOrderNotice && (
        <div className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-md w-full p-6 border shadow-2xl space-y-4 ${
              isDark ? 'bg-[#14121B] border-white/15 text-zinc-100' : 'bg-white border-purple-200 text-gray-800'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-amber-400" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-bold text-base">Atenção antes de continuar</h4>
                <p className="text-xs leading-relaxed opacity-90">
                  Esta função só deve ser usada caso o pedido não tenha sido gerado automaticamente e o pagamento já tenha sido validado
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualOrderNotice(false)}
                className={`px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer ${
                  isDark ? 'border-white/15 text-zinc-300 hover:bg-white/10' : 'border-purple-200 text-purple-900 hover:bg-purple-50'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmManualNoticeAndOpenForm}
                className="px-4 py-2 rounded-full bg-sr-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Ciente, continuar
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && isManualOrderFormOpen && (
        <div className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <CirclePlus className="w-5 h-5 text-purple-400" />
                <span>Novo Pedido Manual</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsManualOrderFormOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualOrder} className="space-y-3 text-xs">
              {manualCustomerUsers.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">
                    Vincular cliente cadastrado (opcional)
                  </label>
                  <select
                    value={manualSelectedUserId}
                    onChange={(e) => handleSelectManualCustomer(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  >
                    <option value="">-- Preencher manualmente --</option>
                    {manualCustomerUsers.map((u) => {
                      const label = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.username || u.email;
                      return (
                        <option key={u.uid} value={u.uid}>
                          {label} ({u.email})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nome do Cliente *</label>
                  <input
                    type="text"
                    required
                    value={manualCustomerName}
                    onChange={(e) => setManualCustomerName(e.target.value)}
                    placeholder="Nome completo do cliente"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Telefone / WhatsApp</label>
                  <input
                    type="tel"
                    value={manualCustomerPhone}
                    onChange={(e) => setManualCustomerPhone(e.target.value)}
                    placeholder="(83) 9 9999-9999"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Selecionar Produto do Catálogo</label>
                <select
                  value={manualProductId}
                  onChange={(e) => handleSelectManualProduct(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} - R$ {p.price.toFixed(2).replace('.', ',')}
                    </option>
                  ))}
                  <option value="manual">Outro item personalizado</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Nome / Descrição do Item *</label>
                <input
                  type="text"
                  required
                  value={manualProductName}
                  onChange={(e) => setManualProductName(e.target.value)}
                  placeholder="Ex: Topo de Bolo Personalizado 3D"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Opção</label>
                  <input
                    type="text"
                    value={manualOption}
                    onChange={(e) => setManualOption(e.target.value)}
                    placeholder="Padrão"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Data do evento</label>
                  <input
                    type="date"
                    value={manualEventDate}
                    onChange={(e) => setManualEventDate(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100 scheme-dark' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Tema, Nome e Idade</label>
                <input
                  type="text"
                  value={manualCustomDetails}
                  onChange={(e) => setManualCustomDetails(e.target.value)}
                  placeholder="Ex: Tema Jardim, Nome: Sofia, 3 anos"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Qtd.</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={manualQuantity}
                    onChange={(e) => setManualQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Total Pago (R$) *</label>
                  <input
                    type="text"
                    required
                    value={manualTotalPrice}
                    onChange={(e) => setManualTotalPrice(e.target.value)}
                    placeholder="35,00"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Pagamento</label>
                  <select
                    value={manualPaymentMethod}
                    onChange={(e) => setManualPaymentMethod(e.target.value as PaymentMethod)}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  >
                    <option value="pix">Pix</option>
                    <option value="credit_card">Cartão</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Comprovante / Referência</label>
                <input
                  type="text"
                  value={manualPaymentReference}
                  onChange={(e) => setManualPaymentReference(e.target.value)}
                  placeholder="Ex: ID Mercado Pago ou Pix validado"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Observação interna (opcional)</label>
                <input
                  type="text"
                  value={manualAdminNote}
                  onChange={(e) => setManualAdminNote(e.target.value)}
                  placeholder="Ex: Confirmado com cliente no WhatsApp"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={savingManualOrder}
                className="w-full py-3 rounded-full bg-sr-gradient text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {savingManualOrder ? 'Gerando Pedido Manual...' : 'Salvar Pedido Manual'}
              </button>
            </form>
          </div>
        </div>
      )}

      {user && isChatModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-3xl w-full h-[85vh] max-h-[680px] flex flex-col overflow-hidden border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className={`px-5 py-4 border-b flex items-center justify-between shrink-0 ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 text-pink-400" />
                <div>
                  <h3 className="font-bold text-base">
                    {isAdmin ? 'Atendimento em Tempo Real' : 'SR Produções e Eventos'}
                  </h3>
                  <p className="text-[11px] opacity-70">
                    {isAdmin
                      ? 'Selecione uma conversa para responder como SR Produções e Eventos'
                      : 'Chat direto com nossa equipe'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 flex flex-col md:flex-row min-h-0">
              {isAdmin && (
                <div
                  className={`w-full md:w-72 border-b md:border-b-0 md:border-r overflow-y-auto shrink-0 max-h-44 md:max-h-none ${
                    isDark ? 'border-white/10 bg-[#110F18]' : 'border-purple-100 bg-purple-50/30'
                  }`}
                >
                  {chatThreads.length === 0 ? (
                    <p className="text-xs opacity-65 p-4 text-center">
                      Nenhuma conversa iniciada por clientes ainda.
                    </p>
                  ) : (
                    <div className="p-2 space-y-1.5">
                      {chatThreads.map((thread) => {
                        const isSelected = selectedChatUserId === thread.userId;
                        const label =
                          thread.customerName || thread.customerUsername || 'Cliente';
                        const threadUnread =
                          typeof thread.unreadCountAdmin === 'number'
                            ? thread.unreadCountAdmin
                            : thread.unreadByAdmin
                            ? 1
                            : 0;

                        return (
                          <div
                            key={thread.userId}
                            onClick={() => {
                              setSelectedChatUserId(thread.userId);
                              if (threadUnread > 0) {
                                updateDoc(doc(db, 'chats', thread.userId), {
                                  unreadByAdmin: false,
                                  unreadCountAdmin: 0,
                                }).catch(() => {});
                              }
                            }}
                            className={`p-2.5 rounded-2xl border flex items-center gap-3 transition-all cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-purple-500/20 border-purple-400/50'
                                  : 'bg-purple-100/80 border-purple-300'
                                : isDark
                                ? 'bg-[#181622] border-white/5 hover:border-white/15'
                                : 'bg-white border-purple-100 hover:bg-purple-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (thread.customerPhotoURL) {
                                  openLightbox([thread.customerPhotoURL], 0, label);
                                } else {
                                  setToast({
                                    type: 'err',
                                    text: 'Este cliente não possui foto de perfil cadastrada.',
                                  });
                                }
                              }}
                              title={
                                thread.customerPhotoURL
                                  ? 'Clique para ampliar a foto do cliente'
                                  : 'Cliente sem foto'
                              }
                              className={`w-10 h-10 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0 transition-transform hover:scale-105 cursor-pointer ${
                                isDark
                                  ? 'bg-[#14121B] border-purple-400/50'
                                  : 'bg-purple-50 border-purple-300'
                              }`}
                            >
                              {thread.customerPhotoURL ? (
                                <img
                                  src={thread.customerPhotoURL}
                                  alt={label}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-4 h-4 text-purple-400" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold truncate">{label}</span>
                                {threadUnread > 0 && (
                                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-pink-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {threadUnread}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] opacity-65 truncate">
                                {thread.lastMessageText}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 flex flex-col min-h-0">
                {isAdmin && selectedChatThread && (
                  <div
                    className={`px-4 py-2.5 border-b flex items-center gap-3 shrink-0 ${
                      isDark ? 'border-white/10 bg-[#181622]' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedChatThread.customerPhotoURL) {
                          openLightbox(
                            [selectedChatThread.customerPhotoURL],
                            0,
                            selectedChatThread.customerName || selectedChatThread.customerUsername
                          );
                        } else {
                          setToast({
                            type: 'err',
                            text: 'Este cliente não possui foto de perfil cadastrada.',
                          });
                        }
                      }}
                      title="Clique para visualizar a foto do cliente"
                      className={`w-9 h-9 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer ${
                        isDark ? 'bg-[#14121B] border-purple-400/50' : 'bg-white border-purple-300'
                      }`}
                    >
                      {selectedChatThread.customerPhotoURL ? (
                        <img
                          src={selectedChatThread.customerPhotoURL}
                          alt={selectedChatThread.customerName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-4 h-4 text-purple-400" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {selectedChatThread.customerName || selectedChatThread.customerUsername}
                      </p>
                      {selectedChatThread.customerUsername && (
                        <p className="text-[10px] opacity-65 truncate">
                          @{selectedChatThread.customerUsername}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {isAdmin && !selectedChatUserId ? (
                    <div className="h-full flex items-center justify-center text-xs opacity-65 text-center px-4">
                      Selecione um cliente na lista ao lado para visualizar e responder a conversa.
                    </div>
                  ) : chatMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs opacity-65 text-center px-4">
                      {isAdmin
                        ? 'Nenhuma mensagem nesta conversa.'
                        : 'Envie sua dúvida abaixo. Nossa equipe responderá por aqui!'}
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const isOwnBubble = isAdmin
                        ? msg.senderRole === 'admin'
                        : msg.senderRole === 'customer';
                      const timeStr = msg.createdAtMs
                        ? new Date(msg.createdAtMs).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isOwnBubble ? 'items-end' : 'items-start'
                          }`}
                        >
                          <span className="text-[10px] opacity-65 mb-0.5 px-1">
                            {msg.senderRole === 'admin'
                              ? 'SR Produções e Eventos'
                              : msg.senderDisplayName}
                          </span>
                          <div
                            className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed break-words ${
                              isOwnBubble
                                ? 'bg-sr-gradient text-white rounded-br-sm'
                                : isDark
                                ? 'bg-[#1C1926] border border-white/10 text-zinc-100 rounded-bl-sm'
                                : 'bg-purple-50 border border-purple-100 text-gray-800 rounded-bl-sm'
                            }`}
                          >
                            <p>{msg.text}</p>
                            {timeStr && (
                              <span
                                className={`block text-[9px] mt-1 text-right ${
                                  isOwnBubble ? 'text-white/80' : 'opacity-55'
                                }`}
                              >
                                {timeStr}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatMessagesEndRef} />
                </div>

                {(!isAdmin || selectedChatUserId) && (
                  <form
                    onSubmit={handleSendChatMessage}
                    className={`p-3 border-t flex items-center gap-2 shrink-0 ${
                      isDark ? 'border-white/10 bg-[#110F18]' : 'border-purple-100 bg-purple-50/30'
                    }`}
                  >
                    <input
                      type="text"
                      value={chatInputText}
                      onChange={(e) => setChatInputText(e.target.value)}
                      placeholder={
                        isAdmin
                          ? 'Responder como SR Produções e Eventos...'
                          : 'Digite sua mensagem...'
                      }
                      className={`flex-1 px-4 py-2.5 rounded-full border text-xs focus:outline-none ${
                        isDark
                          ? 'bg-[#1C1926] border-white/10 text-zinc-100 placeholder-zinc-500'
                          : 'bg-white border-purple-200 text-gray-800 placeholder-gray-400'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={sendingChatMessage || !chatInputText.trim()}
                      aria-label="Enviar mensagem"
                      className="w-10 h-10 rounded-full bg-sr-gradient text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {isAdmin && isUsersModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-400" />
                <span>Perfis e Permissões de Administrador</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingManagedUser(null);
                  setIsUsersModalOpen(false);
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingManagedUser ? (
              <form onSubmit={handleSaveManagedProfile} className="space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-purple-500/15">
                  <p className="font-semibold text-sm">
                    Editando perfil de {editingManagedUser.firstName || editingManagedUser.username || editingManagedUser.email}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingManagedUser(null)}
                    className={`${isDark ? 'text-purple-400' : 'text-purple-700'} hover:underline cursor-pointer`}
                  >
                    Voltar para a lista
                  </button>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Nome de usuário *</label>
                  <input
                    type="text"
                    required
                    value={editingManagedUser.username || ''}
                    onChange={(e) =>
                      setEditingManagedUser((prev) =>
                        prev ? { ...prev, username: e.target.value } : null
                      )
                    }
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Nome (opcional)</label>
                    <input
                      type="text"
                      value={editingManagedUser.firstName}
                      onChange={(e) =>
                        setEditingManagedUser((prev) =>
                          prev ? { ...prev, firstName: e.target.value } : null
                        )
                      }
                      className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                        isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Sobrenome (opcional)</label>
                    <input
                      type="text"
                      value={editingManagedUser.lastName}
                      onChange={(e) =>
                        setEditingManagedUser((prev) =>
                          prev ? { ...prev, lastName: e.target.value } : null
                        )
                      }
                      className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                        isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Telefone / WhatsApp</label>
                    <input
                      type="tel"
                      value={editingManagedUser.phone}
                      onChange={(e) =>
                        setEditingManagedUser((prev) =>
                          prev ? { ...prev, phone: e.target.value } : null
                        )
                      }
                      className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                        isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">E-mail</label>
                    <input
                      type="email"
                      required
                      value={editingManagedUser.email}
                      onChange={(e) =>
                        setEditingManagedUser((prev) =>
                          prev ? { ...prev, email: e.target.value } : null
                        )
                      }
                      className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                        isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                      }`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingManagedUser(null)}
                    className={`px-4 py-2.5 rounded-full border font-semibold cursor-pointer ${
                      isDark ? 'border-white/15 text-zinc-300 hover:bg-white/10' : 'border-purple-200 text-purple-900 hover:bg-purple-50'
                    }`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busyUserId === editingManagedUser.uid}
                    className="px-5 py-2.5 rounded-full bg-sr-gradient text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {busyUserId === editingManagedUser.uid ? 'Salvando...' : 'Salvar Perfil'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Buscar usuário por nome, usuário, e-mail ou telefone..."
                    className={`w-full pl-10 pr-4 py-2 rounded-2xl border text-xs focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>

                {loadingUsers ? (
                  <p className="text-xs text-center py-8 opacity-75">Carregando perfis...</p>
                ) : filteredManagedUsers.length === 0 ? (
                  <p className="text-xs text-center py-8 opacity-75">Nenhum perfil encontrado.</p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredManagedUsers.map((target) => {
                      const fullName = [target.firstName, target.lastName].filter(Boolean).join(' ').trim();
                      const isBusy = busyUserId === target.uid;
                      return (
                        <div
                          key={target.uid}
                          className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50/40 border-purple-100'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
                                isDark ? 'bg-[#14121B] border-white/10' : 'bg-white border-purple-200'
                              }`}
                            >
                              {target.photoURL ? (
                                <img
                                  src={target.photoURL}
                                  alt={fullName || target.username || target.email}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-4 h-4 text-purple-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold truncate">
                                  {fullName || (target.username ? target.username : 'Sem nome')}
                                </span>
                                {target.username && fullName && (
                                  <span className={`text-[11px] ${isDark ? 'text-purple-400' : 'text-purple-700'} font-medium`}>
                                    {target.username}
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    target.isAdminUser
                                      ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-300')
                                      : (isDark ? 'bg-purple-500/15 text-purple-300 border border-purple-500/20' : 'bg-purple-50 text-purple-800 border border-purple-300')
                                  }`}
                                >
                                  {target.isAdminUser ? 'Admin' : 'Usuário'}
                                </span>
                              </div>
                              <p className="text-[11px] opacity-75 truncate">{target.email}</p>
                              {target.phone && (
                                <p className="text-[11px] opacity-65">{target.phone}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setEditingManagedUser({ ...target })}
                              className={`px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                isDark
                                  ? 'border-white/15 hover:bg-white/10 text-zinc-200'
                                  : 'border-purple-200 hover:bg-purple-100 text-purple-900'
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy || (target.uid === user?.uid && target.isAdminUser)}
                              onClick={() => handleToggleAdminRole(target)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                                target.isAdminUser
                                  ? isDark
                                  ? 'border border-rose-500/40 text-rose-400 hover:bg-rose-500/15'
                                  : 'border border-rose-300 text-rose-700 hover:bg-rose-50'
                                  : 'bg-sr-gradient text-white hover:opacity-95'
                              }`}
                            >
                              {isBusy
                                ? 'Aguarde...'
                                : target.isAdminUser
                                ? 'Tirar Admin'
                                : 'Tornar Admin'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {user && isProfileModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg">Meu Perfil</h3>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-16 h-16 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50 border-purple-100'
                  }`}
                >
                  {profileAvatar ? (
                    <img
                      src={profileAvatar}
                      alt="Foto de perfil"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-7 h-7 text-purple-400" />
                  )}
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-semibold mb-1">Foto de Perfil</label>
                  <input
                    ref={editAvatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleEditAvatarSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => editAvatarInputRef.current?.click()}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border text-xs font-semibold transition-colors cursor-pointer ${
                      isDark
                        ? 'border-purple-400/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                        : 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
                    }`}
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{profileAvatar ? 'Alterar Foto' : 'Adicionar Foto'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Nome de usuário *</label>
                <input
                  type="text"
                  required
                  value={profileUsername}
                  onChange={(e) => setProfileUsername(e.target.value)}
                  placeholder="Ex: luan.sr"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                    isDark
                      ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                      : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome (opcional)</label>
                  <input
                    type="text"
                    value={profileFirstName}
                    onChange={(e) => setProfileFirstName(e.target.value)}
                    placeholder="Opcional"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                      isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                        : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Sobrenome (opcional)</label>
                  <input
                    type="text"
                    value={profileLastName}
                    onChange={(e) => setProfileLastName(e.target.value)}
                    placeholder="Opcional"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                      isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                        : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp</label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="(83) 9 9999-9999"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                    isDark
                      ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                      : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">E-mail *</label>
                <input
                  type="email"
                  required
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                    isDark
                      ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                      : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                  }`}
                />
              </div>

              {profileError && (
                <p className={`text-xs ${isDark ? 'text-rose-400' : 'text-rose-600'} font-medium`}>{profileError}</p>
              )}
              {profileSuccess && (
                <p className={`text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-600'} font-medium`}>{profileSuccess}</p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-3 rounded-full bg-sr-gradient text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Salvando...' : 'Salvar Perfil'}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className={`w-full py-2.5 px-4 rounded-full border font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-rose-600/15 hover:bg-rose-600/25 text-rose-400 border-rose-500/35'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                }`}
              >
                <LogOut className="w-4 h-4" />
                <span>Sair da conta</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {isAuthModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg">
                {authMode === 'login' ? 'Entrar na Conta' : 'Criar Conta de Comprador'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'login' ? (
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome de usuário ou E-mail</label>
                  <input
                    type="text"
                    required
                    value={loginIdentifierInput}
                    onChange={(e) => setLoginIdentifierInput(e.target.value)}
                    placeholder="Seu usuário ou seuemail@exemplo.com"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                      isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-100 placeholder-zinc-500 focus:ring-purple-500/40'
                        : 'border-purple-100 bg-purple-50/40 text-gray-800 placeholder-gray-400 focus:ring-purple-300'
                    }`}
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-16 h-16 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
                        isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50 border-purple-100'
                      }`}
                    >
                      {avatarInput ? (
                        <img
                          src={avatarInput}
                          alt="Foto de perfil"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-7 h-7 text-purple-400" />
                      )}
                    </div>
                    <div className="flex-1">
                      <label className="block text-xs font-semibold mb-1">Foto de Perfil</label>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarSelected}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border text-xs font-semibold transition-colors cursor-pointer ${
                          isDark
                            ? 'border-purple-400/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                            : 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
                        }`}
                      >
                        <ImagePlus className="w-4 h-4" />
                        <span>{avatarInput ? 'Trocar Foto' : 'Adicionar Foto'}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Nome de usuário *</label>
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="Ex: luan.sr"
                      className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                        isDark
                          ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                          : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Nome (opcional)</label>
                      <input
                        type="text"
                        value={firstNameInput}
                        onChange={(e) => setFirstNameInput(e.target.value)}
                        placeholder="Opcional"
                        className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                          isDark
                            ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                            : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Sobrenome (opcional)</label>
                      <input
                        type="text"
                        value={lastNameInput}
                        onChange={(e) => setLastNameInput(e.target.value)}
                        placeholder="Opcional"
                        className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                          isDark
                            ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                            : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp</label>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="(83) 9 9999-9999"
                      className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                        isDark
                          ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                          : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">E-mail *</label>
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="seuemail@exemplo.com"
                      className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                        isDark
                          ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                          : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                      }`}
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Senha *</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full pl-3.5 pr-10 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                      isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                        : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-400 hover:text-zinc-100' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <p className={`text-xs ${isDark ? 'text-rose-400' : 'text-rose-600'} font-medium`}>{authError}</p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-full bg-sr-gradient text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {authLoading ? 'Aguarde...' : authMode === 'login' ? 'Entrar' : 'Cadastrar'}
              </button>
            </form>

            <div className="mt-4 text-center text-xs">
              {authMode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setShowPassword(false);
                    setAuthMode('register');
                  }}
                  className={`${isDark ? 'text-purple-400' : 'text-purple-700'} hover:underline cursor-pointer`}
                >
                  Ainda não tem conta? Cadastre-se como comprador
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setShowPassword(false);
                    setAuthMode('login');
                  }}
                  className={`${isDark ? 'text-purple-400' : 'text-purple-700'} hover:underline cursor-pointer`}
                >
                  Já tem conta? Fazer login
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {isAdmin && isAdminPanelOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 border shadow-2xl ${
              isDark ? 'bg-[#14121B] border-white/10 text-zinc-100' : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-400" />
                {editingProductId ? 'Editar Produto (Admin)' : 'Novo Produto (Admin)'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  resetProductForm();
                  stopCameraStream();
                  setIsAdminPanelOpen(false);
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nome do Produto</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Bolo Vulcão de Ninho com Morango"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Categoria</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as 'personalizados' | 'decoracao' | 'bolos-doces' | 'convites')}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  >
                    <option value="personalizados">Personalizados</option>
                    <option value="decoracao">Decoração</option>
                    <option value="bolos-doces">Bolo e Doces</option>
                    <option value="convites">Convites</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Preço (R$)</label>
                  <input
                    type="text"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="Ex: 89,90"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Fotos do Produto (Adicione quantas quiser — Galeria, Câmera ou URL)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newImageUrlInput}
                    onChange={(e) => setNewImageUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddImageUrl();
                      }
                    }}
                    placeholder="Cole uma URL e clique em + URL..."
                    className={`flex-1 min-w-[140px] px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                      isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                    }`}
                  />
                  {newImageUrlInput.trim() && (
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="px-3 py-2.5 rounded-2xl bg-sr-gradient text-white font-semibold whitespace-nowrap cursor-pointer"
                    >
                      + URL
                    </button>
                  )}
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <input
                    ref={mobileCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    title="Escolher uma ou mais imagens da galeria"
                    className={`flex items-center gap-1.5 px-3 py-2.5 rounded-2xl border font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isDark
                        ? 'border-purple-400/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                        : 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
                    }`}
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>+ Galeria</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenCamera}
                    title="Tirar foto agora com a câmera"
                    className={`flex items-center gap-1.5 px-3 py-2.5 rounded-2xl border font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isDark
                        ? 'border-pink-400/40 bg-pink-500/15 text-pink-200 hover:bg-pink-500/25'
                        : 'border-pink-200 bg-pink-50 text-pink-800 hover:bg-pink-100'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                    <span>+ Câmera</span>
                  </button>
                </div>

                {cameraError && (
                  <p className="mt-1.5 text-[11px] text-rose-400">{cameraError}</p>
                )}

                {isCameraOpen && (
                  <div className="mt-3 p-3 rounded-2xl border border-purple-500/30 bg-black/50 space-y-2.5">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full max-h-60 rounded-xl object-cover bg-black"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="px-3.5 py-2 rounded-full text-xs font-semibold border border-white/15 text-zinc-300 hover:bg-white/10 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleCaptureCameraPhoto}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-sr-gradient text-white cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Capturar Foto</span>
                      </button>
                    </div>
                  </div>
                )}

                {newImages.length > 0 && !isCameraOpen && (
                  <div className="mt-2.5 space-y-1.5">
                    <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                      {newImages.length} {newImages.length === 1 ? 'foto adicionada' : 'fotos adicionadas'} (clique em uma foto para ampliar ou definir como capa):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {newImages.map((imgUrl, idx) => (
                        <div
                          key={idx}
                          className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 group ${
                            idx === 0
                              ? 'border-purple-500'
                              : isDark
                              ? 'border-white/15'
                              : 'border-purple-100'
                          }`}
                        >
                          <img
                            src={imgUrl}
                            alt={`Foto ${idx + 1}`}
                            onClick={() => openLightbox(newImages, idx, newName || 'Prévia do Produto')}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                          {idx === 0 ? (
                            <span className="absolute bottom-0 inset-x-0 bg-purple-600/90 text-white text-[9px] font-bold text-center py-0.5">
                              Capa
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryProductImage(idx)}
                              title="Definir como foto principal"
                              className="absolute bottom-0 inset-x-0 bg-black/75 text-white text-[9px] text-center py-0.5 hover:bg-purple-600 cursor-pointer"
                            >
                              Usar Capa
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveProductImage(idx)}
                            title="Remover esta foto"
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold mb-1">Opções (separadas por vírgula)</label>
                <input
                  type="text"
                  value={newOptionsText}
                  onChange={(e) => setNewOptionsText(e.target.value)}
                  placeholder="Padrão, 3D Luxo, Sob Medida"
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Descrição</label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Detalhes do produto..."
                  className={`w-full px-3.5 py-2.5 rounded-2xl border focus:outline-none ${
                    isDark ? 'border-white/10 bg-[#1C1926] text-zinc-100' : 'border-purple-100 bg-purple-50/40'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={savingProduct}
                className="w-full py-3 rounded-full bg-sr-gradient text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {savingProduct
                  ? 'Salvando...'
                  : editingProductId
                  ? 'Salvar Alterações'
                  : 'Salvar Produto'}
              </button>
            </form>
          </div>
        </div>
      )}

      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border transition-colors ${
              isDark
                ? 'bg-[#14121B] border-white/10 text-zinc-100'
                : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className="relative">
              <button
                onClick={() => setSelectedProduct(null)}
                className={`absolute right-4 top-4 z-10 w-9 h-9 rounded-full flex items-center justify-center shadow-md cursor-pointer ${
                  isDark
                    ? 'bg-[#1F1C2B] text-zinc-200 hover:bg-[#2A263A]'
                    : 'bg-white/90 text-gray-700 hover:bg-purple-50'
                }`}
              >
                <X className="w-5 h-5" />
              </button>

              <div className="grid md:grid-cols-2">
                <div className={`flex flex-col ${isDark ? 'bg-[#1C1926]' : 'bg-purple-50'}`}>
                  <div className="relative aspect-square w-full overflow-hidden group/img">
                    <img
                      src={selectedModalImages[selectedProductImgIdx] || selectedProduct.image}
                      alt={selectedProduct.name}
                      onClick={() =>
                        openLightbox(selectedModalImages, selectedProductImgIdx, selectedProduct.name)
                      }
                      className="w-full h-full object-cover cursor-zoom-in"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        openLightbox(selectedModalImages, selectedProductImgIdx, selectedProduct.name)
                      }
                      className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-black/70 text-white text-xs font-medium flex items-center gap-1.5 backdrop-blur-xs hover:bg-purple-600 transition-colors cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Ampliar / Zoom</span>
                    </button>
                  </div>

                  {selectedModalImages.length > 1 && (
                    <div className="p-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
                      {selectedModalImages.map((imgUrl, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedProductImgIdx(idx)}
                          onDoubleClick={() =>
                            openLightbox(selectedModalImages, idx, selectedProduct.name)
                          }
                          className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                            selectedProductImgIdx === idx
                              ? 'border-purple-500 scale-105'
                              : isDark
                              ? 'border-white/10 opacity-70 hover:opacity-100'
                              : 'border-purple-200 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={imgUrl}
                            alt={`${selectedProduct.name} ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-purple-400' : 'text-purple-500'}`}>
                        SR Produções e Eventos
                      </span>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        {averageReviewRating} ({productReviews.length})
                      </span>
                    </div>
                    <h2 className={`text-xl font-bold mt-1 mb-2 ${isDark ? 'text-white' : 'text-gray-800'}`}>
                      {selectedProduct.name}
                    </h2>
                    <div className="text-2xl font-bold text-sr-gradient mb-3">
                      R$ {selectedProduct.price.toFixed(2).replace('.', ',')}
                    </div>
                    <p className={`text-xs leading-relaxed mb-4 ${isDark ? 'text-zinc-400' : 'text-gray-600'}`}>
                      {selectedProduct.description}
                    </p>

                    <div className="mb-3">
                      <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-zinc-300' : 'text-gray-700'}`}>
                        Escolha a opção:
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedProduct.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSelectedOption(opt)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                              selectedOption === opt
                                ? 'bg-sr-gradient text-white border-transparent'
                                : isDark
                                ? 'border-white/15 text-zinc-300 hover:bg-white/5'
                                : 'border-purple-200 text-purple-900 hover:bg-purple-50'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mb-3">
                      <label className={`block text-xs font-semibold mb-1 flex items-center gap-1 ${isDark ? 'text-zinc-300' : 'text-gray-700'}`}>
                        <Calendar className="w-3.5 h-3.5 text-purple-400" /> Data do evento (opcional):
                      </label>
                      <input
                        type="date"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                          isDark
                            ? 'border-white/15 bg-[#1C1926] text-zinc-100 scheme-dark'
                            : 'border-purple-200 bg-purple-50/40 text-gray-800'
                        }`}
                      />
                    </div>

                    <div className="mb-4">
                      <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-zinc-300' : 'text-gray-700'}`}>
                        Tema, Nome e Idade (opcional):
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Tema Jardim Encantado, Nome: Helena, 5 anos"
                        value={customDetails}
                        onChange={(e) => setCustomDetails(e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                          isDark
                            ? 'border-white/15 bg-[#1C1926] text-zinc-100 placeholder-zinc-500'
                            : 'border-purple-200 bg-purple-50/40 text-gray-800 placeholder-gray-400'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleBuyNowFromModal}
                      className="w-full py-3 px-4 rounded-full bg-sr-gradient text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Comprar Agora</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddToCart}
                      className={`w-full py-2.5 px-4 rounded-full border font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-purple-400/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                          : 'border-purple-200 bg-purple-50 text-purple-900 hover:bg-purple-100'
                      }`}
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>Adicionar ao Carrinho</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className={`p-6 border-t space-y-4 ${isDark ? 'border-white/10 bg-[#110F18]' : 'border-purple-100 bg-purple-50/30'}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                    <span>Avaliações e Comentários ({productReviews.length})</span>
                  </h3>
                </div>

                {!user ? (
                  <div className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${isDark ? 'bg-[#181622] border-white/10' : 'bg-white border-purple-100'}`}>
                    <span className="opacity-80">Faça login para deixar sua avaliação e comentário neste produto.</span>
                    <button
                      type="button"
                      onClick={() => {
                        resetAuthFields();
                        setIsAuthModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-full bg-sr-gradient text-white font-semibold shrink-0 cursor-pointer"
                    >
                      Entrar
                    </button>
                  </div>
                ) : userExistingReview && !editingReviewId ? (
                  <div
                    className={`p-3.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                      isDark ? 'bg-[#181622] border-purple-400/25 text-zinc-300' : 'bg-white border-purple-200 text-gray-700'
                    }`}
                  >
                    <span>
                      Você já comentou neste produto. Deseja alterar sua nota, comentário ou mídia?
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditingOwnReview(userExistingReview)}
                      className="px-3.5 py-1.5 rounded-full bg-sr-gradient text-white font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar meu comentário</span>
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveReview}
                    className={`p-4 rounded-2xl border space-y-3 text-xs ${
                      isDark ? 'bg-[#181622] border-white/10' : 'bg-white border-purple-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {editingReviewId ? 'Editando seu comentário:' : 'Sua nota:'}
                      </span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => setReviewRating(starVal)}
                            aria-label={`Avaliar com ${starVal} estrelas`}
                            className="p-0.5 cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                starVal <= reviewRating
                                  ? 'text-amber-400 fill-amber-400'
                                  : isDark
                                  ? 'text-zinc-600'
                                  : 'text-gray-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Conte como foi sua experiência com este produto..."
                      className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none ${
                        isDark
                          ? 'border-white/10 bg-[#14121B] text-zinc-100 placeholder-zinc-500'
                          : 'border-purple-100 bg-purple-50/40 text-gray-800 placeholder-gray-400'
                      }`}
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={reviewGalleryInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleReviewGallerySelected}
                        className="hidden"
                      />
                      <input
                        ref={reviewVideoInputRef}
                        type="file"
                        accept="video/*"
                        onChange={handleReviewVideoSelected}
                        className="hidden"
                      />
                      <input
                        ref={reviewMobileCameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleReviewGallerySelected}
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => reviewGalleryInputRef.current?.click()}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold cursor-pointer ${
                          isDark
                            ? 'border-purple-400/35 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                            : 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
                        }`}
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>+ Foto</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenReviewCamera}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold cursor-pointer ${
                          isDark
                            ? 'border-pink-400/35 bg-pink-500/15 text-pink-200 hover:bg-pink-500/25'
                            : 'border-pink-200 bg-pink-50 text-pink-800 hover:bg-pink-100'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>+ Câmera</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => reviewVideoInputRef.current?.click()}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold cursor-pointer ${
                          isDark
                            ? 'border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                            : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                        }`}
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>+ Vídeo</span>
                      </button>
                    </div>

                    {isReviewCameraOpen && (
                      <div className="p-3 rounded-2xl border border-purple-500/30 bg-black/60 space-y-2">
                        <video
                          ref={reviewVideoRef}
                          playsInline
                          muted
                          className="w-full max-h-52 rounded-xl object-cover bg-black"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={stopReviewCameraStream}
                            className="px-3 py-1.5 rounded-full border border-white/15 text-zinc-300 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={handleCaptureReviewPhoto}
                            className="px-3.5 py-1.5 rounded-full bg-sr-gradient text-white font-semibold cursor-pointer"
                          >
                            Capturar Foto
                          </button>
                        </div>
                      </div>
                    )}

                    {reviewMedia.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {reviewMedia.map((mediaItem, mIdx) => (
                          <div
                            key={mIdx}
                            className={`relative w-16 h-16 rounded-xl overflow-hidden border ${
                              isDark ? 'border-white/15 bg-[#14121B]' : 'border-purple-200 bg-purple-50'
                            }`}
                          >
                            {mediaItem.type === 'image' ? (
                              <img
                                src={mediaItem.url}
                                alt={`Anexo ${mIdx + 1}`}
                                onClick={() => {
                                  const photoIdx = reviewPhotoUrls.indexOf(mediaItem.url);
                                  openLightbox(
                                    reviewPhotoUrls,
                                    Math.max(0, photoIdx),
                                    'Foto do Comentário'
                                  );
                                }}
                                className="w-full h-full object-cover cursor-zoom-in"
                              />
                            ) : (
                              <video
                                src={mediaItem.url}
                                className="w-full h-full object-cover"
                                muted
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveReviewMedia(mIdx)}
                              title="Remover anexo"
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      {editingReviewId && (
                        <button
                          type="button"
                          onClick={cancelEditingOwnReview}
                          className={`px-3.5 py-2 rounded-full border font-semibold cursor-pointer ${
                            isDark ? 'border-white/15 text-zinc-300 hover:bg-white/10' : 'border-purple-200 text-purple-900 hover:bg-purple-50'
                          }`}
                        >
                          Cancelar
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="px-4 py-2 rounded-full bg-sr-gradient text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {submittingReview
                            ? 'Salvando...'
                            : editingReviewId
                            ? 'Salvar Edição'
                            : 'Publicar Comentário'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {productReviews.length === 0 ? (
                    <p className="text-xs opacity-70 text-center py-4">
                      Ainda não há comentários neste produto. Seja o primeiro a avaliar!
                    </p>
                  ) : (
                    productReviews.map((rev) => {
                      const revDate = rev.createdAtMs
                        ? new Date(rev.createdAtMs).toLocaleDateString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })
                        : '';
                      const isOwnComment = Boolean(user && rev.userId === user.uid);
                      const revPhotos = (rev.media || [])
                        .filter((m) => m.type === 'image')
                        .map((m) => m.url);
                      const isReplyingThis = replyingReviewId === rev.id;

                      return (
                        <div
                          key={rev.id}
                          className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
                            isDark ? 'bg-[#181622] border-white/10' : 'bg-white border-purple-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold">{rev.authorLabel}</span>
                              <span className="flex items-center gap-0.5 text-amber-400">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-3 h-3 ${
                                      i < rev.rating ? 'fill-amber-400 text-amber-400' : 'opacity-30'
                                    }`}
                                  />
                                ))}
                              </span>
                              {rev.updatedAtMs && rev.updatedAtMs > rev.createdAtMs + 1000 && (
                                <span className="text-[10px] opacity-60">(editado)</span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {isOwnComment && editingReviewId !== rev.id && (
                                <button
                                  type="button"
                                  onClick={() => startEditingOwnReview(rev)}
                                  className={`text-[11px] ${isDark ? 'text-purple-400' : 'text-purple-700'} hover:underline flex items-center gap-1 cursor-pointer`}
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                              )}
                              {revDate && <span className="text-[11px] opacity-60">{revDate}</span>}
                            </div>
                          </div>

                          {rev.comment && (
                            <p className="leading-relaxed opacity-90">{rev.comment}</p>
                          )}

                          {rev.media && rev.media.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {rev.media.map((mItem, idx) =>
                                mItem.type === 'image' ? (
                                  <img
                                    key={idx}
                                    src={mItem.url}
                                    alt={`Foto do comentário de ${rev.authorLabel}`}
                                    onClick={() => {
                                      const pIdx = revPhotos.indexOf(mItem.url);
                                      openLightbox(
                                        revPhotos,
                                        Math.max(0, pIdx),
                                        `Foto de ${rev.authorLabel}`
                                      );
                                    }}
                                    className="w-20 h-20 rounded-xl object-cover border border-purple-500/20 cursor-zoom-in hover:scale-105 transition-transform"
                                  />
                                ) : (
                                  <video
                                    key={idx}
                                    src={mItem.url}
                                    controls
                                    playsInline
                                    className="max-w-[220px] max-h-36 rounded-xl border border-purple-500/20 bg-black"
                                  />
                                )
                              )}
                            </div>
                          )}

                          {rev.adminReply && !isReplyingThis && (
                            <div
                              className={`mt-2 p-2.5 rounded-xl border-l-2 border-purple-500 space-y-1 ${
                                isDark ? 'bg-[#14121B] text-zinc-200' : 'bg-purple-50/70 text-gray-800'
                              }`}
                            >
                              <div className={`flex items-center gap-1 text-[11px] font-bold ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                                <CornerDownRight className="w-3.5 h-3.5" />
                                <span>Resposta da SR Produções e Eventos</span>
                              </div>
                              <p className="text-xs leading-relaxed">{rev.adminReply}</p>
                            </div>
                          )}

                          {isAdmin && (
                            <div className="pt-1">
                              {!isReplyingThis ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingReviewId(rev.id);
                                    setReplyDrafts((prev) => ({
                                      ...prev,
                                      [rev.id]: rev.adminReply || '',
                                    }));
                                  }}
                                  className={`text-[11px] ${isDark ? 'text-purple-400' : 'text-purple-700'} hover:underline font-semibold cursor-pointer`}
                                >
                                  {rev.adminReply ? 'Editar resposta' : 'Responder comentário'}
                                </button>
                              ) : (
                                <div className="space-y-2 pt-1">
                                  <input
                                    type="text"
                                    value={replyDrafts[rev.id] ?? ''}
                                    onChange={(e) =>
                                      setReplyDrafts((prev) => ({
                                        ...prev,
                                        [rev.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Escreva a resposta como SR Produções e Eventos..."
                                    className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${
                                      isDark
                                        ? 'border-white/15 bg-[#14121B] text-zinc-100'
                                        : 'border-purple-200 bg-purple-50/40 text-gray-800'
                                    }`}
                                  />
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setReplyingReviewId(null)}
                                      className={`px-3 py-1 rounded-full border text-[11px] cursor-pointer ${
                                        isDark ? 'border-white/15' : 'border-purple-200 text-purple-900 hover:bg-purple-50'
                                      }`}
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingReplyId === rev.id}
                                      onClick={() => handleSaveAdminReply(rev.id)}
                                      className="px-3.5 py-1 rounded-full bg-sr-gradient text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                                    >
                                      {savingReplyId === rev.id ? 'Salvando...' : 'Salvar resposta'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {lightboxImages.length > 0 && (
        <div
          onClick={closeLightbox}
          onWheel={handleZoomWheel}
          onMouseMove={handleZoomMouseMove}
          onMouseUp={handleZoomMouseUp}
          onMouseLeave={handleZoomMouseUp}
          className="fixed inset-0 z-[60] bg-black/92 backdrop-blur-xs flex flex-col items-center justify-between p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl flex items-center justify-between gap-2 text-white z-10"
          >
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold truncate">
                {lightboxTitle || 'Visualização de Foto'}
              </p>
              <p className="text-[11px] text-zinc-400">
                Foto {lightboxIndex + 1} de {lightboxImages.length} • Zoom: {Math.round(zoomScale * 100)}%
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => adjustZoom(-0.5)}
                disabled={zoomScale <= 1}
                title="Diminuir zoom"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => adjustZoom(0.5)}
                disabled={zoomScale >= 4}
                title="Aumentar zoom"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetZoomState}
                disabled={zoomScale === 1 && panOffset.x === 0 && panOffset.y === 0}
                title="Resetar zoom"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                title="Fechar visualização"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-rose-600 flex items-center justify-center cursor-pointer ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleZoomTouchStart}
            onTouchMove={handleZoomTouchMove}
            onTouchEnd={handleZoomTouchEnd}
            className="relative flex-1 w-full max-w-5xl flex items-center justify-center overflow-hidden my-3"
          >
            {lightboxImages.length > 1 && (
              <button
                type="button"
                onClick={() => handleLightboxStep(-1)}
                title="Foto anterior"
                className="absolute left-2 z-10 w-10 h-10 rounded-full bg-black/65 hover:bg-purple-600 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={lightboxImages[lightboxIndex]}
              alt={`${lightboxTitle} ${lightboxIndex + 1}`}
              onMouseDown={handleZoomMouseDown}
              onDoubleClick={handleToggleDoubleZoom}
              draggable={false}
              style={{
                transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                transition: isDraggingZoom ? 'none' : 'transform 160ms ease-out',
                cursor: zoomScale > 1 ? (isDraggingZoom ? 'grabbing' : 'grab') : 'zoom-in',
              }}
              className="max-h-[72vh] max-w-full object-contain rounded-2xl shadow-2xl"
            />

            {lightboxImages.length > 1 && (
              <button
                type="button"
                onClick={() => handleLightboxStep(1)}
                title="Próxima foto"
                className="absolute right-2 z-10 w-10 h-10 rounded-full bg-black/65 hover:bg-purple-600 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {lightboxImages.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 z-10"
            >
              {lightboxImages.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setLightboxIndex(idx);
                    resetZoomState();
                  }}
                  className={`w-12 h-12 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                    lightboxIndex === idx
                      ? 'border-purple-400 scale-105'
                      : 'border-white/20 opacity-65 hover:opacity-100'
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`Miniatura ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end">
          <div
            className={`w-full max-w-md h-full flex flex-col justify-between p-6 shadow-2xl border-l transition-colors ${
              isDark
                ? 'bg-[#14121B] border-white/10 text-zinc-100'
                : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div>
              <div className={`flex items-center justify-between pb-4 border-b ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-purple-400" />
                  <span>Seu Carrinho ({totalItems})</span>
                </h3>
                <button
                  onClick={() => setIsCartOpen(false)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isDark ? 'hover:bg-white/10' : 'hover:bg-purple-50'
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {cart.length === 0 ? (
                <div className="text-center py-16">
                  <p className={`text-sm mb-4 ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                    Seu carrinho está vazio no momento.
                  </p>
                  <button
                    onClick={() => setIsCartOpen(false)}
                    className="px-5 py-2.5 rounded-full bg-sr-gradient text-white text-xs font-semibold cursor-pointer"
                  >
                    Explorar produtos
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div
                      key={item.cartId}
                      className={`flex gap-3 p-3 rounded-2xl border ${
                        isDark
                          ? 'bg-[#1C1926] border-white/10'
                          : 'bg-purple-50/40 border-purple-100'
                      }`}
                    >
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-semibold truncate">{item.product.name}</h4>
                        <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                          Opção: {item.option}
                        </p>
                        {item.eventDate && (
                          <p className={`text-[11px] ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                            Data: {formatDateBR(item.eventDate)}
                          </p>
                        )}
                        {item.customDetails && (
                          <p className={`text-[11px] truncate ${isDark ? 'text-zinc-300' : 'text-gray-600'}`}>
                            Obs: {item.customDetails}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs font-bold text-sr-gradient">
                            R$ {(item.product.price * item.quantity).toFixed(2).replace('.', ',')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.cartId, -1)}
                              className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer ${
                                isDark ? 'border-white/15 hover:bg-white/10' : 'border-purple-200 bg-white'
                              }`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-semibold w-4 text-center">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.cartId, 1)}
                              className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer ${
                                isDark ? 'border-white/15 hover:bg-white/10' : 'border-purple-200 bg-white'
                              }`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.cartId)}
                              className={`w-6 h-6 rounded-full flex items-center justify-center ml-1 cursor-pointer ${
                              isDark ? 'text-rose-400 hover:bg-rose-500/15' : 'text-rose-600 hover:bg-rose-50'
                            }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className={`pt-4 border-t ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
                <div className="flex items-center justify-between mb-4">
                  <span className={`text-sm ${isDark ? 'text-zinc-400' : 'text-gray-600'}`}>Total estimado</span>
                  <span className="text-xl font-bold text-sr-gradient">
                    R$ {totalPrice.toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCheckoutCartOnSite}
                  className="w-full py-3.5 px-4 rounded-full bg-sr-gradient text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Pagar e Gerar Pedido</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {popupData && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            const targetId = popupData.threadUserId;
            const isOrderPopup = popupData.kind === 'order';
            dismissPopupImmediately();
            if (isOrderPopup) {
              handleOpenOrdersModal();
            } else {
              handleOpenChatModal(targetId);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              const targetId = popupData.threadUserId;
              const isOrderPopup = popupData.kind === 'order';
              dismissPopupImmediately();
              if (isOrderPopup) {
                handleOpenOrdersModal();
              } else {
                handleOpenChatModal(targetId);
              }
            }
          }}
          className={`fixed bottom-24 right-4 sm:right-6 z-[55] w-[calc(100vw-2rem)] max-w-xs rounded-2xl p-3.5 border shadow-2xl backdrop-blur-md cursor-pointer transition-all duration-300 ease-out ${
            popupVisible
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-4 scale-95 pointer-events-none'
          } ${
            isDark
              ? 'bg-[#181524]/95 border-purple-400/40 text-zinc-100 shadow-black/70'
              : 'bg-white/95 border-purple-300 text-gray-800 shadow-purple-900/15'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-full bg-sr-gradient text-white flex items-center justify-center shrink-0 mt-0.5">
              {popupData.kind === 'order' ? (
                <ClipboardList className="w-4 h-4" />
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold truncate">{popupData.senderName}</p>
                <button
                  type="button"
                  aria-label="Fechar notificação"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissPopupImmediately();
                  }}
                  className={`p-0.5 rounded-full ${isDark ? 'hover:bg-white/10' : 'hover:bg-purple-100'} shrink-0 cursor-pointer`}
                >
                  <X className="w-3.5 h-3.5 opacity-70" />
                </button>
              </div>
              <p className="text-[11px] opacity-85 line-clamp-2 mt-0.5">
                {popupData.previewText}
              </p>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 border ${
            toast.type === 'ok'
              ? isDark
                ? 'bg-emerald-950/95 text-emerald-200 border-emerald-500/40'
                : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : isDark
              ? 'bg-rose-950/95 text-rose-200 border-rose-500/40'
              : 'bg-rose-50 text-rose-800 border-rose-300'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3">
        {user && (
          <button
            type="button"
            onClick={() => handleOpenChatModal()}
            aria-label="Abrir chat em tempo real"
            title={
              isAdmin
                ? `Chat Clientes (${adminTotalUnreadChatCount} não lidas)`
                : 'Chat em Tempo Real com SR Produções e Eventos'
            }
            className="relative w-14 h-14 rounded-full bg-sr-gradient text-white shadow-xl shadow-purple-500/30 flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
          >
            <MessageSquare className="w-6 h-6" />
            {totalUnreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-emerald-400 text-black text-[11px] font-bold flex items-center justify-center shadow-sm">
                {totalUnreadChatCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          aria-label="Abrir carrinho"
          className="relative w-14 h-14 rounded-full bg-sr-gradient text-white shadow-xl shadow-purple-500/30 flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
        >
          <ShoppingCart className="w-6 h-6" />
          {totalItems > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-amber-400 text-purple-950 text-[11px] font-bold flex items-center justify-center shadow-sm">
              {totalItems}
            </span>
          )}
        </button>
      </div>

      <footer
        className={`mt-12 border-t transition-colors ${
          isDark
            ? 'bg-[#0D0B12] border-white/10 text-zinc-400'
            : 'bg-white border-purple-100 text-gray-500'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <button
            type="button"
            onClick={handleScrollToTop}
            aria-label="Voltar ao topo"
            className="flex items-center justify-center shrink-0 cursor-pointer"
          >
            <img
              src="/logo-sr1.png"
              alt="SR Produções e Eventos - Sonho Realizado"
              className={`h-14 md:h-20 w-auto object-contain transition-all ${
                isDark ? 'rounded-xl brightness-105 contrast-105' : 'rounded-xl'
              }`}
            />
          </button>

          <div className="text-center sm:text-left sm:flex-1 sm:px-4">
            <p className={`font-semibold text-sm ${isDark ? 'text-zinc-200' : 'text-gray-700'}`}>
              SR Produções e Eventos — Você sonha, nós realizamos!!!
            </p>
            <p className="mt-1">Personalizados • Decoração • Bolos e Doces • Convites</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border font-semibold transition-colors ${
                isDark
                  ? 'bg-[#16141F] text-zinc-100 border-white/15 hover:bg-[#1E1B2A]'
                  : 'bg-purple-50/70 text-purple-950 border-purple-200 hover:bg-purple-100'
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 text-pink-500"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>Siga-nos</span>
            </a>

            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-sr-gradient text-white font-semibold shadow-sm hover:opacity-95 transition-opacity"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Fale conosco</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
export default App;