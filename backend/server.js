const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json());

const db = new sqlite3.Database('./inventory.db', (err) => {
  if (err) console.error('Database connection error:', err);
  else console.log('Connected to SQLite database');
});

const generateProductCode = () => {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `PRD-${timestamp}${random}`;
};

const sampleProducts = [
  { name: 'Camiseta basica', category: 'Ropa', price: 15.99, stock: 25, min: 10 },
  { name: 'Pantalon vaquero', category: 'Ropa', price: 35.5, stock: 15, min: 5 },
  { name: 'Auriculares Bluetooth', category: 'Electronica', price: 45, stock: 8, min: 3 },
  { name: 'Smartphone X1', category: 'Electronica', price: 299.99, stock: 5, min: 2 },
  { name: 'Bolsa de mano', category: 'Accesorios', price: 28.75, stock: 12, min: 5 },
  { name: 'Zapatos deportivos', category: 'Ropa', price: 55, stock: 7, min: 3 },
  { name: 'Cargador USB-C', category: 'Electronica', price: 12.99, stock: 3, min: 10 },
  { name: 'Leche entera 1L', category: 'Alimentos', price: 1.25, stock: 0, min: 20 },
  { name: 'Galletas saladas', category: 'Alimentos', price: 3.5, stock: 2, min: 10 },
  { name: 'Detergente 2L', category: 'Limpieza', price: 8.99, stock: 18, min: 5 },
  { name: 'Panuelos de papel', category: 'Limpieza', price: 4.25, stock: 1, min: 15 },
  { name: 'Crema hidratante', category: 'Cuidado Personal', price: 18.5, stock: 9, min: 8 },
  { name: 'Perfume hombre', category: 'Cuidado Personal', price: 42, stock: 4, min: 6 },
  { name: 'Shampoo anticaspa', category: 'Cuidado Personal', price: 9.75, stock: 6, min: 12 },
];

const createSeedMovements = (insertedProducts) => {
  const now = Date.now();
  return insertedProducts.flatMap((product, index) => {
    const hoursOffset = index * 6;
    const entryDate = new Date(now - (hoursOffset + 10) * 60 * 60 * 1000).toISOString();
    const exitDate = new Date(now - (hoursOffset + 2) * 60 * 60 * 1000).toISOString();

    return [
      {
        productId: product.id,
        type: 'entry',
        quantity: Math.max(product.min + 4, 5),
        notes: 'Carga inicial de inventario',
        date: entryDate,
      },
      {
        productId: product.id,
        type: 'exit',
        quantity: Math.max(1, Math.floor(product.min / 2)),
        notes: 'Venta demo',
        date: exitDate,
      },
    ];
  });
};

const seedInitialData = (callback) => {
  db.get('SELECT COUNT(*) as count FROM products', (err, row) => {
    if (err) return callback(err);
    if (row.count > 0) return callback(null, false);

    const insertedProducts = [];
    const insertProduct = db.prepare(
      'INSERT INTO products (code, name, category, price, current_stock, min_stock, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    sampleProducts.forEach((product) => {
      insertProduct.run(
        generateProductCode(),
        product.name,
        product.category,
        product.price,
        product.stock,
        product.min,
        'Producto de muestra',
        function (insertError) {
          if (!insertError) {
            insertedProducts.push({ id: this.lastID, ...product });
          }
        }
      );
    });

    insertProduct.finalize((insertFinalizeError) => {
      if (insertFinalizeError) return callback(insertFinalizeError);

      const movements = createSeedMovements(insertedProducts);
      const insertMovement = db.prepare(
        'INSERT INTO movements (product_id, type, quantity, notes, date) VALUES (?, ?, ?, ?, ?)'
      );

      movements.forEach((movement) => {
        insertMovement.run(
          movement.productId,
          movement.type,
          movement.quantity,
          movement.notes,
          movement.date
        );
      });

      insertMovement.finalize((movementFinalizeError) => {
        if (movementFinalizeError) return callback(movementFinalizeError);
        callback(null, true);
      });
    });
  });
};

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL,
    current_stock INTEGER NOT NULL DEFAULT 0,
    min_stock INTEGER NOT NULL DEFAULT 5,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('entry', 'exit')),
    quantity INTEGER NOT NULL,
    notes TEXT,
    date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`);

  seedInitialData((seedErr, seeded) => {
    if (seedErr) {
      console.error('Initial seed error:', seedErr.message);
      return;
    }
    if (seeded) {
      console.log('Demo data seeded automatically');
    }
  });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username && password) {
    res.json({ success: true, user: { username, name: username } });
  } else {
    res.status(400).json({ success: false, message: 'Credenciales requeridas' });
  }
});

app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  if (username && password) {
    res.json({ success: true, message: 'Cuenta creada exitosamente' });
  } else {
    res.status(400).json({ success: false, message: 'Datos incompletos' });
  }
});

app.get('/api/products', (req, res) => {
  const { search, category } = req.query;
  let query = 'SELECT * FROM products';
  const params = [];

  if (search || category) {
    query += ' WHERE';
    if (search) {
      query += ' name LIKE ?';
      params.push(`%${search}%`);
    }
    if (category && category !== 'all') {
      if (search) query += ' AND';
      query += ' category = ?';
      params.push(category);
    }
  }
  query += ' ORDER BY created_at DESC';

  db.all(query, params, (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

app.get('/api/products/:id', (req, res) => {
  db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, row) => {
    if (err) res.status(500).json({ error: err.message });
    else if (!row) res.status(404).json({ error: 'Producto no encontrado' });
    else res.json(row);
  });
});

app.post('/api/products', (req, res) => {
  const { name, category, price, current_stock, min_stock, description } = req.body;
  const parsedPrice = Number(price);
  const parsedCurrentStock = Number(current_stock ?? 0);
  const parsedMinStock = Number(min_stock ?? 5);

  if (!name || !category || Number.isNaN(parsedPrice) || parsedPrice < 0) {
    return res.status(400).json({ error: 'Datos de producto invalidos' });
  }

  if (Number.isNaN(parsedCurrentStock) || Number.isNaN(parsedMinStock) || parsedCurrentStock < 0 || parsedMinStock < 0) {
    return res.status(400).json({ error: 'Stock invalido' });
  }

  const code = generateProductCode();

  db.run(
    `INSERT INTO products (code, name, category, price, current_stock, min_stock, description)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [code, name, category, parsedPrice, parsedCurrentStock, parsedMinStock, description || ''],
    function (err) {
      if (err) res.status(500).json({ error: err.message });
      else {
        db.get('SELECT * FROM products WHERE id = ?', [this.lastID], (err, row) => {
          if (err) res.status(500).json({ error: err.message });
          else res.status(201).json(row);
        });
      }
    }
  );
});

