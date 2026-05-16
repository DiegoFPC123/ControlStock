import { useEffect, useMemo, useState } from 'react'
import jsPDF from 'jspdf'

const SESSION_KEY = 'stockcontrol_demo_session'

const initialProduct = {
  name: '',
  category: '',
  price: '',
  current_stock: '',
  min_stock: '',
  description: '',
}

const initialMovement = {
  productId: '',
  type: 'entry',
  quantity: '',
  notes: '',
}

const initialAuthForm = {
  username: '',
  password: '',
}

const formatCurrency = (value) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(Number(value || 0))

const parseStoredUser = () => {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const getStockLevel = (product) => {
  if (product.current_stock <= product.min_stock * 0.5) return 'critical'
  if (product.current_stock <= product.min_stock) return 'medium'
  return 'normal'
}

const stockStyles = {
  normal: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  critical: 'bg-rose-100 text-rose-700',
}

const stockText = {
  normal: 'Stock normal',
  medium: 'Stock medio',
  critical: 'Stock critico',
}

function App() {
  const [currentUser, setCurrentUser] = useState(parseStoredUser)
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState(initialAuthForm)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [movements, setMovements] = useState([])
  const [alerts, setAlerts] = useState([])
  const [stats, setStats] = useState({
    totalProducts: 0,
    lowStock: 0,
    criticalStock: 0,
    totalValue: 0,
  })
  const [topProducts, setTopProducts] = useState([])
  const [movementsChart, setMovementsChart] = useState([])

  const [filters, setFilters] = useState({ search: '', category: 'all' })
  const [productForm, setProductForm] = useState(initialProduct)
  const [movementForm, setMovementForm] = useState(initialMovement)
  const [editingProductId, setEditingProductId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const filterCategories = useMemo(() => ['all', ...categories], [categories])

  const criticalProducts = useMemo(
    () => products.filter((product) => getStockLevel(product) === 'critical').slice(0, 6),
    [products]
  )

  const categorySummary = useMemo(() => {
    const summary = {}
    products.forEach((product) => {
      if (!summary[product.category]) summary[product.category] = 0
      summary[product.category] += 1
    })
    return Object.entries(summary).sort((a, b) => b[1] - a[1])
  }, [products])

  const ensureDemoData = async () => {
    try {
      await fetch('/api/seed', { method: 'POST' })
    } catch {
      // Fetch errors are handled in fetchData.
    }
  }

  const fetchData = async () => {
    try {
      setLoading(true)
      setError('')

      const search = new URLSearchParams()
      if (filters.search) search.append('search', filters.search)
      if (filters.category && filters.category !== 'all') {
        search.append('category', filters.category)
      }

      const [
        productsResponse,
        categoriesResponse,
        movementsResponse,
        alertsResponse,
        statsResponse,
        topProductsResponse,
        chartResponse,
      ] = await Promise.all([
        fetch(`/api/products?${search.toString()}`),
        fetch('/api/categories'),
        fetch('/api/movements'),
        fetch('/api/alerts'),
        fetch('/api/stats'),
        fetch('/api/dashboard/top-products'),
        fetch('/api/dashboard/movements-chart'),
      ])

      if (
        !productsResponse.ok ||
        !categoriesResponse.ok ||
        !movementsResponse.ok ||
        !alertsResponse.ok ||
        !statsResponse.ok ||
        !topProductsResponse.ok ||
        !chartResponse.ok
      ) {
        throw new Error('No se pudieron cargar los datos del inventario.')
      }

      const [
        productsData,
        categoriesData,
        movementsData,
        alertsData,
        statsData,
        topProductsData,
        chartData,
      ] = await Promise.all([
        productsResponse.json(),
        categoriesResponse.json(),
        movementsResponse.json(),
        alertsResponse.json(),
        statsResponse.json(),
        topProductsResponse.json(),
        chartResponse.json(),
      ])

      setProducts(productsData)
      setCategories(categoriesData)
      setMovements(movementsData)
      setAlerts(alertsData)
      setStats(statsData)
      setTopProducts(topProductsData)
      setMovementsChart(chartData)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!currentUser) return

    const loadData = async () => {
      await ensureDemoData()
      await fetchData()
    }

    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, filters.search, filters.category])

  const handleAuthSubmit = async (event) => {
    event.preventDefault()

    if (!authForm.username || !authForm.password) {
      setAuthError('Debes capturar usuario y contrasena.')
      return
    }

    try {
      setAuthLoading(true)
      setAuthError('')

      const endpoint = authMode === 'login' ? '/api/login' : '/api/register'
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm),
      })

      const payload = await response.json()
      if (!response.ok || !payload.success) {
        throw new Error(payload.message || 'No se pudo completar la autenticacion.')
      }

      const user = payload.user || { username: authForm.username, name: authForm.username }
      setCurrentUser(user)
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(user))
      setAuthForm(initialAuthForm)
      setAuthMode('login')
    } catch (requestError) {
      setAuthError(requestError.message)
    } finally {
      setAuthLoading(false)
    }
  }

  const logout = () => {
    window.localStorage.removeItem(SESSION_KEY)
    setCurrentUser(null)
    setAuthForm(initialAuthForm)
    setAuthError('')
  }

  const saveProduct = async (event) => {
    event.preventDefault()

    const payload = {
      ...productForm,
      price: Number(productForm.price),
      current_stock: Number(productForm.current_stock),
      min_stock: Number(productForm.min_stock),
    }

    if (!payload.name || !payload.category || Number.isNaN(payload.price) || payload.price < 0) {
      setError('Nombre, categoria y precio son obligatorios.')
      return
    }

    if (
      Number.isNaN(payload.current_stock) ||
      Number.isNaN(payload.min_stock) ||
      payload.current_stock < 0 ||
      payload.min_stock < 0
    ) {
      setError('Stock actual y minimo deben ser validos.')
      return
    }

    try {
      setSubmitting(true)
      setError('')

      const endpoint = editingProductId
        ? `/api/products/${editingProductId}`
        : '/api/products'
      const method = editingProductId ? 'PUT' : 'POST'

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const backendError = await response.json()
        throw new Error(backendError.error || 'No se pudo guardar el producto.')
      }

      setProductForm(initialProduct)
      setEditingProductId(null)
      await fetchData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const deleteProduct = async (id) => {
    const shouldDelete = window.confirm('Quieres eliminar este producto?')
    if (!shouldDelete) return

    try {
      const response = await fetch(`/api/products/${id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('No se pudo eliminar el producto.')
      await fetchData()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const editProduct = (product) => {
    setEditingProductId(product.id)
    setProductForm({
      name: product.name,
      category: product.category,
      price: product.price,
      current_stock: product.current_stock,
      min_stock: product.min_stock,
      description: product.description || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const registerMovement = async (event) => {
    event.preventDefault()

    if (!movementForm.productId || Number(movementForm.quantity) <= 0) {
      setError('Selecciona producto y cantidad valida para registrar movimiento.')
      return
    }

    try {
      setSubmitting(true)
      setError('')

      const response = await fetch(`/api/movements/${movementForm.type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: Number(movementForm.productId),
          quantity: Number(movementForm.quantity),
          notes: movementForm.notes,
        }),
      })

      if (!response.ok) {
        const backendError = await response.json()
        throw new Error(backendError.error || 'No se pudo registrar el movimiento.')
      }

      setMovementForm(initialMovement)
      await fetchData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const exportBasicPdf = () => {
    const doc = new jsPDF()
    const dateText = new Date().toLocaleString('es-MX')

    doc.setFontSize(16)
    doc.text('StockControl - Reporte Basico', 14, 16)
    doc.setFontSize(10)
    doc.text(`Generado: ${dateText}`, 14, 22)

    doc.setFontSize(11)
    doc.text(`Total productos: ${stats.totalProducts}`, 14, 32)
    doc.text(`Stock bajo: ${stats.lowStock}`, 14, 38)
    doc.text(`Stock critico: ${stats.criticalStock}`, 14, 44)
    doc.text(`Valor total: ${formatCurrency(stats.totalValue)}`, 14, 50)

    doc.text('Listado de productos', 14, 60)

    let y = 68
    products.slice(0, 20).forEach((product) => {
      const level = stockText[getStockLevel(product)]
      const line = `${product.code} | ${product.name} | ${product.category} | Stock ${product.current_stock}/${product.min_stock} | ${level}`
      doc.text(line.slice(0, 180), 14, y)
      y += 6
    })

    if (products.length === 0) {
      doc.text('No hay productos para reportar.', 14, y)
    }

    doc.save('stockcontrol-reporte-basico.pdf')
  }

  const chartMax = useMemo(() => {
    const maxEntries = Math.max(...movementsChart.map((item) => Number(item.entries || 0)), 0)
    const maxExits = Math.max(...movementsChart.map((item) => Number(item.exits || 0)), 0)
    return Math.max(maxEntries, maxExits, 1)
  }, [movementsChart])

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-zinc-100 via-orange-50 to-lime-50 px-4 text-zinc-900 sm:px-6 lg:px-8">
        <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white/80 p-6 shadow-lg backdrop-blur md:p-8">
          <p className="text-sm uppercase tracking-[0.24em] text-orange-700">StockControl</p>
          <h1 className="title-font mt-3 text-3xl font-semibold">Acceso de prueba</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Puedes iniciar sesion o crear cuenta con cualquier dato inventado.
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-3">
            <input
              type="text"
              placeholder="Usuario"
              value={authForm.username}
              onChange={(event) =>
                setAuthForm((prev) => ({ ...prev, username: event.target.value }))
              }
              className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
              required
            />
            <input
              type="password"
              placeholder="Contrasena"
              value={authForm.password}
              onChange={(event) =>
                setAuthForm((prev) => ({ ...prev, password: event.target.value }))
              }
              className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
              required
            />
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {authMode === 'login' ? 'Iniciar sesion' : 'Crear cuenta'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setAuthMode((prev) => (prev === 'login' ? 'register' : 'login'))
              setAuthError('')
            }}
            className="mt-3 w-full text-sm font-medium text-orange-700 hover:text-orange-600"
          >
            {authMode === 'login'
              ? 'No tienes cuenta? Crear cuenta de prueba'
              : 'Ya tienes cuenta? Iniciar sesion'}
          </button>

          {authError && (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {authError}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <div className="flex min-h-screen">
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-72 border-r border-zinc-200 bg-white p-4 shadow-lg transition-transform lg:static lg:translate-x-0 ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-orange-700">StockControl</p>
              <h2 className="title-font text-2xl font-semibold">Panel</h2>
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="rounded-lg border border-zinc-300 px-2 py-1 text-sm lg:hidden"
            >
              Cerrar
            </button>
          </div>

          <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <p className="text-xs text-zinc-500">Sesion activa</p>
            <p className="font-semibold">{currentUser.name || currentUser.username}</p>
            <button
              type="button"
              onClick={logout}
              className="mt-3 w-full rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
            >
              Cerrar sesion
            </button>
          </div>

          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4">
            <h3 className="title-font text-lg">Categorias</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {categorySummary.map(([name, total]) => (
                <span key={name} className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
                  {name} ({total})
                </span>
              ))}
              {categorySummary.length === 0 && (
                <p className="text-sm text-zinc-500">No hay categorias.</p>
              )}
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4">
            <h3 className="title-font text-lg">Leyenda de stock</h3>
            <div className="mt-3 space-y-2 text-sm">
              <p><span className="inline-block h-3 w-3 rounded-full bg-emerald-500" /> Verde = stock normal</p>
              <p><span className="inline-block h-3 w-3 rounded-full bg-amber-500" /> Amarillo = stock medio</p>
              <p><span className="inline-block h-3 w-3 rounded-full bg-rose-500" /> Rojo = stock critico</p>
            </div>
          </div>
        </aside>

        <div className="flex-1 lg:ml-0">
          <nav className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(true)}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm lg:hidden"
                >
                  Menu
                </button>
                <h1 className="title-font text-xl sm:text-2xl">Dashboard de Inventario</h1>
              </div>
              <button
                type="button"
                onClick={exportBasicPdf}
                className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500"
              >
                Reporte PDF
              </button>
            </div>
          </nav>

          <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-zinc-500">Productos</p>
                <p className="mt-2 text-3xl font-semibold">{stats.totalProducts}</p>
              </article>
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-zinc-500">Stock bajo</p>
                <p className="mt-2 text-3xl font-semibold text-amber-600">{stats.lowStock}</p>
              </article>
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-zinc-500">Productos criticos</p>
                <p className="mt-2 text-3xl font-semibold text-rose-600">{stats.criticalStock}</p>
              </article>
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-zinc-500">Valor inventario</p>
                <p className="mt-2 text-3xl font-semibold text-emerald-600">{formatCurrency(stats.totalValue)}</p>
              </article>
            </section>

            <section className="grid gap-6 lg:grid-cols-3">
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-2">
                <h2 className="title-font text-2xl">Grafica de movimientos (30 dias)</h2>
                <div className="mt-4 overflow-x-auto">
                  <div className="flex min-w-[720px] items-end gap-2">
                    {movementsChart.slice(-16).map((point) => {
                      const entriesHeight = (Number(point.entries || 0) / chartMax) * 120
                      const exitsHeight = (Number(point.exits || 0) / chartMax) * 120

                      return (
                        <div key={point.day} className="flex w-10 flex-col items-center gap-1">
                          <div className="flex h-36 items-end gap-1">
                            <div className="w-3 rounded-t bg-emerald-500" style={{ height: `${entriesHeight}px` }} title={`Entradas: ${point.entries}`} />
                            <div className="w-3 rounded-t bg-orange-500" style={{ height: `${exitsHeight}px` }} title={`Salidas: ${point.exits}`} />
                          </div>
                          <span className="text-[10px] text-zinc-500">{point.day.slice(5)}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div className="mt-3 flex gap-4 text-xs text-zinc-600">
                  <span><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> Entradas</span>
                  <span><span className="inline-block h-2 w-2 rounded-full bg-orange-500" /> Salidas</span>
                </div>
              </article>

              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <h2 className="title-font text-2xl">Top productos</h2>
                <div className="mt-4 space-y-3">
                  {topProducts.map((item) => (
                    <div key={item.id} className="rounded-xl border border-zinc-100 bg-zinc-50 p-3">
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs text-zinc-600">{item.category}</p>
                      <p className="text-sm text-zinc-700">Movimientos: {item.total_movement || 0}</p>
                    </div>
                  ))}
                  {!loading && topProducts.length === 0 && (
                    <p className="text-sm text-zinc-500">Sin datos de movimientos.</p>
                  )}
                </div>
              </article>
            </section>

            <section className="grid gap-6 lg:grid-cols-3">
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-2">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <h2 className="title-font text-2xl">Productos y filtros</h2>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      placeholder="Buscar por nombre"
                      value={filters.search}
                      onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
                      className="rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    />
                    <select
                      value={filters.category}
                      onChange={(event) => setFilters((prev) => ({ ...prev, category: event.target.value }))}
                      className="rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    >
                      {filterCategories.map((category) => (
                        <option key={category} value={category}>
                          {category === 'all' ? 'Todas las categorias' : category}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full divide-y divide-zinc-200 text-sm">
                    <thead>
                      <tr className="text-left text-zinc-500">
                        <th className="pb-3 pr-3">Codigo</th>
                        <th className="pb-3 pr-3">Producto</th>
                        <th className="pb-3 pr-3">Categoria</th>
                        <th className="pb-3 pr-3">Precio</th>
                        <th className="pb-3 pr-3">Stock actual</th>
                        <th className="pb-3 pr-3">Stock minimo</th>
                        <th className="pb-3 pr-3">Estado</th>
                        <th className="pb-3">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {!loading && products.length === 0 && (
                        <tr>
                          <td colSpan="8" className="py-5 text-center text-zinc-500">No hay productos.</td>
                        </tr>
                      )}
                      {products.map((product) => {
                        const level = getStockLevel(product)
                        return (
                          <tr key={product.id}>
                            <td className="py-3 pr-3 font-medium text-zinc-700">{product.code}</td>
                            <td className="py-3 pr-3">{product.name}</td>
                            <td className="py-3 pr-3">{product.category}</td>
                            <td className="py-3 pr-3">{formatCurrency(product.price)}</td>
                            <td className="py-3 pr-3">{product.current_stock}</td>
                            <td className="py-3 pr-3">{product.min_stock}</td>
                            <td className="py-3 pr-3">
                              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${stockStyles[level]}`}>
                                {stockText[level]}
                              </span>
                            </td>
                            <td className="flex gap-2 py-3">
                              <button
                                type="button"
                                onClick={() => editProduct(product)}
                                className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteProduct(product.id)}
                                className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                Eliminar
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="space-y-6">
                <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                  <h2 className="title-font text-2xl">Alertas de stock bajo</h2>
                  <div className="mt-4 space-y-3">
                    {alerts.map((alert) => (
                      <div key={alert.id} className="rounded-xl border border-zinc-100 bg-zinc-50 p-3">
                        <p className="font-semibold">{alert.name}</p>
                        <p className="text-sm text-zinc-600">
                          {alert.current_stock}/{alert.min_stock} unidades
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-1 text-xs font-semibold ${
                            alert.level === 'out'
                              ? stockStyles.critical
                              : alert.level === 'critical'
                                ? stockStyles.critical
                                : stockStyles.medium
                          }`}
                        >
                          {alert.level === 'out'
                            ? 'Stock critico'
                            : alert.level === 'critical'
                              ? 'Stock critico'
                              : 'Stock medio'}
                        </span>
                      </div>
                    ))}
                    {!loading && alerts.length === 0 && (
                      <p className="text-sm text-zinc-500">Sin alertas activas.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                  <h2 className="title-font text-2xl">Productos criticos</h2>
                  <div className="mt-4 space-y-2">
                    {criticalProducts.map((product) => (
                      <div key={product.id} className="rounded-xl bg-rose-50 p-3">
                        <p className="font-semibold text-rose-700">{product.name}</p>
                        <p className="text-sm text-rose-600">Stock: {product.current_stock}</p>
                      </div>
                    ))}
                    {!loading && criticalProducts.length === 0 && (
                      <p className="text-sm text-zinc-500">No hay productos criticos.</p>
                    )}
                  </div>
                </div>
              </article>
            </section>

            <section className="grid gap-6 lg:grid-cols-2">
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <h2 className="title-font text-2xl">
                  {editingProductId ? 'Editar producto' : 'Nuevo producto'}
                </h2>
                <form onSubmit={saveProduct} className="mt-4 space-y-3">
                  <input
                    type="text"
                    placeholder="Nombre"
                    value={productForm.name}
                    onChange={(event) => setProductForm((prev) => ({ ...prev, name: event.target.value }))}
                    className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Categoria"
                    value={productForm.category}
                    onChange={(event) => setProductForm((prev) => ({ ...prev, category: event.target.value }))}
                    list="categories-list"
                    className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    required
                  />
                  <datalist id="categories-list">
                    {categories.map((category) => (
                      <option key={category} value={category} />
                    ))}
                  </datalist>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Precio"
                    value={productForm.price}
                    onChange={(event) => setProductForm((prev) => ({ ...prev, price: event.target.value }))}
                    className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    required
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min="0"
                      placeholder="Stock actual"
                      value={productForm.current_stock}
                      onChange={(event) =>
                        setProductForm((prev) => ({ ...prev, current_stock: event.target.value }))
                      }
                      className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Stock minimo"
                      value={productForm.min_stock}
                      onChange={(event) => setProductForm((prev) => ({ ...prev, min_stock: event.target.value }))}
                      className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                      required
                    />
                  </div>
                  <textarea
                    placeholder="Descripcion"
                    value={productForm.description}
                    onChange={(event) => setProductForm((prev) => ({ ...prev, description: event.target.value }))}
                    className="h-24 w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                  />
                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {editingProductId ? 'Actualizar' : 'Guardar'}
                    </button>
                    {editingProductId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProductId(null)
                          setProductForm(initialProduct)
                        }}
                        className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
              </article>

              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <h2 className="title-font text-2xl">Entradas y salidas de inventario</h2>
                <form onSubmit={registerMovement} className="mt-4 space-y-3">
                  <select
                    value={movementForm.productId}
                    onChange={(event) =>
                      setMovementForm((prev) => ({ ...prev, productId: event.target.value }))
                    }
                    className="w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    required
                  >
                    <option value="">Selecciona un producto</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.current_stock})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={movementForm.type}
                      onChange={(event) =>
                        setMovementForm((prev) => ({ ...prev, type: event.target.value }))
                      }
                      className="rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                    >
                      <option value="entry">Entrada</option>
                      <option value="exit">Salida</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      placeholder="Cantidad"
                      value={movementForm.quantity}
                      onChange={(event) =>
                        setMovementForm((prev) => ({ ...prev, quantity: event.target.value }))
                      }
                      className="rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                      required
                    />
                  </div>
                  <textarea
                    placeholder="Notas"
                    value={movementForm.notes}
                    onChange={(event) => setMovementForm((prev) => ({ ...prev, notes: event.target.value }))}
                    className="h-20 w-full rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Registrar movimiento
                  </button>
                </form>
              </article>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="title-font text-2xl">Historial de movimientos</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-200 text-sm">
                  <thead>
                    <tr className="text-left text-zinc-500">
                      <th className="pb-3 pr-3">Fecha</th>
                      <th className="pb-3 pr-3">Producto</th>
                      <th className="pb-3 pr-3">Tipo</th>
                      <th className="pb-3 pr-3">Cantidad</th>
                      <th className="pb-3">Notas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {movements.slice(0, 20).map((movement) => (
                      <tr key={movement.id}>
                        <td className="py-3 pr-3">{new Date(movement.date).toLocaleString('es-MX')}</td>
                        <td className="py-3 pr-3">{movement.product_name}</td>
                        <td className="py-3 pr-3">
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${movement.type === 'entry' ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'}`}>
                            {movement.type === 'entry' ? 'Entrada' : 'Salida'}
                          </span>
                        </td>
                        <td className="py-3 pr-3">{movement.quantity}</td>
                        <td className="py-3">{movement.notes || '-'}</td>
                      </tr>
                    ))}
                    {!loading && movements.length === 0 && (
                      <tr>
                        <td colSpan="5" className="py-5 text-center text-zinc-500">
                          No hay movimientos registrados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {error}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}

export default App
