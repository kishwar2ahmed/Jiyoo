import { useState, useEffect, useCallback } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../../services/firebase';
import { Category } from '../../../types';
import { CATEGORIES } from '../../../constants/data';
import { Plus, Trash2, Snowflake, Sun, RefreshCw } from 'lucide-react';
import { useToast } from '../../core/contexts/ToastContext';
import { useConfirm } from '../../core/contexts/ConfirmContext';
import { adminSaveDoc, adminFetchCollection } from '../../../utils/adminAuth';

export function CategoriesTab() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [categories, setCategories] = useState<Category[]>(CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newCatId, setNewCatId] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');

  const mergeCategories = useCallback((firestoreCats: Category[], adminCats: Category[]) => {
    const catMap = new Map<string, Category>();
    CATEGORIES.forEach((c) => catMap.set(c.id, c));
    [...firestoreCats, ...adminCats].forEach((c) => {
      if ((c as any).isDeleted || (c as any).__deleted) {
        catMap.delete(c.id);
      } else {
        catMap.set(c.id, { ...(catMap.get(c.id) || {}), ...c });
      }
    });
    setCategories(Array.from(catMap.values()));
  }, []);

  const refreshFromServer = useCallback(async () => {
    setRefreshing(true);
    try {
      const serverCats = await adminFetchCollection<Category>('categories');
      mergeCategories([], serverCats);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mergeCategories]);

  useEffect(() => {
    let firestoreCats: Category[] = [];
    let adminCats: Category[] = [];

    adminFetchCollection<Category>('categories').then((serverCats) => {
      adminCats = serverCats;
      mergeCategories(firestoreCats, adminCats);
      setLoading(false);
    });

    if (!auth.currentUser) {
      return undefined;
    }

    const unsub = onSnapshot(
      collection(db, 'categories'),
      (snap) => {
        const loaded: Category[] = [];
        snap.forEach((doc) => {
          loaded.push({ id: doc.id, ...doc.data() } as Category);
        });
        firestoreCats = loaded;
        mergeCategories(firestoreCats, adminCats);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [mergeCategories]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatId.trim() || !newCatLabel.trim()) return;
    const cat = { id: newCatId.toLowerCase().trim().replace(/\s+/g, '-'), label: newCatLabel.trim() };
    const previousCats = [...categories];
    setCategories([...categories.filter((c) => c.id !== cat.id), cat]);
    setNewCatId('');
    setNewCatLabel('');
    try {
      await adminSaveDoc('categories', cat.id, { ...cat, isDeleted: false });
      showToast(`Category "${cat.label}" added.`, 'success');
    } catch (err) {
      console.error(err);
      setCategories(previousCats);
      showToast('Failed to add category', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (
      await confirm({
        title: 'Delete category?',
        message: 'Are you sure you want to delete this category?',
        danger: true,
        confirmLabel: 'Delete',
      })
    ) {
      const previousCats = [...categories];
      setCategories(categories.filter((c) => c.id !== id));
      try {
        await adminSaveDoc('categories', id, { isDeleted: true });
        showToast('Category removed.', 'success');
      } catch (err) {
        console.error('Error deleting category:', err);
        setCategories(previousCats);
        showToast('Failed to delete category', 'error');
      }
    }
  };

  const handleToggleFreeze = async (cat: Category) => {
    const nextFrozen = !cat.isFrozen;
    const previousCats = [...categories];
    setCategories(categories.map((c) => (c.id === cat.id ? { ...c, isFrozen: nextFrozen } : c)));
    try {
      await adminSaveDoc('categories', cat.id, { ...cat, isFrozen: nextFrozen });
      showToast(
        nextFrozen
          ? `"${cat.label}" is now frozen and hidden from shoppers.`
          : `"${cat.label}" is unfrozen and visible again.`,
        'success'
      );
    } catch (err) {
      console.error('Error toggling category freeze:', err);
      setCategories(previousCats);
      showToast('Failed to update category', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">Categories</h2>
          <p className="text-stone-500 text-sm mt-0.5">
            {categories.length} storefront categories · freeze categories anytime to temporarily hide them.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshFromServer}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 space-y-6">
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1.5">
              Category Slug (e.g., spices)
            </label>
            <input
              required
              type="text"
              value={newCatId}
              onChange={(e) => setNewCatId(e.target.value)}
              placeholder="e.g. spices"
              className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-700 focus:bg-white transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1.5">
              Display Label (e.g., Spices)
            </label>
            <input
              required
              type="text"
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="e.g. Whole Spices"
              className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-700 focus:bg-white transition-colors"
            />
          </div>
          <button
            type="submit"
            className="bg-stone-900 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-black transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </form>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-20 bg-stone-100/80 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {categories.map((c) => (
              <div
                key={c.id}
                className={`border rounded-xl p-4 flex justify-between items-center gap-3 transition-colors ${
                  c.isFrozen ? 'border-sky-200 bg-sky-50/70' : 'border-stone-200/80 bg-stone-50/60 hover:bg-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-stone-900 truncate">{c.label}</h4>
                    {c.isFrozen && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-sky-700 shrink-0">
                        <Snowflake className="w-3 h-3" /> Frozen
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-400 font-mono mt-0.5 truncate">{c.id}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFreeze(c)}
                    title={c.isFrozen ? 'Unfreeze category' : 'Freeze category'}
                    aria-label={c.isFrozen ? `Unfreeze ${c.label}` : `Freeze ${c.label}`}
                    className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                      c.isFrozen ? 'text-amber-600 hover:bg-amber-100/70' : 'text-sky-600 hover:bg-sky-100/70'
                    }`}
                  >
                    {c.isFrozen ? <Sun className="w-4 h-4" /> : <Snowflake className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    aria-label={`Delete ${c.label}`}
                    className="w-9 h-9 inline-flex items-center justify-center text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