app.put('/api/products/:id', (req, res) => {
  const { name, category, price, current_stock, min_stock, description } = req.body;
  const parsedPrice = Number(price);
  const parsedCurrentStock = Number(current_stock);
  const parsedMinStock = Number(min_stock);

  if (!name || !category || Number.isNaN(parsedPrice) || parsedPrice < 0) {
    return res.status(400).json({ error: 'Datos de producto invalidos' });
  }

  if (Number.isNaN(parsedCurrentStock) || Number.isNaN(parsedMinStock) || parsedCurrentStock < 0 || parsedMinStock < 0) {
    return res.status(400).json({ error: 'Stock invalido' });
  }

  db.run(
    `UPDATE products SET name = ?, category = ?, price = ?, current_stock = ?, min_stock = ?, 
     description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [name, category, parsedPrice, parsedCurrentStock, parsedMinStock, description || '', req.params.id],
    function (err) {
      if (err) res.status(500).json({ error: err.message });
      else if (this.changes === 0) res.status(404).json({ error: 'Producto no encontrado' });
      else {
        db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, row) => {
          if (err) res.status(500).json({ error: err.message });
          else res.json(row);
        });
      }
    }
  );
});

app.delete('/api/products/:id', (req, res) => {
  db.run('DELETE FROM products WHERE id = ?', [req.params.id], function (err) {
    if (err) res.status(500).json({ error: err.message });
    else res.json({ success: true, message: 'Producto eliminado' });
  });
});

app.get('/api/movements', (req, res) => {
  const { startDate, endDate, type, productId } = req.query;
  let query = `SELECT m.*, p.name as product_name, p.code as product_code 
               FROM movements m JOIN products p ON m.product_id = p.id`;
  const params = [];
  const conditions = [];

  if (productId) conditions.push('m.product_id = ?'), params.push(productId);
  if (type) conditions.push('m.type = ?'), params.push(type);
  if (startDate) conditions.push("date(m.date) >= ?"), params.push(startDate);
  if (endDate) conditions.push("date(m.date) <= ?"), params.push(endDate);
  if (conditions.length > 0) query += ' WHERE ' + conditions.join(' AND ');
  query += ' ORDER BY m.date DESC';

  db.all(query, params, (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

app.post('/api/movements/entry', (req, res) => {
  const { productId, quantity, notes } = req.body;
  const parsedProductId = Number(productId);
  const parsedQuantity = Number(quantity);

  if (Number.isNaN(parsedProductId) || Number.isNaN(parsedQuantity) || parsedQuantity <= 0) {
    return res.status(400).json({ error: 'Datos de movimiento invalidos' });
  }

  db.get('SELECT current_stock FROM products WHERE id = ?', [parsedProductId], (err, product) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!product) return res.status(404).json({ error: 'Producto no encontrado' });
    const newStock = product.current_stock + parsedQuantity;

    db.run('BEGIN TRANSACTION');

    db.run('UPDATE products SET current_stock = ? WHERE id = ?', [newStock, parsedProductId], (updateErr) => {
      if (updateErr) {
        db.run('ROLLBACK');
        return res.status(500).json({ error: updateErr.message });
      }

      db.run(
        'INSERT INTO movements (product_id, type, quantity, notes) VALUES (?, ?, ?, ?)',
        [parsedProductId, 'entry', parsedQuantity, notes || ''],
        (insertErr) => {
          if (insertErr) {
            db.run('ROLLBACK');
            return res.status(500).json({ error: insertErr.message });
          }

          db.run('COMMIT', (commitErr) => {
            if (commitErr) {
              db.run('ROLLBACK');
              return res.status(500).json({ error: commitErr.message });
            }
            res.json({ success: true, newStock });
          });
        }
      );
    });
  });
});

app.post('/api/movements/exit', (req, res) => {
  const { productId, quantity, notes } = req.body;
  const parsedProductId = Number(productId);
  const parsedQuantity = Number(quantity);

  if (Number.isNaN(parsedProductId) || Number.isNaN(parsedQuantity) || parsedQuantity <= 0) {
    return res.status(400).json({ error: 'Datos de movimiento invalidos' });
  }

  db.get('SELECT current_stock FROM products WHERE id = ?', [parsedProductId], (err, product) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!product) return res.status(404).json({ error: 'Producto no encontrado' });
    if (product.current_stock < parsedQuantity) return res.status(400).json({ error: 'Stock insuficiente' });
    const newStock = product.current_stock - parsedQuantity;

    db.run('BEGIN TRANSACTION');

    db.run('UPDATE products SET current_stock = ? WHERE id = ?', [newStock, parsedProductId], (updateErr) => {
      if (updateErr) {
        db.run('ROLLBACK');
        return res.status(500).json({ error: updateErr.message });
      }

      db.run(
        'INSERT INTO movements (product_id, type, quantity, notes) VALUES (?, ?, ?, ?)',
        [parsedProductId, 'exit', parsedQuantity, notes || ''],
        (insertErr) => {
          if (insertErr) {
            db.run('ROLLBACK');
            return res.status(500).json({ error: insertErr.message });
          }

          db.run('COMMIT', (commitErr) => {
            if (commitErr) {
              db.run('ROLLBACK');
              return res.status(500).json({ error: commitErr.message });
            }
            res.json({ success: true, newStock });
          });
        }
      );
    });
  });
});

app.get('/api/stats', (req, res) => {
  db.get('SELECT COUNT(*) as total FROM products', (err, total) => {
    if (err) return res.status(500).json({ error: err.message });
    db.get("SELECT COUNT(*) as low FROM products WHERE current_stock <= min_stock", (err, low) => {
      if (err) return res.status(500).json({ error: err.message });
      db.get("SELECT COUNT(*) as critical FROM products WHERE current_stock = 0 OR current_stock <= min_stock * 0.5", 
        (err, critical) => {
          if (err) return res.status(500).json({ error: err.message });
          db.get("SELECT SUM(price * current_stock) as total_value FROM products", (err, value) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ totalProducts: total.total, lowStock: low.low, criticalStock: critical.critical, totalValue: value.total_value || 0 });
          });
        });
    });
  });
});

app.get('/api/dashboard/top-products', (req, res) => {
  db.all(`SELECT p.id, p.name, p.code, p.category, p.current_stock, p.min_stock,
     SUM(m.quantity) as total_movement FROM products p
     LEFT JOIN movements m ON p.id = m.product_id
     GROUP BY p.id ORDER BY total_movement DESC NULLS LAST LIMIT 5`, [], (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

app.get('/api/dashboard/movements-chart', (req, res) => {
  db.all(`SELECT date(date) as day, 
     SUM(CASE WHEN type = 'entry' THEN quantity ELSE 0 END) as entries,
     SUM(CASE WHEN type = 'exit' THEN quantity ELSE 0 END) as exits
     FROM movements WHERE date(date) >= date('now', '-30 days')
     GROUP BY date(date) ORDER BY day ASC`, [], (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

app.get('/api/categories', (req, res) => {
  db.all('SELECT DISTINCT category FROM products ORDER BY category', [], (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows.map(r => r.category));
  });
});

app.get('/api/alerts', (req, res) => {
  db.all(
    `SELECT id, code, name, category, current_stock, min_stock,
      CASE
        WHEN current_stock = 0 THEN 'out'
        WHEN current_stock <= min_stock * 0.5 THEN 'critical'
        ELSE 'low'
      END as level
    FROM products
    WHERE current_stock <= min_stock
    ORDER BY
      CASE
        WHEN current_stock = 0 THEN 1
        WHEN current_stock <= min_stock * 0.5 THEN 2
        ELSE 3
      END,
      current_stock ASC`,
    [],
    (err, rows) => {
      if (err) res.status(500).json({ error: err.message });
      else res.json(rows);
    }
  );
});

app.post('/api/seed', (req, res) => {
  seedInitialData((err, seeded) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!seeded) {
      return res.json({ success: true, message: 'Datos ya existen' });
    }
    res.json({ success: true, message: 'Datos de prueba creados', count: sampleProducts.length });
  });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
module.exports = app;