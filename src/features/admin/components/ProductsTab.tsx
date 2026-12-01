import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, limit } from 'firebase/firestore';
import { ProductFormModal } from './ProductFormModal';
import { auth, db } from '../../../services/firebase';
import { Category, Product } from '../../../types';
import { CATEGORIES, PRODUCTS } from '../../../constants/data';
import { Plus, Edit2, Trash2, Search, Image as ImageIcon, Database, PackageX, RefreshCw, Package } from 'lucide-react';
import { useToast } from '../../core/contexts/ToastContext';
import { useConfirm } from '../../core/contexts/ConfirmContext';
import { resolveProductImage } from '../../../utils/imageUtils';
import { InstaBlueTickIcon } from '../../core/components/SocialIcons';
import { adminSaveDoc, adminFetchCollection } from '../../../utils/adminAuth';

const ProductRow = React.memo(
  ({
    p,
    categoriesList,
    setEditingProduct,
    setIsModalOpen,
    handleDelete,
    handleToggleStock,
  }: {
    p: Product;
    categoriesList: Category[];
    setEditingProduct: (prod: Partial<Product> | null) => void;
    setIsModalOpen: (open: boolean) => void;
    handleDelete: (id: string) => void;
    handleToggleStock: (prod: Product) => void;
  }) => {
    const isOutOfStock = p.stockStatus === 'out_of_stock';
    const categoryLabel =
      categoriesList.find((c) => c.id === p.categoryId)?.label ||
      CATEGORIES.find((c) => c.id === p.categoryId)?.label ||
      (p.category && p.category !== 'General' ? p.category : '') ||
      String(p.categoryId || 'general').replace(/-/g, ' ');

    return (
      <tr className="border-b border-stone-100 hover:bg-stone-50/70 transition-colors">
        <td className="px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl overflow-hidden bg-stone-50 border border-stone-200/70 shrink-0 flex items-center justify-center">
              {p.image ? (
                <img src={p.image} alt={p.name} loading="lazy" className="w-full h-full object-contain bg-white" />
              ) : (
                <ImageIcon className="w-5 h-5 text-stone-400" />
              )}
            </div>
            <div className="min-w-0">
              <span className="font-medium text-stone-900 block truncate max-w-[260px]">{p.name}</span>
              <span className="text-[11px] text-stone-400 font-mono">#{String(p.id)}</span>
            </div>
          </div>
        </td>
        <td className="px-5 py-3 text-xs font-medium text-stone-600 capitalize">{categoryLabel}</td>
        <td className="px-5 py-3 font-price-luxury font-bold text-stone-900 tabular-nums whitespace-nowrap">
          ₹{p.price} <span className="text-xs font-normal text-stone-400">/ {p.unit}</span>
        </td>
        <td className="px-5 py-3">
          <button
            type="button"
            onClick={() => handleToggleStock(p)}
            title={isOutOfStock ? 'Mark as in stock' : 'Mark as out of stock'}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
              isOutOfStock
                ? 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
                : 'bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100/80 border border-emerald-200/80'
            }`}
          >
            {isOutOfStock ? <PackageX className="w-3.5 h-3.5" /> : <InstaBlueTickIcon className="w-3.5 h-3.5 shrink-0" />}
            {isOutOfStock ? 'Out of Stock' : 'In Stock'}
          </button>
        </td>
        <td className="px-5 py-3 text-right whitespace-nowrap">
          <button
            type="button"
            onClick={() => {
              setEditingProduct(p);
              setIsModalOpen(true);
            }}
            aria-label={`Edit ${p.name}`}
            className="w-9 h-9 inline-flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-lg transition-colors mr-1 cursor-pointer"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(String(p.id))}
            aria-label={`Delete ${p.name}`}
            className="w-9 h-9 inline-flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </td>
      </tr>
    );
  }
);

export function ProductsTab() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [products, setProducts] = useState<Product[]>(() => PRODUCTS);
  const [categoriesList, setCategoriesList] = useState<Category[]>(CATEGORIES);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);

  const mergeProducts = useCallback((firestoreDocs: Array<Record<string, any>>, adminOverrideDocs: Array<Record<string, any>>) => {
    const prodMap = new Map<string, Product>();
    PRODUCTS.forEach((p) => prodMap.set(String(p.id), p));
    const allOverrides = [...firestoreDocs, ...adminOverrideDocs];
    allOverrides.forEach((data: any) => {
      if (!data || typeof data !== 'object') return;
      const id = String(data.id || '').trim();
      if (!id) return;
      if (data.isDeleted === true || data.__deleted === true) {
        prodMap.delete(id);
      } else {
        const base = prodMap.get(id);
        const merged = {
          ...(base || {}),
          ...data,
          id,
          name: data.name || base?.name || '',
          categoryId: data.categoryId || base?.categoryId || 'fruits',
          subcategoryId: data.subcategoryId ?? base?.subcategoryId,
          subSubcategoryId: data.subSubcategoryId ?? base?.subSubcategoryId,
          price: data.price ?? base?.price ?? 0,
          unit: data.unit || base?.unit || '1 kg',
          image: resolveProductImage(data.image || base?.image) || '',
        } as Product;
        if (merged.name) prodMap.set(id, merged);
      }
    });
    setProducts(Array.from(prodMap.values()));
  }, []);

  const loadFromServer = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      try {
        const [serverProds, serverCats] = await Promise.all([
          adminFetchCollection<Product>('products'),
          adminFetchCollection<Category>('categories'),
        ]);
        mergeProducts([], serverProds);
        if (serverCats.length > 0) {
          const catMap = new Map<string, Category>();
          CATEGORIES.forEach((c) => catMap.set(c.id, c));
          serverCats.forEach((c) => {
            if ((c as any).isDeleted || (c as any).__deleted) {
              catMap.delete(c.id);
            } else {
              catMap.set(c.id, { ...(catMap.get(c.id) || {}), ...c });
            }
          });
          setCategoriesList(Array.from(catMap.values()));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mergeProducts]
  );

  useEffect(() => {
    let firestoreDocs: Array<Record<string, any>> = [];
    let adminOverrideDocs: Array<Record<string, any>> = [];

    // Always load from authenticated server admin API first (works in password-only mode)
    adminFetchCollection<Product>('products').then((serverProds) => {
      adminOverrideDocs = serverProds;
      mergeProducts(firestoreDocs, adminOverrideDocs);
      setLoading(false);
    });

    adminFetchCollection<Category>('categories').then((serverCats) => {
      if (serverCats.length > 0) {
        const catMap = new Map<string, Category>();
        CATEGORIES.forEach((c) => catMap.set(c.id, c));
        serverCats.forEach((c) => {
          if ((c as any).isDeleted || (c as any).__deleted) {
            catMap.delete(c.id);
          } else {
            catMap.set(c.id, { ...(catMap.get(c.id) || {}), ...c });
          }
        });
        setCategoriesList(Array.from(catMap.values()));
      }
    });

    // Only subscribe to client Firestore snapshots when a Firebase user is signed in
    if (!auth.currentUser) {
      return undefined;
    }

    const unsubCats = onSnapshot(
      collection(db, 'categories'),
      (snap) => {
        const loaded: Category[] = [];
        snap.forEach((d) => {
          loaded.push({ id: d.id, ...d.data() } as Category);
        });
        adminFetchCollection<Category>('categories').then((serverCats) => {
          const catMap = new Map<string, Category>();
          CATEGORIES.forEach((c) => catMap.set(c.id, c));
          [...loaded, ...serverCats].forEach((c) => {
            if ((c as any).isDeleted || (c as any).__deleted) {
              catMap.delete(c.id);
            } else {
              catMap.set(c.id, { ...(catMap.get(c.id) || {}), ...c });
            }
          });
          setCategoriesList(Array.from(catMap.values()));
        });
      },
      () => {}
    );

    const unsubProds = onSnapshot(
      query(collection(db, 'products'), limit(500)),
      (snap) => {
        const docs: Array<Record<string, any>> = [];
        snap.forEach((d) => {
          const data = d.data();
          if (data && typeof data === 'object') {
            docs.push({ id: d.id, ...data });
          }
        });
        firestoreDocs = docs;
        mergeProducts(firestoreDocs, adminOverrideDocs);
        setLoading(false);
      },
      () => {}
    );

    return () => {
      unsubCats();
      unsubProds();
    };
  }, [mergeProducts]);

  const handleSeedCatalog = async () => {
    if (
      !(await confirm({
        title: 'Sync catalog?',
        message: `Safely merge all ${PRODUCTS.length} baseline catalog products and images into the database without deleting existing records?`,
        danger: false,
        confirmLabel: 'Sync All',
      }))
    ) {
      return;
    }
    setLoading(true);
    try {
      const batchSize = 15;
      for (let i = 0; i < PRODUCTS.length; i += batchSize) {
        const chunk = PRODUCTS.slice(i, i + batchSize);
        await Promise.all(
          chunk.map((p) => {
            const cleanProd = Object.fromEntries(
              Object.entries({ ...p, id: String(p.id), isDeleted: false, updatedAt: new Date().toISOString() }).filter(
                ([, v]) => v !== undefined
              )
            );
            return adminSaveDoc('products', String(p.id), cleanProd);
          })
        );
      }
      showToast(`All ${PRODUCTS.length} catalog products synchronized safely!`, 'success');
    } catch (err: any) {
      console.error('Error seeding catalog:', err);
      showToast(err?.message || 'Failed to synchronize catalog.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = String(editingProduct?.name || '').trim();
    const parsedPrice = Number(String(editingProduct?.price ?? '').replace(/[^0-9.]/g, ''));
    if (!trimmedName || !editingProduct?.categoryId || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      showToast('Please provide a valid Product Name, Category, and Price greater than 0.', 'error');
      return;
    }

    const id = String(editingProduct.id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
    const selectedCategoryObj = categoriesList.find((c) => c.id === editingProduct.categoryId);
    const defaultSubcategoryId = editingProduct.subcategoryId ?? selectedCategoryObj?.items?.[0]?.id;

    const rawPayload = {
      ...editingProduct,
      id,
      name: trimmedName,
      price: editingProduct.price,
      numericPrice: parsedPrice,
      category: selectedCategoryObj?.label || editingProduct.category || editingProduct.categoryId,
      subcategoryId: defaultSubcategoryId,
      unit: editingProduct.unit || '1 kg',
      stock: typeof editingProduct.stock === 'number' && editingProduct.stock > 0 ? editingProduct.stock : 100,
      stockStatus: editingProduct.stockStatus || 'in_stock',
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    } as Product;

    const payload = Object.fromEntries(Object.entries(rawPayload).filter(([, v]) => v !== undefined)) as Product;

    try {
      await adminSaveDoc('products', id, payload);
      setProducts((prev) => {
        const idx = prev.findIndex((item) => String(item.id) === id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...payload };
          return next;
        }
        return [payload, ...prev];
      });
      setIsModalOpen(false);
      setEditingProduct(null);
      showToast(`"${trimmedName}" saved to catalog.`, 'success');
    } catch (err: any) {
      console.warn('Could not save product:', err);
      showToast(err?.message || 'Error saving product to database.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!id || !id.trim()) return;
    if (
      await confirm({
        title: 'Delete product?',
        message: 'Are you sure you want to delete this product from the storefront?',
        danger: true,
        confirmLabel: 'Delete',
      })
    ) {
      try {
        await adminSaveDoc('products', String(id), { isDeleted: true, updatedAt: new Date().toISOString() });
        setProducts((prev) => prev.filter((item) => String(item.id) !== String(id)));
        showToast('Product removed from storefront.', 'success');
      } catch (err: any) {
        console.warn('Error deleting product:', err);
        showToast(err?.message || 'Error deleting product.', 'error');
      }
    }
  };

  const handleToggleStock = async (p: Product) => {
    const nextStatus = p.stockStatus === 'out_of_stock' ? 'in_stock' : 'out_of_stock';
    const previousProducts = products;
    setProducts((prev) => prev.map((item) => (item.id === p.id ? { ...item, stockStatus: nextStatus } : item)));
    try {
      const fullPayload = Object.fromEntries(
        Object.entries({ ...p, id: String(p.id), stockStatus: nextStatus, isDeleted: false, updatedAt: new Date().toISOString() }).filter(
          ([, v]) => v !== undefined
        )
      );
      await adminSaveDoc('products', String(p.id), fullPayload);
      showToast(
        nextStatus === 'out_of_stock' ? `"${p.name}" marked out of stock.` : `"${p.name}" marked in stock.`,
        'success'
      );
    } catch (err: any) {
      console.warn('Error toggling stock status:', err);
      setProducts(previousProducts);
      showToast(err?.message || 'Failed to update stock status.', 'error');
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (stockFilter === 'in_stock' && p.stockStatus === 'out_of_stock') return false;
      if (stockFilter === 'out_of_stock' && p.stockStatus !== 'out_of_stock') return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q) ||
        (p.categoryId && String(p.categoryId).toLowerCase().includes(q))
      );
    });
  }, [products, searchTerm, selectedCategory, stockFilter]);

  const outOfStockCount = useMemo(
    () => products.filter((p) => p.stockStatus === 'out_of_stock').length,
    [products]
  );

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage)),
    [filteredProducts.length, itemsPerPage]
  );

  const paginatedProducts = useMemo(() => {
    return filteredProducts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  }, [filteredProducts, currentPage, itemsPerPage]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
            Products Catalog
          </h2>
          <p className="text-stone-500 text-sm mt-0.5 tabular-nums">
            {products.length} active products · {outOfStockCount} out of stock
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadFromServer(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleSeedCatalog}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" /> Sync Catalog
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingProduct({ tags: [], unit: '1 kg', price: 0, stock: 100, stockStatus: 'in_stock' });
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 text-white hover:bg-black text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        {/* Search & Filter Toolbar */}
        <div className="p-4 border-b border-stone-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              placeholder="Search by product name, ID, or category..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl outline-none focus:border-emerald-700 focus:bg-white text-sm transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-stone-50 border border-stone-200 text-stone-700 text-xs font-medium rounded-xl px-3 py-2.5 outline-none focus:border-emerald-700 cursor-pointer"
            >
              <option value="all">All Categories</option>
              {categoriesList.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center bg-stone-100 p-0.5 rounded-xl">
              {([
                { id: 'all', label: 'All' },
                { id: 'in_stock', label: 'In Stock' },
                { id: 'out_of_stock', label: 'Out of Stock' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStockFilter(opt.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    stockFilter === opt.id
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 bg-stone-100/80 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider bg-stone-50/80 border-b border-stone-100">
                <tr>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Price</th>
                  <th className="px-5 py-3">Availability</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProducts.map((p) => (
                  <ProductRow
                    key={p.id}
                    p={p}
                    categoriesList={categoriesList}
                    setEditingProduct={setEditingProduct}
                    setIsModalOpen={setIsModalOpen}
                    handleDelete={handleDelete}
                    handleToggleStock={handleToggleStock}
                  />
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-14 text-center">
                      <Package className="w-9 h-9 text-stone-300 mx-auto mb-3" />
                      <p className="text-sm font-semibold text-stone-800">No products found</p>
                      <p className="text-xs text-stone-500 mt-1">
                        Try adjusting your search query or category filter.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t border-stone-100 bg-stone-50/60">
            <span className="text-xs text-stone-500 tabular-nums">
              Showing {(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, filteredProducts.length)} of{' '}
              {filteredProducts.length} products
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="px-3.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-xs font-mono text-stone-500 tabular-nums px-1">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="px-3.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit/Add Modal */}
      <ProductFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingProduct={editingProduct}
        setEditingProduct={setEditingProduct}
        categoriesList={categoriesList}
        onSubmit={handleSave}
      />
    </div>
  );
}
