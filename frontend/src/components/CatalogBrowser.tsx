import React, { useState, useEffect } from "react";
import { Search, Package, Check, ShoppingCart, RefreshCw, Sparkles, Tag } from "lucide-react";

export interface ProductItem {
  sku: string;
  name: string;
  description: string;
  price_paise: number;
  currency: string;
  stock: number;
  max_qty_per_order: number;
  policies?: {
    returnable?: boolean;
    return_window_days?: number;
  };
}

interface CatalogBrowserProps {
  onSelectProduct: (product: ProductItem) => void;
}

export const CatalogBrowser: React.FC<CatalogBrowserProps> = ({ onSelectProduct }) => {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchCatalog();
  }, []);

  const fetchCatalog = async (query = "") => {
    setLoading(true);
    try {
      const url = query ? `/api/catalog?query=${encodeURIComponent(query)}` : "/api/catalog";
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } catch (e) {
      console.error("Failed to fetch catalog:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCatalog(searchQuery);
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Search Header */}
      <div className="p-4 bg-white border-b border-slate-200">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search catalog products (e.g. 'kurta', 'sneakers')..."
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white text-slate-900"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            Search
          </button>
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                fetchCatalog("");
              }}
              className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium rounded-xl transition cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {/* Product Grid */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-sm">
            <RefreshCw className="w-5 h-5 animate-spin mr-2" />
            Loading catalog items...
          </div>
        ) : products.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
            <Package className="w-10 h-10 mb-2 stroke-1 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">No products found</p>
            <p className="text-xs text-slate-500 mt-1">Try another search keyword</p>
          </div>
        ) : (
          products.map((prod) => (
            <div
              key={prod.sku}
              className="p-4 rounded-xl bg-white border border-slate-200 hover:border-slate-300 transition shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-slate-900 text-sm">{prod.name}</h4>
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 text-slate-600 border border-slate-200">
                    {prod.sku}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed max-w-md">{prod.description}</p>
                <div className="flex items-center gap-3 text-xs text-slate-500 pt-1">
                  <span>Stock: <strong className="text-slate-800">{prod.stock} units</strong></span>
                  <span>•</span>
                  <span>Max/Order: <strong className="text-slate-800">{prod.max_qty_per_order}</strong></span>
                  {prod.policies?.returnable && (
                    <>
                      <span>•</span>
                      <span className="text-emerald-700 font-medium">{prod.policies.return_window_days}-day return</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                <div className="text-right">
                  <div className="text-base font-bold text-slate-900 font-mono">
                    ₹{(prod.price_paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[10px] text-slate-400 font-medium">INCL. TAXES</div>
                </div>

                <button
                  onClick={() => onSelectProduct(prod)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Order with AI</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
