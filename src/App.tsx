import React, { useState, useEffect, useRef } from 'react';
import {
  Search, ShoppingBag, Sparkles, Cake, Crown, PartyPopper, MailOpen,
  MessageCircle, CreditCard, QrCode, X, Calendar, Star,
  Moon, Sun, ShoppingCart, Plus, Minus, Trash2, User, LogOut, ShieldCheck,
  Eye, EyeOff, Pencil, ImagePlus, Camera, ZoomIn, ZoomOut, RotateCcw,
  ChevronLeft, ChevronRight, Maximize2, CirclePlus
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
  writeBatch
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
}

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

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');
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

export function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<'todos' | 'personalizados' | 'decoracao' | 'bolos-doces' | 'convites'>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProductImgIdx, setSelectedProductImgIdx] = useState(0);
  const [cardActiveImages, setCardActiveImages] = useState<Record<string, number>>({});
  const [isDark, setIsDark] = useState(true);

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
  const [customDetails, setCustomDetails] = useState('');
  const [eventDate, setEventDate] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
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
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const [adminSnap, profileSnap] = await Promise.all([
            getDoc(doc(db, 'admins', currentUser.uid)),
            getDoc(doc(db, 'users', currentUser.uid)),
          ]);
          setIsAdmin(adminSnap.exists() && adminSnap.data()?.active === true);
          if (profileSnap.exists()) {
            const p = profileSnap.data();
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
      } else {
        setIsAdmin(false);
        setUserProfile(null);
        setIsProfileModalOpen(false);
        setIsAdminPanelOpen(false);
        setEditingProductId(null);
      }
    });
    return () => unsubAuth();
  }, []);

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

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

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

  const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalPrice = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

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

      if (!cleanUsernameLower || !cleanFirst || !cleanLast || !cleanPhone || !cleanEmail) {
        setProfileError('Preencha nome de usuário, nome, sobrenome, telefone e e-mail.');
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
      setUserProfile(updatedProfile);
      setProfileSuccess('Perfil atualizado com sucesso!');
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        setProfileError('Para alterar o e-mail, saia da conta e entre novamente antes de salvar.');
      } else {
        const code = err?.code ? ` (${err.code})` : '';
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
    setCustomDetails('');
    setEventDate('');
  };

  const buildCustomerInfoLines = () => {
    const fullName = [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ').trim();
    const lines: string[] = [];
    if (fullName) lines.push(`👤 *Cliente:* ${fullName}`);
    if (userProfile?.username) lines.push(`🏷️ *Usuário:* @${userProfile.username}`);
    if (userProfile?.phone) lines.push(`📱 *Telefone:* ${userProfile.phone}`);
    if (user?.email) lines.push(`✉️ *E-mail:* ${user.email}`);
    return lines.length > 0 ? `${lines.join('\n')}\n` : '';
  };

  const handleWhatsAppOrder = () => {
    if (!selectedProduct) return;

    const clientBlock = buildCustomerInfoLines();
    const message = `Olá, *SR Produções e Eventos*! ✨\nGostaria de fazer um pedido pelo site:\n\n` +
      clientBlock +
      `🛍️ *Produto:* ${selectedProduct.name}\n` +
      `🎨 *Opção:* ${selectedOption}\n` +
      `💰 *Valor:* R$ ${selectedProduct.price.toFixed(2).replace('.', ',')}\n` +
      `📅 *Data do Evento:* ${eventDate ? eventDate.split('-').reverse().join('/') : 'A combinar'}\n` +
      `📝 *Personalização (Tema/Nome):* ${customDetails || 'Padrão'}\n\n` +
      `Poderiam confirmar a disponibilidade na agenda?`;

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;

    const newItem: CartItem = {
      cartId: `${selectedProduct.id}-${selectedOption}-${eventDate}-${customDetails}-${Date.now()}`,
      product: selectedProduct,
      option: selectedOption,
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

  const handleSendCartWhatsApp = () => {
    if (cart.length === 0) return;

    const itemsText = cart
      .map((item, idx) => {
        const subtotal = (item.product.price * item.quantity).toFixed(2).replace('.', ',');
        const dateFormatted = item.eventDate ? item.eventDate.split('-').reverse().join('/') : 'A combinar';
        return (
          `${idx + 1}. *${item.product.name}* (x${item.quantity})\n` +
          `   • Opção: ${item.option}\n` +
          `   • Data: ${dateFormatted}\n` +
          `   • Personalização: ${item.customDetails || 'Padrão'}\n` +
          `   • Subtotal: R$ ${subtotal}`
        );
      })
      .join('\n\n');

    const totalFormatted = totalPrice.toFixed(2).replace('.', ',');
    const clientBlock = buildCustomerInfoLines();
    const message =
      `Olá, *SR Produções e Eventos*! ✨\nGostaria de enviar meu pedido completo:\n\n` +
      clientBlock +
      `${itemsText}\n\n` +
      `💰 *Total Estimado:* R$ ${totalFormatted}\n` +
      `Poderiam confirmar a disponibilidade na agenda?`;

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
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
        await signInWithEmailAndPassword(auth, resolvedEmail, passwordInput);
      } else {
        const cleanUsername = usernameInput.trim();
        const cleanUsernameLower = normalizeUsername(cleanUsername);
        const cleanFirst = firstNameInput.trim();
        const cleanLast = lastNameInput.trim();
        const cleanPhone = phoneInput.trim();
        const trimmedEmail = emailInput.trim();

        if (!cleanUsernameLower || !cleanFirst || !cleanLast || !cleanPhone) {
          setAuthError('Preencha nome de usuário, nome, sobrenome e telefone para criar a conta.');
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
          setDoc(doc(db, 'users', cred.user.uid), profileData),
          setDoc(doc(db, 'usernames', cleanUsernameLower), {
            uid: cred.user.uid,
            email: trimmedEmail,
            username: cleanUsername,
          }),
        ]);
        setUserProfile(profileData);
      }
      setIsAuthModalOpen(false);
      resetAuthFields();
    } catch (err: any) {
      const code = err?.code ? ` (${err.code})` : '';
      setAuthError(`Não foi possível autenticar${code}. Confira os dados informados.`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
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

  const displayAccountLabel = isAdmin
    ? 'Admin'
    : userProfile?.username
    ? `@${userProfile.username}`
    : userProfile?.firstName
    ? userProfile.firstName
    : 'Comprador';

  const selectedModalImages = selectedProduct
    ? selectedProduct.images.length > 0
      ? selectedProduct.images
      : [selectedProduct.image]
    : [];

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-300 ${
        isDark
          ? 'dark-mode bg-[#0A090E] text-zinc-100'
          : 'bg-[#FAF7FC] text-[#2D223C]'
      }`}
    >
      {/* Cabeçalho Responsivo */}
      <header
        className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors duration-300 ${
          isDark
            ? 'bg-[#0A090E]/85 border-white/10'
            : 'bg-white/85 border-purple-100/80 shadow-xs'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-col md:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleScrollToTop}
            aria-label="Voltar ao topo"
            className="order-1 md:order-none flex items-center justify-center mx-auto md:mx-0 md:self-auto shrink-0 cursor-pointer"
          >
            <img
              src="/logo-sr1.png"
              alt="SR Produções e Eventos - Sonho Realizado"
              className={`h-24 md:h-28 w-auto object-contain transition-all ${
                isDark ? 'rounded-xl brightness-105 contrast-105' : 'rounded-xl'
              }`}
            />
          </button>

          {/* Caixa de Pesquisa + Lista Suspensa de Itens */}
          <div ref={searchBoxRef} className="order-2 md:order-none w-full md:w-80 lg:w-96 relative">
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

          <div className="order-3 md:order-none w-full md:w-auto flex flex-wrap items-center justify-center md:justify-end gap-2">
            {user ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenProfileModal}
                  title="Visualizar e editar meu perfil"
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    isDark
                      ? 'bg-[#16141F] text-purple-200 border-white/10 hover:bg-[#1F1C2B]'
                      : 'bg-white text-purple-900/80 border-purple-100 hover:bg-purple-50'
                  }`}
                >
                  {userProfile?.photoURL ? (
                    <img
                      src={userProfile.photoURL}
                      alt={displayAccountLabel}
                      className="w-4 h-4 rounded-full object-cover"
                    />
                  ) : (
                    <User className="w-3.5 h-3.5 text-pink-400" />
                  )}
                  <span>{displayAccountLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  title={`Logado como ${user.email} (${isAdmin ? 'Admin' : 'Comprador'}) — clique para sair`}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    isDark
                      ? 'bg-[#16141F] text-purple-200 border-white/10 hover:bg-[#1F1C2B]'
                      : 'bg-white text-purple-900/80 border-purple-100 hover:bg-purple-50'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5 opacity-70" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  resetAuthFields();
                  setIsAuthModalOpen(true);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#16141F] text-purple-200 border-white/10 hover:bg-[#1F1C2B]'
                    : 'bg-white text-purple-900/80 border-purple-100 hover:bg-purple-50'
                }`}
              >
                <User className="w-3.5 h-3.5 text-purple-400" />
                <span>Entrar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                isDark
                  ? 'bg-[#16141F] text-purple-200 border-white/10 hover:bg-[#1F1C2B]'
                  : 'bg-white text-purple-900/80 border-purple-100 hover:bg-purple-50'
              }`}
              title="Alternar entre tema escuro e claro"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Tema Claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-purple-600" />
                  <span>Tema Escuro</span>
                </>
              )}
            </button>

            <div
              className={`hidden lg:flex items-center gap-3 text-xs px-4 py-2 rounded-full border ${
                isDark
                  ? 'bg-[#16141F] border-white/10 text-zinc-300'
                  : 'bg-purple-50/80 border-transparent text-purple-600/80'
              }`}
            >
              <span className="flex items-center gap-1 font-medium">
                <QrCode className="w-3.5 h-3.5 text-pink-400" /> Pix
              </span>
              <span className={isDark ? 'text-white/15' : 'text-purple-200'}>|</span>
              <span className="flex items-center gap-1 font-medium">
                <CreditCard className="w-3.5 h-3.5 text-indigo-400" /> Cartão
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Banner Principal */}
      <section className="max-w-6xl mx-auto w-full px-4 pt-6">
        <div
          className={`rounded-3xl bg-sr-gradient p-6 md:p-10 text-white relative overflow-hidden ${
            isDark ? 'shadow-xl shadow-purple-950/30 border border-white/10' : 'shadow-lg shadow-purple-200/60'
          }`}
        >
          <div className="relative z-10 max-w-2xl">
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

      {/* Filtros de Categoria */}
      <section className="max-w-6xl mx-auto w-full px-4 pt-7 pb-2">
        <div className="flex items-center gap-2.5 overflow-x-auto pb-2 no-scrollbar">
          {[
            { id: 'todos', label: 'Todos', icon: ShoppingBag },
            { id: 'personalizados', label: 'Personalizados', icon: Crown },
            { id: 'decoracao', label: 'Decoração', icon: PartyPopper },
            { id: 'bolos-doces', label: 'Bolo e Doces', icon: Cake },
            { id: 'convites', label: 'Convites', icon: MailOpen },
          ].map((cat) => {
            const Icon = cat.icon;
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id as any)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? isDark
                      ? 'bg-sr-gradient text-white shadow-md shadow-purple-950/60'
                      : 'bg-sr-gradient text-white shadow-md shadow-purple-200'
                    : isDark
                    ? 'bg-[#16141F] text-zinc-300 hover:bg-[#1F1C2B] border border-white/10'
                    : 'bg-white text-purple-900/70 hover:bg-purple-50 border border-purple-100/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                {cat.label}
              </button>
            );
          })}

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

      {/* Grade de Produtos */}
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
                      <span className="flex items-center gap-1 text-amber-400 font-medium">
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

      {/* Modal de Visualizar e Editar Perfil (Cliente e Admin) */}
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
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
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
                <label className="block text-xs font-semibold mb-1">Nome de usuário</label>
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
                  <label className="block text-xs font-semibold mb-1">Nome</label>
                  <input
                    type="text"
                    required
                    value={profileFirstName}
                    onChange={(e) => setProfileFirstName(e.target.value)}
                    placeholder="Seu nome"
                    className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                      isDark
                        ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                        : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Sobrenome</label>
                  <input
                    type="text"
                    required
                    value={profileLastName}
                    onChange={(e) => setProfileLastName(e.target.value)}
                    placeholder="Seu sobrenome"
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
                  required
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
                <label className="block text-xs font-semibold mb-1">E-mail</label>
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
                <p className="text-xs text-rose-400 font-medium">{profileError}</p>
              )}
              {profileSuccess && (
                <p className="text-xs text-emerald-400 font-medium">{profileSuccess}</p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-3 rounded-full bg-sr-gradient text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Salvando...' : 'Salvar Perfil'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Login / Cadastro */}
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
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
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
                    <label className="block text-xs font-semibold mb-1">Nome de usuário (para login rápido)</label>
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
                      <label className="block text-xs font-semibold mb-1">Nome</label>
                      <input
                        type="text"
                        required
                        value={firstNameInput}
                        onChange={(e) => setFirstNameInput(e.target.value)}
                        placeholder="Seu nome"
                        className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                          isDark
                            ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40'
                            : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Sobrenome</label>
                      <input
                        type="text"
                        required
                        value={lastNameInput}
                        onChange={(e) => setLastNameInput(e.target.value)}
                        placeholder="Seu sobrenome"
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
                      required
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
                    <label className="block text-xs font-semibold mb-1">E-mail</label>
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
                <label className="block text-xs font-semibold mb-1">Senha</label>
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
                <p className="text-xs text-rose-400 font-medium">{authError}</p>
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
                  className="text-purple-400 hover:underline cursor-pointer"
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
                  className="text-purple-400 hover:underline cursor-pointer"
                >
                  Já tem conta? Fazer login
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal do Administrador para Cadastrar ou Editar Produto (Múltiplas Fotos) */}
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
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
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
                    onChange={(e) => setNewCategory(e.target.value as any)}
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
                    placeholder="Ex: 89.90"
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

      {/* Modal de Detalhes e Compra com Galeria Clicável */}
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
                    <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-purple-400' : 'text-purple-500'}`}>
                      SR Produções e Eventos
                    </span>
                    <h2 className={`text-xl font-bold mt-1 mb-2 ${isDark ? 'text-white' : 'text-gray-800'}`}>
                      {selectedProduct.name}
                    </h2>
                    <div className="text-2xl font-bold text-sr-gradient mb-3">
                      R$ {selectedProduct.price.toFixed(2).replace('.', ',')}
                    </div>
                    <p className={`text-xs leading-relaxed mb-4 ${isDark ? 'text-zinc-400' : 'text-gray-600'}`}>
                      {selectedProduct.description}
                    </p>

                    <div className="mb-4">
                      <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-zinc-300' : 'text-gray-700'}`}>
                        Escolha a opção:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {selectedProduct.options.map((opt) => (
                          <button
                            key={opt}
                            onClick={() => setSelectedOption(opt)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                              selectedOption === opt
                                ? isDark
                                  ? 'border-purple-400 bg-purple-500/20 text-purple-200'
                                  : 'border-purple-500 bg-purple-50 text-purple-700'
                                : isDark
                                ? 'border-white/10 text-zinc-400 hover:border-purple-400/40'
                                : 'border-gray-200 text-gray-600 hover:border-purple-200'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mb-3">
                      <label className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${isDark ? 'text-zinc-300' : 'text-gray-700'}`}>
                        <Calendar className="w-3.5 h-3.5 text-purple-400" /> Data do Evento:
                      </label>
                      <input
                        type="date"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className={`w-full px-3.5 py-2 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                          isDark
                            ? 'border-white/10 bg-[#1C1926] text-zinc-100 focus:ring-purple-500/40 scheme-dark'
                            : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                        }`}
                      />
                    </div>

                    <div className="mb-5">
                      <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-zinc-300' : 'text-gray-700'}`}>
                        Tema, Nome e Idade para personalizar:
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Tema Jardim Encantado, Maria Clara, 5 anos"
                        value={customDetails}
                        onChange={(e) => setCustomDetails(e.target.value)}
                        className={`w-full px-3.5 py-2 rounded-2xl border text-xs focus:outline-none focus:ring-2 ${
                          isDark
                            ? 'border-white/10 bg-[#1C1926] text-zinc-100 placeholder-zinc-500 focus:ring-purple-500/40'
                            : 'border-purple-100 bg-purple-50/40 text-gray-800 focus:ring-purple-300'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleAddToCart}
                      className={`w-full py-2.5 px-4 rounded-full border font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-purple-400/50 text-purple-200 hover:bg-purple-500/10'
                          : 'border-purple-300 text-purple-800 hover:bg-purple-50'
                      }`}
                    >
                      <ShoppingCart className="w-4 h-4" />
                      Adicionar ao Carrinho
                    </button>

                    <button
                      type="button"
                      onClick={handleWhatsAppOrder}
                      className={`w-full py-3 px-4 rounded-full bg-sr-gradient text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 transition-opacity cursor-pointer ${
                        isDark ? 'shadow-lg shadow-purple-950/60' : 'shadow-lg shadow-purple-200'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      Encomendar este item agora
                    </button>
                    <p className={`text-[11px] text-center ${isDark ? 'text-zinc-500' : 'text-gray-400'}`}>
                      Pagamento facilitado via Pix ou Cartão após confirmar a data
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Visualizador Interativo em Tela Cheia com Zoom Livre */}
      {lightboxImages.length > 0 && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 backdrop-blur-md flex flex-col select-none"
          onWheel={handleZoomWheel}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 text-white z-10">
            <div className="min-w-0 pr-3">
              <p className="text-xs md:text-sm font-semibold truncate">{lightboxTitle}</p>
              <p className="text-[11px] text-zinc-400">
                Foto {lightboxIndex + 1} de {lightboxImages.length} • Zoom {Math.round(zoomScale * 100)}% (duplo clique ou pinça para ampliar)
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => adjustZoom(-0.4)}
                disabled={zoomScale <= 1}
                title="Diminuir zoom"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => adjustZoom(0.4)}
                disabled={zoomScale >= 4}
                title="Aumentar zoom"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetZoomState}
                title="Restaurar tamanho original"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                title="Fechar visualização"
                className="w-9 h-9 rounded-full bg-rose-600/80 hover:bg-rose-600 flex items-center justify-center ml-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 relative overflow-hidden flex items-center justify-center touch-none"
            onMouseDown={handleZoomMouseDown}
            onMouseMove={handleZoomMouseMove}
            onMouseUp={handleZoomMouseUp}
            onMouseLeave={handleZoomMouseUp}
            onTouchStart={handleZoomTouchStart}
            onTouchMove={handleZoomTouchMove}
            onTouchEnd={handleZoomTouchEnd}
          >
            {lightboxImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => handleLightboxStep(-1)}
                  title="Foto anterior"
                  className="absolute left-3 md:left-6 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => handleLightboxStep(1)}
                  title="Próxima foto"
                  className="absolute right-3 md:right-6 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            <img
              src={lightboxImages[lightboxIndex]}
              alt={lightboxTitle}
              draggable={false}
              onDoubleClick={handleToggleDoubleZoom}
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale})`,
                transition: isDraggingZoom ? 'none' : 'transform 150ms ease-out',
                cursor: zoomScale > 1 ? (isDraggingZoom ? 'grabbing' : 'grab') : 'zoom-in',
              }}
              className="max-h-[75vh] max-w-[92vw] object-contain rounded-xl"
            />
          </div>

          {lightboxImages.length > 1 && (
            <div className="px-4 py-3 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto no-scrollbar">
              {lightboxImages.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setLightboxIndex(idx);
                    resetZoomState();
                  }}
                  className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    lightboxIndex === idx
                      ? 'border-purple-400 scale-105'
                      : 'border-white/20 opacity-60 hover:opacity-100'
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

      {/* Botão Flutuante do Carrinho */}
      {totalItems > 0 && (
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="fixed bottom-6 right-6 z-40 bg-sr-gradient text-white px-5 py-3.5 rounded-full shadow-xl flex items-center gap-2.5 font-semibold text-sm hover:scale-105 transition-transform cursor-pointer"
        >
          <ShoppingCart className="w-5 h-5" />
          <span>Ver Pedido ({totalItems})</span>
          <span className="bg-black/25 px-2.5 py-0.5 rounded-full text-xs">
            R$ {totalPrice.toFixed(2).replace('.', ',')}
          </span>
        </button>
      )}

      {/* Gaveta Lateral do Carrinho */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-end">
          <div
            className={`w-full max-w-md h-full flex flex-col justify-between p-6 border-l transition-colors ${
              isDark
                ? 'bg-[#14121B] border-white/10 text-zinc-100'
                : 'bg-white border-purple-100 text-gray-800'
            }`}
          >
            <div className={`flex items-center justify-between pb-4 border-b ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
              <h3 className="font-bold text-lg flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-purple-400" />
                Seu Pedido ({totalItems})
              </h3>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-purple-50'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {cart.length === 0 ? (
                <p className={`text-sm text-center py-10 ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                  Seu carrinho está vazio.
                </p>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.cartId}
                    className={`p-3.5 rounded-2xl border flex gap-3 ${
                      isDark ? 'bg-[#1C1926] border-white/10' : 'bg-purple-50/50 border-purple-100'
                    }`}
                  >
                    <img
                      src={item.product.image}
                      alt={item.product.name}
                      className="w-16 h-16 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold line-clamp-1">{item.product.name}</p>
                      <p className={`text-[11px] ${isDark ? 'text-purple-300/80' : 'text-purple-600'}`}>{item.option}</p>
                      {item.customDetails && (
                        <p className={`text-[11px] truncate ${isDark ? 'text-zinc-400' : 'text-gray-500'}`}>
                          Tema: {item.customDetails}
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
                            className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                              isDark ? 'bg-white/10' : 'bg-purple-100/70'
                            }`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs px-1">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.cartId, 1)}
                            className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                              isDark ? 'bg-white/10' : 'bg-purple-100/70'
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.cartId)}
                            className="w-6 h-6 rounded-full text-rose-400 hover:bg-rose-500/10 flex items-center justify-center ml-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className={`pt-4 border-t space-y-3 ${isDark ? 'border-white/10' : 'border-purple-100'}`}>
                <div className="flex items-center justify-between text-sm font-bold">
                  <span>Total</span>
                  <span className="text-lg text-sr-gradient">
                    R$ {totalPrice.toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSendCartWhatsApp}
                  className="w-full py-3 px-4 rounded-full bg-sr-gradient text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar Pedido Completo no WhatsApp
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rodapé */}
      <footer
        className={`border-t py-5 mt-12 transition-colors ${
          isDark
            ? 'bg-[#0D0B12] border-white/10 text-zinc-400'
            : 'bg-white border-purple-100/80 text-gray-600'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleScrollToTop}
            aria-label="Voltar ao topo"
            className="flex items-center justify-start shrink-0 cursor-pointer self-start sm:self-center"
          >
            <img
              src="/logo-sr1.png"
              alt="SR Produções e Eventos"
              className={`h-14 md:h-16 w-auto object-contain transition-all ${
                isDark ? 'rounded-xl brightness-105 contrast-105' : 'rounded-xl'
              }`}
            />
          </button>

          <a
            href={`https://wa.me/${WHATSAPP_NUMBER}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-sr-gradient text-white text-xs md:text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Fale conosco</span>
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
