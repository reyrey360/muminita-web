document.addEventListener('DOMContentLoaded', () => {
    const CFG = window.MUMINITA_PUBLIC_CONFIG || {
        SUPABASE_URL: 'https://dsywgpgavmwbqwnyscne.supabase.co',
        SUPABASE_ANON_KEY: 'sb_publishable_DYaKStQLVYEvnCYx5TxFRg_WPDb3ugV',
        PRODUCTOS_TABLE: 'productos',
        WHATSAPP_NUMBER: '573162545794'
    };

    const STORAGE_KEYS = {
        INVENTORY: 'muminita_inventory_cache',
        TIMESTAMP: 'muminita_inventory_timestamp',
        CART: 'muminita_cart',
        CUSTOMER_PROFILE: 'muminita_customer_profile'
    };

    const CACHE_DURATION = 5 * 60 * 1000;
    const SUPABASE_STORAGE_URL = `${CFG.SUPABASE_URL}/storage/v1/object/public/productos`;
    const FALLBACK_IMG = 'https://placehold.co/600x600/f3f3f3/a1a1a1?text=Imagen+no+disponible';

    // ==========================================
    // Helpers
    // ==========================================
    function escapeHtml(text) {
        if (text == null) return '';
        const d = document.createElement('div');
        d.textContent = String(text);
        return d.innerHTML;
    }

    function formatCOP(amount) {
        return new Intl.NumberFormat('es-CO', {
            style: 'currency',
            currency: 'COP',
            maximumFractionDigits: 0
        }).format(Number(amount) || 0);
    }

    function cleanPrice(price) {
        if (!price) return 0;
        return Number(String(price).replace(/[^0-9]/g, '')) || 0;
    }

    function parseStock(val, fallback = 99) {
        if (val === undefined || val === null || val === '') return fallback;
        const parsed = parseInt(val, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
    }

    function normalizeText(text) {
        if (!text) return '';
        return text.toString()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/ñ/g, 'n')
            .trim();
    }

    function getDiscountPercent(product) {
        const tag = (product?.Etiqueta || '').trim();
        const match = tag.match(/(\d+)/);
        if (match && (tag.includes('%') || tag.toLowerCase().includes('desc'))) {
            const pct = parseInt(match[1], 10);
            return pct > 0 && pct < 100 ? pct : 0;
        }
        return 0;
    }

    function getFinalPrice(product, customBasePrice = null) {
        const basePrice = customBasePrice !== null ? cleanPrice(customBasePrice) : cleanPrice(product?.Precio);
        const discountPct = getDiscountPercent(product);
        if (discountPct > 0) {
            return Math.floor(basePrice * (1 - discountPct / 100));
        }
        return basePrice;
    }

    function optimizeCloudinaryUrl(url, width = 0) {
        if (!url || typeof url !== 'string') return url;
        if (!url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) return url;
        if (url.includes('/image/upload/f_auto') || url.includes('/image/upload/w_')) return url;
        const transform = width > 0 ? `f_auto,q_auto,w_${width},c_limit` : 'f_auto,q_auto';
        return url.replace('/image/upload/', `/image/upload/${transform}/`);
    }

    function formatDriveImage(url, targetWidth = 0) {
        if (!url || typeof url !== 'string') return 'https://placehold.co/600x600/f3f3f3/a1a1a1?text=Sin+Imagen';
        const cleanUrl = url.trim();
        if (cleanUrl.startsWith('http')) {
            const driveRegex = /(?:id=|d\/)([a-zA-Z0-9_-]{25,})/;
            const match = cleanUrl.match(driveRegex);
            if (match && match[1]) {
                return `https://drive.google.com/uc?export=view&id=${match[1]}`;
            }
            return optimizeCloudinaryUrl(cleanUrl, targetWidth);
        }
        return `${SUPABASE_STORAGE_URL}/${cleanUrl}`;
    }

    function getCustomerProfile() {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.CUSTOMER_PROFILE);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    function saveCustomerProfile(profile) {
        try {
            const existing = getCustomerProfile() || {};
            localStorage.setItem(
                STORAGE_KEYS.CUSTOMER_PROFILE,
                JSON.stringify({ ...existing, ...profile })
            );
        } catch {
            // Ignore storage errors
        }
    }

    function syncBodyScrollLock() {
        const anyModalOpen = Boolean(document.querySelector('.modal.active'));
        const mobileOpen = mobileMenu?.classList.contains('active');
        const cartOpen = cartSidebar?.classList.contains('active');
        const lightboxOpen = lightbox?.style.display === 'block';
        document.body.style.overflow = (anyModalOpen || mobileOpen || cartOpen || lightboxOpen) ? 'hidden' : '';
    }

    function openModal(modal) {
        if (!modal) return;
        modal.classList.add('active');
        syncBodyScrollLock();
    }

    function closeModal(modal) {
        if (!modal) return;
        modal.classList.remove('active');
        syncBodyScrollLock();
    }

    // ==========================================
    // 1. UI Interactions (Menu, Navbar, Modals)
    // ==========================================
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const closeMenuBtn = document.getElementById('closeMenuBtn');
    const mobileMenu = document.getElementById('mobileMenu');
    const mobileMenuOverlay = document.getElementById('mobileMenuOverlay');
    const mobileLinks = document.querySelectorAll('.mobile-link');

    function closeMobileMenu() {
        mobileMenu?.classList.remove('active');
        mobileMenuOverlay?.classList.remove('active');
        syncBodyScrollLock();
    }

    mobileMenuBtn?.addEventListener('click', () => {
        mobileMenu?.classList.add('active');
        mobileMenuOverlay?.classList.add('active');
        syncBodyScrollLock();
    });

    closeMenuBtn?.addEventListener('click', closeMobileMenu);
    mobileMenuOverlay?.addEventListener('click', closeMobileMenu);

    mobileLinks.forEach(link => {
        link.addEventListener('click', () => {
            closeMobileMenu();
        });
    });

    const navbar = document.querySelector('.navbar');
    const sections = document.querySelectorAll('main > section[id]');
    const navLinksList = document.querySelectorAll('.nav-links a');

    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar?.classList.add('scrolled');
        } else {
            navbar?.classList.remove('scrolled');
        }

        let current = 'inicio';
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            if (window.pageYOffset >= sectionTop - 180) {
                current = section.getAttribute('id');
            }
        });
        navLinksList.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${current}`) {
                link.classList.add('active');
            }
        });
    }, { passive: true });

    const toast = document.getElementById('toast');
    let toastTimer = null;
    function showToast(message, iconClass = 'fa-solid fa-check-circle') {
        if (!toast) return;
        toast.innerHTML = `<i class="${escapeHtml(iconClass)}"></i> ${escapeHtml(message)}`;
        toast.classList.remove('show');
        void toast.offsetWidth; // restart animation cleanly
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
    }

    function smoothScrollToElement(targetElement) {
        if (!targetElement) return;
        const headerOffset = 95;
        const elementPosition = targetElement.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
    }

    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetId = this.getAttribute('href');
            if (!targetId || targetId === '#') return;
            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                e.preventDefault();
                smoothScrollToElement(targetElement);
            }
        });
    });

    // Scroll Reveal Observer
    function initScrollReveal() {
        const revealEls = document.querySelectorAll('.reveal:not(.visible)');
        if (!('IntersectionObserver' in window)) {
            revealEls.forEach(el => el.classList.add('visible'));
            return;
        }
        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });

        revealEls.forEach(el => observer.observe(el));
    }

    // Informational Modals
    const modalConfig = [
        { id: 'policyModal', open: 'openPolicyBtn', close: 'closePolicyModal' },
        { id: 'shippingModal', open: 'openShippingBtn', close: 'closeShippingModal' },
        { id: 'returnsModal', open: 'openReturnsBtn', close: 'closeReturnsModal' },
        { id: 'sizeGuideModal', open: 'openSizeGuideBtn', close: 'closeSizeGuideModal' },
        { id: 'faqModal', open: 'openFaqBtn', close: 'closeFaqModal' }
    ];

    modalConfig.forEach(cfg => {
        const modal = document.getElementById(cfg.id);
        const openBtn = document.getElementById(cfg.open);
        const closeBtn = document.getElementById(cfg.close);

        if (modal) {
            openBtn?.addEventListener('click', (e) => {
                e.preventDefault();
                openModal(modal);
            });
            closeBtn?.addEventListener('click', () => closeModal(modal));
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeModal(modal);
            });
        }
    });

    const sizeGuideModal = document.getElementById('sizeGuideModal');
    document.getElementById('openSizeGuideNavBtn')?.addEventListener('click', () => openModal(sizeGuideModal));
    document.getElementById('mobileSizeGuideBtn')?.addEventListener('click', () => {
        closeMobileMenu();
        openModal(sizeGuideModal);
    });

    // ==========================================
    // Custom Design Order Modal
    // ==========================================
    const customDesignModal = document.getElementById('customDesignModal');
    const closeCustomDesignModal = document.getElementById('closeCustomDesignModal');
    const customDesignForm = document.getElementById('customDesignForm');
    const customDesignHeroBtn = document.getElementById('customDesignHeroBtn');
    const mobileCustomDesignBtn = document.getElementById('mobileCustomDesignBtn');
    const customDesignOccasionInp = document.getElementById('customDesignOccasion');
    const customDesignColorInp = document.getElementById('customDesignColor');
    const occasionPills = document.querySelectorAll('#occasionPills .occasion-pill');
    const colorSwatches = document.querySelectorAll('#colorSwatches .color-swatch');

    customDesignHeroBtn?.addEventListener('click', () => openModal(customDesignModal));
    mobileCustomDesignBtn?.addEventListener('click', () => {
        closeMobileMenu();
        openModal(customDesignModal);
    });
    closeCustomDesignModal?.addEventListener('click', () => closeModal(customDesignModal));
    customDesignModal?.addEventListener('click', (e) => {
        if (e.target === customDesignModal) closeModal(customDesignModal);
    });

    document.getElementById('customDesignSizeGuideLink')?.addEventListener('click', () => {
        openModal(sizeGuideModal);
    });

    occasionPills.forEach(pill => {
        pill.addEventListener('click', () => {
            occasionPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            if (customDesignOccasionInp) {
                customDesignOccasionInp.value = pill.dataset.occasion || 'Otro evento';
            }
        });
    });

    colorSwatches.forEach(swatch => {
        swatch.addEventListener('click', () => {
            colorSwatches.forEach(s => s.classList.remove('active'));
            swatch.classList.add('active');
            if (customDesignColorInp) {
                customDesignColorInp.value = swatch.dataset.color || '';
            }
        });
    });

    customDesignForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const submitBtn = customDesignForm.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Preparando mensaje...';
        submitBtn.disabled = true;

        try {
            const ocasion = customDesignOccasionInp?.value || 'Diseño especial';
            const talla = document.getElementById('customDesignSize').value;
            const color = customDesignColorInp.value.trim();
            const observaciones = document.getElementById('customDesignObservations').value.trim();

            let mensaje = '*🛍️ PEDIDO DE DISEÑO PERSONALIZADO*\n\n';
            mensaje += `*Ocasión:* ${ocasion}\n`;
            mensaje += `*Talla:* ${talla}\n`;
            mensaje += `*Color preferido:* ${color}\n`;
            if (observaciones) {
                mensaje += `*Observaciones:* ${observaciones}\n`;
            }
            mensaje += '\nPor favor confírmame disponibilidad, tiempos de confección y medio de pago.';

            const url = `https://wa.me/${CFG.WHATSAPP_NUMBER}?text=${encodeURIComponent(mensaje)}`;
            window.open(url, '_blank', 'noopener');

            closeModal(customDesignModal);
            showToast('¡Mensaje preparado en WhatsApp! Envíalo para iniciar tu diseño.', 'fa-brands fa-whatsapp');

            customDesignForm.reset();
            occasionPills.forEach((p, idx) => p.classList.toggle('active', idx === 0));
            if (customDesignOccasionInp) customDesignOccasionInp.value = occasionPills[0]?.dataset.occasion || 'Cumpleaños';
            colorSwatches.forEach(s => s.classList.remove('active'));
        } catch (error) {
            console.error('Error diseño personalizado:', error);
            showToast('Error al abrir WhatsApp. Intenta de nuevo.', 'fa-solid fa-exclamation-circle');
        } finally {
            submitBtn.innerHTML = originalBtnText;
            submitBtn.disabled = false;
        }
    });

    // ==========================================
    // Floating WhatsApp Contact Modal (Low-friction)
    // ==========================================
    const whatsappFloatBtn = document.getElementById('whatsappFloatBtn');
    const whatsappContactModal = document.getElementById('whatsappContactModal');
    const closeWhatsappContactModal = document.getElementById('closeWhatsappContactModal');
    const contactNameInp = document.getElementById('contactName');
    const contactMessageInp = document.getElementById('contactMessage');
    const contactAuthCheck = document.getElementById('contactAuthCheck');
    const confirmWhatsappContactBtn = document.getElementById('confirmWhatsappContactBtn');
    const contactFormError = document.getElementById('contactFormError');

    function updateContactButtonState() {
        if (!confirmWhatsappContactBtn) return;
        const hasName = contactNameInp?.value.trim() !== '';
        confirmWhatsappContactBtn.disabled = !(hasName && contactAuthCheck?.checked);
    }

    whatsappFloatBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        const savedProfile = getCustomerProfile();
        if (savedProfile?.nombre && contactNameInp && !contactNameInp.value.trim()) {
            contactNameInp.value = savedProfile.nombre;
        }
        updateContactButtonState();
        openModal(whatsappContactModal);
    });

    closeWhatsappContactModal?.addEventListener('click', () => closeModal(whatsappContactModal));
    whatsappContactModal?.addEventListener('click', (e) => {
        if (e.target === whatsappContactModal) closeModal(whatsappContactModal);
    });

    contactNameInp?.addEventListener('input', updateContactButtonState);
    contactAuthCheck?.addEventListener('change', updateContactButtonState);

    confirmWhatsappContactBtn?.addEventListener('click', async () => {
        const nombre = contactNameInp.value.trim();
        const consulta = contactMessageInp?.value.trim() || '';

        if (!nombre || !contactAuthCheck.checked) {
            if (contactFormError) {
                contactFormError.style.display = 'block';
                contactFormError.textContent = 'Por favor escribe tu nombre y acepta la autorización de datos.';
            }
            return;
        }

        if (contactFormError) contactFormError.style.display = 'none';
        confirmWhatsappContactBtn.disabled = true;
        confirmWhatsappContactBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Abriendo chat...';

        saveCustomerProfile({ nombre });

        try {
            await saveLegalConsent({
                nombre,
                numeroId: 'N/A',
                tipoId: 'N/A',
                email: 'N/A',
                fechaAutorizacion: new Date().toISOString()
            });
        } catch (err) {
            console.error('Error legal consent:', err);
        }

        let mensaje = `Hola MumiNita 🤗, mi nombre es ${nombre}. `;
        mensaje += consulta
            ? `Quisiera consultar sobre: ${consulta}.`
            : 'Me gustaría recibir asesoría sobre sus prendas disponibles.';
        mensaje += ' He autorizado el tratamiento de mis datos personales según la política publicada.';

        const url = `https://wa.me/${CFG.WHATSAPP_NUMBER}?text=${encodeURIComponent(mensaje)}`;
        window.open(url, '_blank', 'noopener');

        closeModal(whatsappContactModal);
        if (contactMessageInp) contactMessageInp.value = '';
        contactAuthCheck.checked = false;
        confirmWhatsappContactBtn.innerHTML = '<i class="fa-brands fa-whatsapp"></i> Iniciar Chat';
        updateContactButtonState();
    });

    // ==========================================
    // 2. Data Sourcing (Supabase + Cache)
    // ==========================================
    let productos = [];
    let cart = [];
    let catalogRefreshTimer = null;
    let supabaseClient = null;
    let pendingStockWarningAction = null;

    const catalogState = {
        filter: 'destacados',
        size: 'all',
        search: '',
        sort: 'featured'
    };

    function getSupabaseClient() {
        if (!supabaseClient && typeof window !== 'undefined' && window.supabase?.createClient) {
            supabaseClient = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
        }
        return supabaseClient;
    }

    function saveInventoryCache(products) {
        try {
            localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(products));
            localStorage.setItem(STORAGE_KEYS.TIMESTAMP, Date.now().toString());
        } catch (e) {
            console.warn('Error guardando caché:', e);
        }
    }

    function getInventoryCache() {
        try {
            const cached = localStorage.getItem(STORAGE_KEYS.INVENTORY);
            const timestamp = localStorage.getItem(STORAGE_KEYS.TIMESTAMP);
            if (cached && timestamp) {
                const age = Date.now() - parseInt(timestamp, 10);
                return {
                    products: JSON.parse(cached),
                    isFresh: age < CACHE_DURATION,
                    age
                };
            }
        } catch (e) {
            console.warn('Error leyendo caché:', e);
        }
        return null;
    }

    function transformSupabaseData(data) {
        return data.map(p => ({
            id: p.id,
            Referencia: p.referencia || p.Referencia || p.ID_Referencia || `REF-${p.id}`,
            referencia: p.referencia || p.Referencia || `REF-${p.id}`,
            ID_Referencia: p.referencia || p.Referencia || `REF-${p.id}`,
            Nombre: p.nombre || '',
            Categoria: p.categoria || '',
            Descripcion: p.descripcion || '',
            Precio: parseFloat(p.precio) || 0,
            Stock: p.stock ?? 99,
            Imagen: p.imagen || p.imagenes || '',
            Etiqueta: p.etiqueta || '',
            Tallas: p.tallas || '',
            Colores: p.colores || '',
            stock_00: p.stock_00,
            stock_0: p.stock_0,
            stock_1: p.stock_1,
            stock_2: p.stock_2,
            stock_4: p.stock_4,
            stock_6: p.stock_6,
            stock_8: p.stock_8,
            stock_10: p.stock_10,
            stock_12: p.stock_12,
            Stock_00: p.stock_00,
            Stock_0: p.stock_0,
            Stock_1: p.stock_1,
            Stock_2: p.stock_2,
            Stock_4: p.stock_4,
            Stock_6: p.stock_6,
            Stock_8: p.stock_8,
            Stock_10: p.stock_10,
            Stock_12: p.stock_12,
            precio_00: p.precio_00 || 0,
            precio_0: p.precio_0 || 0,
            precio_1: p.precio_1 || 0,
            precio_2: p.precio_2 || 0,
            precio_4: p.precio_4 || 0,
            precio_6: p.precio_6 || 0,
            precio_8: p.precio_8 || 0,
            precio_10: p.precio_10 || 0,
            precio_12: p.precio_12 || 0,
            Precio_00: p.precio_00 || 0,
            Precio_0: p.precio_0 || 0,
            Precio_1: p.precio_1 || 0,
            Precio_2: p.precio_2 || 0,
            Precio_4: p.precio_4 || 0,
            Precio_6: p.precio_6 || 0,
            Precio_8: p.precio_8 || 0,
            Precio_10: p.precio_10 || 0,
            Precio_12: p.precio_12 || 0
        }));
    }

    function getStockByTalla(prod, talla) {
        if (!prod) return 99;
        if (!talla) {
            return parseStock(prod.Stock, 99);
        }
        const sanitized = String(talla).replace(/[^a-zA-Z0-9]/g, '_');
        const candidates = [
            `stock_${sanitized}`,
            `Stock_${sanitized}`,
            `stock_${sanitized.toLowerCase()}`
        ];
        const nums = String(talla).match(/\d+/g);
        if (nums) {
            const n = nums[nums.length - 1];
            const num = parseInt(n, 10);
            candidates.push(`stock_${n}`, `Stock_${n}`, `stock_${num}`, `Stock_${num}`);
        }
        for (const k of candidates) {
            if (prod[k] !== undefined && prod[k] !== null && prod[k] !== '') {
                const v = parseInt(prod[k], 10);
                if (Number.isFinite(v)) return v;
            }
        }
        return parseStock(prod.Stock, 99);
    }

    function getProductSizesInfo(prod) {
        const tallasRaw = prod?.Tallas || prod?.Talla || '';
        const tallas = tallasRaw.split(',').map(t => t.trim()).filter(Boolean);
        const stockGeneral = parseStock(prod?.Stock, 99);

        return tallas.map(talla => {
            const keySuffix = talla.replace(/[^a-zA-Z0-9]/g, '_');
            const rawPrecio = prod[`Precio_${keySuffix}`] || prod[`precio_${keySuffix}`];
            const originalPrice = rawPrecio ? cleanPrice(rawPrecio) : cleanPrice(prod.Precio);
            const finalPrice = rawPrecio ? getFinalPrice(prod, rawPrecio) : getFinalPrice(prod);
            const hasPerSizePrice = Boolean(rawPrecio && cleanPrice(rawPrecio) > 0);
            const sizeStock = getStockByTalla(prod, talla);
            const effectiveStock = stockGeneral === 0 ? 0 : sizeStock;

            return {
                talla,
                originalPrice,
                finalPrice,
                hasPerSizePrice,
                stock: effectiveStock
            };
        });
    }

    async function fetchFreshInventory() {
        try {
            const supabase = getSupabaseClient();
            if (!supabase) return null;

            const { data, error } = await supabase
                .from(CFG.PRODUCTOS_TABLE)
                .select('*');

            if (error) {
                console.warn('Error de Supabase:', error);
                return null;
            }

            if (data && data.length > 0) {
                const products = transformSupabaseData(data);
                saveInventoryCache(products);
                return products;
            }
        } catch (e) {
            console.warn('Error obteniendo inventario fresco:', e);
        }
        return null;
    }

    async function updateCacheInBackground() {
        const freshProducts = await fetchFreshInventory();
        if (freshProducts && freshProducts.length > 0) {
            const hasChanged = JSON.stringify(freshProducts) !== JSON.stringify(productos);
            if (hasChanged) {
                productos = freshProducts;
                populateSizeFilterOptions();
                renderCatalog();
                updateCartUI();
            }
        }
    }

    function scheduleCatalogRefresh() {
        if (catalogRefreshTimer !== null) {
            clearInterval(catalogRefreshTimer);
        }
        catalogRefreshTimer = setInterval(updateCacheInBackground, CACHE_DURATION);
    }

    // ==========================================
    // 3. Catalog Rendering, Search, Filters, Sort
    // ==========================================
    const productsGrid = document.getElementById('productsGrid');
    const catalogSearchInput = document.getElementById('catalogSearchInput');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    const catalogSizeFilter = document.getElementById('catalogSizeFilter');
    const catalogSortSelect = document.getElementById('catalogSortSelect');
    const filterPills = document.querySelectorAll('#categoryFilterPills .filter-pill');
    const categoryCards = document.querySelectorAll('.category-card');
    const viewAllProductsBtn = document.getElementById('viewAllProductsBtn');
    const resetCatalogFiltersBtn = document.getElementById('resetCatalogFiltersBtn');
    const catalogResultsCount = document.getElementById('catalogResultsCount');
    const catalogSectionTitle = document.getElementById('catalogSectionTitle');
    const catalogSectionSubtitle = document.getElementById('catalogSectionSubtitle');

    function createProductCard(prod) {
        const idRef = prod.Referencia || prod.ID_Referencia || '';
        const nombre = prod.Nombre || 'Prenda MumiNita';
        const categoria = prod.Categoria || 'Ropa Infantil';
        const imgRaw = prod.Imagen || prod.Imagen_URL || prod.Image;
        const imgUrl = formatDriveImage(imgRaw, 480);
        const imgZoomUrl = formatDriveImage(imgRaw, 900);
        const descripcionText = prod.Descripcion || prod.Descripción || '';

        const sizesInfo = getProductSizesInfo(prod);
        const tieneTallas = sizesInfo.length > 0;
        const stockGeneral = parseStock(prod.Stock, 99);
        const todasTallasAgotadas = tieneTallas && sizesInfo.every(s => s.stock === 0);
        const estaAgotado = stockGeneral === 0 || todasTallasAgotadas;
        const ultimasUnidades = !estaAgotado && stockGeneral > 0 && stockGeneral <= 3;

        const precioOriginal = cleanPrice(prod.Precio);
        const precioBase = getFinalPrice(prod);
        const tieneDescuento = precioBase < precioOriginal;

        // Badges
        const tag = (prod.Etiqueta || '').trim();
        const esNuevo = tag.toLowerCase() === 'nuevo';
        const esDescuento = /[0-9]/.test(tag);
        let badgeHTML = '';
        if (tag !== '' && (esNuevo || esDescuento)) {
            badgeHTML = `<span class="product-badge ${esDescuento ? 'sale' : ''}">${escapeHtml(tag)}</span>`;
        }

        let stockBadgeHTML = '';
        if (estaAgotado) {
            stockBadgeHTML = `<span class="stock-badge out-of-stock"><i class="fa-solid fa-xmark"></i> Agotado</span>`;
        } else if (ultimasUnidades) {
            stockBadgeHTML = `<span class="stock-badge low-stock"><i class="fa-solid fa-triangle-exclamation"></i> Últimas ${stockGeneral}</span>`;
        }

        let sizeChipsHTML = '';
        if (tieneTallas) {
            const chips = sizesInfo.map(s => {
                const disabled = s.stock === 0;
                const titleText = disabled ? `${s.talla} (Agotado)` : `Talla ${s.talla} • ${formatCOP(s.finalPrice)}`;
                return `<button type="button"
                    class="size-chip ${disabled ? 'out-of-stock' : ''}"
                    data-size="${escapeHtml(s.talla)}"
                    data-price="${s.finalPrice}"
                    data-old-price="${s.originalPrice}"
                    data-stock="${s.stock}"
                    title="${escapeHtml(titleText)}"
                    ${disabled ? 'disabled' : ''}>${escapeHtml(s.talla)}</button>`;
            }).join('');

            sizeChipsHTML = `
                <div class="size-chips-wrap">
                    <span class="size-chips-label">Tallas disponibles:</span>
                    <div class="size-chips">${chips}</div>
                </div>
            `;
        }

        const card = document.createElement('article');
        card.className = 'product-card' + (estaAgotado ? ' sold-out' : '');
        card.dataset.ref = idRef;

        card.innerHTML = `
            <div class="product-img-wrapper">
                <img src="${escapeHtml(imgUrl)}"
                     alt="${escapeHtml(nombre)}"
                     loading="lazy"
                     decoding="async">
                <div class="product-card-overlay-actions">
                    <button type="button" class="action-btn qv-trigger-btn" title="Vista rápida" aria-label="Vista rápida de ${escapeHtml(nombre)}">
                        <i class="fa-solid fa-eye"></i>
                    </button>
                    <button type="button" class="action-btn zoom-trigger-btn" title="Ampliar imagen" aria-label="Ampliar imagen de ${escapeHtml(nombre)}">
                        <i class="fa-solid fa-magnifying-glass-plus"></i>
                    </button>
                </div>
                ${badgeHTML}
                ${stockBadgeHTML}
            </div>
            <div class="product-info">
                <p class="product-category">${escapeHtml(categoria)} | Ref: ${escapeHtml(idRef)}</p>
                <h3 class="product-title">${escapeHtml(nombre)}</h3>
                ${descripcionText ? `<p class="product-description" title="${escapeHtml(descripcionText)}">${escapeHtml(descripcionText)}</p>` : ''}
                ${sizeChipsHTML}
                <div class="product-price-row">
                    <div class="price-container">
                        <span class="price-old" style="${tieneDescuento ? '' : 'display:none;'}">${formatCOP(precioOriginal)}</span>
                        <span class="price" data-base-price="${precioBase}" data-base-old-price="${precioOriginal}">${formatCOP(precioBase)}</span>
                    </div>
                    <button type="button" class="add-to-cart-btn ${estaAgotado ? 'disabled' : ''}"
                            data-id="${escapeHtml(idRef)}"
                            data-price="${precioBase}"
                            data-stock="${stockGeneral}"
                            ${estaAgotado ? 'disabled' : ''}>
                        <i class="fa-solid fa-plus"></i> ${estaAgotado ? 'Agotado' : 'Añadir'}
                    </button>
                </div>
            </div>
        `;

        const imgEl = card.querySelector('.product-img-wrapper img');
        imgEl?.addEventListener('error', function () {
            this.src = FALLBACK_IMG;
        });

        // Open Quick View on image, title or eye button
        imgEl?.addEventListener('click', () => openQuickView(prod, card.dataset.selectedSize || null));
        card.querySelector('.product-title')?.addEventListener('click', () => openQuickView(prod, card.dataset.selectedSize || null));
        card.querySelector('.qv-trigger-btn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            openQuickView(prod, card.dataset.selectedSize || null);
        });
        card.querySelector('.zoom-trigger-btn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            window.openLightbox(imgZoomUrl);
        });

        // Size Chips interaction
        const chips = card.querySelectorAll('.size-chip');
        const priceEl = card.querySelector('.price');
        const oldPriceEl = card.querySelector('.price-old');
        const addBtn = card.querySelector('.add-to-cart-btn');
        const sizeWrap = card.querySelector('.size-chips-wrap');

        chips.forEach(chip => {
            chip.addEventListener('click', () => {
                const isAlreadyActive = chip.classList.contains('active');
                chips.forEach(c => c.classList.remove('active'));

                if (isAlreadyActive) {
                    delete card.dataset.selectedSize;
                    if (priceEl) priceEl.textContent = formatCOP(precioBase);
                    if (oldPriceEl) {
                        oldPriceEl.textContent = formatCOP(precioOriginal);
                        oldPriceEl.style.display = tieneDescuento ? '' : 'none';
                    }
                    if (addBtn) {
                        addBtn.dataset.price = String(precioBase);
                        addBtn.dataset.stock = String(stockGeneral);
                    }
                } else {
                    chip.classList.add('active');
                    card.dataset.selectedSize = chip.dataset.size;
                    const chipPrice = parseFloat(chip.dataset.price) || precioBase;
                    const chipOldPrice = parseFloat(chip.dataset.oldPrice) || precioOriginal;

                    if (priceEl) priceEl.textContent = formatCOP(chipPrice);
                    if (oldPriceEl) {
                        oldPriceEl.textContent = formatCOP(chipOldPrice);
                        oldPriceEl.style.display = chipPrice < chipOldPrice ? '' : 'none';
                    }
                    if (addBtn) {
                        addBtn.dataset.price = String(chipPrice);
                        addBtn.dataset.stock = chip.dataset.stock;
                    }
                    if (sizeWrap) sizeWrap.style.outline = '';
                }
            });
        });

        // Pre-select size chip automatically when filtering by a specific size
        if (catalogState.size !== 'all') {
            const matchingChip = [...chips].find(
                c => !c.disabled && normalizeText(c.dataset.size) === normalizeText(catalogState.size)
            );
            matchingChip?.click();
        }

        // Add to cart button
        addBtn?.addEventListener('click', () => {
            if (estaAgotado) return;

            if (tieneTallas) {
                const selectedSize = card.dataset.selectedSize;
                if (!selectedSize) {
                    showToast('Por favor selecciona una talla', 'fa-solid fa-ruler-combined');
                    if (sizeWrap) {
                        sizeWrap.style.outline = '2px solid var(--primary-color)';
                        sizeWrap.style.borderRadius = '8px';
                        sizeWrap.style.padding = '4px';
                        setTimeout(() => {
                            sizeWrap.style.outline = '';
                            sizeWrap.style.padding = '';
                        }, 1500);
                    }
                    return;
                }
                const activeChip = card.querySelector('.size-chip.active');
                const price = parseFloat(activeChip?.dataset.price) || precioBase;
                const stock = parseStock(activeChip?.dataset.stock, stockGeneral);
                addToCart(prod, selectedSize, price, stock);
            } else {
                addToCart(prod, null, precioBase, stockGeneral);
            }
        });

        return card;
    }

    function populateSizeFilterOptions() {
        if (!catalogSizeFilter) return;
        const standardOrder = ['00', '0', '1', '2', '4', '6', '8', '10', '12'];
        const foundSizes = new Map();

        productos.forEach(prod => {
            getProductSizesInfo(prod).forEach(s => {
                if (s.stock > 0) {
                    const key = normalizeText(s.talla);
                    if (!foundSizes.has(key)) foundSizes.set(key, s.talla);
                }
            });
        });

        const sortedSizes = [...foundSizes.values()].sort((a, b) => {
            const idxA = standardOrder.indexOf(a.trim());
            const idxB = standardOrder.indexOf(b.trim());
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.localeCompare(b, 'es', { numeric: true });
        });

        const currentValue = catalogState.size;
        catalogSizeFilter.replaceChildren();

        const allOpt = document.createElement('option');
        allOpt.value = 'all';
        allOpt.textContent = 'Talla: Todas';
        catalogSizeFilter.appendChild(allOpt);

        sortedSizes.forEach(size => {
            const opt = document.createElement('option');
            opt.value = size;
            opt.textContent = `Talla ${size}`;
            catalogSizeFilter.appendChild(opt);
        });

        const hasCurrent = sortedSizes.some(s => normalizeText(s) === normalizeText(currentValue));
        catalogSizeFilter.value = hasCurrent ? sortedSizes.find(s => normalizeText(s) === normalizeText(currentValue)) : 'all';
        if (!hasCurrent) catalogState.size = 'all';
    }

    function getFilteredProducts() {
        let list = [...productos];
        const query = normalizeText(catalogState.search);
        const hasSizeFilter = catalogState.size !== 'all';

        // 1. Category / Featured filter (when searching or filtering by size from "destacados", search entire catalog)
        if ((query || hasSizeFilter) && catalogState.filter === 'destacados') {
            // Search across all products so users always find available matches
        } else if (catalogState.filter === 'destacados') {
            let destacados = list.filter(p => {
                const tag = normalizeText(p.Etiqueta || '');
                const cat = normalizeText(p.Categoria || '');
                return tag === 'destacados' || cat === 'destacados';
            });
            if (destacados.length === 0 && list.length > 0) {
                destacados = list.slice(0, 4);
            }
            list = destacados;
        } else if (catalogState.filter !== 'all') {
            const targetCat = normalizeText(catalogState.filter);
            list = list.filter(p => normalizeText(p.Categoria) === targetCat);
        }

        // 2. Size availability filter
        if (hasSizeFilter) {
            const targetSize = normalizeText(catalogState.size);
            list = list.filter(p =>
                getProductSizesInfo(p).some(s => normalizeText(s.talla) === targetSize && s.stock > 0)
            );
        }

        // 3. Search filter
        if (query) {
            list = list.filter(p => {
                const haystack = normalizeText(
                    `${p.Nombre || ''} ${p.Referencia || ''} ${p.Categoria || ''} ${p.Descripcion || ''} ${p.Tallas || ''}`
                );
                return haystack.includes(query);
            });
        }

        // 4. Sort
        if (catalogState.sort === 'price-asc') {
            list.sort((a, b) => getFinalPrice(a) - getFinalPrice(b));
        } else if (catalogState.sort === 'price-desc') {
            list.sort((a, b) => getFinalPrice(b) - getFinalPrice(a));
        } else if (catalogState.sort === 'discount') {
            list.sort((a, b) => getDiscountPercent(b) - getDiscountPercent(a));
        }

        return list;
    }

    function updateCatalogHeaderUI(count) {
        const query = catalogState.search.trim();
        const hasSizeFilter = catalogState.size !== 'all';
        const isDefault = catalogState.filter === 'destacados' && !hasSizeFilter && !query && catalogState.sort === 'featured';

        if (catalogSectionTitle && catalogSectionSubtitle) {
            const sizeSuffix = hasSizeFilter ? ` • Talla ${catalogState.size} disponible` : '';
            if (query) {
                catalogSectionTitle.textContent = `Resultados para "${query}"`;
                catalogSectionSubtitle.textContent = `Buscando en el catálogo disponible de MumiNita${sizeSuffix}.`;
            } else if (catalogState.filter === 'all' || (hasSizeFilter && catalogState.filter === 'destacados')) {
                catalogSectionTitle.textContent = hasSizeFilter ? `Prendas en Talla ${catalogState.size}` : 'Catálogo Completo';
                catalogSectionSubtitle.textContent = hasSizeFilter
                    ? `Mostrando prendas con inventario disponible en talla ${catalogState.size}.`
                    : 'Explora todas nuestras prendas disponibles esta temporada.';
            } else if (catalogState.filter === 'destacados') {
                catalogSectionTitle.textContent = 'Productos Destacados';
                catalogSectionSubtitle.textContent = 'Las prendas favoritas de esta temporada.';
            } else {
                const labelMap = { Bebes: 'Bebés' };
                const label = labelMap[catalogState.filter] || catalogState.filter;
                catalogSectionTitle.textContent = `Colección: ${label}`;
                catalogSectionSubtitle.textContent = `Prendas seleccionadas en la categoría ${label}${sizeSuffix}.`;
            }
        }

        if (catalogResultsCount) {
            catalogResultsCount.textContent = count === 1
                ? 'Mostrando 1 prenda'
                : `Mostrando ${count} prendas`;
        }

        if (resetCatalogFiltersBtn) {
            resetCatalogFiltersBtn.style.display = isDefault ? 'none' : 'inline-flex';
        }

        filterPills.forEach(pill => {
            pill.classList.toggle('active', normalizeText(pill.dataset.filter) === normalizeText(catalogState.filter));
        });

        categoryCards.forEach(card => {
            card.classList.toggle(
                'active-category',
                catalogState.filter !== 'destacados' &&
                catalogState.filter !== 'all' &&
                normalizeText(card.dataset.category) === normalizeText(catalogState.filter)
            );
        });
    }

    function renderCatalog() {
        if (!productsGrid) return;
        const filtered = getFilteredProducts();
        updateCatalogHeaderUI(filtered.length);
        productsGrid.innerHTML = '';

        if (filtered.length === 0) {
            productsGrid.innerHTML = `
                <div class="empty-catalog-state">
                    <i class="fa-solid fa-shirt"></i>
                    <h3>No encontramos prendas con ese filtro</h3>
                    <p style="margin: 0.5rem 0 1.25rem; color: var(--text-muted);">
                        Prueba con otra búsqueda, cambia de categoría o solicita un diseño personalizado.
                    </p>
                    <button type="button" class="btn btn-primary" id="emptyResetBtn">
                        Ver todo el catálogo
                    </button>
                </div>
            `;
            document.getElementById('emptyResetBtn')?.addEventListener('click', () => {
                catalogState.filter = 'all';
                catalogState.size = 'all';
                catalogState.search = '';
                if (catalogSearchInput) catalogSearchInput.value = '';
                if (clearSearchBtn) clearSearchBtn.style.display = 'none';
                if (catalogSizeFilter) catalogSizeFilter.value = 'all';
                renderCatalog();
            });
            return;
        }

        const fragment = document.createDocumentFragment();
        filtered.forEach(prod => fragment.appendChild(createProductCard(prod)));
        productsGrid.appendChild(fragment);
    }

    // Catalog Toolbar Listeners
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            catalogState.filter = pill.dataset.filter || 'all';
            renderCatalog();
        });
    });

    function selectCategoryFromCard(cat) {
        catalogState.filter = cat;
        catalogState.size = 'all';
        catalogState.search = '';
        if (catalogSearchInput) catalogSearchInput.value = '';
        if (clearSearchBtn) clearSearchBtn.style.display = 'none';
        if (catalogSizeFilter) catalogSizeFilter.value = 'all';
        renderCatalog();
        smoothScrollToElement(document.getElementById('destacados'));
    }

    categoryCards.forEach(card => {
        card.addEventListener('click', () => selectCategoryFromCard(card.dataset.category));
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectCategoryFromCard(card.dataset.category);
            }
        });
    });

    viewAllProductsBtn?.addEventListener('click', () => {
        catalogState.filter = 'all';
        catalogState.size = 'all';
        catalogState.search = '';
        if (catalogSearchInput) catalogSearchInput.value = '';
        if (clearSearchBtn) clearSearchBtn.style.display = 'none';
        if (catalogSizeFilter) catalogSizeFilter.value = 'all';
        renderCatalog();
    });

    resetCatalogFiltersBtn?.addEventListener('click', () => {
        catalogState.filter = 'destacados';
        catalogState.size = 'all';
        catalogState.search = '';
        catalogState.sort = 'featured';
        if (catalogSearchInput) catalogSearchInput.value = '';
        if (clearSearchBtn) clearSearchBtn.style.display = 'none';
        if (catalogSizeFilter) catalogSizeFilter.value = 'all';
        if (catalogSortSelect) catalogSortSelect.value = 'featured';
        renderCatalog();
    });

    catalogSizeFilter?.addEventListener('change', (e) => {
        catalogState.size = e.target.value || 'all';
        renderCatalog();
    });

    catalogSearchInput?.addEventListener('input', (e) => {
        catalogState.search = e.target.value;
        if (clearSearchBtn) {
            clearSearchBtn.style.display = catalogState.search ? 'flex' : 'none';
        }
        renderCatalog();
    });

    clearSearchBtn?.addEventListener('click', () => {
        catalogState.search = '';
        if (catalogSearchInput) {
            catalogSearchInput.value = '';
            catalogSearchInput.focus();
        }
        clearSearchBtn.style.display = 'none';
        renderCatalog();
    });

    catalogSortSelect?.addEventListener('change', (e) => {
        catalogState.sort = e.target.value;
        renderCatalog();
    });

    // ==========================================
    // 4. Quick View Product Modal
    // ==========================================
    const quickViewModal = document.getElementById('quickViewModal');
    const closeQuickViewModal = document.getElementById('closeQuickViewModal');
    const qvImg = document.getElementById('qvImg');
    const qvZoomBtn = document.getElementById('qvZoomBtn');
    const qvBadges = document.getElementById('qvBadges');
    const qvMeta = document.getElementById('qvMeta');
    const qvTitle = document.getElementById('qvTitle');
    const qvPriceOld = document.getElementById('qvPriceOld');
    const qvPrice = document.getElementById('qvPrice');
    const qvDescription = document.getElementById('qvDescription');
    const qvSizeSection = document.getElementById('qvSizeSection');
    const qvSizeChips = document.getElementById('qvSizeChips');
    const qvStockStatus = document.getElementById('qvStockStatus');
    const qvAddToCartBtn = document.getElementById('qvAddToCartBtn');

    let qvCurrentProduct = null;
    let qvSelectedSize = null;

    function updateQuickViewStockText(stock, isSoldOut) {
        if (!qvStockStatus) return;
        qvStockStatus.className = 'qv-stock-status';
        if (isSoldOut || stock === 0) {
            qvStockStatus.classList.add('out');
            qvStockStatus.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Agotado por el momento';
        } else if (stock <= 3) {
            qvStockStatus.classList.add('low');
            qvStockStatus.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ¡Últimas ${stock} unidades disponibles!`;
        } else {
            qvStockStatus.innerHTML = '<i class="fa-solid fa-circle-check"></i> Disponible para envío o recogida';
        }
    }

    function openQuickView(prod, preselectedSize = null) {
        if (!quickViewModal || !prod) return;
        qvCurrentProduct = prod;
        qvSelectedSize = preselectedSize;

        const idRef = prod.Referencia || prod.ID_Referencia || '';
        const imgUrl = formatDriveImage(prod.Imagen || prod.Imagen_URL || prod.Image, 900);
        const sizesInfo = getProductSizesInfo(prod);
        const tieneTallas = sizesInfo.length > 0;
        const stockGeneral = parseStock(prod.Stock, 99);
        const todasAgotadas = tieneTallas && sizesInfo.every(s => s.stock === 0);
        const estaAgotado = stockGeneral === 0 || todasAgotadas;

        const precioOriginal = cleanPrice(prod.Precio);
        const precioBase = getFinalPrice(prod);

        if (qvImg) {
            qvImg.src = imgUrl;
            qvImg.alt = prod.Nombre || 'Producto';
            qvImg.onerror = function () { this.src = FALLBACK_IMG; };
        }

        if (qvBadges) {
            const tag = (prod.Etiqueta || '').trim();
            const esNuevo = tag.toLowerCase() === 'nuevo';
            const esDescuento = /[0-9]/.test(tag);
            qvBadges.innerHTML = (tag && (esNuevo || esDescuento))
                ? `<span class="product-badge ${esDescuento ? 'sale' : ''}" style="position:static;">${escapeHtml(tag)}</span>`
                : '';
        }

        if (qvMeta) qvMeta.textContent = `${prod.Categoria || 'Ropa Infantil'} | Ref: ${idRef}`;
        if (qvTitle) qvTitle.textContent = prod.Nombre || 'Prenda MumiNita';
        if (qvDescription) {
            qvDescription.textContent = prod.Descripcion || prod.Descripción || 'Prenda confeccionada con materiales suaves y acabados artesanales de MumiNita.';
        }

        const setQvPrice = (finalP, oldP) => {
            if (qvPrice) qvPrice.textContent = formatCOP(finalP);
            if (qvPriceOld) {
                qvPriceOld.textContent = formatCOP(oldP);
                qvPriceOld.style.display = finalP < oldP ? 'inline' : 'none';
            }
        };

        setQvPrice(precioBase, precioOriginal);
        updateQuickViewStockText(stockGeneral, estaAgotado);

        if (qvSizeSection && qvSizeChips) {
            if (tieneTallas) {
                qvSizeSection.style.display = 'block';
                qvSizeChips.replaceChildren();
                sizesInfo.forEach(s => {
                    const chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = 'size-chip' + (s.stock === 0 ? ' out-of-stock' : '') + (qvSelectedSize === s.talla && s.stock > 0 ? ' active' : '');
                    chip.textContent = s.talla;
                    chip.disabled = s.stock === 0;
                    if (qvSelectedSize === s.talla && s.stock > 0) {
                        setQvPrice(s.finalPrice, s.originalPrice);
                        updateQuickViewStockText(s.stock, false);
                    }
                    chip.addEventListener('click', () => {
                        qvSizeChips.querySelectorAll('.size-chip').forEach(c => c.classList.remove('active'));
                        chip.classList.add('active');
                        qvSelectedSize = s.talla;
                        setQvPrice(s.finalPrice, s.originalPrice);
                        updateQuickViewStockText(s.stock, s.stock === 0);
                    });
                    qvSizeChips.appendChild(chip);
                });
            } else {
                qvSizeSection.style.display = 'none';
                qvSizeChips.replaceChildren();
            }
        }

        if (qvAddToCartBtn) {
            qvAddToCartBtn.disabled = estaAgotado;
            qvAddToCartBtn.innerHTML = estaAgotado
                ? '<i class="fa-solid fa-xmark"></i> Agotado'
                : '<i class="fa-solid fa-basket-shopping"></i> Añadir al carrito';
        }

        openModal(quickViewModal);
    }

    closeQuickViewModal?.addEventListener('click', () => closeModal(quickViewModal));
    quickViewModal?.addEventListener('click', (e) => {
        if (e.target === quickViewModal) closeModal(quickViewModal);
    });
    qvZoomBtn?.addEventListener('click', () => {
        if (qvImg?.src) window.openLightbox(qvImg.src);
    });
    document.getElementById('qvSizeGuideLink')?.addEventListener('click', () => openModal(sizeGuideModal));

    qvAddToCartBtn?.addEventListener('click', () => {
        if (!qvCurrentProduct) return;
        const sizesInfo = getProductSizesInfo(qvCurrentProduct);
        if (sizesInfo.length > 0) {
            if (!qvSelectedSize) {
                showToast('Por favor selecciona una talla', 'fa-solid fa-ruler-combined');
                return;
            }
            const info = sizesInfo.find(s => s.talla === qvSelectedSize);
            if (!info || info.stock === 0) {
                showToast('Esta talla está agotada', 'fa-solid fa-circle-xmark');
                return;
            }
            addToCart(qvCurrentProduct, info.talla, info.finalPrice, info.stock);
        } else {
            addToCart(qvCurrentProduct, null, getFinalPrice(qvCurrentProduct), parseStock(qvCurrentProduct.Stock, 99));
        }
        closeModal(quickViewModal);
    });

    // ==========================================
    // 5. Shopping Cart & Checkout
    // ==========================================
    const cartBtn = document.getElementById('cartBtn');
    const cartOverlay = document.getElementById('cartOverlay');
    const cartSidebar = document.getElementById('cartSidebar');
    const closeCartBtn = document.getElementById('closeCartBtn');
    const cartItemsContainer = document.getElementById('cartItems');
    const cartTotalElement = document.getElementById('cartTotal');
    const cartCountElement = document.querySelector('.cart-count');
    const checkoutBtn = document.getElementById('checkoutBtn');
    const cartStepBadge = document.getElementById('cartStepBadge');
    const cartSidebarTitle = document.getElementById('cartSidebarTitle');

    const clearCartBtn = document.getElementById('clearCartBtn');
    const clearCartConfirm = document.getElementById('clearCartConfirm');
    const confirmClearCartBtn = document.getElementById('confirmClearCartBtn');
    const cancelClearCartBtn = document.getElementById('cancelClearCartBtn');

    const customerFormContainer = document.getElementById('customerFormContainer');
    const customerForm = document.getElementById('customerForm');
    const cartFooter = document.getElementById('cartFooter');
    const backToCartBtn = document.getElementById('backToCartBtn');
    const confirmCheckoutBtn = document.getElementById('confirmCheckoutBtn');
    const formError = document.getElementById('formError');
    const authDataCheck = document.getElementById('authDataCheck');
    const checkoutStockWarning = document.getElementById('checkoutStockWarning');
    const checkoutStockWarningText = document.getElementById('checkoutStockWarningText');
    const proceedStockWarningBtn = document.getElementById('proceedStockWarningBtn');
    const cancelStockWarningBtn = document.getElementById('cancelStockWarningBtn');

    let customerData = {
        nombre: '',
        tipoId: '',
        numeroId: '',
        email: ''
    };

    function showCartItemsStep() {
        if (customerFormContainer) customerFormContainer.style.display = 'none';
        if (cartItemsContainer) cartItemsContainer.style.display = 'block';
        if (cartFooter) cartFooter.style.display = 'block';
        if (cartSidebarTitle) cartSidebarTitle.textContent = 'Tu Carrito';
        if (cartStepBadge) cartStepBadge.textContent = 'Paso 1 de 2 • Tu selección';
        if (checkoutStockWarning) checkoutStockWarning.style.display = 'none';
        if (clearCartConfirm) clearCartConfirm.style.display = 'none';
        pendingStockWarningAction = null;
    }

    function showCustomerFormStep() {
        if (cartItemsContainer) cartItemsContainer.style.display = 'none';
        if (cartFooter) cartFooter.style.display = 'none';
        if (clearCartConfirm) clearCartConfirm.style.display = 'none';
        if (customerFormContainer) customerFormContainer.style.display = 'block';
        if (cartSidebarTitle) cartSidebarTitle.textContent = 'Finalizar Pedido';
        if (cartStepBadge) cartStepBadge.textContent = 'Paso 2 de 2 • Tus datos';

        // Pre-fill saved profile for repeat customers
        const savedProfile = getCustomerProfile();
        if (savedProfile) {
            const nameInp = document.getElementById('customerName');
            const typeInp = document.getElementById('idType');
            const numInp = document.getElementById('idNumber');
            const emailInp = document.getElementById('customerEmail');
            if (nameInp && !nameInp.value && savedProfile.nombre) nameInp.value = savedProfile.nombre;
            if (typeInp && !typeInp.value && savedProfile.tipoId) typeInp.value = savedProfile.tipoId;
            if (numInp && !numInp.value && savedProfile.numeroId) numInp.value = savedProfile.numeroId;
            if (emailInp && !emailInp.value && savedProfile.email) emailInp.value = savedProfile.email;
        }
    }

    function closeSidebar() {
        cartSidebar?.classList.remove('active');
        cartOverlay?.classList.remove('active');
        showCartItemsStep();
        syncBodyScrollLock();
    }

    cartBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        showCartItemsStep();
        cartSidebar?.classList.add('active');
        cartOverlay?.classList.add('active');
        syncBodyScrollLock();
    });

    closeCartBtn?.addEventListener('click', closeSidebar);
    cartOverlay?.addEventListener('click', closeSidebar);

    function addToCart(product, size = null, precioUnitario = null, stockTalla = null) {
        const idRef = product.Referencia || product.ID_Referencia;
        const stock = stockTalla !== null ? parseStock(stockTalla, 99) : parseStock(product.Stock, 99);
        const precioBase = precioUnitario !== null ? precioUnitario : (getFinalPrice(product) || cleanPrice(product.Precio));
        const exist = cart.find(item => (item.Referencia || item.ID_Referencia) == idRef && item.talla === size);

        if (stock === 0) {
            showToast('Producto agotado', 'fa-solid fa-circle-xmark');
            return;
        }

        if (exist) {
            if (exist.cantidad >= stock) {
                showToast('No hay más unidades disponibles de esta talla', 'fa-solid fa-circle-xmark');
                return;
            }
            exist.cantidad++;
        } else {
            cart.push({ ...product, cantidad: 1, talla: size, precioUnitario: precioBase, Stock: stock });
        }
        saveCartToStorage();
        updateCartUI();
        showToast('¡Añadido al carrito!');

        if (cartCountElement) {
            cartCountElement.style.transform = 'scale(1.4)';
            setTimeout(() => { cartCountElement.style.transform = 'scale(1)'; }, 280);
        }
    }

    function updateCartUI() {
        if (!cartItemsContainer) return;
        cartItemsContainer.replaceChildren();
        let totalItems = 0;
        let totalPrice = 0;

        if (cart.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'empty-cart-msg';
            empty.textContent = 'Tu carrito está vacío. ¡Anímate a elegir algo hermoso!';
            cartItemsContainer.appendChild(empty);
        } else {
            cart.forEach(item => {
                const idRef = item.Referencia || item.ID_Referencia;
                const imgRaw = item.Imagen || item.Imagen_URL || item.Image;
                const imgUrl = formatDriveImage(imgRaw, 180);
                const precioUnidad = item.precioUnitario || getFinalPrice(item);

                totalItems += item.cantidad;
                totalPrice += precioUnidad * item.cantidad;

                const row = document.createElement('div');
                row.className = 'cart-item';

                const img = document.createElement('img');
                img.className = 'cart-item-img';
                img.src = imgUrl;
                img.alt = item.Nombre || '';
                img.onerror = function () {
                    this.src = 'https://placehold.co/100x100/f3f3f3/a1a1a1?text=N/A';
                };

                const details = document.createElement('div');
                details.className = 'cart-item-details';

                const title = document.createElement('h4');
                title.className = 'cart-item-title';
                title.textContent = item.Nombre || '';
                details.appendChild(title);

                if (item.talla) {
                    const sizeRow = document.createElement('div');
                    sizeRow.className = 'cart-item-size';
                    const ic = document.createElement('i');
                    ic.className = 'fa-solid fa-ruler-combined';
                    sizeRow.appendChild(ic);
                    sizeRow.appendChild(document.createTextNode(` Talla: ${item.talla}`));
                    details.appendChild(sizeRow);
                }

                const priceEl = document.createElement('div');
                priceEl.className = 'cart-item-price';
                priceEl.textContent = formatCOP(precioUnidad);
                details.appendChild(priceEl);

                const controls = document.createElement('div');
                controls.className = 'cart-item-controls';

                const minusBtn = document.createElement('button');
                minusBtn.type = 'button';
                minusBtn.className = 'qty-btn';
                minusBtn.textContent = '-';
                minusBtn.ariaLabel = 'Disminuir cantidad';
                minusBtn.addEventListener('click', () => window.updateQty(idRef, -1, item.talla ?? null));

                const qtySpan = document.createElement('span');
                qtySpan.className = 'item-qty';
                qtySpan.textContent = String(item.cantidad);

                const productMaster = productos.find(p => (p.Referencia || p.ID_Referencia) == idRef) || item;
                const stockMax = getStockByTalla(productMaster, item.talla);

                const plusBtn = document.createElement('button');
                plusBtn.type = 'button';
                plusBtn.className = 'qty-btn';
                plusBtn.textContent = '+';
                plusBtn.ariaLabel = 'Aumentar cantidad';
                if (item.cantidad >= stockMax) {
                    plusBtn.disabled = true;
                    plusBtn.style.opacity = '0.5';
                    plusBtn.style.cursor = 'not-allowed';
                }
                plusBtn.addEventListener('click', () => window.updateQty(idRef, 1, item.talla ?? null));

                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'remove-item';
                removeBtn.title = 'Eliminar';
                removeBtn.ariaLabel = 'Eliminar producto';
                removeBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
                removeBtn.addEventListener('click', () => window.removeFromCart(idRef, item.talla ?? null));

                controls.append(minusBtn, qtySpan, plusBtn, removeBtn);
                details.appendChild(controls);

                row.appendChild(img);
                row.appendChild(details);
                cartItemsContainer.appendChild(row);
            });
        }

        if (cartCountElement) cartCountElement.textContent = String(totalItems);
        if (cartTotalElement) cartTotalElement.textContent = formatCOP(totalPrice);
    }

    window.updateQty = (id, change, size = null) => {
        const item = cart.find(i => (i.Referencia || i.ID_Referencia) == id && i.talla === size);
        if (!item) return;

        const productMaster = productos.find(p => (p.Referencia || p.ID_Referencia) == id) || item;
        const stockMax = getStockByTalla(productMaster, size);

        if (change > 0 && item.cantidad >= stockMax) {
            showToast(`Lo sentimos, solo hay ${stockMax} unidades disponibles.`, 'fa-solid fa-circle-xmark');
            return;
        }
        item.cantidad += change;
        if (item.cantidad <= 0) {
            cart = cart.filter(i => !((i.Referencia || i.ID_Referencia) == id && i.talla === size));
        }
        saveCartToStorage();
        updateCartUI();
    };

    window.removeFromCart = (id, size = null) => {
        cart = cart.filter(i => !((i.Referencia || i.ID_Referencia) == id && i.talla === size));
        saveCartToStorage();
        updateCartUI();
    };

    clearCartBtn?.addEventListener('click', () => {
        if (cart.length === 0) {
            showToast('Tu carrito ya está vacío', 'fa-solid fa-basket-shopping');
            return;
        }
        if (clearCartConfirm) {
            clearCartConfirm.style.display = clearCartConfirm.style.display === 'none' ? 'flex' : 'none';
        }
    });

    confirmClearCartBtn?.addEventListener('click', () => {
        cart = [];
        saveCartToStorage();
        updateCartUI();
        if (clearCartConfirm) clearCartConfirm.style.display = 'none';
        showToast('Carrito vaciado', 'fa-solid fa-trash-can');
    });

    cancelClearCartBtn?.addEventListener('click', () => {
        if (clearCartConfirm) clearCartConfirm.style.display = 'none';
    });

    function saveCartToStorage() {
        try {
            localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
        } catch {
            // Ignore storage errors
        }
    }

    function loadCartFromStorage() {
        try {
            const saved = localStorage.getItem(STORAGE_KEYS.CART);
            if (saved) {
                cart = JSON.parse(saved);
                updateCartUI();
            }
        } catch {
            cart = [];
        }
    }

    checkoutBtn?.addEventListener('click', () => {
        if (cart.length === 0) {
            showToast('Agrega productos al carrito primero', 'fa-solid fa-basket-shopping');
            return;
        }
        showCustomerFormStep();
        setTimeout(() => {
            document.getElementById('customerName')?.focus();
        }, 100);
    });

    backToCartBtn?.addEventListener('click', showCartItemsStep);

    function updateConfirmButtonState() {
        if (confirmCheckoutBtn) {
            confirmCheckoutBtn.disabled = !authDataCheck?.checked;
        }
    }

    authDataCheck?.addEventListener('change', updateConfirmButtonState);

    proceedStockWarningBtn?.addEventListener('click', () => {
        if (typeof pendingStockWarningAction === 'function') {
            const fn = pendingStockWarningAction;
            pendingStockWarningAction = null;
            if (checkoutStockWarning) checkoutStockWarning.style.display = 'none';
            fn();
        }
    });

    cancelStockWarningBtn?.addEventListener('click', () => {
        pendingStockWarningAction = null;
        showCartItemsStep();
    });

    function finalizeWhatsAppCheckout() {
        let total = 0;
        let mensaje = 'Hola MumiNita 🤗, quiero pedir:\n\n';

        cart.forEach(item => {
            const precioUnidad = item.precioUnitario || getFinalPrice(item);
            const sum = precioUnidad * item.cantidad;
            total += sum;
            const idRef = item.Referencia || item.ID_Referencia;
            const sizeInfo = item.talla ? ` - Talla: ${item.talla}` : '';
            mensaje += `👉 ${item.cantidad}x ${item.Nombre} (Ref: ${idRef}${sizeInfo}) - ${formatCOP(precioUnidad)}\n`;
        });

        mensaje += `\n*Total estimado: ${formatCOP(total)}*\n\n`;
        mensaje += `*📋 DATOS DEL CLIENTE:*\n`;
        mensaje += `• Nombre: ${customerData.nombre}\n`;
        mensaje += `• Identificación: ${customerData.tipoId} ${customerData.numeroId}\n`;
        if (customerData.email) mensaje += `• Email: ${customerData.email}\n`;
        mensaje += `\n✅ *Autorizo y Acepto:* Autorizo el tratamiento de mis datos personales y he leído y acepto la Política de Tratamiento de Datos.\n`;
        mensaje += '\nPor favor confírmame disponibilidad.';

        const url = `https://wa.me/${CFG.WHATSAPP_NUMBER}?text=${encodeURIComponent(mensaje)}`;
        window.open(url, '_blank', 'noopener');

        closeSidebar();
        customerForm?.reset();
        updateConfirmButtonState();

        cart = [];
        saveCartToStorage();
        updateCartUI();
        showToast('Pedido listo en WhatsApp. Te responderemos pronto.', 'fa-brands fa-whatsapp');
    }

    customerForm?.addEventListener('submit', async (e) => {
        e.preventDefault();

        const nombre = document.getElementById('customerName').value.trim();
        const tipoId = document.getElementById('idType').value;
        const numeroId = document.getElementById('idNumber').value.trim();
        const email = document.getElementById('customerEmail').value.trim();

        if (!nombre || !tipoId || !numeroId) {
            if (formError) {
                formError.textContent = 'Por favor completa todos los campos requeridos.';
                formError.style.display = 'block';
            }
            return;
        }

        if (formError) formError.style.display = 'none';

        customerData = {
            nombre,
            tipoId,
            numeroId,
            email,
            autorizado: true,
            fechaAutorizacion: new Date().toISOString()
        };

        saveCustomerProfile({ nombre, tipoId, numeroId, email });

        const originalText = confirmCheckoutBtn.innerHTML;
        confirmCheckoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando pedido...';
        confirmCheckoutBtn.disabled = true;

        try {
            await saveLegalConsent(customerData);

            let freshInventory = null;
            try {
                freshInventory = await fetchFreshInventory();
            } catch (err) {
                console.warn('No se pudo verificar inventario en línea:', err);
            }

            const productosNoDisponibles = [];
            if (freshInventory && freshInventory.length > 0) {
                cart.forEach(item => {
                    const idRef = item.Referencia || item.ID_Referencia;
                    const productoFresco = freshInventory.find(p => (p.Referencia || p.ID_Referencia) == idRef);
                    if (!productoFresco) return;
                    const avail = getStockByTalla(productoFresco, item.talla);
                    if (avail === 0) {
                        productosNoDisponibles.push(
                            `${item.Nombre}${item.talla ? ` (Talla ${item.talla})` : ''}: agotado`
                        );
                    } else if (item.cantidad > avail) {
                        productosNoDisponibles.push(
                            `${item.Nombre}: pediste ${item.cantidad}, hay ${avail} disponible(s)`
                        );
                    }
                });
            }

            if (productosNoDisponibles.length > 0 && checkoutStockWarning && checkoutStockWarningText) {
                checkoutStockWarningText.textContent = `⚠️ Novedad en inventario: ${productosNoDisponibles.join(' • ')}. ¿Deseas enviar el pedido de todas formas para confirmar en tienda?`;
                checkoutStockWarning.style.display = 'flex';
                pendingStockWarningAction = finalizeWhatsAppCheckout;
                return;
            }

            finalizeWhatsAppCheckout();
        } catch (error) {
            console.error('Checkout:', error);
            showToast('No se pudo preparar el pedido. Intenta de nuevo.', 'fa-solid fa-circle-xmark');
        } finally {
            confirmCheckoutBtn.innerHTML = originalText;
            updateConfirmButtonState();
        }
    });

    async function saveLegalConsent(data) {
        try {
            const response = await fetch(
                `${CFG.SUPABASE_URL}/rest/v1/auditoria_legal_datos`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        apikey: CFG.SUPABASE_ANON_KEY,
                        Authorization: `Bearer ${CFG.SUPABASE_ANON_KEY}`,
                        Prefer: 'return=minimal'
                    },
                    body: JSON.stringify({
                        nombre: data.nombre,
                        identificacion: data.numeroId || 'N/A',
                        tipo_id: data.tipoId || 'N/A',
                        email: data.email && data.email !== 'N/A' ? data.email : null,
                        fecha_autorizacion: data.fechaAutorizacion || new Date().toISOString(),
                        politica_version: '1.0'
                    })
                }
            );
            if (!response.ok) {
                console.warn('Error guardando consentimiento legal:', await response.text());
            }
        } catch (err) {
            console.warn('Error de red al guardar consentimiento:', err.message);
        }
    }

    // ==========================================
    // 6. Lightbox & Escape Key Handling
    // ==========================================
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCloseBtn = document.getElementById('lightboxCloseBtn');

    window.openLightbox = (src) => {
        if (lightbox && lightboxImg) {
            lightboxImg.src = src;
            lightbox.style.display = 'block';
            syncBodyScrollLock();
        }
    };

    window.closeLightbox = () => {
        if (lightbox) {
            lightbox.style.display = 'none';
            syncBodyScrollLock();
        }
    };

    lightbox?.addEventListener('click', (e) => {
        if (e.target === lightbox || e.target === lightboxCloseBtn) {
            window.closeLightbox();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;

        if (lightbox?.style.display === 'block') {
            window.closeLightbox();
            return;
        }
        const activeModals = document.querySelectorAll('.modal.active');
        if (activeModals.length > 0) {
            closeModal(activeModals[activeModals.length - 1]);
            return;
        }
        if (cartSidebar?.classList.contains('active')) {
            closeSidebar();
            return;
        }
        if (mobileMenu?.classList.contains('active')) {
            closeMobileMenu();
        }
    });

    // ==========================================
    // 7. Init Catalog
    // ==========================================
    async function initCatalog() {
        initScrollReveal();
        loadCartFromStorage();

        const cachedData = getInventoryCache();
        if (cachedData && cachedData.products && cachedData.products.length > 0) {
            productos = cachedData.products;
            populateSizeFilterOptions();
            renderCatalog();
            scheduleCatalogRefresh();

            if (!cachedData.isFresh) {
                updateCacheInBackground().catch(e => console.warn('Error actualizando caché:', e));
            }
            return;
        }

        try {
            const data = await fetchFreshInventory();
            if (data && data.length > 0) {
                productos = data;
                saveInventoryCache(productos);
                scheduleCatalogRefresh();
                populateSizeFilterOptions();
                renderCatalog();
            } else {
                throw new Error('No se encontraron productos en Supabase.');
            }
        } catch (err) {
            console.error('Error cargando catálogo:', err);
            if (catalogResultsCount) catalogResultsCount.textContent = 'Sin conexión al inventario';
            if (productsGrid) {
                productsGrid.innerHTML = `
                    <div class="empty-catalog-state">
                        <i class="fa-solid fa-circle-exclamation" style="color: var(--error-color);"></i>
                        <h3>No se pudo cargar el inventario en línea</h3>
                        <p style="margin: 0.5rem 0 1.25rem; color: var(--text-muted);">
                            Verifica tu conexión a internet o intenta recargar el catálogo.
                        </p>
                        <button type="button" id="retryCatalogBtn" class="btn btn-primary">Reintentar carga</button>
                    </div>
                `;
                document.getElementById('retryCatalogBtn')?.addEventListener('click', () => location.reload());
            }
        }
    }

    initCatalog();
});
